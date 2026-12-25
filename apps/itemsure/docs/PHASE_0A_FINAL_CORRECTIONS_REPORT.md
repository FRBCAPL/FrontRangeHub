# ItemSure Phase 0A final corrections report

**Date:** 24 December 2026  
**Scope:** Three remaining Phase 0A verification-infrastructure corrections only.  
**Target:** FrontRangeHub ItemSure.  
**Previous Codex rating:** 8.5/10, verdict REQUIRES CORRECTIONS.

Previous audit and implementation reports were preserved:

- `c:\MY APPS\itemsure\docs\COMPREHENSIVE_AUDIT.md`
- `c:\MY APPS\itemsure\docs\PHASE_0_PLAN.md`
- `FrontEnd/apps/itemsure/docs/PHASE_0A_REPORT.md`
- `FrontEnd/apps/itemsure/docs/PHASE_0A_CORRECTIONS_REPORT.md`

No production database, production credential, live Clover request, product-logic change, commit, push, or Phase 0B work was performed.

---

## 1. Executive summary

The three remaining Phase 0A defects were corrected:

1. The orchestrator now requires current-execution reports and classifies each run as `ALL_PASSED`, `BASELINE_REPRODUCED`, `FAILURE`, or `INCOMPLETE`.
2. Concurrency fixtures are fully disposed on a dedicated disposable database, then that database is dropped.
3. Existing cluster ownership evidence is verified before restart and is not rewritten. Unmarked or mismatched clusters are refused.

Both complete verification sequences classified `BASELINE_REPRODUCED`. That classification is not a completely passing product suite. C1, `inventory-ledger.sql`, and `counting-rls.sql` remained failed and visible.

Frontend baseline remained 333 tests, 328 passed, 5 failed.

---

## 2. Root cause of each remaining deficiency

1. **Orchestrator success.** `run-full.mjs` read `phase0a.json` and `extra.json` by filename. If the current children crashed before writing new reports, the previous successful reports were accepted.

2. **Concurrency leftovers.** Cleanup deleted the throwaway organization under `session_replication_role = replica`. Replica role also skipped foreign-key cascade triggers, so memberships, items, balances, movements, counts, reviews, and audit rows could remain after the organization row disappeared. A later organization-only leftover check could miss those orphans.

3. **Cluster ownership evidence.** `startEmbedded()` wrote a new cluster marker after every start, including restarts of an existing `.pgdata`. An existing unmarked cluster could therefore be claimed automatically.

---

## 3. Corrections implemented

### Trustworthy orchestrator

- Each `run-full.mjs` execution creates a unique `executionId`.
- Current report files are removed before children run.
- Children write the current `executionId` into their reports.
- Missing, malformed, incomplete, or previous-execution reports are rejected.
- Crashed children, null statuses, and signals are rejected.
- Database execution, exact C1/SQL baseline outcomes, 60/60 migrations, preservation, 16 concurrency passes, and disposal evidence are all required.
- Exit 0 is allowed only for `ALL_PASSED` or `BASELINE_REPRODUCED`.
- `BASELINE_REPRODUCED` is reported separately from `ALL_PASSED`.

### Complete concurrency disposal

- Concurrency now uses dedicated disposable database `itemsure_phase0a_conc`.
- Cleanup deletes count child rows and every `itemsure` table row for that organization, then the organization, profiles, and auth users.
- Independent leftover measurement covers organizations, memberships, items, balances, movements, counts, entries, reviews, audit rows, concurrency users, and orphaned child records.
- The extra runner records that evidence, then drops `itemsure_phase0a_conc`.
- Main disposable database `itemsure_phase0a` no longer accepts leftover concurrency slugs.

### Cluster ownership evidence

- First-time provisioning writes the marker only after `initdb` and start.
- Restart of an existing cluster requires a matching marker before the cluster is treated as owned.
- Unmarked or mismatched existing clusters are refused.
- Failed validation leaves the existing marker unchanged.
- Database creation still occurs only after cluster ownership is proven.

---

## 4. Files created and modified

### Created

| File | Purpose |
|---|---|
| `integration/orchestrate.mjs` | Current-execution report validation and classification |
| `integration/orchestrate.test.mjs` | Orchestrator scenarios A–I |
| `integration/cluster.test.mjs` | Cluster ownership acceptance tests |
| `concurrency/disposal.mjs` | Independent leftover measurement |
| `FrontEnd/apps/itemsure/docs/PHASE_0A_FINAL_CORRECTIONS_REPORT.md` | This report |

### Modified

