/**
 * Stage E smoke — both WS clients receive identical shot.began strike, then shot.settled.
 */
import { WebSocket } from 'ws';
import { createPlayPoolMpService } from '../src/server.js';

function waitFor(ws, predicate, label, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`timeout: ${label}`));
    }, timeoutMs);
    function onMessage(raw) {
      let msg;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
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
      reject(new Error(`hello timeout ${userId}`));
    }, 10000);
    function onMessage(raw) {
      let msg;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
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

function closeQuiet(ws) {
  try {
    if (ws?.readyState === WebSocket.OPEN) ws.close();
  } catch {
    /* ignore */
  }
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
  if (!res.ok) throw new Error(`${method} ${pathName} ${res.status} ${JSON.stringify(json)}`);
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

  const created = await httpJson(port, 'POST', '/rooms', {
    token: 'dev:alice',
    body: { discipline: 'nineball', matchFormat: { type: 'single' }, displayName: 'Alice' }
  });
  const roomId = created.room.roomId;
  await httpJson(port, 'POST', '/rooms/join', {
    token: 'dev:bob',
    body: { code: created.room.code, displayName: 'Bob' }
  });

  alice = await connect(port, 'alice');
  bob = await connect(port, 'bob');

  const aJoin = waitFor(alice, (m) => m.type === 'room.joined', 'alice join');
  send(alice, { type: 'room.subscribe', roomId });
  await aJoin;
  const bJoin = waitFor(bob, (m) => m.type === 'room.joined', 'bob join');
  send(bob, { type: 'room.subscribe', roomId });
  await bJoin;

  const aReady = waitFor(
    alice,
    (m) => m.type === 'room.state' && m.room?.seats?.some((s) => s.userId === 'alice' && s.ready),
    'alice ready'
  );
  send(alice, { type: 'room.ready', ready: true });
  await aReady;

  const coinFlipState = waitFor(
    bob,
    (m) => m.type === 'room.state' && m.room?.status === 'coin_flip',
    'coin_flip room.state'
  );
  send(bob, { type: 'room.ready', ready: true });
  await coinFlipState;

  const flipResult = waitFor(bob, (m) => m.type === 'coin_flip.result', 'coin_flip.result');
  send(alice, { type: 'coin_flip.call', call: 'heads' });
  const flip = await flipResult;
  const winnerSeat = Number(flip.winnerSeat) === 2 ? 2 : 1;

  const started = waitFor(bob, (m) => m.type === 'match.started', 'match.started');
  send(winnerSeat === 1 ? alice : bob, { type: 'coin_flip.choose', breakerSeat: 1 });
  const match = await started;
  let stateVersion = match.snapshot.stateVersion;

  const aliceBegan = waitFor(alice, (m) => m.type === 'shot.began', 'alice shot.began');
  const bobBegan = waitFor(bob, (m) => m.type === 'shot.began', 'bob shot.began');
  const aliceSettled = waitFor(alice, (m) => m.type === 'shot.settled', 'alice shot.settled');
  const bobSettled = waitFor(bob, (m) => m.type === 'shot.settled', 'bob shot.settled');

  const intentP = waitFor(alice, (m) => m.type === 'command.result', 'intent');
  send(alice, {
    type: 'command',
    command: {
      commandId: `e_intent_${Date.now()}`,
      type: 'SUBMIT_SHOT_INTENT',
      expectedStateVersion: stateVersion,
      payload: {
        angle: 0.15,
        power: 0.6,
        timingOffset: 0.5,
        strikeKind: 'human',
        english: 0,
        englishDirection: 90
      }
    }
  });
  const intent = await intentP;
  if (!intent.ok) throw new Error(`intent failed ${JSON.stringify(intent)}`);
  stateVersion = intent.snapshot.stateVersion;

  send(alice, {
    type: 'command',
    command: {
      commandId: `e_begin_${Date.now()}`,
      type: 'BEGIN_SHOT',
      expectedStateVersion: stateVersion,
      payload: {}
    }
  });

  const [aBegan, bBegan, aSettled, bSettled] = await Promise.all([
    aliceBegan,
    bobBegan,
    aliceSettled,
    bobSettled
  ]);

  if (!aBegan.strike || !bBegan.strike) {
    throw new Error('missing strike on shot.began');
  }
  if (aBegan.strike.vx !== bBegan.strike.vx || aBegan.strike.vy !== bBegan.strike.vy) {
    throw new Error(`strike mismatch alice=${JSON.stringify(aBegan.strike)} bob=${JSON.stringify(bBegan.strike)}`);
  }
  if (aBegan.shotId !== bBegan.shotId) {
    throw new Error('shotId mismatch');
  }
  if (aSettled.snapshot?.stateVersion !== bSettled.snapshot?.stateVersion) {
    throw new Error('settled stateVersion mismatch');
  }
  if (!aBegan.tableBefore?.cueBall || !bBegan.tableBefore?.cueBall) {
    throw new Error('missing tableBefore');
  }

  console.log(JSON.stringify({
    ok: true,
    stage: 'E',
    roomId,
    shotId: aBegan.shotId,
    strike: {
      vx: aBegan.strike.vx,
      vy: aBegan.strike.vy,
      resolvedAngle: aBegan.strike.resolvedAngle,
      resolvedPower: aBegan.strike.resolvedPower
    },
    settledVersion: aSettled.snapshot.stateVersion,
    bothSawIdenticalStrike: true
  }, null, 2));
} finally {
  closeQuiet(alice);
  closeQuiet(bob);
  if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
  await new Promise((resolve) => {
    server.close(() => resolve());
    setTimeout(resolve, 1000);
  });
}
