/**
 * Simple in-memory chat: one Play Pool lobby + one chat per room/table.
 * Messages carry display names and a role tag — never user ids.
 */
import crypto from 'node:crypto';
import { isVerifiedAuth } from './auth.js';

export const MAX_CHAT_LEN = 200;
const TABLE_HISTORY = 50;
const LOBBY_HISTORY = 100;
const BURST = 5;
const REFILL_MS = 1500;

export const QUICK_CHAT = {
  nice_shot: 'Nice shot!',
  good_game: 'Good game',
  unlucky: 'Unlucky',
  thinking: 'Thinking…',
  thumbs_up: '👍',
  fire: '🔥',
  ha: '😂',
  wow: '😮'
};

// Short starter list; masked rather than rejected so chat keeps flowing.
const BLOCKED = ['fuck', 'shit', 'bitch', 'cunt', 'nigger', 'nigga', 'faggot', 'retard', 'whore', 'slut'];
const BLOCKED_RE = new RegExp(`(${BLOCKED.join('|')})`, 'gi');

export function cleanChatText(raw) {
  const text = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_CHAT_LEN);
  return text.replace(BLOCKED_RE, (w) => `${w[0]}${'*'.repeat(w.length - 1)}`);
}

function cleanName(name) {
  return String(name || '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Player';
}

export function createChat({ rooms, broadcast, send }) {
  /** userId → { tokens, at } */
  const buckets = new Map();
  const lobbyLog = [];
  /** socket → { userId, name } */
  const lobby = new Map();

  function allow(userId) {
    const now = Date.now();
    const b = buckets.get(userId) || { tokens: BURST, at: now };
    b.tokens = Math.min(BURST, b.tokens + (now - b.at) / REFILL_MS);
    b.at = now;
    buckets.set(userId, b);
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  }

  function makeMessage({ name, role, text, quick }) {
    return {
      id: crypto.randomBytes(6).toString('hex'),
      name: cleanName(name),
      role,
      text,
      quick: quick || null,
      at: Date.now()
    };
  }

  function resolveText(msg) {
    if (msg.quick && QUICK_CHAT[msg.quick]) return { text: QUICK_CHAT[msg.quick], quick: msg.quick };
    const text = cleanChatText(msg.text);
    return text ? { text, quick: null } : null;
  }

  function lobbyOnline() {
    return lobby.size;
  }

  function broadcastLobby(message) {
    for (const socket of lobby.keys()) send(socket, message);
  }

  /** @returns {{ ok: boolean, reason?: string }} */
  function sendTable(socket, info, msg) {
    const room = info.roomId ? rooms.get(info.roomId) : null;
    if (!room) return { ok: false, reason: 'not-in-room' };
    if (room.mode === 'public' && !isVerifiedAuth(info.auth)) return { ok: false, reason: 'sign-in-required' };
    const body = resolveText(msg);
    if (!body) return { ok: false, reason: 'chat-empty' };
    if (!allow(info.userId)) return { ok: false, reason: 'chat-slow-down' };
    const seat = !info.spectator && room.seats.find((s) => s.userId === info.userId);
    const name = seat ? seat.displayName : (msg.displayName || info.auth?.displayName);
    const message = makeMessage({ name, role: seat ? 'player' : 'watcher', ...body });
    room.chatLog = [...(room.chatLog || []), message].slice(-TABLE_HISTORY);
    broadcast(room.roomId, { type: 'chat.message', scope: 'table', message });
    return { ok: true };
  }

  function sendLobby(socket, info, msg) {
    if (!lobby.has(socket)) return { ok: false, reason: 'not-in-lobby' };
    const body = resolveText(msg);
    if (!body) return { ok: false, reason: 'chat-empty' };
    if (!allow(info.userId)) return { ok: false, reason: 'chat-slow-down' };
    const name = msg.displayName || lobby.get(socket).name || info.auth?.displayName;
    const message = makeMessage({ name, role: info.auth?.mode === 'supabase' ? 'member' : 'guest', ...body });
    lobbyLog.push(message);
    if (lobbyLog.length > LOBBY_HISTORY) lobbyLog.splice(0, lobbyLog.length - LOBBY_HISTORY);
    broadcastLobby({ type: 'chat.message', scope: 'lobby', message });
    return { ok: true };
  }

  function joinLobby(socket, info, msg) {
    lobby.set(socket, { userId: info.userId, name: cleanName(msg.displayName || info.auth?.displayName) });
    send(socket, { type: 'chat.history', scope: 'lobby', messages: lobbyLog, online: lobbyOnline() });
    broadcastLobby({ type: 'lobby.presence', online: lobbyOnline() });
  }

  function leaveLobby(socket) {
    if (!lobby.delete(socket)) return;
    broadcastLobby({ type: 'lobby.presence', online: lobbyOnline() });
  }

  function sendTableHistory(socket, room) {
    send(socket, { type: 'chat.history', scope: 'table', roomId: room.roomId, messages: room.chatLog || [] });
  }

  /** Route chat.* / lobby.* messages. Returns true when handled. */
  function handle(socket, info, msg) {
    const reply = (result) => {
      if (!result.ok) send(socket, { type: 'chat.error', scope: msg.scope || 'table', reason: result.reason });
    };
    if (msg.type === 'lobby.join') {
      joinLobby(socket, info, msg);
      return true;
    }
    if (msg.type === 'lobby.leave') {
      leaveLobby(socket);
      return true;
    }
    if (msg.type === 'chat.send') {
      reply(msg.scope === 'lobby' ? sendLobby(socket, info, msg) : sendTable(socket, info, msg));
      return true;
    }
    return false;
  }

  return { handle, leaveLobby, sendTableHistory };
}
