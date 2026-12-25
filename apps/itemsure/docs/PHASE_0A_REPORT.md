# ItemSure Phase 0A report — Isolated database integration testing

**Date:** 24 December 2026  
**Scope:** Phase 0A only. No Phase 0B+ work, no product defect fixes, no production access.  
**Target codebase:** FrontRangeHub ItemSure (the system described in the comprehensive audit), not the separate Next.js `c:\MY APPS\itemsure` rewrite.

The requested report path `apps/itemsure/docs/PHASE_0A_REPORT.md` is no longer the source of truth. Root `apps/` is archived. This report lives at:

- `FrontEnd/apps/itemsure/docs/PHASE_0A_REPORT.md`
- `c:\MY APPS\itemsure\docs\PHASE_0A_REPORT.md` (alongside the audit and Phase 0 plan)
- `supabase-migrations/itemsure/verify/integration/PHASE_0A_REPORT.md`

The original audit and Phase 0 plan were not modified.

---

## 1. Implementation summary

Phase 0A added a disposable, identity-checked integration harness under the existing ItemSure verification tree.

The harness:

- Recreates a local database named `itemsure_phase0a`.
- Applies a test-only auth compatibility stub.
- Applies all 60 numbered ItemSure migrations in filename order.
- Loads synthetic businesses, inventory, counts, audit rows, and Clover records.
- Runs authenticated RLS and isolation checks.
- Independently repeats a clean-install path and an upgrade path.

Database tests were executed against a real local PostgreSQL 17.5 instance started by the harness (`embedded-postgres` on `127.0.0.1:55432`). Docker Desktop, a system PostgreSQL install, WSL, and a running local Supabase stack were not present on this machine.

Historical migrations were left unchanged. Application behavior was left unchanged.

**Completed:** test infrastructure, identity guards, synthetic fixtures, clean install, upgrade preservation, frontend baseline, RLS/isolation/inventory/Clover checks, concurrency harness, report.  
**Failed (kept visible):** one demo-reset baseline assertion; two existing SQL verify scripts; five existing frontend tests.  
**Untested on this machine:** full local Supabase Auth HTTP/API and PostgREST, because Docker is not installed.  
**Blocked:** none for the SQL/RLS baseline. Preferred Docker/Supabase local stack remains an optional install.

---

## 2. Files created

All new files are under `supabase-migrations/itemsure/verify/integration/` unless noted.

| File | Purpose |
|---|---|
| `README.md` | How to run the harness |
| `package.json` / `package-lock.json` | `pg` and `embedded-postgres` |
| `.gitignore` | Ignore `node_modules`, `.pgdata`, identity token, results |
| `env.example` | Local URL template |
| `identity.mjs` / `identity.test.mjs` | Positive identity checks and supplemental unit tests |
| `auth-compat.sql` | Test-only `auth.users` / `auth.uid()` / roles |
| `db.mjs` | Connections and `SET ROLE authenticated` JWT sessions |
| `migrate.mjs` | Ordered application of the 60 numbered migrations |
| `environment.mjs` | Recreate only the marked disposable database |
| `embedded.mjs` | User-space disposable Postgres on port 55432, UTF8 |
| `ids.mjs` / `users.mjs` / `inventory.mjs` / `fixtures.mjs` | Synthetic fixture builder |
| `tests/rls.mjs` | Authorization and RLS |
| `tests/isolation.mjs` | Business, count, ownership, archive |
| `tests/inventory.mjs` | Balance and ledger preservation |
| `tests/clover.mjs` | Synthetic Clover records and token secrecy |
| `tests/demo.mjs` | Demo versus real-business baseline |
| `tests/edge.mjs` | Source-level Edge Function authorization (no network) |
| `run.mjs` | Clean + upgrade runner |
| `run-extra.mjs` | Existing SQL scripts + concurrency harness |
| `FrontEnd/apps/itemsure/docs/PHASE_0A_REPORT.md` | This report |
| `c:\MY APPS\itemsure\docs\PHASE_0A_REPORT.md` | Copy next to the plan and audit |

