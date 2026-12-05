/**
 * Stage D smoke — two WS clients: subscribe, ready, shot command, broadcast.
 */
import { WebSocket } from 'ws';
import { createPlayPoolMpService } from '../src/server.js';

function log(step, detail = null) {
  // eslint-disable-next-line no-console
  console.error(`[smoke:d] ${step}${detail ? ` ${JSON.stringify(detail)}` : ''}`);
}

function waitFor(ws, predicate, label, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`timeout: ${label} (${timeoutMs}ms)`));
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
      reject(new Error(`hello timeout for ${userId}`));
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
    if (ws && ws.readyState === WebSocket.OPEN) ws.close();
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
  if (!res.ok) {
    throw new Error(`${method} ${pathName} → ${res.status} ${JSON.stringify(json)}`);
  }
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
      discipline: 'nineball',
      matchFormat: { type: 'single' },
      displayName: 'Alice'
    }
  });
  const roomId = created.room.roomId;
  const code = created.room.code;
  log('room-created', { roomId, code });

  await httpJson(port, 'POST', '/rooms/join', {
    token: 'dev:bob',
    body: { code, displayName: 'Bob' }
  });
  log('bob-joined-http');

  alice = await connect(port, 'alice');
  bob = await connect(port, 'bob');
  log('ws-connected');

  const aliceJoinedP = waitFor(alice, (m) => m.type === 'room.joined', 'alice room.joined');
  send(alice, { type: 'room.subscribe', roomId });
  await aliceJoinedP;
  log('alice-subscribed');

  const bobJoinedP = waitFor(bob, (m) => m.type === 'room.joined', 'bob room.joined');
  send(bob, { type: 'room.subscribe', roomId });
  await bobJoinedP;
  log('bob-subscribed');

  const aliceReadyP = waitFor(
    alice,
    (m) => m.type === 'room.state' && m.room?.seats?.some((s) => s.userId === 'alice' && s.ready),
    'alice ready room.state'
  );
  send(alice, { type: 'room.ready', ready: true });
  await aliceReadyP;
  log('alice-ready');

  const coinFlipState = waitFor(
    bob,
    (m) => m.type === 'room.state' && m.room?.status === 'coin_flip',
    'bob coin_flip room.state',
    20000
  );
  send(bob, { type: 'room.ready', ready: true });
  await coinFlipState;
  log('coin-flip-phase');

  const flipResult = waitFor(bob, (m) => m.type === 'coin_flip.result', 'bob coin_flip.result', 20000);
  send(alice, { type: 'coin_flip.call', call: 'heads' });
  const flip = await flipResult;
  const winnerSeat = Number(flip.winnerSeat) === 2 ? 2 : 1;
  log('coin-flip-result', { land: flip.land, winnerSeat });

  const matchStarted = waitFor(bob, (m) => m.type === 'match.started', 'bob match.started', 20000);
  const winnerWs = winnerSeat === 1 ? alice : bob;
  send(winnerWs, { type: 'coin_flip.choose', breakerSeat: 1 });
  const started = await matchStarted;
  if (started.snapshot?.stateVersion == null) {
    throw new Error(`match.started missing snapshot: ${JSON.stringify(started)}`);
  }
  log('match-started', { stateVersion: started.snapshot.stateVersion, breakerSeat: started.breakerSeat });

  let stateVersion = started.snapshot.stateVersion;
  const bobUpdate = waitFor(
    bob,
    (m) => m.type === 'shot.settled',
    'bob shot.settled',
    20000
  );

  const intentResultP = waitFor(alice, (m) => m.type === 'command.result', 'alice intent result');
  send(alice, {
    type: 'command',
    command: {
      commandId: `smoke_intent_${Date.now()}`,
      type: 'SUBMIT_SHOT_INTENT',
      expectedStateVersion: stateVersion,
      payload: {
        angle: 0,
        power: 0.55,
        timingOffset: 0.5,
        strikeKind: 'human',
        english: 0,
        englishDirection: 90
      }
    }
  });
  const intentResult = await intentResultP;
  if (!intentResult.ok) {
    throw new Error(`SUBMIT_SHOT_INTENT failed: ${JSON.stringify(intentResult)}`);
  }
  stateVersion = intentResult.snapshot.stateVersion;
  log('intent-ok', { stateVersion });

  const beginResultP = waitFor(alice, (m) => m.type === 'command.result', 'alice begin result', 20000);
  send(alice, {
    type: 'command',
    command: {
      commandId: `smoke_begin_${Date.now()}`,
      type: 'BEGIN_SHOT',
      expectedStateVersion: stateVersion,
      payload: {}
    }
  });
  const beginResult = await beginResultP;
  if (!beginResult.ok) {
    throw new Error(`BEGIN_SHOT failed: ${JSON.stringify(beginResult)}`);
  }
  log('begin-ok', { lifecycle: beginResult.snapshot.lifecycle });

  const update = await bobUpdate;
  if (!update.table || !update.snapshot) {
    throw new Error(`shot.settled incomplete: ${JSON.stringify(update)}`);
  }
  log('bob-saw-settled');

  const blockedP = waitFor(alice, (m) => m.type === 'command.result', 'alice blocked host command');
  send(alice, {
    type: 'command',
    command: {
      commandId: `smoke_host_${Date.now()}`,
      type: 'START_MATCH',
      expectedStateVersion: beginResult.snapshot.stateVersion,
      payload: {}
    }
  });
  const blocked = await blockedP;
  if (blocked.ok || blocked.reason !== 'command-not-allowed') {
    throw new Error(`expected command-not-allowed, got: ${JSON.stringify(blocked)}`);
  }

  console.log(JSON.stringify({
    ok: true,
    stage: 'D',
    roomId,
    code,
    aliceLifecycle: beginResult.snapshot.lifecycle,
    aliceStateVersion: beginResult.snapshot.stateVersion,
    bobSawBegin: true,
    blockedHostCommand: blocked.reason,
    tableBallCount: Array.isArray(update.table?.balls) ? update.table.balls.length : 0
  }, null, 2));
} finally {
  closeQuiet(alice);
  closeQuiet(bob);
  if (typeof server.closeAllConnections === 'function') {
    server.closeAllConnections();
  }
  await new Promise((resolve) => {
    server.close(() => resolve());
    setTimeout(resolve, 1000);
  });
}
