# ItemSure Phase 0B report — Inventory and audit history recovery

**Date:** 24 December 2026  
**Scope:** Phase 0B only. No Phase 0C work, no production access, no product-logic corrections.  
**Phase 0A status:** Independently approved at 9.5/10.  
**Target:** FrontRangeHub ItemSure.

Previous audit and implementation reports were preserved.

No production database, production credential, live Clover request, commit, push, or deployment was performed.

---

## 1. Executive summary

Phase 0B established a documented synthetic recovery procedure on the approved Phase 0A isolated PostgreSQL cluster.

A complete synthetic dataset covering multiple businesses was dumped, restored into a separate disposable database, and compared field by field with the original baseline. Original identifiers, decimal quantities, movement history, approved and rejected counts, audit chronology, Clover processing position, and unrelated Business B records were preserved. Repeat restoration after recreating the target produced the same records without duplicate movements.

The current embedded Windows package does not include `pg_dump`. Recovery therefore used a checksummed logical table dump. Fixture loaders were used only to create the original dataset, not to fake recovery.

Phase 0A regression remained `BASELINE_REPRODUCED` on two complete sequences. Frontend baseline remained 333 tests, 328 passed, 5 failed.

**Implemented and tested:** recovery dataset, logical backup/restore, integrity comparison, failure handling, runbook.  
**Verified:** two recovery rehearsals and two Phase 0A regression sequences.  
**Unverified:** production backups, production restore, selective production business recovery, full Supabase runtime.  
**Blocked:** none for the isolated synthetic rehearsal.

---

## 2. Recovery architecture and design decisions

- Reuse the Phase 0A owned cluster, identity token, and cluster marker.
- Keep the source database `itemsure_phase0a` intact during rehearsal.
- Restore into `itemsure_phase0a_recovery`.
- Use `itemsure_phase0a_loss` for interrupted restore and mismatch tests.
- Dump every table in `auth`, `itemsure`, and `itemsure_phase0a`.
- Compare canonicalized row values, not counts alone.
- Refuse restore onto the source database or a populated destination.
- Do not change production migrations or application logic.

---

## 3. Files created and modified

### Created

| File | Purpose |
|---|---|
| `verify/integration/recovery/serialize.mjs` | Canonical values and checksums |
| `verify/integration/recovery/dataset.mjs` | Table discovery, coverage groups, restore order |
| `verify/integration/recovery/artifact.mjs` | Logical dump, checksum, artifact validation |
| `verify/integration/recovery/restore.mjs` | Destination-checked restore |
| `verify/integration/recovery/fixtures.mjs` | Rich synthetic recovery dataset |
| `verify/integration/recovery/integrity.mjs` | Snapshot comparison and reconciliation |
| `verify/integration/recovery/authz.mjs` | Post-restore authorization checks |
| `verify/integration/recovery/failures.mjs` | Controlled failure cases |
| `verify/integration/recovery/run.mjs` | Rehearsal runner |
| `verify/integration/recovery/artifact.test.mjs` | Offline artifact tests |
| `verify/integration/recovery/README.md` | How to run recovery verification |
| `FrontEnd/apps/itemsure/docs/ITEMSURE_RECOVERY_RUNBOOK.md` | Recovery runbook |
| `FrontEnd/apps/itemsure/docs/PHASE_0B_REPORT.md` | This report |

### Modified

| File | Purpose |
|---|---|
| `verify/integration/identity.mjs` | Allow recovery and loss database names |
| `verify/integration/identity.test.mjs` | Recovery database identity tests |
| `verify/integration/embedded-config.mjs` | Recovery and loss URLs |
| `verify/integration/package.json` | `test:recovery` and `test:recovery-unit` |

No production migration or application source was edited.

---

## 4. Recovery dataset coverage matrix

The second rehearsal dumped 62 tables. Representative recovered coverage:

| Group | Evidence |
|---|---|
| Identity | 13 `auth.users`, 13 profiles |
| Organizations | 10 businesses, including archived Business D |
| Membership | 14 memberships, 1 location restriction, 1 invitation, 1 role-permission override |
| Catalog | 22 items, 6 categories, packaging row, 22 placements |
| Inventory | balances, movements, 1 package-movement row, 1 transfer pair |
| Counts | 20 approved reviews, 1 rejected review |
| Purchasing | supplier row and shopping receipt |
| Audit | chronological audit events present |
| Clover | synthetic merchant `PHASE0A1`, credentials hidden from authenticated role, sale-hour processing row, recipes and modifiers |

