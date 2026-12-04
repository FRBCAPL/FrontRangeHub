# Phase 8 Proposal — Private Online Multiplayer

**Status:** **Foundation in progress** (operator authorized 2026-12-03) — Stages A–E under `services/play-pool-mp/` + thin FrontEnd lobby  
**Prerequisite:** Phase 7 Accepted (`PHASE7_REPORT.md`) — baseline **460** tests preserved  
**Preserve:** Five shipping disciplines · GameSession sole local authority · computer opponents · coaching · Phase 6 save/resume/replay · existing Git checkpoints  
**Out of scope:** Ranked play · public matchmaking · tournaments · entry fees · cash prizes · player progression · a second gameplay / physics / rules engine  

**Operator framing (2026-12-02):** Two people on separate devices create/join a private match via invitation link or room code, play any of the five shipping disciplines, and finish with shared authoritative outcomes. Reconnect after disconnect. No ladders or money features yet.

**Safety rule:** Do not change the local browser GameSession host path while building MP. FrontEnd Online UI comes only after room + command proxy smokes are green.

---

## 0. Goal

Enable **private online 1v1 Play Pool** on the existing architecture:

1. Player A creates a private room (discipline + match config).  
2. Player A shares an **invitation link** and/or short **room code**.  
3. Player B joins from another device/browser.  
4. Both see the same table, scores, turn, calls, BIH, and pending decisions.  
5. **Server** owns GameSession, physics settle, rules, and RNG — browsers are not trusted for pocket/foul/win outcomes.  
6. Disconnect → reconnect → resume the same match.  
7. Local solo / vs-computer / save-resume / replay keep working unchanged.

**Success milestone:** Open Play Pool on two devices and complete a real match against another person.

---

## 1. What already exists (repo inspection)

| Area | Finding | Implication |
| --- | --- | --- |
| GameSession | Browser-independent; Node `test:play-pool` runs Phases 4–7 | **Reuse on server** — no second engine |
| Commands / rejects | `COMMAND_TYPES`, `expectedStateVersion`, `DUPLICATE_COMMAND`, `STALE_STATE_VERSION`, `UNAUTHORIZED_ACTOR`, `WRONG_TURN` | Network protocol maps onto existing envelopes |
| Reproducibility | Phase 5 resolved strike + seeded streams | Server resolves strike; clients replay recorded strike for animation |
| Persist | Phase 6 checkpoints (localStorage today) | Same snapshot shape → Supabase recovery rows |
| Auth | Hub **Supabase Auth** (`frph-auth` JWT); Play Pool mostly anonymous local names | Online rooms require signed-in hub users (or explicit guest policy later) |
| Supabase Play Pool today | `play_pool_page_visits` only | Need new match/room/checkpoint tables — not shot authority |
| Realtime elsewhere | Ladder / tournaments / arcade via Supabase channels; `services/arcade-events` uses Express + `ws` | Pattern exists; **Play Pool authority needs an in-process GameSession**, not channel-only fanout |
| Deploy | Render: static FrontEnd (free) + `atlasbackend` Node (free) | Free web services spin down; always-on WS needs **paid small instance** for production |
| atlasbackend | Express + Mongo + Chromium/Fargo workload | Prefer a **dedicated** Play Pool multiplayer service rather than loading physics into atlasbackend |

**Do not invent a parallel pool engine.** Do not trust either browser for settlement.

---

## 2. Recommended architecture

```
Player 1 (browser/phone)          Player 2 (browser/phone)
        │                                   │
        │         WebSocket (TLS)           │
        └───────────────┬───────────────────┘
                        ▼
        ┌───────────────────────────────────┐
        │  Play Pool Multiplayer Service    │
        │  (Node — Express + ws)            │
        │  Auth (Supabase JWT verify)       │
        │  Rooms · rate limits · presence   │
        │  One GameSession per live room    │
        │  Physics + rules (shared modules) │
        └───────────────┬───────────────────┘
                        │ checkpoints / records
                        ▼
                   Supabase
            (accounts already exist;
             room rows · match records ·
             recovery checkpoints)
```

