# Phase 4C Acceptance Checkpoint

**Date:** 2026-11-29  
**Status:** **Provisionally accepted** (verified before Phase 4D)  
**Tags:** `play-pool-arch-phase4c` (delivery) · `play-pool-arch-phase4c-accepted`

---

## Pre-4D verification (executed)

| Requirement | Result |
| --- | --- |
| Full `npm run test:play-pool` | **252 pass / 0 fail** (re-run 2026-11-29) |
| Failed placement cannot partially commit | Pass — prepare/place fail → `settlement_fault`; rules unchanged until `commitSettlementProposal` |
| Exactly-once settlement by `shotId` | Pass — `settledShotIds` + duplicate commit reject |
| Settlement events only after commit | Pass — `SETTLEMENT_COMMITTED` emitted inside successful commit |
| Reentrant settle protection | Pass — `settleGate`; subscriber failure isolated in events bus |
| Sim vs settlement fault recovery | Pass — distinct ACK commands; restore pre-shot table+rules |
| `CLEAR_SETTLEMENT_HANDOFF` retired | Pass — `RETIRED_COMMAND` reject |
| Production React gameplay unchanged | Pass — no SimplePoolGame settle migration |

---

## Documented limitations (accepted for 4D)

1. Temporary local-deterministic strike policy  
2. One Pocket pocket choice still defaulted at rack start (4D target)  
3. Match race / clinch / next-game lifecycle incomplete (4D)  
4. Game completion increments wins but does not auto-start next game (4D)  
5. Free BIH cue placement UX deferred (default legal pose)  
6. Competitive fault-restart authorization policy deferred (local ACK restore only)

---

## Authorization

Phase 4C provisionally accepted. **Phase 4D authorized only** (decisions, game/match lifecycle).  
Do not begin Phase 4E without explicit approval.
