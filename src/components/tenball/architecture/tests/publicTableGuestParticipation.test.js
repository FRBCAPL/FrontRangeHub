/**
 * Public challenge table guest participation in the browser UI.
 * Guests can use the join-line controls. Hosting a public table still shows
 * the sign-in requirement. Guest matches remain excluded from account statistics.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { friendlyPlayPoolMpError } from '../../online/mpConfig.js';

const frontendRoot = fileURLToPath(new URL('../../../../../', import.meta.url));

async function loadChallengeParts() {
  const built = await build({
    absWorkingDir: frontendRoot,
    stdin: {
      contents: `
        import { createElement } from 'react';
        import { renderToStaticMarkup } from 'react-dom/server';
        export * from './src/components/tenball/online/ChallengeTableParts.jsx';
        export function render(Component, props) {
          return renderToStaticMarkup(createElement(Component, props));
        }
      `,
      resolveDir: frontendRoot,
      loader: 'jsx'
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    write: false,
    loader: { '.css': 'empty' },
    define: { 'process.env.NODE_ENV': '"test"' },
    logLevel: 'silent',
    banner: {
      js: `import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(${JSON.stringify(pathToFileURL(join(frontendRoot, 'package.json')).href)});`
    }
  });
  assert.equal(built.errors.length, 0);
  const source = built.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(source, 'utf8').toString('base64')}`);
}

async function loadStatsRecorder() {
  const built = await build({
    absWorkingDir: frontendRoot,
    entryPoints: ['src/components/tenball/stats/recordFinishedMatch.js'],
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
    alias: { '@shared': join(frontendRoot, 'shared') },
    logLevel: 'silent',
    banner: {
      js: `import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(${JSON.stringify(pathToFileURL(join(frontendRoot, 'package.json')).href)});`
    }
  });
  assert.equal(built.errors.length, 0);
  const source = built.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(source, 'utf8').toString('base64')}`);
}

const parts = await loadChallengeParts();
const { recordFinishedPlayPoolMatch } = await loadStatsRecorder();

const room = {
  roomId: 'room_guest',
  mode: 'public',
  status: 'playing',
  seats: [
    { seat: 1, userId: 'sb_registered-host', displayName: 'Host' },
    { seat: 2, userId: 'guest_aaaaaaaaaaaaaaaaaaaaaaaa', displayName: 'Guest' }
  ],
  challenge: { queue: [], callUp: null, streak: null, lastResult: null }
};

const ct = {
  ticket: null,
  inLine: false,
  pending: null,
  notice: null,
  error: null,
  joinLine() {},
  leaveLine() {}
};

function buttonMarkup(html, label) {
  const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) || [];
  return buttons.find((button) => button.includes(label)) || '';
}

describe('public challenge table guest controls', () => {
  it('enables Join the line for a guest on the challenge table panel', () => {
    const html = parts.render(parts.ChallengeTablePanel, {
      room,
      seat: null,
      spectator: true,
      ct,
      verified: false,
      disciplineLabel: '9-Ball',
      onLeave() {}
    });
    const button = buttonMarkup(html, 'Join the line');
    assert.ok(button, html);
    assert.doesNotMatch(button, /\sdisabled(?:=|\s|>)/);
    assert.doesNotMatch(html, /Sign in to join the line/);
  });

  it('enables Join the line for a guest on the live challenge strip', () => {
    const html = parts.render(parts.ChallengeStrip, {
      room,
      ct,
      spectator: true,
      verified: false
    });
    const button = buttonMarkup(html, 'Join the line');
    assert.ok(button, html);
    assert.doesNotMatch(button, /\sdisabled(?:=|\s|>)/);
    assert.doesNotMatch(html, /Sign in to play/);
  });

  it('keeps a pending join request disabled', () => {
    const html = parts.render(parts.ChallengeStrip, {
      room,
      ct: { ...ct, pending: 'challenge.join_line' },
      spectator: true,
      verified: false
    });
    assert.match(buttonMarkup(html, 'Join the line'), /\sdisabled(?:=|\s|>)/);
  });

  it('still tells guests that hosting a public table requires sign-in', () => {
    const guest = parts.render(parts.TableModePicker, {
      mode: 'public',
      onChange() {},
      verified: false
    });
    assert.match(guest, /Sign in on the Play Pool page to host one/);

    const member = parts.render(parts.TableModePicker, {
      mode: 'public',
      onChange() {},
      verified: true
    });
    assert.match(member, /Anyone can join the line/);

    const lobby = readFileSync(join(frontendRoot, 'src/components/tenball/online/OnlinePrivateLobby.jsx'), 'utf8');
    assert.match(lobby, /tableMode === 'public' && !verified/);
    assert.match(lobby, /Sign in to host a public table/);
    assert.match(lobby, /canSend: !isPublic \|\| verified/);
  });

  it('describes sign-in as required for hosting a public table', () => {
    assert.equal(friendlyPlayPoolMpError(new Error('sign-in-required')), 'Sign in to host a public table.');
    const guide = readFileSync(join(frontendRoot, 'src/components/tenball/howToPlayGuide.js'), 'utf8');
    assert.match(guide, /Guests can join the line and play/);
    assert.doesNotMatch(guide, /Sign in to host or join the line/);
  });

  it('keeps guest matches out of account statistics', async () => {
    const result = await recordFinishedPlayPoolMatch({
      account: null,
      gameType: 'nineball',
      online: true,
      mySeat: 2,
      winnerSeat: 2
    });
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'guest');
  });
});