Generated and gitignored: `.pgdata/`, `.phase0a-identity`, `results/`, `node_modules/`.

---

## 3. Files modified

None. No production migration, frontend source, Edge Function, shared FrontRangeHub config, audit, or Phase 0 plan was edited.

---

## 4. Testing architecture

```
identity checks (URL + host + db name + production env)
        │
        ▼
recreate itemsure_phase0a only if marker matches
        │
        ▼
auth-compat.sql  →  marker  →  60 numbered migrations
        │
        ├── clean path: fixtures A–D, demos, legacy/ambiguous/guest, Clover
        │                 authenticated RLS / isolation / inventory / demo
        └── upgrade path: migrate through 20261028001700
                          seed representative inventory
                          apply remaining migrations
                          compare org id and balances
```

Authenticated tests use the same pattern as the existing verify scripts: insert `auth.users`, set `request.jwt.claim.sub` / `request.jwt.claims`, `SET ROLE authenticated`.

The auth stub is a local stand-in for Supabase Auth SQL. It is enough for ItemSure RLS and `auth.uid()`. It does not reproduce GoTrue, PostgREST, or the Supabase Auth HTTP API.

---

## 5. Required local dependencies

| Dependency | Status on this machine | Needed for |
|---|---|---|
| Node.js 20.14.0 | Present | All runners |
| npm | Present | Harness packages |
| Docker Desktop | Missing | Preferred local Supabase |
| Supabase CLI (global) | Missing (`npx supabase` 3.8.0 is available but needs Docker) | Preferred local Supabase |
| System PostgreSQL / `psql` | Missing | Optional dedicated server |
| WSL | Not available | Optional Docker backend |
| Ports 5432 / 54321 / 54322 | Closed | Local Supabase / Postgres |
| `embedded-postgres` 17.5 | Installed into the harness | Executed DB tests |

---

## 6. Installation instructions (Windows)

Preferred stack:

```powershell
winget install --id Docker.DockerDesktop -e
# Restart, start Docker Desktop, then:
npx supabase --version
```

Optional system PostgreSQL:

```powershell
winget install --id PostgreSQL.PostgreSQL.16 -e
```

Harness packages (already installed for this run):

```powershell
cd "C:\MY APPS\Front Range Pool Hub App\supabase-migrations\itemsure\verify\integration"
npm install
```

The executed path on this machine used the embedded Postgres package, which downloads a user-space PostgreSQL 17.5 binary. That cluster is initialized with `--encoding=UTF8 --locale=C` so migration comments that contain UTF-8 punctuation match Supabase.

---

## 7. Exact commands to execute tests

Frontend baseline:

```powershell
node --test "C:\MY APPS\Front Range Pool Hub App\FrontEnd\apps\itemsure\frontend\tests"
```

Offline identity checks (no database writes):

```powershell
cd "C:\MY APPS\Front Range Pool Hub App\supabase-migrations\itemsure\verify\integration"
$env:ITEMSURE_PHASE0A='1'
npm run test:offline
```

Executed database path used for this report:

```powershell
cd "C:\MY APPS\Front Range Pool Hub App\supabase-migrations\itemsure\verify\integration"
$env:ITEMSURE_PHASE0A='1'
npm run test:embedded
npm run test:extra
```

Local Supabase path, after Docker is installed and a throwaway local stack is running:

```powershell
$env:ITEMSURE_PHASE0A='1'
$env:ITEMSURE_PHASE0A_DB_URL='postgresql://postgres:postgres@127.0.0.1:54322/itemsure_phase0a'
npm test
```

Do not run `supabase link`, `supabase db reset`, or any verify script against project `vzsbiixeonfmyvjqzvxc`.

---

## 8. Production isolation safeguards

The runner refuses to write unless all of the following hold:

