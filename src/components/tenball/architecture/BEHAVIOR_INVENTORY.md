# Play Pool — Behavior Inventory (Phase 1)

Documented from source as of checkpoint `play-pool-arch-phase0-checkpoint`.  
This is **current behavior**, not CSI aspirational rules. See `RULES_COMPLIANCE.md` for gaps.

## Shared platform

| Behavior | Implementation notes |
| --- | --- |
| Entry | `#/play-pool` via `TenBallTutorial`; redirect from `#/tenball-tutorial` |
| Disciplines | 10-Ball, 9-Ball, 8-Ball, One Pocket (`gameRules.js`) |
| Modes (today) | Menu, tutorial/lesson overlay, local play, vs computer |
| Match format | Race formats via `matchFormat.js`; alternate/winner break |
| AI | `computerOpponent.planComputerShot` → sets aim/power/english → `handleShoot` |
| Coaching | Table tips + sticky foul notices; mute per seat |
| Admin | Tip/mode/difficulty toggles in `playPoolAdminStore` |
| Visits | `play_pool_page_visits` via visit tracker |

## 10-Ball

| Topic | Current behavior |
| --- | --- |
| Rack | Triangle; 1 apex, 10 center, 2/3 back corners; position jitter + shuffle (`Math.random`) |
| Break | Kitchen; must hit 1 first; pocket or ≥4 object balls to cushion; cue cushion-before-rack foul |
| Push-out | First shot after break (legal **or** foul/BIH); only scratch is foul during push-out; opponent accept/return |
| Call shot | Required in play (not break/push-out); illegal pocket → opponent accept or make shooter re-shoot; money ball spotted if illegal |
| Rotation | Lowest ball first |
| Win | Legally pocket called 10 |
| Three fouls | Consecutive fouls; warning at 2; loss at 3 only if warned |
| Foul penalty | Ball in hand anywhere |

## 9-Ball

| Topic | Current behavior |
| --- | --- |
| Rack | Diamond; 1 apex, 9 middle; random rest + jitter |
| Break | Same cushion/1-first pattern as 10; win on break if 9 legally down |
| Push-out | Same as 10-Ball |
| Call shot | Off |
| Win | Legally pocket 9 (incl. early 9 on legal hit) |
| Illegal 9 | Spotted |
| Three fouls | Same as 10-Ball |
| Foul penalty | Ball in hand anywhere |

## 8-Ball

| Topic | Current behavior |
| --- | --- |
| Rack | Triangle; 8 center; opposite groups in back corners; jitter |
| Break | Contact rack; pocket or ≥4 cushions; 8 on break spotted; no push-out |
| Open table | Until legal group ball pocketed after break |
| Groups | Assigned from first group ball pocketed on legal shot |
| Call shot | Required in play; obvious auto-fill; banks/kicks/combos expected called |
| Continue | Pocket own (or open) group ball |
| Win | Legal called 8 in called pocket when on 8 |
| Loss | Early 8; wrong pocket; no call; 8 with last group ball; 8+foul/scratch (`eightPocketOutcome`) |
| Foul with 8 up | BIH anywhere (not loss) |
| Three fouls | Off |

## One Pocket

| Topic | Current behavior |
| --- | --- |
| Rack | 15-ball triangle (shared 8-ball style rack helper) |
| Pockets | Breaker chooses foot corner; opponent gets other |
| Break | Score in own pocket OR contact then cushion |
| Scoring | Own pocket continues; opponent pocket scores for them; other pockets illegal → spot at inning end |
| Fouls | Spot one / owe one; scratch → BIH kitchen; most fouls leave table in position |
| Three fouls | On (with warning) |
| Win | Race to 8 with no owes |

## Controls (all)

Aim (mouse/touch/stick), Lock Aim, power ladder, spin, timing meter (human), Shoot. Landscape layout for phone. Timing difficulty from `shotTimingDifficulty.js` (policy layer — already separate from physics constants file partially).
