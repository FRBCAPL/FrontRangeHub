# ItemSure Phase 0C report — Demo Bar authorization and real-business protection

**Date:** 24 December 2026  
**Scope:** Phase 0C only. Isolated implementation and synthetic testing. No production deployment.  
**Previous approvals:** Phase 0A 9.5/10, Phase 0B 9.5/10.  
**Target:** FrontRangeHub ItemSure.

No production database, production credential, live Clover request, commit, push, or deployment was performed.

Production protection is **not active**. The new migrations have not been applied to any live ItemSure database.

---

## 1. Executive summary

Phase 0C corrects the confirmed C1 Demo Bar data-loss defect in the disposable synthetic environment.

Destructive reset, wipe, and seed now require authoritative demo provenance created by `enter_demo()`. The mutable `organizations.is_demo` flag remains for presentation and filtering. It is no longer sufficient authorization.

Ordinary businesses, uncertain legacy demos, archived organizations, guest-owned real businesses, inventory history, and real Clover records are preserved. A properly provisioned Demo Bar can still be opened and reset by its designated owner. Sample wipe and seed no longer disable table-wide protection triggers.

**Implemented:** provenance, classification guards, reset eligibility, trigger-safe sample maintenance, two forward migrations, frontend refusal copy, Edge Function Clover refusal, regression tests.  
**Independently testable:** yes, through the existing Phase 0A/0B disposable harness.  
**Successfully tested:** clean install, 60-migration upgrade, historical C1 reproduction, corrected C1 refusal, 23 Phase 0C checks, recovery rehearsal, extra SQL/concurrency baseline, frontend baseline.  
**Untested:** production migration, production Demo Bar usage, live Clover, full hosted Supabase Auth/PostgREST.  
**Blocked:** none for isolated synthetic verification.  
**Ready for deployment:** no. Codex T3 independent verification is required first.  
**Actually deployed:** no.

---

## 2. Original C1 root cause

`reset_demo(uuid)` trusted `organizations.is_demo` plus active membership.

`enter_demo()` opened any active-member `is_demo` organization and reseeded it when it had no locations.

`wipe_demo_bar` and `seed_demo_bar` deleted inventory, counts, audit, and Clover sample rows after `ALTER TABLE ... DISABLE TRIGGER` on count and ledger guards.

An organization could therefore be wiped when it was flagged `is_demo` even if it also had real-business characteristics. Phase 0A reproduced this: resetting the ambiguous synthetic business removed the original item (`originalItemRemains: false`, `beforeBalances: 2`).

---

## 3. Implemented authorization architecture

Authoritative eligibility lives in `itemsure.demo_provenance`:

| Field | Purpose |
|---|---|
| `organization_id` | Dedicated demo organization |
| `original_owner_id` | Designated demo owner |
| `created_at` | Provenance creation time |
| `provisioning_origin` | Must be `enter_demo` |
| `eligibility_state` | `eligible`, `review`, or `revoked` |

Ordinary authenticated users cannot read or write provenance. There is no automatic backfill from names, slugs, settings, or `is_demo`.

`itemsure.assert_demo_reset_eligible` requires all of:

- authenticated caller
- provenance row
- `eligibility_state = eligible`
- `provisioning_origin = enter_demo`
- caller is the original owner
- active owner membership
- `is_demo = true`
- organization not archived
- no real Clover credentials
- any Clover connection is the synthetic `DEMO` / `sandbox` merchant
- no contradictory missing organization

Ambiguous, missing, or contradictory state raises `This business cannot be reset as a Demo Bar.`

`wipe_demo_bar` and `seed_demo_bar` independently re-validate eligibility. They remain revoked from `authenticated`.

A transaction-scoped `itemsure.demo_maintenance` row, bound to organization, transaction id, and backend pid, permits only that demo’s sample deletes and timestamp backdates. Protection triggers stay enabled.

---

## 4. New database migrations and application order

Historical migrations were not edited. Last pre-0C migration remains `20261118000100_spot_count_items.sql`.

| Order | File | Purpose |
|---|---|---|
| 61 | `20261225000100_demo_provenance.sql` | Provenance table, maintenance table, classification trigger, eligible-demo Clover guards. No wipe/seed/reset. No reclassification of existing organizations. |
| 62 | `20261225000200_demo_reset_guards.sql` | Eligibility, replacement of `enter_demo` / `reset_demo` / `seed_demo_bar` / `wipe_demo_bar`, removal of table-wide trigger disabling. |

