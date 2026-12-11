# Play Pool — XP, Levels & Achievements Plan

**Status:** Design approved in discussion (Dec 2026). **Not implemented.** Build only when explicitly authorized.

Goal: progression is a central feature of Play Pool — players should feel rewarded every session, including when they lose.

---

## 1. Three separate systems

| System | Measures | Can go down? | Source |
|---|---|---|---|
| **XP & Levels** | Participation, accomplishments, longevity | Never (admin adjustments only) | XP ledger |
| **Skill rating** (later) | Competitive ability, matchmaking, handicaps | Yes | Online, server-verified racks only |
| **Achievements** | One-time milestones | Never | Achievement records (may grant XP through the ledger) |

A high level means "played a lot and well", not "is better than you".

---

## 2. Level curve and tiers

**XP to next level:** `ceil(100 + 3L + 0.25L²)` — start at Level 1 with 0 XP.
**After Legend:** unlimited levels at a fixed **1,940 XP** per level (the Level 80 requirement).

| Tier | Starts at level | Total XP | Next-level XP at tier start |
|---|---|---|---|
| Novice | 1 | 0 | 104 |
| Rookie | 11 | 1,265 | 164 |
| Banger | 21 | 3,355 | 274 |
| Shooter | 31 | 6,770 | 434 |
| Runner | 41 | 12,010 | 644 |
| Shark | 51 | 19,575 | 904 |
| Hustler | 61 | 29,965 | 1,214 |
| Pro | 71 | 43,680 | 1,574 |
| **Legend** | **81** | **61,220** | 1,940 (fixed thereafter) |

Display after Legend: "Legend · Lv 84".

**Lock the curve at launch.** Changing it later shifts everyone's level; rebalance with award values (versioned policy) instead.

### Progression targets (met by simulation)

| Profile | Assumption | Legend (30% / 50% / 70% win rate) | Target |
|---|---|---|---|
| Casual | 4 games/day, 3 days/wk, 75% CPU / 25% online | 15.7 / **14.1** / 13.0 months | 12–18 months |
| Regular | 5 games/day, 5 consecutive days/wk, 50% CPU / 40% online / 10% local | 7.5 / **6.7** / 6.2 months | 6–9 months |
| Heavy | 20 games/day, 6 days/wk, 40% CPU / 60% online | 54 / **48** / 44 days | 1–2 months |

Time to each tier at 50% win rate:

| Profile | Rookie | Banger | Shooter | Runner | Shark | Hustler | Pro | Legend |
|---|---|---|---|---|---|---|---|---|
| Casual | 9d | 21d | 44d | 2.7mo | 4.4mo | 6.8mo | 10.0mo | 14.1mo |
| Regular | 3d | 10d | 19d | 37d | 2.0mo | 3.3mo | 4.7mo | 6.7mo |
| Heavy | 1d | 3d | 5d | 10d | 16d | 23d | 34d | 48d |

Simulation assumptions (re-run with real data once shot stats are being saved): ~4 legal balls per player per game, 20% good breaks, 8% run-outs, 2% break-and-runs, 50% no-foul games, ~2 XP/game from occasional races, one-time achievements spread over month one (casual 800, regular 1,350, heavy 1,600). Expected XP per game at 50% wins: ~59 vs CPU, ~71 online, ~29 local two-player.

Abuse check:

| Scenario | Max XP/day incl. bonuses | Time to Legend |
|---|---|---|
| Heavy player, all vs CPU | ~1,030 | ~57 days |
| CPU farmer (60+ games/day) | ≤1,345 (hard cap) | ~45 days |
| Local two-player only | ≤445 | ~4.5 months |
| Colluding online accounts | ≤3,645 (review threshold) | ~17 days, flagged for review |

---

## 3. XP award table (policy v1)

Callers submit **facts**, never XP amounts. The award function computes XP.

