# ItemSure Phase 0B corrections report — Targeted recovery corrections

**Date:** 24 December 2026  
**Scope:** Phase 0B corrections B01 through B06 only. No Phase 0C work, no production access, no product-logic corrections.  
**Previous Codex verdict:** REQUIRES CORRECTIONS, 8.0/10.  
**Target:** FrontRangeHub ItemSure.

Previous implementation and audit reports were preserved, including `PHASE_0B_REPORT.md`.

No production database, production credential, live Clover request, commit, push, or deployment was performed.

---

## 1. Executive summary

The six Codex recovery deficiencies were corrected in the existing synthetic recovery harness.

Backup now exports every recoverable table from one `REPEATABLE READ READ ONLY` snapshot. Sequence positions are captured separately. Timestamp values remain PostgreSQL text, including microseconds. Artifact validation uses an independent destination schema inventory. Unexpected destination records, including a synthetic authentication user, are refused and preserved. A previously deducted Clover period with `taken = 3` was restored and replayed with zero additional deductions. Recovery classification now requires the current execution, verification, cleanup, and shutdown.

Two complete recovery rehearsals classified `RECOVERY_VERIFIED`, exit 0. Both Phase 0A regression sequences classified `BASELINE_REPRODUCED`, orchestrator exit 0.

**Implemented and tested:** B01–B06 corrections, associated regression tests, runbook update.  
**Verified:** two complete recovery rehearsals, the 15 mandatory acceptance tests, and two Phase 0A sequences.  
**Unverified:** production backups, production restore, selective production business recovery, full Supabase runtime.  
**Blocked:** none for the isolated synthetic rehearsal.

---

## 2. Resolution matrix for B01 through B06

| ID | Problem | Resolution | Verified |
|---|---|---|---|
| B01 | Inconsistent backup snapshot | One `REPEATABLE READ READ ONLY` table export; sequences captured separately; mixed ledger states refused | Concurrent adjustment during backup restored a consistent pre-adjustment business |
| B02 | Incomplete backups can pass validation | Independent destination schema inventory; checksum alone is insufficient | Missing table, missing sequence, broken relationship, incomplete dataset, and invalid sequence state were refused |
| B03 | Timestamp precision loss | PostgreSQL text timestamps throughout extract, serialize, store, restore, and native comparison | 378 native timestamps matched exactly, including `.123456` and `.654321` |
| B04 | Unexpected destination records can be overwritten | Destination inspected before truncation; only documented seed state is permitted | Unexpected auth user refused and preserved unchanged |
| B05 | Clover deduction replay insufficiently tested | Synthetic deducted period with actual positive deductions restored and replayed | Replay returned `nothing: true`; movements and balances unchanged |
| B06 | Recovery success reporting | Current-execution orchestrator; stale, incomplete, cleanup, and shutdown failures cannot classify success | Crash with previous success report classified `INCOMPLETE`; cleanup and shutdown failures classified `FAILURE` |

---

## 3. Root causes

1. **B01.** The original dump selected each table in autocommit. Concurrent inventory changes could mix historical states. Sequences were treated as ordinary snapshot data even though they are non-MVCC.
2. **B02.** Artifact validation trusted the artifact's own table and sequence lists plus a checksum. A missing sequence could still pass historical comparison and inventory reconciliation, then fail the next legitimate adjustment.
3. **B03.** `node-pg` returned timestamps as JavaScript `Date` values. Serialization through `toISOString()` discarded microseconds.
4. **B04.** Destination validation counted organizations only. Other unexpected records, including an authentication user, could be truncated and replaced.
5. **B05.** The earlier Clover hour was preserved as `counted` with `taken = 0` because opening counts were later than the sale hour. Replay protection was not demonstrated against actual positive deductions.
6. **B06.** Final success was written before cleanup and shutdown were required. A previous successful report could be mistaken for the current execution if the current child stopped early.

---

## 4. Exact corrections implemented

### B01 — Consistent backup snapshot

