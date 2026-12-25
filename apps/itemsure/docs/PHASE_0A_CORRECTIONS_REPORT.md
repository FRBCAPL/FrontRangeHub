# ItemSure Phase 0A corrections report

**Date:** 24 December 2026  
**Scope:** Phase 0A verification-infrastructure corrections only.  
**Target:** FrontRangeHub ItemSure.  
**Independent review that required this pass:** Codex Phase 0A verification, overall 7/10, verdict REQUIRES CORRECTIONS.

The original audit, Phase 0 plan, and Phase 0A implementation report were preserved:

- `c:\MY APPS\itemsure\docs\COMPREHENSIVE_AUDIT.md`
- `c:\MY APPS\itemsure\docs\PHASE_0_PLAN.md`
- `FrontEnd/apps/itemsure/docs/PHASE_0A_REPORT.md`
- `c:\MY APPS\itemsure\docs\PHASE_0A_REPORT.md`
- `supabase-migrations/itemsure/verify/integration/PHASE_0A_REPORT.md`

No production database, production credential, remote reset, live Clover request, product-logic change, commit, push, or Phase 0B work was performed.

---

## 1. Executive summary

Phase 0A testing infrastructure was corrected so later ItemSure work can rely on destination checks, cluster ownership, process exit status, repeatable fixtures, and graceful Windows shutdown.

The principal database results remain the same:

- All 60 migrations applied on clean install and upgrade.
- Synthetic inventory history survived the upgrade path.
- Authenticated RLS checks passed under `SET ROLE authenticated`.
- All 16 concurrency scenarios passed twice.
- Known findings stayed visible: C1, `inventory-ledger.sql`, `counting-rls.sql`, and the five frontend failures.

After the corrections, the complete sequence ran twice with no manual database cleanup and no dependency reinstallation. Both runs produced the same expected results.

Unexpected verification failures now produce an unsuccessful process exit status. Known baseline failures remain failed and classified.

Phase 0A corrections stop here. Independent Codex re-verification is the next step.

---

## 2. Every independent verification finding addressed

| # | Codex finding | Correction | Verified in this pass |
|---|---|---|---|
| 1 | Effective database destination verification was too weak | URL, override, connected-session, and child-process checks | Yes. Identity tests, unauthorized URL abort, live extra/concurrency connects |
| 2 | Loopback alone could look like ownership | Cluster marker, identity token, `data_directory`, owned port 55432 | Yes. Every connect path calls `assertClusterOwned` |
| 3 | Failed upgrade verification could exit 0 | `computeExitCode` treats thrown upgrade, missing preservation, blocked runs, and suite failures as exit 1 | Yes. Unit tests, spawned runner failures, both full sequences |
| 4 | Concurrency leftovers blocked later initialization | Replica-role cleanup of `itemsure-concurrency-*` only; leftover check after run | Yes. Two complete sequences, including extra/concurrency after clean+upgrade |
| 5 | Extra runner invoked `npm install` | Test paths require existing packages and fail if they are missing | Yes. Source review and both extra runs |
| 6 | Windows shutdown used a hard kill | `pg_ctl stop -m fast -w`, then wait for port close | Yes. Both sequences plus a later clean start log |
| 7 | Expected-denial tests accepted broad SQL errors | `expectDenied` requires authorization SQLSTATE or message; unrelated codes fail | Yes. RLS and Clover suites on both runs |
| 8 | Upgrade assertions covered mainly org and balances | Before/after identity comparison of historical records | Yes. Both upgrade paths, mismatches `[]` |
| 9 | Documentation used workstation paths and omitted setup details | Relative commands, setup vs test, shutdown, exit statuses, troubleshooting | Yes. README, env example, concurrency README |

---

## 3. Root cause of each deficiency

1. **Destination verification.** The original runner checked host, database name, and production-looking strings. It did not reject query-string overrides, `PGHOSTADDR`, non-owned local ports, or the connected server address after CIDR formatting such as `127.0.0.1/32`.

2. **Cluster ownership.** A local URL and the `ITEMSURE_PHASE0A=1` flag were treated as enough to bootstrap. The harness could have attached to an already-listening local PostgreSQL instance.

