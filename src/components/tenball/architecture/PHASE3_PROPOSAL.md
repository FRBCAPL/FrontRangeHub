# Phase 3 Proposal — Modular Discipline Rules

**Status:** Overall direction **approved**. **Phases 3A–3B accepted. Phase 3C implemented** (see `PHASE3C_REPORT.md`). Phases 3D–3E await separate approval.  
**Prerequisite:** Phase 2 accepted; operator manual smoke complete.  
**Related:** `PLAY_POOL_ARCHITECTURE.md`, `RULES_COMPLIANCE.md`, `BEHAVIOR_INVENTORY.md`, `PHASE2B_REPORT.md`, `PHASE3A_REPORT.md`

---

## 1. Goal

Separate **rules intelligence** from the React host the same way Phase 2 separated **physics**.

| Layer | Responsibility |
| --- | --- |
| **Physics** (`engine/poolPhysics.js`) | Physical facts: contacts, cushions, pockets, rest |
| **Rules** (`rules/*` — Phase 3) | Interpret facts → fouls, scores, turns, wins, decisions |
| **Host** (`SimplePoolGame` → later session) | Apply transitions, UI, tips, audio, AI arming |
| **Coaching** (later) | Subscribe to structured rules **events**, not string tips from settle code |

Preserve extracted physics. Preserve current gameplay/rule behavior during extraction. Document CSI gaps; do not silently “fix” them in Phase 3.

---

## 2. Evaluation of the proposed 3A–3E sequence

### Proposed

| Subphase | Intent |
| --- | --- |
| 3A | Rules interface, state contract, shot-result contract, standardized outcomes |
| 3B | Shared rules + 9-ball / 10-ball extraction |
| 3C | 8-ball extraction |
| 3D | One Pocket extraction |
| 3E | Cross-discipline integration + behavior parity |

### Recommendation vs repository dependencies

**Adopt 3A → 3B → 3C → 3D → 3E with one adjustment: put shared foul/push-out/three-foul primitives in 3A/3B before specialty modules.**

| Subphase | Fit to repo | Notes |
| --- | --- | --- |
| **3A** | **Essential first** | Today settle logic is entangled in `SimplePoolGame` (`detectFouls`, `handleFoul`, money-ball settle, illegal-call UI). Without a contract, extractions will fork. |
| **3B (9/10)** | **Best first disciplines** | Share rotation, lowest-ball, push-out, three-foul, money-ball spot/win. Already config-driven via `gameRules.js`. Least branching. |
| **3C (8-ball)** | **After 3B** | Depends on shared foul/BIH + call-shot illegal path, but adds groups, `eightPocketOutcome`, open table — already partially modularized in `eightBallLogic.js`. |
| **3D (One Pocket)** | **Last discipline** | Heaviest specialty state: targets, owes, illegal hold, kitchen BIH, spot penalties — `onePocketLogic.js` + large host glue. |
| **3E** | **Required gate** | Parity harness (behavior vs host before extract) analogous to Phase 2B. |

### Suggested micro-adjustment (not a renumber)

Inside **3B**, extract in this order:

1. Shared `rules/common` (foul classification from physical result, BIH policy hooks, three-foul counter pure functions, push-out eligibility).  
2. `rules/tenBall` + `rules/nineBall` (thin wrappers over rotation + money ball).  

Do **not** start 3C until 3B host path uses the new interface for 9/10 only (feature flag / discipline switch), proving the contract under production play.

**Do not merge 3C+3D** — different state ownership and decision cards (illegal accept, pocket choice).

---

## 3. Layering principles (non-negotiable)

```
PhysicalShotResult (from engine events + table snapshot)
        │
        ▼
rules.evaluateShot(rulesState, physicalResult, shotContext)
        │
        ▼
RulesOutcome[]  (pure data: state patches + decisions + events)
        │
        ▼
Host / future Session applies patches, presents UI, may return PlayerDecision
        │
        ▼
rules.applyDecision(...) → further Outcomes
```

1. **Physics reports facts** — already true for live path (`simulateFrame` events).  
2. **Rules interpret facts** — no React, Canvas, DOM, rAF, Supabase, tips, audio.  
3. **Host executes transitions & presentation** — `setState`, splash, coaching strings, AI.  
4. **Coaching consumes structured events** eventually (`{ type: 'foul', code: 'wrong_ball_first', … }`), not ad-hoc `offerTableTip` inside rules.  
5. **Server-ready** — same pure functions run in Node for future authority.  
6. **Physics engine frozen** for Phase 3 except bugfix approved separately.

---

## 4. Proposed interfaces

### 4.1 Physical shot result (input to rules)

Built by host (later session) from engine output + stroke sensors — **not** by physics itself knowing disciplines.