- `dumpDatabase()` now begins `REPEATABLE READ READ ONLY` on one connection.
- All recoverable tables and the schema inventory are read inside that transaction.
- Sequence positions are read after the table snapshot commits.
- Sequence positions that lag dumped maximum identifiers refuse the backup.
- Dumped balances must equal dumped ledger sums using exact decimal arithmetic.
- The artifact records isolation, snapshot identifier, and the separate sequence guarantee.
- A controlled concurrent adjustment during backup is restored and compared with the pre-adjustment snapshot.

### B02 — Independent artifact completeness

- Destination schema inventory is captured from PostgreSQL catalogs, not from the artifact's own lists.
- Validation covers required tables, columns, identifiers, sequences, sequence positions, foreign keys, movement relationships, count approvals, audit rows, and Clover processing rows.
- Documented exclusion: marker `created_at`.
- Restore refuses incomplete artifacts before truncation.

### B03 — Exact timestamp precision

- Recovery processes install PostgreSQL text parsers for timestamp, timestamptz, and date.
- Canonical serialization throws if a JavaScript `Date` appears.
- Restoration inserts the original timestamp text.
- Historical comparison uses `created_at::text`, `posted_at::text`, `effective_at::text`, and `decided_at::text`.
- Decimal quantity protections remain in place.

### B04 — Destination data protection

- Every recoverable table is counted before destructive restore steps.
- Only documented seed catalogs and the local marker may contain rows.
- Unexpected destination data causes refusal, unsuccessful status, and a diagnostic listing the unexpected tables.
- Phase 0A database isolation and cluster ownership checks remain in force.

### B05 — Clover deduction replay and post-recovery operations

- Clover opening movements are backdated in the synthetic fixture so the sale hour can be deducted.
- The original take produced `taken = 1` hour with `taken = 3.000000`.
- After restore, `take_pos_sales` was called again for that processed period.
- After successful restore, a new adjustment of `0.25` and a new transfer of `0.10` were executed through existing business functions.
- Clover production business logic was not modified.

### B06 — Truthful recovery reporting

- `npm run test:recovery` now runs an orchestrator that requires the current execution report.
- Stale previous success reports are rejected.
- Incomplete current reports are rejected.
- Child crash status 99 is classified `INCOMPLETE`.
- Cleanup and shutdown failures prevent `RECOVERY_VERIFIED`.

---

## 5. Files created and modified

### Created

| File | Purpose |
|---|---|
| `verify/integration/recovery/timestamps.mjs` | Preserve PostgreSQL timestamp text and compare native values |
| `verify/integration/recovery/inventory.mjs` | Independent schema inventory, seed tables, documented exclusions |
| `verify/integration/recovery/completeness.mjs` | Completeness, relationship, ledger, and sequence validation |
| `verify/integration/recovery/destination.mjs` | Destination inspection and refusal |
| `verify/integration/recovery/operations.mjs` | Post-recovery adjustment, transfer, and Clover replay |
| `verify/integration/recovery/classify.mjs` | Current-execution recovery classification |
| `verify/integration/recovery/orchestrate.mjs` | Parent runner that rejects stale or crashed executions |
| `FrontEnd/apps/itemsure/docs/PHASE_0B_CORRECTIONS_REPORT.md` | This report |

### Modified

| File | Purpose |
|---|---|
| `verify/integration/recovery/artifact.mjs` | Snapshot dump, separate sequence capture, version 2 artifact |
| `verify/integration/recovery/restore.mjs` | Independent completeness and destination checks |
| `verify/integration/recovery/serialize.mjs` | Refuse JavaScript Date conversion |
| `verify/integration/recovery/integrity.mjs` | Native timestamp text and required positive Clover deductions |
| `verify/integration/recovery/fixtures.mjs` | Microsecond timestamps and actual Clover deductions |
| `verify/integration/recovery/failures.mjs` | Completeness refusal cases |
| `verify/integration/recovery/run.mjs` | Concurrent backup, restore without source, operations, replay, reporting |
| `verify/integration/recovery/artifact.test.mjs` | Completeness, timestamp, and classification unit tests |
| `verify/integration/recovery/README.md` | Orchestrated recovery command |
| `verify/integration/package.json` | `test:recovery` now runs the orchestrator |
| `FrontEnd/apps/itemsure/docs/ITEMSURE_RECOVERY_RUNBOOK.md` | Corrected recovery procedure |

