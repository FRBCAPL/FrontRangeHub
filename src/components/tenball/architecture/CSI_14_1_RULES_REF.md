# CSI 14.1 Continuous — Rules Reference (Phase 7)

**Authoritative source:** Official Rules of CueSports International  
**Edition used:** `official_rules_of_csi__08122025.pdf` (published at [playcsipool.com/bcapl-rules.html](https://www.playcsipool.com/bcapl-rules.html))  
**Effective note on cover:** June 1, 2023 (revision-phase document)  
**Primary section:** Section 6 — 14.1 Continuous  
**Also apply:** General Rules (Section 1) where Section 6 references them (call shot, safeties, successive fouls framework, deliberate foul acts, spotting)

Where this document or code conflicts with CSI, **CSI wins**.

---

## Section 6 map → implementation

| CSI | Topic | Implementation notes |
| --- | --- | --- |
| 6-1 | Game / continuous 14 then rerack | `straightpool` discipline; points-to-win; same game across physical racks |
| 6-2 | Opening rack (1 & 5 rear corners) | `createStraightPoolRack` |
| 6-3 | Opening break requirements | (a) called ball in called pocket OR (b) after cue–object contact, cue + ≥2 object balls each hit a cushion |
| 6-4 | Opening break violation (−2; not successive) | Decision: accept table / require rerack |
| 6-5 | Legal break + foul (−1; successive) | Spot pocketed; scratch → kitchen BIH |
| 6-6 | Foul + break violation (−2 as violation only) | Opponent: kitchen BIH or require rerack |
| 6-7 | Continuing play | Any object legal; legal pocket continues inning |
| 6-8 | Subsequent racks | Apex vacant; inning continues; not required to shoot 15th |
| 6-9 / Fig 6-2 | Interference placements | `resolveSubsequentRackPlacement` |
| 6-10 | Illegally pocketed | Spot; no extra penalty; safety pocket = illegal |
| 6-11 | Safety | Explicit call; ends inning; must still be legal shot or foul |
| 6-12 | Scoring | +1 called + +1 each additional legal pocket same stroke |
| 6-13 | Foul penalty | −1; opponent takes cue in position unless scratch/jump/deliberate/3rd successive |
| 6-14 | Deducting points | Negatives allowed |
| 6-15 | Scratch / jumped cue | Kitchen BIH |
| 6-16 | Jumped object | Foul; spot jumped ball; cue in position |
| 6-17 | Deliberate foul | −1 + −15; options; **does not** count or reset successive fouls |
| 6-18 | Three successive fouls | Foul pts + −15; must full 15-ball rerack + opening break req. **Not** rotation game-loss |
| 6-19 | Jump cue only | Documented; not heavily enforced in casual UI |
| 6-20 | All balls in kitchen + kitchen BIH | Spot nearest object on request |
| 6-21 | Stalemate | Practical local: scoreless-inning tracker → announce → re-lag / re-break |

### General Rules used

| CSI | Topic |
| --- | --- |
| 1-16 | Calling ball and pocket (+ obvious-shot exceptions) |
| 1-17 | Calling a safety (applies to 8-Ball and 14.1) |
| 1-22 | Successive fouls framework (count; game-specific penalty at three) |
| 1-40 | Deliberate foul acts (classification); 14.1 uses 6-17 penalties |
| 1-46 | Spotting balls |

---

## Figure 6-2 (subsequent rack interference)

Cue columns: **in rack / triangle interference** | **blocking head spot** | **elsewhere**

| 15th ball | Cue in rack | Cue blocking head spot | Cue elsewhere |
| --- | --- | --- | --- |
| In rack / triangle interference | 15th → foot spot; cue → kitchen | 15th → center spot; cue stays | 15th → head spot; cue stays |
| Pocketed | 15th → foot spot; cue → kitchen | 15th → foot spot; cue stays | 15th → foot spot; cue stays |
| In kitchen (not head spot) | 15th stays; cue → head spot | Both stay | Both stay |
| Blocking head spot | 15th stays; cue → center spot | Both stay | Both stay |
| Elsewhere (not kitchen/rack) | 15th stays; cue → kitchen | Both stay | Both stay |

When both are pocketed on the same stroke that completes the 14, treat 15th as **pocketed** (full 15-ball rack; still played as ordinary continuation, not a new opening break).

---

## Referee-dependent / not fully automated

Documented limitations (digital local play):

1. **Deliberate foul (1-40)** — many acts require referee judgment (marking table, moving balls by hand, etc.). App provides an explicit “deliberate foul” path when asserted; does **not** auto-classify every tactical miss as deliberate.
2. **Obvious shot disputes (1-16)** — local play uses explicit call UI; obvious-shot waiver is best-effort.
3. **Stalemate judgment (6-21)** — no human referee; use consecutive scoreless-inning heuristic + optional mutual accept.
4. **Jump-shot cue requirement (6-19)** — not instrumented.
5. **Coaching / marking / non-player interference** — out of scope for casual local.

---

## Design choices (operator Phase 7 clarifications)

- Player-facing name: **Straight Pool (14.1 Continuous)**
- Discipline id: `straightpool`
- Casual points default: **25**; options 25 / 50 / 75 / 100 / 150 / custom
- Negative scores allowed
- Local H2H and vs computer
- Single points-target game (physical racks ≠ match games)
- Save / resume / replay from launch
- Physics engine unchanged (except optional physical-result fact `cueRailAfterContact` derived from existing events)
