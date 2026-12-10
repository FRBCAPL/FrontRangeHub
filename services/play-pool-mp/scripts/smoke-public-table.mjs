/**
 * Public challenge table smoke against a running server (default 127.0.0.1:3091).
 * Host seated → two join line → call-up → accept → auto start → forfeit → rotation.
 */
import WebSocket from 'ws';

const BASE = process.env.MP_BASE || 'http://127.0.0.1:3091';
const WS_BASE = BASE.replace(/^http/, 'ws');
const stamp = Date.now().toString(36);

function fail(msg, extra) {
  console.error('FAIL:', msg, extra ?? '');
  process.exit(1);
}

async function http(path, token, body) {
  const res = await fetch(`${BASE}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined
  });
  return res.json();
}

function client(name) {
  const token = `dev:${name}_${stamp}`;
  const ws = new WebSocket(`${WS_BASE}/ws?token=${encodeURIComponent(token)}`);
  const inbox = [];
  const waiters = [];
  ws.on('message', (raw) => {
    const msg = JSON.parse(String(raw));
    inbox.push(msg);
    for (const w of [...waiters]) {
      if (w.pred(msg)) {
        waiters.splice(waiters.indexOf(w), 1);
        w.resolve(msg);
      }
    }
  });
  const api = {
    name,
    token,
    send: (msg) => ws.send(JSON.stringify(msg)),
    wait(pred, label, ms = 8000) {
      const hit = inbox.find(pred);
      if (hit) {
        inbox.splice(inbox.indexOf(hit), 1);
        return Promise.resolve(hit);
      }
      return new Promise((resolve, reject) => {
        const w = { pred, resolve };
        waiters.push(w);
        setTimeout(() => {
          if (waiters.includes(w)) reject(new Error(`${name} timeout: ${label}`));
        }, ms);
      });
    },
    clear: () => inbox.splice(0),
    close: () => ws.close()
  };
  api.ready = new Promise((resolve) => ws.on('open', resolve)).then(() => api.wait((m) => m.type === 'hello', 'hello'));
  return api;
}

const alice = client('alice');
const bob = client('bob');
const cara = client('cara');
await Promise.all([alice.ready, bob.ready, cara.ready]);

const created = await http('/rooms', alice.token, {
  discipline: 'nineball',
  matchFormat: { type: 'single' },
  displayName: 'Alice',
  mode: 'public'
});
if (!created.ok) fail('create public table', created);
const roomId = created.room.roomId;
if (created.room.mode !== 'public' || !created.room.allowSpectators) fail('room flags', created.room);

alice.send({ type: 'room.subscribe', roomId });
await alice.wait((m) => m.type === 'room.joined' && m.seat === 1, 'alice seated');

const live = await (await fetch(`${BASE}/rooms/live`)).json();
const listed = live.games.find((g) => g.roomId === roomId);
if (!listed || listed.mode !== 'public') fail('public table not in /rooms/live', live);

for (const [c, label] of [[bob, 'Bob'], [cara, 'Cara']]) {
  c.send({ type: 'room.watch', roomId });
  const joined = await c.wait((m) => m.type === 'room.joined' && m.spectator, `${label} watching`);
  const leak = JSON.stringify(joined.room.seats);
  if (leak.includes('alice_')) fail('spectator saw userId', joined.room.seats);
  c.send({ type: 'challenge.join_line', displayName: label });
  await c.wait((m) => m.type === 'challenge.result' && m.ok, `${label} join line`);
}

await bob.wait((m) => m.type === 'challenge.called', 'bob called up');
bob.send({ type: 'challenge.accept' });
await bob.wait((m) => m.type === 'room.joined' && m.seat === 2 && m.spectator === false, 'bob seated');
await alice.wait((m) => m.type === 'room.state' && m.room?.challenge?.pendingStart?.holderSeat === 1, 'alice asked to start');
bob.send({ type: 'challenge.start' });
await bob.wait((m) => m.type === 'challenge.result' && m.action === 'challenge.start' && !m.ok, 'challenger cannot start');
alice.send({ type: 'challenge.start' });
const started = await alice.wait((m) => m.type === 'match.started', 'match started');
if (Number(started.breakerSeat) !== 2) fail('challenger should break', started);

const caraState = await cara.wait(
  (m) => m.type === 'room.state' && m.room?.challenge?.queue?.length === 1,
  'cara sees line of 1'
);
if (caraState.room.challenge.queue[0].displayName !== 'Cara') fail('queue order', caraState.room.challenge);

bob.send({ type: 'challenge.leave_seat' });
await bob.wait((m) => m.type === 'challenge.result' && m.action === 'challenge.leave_seat' && m.ok, 'bob leave seat');
const rotated = await alice.wait((m) => m.type === 'room.state' && m.rotation, 'rotation');
const ch = rotated.room.challenge;
if (!ch?.lastResult?.forfeit || ch.lastResult.winnerName !== 'Alice') fail('lastResult', ch);
if (ch.streak?.count !== 1 || ch.streak.seat !== 1) fail('streak', ch.streak);

await cara.wait((m) => m.type === 'challenge.called', 'cara called up');
cara.send({ type: 'challenge.accept' });
await cara.wait((m) => m.type === 'room.joined' && m.seat === 2, 'cara seated');
await alice.wait((m) => m.type === 'room.state' && m.room?.challenge?.pendingStart, 'alice asked again');
alice.send({ type: 'challenge.start' });
await alice.wait((m) => m.type === 'match.started', 'second match started');

const rematch = alice.wait((m) => m.type === 'error' && m.reason === 'public-table-rotates', 'rematch refused');
alice.send({ type: 'rematch.vote', vote: true });
await rematch;

const joinCode = await http('/rooms/join', bob.token, { code: created.room.code });
if (joinCode.ok) fail('code join should be refused on public table', joinCode);

console.log(JSON.stringify({ ok: true, roomId, streak: ch.streak, lastResult: ch.lastResult }, null, 2));
for (const c of [alice, bob, cara]) c.close();
process.exit(0);