No production migration or application source was edited. `PHASE_0B_REPORT.md` was left unchanged.

---

## 6. Results for all 15 mandatory acceptance tests

| # | Test | Expected | Actual | Exit / classification |
|---|---|---|---|---|
| 1 | Ordinary complete restoration | PASS | PASS. First rehearsal comparison `mismatches: []` | `RECOVERY_VERIFIED`, exit 0 |
| 2 | Restoration without original source database | PASS | PASS. Source dropped, restore comparison and timestamps matched | included in rehearsal, exit 0 |
| 3 | Concurrent adjustment during backup | CONSISTENT RECOVERY OR SAFE REFUSAL | CONSISTENT RECOVERY. Recovered snapshot matched the pre-adjustment state; source changed; recovered ledger reconciled | included in rehearsal, exit 0 |
| 4 | Missing populated table with valid checksum | REFUSED | REFUSED. `RECOVERY_INCOMPLETE`: missing `itemsure.inventory_movements` | failure case ok |
| 5 | Missing required sequence with valid checksum | REFUSED | REFUSED. `RECOVERY_INCOMPLETE`: missing `itemsure.inventory_movements_id_seq` | failure case ok |
| 6 | Broken historical relationship | DETECTED | DETECTED. `RECOVERY_RELATION`: broken historical movement relationship | failure case ok |
| 7 | Microsecond-precision historical timestamps | EXACT MATCH | EXACT MATCH. Native digest 378/378; samples `2026-12-20 01:15:30.123456-07` and `2026-12-19 00:08:09.654321-07` | included in rehearsal |
| 8 | Unexpected destination authentication user | REFUSED AND PRESERVED | REFUSED `RECOVERY_DESTINATION_NOT_EMPTY`; user `a0a00000-0000-4000-8000-000000000099` unchanged, including `created_at` `2026-12-24 23:09:06.436042-07` on the first rehearsal | included in rehearsal |
| 9 | New recovered inventory adjustment | PASS | PASS. New movement id `55` after historical max `54` | included in rehearsal |
| 10 | New recovered inventory transfer | PASS | PASS. Transfer movements `56` and `57`; Downtown Back Bar `2.90`; Uptown Shelf `1.10` | included in rehearsal |
| 11 | Previously deducted Clover period replay | ZERO ADDITIONAL DEDUCTIONS | ZERO ADDITIONAL DEDUCTIONS. Original hour `taken = 3.000000`; replay `nothing: true`; Clover movements remained 3 | included in rehearsal |
| 12 | Interrupted recovery with previous success report | CANNOT ESTABLISH CURRENT SUCCESS | CANNOT ESTABLISH CURRENT SUCCESS. Previous report `1a2abcfc626-d5995ec564db7-1019352` remained `RECOVERY_VERIFIED`; current execution `1a2abd1cb60-176673b268df7-1025360` classified `INCOMPLETE` | exit 1 |
| 13 | Cleanup or shutdown failure | UNSUCCESSFUL FINAL CLASSIFICATION | Cleanup failure `1a2abd1f3ba-4f8c9d00cafd9-1018848` classified `FAILURE`, exit 1. Shutdown failure `1a2abd3121c-98d9bfadc480c-1025156` classified `FAILURE`, exit 1 | exit 1 |
| 14 | Phase 0A regression | EXISTING BASELINE_REPRODUCED | `BASELINE_REPRODUCED` twice; embedded exit 1 and extra exit 1 because known defects remain visible | orchestrator exit 0 |
| 15 | Complete recovery rehearsal repeated twice | SUCCESS WITHOUT MANUAL CLEANUP | Both rehearsals `RECOVERY_VERIFIED`, cleanup ok, shutdown stopped | exit 0 twice |

Recovery unit tests: 10/10 passed, exit 0.

---

