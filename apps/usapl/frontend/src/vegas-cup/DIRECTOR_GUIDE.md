# 2026 FRUSAPL Vegas Cup — Director Operating Guide

**Where:** Log in as admin → USAPL → admin tabs → **Vegas Cup** (`/#/usapl/admin/vegas-cup`).
Use **one laptop / one browser window** to run the event. Keep it plugged in.

## Before the day
1. Run a full practice: **Create an event** with **Rehearsal / practice event** ticked. Play it to the end, refresh the page mid-way, and try **Download backup** / **Restore from backup**.
2. Create the real event (rehearsal box unticked).

## Setup (Setup tab)
1. **Participating teams** — tick **Playing** for each team, tick **Division winner** for the (up to 4) division winners. Add missing teams with **Add team**. Press **Confirm field**.
   - Preliminary teams (non-division-winners) must number 3–5.
2. **Preliminary draw** — press **Perform draw** (random A–E). **Redraw** is allowed until you start.
3. **Start tournament** — locks the field and draw.

## Running matches (Control tab)
- **Ready** shows matches whose teams are known and free. Assign a table yourself, then press **Start match**. A team can never be in two matches at once. **Undo start** if you started the wrong one.
- **Enter result** → **Review** → **Confirm**.
  - Preliminaries (8-ball): enter both teams' actual scores at clinch. Ties are refused — settle under USAPL rules first.
  - Main bracket (upper 8-ball, lower and M8 10-ball): select the winner only.
  - **Forfeit**: pick the team that forfeited (loss for them, win for opponent, no score). **Double forfeit**: both take a loss, neither advances.
- Lower bracket runs in rounds (M9–M10, M11–M12, M13, M14). A round is paired only when all its teams are known, so it may wait for an upper match to finish. If a round is short of teams it is re-paired: the bye goes to the team with the fewest byes so far (rematches avoided). A team alone in a round shows **Advances**.
- Every preliminary match must finish before the main bracket opens. The bracket is built automatically (division winners in separate opening matches, byes filled, waiting team chosen for M8 when 9 teams).
- **Director attention needed** (red box) appears for anything the rules leave to you, e.g. a double forfeit where both teams could take one lower-bracket spot — press **Place [team]** for the one who continues, then withdraw or disqualify the other on the Teams tab.

## Corrections
- Press **Correct result** on a completed match. Allowed only if no affected later match has started; otherwise it is blocked and the affected matches are named. Preliminary results lock once the first main-bracket match starts. All changes are kept in the **Log** tab.

## Results tab
- Live totals, standings (teams out in the same round share a place, e.g. T-5th; the two qualifiers show **Q**), per-team stats (prelim record and points, bracket record, byes, forfeits) and every result. **Copy results** puts a plain-text summary on the clipboard for posting.

## Archive / remove events (event list)
- **Archive** hides an event in a folded "Archived" list (Restore brings it back) and takes it off the public page and TV board. Needs `supabase-migrations/usapl-vegas-cup-archive-2026-12.sql` once.
- **Remove** deletes permanently. A backup file downloads first; real (non-rehearsal) events require typing DELETE. Close the event in any other window before archiving or removing it.

## TV display (public, no login)
- Open **`/#/usapl/vegas-cup/tv`** on the TV's browser: it shows the newest non-rehearsal event. The **TV display** button on an event opens that specific event (use it for rehearsals).
- Read-only; updates within a second or two of each saved change (no constant refreshing). If its live connection drops it checks every 15 seconds until reconnected, and keeps showing the last update with "Reconnecting…" if the venue Wi-Fi is down. Press **Full screen** once.
- The Vegas Cup page shows the same board in a **Vegas Cup Bracket** card once the draw is made.
- Shows prelim standings during the preliminary round, then the bracket with Now playing / Up next / Latest results, then the qualifiers and final standings.
- Requires `supabase-migrations/usapl-vegas-cup-public-board-2026-12.sql` (one-time).

## Withdrawals / disqualifications (Teams tab)
- **Withdraw** or **Disqualify** removes the team immediately. Finished results stay. A match they are playing becomes a forfeit win for the opponent; their later matches become byes. After a team has qualified, this is blocked — decide manually.

## The finish
- When only two teams remain eligible, **Vegas qualifiers** appears on Control (upper-bracket survivor and lower-bracket survivor). There is no championship match and no reset.

## Saving and problems
- Every action saves to the server automatically. The bar at the top shows **Saved · revision N** or **NOT SAVED** (red).
- **NOT SAVED / offline, retrying**: keep working; it saves when the connection returns. **Retry save now** forces it. Don't close the window while it says NOT SAVED.
- **Another window saved this event**: you edited from two places. Press **Reload**; redo the last action if needed.
- After a crash or refresh with unsaved work, you'll be asked: **Restore and save them** (normal choice) or **Discard and use the saved event**.
- Press **Download backup** after the preliminaries and after each round. **Restore from backup** shows a preview before replacing anything.