### 2.1 Authority split

| Concern | Owner |
| --- | --- |
| Shot intent (aim, power, meter offset, call, safety, place cue) | Client → server command |
| Strike resolution / RNG / physics / rules settle | **Server GameSession** |
| Animation display | Clients (prefer server-broadcast resolved strike + table; optional cosmetic prediction) |
| Match config, seats, forfeit, abandon | Server room controller |
| Long-lived recovery | Supabase checkpoint + room metadata |

### 2.2 Why not “Supabase Realtime only”?

Supabase Realtime is excellent for presence and notifications (already used in ladder/tournaments). It does **not** host GameSession physics. Authority must live in a Node process that imports the same session modules proven by `npm run test:play-pool`.

### 2.3 Why a dedicated service (not atlasbackend)?

- atlasbackend already carries auth APIs, Mongo, and Chromium.  
- Play Pool needs sticky in-memory rooms + WebSockets + CPU for settle.  
- Isolation matches existing `services/arcade-events` pattern (`express` + `ws`).  
- Proposed path: `services/play-pool-mp/` (name flexible) with its own Render web service.

---

## 3. Server technology & hosting / cost

### 3.1 Stack (recommended)

| Layer | Choice | Rationale |
| --- | --- | --- |
| Runtime | Node ESM (same as tests / arcade-events) | Session already runs under Node |
| HTTP | Express health + invite REST | Familiar in monorepo |
| Realtime | `ws` WebSocket | Proven in `services/arcade-events`; full duplex for commands/events |
| Auth | Verify Supabase JWT (`SUPABASE_URL` + anon or JWT secret / JWKS) | Reuse hub accounts |
| Persistence | Supabase Postgres (service role on server) | Hub already on Supabase |
| Module share | Import GameSession / physics / rules from FrontEnd session paths **or** extract to a thin shared package during implementation | Dual-import without forking logic |

### 3.2 Hosting options (inspected: Render monorepo)

| Option | Fit | Est. monthly cost (Hobby workspace) | Notes |
| --- | --- | --- | --- |
| **A. Render Web Service — Starter ($7)** | **Recommended for launch** | **~$7** compute + existing static FrontEnd $0 | Always-on; WebSockets supported; no idle spindown |
| B. Render Free web service | Dev / spike only | $0 (limits) | Spins down after ~15 min idle; cold start ~1 min; filesystem lost on spin-down — poor for mid-match rooms |
| C. Fold into atlasbackend | Possible later | $0–$7 if upgrading atlas | Couples pool CPU to Chromium service; harder ops |
| D. Fly.io / Railway / similar | Alternative | Often ~$5–10 | Fine if preferred; still one small always-on Node |

**Supabase incremental cost:** new tables + modest storage/egress; typically within existing project plan for casual private traffic. No new Redis required for **single-instance** Phase 8 (in-memory rooms + DB checkpoints). Multi-instance sticky routing / Redis is a later scale item.

**Bandwidth:** keep physics event streams lean (resolved strike + settlement snapshots, not raw every-substep spam unless needed).

### 3.3 Local / two-device testing

- Run `services/play-pool-mp` on localhost; FrontEnd `VITE_PLAY_POOL_MP_URL` (or similar).  
- Two browsers (or phone + PC) against local WS (or tunneled HTTPS/WSS for real devices).  
- Automated: Node tests for room lifecycle + command rejects without UI.

---

## 4. Product surface (private 1v1)

### 4.1 Create

1. Signed-in hub user opens Play Pool → **Online private match**.  
2. Chooses discipline (8 / 9 / 10 / One Pocket / Straight Pool) + match format (race / points).  
3. Server creates room → returns **room code** + **invite URL** (`/play-pool/join/<token>` or `?room=`).  
4. Creator is seat 1 (or chooses after join lock).

### 4.2 Join

1. Guest opens link or enters code.  
2. Must be signed in (Phase 8 default — identity for reconnect/forfeit).  
3. Seat 2 assigned; both ready → server `START_MATCH`.