Empty but included tables: `item_extra_categories`, `item_always_with`, `standard_amounts`, `category_defaults`, `pos_modifier_items`, `pos_scheduler`, and other unused recoverable tables.

Security-sensitive material: synthetic `pos_credentials` only.

---

## 5. Backup and restore execution evidence

Both rehearsals used actual dump files under gitignored `results/recovery/`.

| Run | Execution identity | Artifact checksum | Tables restored |
|---|---|---|---|
| First | `1a2abb7b47e-ca9e0561916ee-1025284` | `6e89d3b8805ab5f44a3d65e6b5a53b7cd06dc66fd1ec1b17c8011b5e374f4057` | 62 |
| Second | `1a2abb8445f-3dac8777c43ce-1022704` | `516472191dcaa9dfb8099f1514bb9913f0a658c71845f6e809f72a3e8ecf5d3e` | 62 |

Source snapshots after restore and after failure tests matched the original baseline on both runs.

---

## 6. Original versus recovered integrity comparisons

Both runs: comparison `ok: true`, `mismatches: []`.

Business A recovered quantities on the second run:

- Downtown Back bar `2.75`
- Downtown Walk-in `14.25`
- Uptown Shelf `1.00`
- Uptown Cage `3`

Business B recovered quantities remained `4.5`, `1.25`, `2`, `0.5`.

These are exact decimal values from PostgreSQL `numeric`, not rounded display values.

---

## 7. Inventory reconciliation results

Original and recovered reconciliations both returned `ok: true` with no mismatches.

The check required each balance to equal the ledger sum and the last movement `balance_after`.

A controlled mismatch on the loss database produced 4 reconciliation failures and was not reported as successful recovery.

---

## 8. Audit history preservation results

Recovered audit events remained chronologically consistent. Count reviews remained 20 approved and 1 rejected. Transfer pair count remained 1 with no broken pairs.

Existing limitation: `shopping_receipts` do not store movement identifiers. The rehearsal preserved the receipt row and the matching receive movement.

---

## 9. Ownership and authorization results

After restore:

- Owner A memberships preserved
- cross-business isolation preserved
- restricted staff location scope preserved
- Clover credentials remained hidden from the authenticated role
- archived business remained archived

The expected `permission denied for table pos_credentials` log line is the authenticated denial check, not a recovery failure.

---

## 10. Clover processing state preservation results

Recovered connection:

- merchant `PHASE0A1`
- `stock_through` `2026-12-25T03:00:00.000Z`
- sale hour `2026-12-25T02:00:00.000Z`, outcome `counted`, taken `0.000000`

A later `take_pos_sales` call returned `taken: 0`. The already processed hour was not deducted again. Duplicate movement check remained empty.

No live Clover request was made. The token in the dump is synthetic.

---

## 11. Controlled failure testing results

Both rehearsals recorded the same failure outcomes:

| Case | Result |
|---|---|
| Missing artifact | failed closed, `RECOVERY_MISSING` |
| Incomplete artifact | failed closed, `RECOVERY_INCOMPLETE` |
| Corrupted artifact | failed closed, `RECOVERY_CORRUPT` |
| Incorrect destination | refused source restore |
| Unexpected existing destination data | `RECOVERY_DESTINATION_NOT_EMPTY` |
| Interrupted recovery | `RECOVERY_INTERRUPTED` after 3 tables |
| Partial restoration | remained visible and incomplete |
| Duplicate recovery attempt | refused |
| Inventory reconciliation mismatch | detected, 4 mismatches |
| Missing historical relationships | detected; review lines and balances differed |

Failed recoveries returned exit status 1 during implementation. Successful rehearsals returned exit status 0 with classification `RECOVERY_VERIFIED`.

---

## 12. Recovery timing measurements

| Measurement | First rehearsal | Second rehearsal |
|---|---:|---:|
| Baseline integrity | 412 ms | 274 ms |
| Backup | 297 ms | 368 ms |
| Restoration | 1386 ms | 1657 ms |
| Integrity verification | 499 ms | 598 ms |
| Total rehearsal, including failure tests and shutdown | 22657 ms | 21977 ms |
| Recovery point | `2026-12-25T05:41:17.359Z` | `2026-12-25T05:41:53.802Z` |

