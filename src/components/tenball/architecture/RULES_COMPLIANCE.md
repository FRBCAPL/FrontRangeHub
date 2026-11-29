# Play Pool — Rules Compliance Inventory (Phase 1)

**Policy:** Do not “fix” items here during Phase 1–2A. Track intended CSI vs current behavior.  
Compliance tests assert **documented intended rules** where pure helpers exist; behavior tests assert **current module output**.

Legend: **OK** ≈ aligned for shipping instructional play · **GAP** = known shortfall · **SUSPECT** = needs human CSI confirmation · **SIM** = not simulated

---

## Cross-discipline

| Topic | Intent (CSI-oriented) | Current code | Status |
| --- | --- | --- | --- |
| Jump / off-table balls | Often foul or loss (8 off table) | Not simulated; tutorials note this | **SIM** |
| Authoritative RNG | Session/server owns seeds | Client `Math.random` | **GAP** (platform) |
| Call-shot obviousness | Ref discretion | Heuristic auto-call | **SUSPECT** |
| Push-out after foul break | First shooter after break may push out (incl. BIH) | Enabled; tips updated | **OK** (product decision) |

---

## 10-Ball / 9-Ball

| Topic | Intent | Current | Status |
| --- | --- | --- | --- |
| Lowest ball first | Required | Enforced | **OK** |
| Push-out | First shot after break | Enforced via phase | **OK** |
| Three successive fouls | Warn then loss | Warning ref + loss at 3 | **OK** (behavior) |
| 9 on break win | 9-Ball yes | `winOnBreak` | **OK** |
| Early 10 win | Legal if called correctly | Allowed | **OK** |
| Illegal money ball | Spot | Spot path | **OK** |
| Illegal object (10-Ball) | Opponent choice | Modal accept/re-shoot | **OK** |
| Jumped object balls stay down / money spotted | CSI variants | Jump not sim | **SIM** |

---

## 8-Ball

| Topic | Intent | Current | Status |
| --- | --- | --- | --- |
| BIH anywhere on foul | CSI | Yes (legal-break fouls / play fouls) | **OK** |
| Illegal break (2-3-3) | Incoming chooses who breaks re-rack; not BIH | `illegal-break-rerack` decision | **OK** |
| Foul on 8 with 8 up | BIH, not loss | Deferred; not auto-loss | **OK** |
| Illegal pocketed 8 | Loss | `eightPocketOutcome` + illegal-call defer | **OK** |
| 8 with last group ball | Loss | Implemented | **OK** |
| 8 on break | Spot | Spot | **OK** |
| No push-out | CSI | `pushOut: false` | **OK** |
| No three-foul | CSI | Off | **OK** |
| Combination / kiss details | Strict call | Softened via obvious call | **SUSPECT** |

---

## One Pocket

| Topic | Intent | Current | Status |
| --- | --- | --- | --- |
| Foot corners only score | CSI 5 | Enforced in classify | **OK** |
| Foul ball / owe | CSI 5-9 | `applyFoulBallPenalty` | **OK** |
| Scratch kitchen BIH | CSI | Kitchen flag | **OK** |
| Scratch while making opponent’s winning ball | Special cases | Partial via classify `scratchCue` | **SUSPECT** |
| Three fouls | Loss after warning | Shared three-foul path | **OK** |
| Jump cue | Kitchen BIH | Jump not sim; scratch covers pocketed cue | **SIM** |

---

## Documented non-goals for Phase 1–2A

- Retuning cushions/pockets to “more realistic”  
- Implementing jumped-ball physics  
- Changing CSI interpretations without product approval  

When a **behavior regression** test and a **rules compliance** test disagree, both stay; the discrepancy is listed here until a dedicated rules-fix phase is approved.