Dependencies: both migrations require the existing 60-migration ItemSure schema, including Demo Bar, counting, ledger, packaging, archive, and Clover tables.

Compatibility: existing organizations keep their ids, memberships, inventory, and `is_demo` presentation flag. Unverified legacy demos are not made resettable.

Apply only to a disposable synthetic database during this phase. Production application is not authorized.

---

## 5. Files created and modified

Created:

- `supabase-migrations/itemsure/20261225000100_demo_provenance.sql`
- `supabase-migrations/itemsure/20261225000200_demo_reset_guards.sql`
- `supabase-migrations/itemsure/verify/integration/tests/phase0c.mjs`
- `FrontEnd/apps/itemsure/docs/PHASE_0C_REPORT.md`

Modified:

- `supabase-migrations/itemsure/verify/integration/fixtures.mjs`
- `supabase-migrations/itemsure/verify/integration/tests/demo.mjs`
- `supabase-migrations/itemsure/verify/integration/tests/edge.mjs`
- `supabase-migrations/itemsure/verify/integration/run.mjs`
- `supabase-migrations/itemsure/verify/integration/migrate.mjs`
- `supabase-migrations/itemsure/verify/integration/status.mjs`
- `supabase-migrations/itemsure/verify/integration/orchestrate.mjs`
- `supabase-migrations/itemsure/verify/integration/orchestrate.test.mjs`
- `supabase-migrations/itemsure/verify/integration/recovery/dataset.mjs`
- `supabase-migrations/itemsure/verify/integration/recovery/inventory.mjs`
- `supabase-migrations/itemsure/verify/integration/recovery/run.mjs`
- `supabase-migrations/itemsure/verify/integration/recovery/classify.mjs`
- `supabase-migrations/itemsure/verify/integration/recovery/README.md`
- `FrontEnd/apps/itemsure/frontend/src/services/itemsureDemoService.js`
- `supabase/functions/itemsure-clover/index.ts`

Unrelated applications were not changed. Previously uncommitted Phase 0A/0B work was preserved.

---

## 6. Demo provenance and eligibility decision matrix

| Condition | Reset / destructive seed |
|---|---|
| Ordinary business, `is_demo = false` | Refused |
| `is_demo = true` without provenance | Refused; organization preserved |
| Provenance missing, revoked, or review | Refused |
| Caller is not the original owner | Refused |
| Owner membership inactive | Refused |
| Nonmember | Refused |
| Organization archived | Refused |
| Real Clover merchant or credentials | Refused; eligible demos cannot acquire them |
| Synthetic `DEMO` sandbox connection, no credentials | Allowed if all other conditions hold |
| Eligible provenance demo, designated active owner | Allowed |

Failed authorization leaves existing records unchanged.

---

## 7. Existing business preservation strategy

- Ordinary businesses are never seeded by `enter_demo()`.
- Opening an empty ordinary business does not load sample inventory.
- Profile edits may change name, industry, features, and other authorized settings.
- Authenticated inserts and updates cannot set or change `is_demo`.
- New ordinary businesses remain ordinary by default.
- Guest-owned real businesses remain ordinary and non-resettable.
- Archived organizations keep their archive state.
- Real Clover credentials and processing state on ordinary businesses are unchanged.

---

## 8. Legacy demo compatibility strategy

Existing `is_demo` organizations are **not** auto-authorized.

If provenance cannot be established, the original organization is preserved and reset is refused.

`enter_demo()` then creates a separate properly provisioned demo when the caller has no eligible provenance demo.

If the historical deterministic slug `demo-` + first 12 hex digits of the user id is already taken, a suffixed slug is allocated. Repeated `enter_demo()` reopens the same eligible demo and does not create an uncontrolled series of replacements.

The intentional compatibility restriction is that an unverified legacy demo loses reset availability until eligibility is established through trusted evidence. No such automatic establishment was performed.

---

## 9. Trigger protection changes

`wipe_demo_bar` and `seed_demo_bar` no longer disable:

- `count_session_items_guard`
- `count_entries_guard`
- `count_sessions_guard`
- `inventory_movements_protect`
- `inventory_movement_packages_protect`
- `count_sessions_touch_updated_at`
- `count_sessions_audit`

