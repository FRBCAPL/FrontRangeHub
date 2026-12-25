# ItemSure recovery runbook

**Status:** Synthetic isolated rehearsal only.  
**Date:** 24 December 2026  
**Scope:** Phase 0B documentation for inventory and audit-history recovery, including the B01–B06 corrections.  
**Not authorized:** production backup, production restore, remote Supabase operations, or live Clover requests.

This runbook describes the recovery procedure that was actually demonstrated on the approved Phase 0A embedded PostgreSQL cluster. It does not claim that production backups are configured.

Previous Phase 0B implementation and audit reports remain in place.

---

## 1. Recovery architecture

ItemSure inventory, counts, purchasing, audit history, and Clover processing state live in the shared FrontRangeHub PostgreSQL project, mostly in the `itemsure` schema. Identity references live in `auth.users` and `itemsure.profiles`.

The demonstrated recovery design is:

1. Positively identify the harness-owned local cluster on `127.0.0.1:55432`.
2. Build a synthetic source database `itemsure_phase0a`.
3. Take a checksummed logical dump of `auth`, `itemsure`, and the disposable marker schema from one consistent snapshot.
4. Restore that dump into a separate disposable database only after independent completeness and destination checks.
5. Compare original and recovered records by identifier and field value, not by row counts alone.
6. Classify success only after verification, cleanup, and shutdown succeed for the current execution.

The current `embedded-postgres` Windows package used by Phase 0A does **not** include `pg_dump` or `pg_restore`. The rehearsal therefore used a PostgreSQL logical table dump written by the harness. Recovery restored those dumped rows. It did not rebuild the business by re-running fixture loaders.

Schema reconstruction on the recovery target uses the same 60 numbered ItemSure migrations. Data reconstruction uses the dump.

---

## 2. Required dependencies

| Dependency | Use |
|---|---|
| Node.js 20.x | Harness runtime |
| Existing integration `npm install` | `pg` and `embedded-postgres` already required by Phase 0A |
| Harness-owned `.pgdata` cluster | Isolated PostgreSQL 17.5 on port 55432 |
| `ITEMSURE_PHASE0A=1` | Required flag; not sufficient by itself |

No extra packages were added for Phase 0B. Tests do not run `npm install`.

---

## 3. Dataset coverage

The dump includes every ordinary table in:

- `auth`
- `itemsure`
- `itemsure_phase0a` (disposable marker)

Applicable groups:

| Group | Examples preserved in the rehearsal |
|---|---|
| Identity and ownership | `auth.users`, profiles, owner memberships |
| Business configuration | organization name/slug/features/archive state, accounts |
| Membership | roles, restricted location access, invitations, suspended members, role-permission overrides |
| Catalog | items, categories, units, conversions, packaging, placements |
| Locations | sites and storage areas |
| Inventory | balances, movements, transfer pairs, package details on movements |
| Counts | sessions, session items, entries, approved and rejected reviews, review lines |
| Purchasing | suppliers, shopping receipts, related receive movements |
| Audit | events, actors, timestamps, metadata |
| Clover | synthetic connection, mappings, recipes, modifiers, sales history, sale runs/hours, `stock_through`, actual positive deductions |
| Security-sensitive | synthetic `pos_credentials` rows |

Some catalog/Clover tables were present and dumped with zero rows in this synthetic dataset, including `item_extra_categories`, `item_always_with`, `standard_amounts`, `category_defaults`, `pos_modifier_items`, and `pos_scheduler`. Those tables are part of the recovery set even when empty.

The synthetic dataset includes microsecond-precision timestamps, including `2026-12-20 01:15:30.123456-07` on an audit event and `2026-12-19 00:08:09.654321-07` on Business A.

---

## 4. Backup procedure

Windows PowerShell, from the repository root:

```powershell
cd supabase-migrations\itemsure\verify\integration
$env:ITEMSURE_PHASE0A='1'
npm run test:recovery
```

The orchestrator starts a child rehearsal and accepts success only from the current execution report.

The runner:

1. Starts the owned cluster only after cluster-marker verification.
2. Recreates `itemsure_phase0a`.
3. Applies the 60 migrations and loads synthetic businesses, including a previously deducted Clover sales hour with `taken = 3`.
4. Records the original integrity baseline, including database-native timestamp text.
5. Opens one `REPEATABLE READ READ ONLY` transaction on a single connection and exports every recoverable table from that snapshot.
6. After that table snapshot commits, captures sequence positions separately, because sequences are non-MVCC.
7. Writes `results/recovery/<executionId>.dump.json` with a SHA-256 checksum of tables and sequences.
8. Records the recovery point as PostgreSQL `clock_timestamp()::text` from the snapshot transaction, including microseconds.

The recorded recovery point describes these guarantees:

- All recoverable table rows come from one repeatable-read snapshot.
- Sequence positions are captured after that snapshot and must not lag dumped maximum identifiers.
- A concurrent inventory change during backup must produce either a consistent recovered business or a refused backup. Mixed historical states are rejected.

Timestamp values are read as PostgreSQL text. The harness does not convert them through JavaScript `Date`.