```ts
type PhysicalShotResult = {
  physicsEngineVersion: string;
  subSteps: number;           // live = 16
  frames: number;             // optional if batch-sim
  cueScratched: boolean;
  pocketed: Array<{ id: number | 'cue'; pocketId: string | null }>;
  firstBallHitId: number | null;
  contactMade: boolean;
  railAfterContact: boolean;
  objectCushionIds: number[]; // break rail counts
  cueCushionBeforeContact: boolean;
  events: Array<{ type: string; [k: string]: unknown }>; // ordered engine events
  table: TableSnapshot;       // balls + cue resting state
};
```

### 4.2 Rules state (serializable, discipline-extensible)

```ts
type RulesState = {
  rulesetVersion: string;
  disciplineId: 'nineball' | 'tenball' | 'eightball' | 'onepocket' | 'straight' | 'bank';
  phase: 'break' | 'play';
  shooter: 1 | 2;
  scores: Record<1 | 2, number>;      // match racks OR continuous points
  consecutiveFouls: Record<1 | 2, number>;
  threeFoulWarned: Record<1 | 2, boolean>;
  call?: { ballId: number | null; pocketId: string | null };
  pushOut?: { available: boolean; pending: boolean; usedThisStroke: boolean };
  // Discipline bags (only one active profile populated):
  rotation?: { moneyBall: number; winOnBreak: boolean; callShot: boolean };
  eight?: { groups: { 1: 'solids' | 'stripes' | null; 2: ... }; onEight: boolean };
  onePocket?: {
    targets: { 1: string; 2: string };
    pocketScores: { 1: number; 2: number };
    owed: { 1: number; 2: number };
    scoredIds: { 1: number[]; 2: number[] };
    heldIllegalIds: number[];
  };
  straight?: { points: { 1: number; 2: number }; ballsOnTable: number; /* future */ };
  bank?: { /* future */ };
  meta?: { awaitingDecision?: DecisionRequest | null };
};
```

**Future Straight / Bank without implementing them:** keep optional bags + outcome kinds below; 3A documents required capabilities.

### 4.3 Shot context (intent, not physics)

```ts
type ShotContext = {
  isBreakShot: boolean;
  isPushOutStroke: boolean;
  legalObjectIdsAtStrokeStart?: number[]; // 8-ball
  lowestIdAtStrokeStart?: number | null;  // rotation
  playerDecision?: PlayerDecision;        // when resolving a pending decision
};
```

### 4.4 Standardized rules outcomes

Rules never call `setState`. They return a list of outcomes:

```ts
type RulesOutcome =
  | { type: 'patch-state'; patch: Partial<RulesState> /* deep-merge spec */ }
  | { type: 'spot-balls'; ids: number[]; reason: string }
  | { type: 'ball-in-hand'; player: 1 | 2; region: 'anywhere' | 'kitchen' | 'in-hand-none' }
  | { type: 'switch-shooter'; player: 1 | 2 }
  | { type: 'continue-shooter' }
  | { type: 'push-out-offer'; player: 1 | 2 }
  | { type: 'push-out-decision'; toPlayer: 1 | 2 }  // accept/return card
  | { type: 'request-decision'; decision: DecisionRequest }
  | { type: 'warning'; code: 'three-foul-warning'; player: 1 | 2 }
  | { type: 'foul'; code: string; player: 1 | 2; detail?: object }
  | { type: 'score-delta'; player: 1 | 2; delta: number; reason: string }  // continuous / negative
  | { type: 'owe-delta'; player: 1 | 2; delta: number }
  | { type: 'rack-win'; winner: 1 | 2; reason: string }
  | { type: 'game-loss'; loser: 1 | 2; reason: string } // e.g. three fouls / illegal 8
  | { type: 'rerack'; reason: string }                 // future Straight / misc
  | { type: 'event'; event: RulesEvent };             // for coaching / logs
```

```ts
type DecisionRequest =
  | { kind: 'illegal-pocket-accept'; balls: number[]; options: ['accept-table', 'shooter-again'] }
  | { kind: 'push-out-accept-return' }
  | { kind: 'choose-pocket'; pockets: string[] }       // One Pocket break
  | { kind: 'generic'; id: string; options: string[] }; // future

type PlayerDecision = { kind: string; choice: string; payload?: object };
```

### 4.5 Rules module API

```ts
interface DisciplineRules {
  id: string;
  rulesetVersion: string;
  createInitialState(config: DisciplineConfig): RulesState;
  /** After physics comes to rest (or on decision resume). */
  evaluateShot(state: RulesState, physical: PhysicalShotResult, ctx: ShotContext): RulesOutcome[];
  applyDecision(state: RulesState, decision: PlayerDecision, ctx?: ShotContext): RulesOutcome[];
  /** Optional helpers for AI / UI without settle side effects */
  legalObjectIds?(state: RulesState, table: TableSnapshot): number[];
}
```

