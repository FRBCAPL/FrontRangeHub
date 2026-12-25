# ItemSure Phase 0C corrections report — Count-session locking

**Date:** 25 December 2026  
**Scope:** Phase 0C correction C0C-01 only. Isolated implementation and synthetic testing. No production deployment.  
**Previous Codex verdict:** Phase 0C REQUIRES CORRECTIONS, 8.5/10.  
**Target:** FrontRangeHub ItemSure.

Previous implementation and audit reports were preserved, including `PHASE_0C_REPORT.md`.

No production database, production credential, live Clover request, commit, push, or deployment was performed.

Production protection is **not active**. Migration 62 has not been applied to any live ItemSure database.

---

## 1. Root cause of C0C-01

The historical `itemsure.guard_count_session_item` trigger reads the parent count session with a shared row lock:

```sql
select s.organization_id, s.status, s.created_at
  into session_row
from itemsure.count_sessions as s
where s.id = new.session_id
for share;
```

That lock is required under READ COMMITTED. `submit_count_session` and `cancel_count_session` update the same `count_sessions` row. While that update remains uncommitted, a concurrent count-item insert that reads without `FOR SHARE` can observe the previously committed `in_progress` status and accept another item. After the close commits, submitted totals can disagree with the actual item population.

Phase 0C rewrote `guard_count_session_item` so Demo Bar maintenance could delete sample count items without table-wide trigger disabling. The rewritten ordinary insert path kept the status check and dropped the shared lock:

```sql
select s.organization_id, s.status, s.created_at
  into session_row
from itemsure.count_sessions as s
where s.id = target_session;
```

The historical 60-migration baseline still contained `FOR SHARE`. The regression was introduced by unreleased migration 62.

---

## 2. Exact correction implemented

Ordinary count-item inserts now restore the historical shared session lock in `itemsure.guard_count_session_item`.

The Demo Bar maintenance DELETE path remains narrowly scoped:

- A DELETE looks up the parent session.
- If `itemsure.demo_maintenance_allowed` is true for that organization, the delete proceeds.
- Any other DELETE or non-INSERT operation is refused.

Ordinary INSERT then:

1. Reads `count_sessions` with `WHERE s.id = new.session_id FOR SHARE`.
2. Refuses a missing count.
3. Refuses a session whose status is outside `draft` / `in_progress`.
4. Rechecks `counts.create` authorization.
5. Continues the existing catalog snapshot and insert bookkeeping.

The physical counting system was not redesigned. `guard_count_entry` already retained `FOR SHARE` on its ordinary session read and was left unchanged.

---

## 3. Migration strategy and justification

Migration 62, `supabase-migrations/itemsure/20261225000200_demo_reset_guards.sql`, is untracked, uncommitted, and undeployed.

Local git evidence:

- `git ls-files` does not track the file.
- `git status` lists it as untracked.
- No commit exists for the Phase 0C migrations.

Production was not queried. Deployment status was established only from local repository state.

Because migration 62 remains an unreleased development migration, the correction was applied directly to that file. A 63rd forward migration was not added. The original 60 historical migrations remain unchanged.

---

## 4. Files created and modified

Created:

- `supabase-migrations/itemsure/verify/integration/tests/count-lock.mjs`
- `FrontEnd/apps/itemsure/docs/PHASE_0C_CORRECTIONS_REPORT.md`

Modified for this correction:

- `supabase-migrations/itemsure/20261225000200_demo_reset_guards.sql`
- `supabase-migrations/itemsure/verify/integration/run.mjs`
- `supabase-migrations/itemsure/verify/integration/orchestrate.mjs`

Previously created or modified Phase 0C files remain in the working tree. Previous reports were preserved. Unrelated applications were not changed.

---

## 5. Historical locking behavior comparison

| Source | Session lookup | Shared lock | Ordinary INSERT behavior |
|---|---|---|---|
| Historical `20261028000500_counting.sql` | `where s.id = new.session_id` | `FOR SHARE` | Concurrent submit/cancel blocks the insert; after commit the closed status is observed and the insert is refused |
| Uncorrected Phase 0C migration 62 | `where s.id = target_session` | absent | Concurrent insert can observe the earlier open status and succeed while close is uncommitted |
| Corrected migration 62 | `where s.id = new.session_id` on ordinary INSERT | `FOR SHARE` restored | Historical wait-then-refuse behavior is restored |

Historical function ending:

```sql
  where s.id = new.session_id
  for share;
```

Corrected ordinary INSERT path:

```sql
  select s.organization_id, s.status, s.created_at
    into session_row
  from itemsure.count_sessions as s
  where s.id = new.session_id
  for share;
```

Demo maintenance DELETE still returns `old` when the current transaction is the authorized wipe for that organization. That path is required so eligible Demo Bar reset can remove sample count items while protection triggers remain enabled.

---

## 6. Before-and-after regression evidence

The new concurrency tests use separate authenticated connections and poll `pg_stat_activity.wait_event_type = 'Lock'` rather than arbitrary timing delays.

**Before correction**, against uncorrected migration 62:

```text
node run.mjs --embedded --clean-only
```

Exit 1. Count-lock suite failed:

```text
uncommitted submission: concurrent item insert must wait for the closing transaction; saw accepted
```

The concurrent insert completed while submission was still uncommitted. Existing Phase 0C suites continued to pass on that uncorrected run.

**After correction**, against restored `FOR SHARE`:

- The same suite requires the concurrent insert to block.
- After submission or cancellation commits, the insert is refused with `This count is closed and cannot be changed.`
- Clean install, upgrade, Phase 0C, Phase 0A, recovery, and frontend verification all completed.

The tests detect the original Phase 0C regression and pass after the lock restoration.

---

## 7. Results for all eight mandatory scenarios

Harness suite: `count-item locking during submit and cancel`.

| # | Scenario | Result |
|---|---|---|
| 1 | Add item during uncommitted submission | Waited on the closing transaction. After commit, refused. Extra item was not stored. |
| 2 | Add item after committed submission | Refused. Submitted count records unchanged. |
| 3 | Add item during uncommitted cancellation | Waited on the closing transaction. After commit, refused. Extra item was not stored. |
| 4 | Add item after committed cancellation | Refused. Cancelled count records unchanged. |
| 5 | Add item to ordinary open count | Succeeded under existing `counts.create` authorization. |
| 6 | Submission totals and historical integrity | `counted_item_count + omitted_item_count` matched the submitted item population. Original item identities remained. Extra concurrent item was absent. |
| 7 | Eligible Demo Bar reset | Succeeded. Count and ledger protection triggers remained enabled (`tgenabled = 'O'`). Function definition still contains `FOR SHARE`. |
| 8 | Existing Phase 0C authorization scenarios | All existing mandatory Phase 0C tests continued passing. |

Each concurrent case used a storage-area count so the extra catalog item was not already present on the snapshot. Failure paths roll back open transactions and close the extra database clients.

Recorded suite outcomes:

- `1 add item during uncommitted submission waits and is refused`
- `6 submitted totals match the submitted item population`
- `2 add item after committed submission refused`
- `3 add item during uncommitted cancellation waits and is refused`
- `4 add item after committed cancellation refused`
- `5 add item to ordinary open count succeeded`
- `7 eligible Demo Bar reset succeeded with protections enabled`

---

## 8. Existing Phase 0C regression results

Clean install applied 62 migrations and passed:

- authorization and RLS
- business, count, and ownership isolation
- synthetic Clover records
- inventory preservation
- demo versus real business separation
- phase 0C demo bar authorization
- count-item locking during submit and cancel

Phase 0C suite results remained:

1. ordinary business reset refused
2. ordinary profile editing cannot grant demo eligibility
3. ambiguous `is_demo` organization reset refused
4. C1 reproduction preserves original business data
5. empty ordinary business cannot be automatically seeded
6. existing uncertain demo preserved
7. properly provisioned new demo opens successfully
8. eligible demo resets successfully
9. unauthorized member reset refused
10. nonmember reset refused
11. inactive owner reset refused
12. archived organization reset refused
13. real Clover connection reset refused
14. real Clover credential presence prevents reset
15. approved synthetic Clover demo remains functional
16. private destructive function access is restricted
17. failed reset preserves all historical records
18. unrelated business remains unchanged
19. concurrent independent business activity remains protected
20. concurrent demo requests remain consistent
21. database protections remain active throughout reset
22. legacy deterministic slug conflicts handled safely
23. clean install retained synthetic businesses and created provenance only for approved demos

Historical C1 remains reproducible on the 60-migration baseline:

- `resetSucceeded: true`
- `originalItemRemains: false`
- `beforeBalances: 2`

Corrected 60→62 upgrade:

- original businesses preserved
- provenance not backfilled (`provenanceBackfilled: 0`)
- ambiguous reset refused (`c1Refused: true`, `c1Preserved: true`)
- pre-upgrade Demo A preserved
- replacement demo created separately

Phase 0A split-upgrade preservation also passed: `sameOrg: true`, `sameBalances: true`.