| Award | XP | Applies to | Eligibility |
|---|---|---|---|
| Game completed | 25 | All games, both players | Game reached a legal rules result |
| Game won | +25 | All | Same |
| Online win vs a person | +25 | Online only | Subject to same-opponent limits |
| Legal ball pocketed | 2 each | Caps per game: 8-ball 8, 9-ball 9, 10-ball 10, One Pocket 8 | Credited to the shooter. Straight Pool: see §5 |
| Good break (3+ balls) | +10 | 8/9/10-ball | Legal break |
| Run-out (cleared 3+ balls to win) | +40 | 8/9/10-ball | Not combined with break-and-run |
| Break-and-run | +50 | 8/9/10-ball | Replaces run-out |
| Golden break | +25 | 9-ball (and 8-ball if 8 on the break wins) | Stacks with break-and-run |
| No fouls | +10 | All | Player took at least 4 shots that game |
| Challenge table defense | +15, +5 per further streak win, max +40 | Challenge tables | §7 |
| Match completed (race of 2+) | +20 | Both players | Every game in the match was individually awarded |
| Match won | +30 | Races of 2+ | Same |
| Close loss | +15 | Races of 3+ | Lost the deciding game when both players were one game from winning |
| First game of the day | +25 | Any eligible game | Once per day |
| First win of the day | +50 | Any eligible win | Once per day |
| Daily streak | +10 per consecutive day, max +70 | Days with at least one eligible game | §6 |

**Participation rules never invalidate legal results.** A break-and-run or golden break where the opponent never shot counts in full, and the opponent still gets completion XP. The 4-shot minimum applies only to the no-fouls bonus. The only other activity checks are for forfeits and early abandons (§7).

---

## 4. Achievements (separate system, XP via ledger)

| Achievement | XP | Eligible modes |
|---|---|---|
| **Founding Player** | 0 (badge only) | §10 |
| Complete each discipline tutorial | +50 each (×5) | Any (needs a new tutorial-completed signal) |
| First win in each discipline | +100 each (×5) | CPU or online |
| Explorer — complete a game in all five disciplines | +250 | Any except local two-player |
| First break-and-run / first golden break | +100 each | CPU or online |
| Straight Pool high run 14 / 25 / 50 / 100 | +50 / +100 / +200 / +500 | CPU or online |
| One Pocket 8-and-out | +150 | CPU or online |

Skill achievements don't count from local two-player (easiest mode to fabricate).

---

## 5. Discipline balance — measure, don't assume

Data source: `play_pool_play_sessions` (discipline, mode, started_at, last_seen_at, ended_at, rack_count, shot_count). Admin-only read. Run in the Supabase SQL editor:

```sql
select discipline, mode,
  count(*) as sessions,
  sum(rack_count) as racks,
  percentile_cont(0.5) within group (
    order by extract(epoch from (coalesce(ended_at, last_seen_at) - started_at)) / 60.0 / rack_count
  ) as median_min_per_rack,
  percentile_cont(0.5) within group (order by shot_count::numeric / rack_count) as median_shots_per_rack
from public.play_pool_play_sessions
where tenant_id = 'frpl' and lesson = false and rack_count > 0
  and mode in ('solo_cpu', 'local_h2h', 'online_private')
  and coalesce(ended_at, last_seen_at) - started_at between interval '1 minute' and interval '4 hours'
group by discipline, mode
order by discipline, mode;
```

Caveats: sessions include idle time (cross-check with shots per rack). For Straight Pool, `rack_count` likely counts finished games, not re-racks — use shots. Average balls per rack comes from `play_pool_match_results.details` once that migration is applied.

Calibration:
1. 9-ball is the reference.
2. Each discipline gets a **time weight** = median minutes per rack ÷ 9-ball's, clamped to 1.0–3.0. It multiplies only the completion and win awards.
3. **Straight Pool:** each 14 points = one rack-equivalent, earning completion XP × weight, max 10 rack-equivalents per game. No per-ball XP (high-run achievements instead).
4. Target: XP/hour for an average (50% win) player within ±15% across disciplines.
5. Re-calibrate after ~30 days of real data with a new policy version.

Provisional weights if data is insufficient at launch: 8/9/10-ball 1.0, One Pocket 1.6, Straight Pool 1.0 per rack-equivalent.

Exploration: Explorer achievement, first-win-per-discipline, and later a rotating "game of the day" (+25% XP in one discipline).

---

## 6. Order of operations (per completed game)

1. **Base items** from the award table, with per-discipline caps and time weights.
2. **Mode multiplier:** online 1.0, vs computer 1.0, local two-player 0.5. Base items only.
3. **Same-opponent limit (online):** from the 11th game vs the same person that day, the two win items are halved; from the 21st, win items stop. Completion and ball XP continue.
4. **Daily pools:**
   - **Verified (online):** full XP to 2,000/day, then 50%. Above **3,500/day**, awards are held for admin review instead of credited.
   - **Unverified — vs computer:** full XP to 600/day, then 50%. **Hard cap 1,200/day.**
   - **Unverified — local two-player:** **hard cap 300/day** (after the 50% multiplier). Also counts toward the 1,200 unverified cap.