The replacement is org-scoped and transaction-scoped. Application roles cannot write `demo_maintenance`. Unrelated businesses keep ordinary ledger and count protections. Failed resets roll back with the surrounding transaction.

---

## 10. All mandatory regression test results

Clean corrected schema, identity-level before/after comparisons:

| # | Test | Result |
|---|---|---|
| 1 | Ordinary business reset refused | Passed |
| 2 | Ordinary profile editing cannot grant demo eligibility | Passed |
| 3 | Ambiguous `is_demo` organization reset refused | Passed |
| 4 | Original C1 reproduction preserves original business data | Passed |
| 5 | Empty ordinary business cannot be automatically seeded | Passed |
| 6 | Existing uncertain demo preserved | Passed |
| 7 | Properly provisioned new demo opens successfully | Passed |
| 8 | Eligible demo resets successfully | Passed |
| 9 | Unauthorized member reset refused | Passed |
| 10 | Nonmember reset refused | Passed |
| 11 | Inactive owner reset refused | Passed |
| 12 | Archived organization reset refused | Passed |
| 13 | Real Clover connection reset refused | Passed |
| 14 | Real Clover credential presence prevents reset | Passed |
| 15 | Approved synthetic Clover demo remains functional | Passed |
| 16 | Private destructive function access is restricted | Passed |
| 17 | Failed reset preserves historical records | Passed |
| 18 | Unrelated business remains unchanged | Passed |
| 19 | Concurrent independent business activity remains protected | Passed |
| 20 | Concurrent demo requests remain consistent | Passed |
| 21 | Database protections remain active throughout reset | Passed |
| 22 | Legacy deterministic slug conflicts handled safely | Passed |
| 23 | New migrations preserve existing synthetic businesses | Passed on 60→62 upgrade |
| 24 | Post-migration recovery rehearsal succeeds | Passed, `RECOVERY_VERIFIED` |
| 25 | New demo provenance records survive recovery | Passed; provenance row identical after restore |

The C1 test was retained and inverted: the corrected schema must refuse the ambiguous reset and keep original item, balance, movement, and Clover identities.

---

## 11. Clean installation results

Disposable embedded PostgreSQL 17.5 on `127.0.0.1:55432`, database `itemsure_phase0a`.

- 62 numbered migrations applied in order.
- Synthetic fixtures loaded, including Demo A through `enter_demo()`.
- Suites passed: RLS, isolation, Clover, inventory, demo separation, Phase 0C authorization.
- Embedded runner exit 0.

---

## 12. Existing database upgrade results

Two upgrade paths were executed.

**Phase 0A upgrade path:** split after `20261028001700_organization_features.sql`, Business A loaded, remaining migrations including Phase 0C applied. Inventory preservation passed.

**Phase 0C 60-migration baseline upgrade:**

- Applied the original 60 migrations.
- Loaded synthetic businesses, including uncertain demos and the ambiguous C1 business.
- Applied migrations 61 and 62.
- Original organization, inventory, count, audit, and Clover identities remained.
- Provenance was not backfilled (`provenanceBackfilled: 0`).
- Ambiguous reset was refused and original records remained.
- Guest `enter_demo()` created a separate replacement demo and left the pre-upgrade Demo A in place.

---

## 13. Phase 0A baseline changes

Historical C1 remains reproducible on the pre-correction 60-migration state:

- `resetSucceeded: true`
- `originalItemRemains: false`
- `beforeBalances: 2`

On the corrected 62-migration state:

- Demo suite passes.
- Ambiguous reset is refused.
- Original item, two balances, and `REALLOOK1` connection remain.
- The C1 known-defect record is no longer expected on the corrected path.
- If C1 reappears, the demo suite fails verification.

The two unrelated legacy SQL failures remain visible:

- `inventory-ledger.sql`: `CHECK: a fractional Each adjustment was accepted`
- `counting-rls.sql`: `No items are kept, levelled, or stocked in that spot yet.`

Full orchestrator classification: `BASELINE_REPRODUCED`, exit 0, embedded 0, extra 1.

Frontend baseline remains 328 passed / 5 failed:

- `cloverReadOnly.test.mjs`
- `modifierTally.test.mjs`
- `posAutoSchedule.test.mjs`
- Point of sale tabs
- no guess when one sale is a small part of a bulk unit

---

## 14. Phase 0B recovery regression results

Recovery unit tests: 10/10 passed.

