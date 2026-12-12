/**
 * Private match presence smoke against a running server (default 127.0.0.1:3091).
 * Start the server with a short window, e.g. PLAY_POOL_MP_RECONNECT_GRACE_MS=25000.
 * Covers: rejoin by code after start, reconnect countdown, return in time,
 * forfeit on timeout, deliberate leave = forfeit, strangers kept out.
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
        inbox.splice(inbox.indexOf(msg), 1);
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

async function startMatch(host, guest) {
  const created = await http('/rooms', host.token, {
    discipline: 'eightball',
    matchFormat: { type: 'single' },
    displayName: 'Host'
  });
  if (!created.ok) fail('create', created);
  const { roomId, code } = created.room;
  host.send({ type: 'room.subscribe', roomId });
  await host.wait((m) => m.type === 'room.joined', 'host joined');
  const joined = await http('/rooms/join', guest.token, { code, displayName: 'Guest' });
  if (!joined.ok) fail('guest join', joined);
  guest.send({ type: 'room.subscribe', roomId });
  await guest.wait((m) => m.type === 'room.joined', 'guest joined');
  host.send({ type: 'room.ready', ready: true });
  guest.send({ type: 'room.ready', ready: true });
  await host.wait((m) => m.type === 'room.state' && m.room?.status === 'coin_flip', 'coin flip');
  host.send({ type: 'coin_flip.call', call: 'heads' });
  const flip = await host.wait((m) => m.type === 'coin_flip.result', 'flip result');
  const chooser = flip.winnerSeat === 1 ? host : guest;
  chooser.send({ type: 'coin_flip.choose', breakerSeat: 1 });
  await guest.wait((m) => m.type === 'match.started', 'match started', 20000);
  host.clear();
  guest.clear();
  return { roomId, code };
}

const graceMs = Number(process.env.GRACE_MS || 25000);

// 1) Refresh mid-match: countdown shows, rejoin by code works, countdown clears.
{
  const host = client('host1');
  const guest = client('guest1');
  await Promise.all([host.ready, guest.ready]);
  const { roomId, code } = await startMatch(host, guest);
  host.close();
  const away = await guest.wait(
    (m) => m.type === 'room.state' && m.room?.seats?.[0]?.reconnectMsLeft > 0,
    'countdown after host drop'
  );
  console.log('countdown ms left:', away.room.seats[0].reconnectMsLeft);

  const stranger = client('stranger1');
  await stranger.ready;
  const blocked = await http('/rooms/join', stranger.token, { code, displayName: 'X' });
  if (blocked.reason !== 'room-not-joinable') fail('stranger should be blocked', blocked);

  const back = client('host1');
  await back.ready;
  const rejoin = await http('/rooms/join', back.token, { code, displayName: 'Host' });
  if (!rejoin.ok || !rejoin.rejoined) fail('host rejoin by code after start', rejoin);
  back.send({ type: 'room.subscribe', roomId });
  const joined = await back.wait((m) => m.type === 'room.joined', 'host re-subscribed');
  if (!joined.snapshot?.lifecycle) fail('rejoin should restore the live snapshot', joined);
  await guest.wait(
    (m) => m.type === 'room.state' && m.room?.seats?.[0]?.connected && m.room.seats[0].reconnectMsLeft == null,
    'countdown cleared'
  );
  console.log('PASS refresh + rejoin');

  // 2) Deliberate leave = immediate forfeit.
  back.send({ type: 'match.leave' });
  const res = await back.wait((m) => m.type === 'match.leave.result', 'leave result');
  if (!res.ok) fail('match.leave', res);
  const f = await guest.wait((m) => m.type === 'match.forfeit', 'guest sees forfeit');
  if (f.forfeit.winnerSeat !== 2 || f.forfeit.reason !== 'left') fail('forfeit payload', f.forfeit);
  const late = await http('/rooms/join', stranger.token, { code });
  if (late.reason !== 'match-ended') fail('ended room should say match-ended', late);
  console.log('PASS leave = forfeit');
  back.close(); guest.close(); stranger.close();
}

// 3) Drop and never return → forfeit when the window runs out.
{
  const host = client('host2');
  const guest = client('guest2');
  await Promise.all([host.ready, guest.ready]);
  await startMatch(host, guest);
  guest.close();
  const f = await host.wait((m) => m.type === 'match.forfeit', 'timeout forfeit', graceMs + 10000);
  if (f.forfeit.winnerSeat !== 1 || f.forfeit.reason !== 'timeout') fail('timeout forfeit payload', f.forfeit);
  console.log('PASS timeout forfeit');
  host.close();
}

console.log('OK private presence smoke');
process.exit(0);