1. `ITEMSURE_PHASE0A=1` is set. This flag is necessary and not sufficient.
2. The URL host is local (`127.0.0.1` / `localhost`).
3. The database name is exactly `itemsure_phase0a`. The default `postgres` database is refused.
4. The URL and common production environment variables do not contain live ref `vzsbiixeonfmyvjqzvxc` or a hosted `supabase.co` / `supabase.com` host.
5. After connect, `current_database()` is `itemsure_phase0a`.
6. Marker schema `itemsure_phase0a.environment` matches the local identity file.
7. Outbound extensions `pg_net` and `http` are absent.
8. Organizations are synthetic (`phase0a-*` or demo slugs created by `enter_demo()`).
9. Auth emails are `@phase0a.test` / `@itemsure.test`, or null for anonymous fixtures.

The runner drops a database only after the marker matches. It has no path that resets an unidentified database.

Unauthorized URL tests ran and aborted before any connection write.

No production credentials were used. No Clover HTTP request was made. Tests insert a synthetic token `synthetic-phase0a-token`.

---

## 9. Migration execution results

Current numbered migration count: **60**. First: `20261028000100_tenancy.sql`. Last: `20261118000100_spot_count_items.sql`.

### First embedded attempt (WIN1252 cluster)

Windows `initdb` defaulted to `WIN1252`. Migrations 1–4 applied. `20261028000500_counting.sql` failed with:

```text
character with byte sequence 0xe2 0x94 0x80 in encoding "UTF8" has no equivalent in encoding "WIN1252"
```

Cause: box-drawing characters in SQL comments (`──`), not a schema error. Historical migrations were not edited. The harness now initializes UTF8.

### Clean installation (UTF8)

All 60 migrations applied successfully, in order.

### Upgrade path

Applied through `20261028001700_organization_features.sql`, inserted Business A with fractional balances `1.5, 2.25, 0.75, 3`, then applied the remaining 43 migrations.

Result: same organization id and slug; balances unchanged.

---

## 10. Automated test results

### Offline / supplemental

| Suite | Result |
|---|---|
| Identity unit tests | 8 passed |
| Unauthorized URL abort | Passed |
| Edge Function source checks | Passed (Bearer required; Clover client uses GET only) |

These checks do not replace database tests.

### Clean-install database suites (real PostgreSQL)

| Suite | Result |
|---|---|
| Authorization and RLS | Passed |
| Business / count / ownership isolation | Passed |
| Synthetic Clover records | Passed |
| Inventory preservation | Passed |
| Demo versus real business separation | Failed on known defect C1 (see §11) |

Fixtures created 10 organizations, including Demo A via `enter_demo()` for an anonymous user. Each stocked business has multiple locations/areas and fractional quantities.

### Upgrade database path

Passed. Organization and balances preserved.

### Extra baseline on the same isolated database

| Check | Result |
|---|---|
| `foundation-rls.sql` | Passed |
| `inventory-ledger.sql` | Failed: `CHECK: a fractional Each adjustment was accepted` |
| `counting-rls.sql` | Failed: `No items are kept, levelled, or stocked in that spot yet.` |
| Concurrency harness | 16/16 scenarios passed. Cleanup left the throwaway org, matching the existing harness README. |

### Frontend

`node --test FrontEnd/apps/itemsure/frontend/tests`  
333 results, 328 passed, 5 failed. Same five failures recorded by the audit.

---

## 11. Existing failures

Recorded separately from Phase 0A implementation work. Assertions were not weakened.

### Frontend (audit baseline, reproduced)

| Test | Finding |
|---|---|
| `cloverReadOnly.test.mjs` | Relative path does not resolve to the Edge Function from the FrontEnd checkout |
| `modifierTally.test.mjs` | Same repository path problem |
| `posAutoSchedule.test.mjs` | Same repository path problem |
| `posTabs.test.mjs` | Expected older Clover navigation route |
| `pourSuggest.test.mjs` | Expected no suggestion; implementation returns a piece-based suggestion |

### Database baseline (current product / script behavior)