The source database is left intact during backup. A later controlled concurrent adjustment is used only to prove snapshot consistency.

---

## 5. Restoration procedure

Restore is allowed only into:

- `itemsure_phase0a_recovery`
- `itemsure_phase0a_loss`

The runner refuses:

- the original source database
- `postgres`
- hosted or production URLs
- a destination that contains any unexpected recoverable records

Permitted initial destination state after migrations is limited to seed catalogs and the local marker:

- `itemsure.industry_types`
- `itemsure.roles`
- `itemsure.permissions`
- `itemsure.role_permissions`
- `itemsure.units_of_measure`
- `itemsure.unit_conversions`
- `itemsure_phase0a.environment`

Any other populated recoverable table, including an unexpected `auth.users` row, causes restoration to be refused before truncation.

Restoration steps:

1. Recreate the disposable target after identity checks.
2. Apply auth compatibility SQL and the 60 migrations.
3. Independently inventory the destination schema: tables, columns, sequences, identity columns, and foreign keys.
4. Validate artifact kind, checksum, row counts, and completeness against that independent inventory.
5. Inspect destination contents and refuse unexpected existing records.
6. Truncate recoverable tables on the target.
7. Insert dumped rows, restoring identity values and original timestamp text.
8. Restore sequences.
9. Rewrite the local disposable marker.
10. Compare recovered records with the original baseline, including native timestamp text.

The local marker `created_at` is rewritten on restore so the destination remains positively identified. That exclusion is documented. Business records are compared separately from that marker timestamp.

A valid checksum alone does not establish completeness.

---

## 6. Recovery ordering

Parents are restored before children using foreign-key order. Self-references and remaining cycles are restored with `session_replication_role = replica` for the restore transaction only.

Identity columns such as `inventory_movements.id` are inserted with their original values.

After restore, sequence positions must still be able to allocate new identifiers without colliding with recovered rows.

---

## 7. Integrity verification

Verification compares original and recovered snapshots table by table.

Additional checks:

- original organization identifiers remain
- ownership and restricted location scope remain
- exact decimal quantities remain
- each balance equals the ledger sum and the last movement `balance_after`
- transfer `source_id` values still have one out and one in
- approved and rejected count decisions remain
- audit events remain chronologically consistent
- database-native timestamp text matches exactly, including microseconds
- Clover `stock_through` and processed sale hours remain
- a later `take_pos_sales` call of a previously deducted period produces zero additional deductions
- Business B quantities remain independent of Business A
- movement rows are not duplicated
- a new recovered adjustment and transfer allocate unused identifiers and reconcile balances

`shopping_receipts` do not store movement identifiers. Receipt association is verified by preserved receipt rows plus the matching receive-reason movements.

Independent completeness checks, established from the destination schema rather than the artifact's own table list, cover:

- required tables and columns
- primary identifiers
- required sequences and subsequent identifier allocation
- foreign-key relationships
- historical movement relationships
- count approval relationships
- audit relationships
- Clover processing relationships

Documented exclusion:

| Object | Reason |
|---|---|
| `itemsure_phase0a.environment.created_at` | Destination marker timestamp is rewritten after restore. Token and purpose are still verified. |

---

## 8. Failure handling

The harness requires these cases to fail closed:

| Case | Expected result |
|---|---|
| Missing artifact | `RECOVERY_MISSING`, exit 1 |
| Incomplete artifact | `RECOVERY_INCOMPLETE`, exit 1 |
| Corrupted checksum | `RECOVERY_CORRUPT`, exit 1 |
| Missing populated table with valid checksum | `RECOVERY_INCOMPLETE` |
| Missing required sequence with valid checksum | `RECOVERY_INCOMPLETE` |
| Broken historical relationship | `RECOVERY_RELATION` |
| Incomplete required business dataset | `RECOVERY_INCOMPLETE` |
| Invalid sequence state | `RECOVERY_SEQUENCE` |
| Restore onto source database | identity refusal |
| Destination already populated | `RECOVERY_DESTINATION_NOT_EMPTY` |
| Unexpected destination authentication user | refused; user preserved unchanged |
| Interrupted restore | `RECOVERY_INTERRUPTED`; partial target remains visible |
| Duplicate restore onto populated target | refused |
| Balance/ledger mismatch | integrity check fails |
| Missing review lines | snapshot comparison fails |
| Interrupted current execution with a previous success report | `INCOMPLETE`; previous report cannot establish success |
| Cleanup failure | unsuccessful final classification |
| Shutdown failure | unsuccessful final classification |

A failed, incomplete, interrupted, or unclean recovery is never classified `RECOVERY_VERIFIED`.

---

## 9. Safe rollback procedure

This Phase 0B work changes no production runtime.

For the isolated rehearsal:

1. Keep the source database until comparison succeeds.
2. If restore fails, drop only the verified recovery or loss database.
3. Do not drop an unmarked cluster or an unrecognized database.
4. Shut the owned cluster down with `pg_ctl stop -m fast -w`.
5. Treat cleanup or shutdown failure as an unsuccessful recovery result.

A future production recovery should restore into a separate environment first, validate, and require explicit approval. A full shared-project restore must never be the automatic response to an isolated ItemSure incident.

