# P25 contract-backed quality and MRM coverage

Base: AX-MES P24 PR #32 exact head c866acdbaf00d7c024e46621736df4f30915f8a8. This PR closes the five remaining A-class menu candidates using existing MES contracts, while counting aliases separately from distinct functions.

## Scope and observed boundaries

- qa-020 searches existing WorkOrder records by item code or item name in addition to LOT/WO identifiers. It returns the API's 20 most recently created matches; the operator selects one row for the existing WO/LOT trace. This is not BOM genealogy, an ERP model crosswalk, or a promise of every historical lot.
- qa-031 groups only InspectionType.INCOMING records by work order/item. Existing Inspection data has no receipt document/physical receiving relation, so this screen does not claim goods receipt, supplier acceptance, or inventory posting.
- mrm-004 reads active Operator rows and their existing skills string array. It reports recorded tags only; no certification, proficiency, qualification approval, or expiration field exists. UI currently reads at most 200 operators from the first API page.
- mfgq-030 is routed to the same qa-002 daily IN_PROCESS monitoring function. It is an alias, not another distinct implementation.
- mrm-013 is routed to the existing PM/BM MaintenanceScreen, same lifecycle as the existing PM/BM menus. It is an alias and is not counted as a separate function.

## Synthetic E2E coverage

The p25-quality-contracts suite creates isolated Postgres records and exercises real API and Chromium routes:
1. model code/name search yields multiple LOT/WO records; unmatched model yields empty results;
2. incoming inspection aggregation filters the type and computes per-WO unit-safe values;
3. saved operator skill tags are returned while absent certification validity remains explicitly absent;
4. existing maintenance read contract is available and viewer write attempts are denied;
5. qa-020 browser selects one of multiple model-matched LOTs and shows its persisted trace;
6. qa-031 browser renders incoming results with a physical-receipt disclaimer;
7. mrm-004 browser shows stored tags with no write actions;
8. alias routes resolve to the existing screens without being counted as new features;
9. viewer browser access is read-only. Existing demo menu-probe covers demo disclosure and no-write behavior for these routes.

No production ERP/database, inventory, accounting, merge, or deployment is used.

## Residual counts and next priority

P25 consumes all residual A candidates: **0 left**. Overall placeholder readiness categories remain **A 8 / B 47 / C 45** because they classify contract readiness, not whether a route has since been implemented. P24 introduced three distinct quality functions. P25 introduces three distinct functions (qa-020, qa-031, mrm-004) plus two alias routes (mfgq-030, mrm-013); the alias routes do not increase the distinct-function count.

Next B-group sequence:
- Internal master/workflow structures can be designed first: prod-050/prod-052 code and category masters; qa-070/qa-071/qa-072 inspection mapping, TSI, CTQ; mfgq-020/mfgq-021/mfgq-024 audit and improvement records. Define owners, version/effective dates, audit history, and permissions before write workflows.
- Business approval must precede numeric or state-changing behavior: LCM/SPC/measurement definitions (mfgq-004/005, qa-010/011/012), shipping HOLD/Gatekeeper rules (mfgq-014, qa-040), resource and on-time denominators (prod-001~004, eqp-033, log-073), and forecast accuracy keys (scm-fc-003).
- C45 remains dependent on external source-of-truth owners for ERP/WMS, PLC/AOI/MFM, HR/GHRP, logistics platforms, market claims, BCR/NPC, and workplace systems.

## P26 delta

P26 now implements the first three internal B candidates as one independent registry function: `prod-050` (`PROD_CATEGORY`), `prod-052` (`PROD_COMMON`), and `sys-cfg-002` (`SYS_COMMON`/all-domain view). These are registry readiness entries, not replacements for live enums, item/process/ERP keys, or applied production rules. Current readiness counts are **A 11 / B 44 / C 45**; initial P24 counts above remain the baseline snapshot.

## P27 delta

`qa-070` is implemented as one draft inspection-item mapping. It uses real Item and RoutingStep foreign keys, checks that the step's Routing belongs to the selected Item, and keeps inspection type, code, unit, version/effective dates, revision, user snapshots, optional quality reviewer assignment, and append-only history. It does not connect to `Inspection.create`, assert limits, calculate pass/fail, or block shipment. `qa-071` TSI and `qa-072` CTQ Sampling remain B until specification units/ranges, characteristic semantics, sampling populations/frequency, acceptance rules, and approval owners are defined. Current readiness totals are **A 12 / B 43 / C 45**.
