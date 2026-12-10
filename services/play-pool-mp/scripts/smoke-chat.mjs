/**
 * Chat smoke against a running server: lobby presence + messages, table chat
 * for player and watcher, history for late joiners, quick chat, filter, rate limit.
 */
import WebSocket from 'ws';

const BASE = process.env.MP_BASE || 'http://127.0.0.1:3091';
const WS_BASE = BASE.replace(/^http/, 'ws');
const stamp = Date.now().toString(36);

function fail(msg, extra) {
  console.error('FAIL:', msg, extra ?? '');
  process.exit(1);
}

function client(name) {
  const token = `dev:${name}_${stamp}`;
  const ws = new WebSocket(`${WS_BASE}/ws?token=${encodeURIComponent(token)}`);
  const inbox = [];
  const waiters = [];
  ws.on('message', (raw) => {
    const msg = JSON.parse(String(raw));
    const w = waiters.find((x) => x.pred(msg));
    if (w) {
      waiters.splice(waiters.indexOf(w), 1);
      w.resolve(msg);
    } else inbox.push(msg);
  });
  const api = {
    token,
    send: (msg) => ws.send(JSON.stringify(msg)),
    wait(pred, label, ms = 6000) {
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
    close: () => ws.close()
  };
  api.ready = new Promise((r) => ws.on('open', r)).then(() => api.wait((m) => m.type === 'hello', 'hello'));
  return api;
}

const ann = client('ann');
const ben = client('ben');
await Promise.all([ann.ready, ben.ready]);

// Lobby
ann.send({ type: 'lobby.join', displayName: 'Ann' });
await ann.wait((m) => m.type === 'chat.history' && m.scope === 'lobby', 'ann lobby history');
ben.send({ type: 'lobby.join', displayName: 'Ben' });
await ben.wait((m) => m.type === 'chat.history' && m.scope === 'lobby', 'ben lobby history');
await ann.wait((m) => m.type === 'lobby.presence' && m.online >= 2, 'presence 2');
ben.send({ type: 'chat.send', scope: 'lobby', text: 'anyone for 9-ball?', displayName: 'Ben' });
const lobbyMsg = await ann.wait((m) => m.type === 'chat.message' && m.scope === 'lobby', 'lobby msg');
if (lobbyMsg.message.text !== 'anyone for 9-ball?' || lobbyMsg.message.role !== 'guest') fail('lobby msg', lobbyMsg);
if (JSON.stringify(lobbyMsg).includes(`ben_${stamp}`)) fail('lobby leaked user id');

// Table
const created = await fetch(`${BASE}/rooms`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: `Bearer ${ann.token}` },
  body: JSON.stringify({ discipline: 'nineball', displayName: 'Ann', allowSpectators: true })
}).then((r) => r.json());
const roomId = created.room.roomId;
ann.send({ type: 'room.subscribe', roomId });
await ann.wait((m) => m.type === 'chat.history' && m.scope === 'table', 'ann table history');
ann.send({ type: 'chat.send', scope: 'table', text: 'what the fuck  is   up' });
const t1 = await ann.wait((m) => m.type === 'chat.message' && m.scope === 'table', 'table msg');
if (t1.message.text !== 'what the f*** is up' || t1.message.role !== 'player') fail('filter/role', t1.message);

ben.send({ type: 'room.watch', roomId });
const hist = await ben.wait((m) => m.type === 'chat.history' && m.scope === 'table', 'ben table history');
if (hist.messages.length !== 1) fail('late joiner history', hist);
ben.send({ type: 'chat.send', scope: 'table', quick: 'nice_shot', displayName: 'Ben' });
const q = await ann.wait((m) => m.type === 'chat.message' && m.message?.quick === 'nice_shot', 'quick chat');
if (q.message.role !== 'watcher' || q.message.text !== 'Nice shot!') fail('quick', q.message);

for (let i = 0; i < 8; i += 1) ben.send({ type: 'chat.send', scope: 'table', text: `spam ${i}` });
await ben.wait((m) => m.type === 'chat.error' && m.reason === 'chat-slow-down', 'rate limit');

console.log(JSON.stringify({ ok: true, roomId }));
ann.close();
ben.close();
process.exit(0);