5. **Rounding:** floor each item after multipliers. Never negative.
6. **Daily bonuses** (first game, first win, streak): once per day per account, from the first eligible game. Not multiplied or capped (fixed maximum 145/day). A game that earned 0 because of a cap still counts as play for the streak.
7. **Achievement XP:** never multiplied or capped (each is one-time).
8. **Day boundary:** midnight in the tenant's time zone (Mountain Time for Front Range), stored per tenant.

---

## 7. Award eligibility

| Situation | Outcome |
|---|---|
| Normal game end | Full items for both players |
| Race in progress | Each game awarded at its end; match items at match end (§9) |
| Draw (where rules allow) | Completion and ball XP only |
| **Online forfeit** (player leaves or reconnect window expires) | Leaver: nothing for the current game; finished games keep their XP. Stayer: completion + win for the current game only if it had ≥ 6 shots; match items only if at least one full game was played |
| Disconnect then reconnect in time | Normal |
| Abandoned (back to menu, both leave, browser closed) | Finished games keep XP; unfinished game and match items get nothing |
| **Game menu — Reset game / Reset match / Edit match (local)** | Reset: nothing for the unfinished game. Edited scores never create awards (match items require every game to be individually awarded) |
| Save & pause, then resume | Same match ID — awards continue without duplicates |
| Rematch | New match ID; same-opponent daily count continues |
| Tutorial / replay / spectating | No game XP; tutorial completion = achievement only |
| Guest | Nothing (Founding Player still applies after signing up during beta, §10) |
| **Challenge-table streaks** | Defense bonus to the table holder per challenger beaten: +15, then +5 per further consecutive win, max +40. Resets on losing the table or leaving. Max 3 defense bonuses per day vs the same challenger. The losing challenger still gets normal game XP |

---

## 8. Ledger, atomicity, versioning, permissions

### Tables
- **`play_pool_xp_ledger`** (append-only): `id`, `tenant_id`, `user_id`, `award_key` (unique), `policy_version`, `source_type` (`online_match` / `local_match` / `achievement` / `daily` / `historical` / `adjustment`), `source_id`, `game_index`, `reason`, `amount`, `trust` (`server` / `client` / `historical`), `meta` jsonb (the facts), `created_at`.
- **`play_pool_xp_totals`**: `user_id`, `xp`, `level`, `tier`, `updated_at`. Public read (for badges).
- **`play_pool_xp_daily`**: per user per day — verified XP, CPU XP, local XP, bonus flags, same-opponent counts. Keeps caps fast without summing the ledger.
- **`play_pool_xp_policy`**: `version`, `config` jsonb (award values, caps, weights), `active_from`. Immutable once written.

### One atomic award function — `play_pool_award_game(facts)`
In a single transaction:
1. Lock the user's totals row (`SELECT … FOR UPDATE`) so concurrent awards for one user serialize.
2. Compute items from the facts with the active policy.
3. Insert ledger rows `ON CONFLICT (award_key) DO NOTHING`; only inserted rows count.
4. Update daily counters and totals (including level), return the itemized list.

All or nothing.

### Award keys (distinguish each game in a race)
- Game items: `<online|local>:<matchId>:g<gameIndex>:<userId>:<reason>` (`gameIndex` = games already completed in the match).
- Match items: `<online|local>:<matchId>:match:<userId>:<reason>`.
- **Do not include the policy version in the key** — a policy change must never double-award a game.

### Versioning
Every row records its `policy_version`. Changes apply going forward only; history is never recalculated, only corrected with `adjustment` rows.

### Permissions (least privilege)
- Players: read own ledger rows and everyone's totals. No direct inserts or updates.
- **Local awards:** a client-callable variant accepting only `solo_cpu` / `local_h2h` facts, always `trust = client`, with plausibility checks (balls per rack, wins within race length, sequential game indexes).
- **Online awards:** only from the match server. The client variant rejects online modes.
- **Match server access — recommended: an awards-only Supabase Edge Function.** The match server signs requests with a dedicated shared secret (plus timestamp and unique request ID). The Edge Function can only call the award function with `trust = server`. The service-role key never leaves Supabase (fits the existing `usapl-fargo-rosters` pattern).
  - Alternative: a dedicated Postgres role (`play_pool_awarder`) with EXECUTE on the award function only, via direct connection.
  - Least preferred: server-signed results relayed by clients (players could withhold their own results).
