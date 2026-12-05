/**
 * Smoke: 8-ball private match — coin flip → PLACE_CUE → SUBMIT → BEGIN on break.
 */
import { WebSocket } from 'ws';
import { createPlayPoolMpService } from '../src/server.js';

function log(step, detail = null) {
  console.error(`[smoke:8] ${step}${detail ? ` ${JSON.stringify(detail)}` : ''}`);
}

function waitFor(ws, predicate, label, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`timeout: ${label}`));
    }, timeoutMs);
    function onMessage(raw) {
      let msg;
      try { msg = JSON.parse(String(raw)); } catch { return; }
      if (predicate(msg)) {
        cleanup();
        resolve(msg);
      }
    }
    function cleanup() {
      clearTimeout(timer);
      ws.off('message', onMessage);
    }
    ws.on('message', onMessage);
  });
}

function connect(port, userId) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?token=dev:${userId}`);
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`hello timeout for ${userId}`));
    }, 10000);
    function onMessage(raw) {
      let msg;
      try { msg = JSON.parse(String(raw)); } catch { return; }
      if (msg.type === 'hello') {
        cleanup();
        resolve(ws);
      }
    }
    function cleanup() {
      clearTimeout(timer);
      ws.off('message', onMessage);
      ws.off('error', onError);
    }
    function onError(err) {
      cleanup();
      reject(err);
    }
    ws.on('message', onMessage);
    ws.once('error', onError);
  });
}

function send(ws, msg) {
  ws.send(JSON.stringify(msg));
}

async function httpJson(port, method, pathName, { token, body } = {}) {
  const res = await fetch(`http://127.0.0.1:${port}${pathName}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`${method} ${pathName} → ${res.status} ${JSON.stringify(json)}`);
  return json;
}

const { server } = createPlayPoolMpService();
let alice = null;
let bob = null;

try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = server.address().port;
  log('listening', { port });

  const created = await httpJson(port, 'POST', '/rooms', {
    token: 'dev:alice',
    body: {
      discipline: 'eightball',
      matchFormat: { type: 'single' },
      displayName: 'Alice'
    }
  });
  const roomId = created.room.roomId;
  log('room-created', { roomId, discipline: created.room.discipline });

  await httpJson(port, 'POST', '/rooms/join', {
    token: 'dev:bob',
    body: { code: created.room.code, displayName: 'Bob' }
  });

  alice = await connect(port, 'alice');
  bob = await connect(port, 'bob');

  send(alice, { type: 'room.subscribe', roomId });
  await waitFor(alice, (m) => m.type === 'room.joined', 'alice join');
  send(bob, { type: 'room.subscribe', roomId });
  await waitFor(bob, (m) => m.type === 'room.joined', 'bob join');

  send(alice, { type: 'room.ready', ready: true });
  await waitFor(alice, (m) => m.type === 'room.state' && m.room?.seats?.some((s) => s.userId === 'alice' && s.ready), 'alice ready');
  const coinFlipP = waitFor(bob, (m) => m.type === 'room.state' && m.room?.status === 'coin_flip', 'coin_flip');
  send(bob, { type: 'room.ready', ready: true });
  await coinFlipP;

  const flipP = waitFor(bob, (m) => m.type === 'coin_flip.result', 'flip');
  send(alice, { type: 'coin_flip.call', call: 'heads' });
  const flip = await flipP;
  const winnerSeat = Number(flip.winnerSeat) === 2 ? 2 : 1;

  const startedP = waitFor(bob, (m) => m.type === 'match.started', 'match.started');
  send(winnerSeat === 1 ? alice : bob, { type: 'coin_flip.choose', breakerSeat: 1 });
  const started = await startedP;
  log('match-started', {
    stateVersion: started.snapshot?.stateVersion,
    phase: started.snapshot?.phase,
    lifecycle: started.snapshot?.lifecycle,
    balls: started.table?.balls?.length,
    cue: started.table?.cueBall,
    placementCommitted: started.table?.cueBall?.placementCommitted,
    ballInHand: started.table?.cueBall?.ballInHand
  });

  let stateVersion = started.snapshot.stateVersion;

  // Mimic SPG break path: PLACE_CUE then SUBMIT then BEGIN
  const placeP = waitFor(alice, (m) => m.type === 'command.result', 'place');
  send(alice, {
    type: 'command',
    command: {
      commandId: `e8_place_${Date.now()}`,
      type: 'PLACE_CUE',
      expectedStateVersion: stateVersion,
      payload: {
        x: started.table.cueBall.x,
        y: started.table.cueBall.y,
        region: 'kitchen'
      }
    }
  });
  const placed = await placeP;
  log('place-result', { ok: placed.ok, reason: placed.reason, errors: placed.errors, stateVersion: placed.snapshot?.stateVersion });
  if (!placed.ok) throw new Error(`PLACE_CUE failed ${JSON.stringify(placed)}`);
  stateVersion = placed.snapshot.stateVersion;

  const intentP = waitFor(alice, (m) => m.type === 'command.result', 'intent');
  send(alice, {
    type: 'command',
    command: {
      commandId: `e8_intent_${Date.now()}`,
      type: 'SUBMIT_SHOT_INTENT',
      expectedStateVersion: stateVersion,
      payload: {
        angle: 0,
        power: 0.7,
        timingOffset: 0.5,
        strikeKind: 'human',
        english: 0,
        englishDirection: 90
      }
    }
  });
  const intent = await intentP;
  log('intent-result', { ok: intent.ok, reason: intent.reason, errors: intent.errors });
  if (!intent.ok) throw new Error(`INTENT failed ${JSON.stringify(intent)}`);
  stateVersion = intent.snapshot.stateVersion;

  const beginP = waitFor(alice, (m) => m.type === 'command.result', 'begin', 30000);
  send(alice, {
    type: 'command',
    command: {
      commandId: `e8_begin_${Date.now()}`,
      type: 'BEGIN_SHOT',
      expectedStateVersion: stateVersion,
      payload: {}
    }
  });
  const begin = await beginP;
  log('begin-result', {
    ok: begin.ok,
    reason: begin.reason,
    errors: begin.errors,
    physicsError: begin.physicsError,
    shotBegan: Boolean(begin.shotBegan)
  });
  if (!begin.ok) throw new Error(`BEGIN failed ${JSON.stringify(begin)}`);

  console.log(JSON.stringify({
    ok: true,
    discipline: 'eightball',
    stateVersion: begin.snapshot?.stateVersion,
    ballCount: begin.table?.balls?.length
  }, null, 2));
} catch (err) {
  console.error('[smoke:8] FAIL', err);
  process.exitCode = 1;
} finally {
  try { alice?.close(); } catch { /* */ }
  try { bob?.close(); } catch { /* */ }
  await new Promise((r) => server.close(r));
}
