# Phase 3C Acceptance Checkpoint

**Date:** 2026-11-29  
**Status:** **Accepted** after operator manual smoke of 8 / 9 / 10-Ball plus documentation of post-smoke fixes.  
**Tag:** `play-pool-arch-phase3c-accepted`

---

## 1. Operator smoke (migrated disciplines)

| Discipline | Result |
| --- | --- |
| 8-Ball | Played OK after illegal-break fix |
| 9-Ball | Played OK after push-out + tip-order fixes |
| 10-Ball | Played OK (same push-out / tip path as 9) |
| One Pocket | Not required for 3C acceptance; baseline rack before 3D extract (operator) |

---

## 2. Minor fixes during manual testing

| Fix | Layer | Rules / architecture impact | Regression coverage |
| --- | --- | --- | --- |
| **CSI 8-ball illegal break (2-3-3)** — re-rack choice (incoming / original), **not** BIH; illegal break takes precedence over concurrent scratch | Rules (`eightBall.js`) + host decision UI + foul presentation | Aligns shipping with CSI; no BIH outcome on illegal break; uses existing `REQUEST_DECISION` / `applyDecision` contracts | `rules.phase3c.test.js`: illegal break no BIH; scratch+illegal; resolve re-rack; presentation copy |
| **Push-out only on first shot after break** — clear `pushOut.available` when first play stroke settles (was re-offered via host sync) | Rules (`rotation.js` + `clearPushOutOffer`) | Corrects state ownership; no new outcome types | `rules.phase3b.test.js`: first play after break clears push-out |
| **Pro tip before Push Out? card** — defer offer until tip/splash dismissed; tip z-index above decision overlay | Host UI only (`SimplePoolGame.jsx`, `ContextualTip.module.css`) | No rules change | Manual (host sequencing); not asserted in Node |
| **Hit meter above Shoot button** — increase bottom padding on timing meter wrap | Host CSS only (`ShotTimingMeter.module.css`) | No rules / physics change | Manual / visual |

### Architecture review

- No physics changes.  
- No dual-authority settle reintroduced.  
- Illegal-break and push-out clear use existing outcome / decision machinery.  
- Tip order and meter position are presentation-only.

---

## 3. Automated suite

`npm run test:play-pool` — full suite green after these fixes (see Phase 3C report test count at acceptance commit).

---

## 4. Authorization for Phase 3D

Phase 3C accepted. **Phase 3D (One Pocket extraction) authorized only.**  
Do not start Phase 3E until separately approved.
