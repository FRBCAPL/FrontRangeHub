/**
 * Thin HTTP + WebSocket client for play-pool-mp (Stage E lobby / sync).
 * Does not host GameSession — server is authority.
 *
 * Auto-reconnects after unexpected closes and re-subscribes once to the active
 * room. Must NOT re-subscribe on every room.joined (that caused an infinite
 * subscribe loop / flashing seat names).
 */
import {
  getPlayPoolMpHttpUrl,
  getPlayPoolMpWsUrl,
  isPlayPoolMpLocalhostUrl,
  wakePlayPoolMpServer
} from './mpConfig.js';
import { requestPlayPoolMpWsTicket } from './mpIdentity.js';

const MAX_RECONNECT_ATTEMPTS = 12;
const HELLO_TIMEOUT_LOCAL_MS = 10000;
const HELLO_TIMEOUT_REMOTE_MS = 45000;

/**
 * @param {object} opts
 * @param {string} opts.token  fallback (guest) token
 * @param {() => Promise<string|null>} [opts.getToken]  fresh token per connect (signed-in JWT refreshes)
 */
export function createMpClient({ token, getToken, displayName, onMessage, onStatus } = {}) {
  const httpBase = getPlayPoolMpHttpUrl();
  if (!token && typeof getToken !== 'function') {
    throw new Error('mp token required');
  }

  async function currentToken() {
    if (typeof getToken !== 'function') return token;
    try {
      return (await getToken()) || token;
    } catch {
      return token;
    }
  }

  let ws = null;
  let closed = false;
  let activeRoomId = null;
  /** Spectator mode: reconnect re-sends room.watch instead of room.subscribe. */
  let activeWatchRoomId = null;
  let reconnectAttempt = 0;
  let reconnectTimer = null;
  let connecting = null;
  /** When true, the next socket onclose should not schedule another reconnect. */
  let suppressReconnect = false;
  const listeners = new Set();
  if (typeof onMessage === 'function') listeners.add(onMessage);

  function emitStatus(status, detail = null) {
    if (typeof onStatus === 'function') onStatus(status, detail);
  }

  function emitMessage(msg) {
    for (const fn of listeners) {
      try {
        fn(msg);
      } catch {
        /* ignore listener errors */
      }
    }
  }

  function clearReconnectTimer() {
    if (reconnectTimer != null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  function scheduleReconnect() {
    if (closed || reconnectTimer != null || connecting) return;
    if (ws && ws.readyState === WebSocket.OPEN) return;
    if (reconnectAttempt >= MAX_RECONNECT_ATTEMPTS) {
      emitStatus('ws-reconnect-gave-up', { attempts: reconnectAttempt });
      return;
    }
    const delay = Math.min(15000, 800 + reconnectAttempt * 1200);
    reconnectAttempt += 1;
    emitStatus('ws-reconnecting', { attempt: reconnectAttempt, delay });
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connectWs().catch(() => {
        /* onclose / timeout will schedule the next attempt */
      });
    }, delay);
  }

  async function http(method, path, body) {
    const authToken = await currentToken();
    const res = await fetch(`${httpBase}${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${authToken}`
      },
      body: body != null ? JSON.stringify(body) : undefined
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(json.reason || `HTTP ${res.status}`);
      err.payload = json;
      err.status = res.status;
      throw err;
    }
    return json;
  }

  function resubscribeActiveRoom() {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (activeWatchRoomId) {
      try {
        ws.send(JSON.stringify({ type: 'room.watch', roomId: activeWatchRoomId }));
      } catch {
        /* next reconnect will retry */
      }
      return;
    }
    if (!activeRoomId) return;
    try {
      ws.send(JSON.stringify({ type: 'room.subscribe', roomId: activeRoomId }));
    } catch {
      /* next reconnect will retry */
    }
  }

  function connectWs() {
    if (closed) return Promise.reject(new Error('client-closed'));
    if (ws && ws.readyState === WebSocket.OPEN) {
      return Promise.resolve(ws);
    }
    if (connecting) return connecting;

    const helloTimeoutMs = isPlayPoolMpLocalhostUrl()
      ? HELLO_TIMEOUT_LOCAL_MS
      : HELLO_TIMEOUT_REMOTE_MS;

    connecting = (async () => {
      emitStatus('mp-waking');
      await wakePlayPoolMpServer();
      if (closed) throw new Error('client-closed');
      const credential = await currentToken();
      const ticket = await requestPlayPoolMpWsTicket(credential);
      const url = getPlayPoolMpWsUrl(ticket);
      if (closed) throw new Error('client-closed');

      return new Promise((resolve, reject) => {
      const socket = new WebSocket(url);
      let settled = false;

      const fail = (err) => {
        if (settled) return;
        settled = true;
        connecting = null;
        clearTimeout(timer);
        suppressReconnect = true;
        try { socket.close(); } catch { /* ignore */ }
        reject(err instanceof Error ? err : new Error(String(err || 'ws-failed')));
        // Allow onclose to run, then arm a single reconnect.
        setTimeout(() => {
          suppressReconnect = false;
          if (!closed) scheduleReconnect();
        }, 0);
      };

      const timer = setTimeout(() => {
        fail(new Error('ws-hello-timeout'));
      }, helloTimeoutMs);

      socket.onopen = () => {
        emitStatus('ws-open');
      };

      socket.onerror = () => {
        emitStatus('ws-error');
      };

      socket.onclose = () => {
        clearTimeout(timer);
        if (ws === socket) ws = null;
        emitStatus('ws-closed');
        if (!settled) {
          settled = true;
          connecting = null;
          reject(new Error('ws-closed-before-hello'));
        }
        // Only auto-reconnect unexpected drops of a live (or failed) socket —
        // not when fail() already scheduled one.
        if (!closed && !suppressReconnect) {
          scheduleReconnect();
        }
      };

      socket.onmessage = (ev) => {
        let msg;
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        emitMessage(msg);
        if (msg.type === 'hello' && !settled) {
          settled = true;
          clearTimeout(timer);
          clearReconnectTimer();
          reconnectAttempt = 0;
          suppressReconnect = false;
          ws = socket;
          connecting = null;
          emitStatus('ws-ready', msg);
          // One resubscribe after a fresh hello — not on every room.joined.
          resubscribeActiveRoom();
          resolve(socket);
        }
      };
      });
    })();

    connecting.catch(() => {
      if (connecting) connecting = null;
    });

    return connecting;
  }

  function send(msg) {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      throw new Error('ws-not-connected');
    }
    ws.send(JSON.stringify(msg));
  }

  function waitForRoomJoined(roomId, ms = 2500) {
    return new Promise((resolve) => {
      if (!roomId) {
        resolve(false);
        return;
      }
      const timer = setTimeout(() => {
        off();
        resolve(false);
      }, ms);
      const off = subscribe((m) => {
        if (m.type === 'room.joined' && m.room?.roomId === roomId) {
          clearTimeout(timer);
          off();
          resolve(true);
        }
      });
    });
  }

  /**
   * Ensure socket is up (reconnect if needed), wait for room channel if needed, then send.
   * Prefer this for coin-flip / commands after a drop.
   */
  async function sendReliable(msg) {
    if (closed) throw new Error('client-closed');
    const wasDown = !ws || ws.readyState !== WebSocket.OPEN;
    if (wasDown) {
      await connectWs();
      if (activeRoomId) {
        // hello already triggered resubscribe — wait so coin_flip isn't "not-in-room".
        await waitForRoomJoined(activeRoomId);
      }
    }
    send(msg);
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  /**
   * Remember which room to rejoin after reconnect.
   * Does NOT subscribe when the id is unchanged (avoids room.joined loops).
   */
  function setActiveRoomId(roomId) {
    const next = roomId ? String(roomId) : null;
    if (next === activeRoomId) return;
    activeRoomId = next;
    if (activeRoomId) activeWatchRoomId = null;
    if (activeRoomId && ws && ws.readyState === WebSocket.OPEN) {
      resubscribeActiveRoom();
    }
  }

  /** Join a spectator-enabled room read-only. Resolves once connected and sent. */
  async function watchRoom(roomId) {
    const next = String(roomId || '').trim();
    if (!next) throw new Error('watch-room-required');
    activeRoomId = null;
    activeWatchRoomId = next;
    const wasOpen = Boolean(ws && ws.readyState === WebSocket.OPEN);
    await connectWs();
    // A fresh hello already re-sent room.watch via resubscribeActiveRoom.
    if (wasOpen) send({ type: 'room.watch', roomId: next });
  }

  /** Server already moved us to spectator (challenge-table rotation) — just remember it. */
  function markWatching(roomId) {
    activeRoomId = null;
    activeWatchRoomId = roomId ? String(roomId) : null;
  }

  function stopWatching() {
    if (!activeWatchRoomId) return;
    activeWatchRoomId = null;
    try {
      if (ws && ws.readyState === WebSocket.OPEN) send({ type: 'room.unwatch' });
    } catch {
      /* socket close also drops the spectator */
    }
  }

  function close() {
    closed = true;
    suppressReconnect = true;
    clearReconnectTimer();
    connecting = null;
    activeRoomId = null;
    activeWatchRoomId = null;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onClientVisibility);
    }
    try {
      ws?.close();
    } catch {
      /* ignore */
    }
    ws = null;
  }

  // Un-minimize: reconnect immediately instead of waiting on backoff.
  const onClientVisibility = () => {
    if (closed || (typeof document !== 'undefined' && document.hidden)) return;
    if (ws && ws.readyState === WebSocket.OPEN) return;
    clearReconnectTimer();
    reconnectAttempt = Math.min(reconnectAttempt, 1);
    connectWs().catch(() => {
      scheduleReconnect();
    });
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onClientVisibility);
  }

  return {
    httpBase,
    displayName: displayName || null,
    createRoom: (body) => http('POST', '/rooms', {
      displayName,
      ...body
    }),
    joinRoom: (body) => http('POST', '/rooms/join', {
      displayName,
      ...body
    }),
    getRoom: (roomId) => http('GET', `/rooms/${encodeURIComponent(roomId)}`),
    readyHttp: (roomId, ready = true) => http('POST', `/rooms/${encodeURIComponent(roomId)}/ready`, { ready }),
    connectWs,
    send,
    sendReliable,
    subscribe,
    setActiveRoomId,
    getActiveRoomId: () => activeRoomId,
    watchRoom,
    markWatching,
    stopWatching,
    isWatching: () => Boolean(activeWatchRoomId),
    close,
    isConnected: () => Boolean(ws && ws.readyState === WebSocket.OPEN)
  };
}