These timings apply only to the synthetic isolated dataset. They are not production recovery guarantees.

---

## 13. Phase 0A regression results

Command:

```powershell
cd supabase-migrations\itemsure\verify\integration
$env:ITEMSURE_PHASE0A='1'
node run-full.mjs
node run-full.mjs --second
```

| Run | Execution identity | Classification | Orchestrator exit |
|---|---|---|---:|
| First | `1a2abb8c463-4646a089533c9-1024040` | `BASELINE_REPRODUCED` | 0 |
| Second | `1a2abb96bf7-2c6c5d07cc2a6-1011248` | `BASELINE_REPRODUCED` | 0 |

Both runs:

- identity, cluster, and offline exited 0
- embedded exited 1 because C1 remains visible
- extra exited 1 because known SQL baseline remains visible
- `allRequestedTestsPassed: false`
- clean and upgrade paths applied through `20261118000100_spot_count_items.sql`
- upgrade preservation `mismatches: []`
- C1 `beforeBalances: 2`, `originalItemRemains: false`
- 16 concurrency passes, disposal leftovers 0, dedicated database dropped
- graceful shutdown `server stopped`

`BASELINE_REPRODUCED` is not a completely passing product suite.

Frontend: 333 tests, 328 passed, 5 failed: `cloverReadOnly.test.mjs`, `modifierTally.test.mjs`, `posAutoSchedule.test.mjs`, `posTabs.test.mjs`, `pourSuggest.test.mjs`.

---

## 14. Existing versus newly discovered defects

### Existing, kept visible

- C1 ambiguous Demo Bar reset
- `inventory-ledger.sql` fractional Each adjustment
- `counting-rls.sql` empty-spot count setup
- five frontend tests

### Observed during recovery, not silently corrected

- `shopping_receipts` do not store movement identifiers.
- `embedded-postgres` Windows binaries omit `pg_dump` / `pg_restore`.
- Marker `created_at` is rewritten on restore so destination identity remains valid.

No new inventory-calculation or authorization product defect was corrected in this phase.

---

## 15. Production recovery limitations

- Production backups were not inspected.
- Production restore was not attempted.
- Shared Supabase Auth was not restored.
- Selective single-business production recovery was not demonstrated.
- Real Clover credentials were not recovered.
- Measured timings are synthetic only.

---

## 16. Section 5.9 acceptance criteria checklist

- [x] A complete synthetic business can be restored successfully.
- [x] Inventory quantities remain exact.
- [x] Historical movements remain intact.
- [x] Approved counts retain their original decisions.
- [x] Audit history remains intact.
- [x] Clover processing state remains intact.
- [x] No duplicated inventory movements appear.
- [x] Recovery documentation identifies shared infrastructure implications.
- [x] Recovery duration and achievable recovery point are measured during rehearsal.

Production recovery objectives remain deferred until actual backup capabilities are separately verified.

---

## 17. Remaining blockers

None for the isolated synthetic Phase 0B rehearsal.

Remaining product blockers belong to later phases, starting with Phase 0C Demo Bar protection. Production recovery capability is unverified, not a silent success.

---

## 18. Git working tree summary

No commit or push was made.

Parent repository, ItemSure-related paths:

- Modified: concurrency README/fixtures/lib/run from earlier approved Phase 0A work
- Untracked: `concurrency/disposal.mjs`, `concurrency/package-lock.json`, `integration/` including the new `recovery/` harness

FrontEnd repository:

- Untracked: `FrontEnd/apps/itemsure/docs/` including this report and the recovery runbook

Generated and gitignored: `node_modules/`, `.pgdata/`, `.phase0a-identity`, `results/` including recovery dumps.

Unrelated pre-existing uncommitted work was left untouched.

---

## 19. Readiness for independent Codex verification

Phase 0B is ready for independent Codex verification.

Suggested commands, from the repository root:

```powershell
cd supabase-migrations\itemsure\verify\integration
npm run test:identity
npm run test:recovery-unit
$env:ITEMSURE_PHASE0A='1'
npm run test:recovery
node run-full.mjs
node run-full.mjs --second
node --test ..\..\..\..\FrontEnd\apps\itemsure\frontend\tests
```

Expected recovery classification: `RECOVERY_VERIFIED`, exit 0.  
Expected Phase 0A classification: `BASELINE_REPRODUCED`, orchestrator exit 0.

Phase 0C is not started by this report.