Shared registry: `getDisciplineRules(disciplineId)`.

---

## 5. Module boundaries (proposed layout)

```
tenball/
  engine/poolPhysics.js          # FROZEN in Phase 3
  rules/
    types.js                     # JSDoc typedefs / constants
    outcome.js                   # helpers to build outcomes
    common/
      fouls.js                   # map PhysicalShotResult → foul codes
      threeFoul.js               # pure consecutive foul / warning / loss
      pushOut.js                 # eligibility after break
      spotting.js                # spot money / object helpers (pure transforms)
    nineBall.js
    tenBall.js
    eightBall.js                 # wraps/extends eightBallLogic.js
    onePocket.js                 # wraps/extends onePocketLogic.js
    index.js                     # registry
  SimplePoolGame.jsx             # host adapter (shrinks each subphase)
```

**Existing pure helpers stay:** `eightBallLogic.js`, `onePocketLogic.js`, `gameRules.js`, `turnStateMachine.js` — either re-exported from `rules/*` or gradually moved without behavior change.

**Out of rules:** timing meter, strike jitter, Canvas, tips text formatting (host maps `RulesEvent` → copy), AI planning (AI reads state + legal ids).

---

## 6. Dependency diagram

```mermaid
flowchart TB
  subgraph host [Host - React]
    UI[Controls / Canvas / Tips]
    SPG[SimplePoolGame adapter]
  end

  subgraph engine [Phase 2 - frozen]
    PP[poolPhysics.simulateFrame]
  end

  subgraph rules [Phase 3]
    Common[rules/common]
    N9[nineBall]
    N10[tenBall]
    E8[eightBall]
    OP[onePocket]
  end

  subgraph future [Phase 4+]
    Session[GameSession controller]
  end

  UI --> SPG
  SPG -->|stroke sensors + events| PP
  PP -->|PhysicalShotResult| SPG
  SPG -->|evaluateShot| Common
  Common --> N9
  Common --> N10
  Common --> E8
  Common --> OP
  N9 -->|RulesOutcome| SPG
  N10 -->|RulesOutcome| SPG
  E8 -->|RulesOutcome| SPG
  OP -->|RulesOutcome| SPG
  SPG -->|apply patches / decisions| UI

  Session -.->|same evaluateShot| Common
  Session -.->|same PhysicalShotResult| PP
```

---

## 7. State ownership during Phase 3

| State | Owner during 3.x | Notes |
| --- | --- | --- |
| Ball positions / velocities | Physics + host table copy | Unchanged |
| `RulesState` | Rules module (source of truth for scoring/fouls/phase) | Host mirrors into React for render |
| Aim, power, english, timing | Host / policy | Not rules |
| Tip mute, splash, admin | Host / UI | |
| Match format / race-to-N racks | Host until Phase 4 | Rules emit `rack-win`; host records match |
| AI plan | Host calls AI with snapshot + `legalObjectIds` | |

Phase 3 **does not** implement the unified session controller; it **shapes APIs** so Phase 4 can own `applyCommand` and call the same `evaluateShot`.

---

## 8. Interaction with future Phase 4 (without building it)

| Phase 4 need | Phase 3 preparation |
| --- | --- |
| Command: `shoot` / `decide` / `placeCue` | Outcomes + `DecisionRequest` cover post-shot and decisions |
| Authoritative server | Pure rules + physical result JSON |
| Replay | Ordered `RulesEvent` + patches |
| Multiplayer | No React in rules; host is replaceable |
| Coaching | `RulesEvent` stream |

**Phase 3 host adapter pattern:** `applyOutcomes(outcomes)` in `SimplePoolGame` centralizes today’s scattered `setState` — this becomes the embryo of Phase 4’s applier without renaming to “session” yet.

---

## 9. Future disciplines (Straight / Bank) — design only

Capabilities the outcome model must already allow:

| Capability | Outcome / state support |
| --- | --- |
| Continuous scoring | `score-delta` (positive/negative) |
| Owed balls | `owe-delta` + bag fields |
| Rerack mid-game | `rerack` |
| Spotting | `spot-balls` |
| Multiple scoring on one stroke | multiple `score-delta` / patches |
| Player decisions | `request-decision` / `applyDecision` |
| Push-outs | already in 9/10 |
| Warnings | `warning` |
| Foul penalties | `foul` + patches |
| Discipline win conditions | `rack-win` / `game-loss` |

No Straight/Bank modules in Phase 3.

---

## 10. Migration sequence (detailed)

### 3A — Contracts only (+ thin adapter skeleton) — **DONE** (`PHASE3A_REPORT.md`)