3. **False success.** `run.mjs` treated upgrade failure as missing `sameOrg` / `sameBalances`. If upgrade threw, `preservation` was null and the process could still exit 0. `run-extra.mjs` printed JSON and exited 0 unless a migration threw.

4. **Concurrency leftovers.** Fixture cleanup deleted an organization while audit triggers still referenced it. The throwaway `itemsure-concurrency-*` organization remained, and later identity checks refused the unrecognized slug.

5. **Automatic install.** Ordinary extra verification called `npm install`, mixing environment setup with test execution and hiding missing-package failures.

6. **Windows shutdown.** Embedded Postgres was stopped with a force kill. The next start then needed crash recovery.

7. **Denial assertions.** Expected-failure helpers treated any SQL error as a successful denial, including missing objects and syntax errors.

8. **Upgrade coverage.** Automated comparison kept organization identity and balances. It did not compare memberships, locations, areas, items, movements, counts, reviews, audit rows, placements, or Clover connection state.

9. **Documentation.** Commands used absolute workstation paths. Setup, shutdown, exit-status meaning, and standalone PostgreSQL limits were incomplete.

---

## 4. Exact corrections implemented

### Destination and ownership

- Accept only `127.0.0.1` / `localhost` / `::1` on port `55432` and database `itemsure_phase0a`.
- Refuse connection-string query parameters, `PGHOSTADDR`, `PGSERVICE`, and mismatched `PGHOST` / `PGPORT` / `PGDATABASE`.
- After connect, require `current_database()`, loopback address with CIDR suffix stripped, and server port 55432.
- Require the cluster marker `.pgdata/itemsure-phase0a.cluster.json` and matching local identity token.
- Require `data_directory` to equal this harness `.pgdata`.
- Refuse to start if port 55432 is already listening.
- `ITEMSURE_PHASE0A=1` remains necessary and is not sufficient.
- Apply the same checks in `db.mjs`, `environment.mjs`, `run.mjs`, `run-extra.mjs`, and concurrency `lib.mjs`.

### Exit status

- Added `status.mjs` `computeExitCode` and `classifySqlResult`.
- Upgrade exceptions set `upgrade.ok = false` and preserve the error.
- Missing preservation after an upgrade request is exit 1.
- Blocked initialization, identity-test failure, migration failure, suite failure, SQL failure, concurrency child failure, and requested-but-unexecuted database work are exit 1.
- Known SQL failures remain `ok: false` with `knownBaseline: true`.
- `run-full.mjs` exits 0 only when identity/status and offline checks pass and embedded/extra fail solely because of the known C1 and SQL baseline findings.

### Lifecycle

- Concurrency cleanup uses `session_replication_role = replica` only for the synthetic concurrency organization.
- Leftover `itemsure-concurrency-*` organizations are removed before a new concurrency run.
- A completed concurrency run fails if its organization remains.
- Unrecognized organization slugs are still refused.
- Test execution no longer installs packages.
- Shutdown uses owned-cluster `pg_ctl stop -D .pgdata -m fast -w` and waits until port 55432 closes.

### Assertions

- Staff catalog insert and `pos_credentials` reads use `expectDenied`.
- Positive controls: Owner B can read Business B items; Owner A can read Uptown; owner catalog insert succeeds; table owner can read the synthetic Clover token.
- Upgrade snapshots compare organizations, memberships, locations, storage areas, items, balances, movements, count sessions, count entries, count reviews, audit events, item placements, and Clover connection state by identity and recorded values.

---

## 5. Files created and modified

### Created

| File | Purpose |
|---|---|
| `supabase-migrations/itemsure/verify/integration/cluster.mjs` | Cluster marker and ownership proof |
| `supabase-migrations/itemsure/verify/integration/status.mjs` | Exit-status and known-baseline classification |
| `supabase-migrations/itemsure/verify/integration/status.test.mjs` | Exit-status regression tests |
| `supabase-migrations/itemsure/verify/integration/run-full.mjs` | Repeatable complete sequence |
| `supabase-migrations/itemsure/verify/integration/paths.mjs` | Relative harness paths and Windows `pg_ctl` location |
| `supabase-migrations/itemsure/verify/integration/embedded-config.mjs` | Owned port and embedded URLs |
| `FrontEnd/apps/itemsure/docs/PHASE_0A_CORRECTIONS_REPORT.md` | This report |

