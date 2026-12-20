/**
 * Short-lived, single-use WebSocket connection tickets.
 *
 * Long-lived guest credentials and account tokens are sent only in the
 * Authorization header of POST /auth/ws-ticket. The WebSocket URL carries the
 * ticket, which expires quickly and is deleted on first use.
 */
import crypto from 'node:crypto';

export const WS_TICKET_TTL_MS = 30 * 1000;
const MAX_TICKETS = 5000;

export function createWsTicketStore({ ttlMs = WS_TICKET_TTL_MS, now = () => Date.now() } = {}) {
  /** @type {Map<string, { auth: object, expiresAt: number }>} */
  const tickets = new Map();

  function prune() {
    const at = now();
    for (const [ticket, entry] of tickets) {
      if (entry.expiresAt <= at) tickets.delete(ticket);
    }
    while (tickets.size >= MAX_TICKETS) {
      const oldest = tickets.keys().next().value;
      tickets.delete(oldest);
    }
  }

  function issue(auth) {
    prune();
    const ticket = crypto.randomBytes(24).toString('base64url');
    const expiresAt = now() + ttlMs;
    tickets.set(ticket, {
      auth: {
        ok: true,
        userId: auth.userId,
        displayName: auth.displayName || null,
        mode: auth.mode,
        guestCredential: Boolean(auth.guestCredential),
        claimsAccount: Boolean(auth.claimsAccount)
      },
      expiresAt
    });
    return { ok: true, ticket, expiresAt };
  }

  function consume(ticket) {
    const key = String(ticket || '');
    const entry = tickets.get(key);
    if (!entry) return { ok: false, reason: 'invalid-connection-ticket' };
    tickets.delete(key);
    if (entry.expiresAt <= now()) return { ok: false, reason: 'connection-ticket-expired' };
    return { ...entry.auth };
  }

  return {
    issue,
    consume,
    size: () => tickets.size
  };
}