| Item | Finding |
|---|---|
| Ambiguous business reset | `reset_demo()` wiped an `is_demo` business that also had a production-looking Clover merchant and inventory. Original item did not remain. This is the Demo Bar protection gap assigned to Phase 0C. |
| `inventory-ledger.sql` | Script still expects a fractional Each adjustment to be refused. Later migrations allow partial amounts. |
| `counting-rls.sql` | Script starts a spot count without placing items. `20261118000100_spot_count_items.sql` now snapshots only items kept, levelled, or stocked in that spot. |

`reset_demo()` correctly refused Business A and the Legacy Guest real business.

---

## 12. Newly discovered issues

1. **Windows embedded Postgres defaults to WIN1252.** A naïve local cluster cannot apply ItemSure migrations that contain UTF-8 comment punctuation. The harness now forces UTF8. A future Docker/Supabase stack already uses UTF8.
2. **Auth compatibility is SQL-only.** Phase 0A proved schema, RLS, ledger, and concurrency on real PostgreSQL. It did not prove the Supabase Auth HTTP API or PostgREST.
3. **Existing SQL verify scripts have drifted** from later migrations, confirming the audit note that some scripts are outdated.

No new inventory-calculation or authorization regressions were introduced, because no product code changed.

---

## 13. Remaining blockers

| Blocker | Impact |
|---|---|
| Docker Desktop is not installed | Preferred local Supabase stack was not started |
| System PostgreSQL is not installed | Dedicated server path was not used; embedded Postgres was used instead |
| Known C1 demo-reset behavior | Baseline remains red until Phase 0C |
| Five frontend tests | Standard frontend suite remains red |
| Two existing SQL verify scripts | Need later script updates; out of scope for 0A |

These blockers do not prevent using the isolated SQL harness for Phase 0B recovery work.

---

## 14. Section 4.10 acceptance criteria checklist

- [x] Isolated environment can be recreated consistently.  
  Clean and upgrade paths each drop and recreate `itemsure_phase0a` after marker verification.
- [x] All 60 existing migrations can be evaluated in sequence.  
  Clean UTF8 install applied all 60. The earlier WIN1252 failure is recorded in §9.
- [x] Test fixtures are entirely synthetic.  
  Fixed UUIDs, `phase0a-*` slugs, `@phase0a.test` users, synthetic Clover merchant `PHASE0A1`.
- [x] Authentication tests run under realistic authenticated roles.  
  `SET ROLE authenticated` plus JWT claims, matching existing verify scripts.
- [x] Production credentials are unnecessary.  
  Local postgres password only. No service-role production key.
- [x] External integrations cannot receive test requests.  
  No Clover HTTP calls; disposable DB has no `pg_net` / `http`.
- [x] Clean installation and upgrade paths are independently reproducible.  
  Both paths were executed on the isolated database.
- [x] Existing failures are documented separately from new failures.  
  See §11. The demo suite failure is an existing product defect, not a harness regression.

---

## 15. Recommendation regarding readiness for Phase 0B

**Phase 0B may start**, using this isolated harness, with these conditions:

1. Keep using `itemsure_phase0a` and the identity checks. Do not point recovery rehearsals at production.
2. Treat the embedded Postgres environment as sufficient for SQL recovery, ledger, and RLS rehearsal.
3. Install Docker and a throwaway local Supabase stack before any 0B/0G work that needs Auth HTTP, PostgREST, or Edge Function runtime.
4. Leave C1 and the other known defects visible. Phase 0B is recovery and preservation, not demo-reset repair.

Phase 0A stops here. No commit, push, deploy, or Phase 0B implementation was performed.

### Git working tree (Phase 0A only)

Parent repo new untracked path:

- `supabase-migrations/itemsure/verify/integration/`

FrontEnd new path:

- `FrontEnd/apps/itemsure/docs/PHASE_0A_REPORT.md`

Pre-existing uncommitted work in both repositories was left untouched. No production configuration files were changed.
