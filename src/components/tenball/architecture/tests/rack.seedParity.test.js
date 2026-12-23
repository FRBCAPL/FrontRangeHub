/**
 * Seeded opening racks must match between Node and a real browser,
 * and each discipline rack must keep its placement rules.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSessionMatchRuntime } from '../../session/host/createSessionMatchRuntime.js';
import { BALL_SIZE, TABLE_WIDTH, TABLE_HEIGHT } from '../../constants.js';

const store = new Map();
if (typeof globalThis.localStorage === 'undefined') {
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key)
  };
}
if (typeof globalThis.window === 'undefined') globalThis.window = globalThis;
if (typeof globalThis.CustomEvent === 'undefined') {
  globalThis.CustomEvent = class {
    constructor(type, init) {
      this.type = type;
      Object.assign(this, init);
    }
  };
}

const GAMES = ['eightball', 'nineball', 'tenball', 'onepocket', 'straightpool'];
const SEEDS = ['play-pool-3d-eightball', 'rack-seed-a', 'rack-seed-b', '42'];
const here = dirname(fileURLToPath(import.meta.url));

function nodeRacks() {
  const out = [];
  for (const game of GAMES) {
    for (const seed of SEEDS) {
      const runtime = createSessionMatchRuntime({
        discipline: game,
        vsComputer: false,
        breakerSeat: 1,
        matchSeed: seed,
        enableAutosave: false
      });
      const balls = runtime.getSnapshot().table.balls
        .map((b) => ({ id: b.id, x: b.x, y: b.y }))
        .sort((a, b) => a.id - b.id);
      runtime.dispose();
      out.push({ game, seed, balls });
    }
  }
  return out;
}

const BROWSERS = ['edge', 'firefox', 'webkit'];

function browserRacks(engine) {
  const result = spawnSync(
    'python',
    [join(here, 'rack-seed-browser.py'), JSON.stringify(SEEDS), JSON.stringify(GAMES), engine],
    { encoding: 'utf8', timeout: 180000 }
  );
  if (result.status !== 0) {
    throw new Error(`${engine} rack build failed: ${result.stderr || result.stdout}`);
  }
  return JSON.parse(result.stdout).racks;
}

function rackKey(entry) {
  return `${entry.game}:${entry.seed}`;
}

function triangleSpots() {
  const apexX = TABLE_WIDTH * 0.75;
  const apexY = TABLE_HEIGHT / 2;
  const s = BALL_SIZE * 0.95;
  const spots = [];
  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col <= row; col += 1) {
      spots.push({
        x: apexX + row * s,
        y: apexY - row * BALL_SIZE * 0.48 + col * BALL_SIZE * 0.95
      });
    }
  }
  return spots;
}

function nearestSpot(ball, spots) {
  let best = 0;
  let bestDist = Infinity;
  spots.forEach((spot, index) => {
    const dist = Math.hypot(ball.x - spot.x, ball.y - spot.y);
    if (dist < bestDist) {
      best = index;
      bestDist = dist;
    }
  });
  return { index: best, dist: bestDist };
}

function assertOnRack(balls, spots) {
  const used = new Set();
  for (const ball of balls) {
    const hit = nearestSpot(ball, spots);
    assert.ok(hit.dist <= 1.1, `ball ${ball.id} is ${hit.dist} from its rack spot`);
    assert.equal(used.has(hit.index), false, `two balls share rack spot ${hit.index}`);
    used.add(hit.index);
  }
}

function ballById(balls, id) {
  return balls.find((ball) => ball.id === id);
}

describe('seeded opening racks match in Node, Edge, Firefox and WebKit', () => {
  it('builds the same ball ids and positions for every game and seed', () => {
    const node = nodeRacks();
    for (const engine of BROWSERS) {
      const browser = browserRacks(engine);
      assert.equal(browser.length, node.length, `${engine} rack count`);
      const browserByKey = new Map(browser.map((entry) => [rackKey(entry), entry]));
      for (const entry of node) {
        const other = browserByKey.get(rackKey(entry));
        assert.ok(other, `${engine} missing ${rackKey(entry)}`);
        assert.deepEqual(
          other.balls.map((ball) => ball.id),
          entry.balls.map((ball) => ball.id),
          `${engine} ${rackKey(entry)} ball ids`
        );
        assert.deepEqual(other.balls, entry.balls, `${engine} ${rackKey(entry)} ball positions`);
      }
    }
  });
});

describe('seeded opening racks keep discipline placement rules', () => {
  it('places every game on its required spots', () => {
    const triangle = triangleSpots();
    const apexX = TABLE_WIDTH * 0.75;
    const apexY = TABLE_HEIGHT / 2;
    const s = BALL_SIZE * 0.95;
    const tenSpots = [
      { x: apexX, y: apexY },
      { x: apexX + s, y: apexY - BALL_SIZE * 0.48 },
      { x: apexX + s, y: apexY + BALL_SIZE * 0.48 },
      { x: apexX + 2 * s, y: apexY - BALL_SIZE * 0.95 },
      { x: apexX + 2 * s, y: apexY },
      { x: apexX + 2 * s, y: apexY + BALL_SIZE * 0.95 },
      { x: apexX + 3 * s, y: apexY - BALL_SIZE * 1.43 },
      { x: apexX + 3 * s, y: apexY - BALL_SIZE * 0.48 },
      { x: apexX + 3 * s, y: apexY + BALL_SIZE * 0.48 },
      { x: apexX + 3 * s, y: apexY + BALL_SIZE * 1.43 }
    ];
    const nineSpots = [
      { x: apexX, y: apexY },
      { x: apexX + s, y: apexY - BALL_SIZE * 0.48 },
      { x: apexX + s, y: apexY + BALL_SIZE * 0.48 },
      { x: apexX + 2 * s, y: apexY - BALL_SIZE * 0.95 },
      { x: apexX + 2 * s, y: apexY },
      { x: apexX + 2 * s, y: apexY + BALL_SIZE * 0.95 },
      { x: apexX + 3 * s, y: apexY - BALL_SIZE * 0.48 },
      { x: apexX + 3 * s, y: apexY + BALL_SIZE * 0.48 },
      { x: apexX + 4 * s, y: apexY }
    ];

    for (const entry of nodeRacks()) {
      const ids = entry.balls.map((ball) => ball.id);
      if (entry.game === 'nineball') {
        assert.deepEqual(ids, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
        assertOnRack(entry.balls, nineSpots);
        assert.equal(nearestSpot(ballById(entry.balls, 1), nineSpots).index, 0);
        assert.equal(nearestSpot(ballById(entry.balls, 9), nineSpots).index, 4);
      } else if (entry.game === 'tenball') {
        assert.deepEqual(ids, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        assertOnRack(entry.balls, tenSpots);
        assert.equal(nearestSpot(ballById(entry.balls, 1), tenSpots).index, 0);
        assert.equal(nearestSpot(ballById(entry.balls, 10), tenSpots).index, 4);
        const corners = [
          nearestSpot(ballById(entry.balls, 2), tenSpots).index,
          nearestSpot(ballById(entry.balls, 3), tenSpots).index
        ].sort((a, b) => a - b);
        assert.deepEqual(corners, [6, 9]);
      } else if (entry.game === 'eightball') {
        assert.deepEqual(ids, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
        assertOnRack(entry.balls, triangle);
        assert.equal(nearestSpot(ballById(entry.balls, 8), triangle).index, 4);
        const left = nearestSpot(
          entry.balls.find((ball) => nearestSpot(ball, triangle).index === 10),
          triangle
        );
        const right = entry.balls.find((ball) => nearestSpot(ball, triangle).index === 14);
        const leftBall = entry.balls.find((ball) => nearestSpot(ball, triangle).index === 10);
        assert.ok(leftBall && right);
        const cornerIds = [leftBall.id, right.id].sort((a, b) => a - b);
        assert.ok(cornerIds[0] <= 7 && cornerIds[1] >= 9, '8-ball back corners must be one solid and one stripe');
        void left;
      } else if (entry.game === 'onepocket') {
        assert.deepEqual(ids, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
        assertOnRack(entry.balls, triangle);
      } else if (entry.game === 'straightpool') {
        assert.deepEqual(ids, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
        assertOnRack(entry.balls, triangle);
        assert.equal(nearestSpot(ballById(entry.balls, 5), triangle).index, 10);
        assert.equal(nearestSpot(ballById(entry.balls, 1), triangle).index, 14);
      }
    }
  });
});