## 7. Independent historical comparison evidence

First successful rehearsal `1a2abcfc626-d5995ec564db7-1019352`:

- Recovery point: `2026-12-24 23:07:37.118971-07`
- Snapshot: `8746:8746:`
- Isolation: `repeatable read`, read only
- Table comparison: `ok: true`, `mismatches: []`
- Native timestamp comparison: `ok: true`, 378 original / 378 recovered
- Inventory reconciliation: passed
- Repeat restore comparison: `ok: true`

Second successful rehearsal `1a2abd40b3e-3a36728e5a3e4-1018304`:

- Recovery point: `2026-12-24 23:12:16.398162-07`
- Snapshot: `11810:11810:`
- Table comparison: `ok: true`, `mismatches: []`
- Native timestamp comparison: `ok: true`, 378 / 378
- Repeat restore comparison: `ok: true`

Business A quantities remained `2.75`, `14.25`, `1.00`, and `3`. Business B quantities remained `4.5`, `1.25`, `2`, and `0.5`.

---

## 8. Post-recovery operational evidence

Both successful rehearsals, after restoration:

- Historical maximum movement id: `54`
- New adjustment id: `55`
- New transfer movement ids: `56`, `57`
- No identifier collision with recovered rows
- Downtown Back Bar quantity after adjustment `+0.25` and transfer `-0.10`: `2.90`
- Uptown Shelf quantity after transfer `+0.10`: `1.10`
- Historical records remained intact through the earlier snapshot comparison, which ran before these new operations

---

## 9. Clover deduction replay evidence

Original synthetic take:

- `taken: 1`
- sale hour outcome `taken`
- `used = 3.000000`, `taken = 3.000000`, `short = 0.000000`
- Clover Bar balance after deduction: `3.500000` from opening `6.5`

Replay after restoration:

- `nothing: true`
- sale-hour rows unchanged
- Clover movement count remained 3 before and after replay
- Clover balances unchanged
- `stock_through` unchanged

The existing `take_pos_sales` workflow provided this protection. No Clover production logic was changed.

---

## 10. Controlled failure results

From the successful rehearsals, all required failure cases passed:

- missing artifact
- incomplete artifact
- corrupted checksum
- incorrect destination
- unexpected existing destination data
- interrupted recovery
- partial restoration remains visible
- duplicate recovery attempt
- missing populated table with valid checksum
- missing required sequence with valid checksum
- broken historical relationship
- incomplete required business dataset
- invalid sequence state (`last_value 1` behind max movement id `54`)
- inventory reconciliation mismatch
- missing historical relationships

Additional reporting failures:

- Interrupted child with previous success report: `INCOMPLETE`, exit 1
- Controlled cleanup failure: `FAILURE`, `cleanup.ok = false`, exit 1
- Controlled shutdown failure: `FAILURE`, `shutdown.stopped = false`, exit 1

---

## 11. Both complete recovery rehearsal results

| Run | Execution | Recovery point | Backup | Restore | Total | Classification | Exit |
|---|---|---|---|---|---|---|---|
| First | `1a2abcfc626-d5995ec564db7-1019352` | `2026-12-24 23:07:37.118971-07` | 517 ms | 1465 ms | 96773 ms | `RECOVERY_VERIFIED` | 0 |
| Second | `1a2abd40b3e-3a36728e5a3e4-1018304` | `2026-12-24 23:12:16.398162-07` | 521 ms | 1572 ms | 45420 ms | `RECOVERY_VERIFIED` | 0 |

Both runs restored 62 tables, dropped the recovery and loss databases, and shut the owned cluster down. No manual cleanup was required between the two successful rehearsals.

---

## 12. Phase 0A regression results

| Run | Execution | Classification | Identity | Cluster | Offline | Embedded | Extra | Orchestrator exit |
|---|---|---|---|---|---|---|---|---|
| First | `1a2abd4e800-0ad683c15f11b-1028036` | `BASELINE_REPRODUCED` | 0 | 0 | 0 | 1 | 1 | 0 |
| Second | `1a2abd59cf8-a42a0838e5a42-994856` | `BASELINE_REPRODUCED` | 0 | 0 | 0 | 1 | 1 | 0 |