| File | Purpose |
|---|---|
| `integration/run-full.mjs` | Execution identity, current reports, classification |
| `integration/run.mjs` | Write execution identity; crash-test hook |
| `integration/run-extra.mjs` | Dedicated concurrency database and disposal evidence |
| `integration/cluster.mjs` | Provision vs restart; refuse unmarked/mismatched |
| `integration/embedded.mjs` | Do not rewrite marker on restart |
| `integration/identity.mjs` | Allow dedicated concurrency database name |
| `integration/db.mjs` | Verify the connected database from the URL |
| `integration/environment.mjs` | Recreate/drop only allowlisted disposable databases |
| `integration/embedded-config.mjs` | Concurrency database URL |
| `integration/status.mjs` | Disposal failure is an unsuccessful extra result |
| `integration/package.json` | `test:cluster`; orchestrator tests in `test:identity` |
| `integration/README.md` | Classifications, cluster restart, execution identity |
| `concurrency/fixtures.mjs` | Explicit child-row disposal |
| `concurrency/run.mjs` | Leftover verification; always close clients |
| `concurrency/lib.mjs` | Dedicated concurrency database checks |
| `concurrency/README.md` | Dedicated database and disposal verification |

No production migration or application source was edited.

---

## 5. Results for all nine orchestrator regression scenarios

`npm run test:identity` passed 29/29, including scenarios A–I.

| Scenario | Classification | Exit status |
|---|---|---|
| A. Only the three exact expected database failures | `BASELINE_REPRODUCED` | 0 |
| B. Expected C1 plus inventory preservation mismatch | `FAILURE` | 1 |
| C. Expected C1 plus an additional suite failure | `FAILURE` | 1 |
| D. Expected legacy SQL failures plus an additional failed SQL check | `FAILURE` | 1 |
| E. Previous successful reports present and current children crash | `INCOMPLETE` | 1 |
| F. Required current execution report missing | `INCOMPLETE` | 1 |
| G. Malformed or incomplete report | `INCOMPLETE` | 1 |
| H. Incomplete migration execution | `FAILURE` | 1 |
| I. Unexpected concurrency failure | `FAILURE` | 1 |

Live scenario E was also executed against `run-full.mjs` with stale reports present and `ITEMSURE_PHASE0A_TEST_CRASH=1`:

- identity 0, cluster 0, offline 0
- embedded 99, extra 99
- classification `INCOMPLETE`
- orchestrator exit 1
- stale reports were rejected because they did not belong to the current execution

Scenario A is the only successful classification among the nine. It is baseline reproduction, not a completely passing product suite.

---

## 6. Results for cluster ownership acceptance scenarios

`npm run test:cluster` passed 4/4.

| Acceptance scenario | Result |
|---|---|
| Newly provisioned disposable cluster starts normally | Passed. Temporary provision on the owned port started, wrote a marker, and shut down. The original `.pgdata` was restored afterward. |
| Existing correctly marked cluster restarts normally | Passed. Log: `database system was shut down` then `ready to accept connections`. |
| Existing unmarked cluster is refused | Passed. Start was refused. No marker was created. |
| Existing mismatched cluster is refused | Passed. Start was refused. Marker token remained `mismatched-token` until the original marker was restored. |
| No database creation against an unidentified cluster | Passed. Refusal happens in `startEmbedded()` before `recreateDisposable()`. |
| Ownership evidence unchanged when validation fails | Passed for unmarked and mismatched cases. |

The restored cluster marker after those tests matched the original token, port `55432`, and harness data directory.

---

## 7. Concurrency fixture disposal evidence

Both complete sequences recorded the same independent leftover counts after concurrency cleanup:

| Record group | First run | Second run |
|---|---:|---:|
| Organizations | 0 | 0 |
| Memberships | 0 | 0 |
| Items | 0 | 0 |
| Balances | 0 | 0 |
| Movements | 0 | 0 |
| Count sessions | 0 | 0 |
| Count entries | 0 | 0 |
| Count reviews | 0 | 0 |
| Audit history | 0 | 0 |
| Concurrency users | 0 | 0 |
| Orphaned child records | 0 | 0 |
| Dedicated database dropped | true | true |

Concurrency output on both runs included `Concurrency fixture disposal verified.` and 16 `PASS` lines.

A pre-fix reproduction confirmed the earlier leftover problem: after an interrupted run, the dedicated database still contained concurrency organizations and child records. After the explicit cleanup correction, a completed extra run left zero of those records and then dropped the dedicated database.

---

## 8. First complete execution results

Command:

```powershell
cd supabase-migrations\itemsure\verify\integration
$env:ITEMSURE_PHASE0A='1'
node run-full.mjs
```

| Item | Result |
|---|---|
| Execution identity | `1a2aba4c6f7-49f0ca5d76b01-1022916` |
| Classification | `BASELINE_REPRODUCED` |
| Orchestrator exit | 0 |
| `allRequestedTestsPassed` | false |
| Identity/status/orchestrator tests | exit 0 |
| Cluster ownership tests | exit 0 |
| Offline verification | exit 0; started `2026-12-25T05:20:51.838Z` |
| Clean installation | 60/60 migrations |
| Authenticated RLS | passed |
| Isolation / Clover / inventory suites | passed |
| C1 | recorded; `beforeBalances: 2`; `originalItemRemains: false` |
| Upgrade preservation | 60/60; `mismatches: []`; quantities `1.5, 2.25, 0.75, 3` |
| Embedded runner | exit 1 because C1 remains visible |
| `foundation-rls.sql` | passed |
| `inventory-ledger.sql` | exact known failure |
| `counting-rls.sql` | exact known failure |
| Concurrency | 16/16 passed |
| Fixture disposal | all leftover counts 0; dedicated database dropped |
| Extra runner | exit 1 because known SQL baseline remains visible |
| Shutdown | `server stopped` |