- **Badges:** a public read-only view of user, level, tier and Founding Player status. The match server reads it with the anon key it already has.

### Trust
- Online awards come exclusively from the authoritative match server, which runs the rules engine and sees every shot. Run the existing shot-stats tracker server-side for online shot facts.
- Local awards are explicitly unverified and capped (§6).
- Existing `play_pool_match_results` rows stay as personal stats; XP never reads them (except the one-time historical grant).

---

## 9. XP during races

- Game items are written as soon as each game ends:
  - **Online:** match server on game completion, using its own shot stats.
  - **Local:** browser submits that game's facts.
- Match items at match end.
- **Local match IDs** become a random ID created at match start (today's ID is built from the score).
- UI: small "+XP" panel after each game, full summary at match end.

---

## 10. Founding Player

### Badge (achievement, no XP)
- **Eligibility:** registered account that completed at least one game reaching a legal result **while beta was active**. Tutorial and replay don't count.
- **Beta status lives on the server.** Today it's a client constant (`PLAY_POOL_BETA = true` in `src/components/tenball/playPoolBeta.js`). Add a `play_pool_program_status` table (`beta_active`, `beta_ended_at`). The beta banner reads it; the award function checks it in the same transaction.
- **Ending beta:** a single admin action records the end time. A trigger prevents reopening. No badge can be granted after that time.
- **Existing players:** backfill at launch from any signed-in user with a saved match result or a play session with at least one rack. Afterwards, grant automatically on the first qualifying game during beta.
- Guests who sign up while beta is running qualify by finishing one game signed in.
- Shown independently of level, everywhere levels appear. Permanently exclusive.

### Historical XP grant (separate from the badge)
- Cutoff: the moment the XP system launches.
- 25 XP per previously recorded game, max 5,000. Games counted from each saved result's `wins` (player 1 + player 2); rows without wins count as 1 game.
- One-time, idempotent: award key `founding-grant:<user>`, `trust = historical`, run once at launch.
- Players who start after launch get the badge (if beta is still on) but no historical XP.

---

## 11. Display

- **Stats modal:** profile header — level, tier, Founding Player badge, progress bar ("485 / 700 XP to Level 25").
- **End of game / match:** itemized XP breakdown (Game completed +25, Victory +25, …), total, progress bar. Online: line items sent by the match server after the awards are saved. Local: returned by the award function. Offline: "XP pending", reconciled later (award key makes retries safe).
- **Level-up:** short celebration; bigger one for a new tier (name + badge).
- **Badges** (level + tier) in chat, the "here now" list, challenge-table seats and line, and player cards. The match server looks up level once on join and includes it with name and player/guest role; refresh after level-up.
- **Guests:** keep the yellow "guest" tag, no level.

---

## 12. Required fixes before XP launches (phase 0)

1. **Race length bug.** `src/components/tenball/stats/recordFinishedMatch.js` reads `format.to` / `raceTo` / `of` / `bestOf`, but match settings use `length`, so races save as `race-?`. Fix to use `length`. Repair existing rows: `race-` + the higher of the two win counts (winner's wins = race length). Best-of rows can't be repaired exactly.
2. **Challenge-table mode.** Add `online_public` to the CHECK constraints of `play_pool_match_results` and `play_pool_play_sessions`, and record it for challenge tables (today everything online saves as `online_private`).
3. **Random match IDs** created at match start (§9).
4. **Tutorial-completed signal** (§4).

---

## 13. Build order

0. Phase 0 fixes (§12) + run the duration query (§5).
1. Policy, ledger and award function; local awards; stats-modal profile; end-of-game breakdown.
2. Awards Edge Function + online awards from the match server; badges in chat, presence and tables.
3. Achievements, Founding Player badge + historical grant, beta status table, streaks.
4. Skill rating (separate project, online racks only).

---

## 14. Open decisions

- Run the duration query before launch, or launch with provisional weights (§5)?
- Confirm the Edge Function approach for match-server access (§8).
- Re-run the progression simulation with real shot-stat averages once the `details` migration is live.

## Prerequisites already pending

- Run `supabase-migrations/play-pool-match-details-2026-12.sql` (adds `details` to match results — needed for calibration).