### Modified

| File | Purpose |
|---|---|
| `integration/identity.mjs` | Destination, override, and leftover-slug checks |
| `integration/identity.test.mjs` | Port and override refusal tests |
| `integration/db.mjs` | Ownership on connect; `expectDenied` |
| `integration/embedded.mjs` | Refuse occupied port; graceful shutdown |
| `integration/environment.mjs` | Ownership before drop/create |
| `integration/inventory.mjs` | Historical snapshot and comparison |
| `integration/tests/rls.mjs` | Positive controls and authorization denials |
| `integration/tests/clover.mjs` | Token positive control and denial |
| `integration/tests/demo.mjs` | Refusal-message checks; C1 still recorded |
| `integration/run.mjs` | Flag required; truthful exit code; graceful shutdown |
| `integration/run-extra.mjs` | No install; known SQL classification; child exit status |
| `integration/README.md` | Reproducible setup and execution |
| `integration/package.json` | `setup`, `test:identity`, `test:full` |
| `integration/env.example` | Owned port 55432 |
| `concurrency/lib.mjs` | Shared destination and ownership checks |
| `concurrency/fixtures.mjs` | Repeatable synthetic cleanup |
| `concurrency/run.mjs` | Leftover cleanup and post-run leftover failure |
| `concurrency/README.md` | Phase 0A disposable-database instructions |

No production migration, frontend source, Edge Function, audit, plan, or original Phase 0A report was edited.

---

## 6. New regression tests

`npm run test:identity` ran 20 tests, 20 passed, exit 0.

Identity refusals:

- local disposable URL accepted when the flag is set
- missing URL refused
- live project ref refused
- hosted Supabase host refused
- non-local host refused
- default `postgres` database refused
- production `SUPABASE_URL` refused
- missing `ITEMSURE_PHASE0A=1` refused
- non-owned local port refused
- connection-string host override refused
- `PGHOSTADDR` override refused

Exit-status cases:

- upgrade exception without preservation returns 1
- upgrade preservation mismatch returns 1
- known C1 suite failure returns 1
- blocked initialization returns 1
- complete success returns 0
- runner missing flag exits unsuccessful
- offline runner missing flag exits unsuccessful
- unauthorized database URL exits unsuccessful
- extra runner missing flag exits unsuccessful

Controlled process failures executed after the second sequence:

| Command | Exit status |
|---|---|
| `node run.mjs --offline` with `ITEMSURE_PHASE0A` unset | 1 |
| `node run.mjs` with database `postgres` | 1 |
| `node run-extra.mjs` with `ITEMSURE_PHASE0A` unset | 1 |

---

## 7. Isolation safeguard verification

Verified during both complete sequences and the identity suite:

- Live project ref `vzsbiixeonfmyvjqzvxc` is refused before writes.
- Hosted Supabase URLs are refused.
- Database name `postgres` is refused for the disposable URL.
- Port 54322 and other non-owned ports are refused.
- Connection-string and `PGHOSTADDR` overrides are refused.
- After connect, destination, marker, cluster directory, and synthetic-data checks run before migrations and fixtures.
- Concurrency child processes use the same checks.
- Port 55432 already in use causes start to refuse attachment.
- No `pg_net` / `http` extensions are accepted.
- Only `@phase0a.test` / `@itemsure.test` users and synthetic organization slugs are accepted.
- C1 fixture work used synthetic data only. No production records were read.

`ITEMSURE_PHASE0A=1` is still required. Independent destination and ownership checks still run after that flag is set.

---

## 8. Controlled failure exit-status verification

The original false-success case was an upgrade path that threw while the process exited 0. The corrected runner now records `upgrade.ok = false` when upgrade throws, and `computeExitCode` returns 1 if preservation is missing or failed.

Known C1 remains a failed suite. The embedded runner therefore exited 1 on both complete sequences. The extra runner exited 1 on both sequences because `inventory-ledger.sql` and `counting-rls.sql` remain failed. Those results stay visible in `phase0a.json` and `extra.json`.

`run-full.mjs` inspected those reports and exited 0 only because the failures matched the known baseline. An unexpected suite, migration, preservation, concurrency, shutdown, or identity failure would have made `problems` non-empty and exited 1.