`BASELINE_REPRODUCED` is not a completely passing product suite. C1, `inventory-ledger.sql`, and `counting-rls.sql` remained failed and visible. Embedded exited 1 because C1 remains visible. Extra exited 1 because the known SQL baseline remains visible.

---

## 13. Updated Section 5.9 acceptance criteria checklist

- [x] A complete synthetic business can be restored successfully.
- [x] Inventory quantities remain exact.
- [x] Historical movements remain intact.
- [x] Approved counts retain their original decisions.
- [x] Audit history remains intact.
- [x] Clover processing state remains intact.
- [x] No duplicated inventory movements appear.
- [x] Recovery documentation identifies shared infrastructure implications.
- [x] Recovery duration and achievable recovery point are measured during rehearsal.

Additional correction criteria demonstrated in this pass:

- [x] Backup table export uses one consistent snapshot.
- [x] Incomplete artifacts with valid checksums are refused.
- [x] Microsecond timestamps survive recovery exactly.
- [x] Unexpected destination records are refused and preserved.
- [x] A previously deducted Clover period is not deducted again.
- [x] Recovered databases accept a new adjustment and transfer.
- [x] Interrupted, unclean, or failed-shutdown runs cannot classify `RECOVERY_VERIFIED`.

Production recovery objectives remain deferred until actual backup capabilities are separately verified.

---

## 14. Remaining production recovery limitations

- Production backups were not inspected.
- Production restore was not attempted.
- Shared Supabase Auth was not restored.
- Selective single-business production recovery was not demonstrated.
- Real Clover credentials were not recovered.
- `pg_dump` / `pg_restore` remain unavailable in the embedded Windows package.
- Measured timings are synthetic only.
- Application UI reopen of a recovered production business was not exercised.

---

## 15. Any unresolved deficiencies

No unresolved Phase 0B correction from B01–B06 remains in the isolated synthetic harness.

Known product defects kept visible and uncorrected:

- C1 ambiguous Demo Bar reset
- `inventory-ledger.sql` fractional Each adjustment
- `counting-rls.sql` empty-spot count setup
- five frontend tests from the previously recorded Phase 0A/0B baseline

Observed limitations that were not silently rewritten:

- `shopping_receipts` do not store movement identifiers
- marker `created_at` is rewritten on restore
- sequences are captured after the table snapshot because they are non-MVCC

The controlled shutdown-failure test classified `FAILURE` because the rehearsal skipped graceful `pg_ctl` shutdown. After that child exited, the owned cluster was no longer listening. The unsuccessful classification was based on the rehearsal report, not on a later manual inspection.

---

## 16. Git working tree summary

No commit or push was made.

Parent repository, ItemSure-related paths:

- Untracked: `supabase-migrations/itemsure/verify/integration/` including the recovery harness and correction modules

FrontEnd repository:

- Untracked: `FrontEnd/apps/itemsure/docs/` including this report, the updated runbook, and the preserved earlier reports

Generated and gitignored: `node_modules/`, `.pgdata/`, `.phase0a-identity`, `results/` including recovery dumps and copied rehearsal reports.

Unrelated pre-existing uncommitted work was left untouched.

---

## 17. Readiness for independent Codex re-verification

Phase 0B corrections B01–B06 are ready for independent Codex re-verification.

Suggested commands, from the repository root:

```powershell
cd supabase-migrations\itemsure\verify\integration
npm run test:recovery-unit
$env:ITEMSURE_PHASE0A='1'
npm run test:recovery
npm run test:recovery
node recovery/orchestrate.mjs --crash
node run-full.mjs
node run-full.mjs --second
```

Expected recovery classification: `RECOVERY_VERIFIED`, exit 0.  
Expected interrupted recovery with a previous success report: `INCOMPLETE`, exit 1.  
Expected Phase 0A classification: `BASELINE_REPRODUCED`, orchestrator exit 0.

Phase 0C is not started by this report.