If destination validation fails, restoration is refused and unexpected existing records remain unchanged.

---

## 10. Authorization verification

After restore, the rehearsal re-checks:

- Owner A still sees Business A and C, not B
- Owner B cannot read Business A items
- restricted staff still cannot read the unassigned location
- authenticated users still cannot read `pos_credentials`
- the archived business remains archived

These are database-role checks on the embedded cluster. They are not a full Supabase Auth HTTP or PostgREST rehearsal.

---

## 11. Windows-compatible instructions

```powershell
cd supabase-migrations\itemsure\verify\integration
$env:ITEMSURE_PHASE0A='1'
npm run test:recovery-unit
npm run test:recovery
```

If a leftover owned cluster is listening on 55432 after a failed run:

```powershell
.\node_modules\@embedded-postgres\windows-x64\native\bin\pg_ctl.exe stop -D .\.pgdata -m fast -w
```

Do not delete `.pgdata` while port 55432 is listening.

---

## 12. Recovery artifact handling and disposal

Dumps are written under `supabase-migrations/itemsure/verify/integration/results/recovery/`. That directory is gitignored.

Dumps contain synthetic Clover tokens. Do not commit them. Delete them with the rest of `results/` after independent verification if they are no longer needed.

Do not copy these dumps to production systems.

---

## 13. Security-sensitive information handling

`itemsure.pos_credentials` is included in the synthetic dump because recovery of a connected business is incomplete without connection secrets. In this rehearsal the token is the synthetic value created by the fixture loader.

Production credentials were not retrieved. A real recovery of Clover secrets would require a separately controlled procedure, access logging, and a destination that keeps credentials unreadable to ordinary authenticated roles.

The disposable marker token is local harness identity, not a production secret.

---

## 14. Shared Supabase infrastructure implications

Production ItemSure shares a Supabase project with other FrontRangeHub applications.

Implications:

- A full database restore would also rewind other applications' data.
- Shared `auth.users` identities are not ItemSure-only.
- ItemSure recovery planning must not disable anonymous auth, change global Auth settings, or delete shared users as an incidental step.
- The isolated rehearsal restored only a disposable local database. It did not exercise shared production Auth, Storage, or Edge Functions.

---

## 15. Potential effects on other FrontRangeHub applications

| Recovery type | Effect on other apps |
|---|---|
| Isolated synthetic restore | None |
| Individual ItemSure business restore in production | Possible if shared auth users or shared schemas are rewritten |
| Full production project restore | Rewinds every application on that project |

No other FrontRangeHub application was modified or restored in this phase.

---

## 16. Full database recovery versus individual business recovery

**Full database recovery** is what this rehearsal demonstrated: dump the isolated ItemSure database and restore it into a separate disposable database.

**Individual business recovery** was not demonstrated as a selective production procedure. The dump contains multiple businesses so the rehearsal can prove Business B is unchanged when the whole dataset is restored. Extracting one business from a shared production project would still need a separately verified procedure that preserves unrelated businesses and shared auth identities.

**Limitation:** logical dump/restore of one organization cannot be treated as proven production capability.

---

## 17. Synthetic capabilities actually demonstrated

- Complete synthetic multi-business dataset backup from one repeatable-read snapshot
- Sequence positions captured separately from that snapshot
- Restore into a separate disposable database
- Identifier and field-level comparison, including microsecond timestamps
- Restore after the original source database was dropped
- Concurrent inventory adjustment during backup produced a consistent recovered state
- Incomplete artifacts with valid checksums were refused
- Unexpected destination authentication users were preserved
- Repeat restore after recreating the target
- Post-recovery adjustment and transfer
- Replay of a previously deducted Clover period with zero additional deductions
- Controlled failure handling, including stale-report, cleanup, and shutdown failures
- Authorization checks on recovered data

---

## 18. Production recovery capabilities requiring separate verification

Not verified and not claimed:

- Existing Supabase backup subscription or retention
- Point-in-time recovery
- Production restore duration
- Production recovery point objective
- Selective single-business production restore
- Shared-project restore impact on other FrontRangeHub apps
- Recovery of real Clover credentials
- Application UI reopen of a recovered production business

Production recovery objectives should be established only after actual backup capabilities are separately verified.

---

## 19. Known limitations

- `pg_dump` / `pg_restore` are not in the current embedded Windows package; the demonstrated artifact is a logical table dump.
- Embedded PostgreSQL still does not provide Supabase Auth HTTP, PostgREST, or Edge Function runtime.
- Receipt-to-movement association is indirect.
- Some recoverable tables were empty in the synthetic dataset.
- Marker `created_at` is rewritten on restore.
- Sequences are captured after the table snapshot because PostgreSQL sequences are non-MVCC.
- Existing product defects C1, `inventory-ledger.sql`, `counting-rls.sql`, and five frontend tests remain visible and were not corrected.

---

## 20. Recovery point and timings

See `PHASE_0B_CORRECTIONS_REPORT.md` for the measured rehearsal durations, recovery points, and acceptance-test results from the corrected runs.

The earlier `PHASE_0B_REPORT.md` remains the record of the first Phase 0B implementation.
