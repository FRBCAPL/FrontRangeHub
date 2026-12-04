/**
 * Thin HTTP + WebSocket client for play-pool-mp (Stage E lobby / sync).
 * Does not host GameSession — server is authority.
 */
import { getPlayPoolMpHttpUrl, getPlayPoolMpWsUrl } from './mpConfig.js';

export function createMpClient({ token, displayName, onMessage, onStatus } = {}) {
  const httpBase = getPlayPoolMpHttpUrl();
  if (!token) {
    throw new Error('mp token required');
  }

  let ws = null;
  let closed = false;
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

  async function http(method, path, body) {
    const res = await fetch(`${httpBase}${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`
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

  function connectWs() {
    if (closed) return Promise.reject(new Error('client-closed'));
    const url = getPlayPoolMpWsUrl(token);
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(url);
      const timer = setTimeout(() => {
        socket.close();
        reject(new Error('ws-hello-timeout'));
      }, 10000);
      socket.onopen = () => {
        emitStatus('ws-open');
      };
      socket.onerror = () => {
        clearTimeout(timer);
        emitStatus('ws-error');
        reject(new Error('ws-error'));
      };
      socket.onclose = () => {
        emitStatus('ws-closed');
        if (ws === socket) ws = null;
      };
      socket.onmessage = (ev) => {
        let msg;
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        emitMessage(msg);
        if (msg.type === 'hello') {
          clearTimeout(timer);
          ws = socket;
          emitStatus('ws-ready', msg);
          resolve(socket);
        }
      };
    });
  }

  function send(msg) {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      throw new Error('ws-not-connected');
    }
    ws.send(JSON.stringify(msg));
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function close() {
    closed = true;
    try {
      ws?.close();
    } catch {
      /* ignore */
    }
    ws = null;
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
    subscribe,
    close,
    isConnected: () => Boolean(ws && ws.readyState === WebSocket.OPEN)
  };
}