### 4.3 Play

- Only the **current shooter** may submit intent / begin shot / place cue / set call (server enforces `WRONG_TURN`).  
- Opponent sees live projections (aim telegraph optional; shot flight from server strike).  
- Decisions (push-out, illegal break, Straight Pool deliberate/opening options, One Pocket pocket choice) go to the correct seat via existing decision contracts.

### 4.4 End

- Match complete → record winner in Supabase; room closes.  
- Forfeit if opponent disconnects beyond grace and does not reconnect.  
- Abandoned rooms cleaned by TTL + idle sweeper.

---

## 5. Protocol sketch (maps to existing session)

### 5.1 Client → server (examples)

| Message | Maps to |
| --- | --- |
| `room.create` / `room.join` / `room.leave` | Room controller (not GameSession) |
| `command` envelope | Existing `createCommandEnvelope` + `COMMAND_TYPES` |
| `presence.ping` | Keepalive / disconnect detection |

Commands remain versioned: `commandId`, `expectedStateVersion`, `actorId` bound to authenticated seat.

### 5.2 Server → clients

| Message | Purpose |
| --- | --- |
| `room.state` | Seats, ready, config, codes |
| `session.snapshot` / `gameplay` / `events` | Same ideas as presentation bridge projections |
| `shot.began` | Includes **resolved strike** for synchronized animation |
| `settlement.committed` | Outcomes + next table/rules version |
| `command.rejected` | Existing `REJECT_REASONS` |
| `match.complete` | Terminal + optional forfeit reason |

### 5.3 Animation sync

1. Shooter submits intent (meter offset included).  
2. Server `BEGIN_SHOT` → resolves strike with **server RNG** → runs physics → settles.  
3. Broadcast `SHOT_BEGAN` + resolved strike **before or with** flight so both clients animate the **same** trajectory.  
4. Do **not** let clients invent pocket results; UI follows server settlement even if local prediction drifts.

Optional Phase 8.1: server streams coarse physics frames; v1 can run identical `reproducePhysicalShot` / in-client flight from the resolved strike (Phase 5 path).

### 5.4 Randomness

- Match seed created **on server** at room start.  
- Clients never supply strike RNG or rack shuffles.  
- Reproducibility tuple remains valid for post-match debug / future spectator replay.

---

## 6. Identity, seats, config

| Topic | Proposal |
| --- | --- |
| Identity | Supabase `user.id` + display name from hub profile |
| Seats | `seat: 1 | 2`; `controller: 'human'` both; map `actorId` ↔ user id |
| Guests | Out of scope for v1 (or “signed-in only”) |
| Config | Discipline + `matchFormat` (same normalize as local) |
| Breaker | Coin flip **on server** (match RNG) or host chooses before lock — pick one UX in implementation; record seed |
| Computer opponent | Online rooms are human–human only in Phase 8 |

---

## 7. Disconnect, reconnect, restoration

| Event | Behavior |
| --- | --- |
| Brief drop | WS reconnect with room token + JWT; resume event stream from `stateVersion` |
| Mid-shot | Server continues / completes authority; reconnecting client loads latest snapshot (no dual physics) |
| Grace period | e.g. 60–120s “opponent reconnecting” banner |
| Exceeded grace | Forfeit or “abandon” policy (configurable; default forfeit to connected player) |
| Recovery | Periodic authority checkpoint to Supabase (Phase 6 shape); room row holds `sessionId` / seed / versions |
| Server restart | Cold restore from latest checkpoint if room still open (best-effort v1; document gap if in-memory only initially) |

---

## 8. Security & abuse prevention

| Control | Approach |
| --- | --- |
| Auth | JWT required on WS connect; seat binding server-side |
| Command auth | Existing `authorizeCommand` + actor/seat checks |
| Stale / duplicate | `expectedStateVersion`, `commandId` dedupe (already in session) |
| Rate limits | Per-connection and per-room command rate; create-room rate per user |
| Invite tokens | Unpredictable room ids; optional short codes with lockout |
| Intent validation | Existing shot-intent schema; reject oversize payloads |
| No client settlement | Clients cannot send pocket lists or score deltas as authority |
| HTTPS / WSS only in production | |
| Secrets | Service role key **server-only**; never in FrontEnd |