Recovery rehearsal: `RECOVERY_VERIFIED`.

- Historical comparison matched.
- Timestamp comparison matched, 381 native timestamps.
- Post-recovery inventory operations passed.
- Clover replay produced no duplicate deduction.
- Concurrent backup remained consistent.
- Destination protection refused unexpected data.
- Provenance survived restore with the same organization id, owner, origin, eligibility, and timestamp.

Recovery coverage now includes `itemsure.demo_provenance`. `itemsure.demo_maintenance` is recovered as an empty operational table.

---

## 15. Before-and-after C1 reproduction evidence

**Before, 60-migration baseline:**

- Ambiguous business had original item `Well`/`Ambiguous Rum` identity, two balances, production-looking merchant `REALLOOK1`.
- `reset_demo` succeeded and removed the original item.

**After, 62-migration corrected schema:**

- Same fixture shape.
- `reset_demo` refused with `This business cannot be reset as a Demo Bar.`
- Original item id, balances, movements, locations, and Clover merchant remained identical.

---

## 16. Remaining known defects

Phase 0C does not address later roadmap items:

- Phase 0D permanent ownership
- Phase 0E authorization boundaries
- Phase 0F count session isolation
- Phase 0G application compatibility
- Inventory calculation, physical count, Clover reconciliation, production stability, commercial readiness

Still visible from earlier baselines:

- fractional Each adjustment accepted (`inventory-ledger.sql`)
- counting RLS spot snapshot message
- five existing frontend test failures

Unverified legacy `is_demo` organizations cannot be reset until eligibility is independently established. That is the intended conservative restriction.

---

## 17. Section 6.9 acceptance criteria checklist

- [x] Ordinary users cannot alter demo eligibility through business profile editing.
- [x] An ordinary business cannot be reset through any demo function.
- [x] Opening an existing empty business cannot initiate a destructive sample reset.
- [x] Real Clover connections cannot enter a disposable reset workflow.
- [x] Existing uncertain organizations remain intact.
- [x] Approved sample resets continue functioning.
- [x] Sample resets do not disable ordinary table-level protections.
- [x] Failed resets leave no partial inventory changes.
- [x] Unrelated businesses retain identical inventory and audit history.

These criteria are satisfied in the isolated synthetic environment only.

---

## 18. Deployment prerequisites

Production deployment is **not** authorized by this report.

Before any production consideration:

1. Independent Codex T3 verification of this implementation.
2. Explicit production authorization.
3. Confirmed production backup and recovery path. Production backup availability remains unverified.
4. Apply migration 61, then 62, in order, on the ItemSure database only.
5. Verify ordinary businesses remain non-resettable.
6. Verify a newly created Demo Bar can open and reset.
7. Verify existing uncertain `is_demo` organizations remain intact and non-resettable.
8. Deploy the Edge Function Clover refusal with the migrations.

Do not claim production protection until those steps have actually been deployed and verified.

---

## 19. Rollback and recovery strategy

The migrations are additive.

Safe operational rollback if reset fails after deployment:

1. Make demo reset unavailable.
2. Preserve all organizations and existing data.
3. Retain `demo_provenance`.
4. Correct reset through a later forward migration.

Do **not** restore `is_demo`-only destructive authorization.

Do **not** re-enable table-wide trigger disabling.

Phase 0B recovery remains the inventory/audit restore path. After these migrations, recovery coverage includes provenance rows.

---

## 20. Git working tree summary

No commit, push, or deployment was made.

Phase 0C created or modified the files listed in section 5. Previously uncommitted Phase 0A/0B harness files remain uncommitted, including `supabase-migrations/itemsure/verify/integration/` and concurrency harness updates.

`FrontEnd` is a nested repository. The Demo Bar service change and this report live there. Parent-repo ItemSure migrations, Edge Function, and verification harness remain in the parent working tree.

---

## 21. Readiness for independent Codex verification

**Ready for Codex T3 independent verification:** yes.  
**Ready for production deployment:** no.  
**Production protection active:** no.

Codex should independently re-run:

- historical 60-migration C1 reproduction
- corrected clean install and 25 regression checks
- 60→62 upgrade preservation
- recovery rehearsal including provenance
- confirmation that wipe/seed no longer disable triggers
- confirmation that ordinary users cannot write provenance or change `is_demo`

STOP. Phase 0D was not started.