---

## 9. First complete execution results

Command:

```powershell
cd supabase-migrations\itemsure\verify\integration
$env:ITEMSURE_PHASE0A='1'
node run-full.mjs
```

Orchestrator result: exit 0, `problems: []`.

| Step | Result |
|---|---|
| Identity/status tests | exit 0, 20/20 passed |
| Offline identity and isolation checks | exit 0; started `2026-12-25T04:56:07.694Z` |
| Isolated cluster start | owned port 55432; cluster marker written |
| Clean installation | 60/60 migrations ok; 10 synthetic organizations |
| Authenticated RLS | passed, including staff write denial and positive controls |
| Isolation / Clover / inventory suites | passed |
| C1 Demo Bar finding | recorded; ambiguous reset wiped original item; `beforeBalances: 2`; `originalItemRemains: false` |
| Upgrade preservation | 60/60 migrations ok; `mismatches: []`; quantities `1.5, 2.25, 0.75, 3` unchanged |
| Embedded runner | exit 1 because C1 remains a failed suite |
| `foundation-rls.sql` | passed |
| `inventory-ledger.sql` | failed, known baseline: `CHECK: a fractional Each adjustment was accepted` |
| `counting-rls.sql` | failed, known baseline: `No items are kept, levelled, or stocked in that spot yet.` |
| Concurrency | exit 0; 16 PASS lines; `ItemSure concurrency checks passed.` |
| Extra runner | exit 1 because known SQL baseline remains failed |
| Graceful shutdown | `waiting for server to shut down..... done` / `server stopped` |

Embedded report started `2026-12-25T04:56:08.141Z`. Extra report started `2026-12-25T04:56:18.736Z`.

---

## 10. Second complete execution results

Command:

```powershell
cd supabase-migrations\itemsure\verify\integration
$env:ITEMSURE_PHASE0A='1'
node run-full.mjs --second
```

Orchestrator result: exit 0, `problems: []`. No manual cleanup and no `npm install` occurred between runs.

| Step | Result |
|---|---|
| Identity/status tests | exit 0, 20/20 passed |
| Offline identity and isolation checks | exit 0; started `2026-12-25T04:56:35.309Z` |
| Isolated cluster start | owned port 55432 after the first-run shutdown |
| Clean installation | 60/60 migrations ok; 10 synthetic organizations |
| Authenticated RLS | passed, same seven checks as run 1 |
| Isolation / Clover / inventory suites | passed |
| C1 Demo Bar finding | recorded again; original item did not remain |
| Upgrade preservation | 60/60 migrations ok; `mismatches: []`; same quantities |
| Embedded runner | exit 1 because C1 remains a failed suite |
| `foundation-rls.sql` | passed |
| `inventory-ledger.sql` | same known baseline failure |
| `counting-rls.sql` | same known baseline failure |
| Concurrency | exit 0; 16 PASS lines |
| Extra runner | exit 1 because known SQL baseline remains failed |
| Graceful shutdown | `waiting for server to shut down..... done` / `server stopped` |

Embedded report started `2026-12-25T04:56:35.655Z`. Extra report started `2026-12-25T04:56:42.702Z`.

The two runs match on migrations, suite outcomes, C1, upgrade preservation, SQL classification, concurrency passes, and shutdown.

---

## 11. Clean shutdown verification

After the second sequence, port 55432 was closed and no `postgres` process remained.

The owned cluster was then started with `pg_ctl` on port 55432. The server log recorded:

```text
LOG:  listening on IPv4 address "127.0.0.1", port 55432
LOG:  database system was shut down at 2026-12-24 21:57:06 MST
LOG:  database system is ready to accept connections
```

That start did not report an interrupted database or crash recovery. The cluster was then stopped with `pg_ctl stop -m fast -w`. Ports 55432 and 5432 were closed afterward.

Shutdown is limited to this harness data directory. Unrelated PostgreSQL instances are not targeted.

---

## 12. Existing baseline failures

These remain failed and classified. Product code was not changed.

### Frontend

Re-run on 24 December 2026:

```powershell
node --test FrontEnd/apps/itemsure/frontend/tests
```