---

## 9. Match completion, forfeits, cleanup

- Persist match summary: discipline, seats, user ids, score/wins, winner, reason (`played` / `forfeit` / `abandon`).  
- Room TTL (e.g. 2–4h idle) and sweeper job.  
- Invite links expire when room closes.  
- Do not leave orphaned GameSessions in memory.

---

## 10. Preserve local Play Pool

| Mode | Phase 8 impact |
| --- | --- |
| Local H2H / vs computer | Unchanged path (`createSessionMatchRuntime` in browser) |
| Coaching / tips | Unchanged locally; online may mute tips or keep non-blocking |
| Phase 6 save/resume/replay | Unchanged for local matches |
| Online | New entry point; does not replace local GameSession host |

**Regression gate:** `npm run test:play-pool` remains **≥ 460** (extend with mp unit tests; do not delete coverage).

---

## 11. Documented non-blockers (from Phase 7)

Keep documented; do not block private multiplayer:

- Referee-dependent rules (deliberate foul judgment, obvious-shot disputes)  
- Jump-cue-only / kitchen congestion gaps  
- Straight Pool save/replay across reracks covered by shared persistence contracts more than dedicated SP rerack soak tests  

Online play inherits the same rules fidelity as local GameSession.

---

## 12. Staged implementation sequence

| Stage | Work | Risk |
| --- | --- | --- |
| **A** | Package / import path so Node service runs `createGameSession` + physics without React | Med |
| **B** | `play-pool-mp` skeleton: health, JWT auth, WS hello | Low |
| **C** | Room create/join/code/invite URL + seat lock | Med |
| **D** | Command proxy → GameSession; broadcast rejects/events | Med–high |
| **E** | Shot sync: server resolved strike → dual-client animation → settlement | High |
| **F** | Turns, BIH, calls, pending decisions online | Med |
| **G** | Disconnect grace, reconnect, checkpoint restore | High |
| **H** | Forfeit / abandon / cleanup / rate limits | Med |
| **I** | All five disciplines smoke + regression ≥ 460 | Med |
| **J** | Render deploy (Starter) + two-device production smoke | Med |
| **K** | `PHASE8_REPORT.md` — stop | — |

**Suggested first vertical slice:** 10-Ball or 8-Ball private room, one complete online game, then widen disciplines.

Stop after K. No Phase 9+ work.

---

## 13. Verification (proposed)

- Unit: room lifecycle, auth binding, duplicate/stale/wrong-turn rejects  
- Integration: two mocked WS clients complete a short match headless  
- Regression: full `test:play-pool` green  
- Manual: two devices, invite link, full game, kill Wi‑Fi mid-match, reconnect  
- Build: FrontEnd + mp service deploy  

---

## 14. Explicit non-goals (Phase 8)

- Ranked ratings / ELO  
- Public matchmaking queue  
- Tournaments / challenges product  
- Entry fees, wallets, cash prizes  
- Progression / achievements (Phase 9)  
- Spectators at scale / Twitch overlays  
- Multi-instance room sharding / Redis (unless forced by load)  
- Guests without accounts (unless later authorized)  
- Rewriting physics or rules “for network”  

---

## 15. Roadmap context

| Phase | Status |
| --- | --- |
| 1–7 Core architecture + five disciplines | **Complete** |
| **8 Private online multiplayer** | **This proposal** |
| 9 Player progression | Later |
| 10 Ranked / matchmaking | Later |
| 11 Challenges / tournaments | Later |
| 12 Sponsored competitions | Later |
| 13 Real-money feasibility | Later |

---

## 16. Gate

This document authorizes **planning only**.

**Do not implement Phase 8 until the operator explicitly approves this proposal (or a revised slice).**  
Preserve the 460-test baseline and existing Git checkpoints until an authorized implementation branch begins.