Embedded report started `2026-12-25T05:20:52.471Z`. Extra report started `2026-12-25T05:21:01.325Z`.

---

## 9. Second complete execution results

Command:

```powershell
cd supabase-migrations\itemsure\verify\integration
$env:ITEMSURE_PHASE0A='1'
node run-full.mjs --second
```

| Item | Result |
|---|---|
| Execution identity | `1a2aba57aef-52620fc896692-1017548` |
| Classification | `BASELINE_REPRODUCED` |
| Orchestrator exit | 0 |
| `allRequestedTestsPassed` | false |
| Identity/status/orchestrator tests | exit 0 |
| Cluster ownership tests | exit 0 |
| Offline verification | exit 0; started `2026-12-25T05:21:37.163Z` |
| Clean installation | 60/60 migrations |
| Authenticated RLS | passed |
| Isolation / Clover / inventory suites | passed |
| C1 | recorded again with the same outcome |
| Upgrade preservation | 60/60; `mismatches: []` |
| Embedded runner | exit 1 because C1 remains visible |
| Legacy SQL | same exact known failures |
| Concurrency | 16/16 passed |
| Fixture disposal | all leftover counts 0; dedicated database dropped |
| Extra runner | exit 1 because known SQL baseline remains visible |
| Shutdown | `server stopped` |

Embedded report started `2026-12-25T05:21:37.526Z`. Extra report started `2026-12-25T05:21:45.006Z`.

After the second sequence, port 55432 was closed. A later start logged:

```text
LOG:  database system was shut down at 2026-12-24 22:21:52 MST
LOG:  database system is ready to accept connections
```

That start did not require crash recovery. The cluster was then shut down cleanly and port 55432 was closed.

The two runs used different execution identities and produced the same expected baseline results. No manual cleanup or dependency reinstallation was required between them.

---

## 10. Expected baseline failures

These remain failed and were reproduced on both complete sequences.

| Finding | Exact outcome |
|---|---|
| C1 ambiguous Demo Bar reset | `Existing defect: reset_demo wiped the ambiguous business`; original item did not remain |
| `inventory-ledger.sql` | `CHECK: a fractional Each adjustment was accepted` |
| `counting-rls.sql` | `No items are kept, levelled, or stocked in that spot yet.` |
| Frontend suite | 333 tests, 328 passed, 5 failed: `cloverReadOnly.test.mjs`, `modifierTally.test.mjs`, `posAutoSchedule.test.mjs`, `posTabs.test.mjs`, `pourSuggest.test.mjs` |

---

## 11. Unexpected failures

None in the two complete sequences.

During implementation, one extra run hung because fixture cleanup failed and left PostgreSQL clients open. That defect was corrected before the two complete sequences. Those interrupted starts required crash recovery and are not part of the final verification evidence.

---

## 12. Outstanding limitations

- Embedded PostgreSQL still does not provide Supabase Auth HTTP, PostgREST, or Edge Function runtime.
- Docker Desktop remains unused.
- The Windows package still lacks `pg_controldata`.
- `BASELINE_REPRODUCED` means the known product/script defects were reproduced exactly. It does not mean ItemSure is free of those defects.
- Phase 0B recovery work has not started.

---

## 13. Git working tree summary

No commit or push was made.

Parent repository, ItemSure-related paths:

- Modified: concurrency `README.md`, `fixtures.mjs`, `lib.mjs`, `run.mjs`
- Untracked: `concurrency/disposal.mjs`, `concurrency/package-lock.json`, `integration/`

FrontEnd repository:

- Untracked: `FrontEnd/apps/itemsure/docs/` including this report and the earlier Phase 0A reports

Generated and gitignored: `node_modules/`, `.pgdata/`, `.phase0a-identity`, `results/`.

Unrelated pre-existing uncommitted work was left untouched.

---

## 14. Readiness for final independent verification

These three corrections are ready for targeted Codex verification.

Suggested commands, from the repository root:

```powershell
cd supabase-migrations\itemsure\verify\integration
npm run test:identity
npm run test:cluster
$env:ITEMSURE_PHASE0A='1'
node run-full.mjs
node run-full.mjs --second
node --test ..\..\..\..\FrontEnd\apps\itemsure\frontend\tests
```

Expected complete-sequence classification: `BASELINE_REPRODUCED`, orchestrator exit 0, embedded exit 1, extra exit 1, `allRequestedTestsPassed: false`.

Phase 0B is not started by this report.