333 tests, 328 passed, 5 failed. Same five files as the audit and Phase 0A report:

- `cloverReadOnly.test.mjs`
- `modifierTally.test.mjs`
- `posAutoSchedule.test.mjs`
- `posTabs.test.mjs`
- `pourSuggest.test.mjs`

### Database

| Item | Finding |
|---|---|
| C1 ambiguous Demo Bar reset | `reset_demo()` wiped the synthetic ambiguous business. Original item did not remain. |
| `inventory-ledger.sql` | Fractional Each adjustment was accepted. |
| `counting-rls.sql` | Spot count snapshot requires items kept, levelled, or stocked in that spot. |

`reset_demo()` still refused Business A and the Legacy Guest real business in the demo suite before C1 was recorded.

---

## 13. New failures, if any

None. Both complete sequences matched the expected known-baseline pattern. Identity/status tests passed. Frontend results matched the existing 328/5 baseline.

---

## 14. Remaining limitations

- Embedded PostgreSQL provides real roles and RLS. It does not provide Supabase Auth HTTP, PostgREST, or Edge Function runtime.
- Docker Desktop is still unused and remains optional for this phase.
- The Windows shutdown path uses the `windows-x64` `pg_ctl.exe` shipped by `embedded-postgres`. That package does not include `pg_controldata`.
- Upgrade comparison covers the requested historical groups and meaningful recorded values. It does not snapshot every column of every ItemSure table, and it does not snapshot Clover access tokens.
- Known C1 and the two legacy SQL failures remain product/script findings for later phases.
- Phase 0B recovery work has not started.

---

## 15. Updated Section 4.10 acceptance criteria checklist

- [x] Isolated environment can be recreated consistently.  
  Two complete sequences recreated the owned cluster and `itemsure_phase0a` without manual record removal.
- [x] All 60 existing migrations can be evaluated in sequence.  
  Clean and upgrade paths applied 60/60 on both runs.
- [x] Test fixtures are entirely synthetic.  
  Fixed Phase 0A identities, `@phase0a.test` users, and synthetic Clover merchant `PHASE0A1`.
- [x] Authentication tests run under realistic authenticated roles.  
  `SET ROLE authenticated` plus JWT claims.
- [x] Production credentials are unnecessary.  
  Local disposable password only.
- [x] External integrations cannot receive test requests.  
  No Clover HTTP calls; disposable database refuses `pg_net` / `http`.
- [x] Clean installation and upgrade paths are independently reproducible.  
  Both paths ran on both complete sequences.
- [x] Existing failures are documented separately from new failures.  
  See sections 12 and 13.

---

## 16. Git working tree summary

No commit or push was made.

Parent repository, ItemSure-related paths:

- Modified: `supabase-migrations/itemsure/verify/concurrency/README.md`
- Modified: `supabase-migrations/itemsure/verify/concurrency/fixtures.mjs`
- Modified: `supabase-migrations/itemsure/verify/concurrency/lib.mjs`
- Modified: `supabase-migrations/itemsure/verify/concurrency/run.mjs`
- Untracked: `supabase-migrations/itemsure/verify/concurrency/package-lock.json`
- Untracked: `supabase-migrations/itemsure/verify/integration/`

FrontEnd repository:

- Untracked: `FrontEnd/apps/itemsure/docs/` including `PHASE_0A_REPORT.md` and this corrections report

Generated and gitignored under the integration folder: `node_modules/`, `.pgdata/`, `.phase0a-identity`, `results/`.

Unrelated pre-existing uncommitted work in both repositories was left untouched.

---

## 17. Readiness for independent Codex re-verification

The Phase 0A corrections are ready for independent Codex re-verification.

Suggested Codex commands, from the repository root:

```powershell
cd supabase-migrations\itemsure\verify\integration
npm run test:identity
$env:ITEMSURE_PHASE0A='1'
node run-full.mjs
node run-full.mjs --second
node --test ..\..\..\..\FrontEnd\apps\itemsure\frontend\tests
```

Expected orchestrator outcome remains: identity 0, offline 0, embedded 1 because of C1, extra 1 because of the two known SQL failures, `problems: []`.

Phase 0B is not authorized by this report. Codex re-verification comes first.
