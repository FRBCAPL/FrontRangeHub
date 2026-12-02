# Phase 7 Proposal — Straight Pool (14.1 Continuous)

**Status:** **Accepted** — see `PHASE7_REPORT.md` (operator full-game vs computer, 2026-12-02)  
**Prerequisite:** Phase 6 Accepted (`PHASE6_REPORT.md`)  
**Preserve:** **442** regression baseline (Phase 6 final); four shipping disciplines; GameSession sole authority; physics / AI / coaching patterns; save/resume/replay  
**Out of scope:** Multiplayer · ranked · cloud · separate engines · redesign of existing games · **Phase 8 until explicitly authorized**

**Operator clarifications (2026-12-01):** casual default **25** points; presets 25/50/75/100/150 + custom; negative scores; local H2H + vs computer; full save/resume/replay; CSI §6 authoritative (`official_rules_of_csi__08122025.pdf`).

---

## 0. Goal

Add **Straight Pool (14.1 Continuous)** as a fifth shipping discipline on the existing architecture:

- Same GameSession authority, physics engine, shot policy, presentation bridge, adapters, persist/replay path  
- New rules module + scoring/rerack lifecycle — **not** a second gameplay engine  
- Playable vs computer with coaching tips  
- Full regression protection for 8-Ball, 9-Ball, 10-Ball, One Pocket

---

## 1. Rules basis (CSI / BCA 14.1 Continuous)

Primary reference: CSI Official Rules — **14.1 Continuous** (also marketed as Straight Pool), plus applicable General Rules (call shot, successive fouls framework, etc.).

Implementation must document which CSI section each behavior maps to. Prefer CSI wording over informal “house” variants unless an admin option explicitly says otherwise.

### 1.1 Object of the game
- Call-shot game with balls 1–15 + cue ball  
- Score a predetermined point total before the opponent (configurable; common tournament default **150**; casual defaults may be lower)  
- One point per legally pocketed called ball; additional balls pocketed on a legal stroke also score one each  

### 1.2 Scoring (incl. negatives)
- Legal called pocket → +1 (and +1 per extra object ball on that stroke)  
- Standard foul → **−1** (score may go negative)  
- Opening-break violations and successive-foul / deliberate-foul penalties per CSI (including larger deductions such as −15 components where specified)  
- Pocketed balls on fouls / safeties are spotted, not scored (per CSI)

### 1.3 Call ball and pocket
- Must designate ball + pocket before the shot (obvious-shot exceptions follow CSI call-shot general rules)  
- Combinations / banks / kicks are legal; incidental details need not be nominated when CSI says so  
- Safety may be called instead of an object ball (inning ends; pocketed objects spotted)

### 1.4 Opening break
- Legal opening break requires either:
  - successfully pocketing a called ball, **or**
  - cue ball contacts a ball then a cushion, **and** two object balls contact a cushion  
- Break violations: score penalty + opponent options (accept table vs re-rack and re-break) per CSI  
- Scratch on legal opening break: foul / kitchen BIH / successive-foul counting as specified  

### 1.5 Fourteen-ball rerack
- After 14 balls are pocketed, pause; rack the 14 with **apex vacant**; 15th ball (and cue) placement per CSI interference diagram  
- Continue the same game / same inning when rules allow — **rerack must not imply game/match reset** (already aligned with Play Unit hierarchy from Phase 4)  
- Handle 14th+15th pocketed on same stroke and all cue/15th interference cases from the CSI placement table  

### 1.6 Fouls and consecutive fouls
- Apply CSI foul definitions (no cushion after contact, scratch, jumped balls, etc.)  
- Successive fouls across successive **shot attempts** (not merely innings): warn-on-two where required; third successive foul triggers the enhanced penalty + opponent options / possible re-rack + opening-break requirements  
- Deliberate foul special penalty path (CSI 14.1 deliberate foul)  

### 1.7 Stalemate
- Referee-style stalemate handling (announce → limited turns → re-break) — implement a practical session/host equivalent suitable for local play  

---

## 2. Architecture integration

| Layer | Approach |
| --- | --- |
| Discipline id | Add `straightpool` (or `fourteenone`) to shipping set + hub mode card |
| Rules | New `rules/straightPool.js` (or `fourteenOne.js`) via `getDisciplineRules` — same settle / decision contracts as other disciplines |
| Physics | Unchanged `poolPhysics` / `simulateFrame` |
| Shot policy / timing | Existing shipping-local + session policy |
| GameSession | Extend START_TABLE_RACK / rerack paths for 14-ball continuous rack; no dual engine |
| Match format | Points-to-win config (not only race-to-N games) — keep match lifecycle compatible |
| AI | Extend `computerOpponent` with Straight Pool call + run/safety heuristics (preserve other disciplines) |
| Coaching | New tip keys / tutorial steps for 14.1 |
| Persist / replay | Discipline included in Phase 6 checkpoints automatically once rules/table serialize |

---

## 3. Player-facing deliverables

- Mode entry on Play Pool menu (tutorial + play), consistent with existing cards  
- Configurable points-to-win in setup (defaults documented)  
- HUD: running scores (including negatives), successive-foul markers, points remaining  
- Computer opponent + tips  
- Save/resume/replay works for Straight Pool like other disciplines  

---

## 4. Suggested sequence

| Step | Work | Risk |
| --- | --- | --- |
| A | Rules module skeleton + scoring / foul math fixtures | Med |
| B | Opening break + call-shot settle path | Med |
| C | 14-ball rerack + interference placements | High |
| D | Successive / deliberate foul penalties + decisions | Med–high |
| E | Points-to-win match clinch + HUD / setup | Low–med |
| F | AI + tips + tutorial steps | Med |
| G | Hub integration + persist smoke | Low |
| H | Focused 14.1 tests + full suite/build/smoke; PHASE7_REPORT | Low |

Stop after H. No Phase 8 work.

---

## 5. Verification (proposed)

- Unit fixtures for scoring (incl. negatives), break violations, successive fouls, rerack placements  
- Session integration: full short game to points-to-win  
- Regression: existing four disciplines remain green (437+ baseline)  
- Persist: save/resume mid-run and after rerack  
- Browser smoke: play Straight Pool vs computer briefly  

---

## 6. Explicit non-goals

- Online multiplayer / lockstep  
- Changing physics constants for other games  
- Replacing CSI with informal bar rules by default  
- Cloud saves / ranked ladders  

---

## 7. Gate

**Closed — Phase 7 Accepted.** Implementation A–H + post-test gameplay fixes complete.  
**Do not begin Phase 8 / private online multiplayer until explicitly authorized.**