---

## 9. Phase 0A compatibility results

Complete sequence `node run-full.mjs`:

```text
classification: BASELINE_REPRODUCED
identity: 0
cluster: 0
offline: 0
embedded: 0
extra: 1
problems: []
```

Established Phase 0A concurrency scenarios all passed, including approval/adjustment serialization, overlapping count approvals, transfers, planned transfers, package resize, default packages, first amounts, and duplicate item names. Concurrency fixture disposal left zero leftover records.

Legacy SQL failures remain visible:

- `inventory-ledger.sql`: `CHECK: a fractional Each adjustment was accepted`
- `counting-rls.sql`: `No items are kept, levelled, or stocked in that spot yet.`

`foundation-rls.sql` passed.

C1 is no longer an expected current-schema defect. Historical C1 is reproduced separately on the 60-migration baseline. Existing assertions were not weakened.

---

## 10. Phase 0B recovery results

Recovery unit tests: 10/10 passed.

Recovery rehearsal: `RECOVERY_VERIFIED`.

- Historical comparison matched.
- Timestamp comparison matched, 381 native timestamps.
- Post-recovery inventory operations passed.
- Clover replay produced no duplicate deduction.
- Concurrent backup remained consistent.
- Destination protection refused unexpected data.
- Provenance survived restore with the same organization id, owner, origin, eligibility, and timestamp.
- Cleanup dropped the recovery, loss, and source databases.
- Cluster shut down cleanly.

---

## 11. Frontend baseline results

`node --test FrontEnd/apps/itemsure/frontend/tests`

333 tests, 328 passed, 5 failed. Same five failures as the recorded Phase 0A/0B/0C baseline:

- `cloverReadOnly.test.mjs`
- `modifierTally.test.mjs`
- `posAutoSchedule.test.mjs`
- Point of sale tabs
- no guess when one sale is a small part of a bulk unit

No additional frontend regression failures appeared.

---

## 12. Remaining deficiencies

C0C-01 is corrected in the isolated synthetic environment.

This correction does not address later roadmap items:

- Phase 0D permanent ownership
- Phase 0E authorization boundaries
- Phase 0F count session isolation
- Phase 0G application compatibility
- Inventory calculation, physical count redesign, Clover reconciliation, production stability, commercial readiness

Still visible from earlier baselines:

- fractional Each adjustment accepted (`inventory-ledger.sql`)
- counting RLS spot snapshot message
- five existing frontend test failures

Unverified legacy `is_demo` organizations remain non-resettable until eligibility is independently established.

Production migration, production Demo Bar usage, live Clover, and hosted Supabase Auth/PostgREST remain untested.

---

## 13. Git working tree summary

No commit, push, or deployment was made.

Migration 62 remains untracked and uncommitted:

- `?? supabase-migrations/itemsure/20261225000100_demo_provenance.sql`
- `?? supabase-migrations/itemsure/20261225000200_demo_reset_guards.sql`

The original 60 numbered ItemSure migrations are unchanged.

This correction created or modified:

- `supabase-migrations/itemsure/20261225000200_demo_reset_guards.sql`
- `supabase-migrations/itemsure/verify/integration/tests/count-lock.mjs`
- `supabase-migrations/itemsure/verify/integration/run.mjs`
- `supabase-migrations/itemsure/verify/integration/orchestrate.mjs`
- `FrontEnd/apps/itemsure/docs/PHASE_0C_CORRECTIONS_REPORT.md`

Previously uncommitted Phase 0A/0B/0C work remains uncommitted, including the integration harness, concurrency harness updates, Demo Bar service change, Edge Function Clover refusal, and earlier reports.

`FrontEnd` is a nested repository. This report lives there. Parent-repo ItemSure migrations and verification harness remain in the parent working tree.

---

## 14. Readiness for independent Codex verification

**Ready for Codex T3 independent verification:** yes.  
**Ready for production deployment:** no.  
**Production protection active:** no.

Codex should independently re-run:

- historical 60-migration C1 reproduction
- uncorrected versus corrected count-item concurrency behavior
- the eight mandatory C0C-01 scenarios
- existing 25 Phase 0C tests
- 60→62 upgrade preservation
- Phase 0A concurrency and `BASELINE_REPRODUCED` classification
- recovery rehearsal including provenance
- frontend 328/5 baseline
- confirmation that ordinary count-item inserts restore `FOR SHARE`
- confirmation that eligible Demo Bar reset still succeeds with triggers enabled

STOP. Phase 0D was not started.