**Deliverables**
- Documented/ typed contracts: `PhysicalShotResult`, `RulesState`, `RulesOutcome`, `DecisionRequest`
- `rules/outcome.js` builders
- `rules/common/fouls.js` **pure** port of foul *classification* from `detectFouls` (behavior-preserving)
- Host still runs old settle paths, but may optionally build `PhysicalShotResult` in parallel for tests
- Golden fixtures: PhysicalShotResult JSON samples from engine events

**Acceptance**
- No player-facing behavior change
- Node tests for foul classification parity vs captured cases
- Architecture docs updated

### 3B — Shared + 9/10 extraction

**Deliverables**
- `threeFoul.js`, `pushOut.js`, rotation money-ball settle
- `nineBall.js` / `tenBall.js` implement `evaluateShot`
- Host: when `gameType` is 9/10, call rules + `applyOutcomes` instead of inline settle
- Keep 8 / One Pocket on legacy path

**Acceptance**
- Behavior regression for 9/10 (push-out after foul break, three-foul warning, money spot/win, illegal 10 call)
- Compliance tests unchanged policy
- Manual smoke 9 + 10

### 3C — 8-ball

**Deliverables**
- Wire `eightBallLogic` through `eightBall.js` `evaluateShot`
- Groups, early/wrong/foul-on-eight, open table continue
- Host switches 8-ball to rules path

**Acceptance**
- Behavior + compliance for `eightPocketOutcome` paths
- Manual smoke 8-ball

### 3D — One Pocket

**Deliverables**
- `onePocket.js` over `onePocketLogic`
- Pocket choice decision, owes, illegal hold, kitchen BIH
- Host switches One Pocket path

**Acceptance**
- Behavior tests for classify / owe / win
- Manual smoke One Pocket

### 3E — Cross-discipline parity gate

**Deliverables**
- Side-by-side or golden settle fixtures per discipline (PhysicalShotResult → outcomes)
- Remove dead legacy settle branches from host (or quarantine behind flag then delete)
- Coaching: map a subset of `RulesEvent` → tips (optional thin win; full tip rewrite is not required)
- Update `PLAY_POOL_ARCHITECTURE.md`; Phase 3 completion report
- Recommend Phase 4 readiness

**Acceptance**
- All disciplines on rules path
- Full `npm run test:play-pool` + expanded rules tests green
- Operator smoke all four
- No unexplained behavior deltas (document any)

---

## 11. Testing strategy

| Suite | Purpose |
| --- | --- |
| **Behavior regression** | Current shipping outcomes (including known quirks) |
| **Rules compliance** | CSI-intended (may intentionally diverge from behavior) |
| **Rules unit** | `evaluateShot` given frozen `PhysicalShotResult` fixtures |
| **Parity 3E** | Legacy settle vs new rules on same fixtures (while dual-path exists) |
| **Physics** | Unchanged Phase 2 suite — must stay green |

**Do not** gold-plate CSI bugs: if behavior ≠ compliance, keep both and cite `RULES_COMPLIANCE.md`.

---

## 12. Risks

| Risk | Mitigation |
| --- | --- |
| Tip / splash timing changes when tips move after outcomes | Keep tip mapping in host initially; same strings |
| Illegal-call / push-out decision cards break | Explicit `request-decision` + host UI unchanged |
| Dual-path drift during 3B–3D | 3E parity fixtures; one discipline at a time |
| Accidental physics edits | Code owners / review: engine/ off-limits |
| Scope creep into Phase 4 session | Adapter only; no command bus yet |
| One Pocket complexity | Last; reuse existing pure helpers |

---

## 13. Acceptance criteria (Phase 3 overall)

1. All four disciplines settle through `DisciplineRules.evaluateShot` / `applyDecision`.  
2. Rules packages have **zero** React/DOM/Canvas/Supabase imports.  
3. Physics engine unchanged except approved bugfixes.  
4. Behavior regression + compliance suites pass; discrepancies documented.  
5. `PhysicalShotResult` / `RulesOutcome` stable enough for Phase 4 design.  
6. Manual smoke all disciplines + AI rack.  
7. Architecture docs + Phase 3 report committed.  
8. No Straight/Bank/multiplayer implemented.

---

## 14. What Phase 3 will explicitly not do

- Physics retune / fixed timestep / RNG authority  
- Unified session controller (Phase 4)  
- Straight Pool / Bank Pool features  
- Multiplayer / Colyseus  
- Broad coaching rewrite  
- Silent CSI “fixes”

---

## 15. Approval ask

1. Accept Phase 2 checkpoint tags.  
2. Approve **Phase 3A only** next (contracts + foul classification pure port + docs), or approve the full 3A–3E plan with **per-subphase gates**.  
3. Confirm subdivision adjustment (shared foul/push-out/three-foul inside 3A/early 3B before 8-ball / One Pocket).

**Stop — awaiting approval before any Phase 3 production code.**
