# Grimsky Readiness — Multi-Scope GRAM Assessment Architecture

**Sole Founder & Lead Architect:** Caroline Ikiriinya  
**Authoritative Code:** `src/engine/gramScoringEngine.ts`, `src/services/assessmentScopeService.ts`, `src/config/internationalConfig.ts`  
**Database Migration:** `20261209060000_003_assessments_controls_and_readiness_engine.sql`

---

## 1. Architectural Separation: Applicability vs. Entitlements vs. Assessment Scope

Grimsky strictly decouples three frequently conflated compliance concepts:

1. **Regulatory Applicability (`internationalConfig.ts`):** Evaluated dynamically from operating jurisdictions, industry/regulated activities (e.g., `PROTECTED_HEALTH_DATA`, `DATA_PROCESSING_FOR_ENTERPRISE`), data residency/transfer profiles, and contractual assurance obligations—**never inferred solely from headquarters country**.
2. **Commercial Module & Framework Entitlements (`module_entitlements`, `organizations.max_frameworks`):** Commercial subscription limits governed solely by Level 1 (`GRIMSKY_GLOBAL_ADMIN`).
3. **GRAM Assessment Scope (`gram_assessments`, `assessmentScopeService.ts`):** A bounded, time-stamped evaluation workspace with explicit `scopeKind`, `methodologyVersion`, `frameworkCodes`, `includedOrganizationalUnits`, `includedSystemsAndEnvironments`, `scopedControls`, and `scopedReadinessGates`.

---

## 2. Supported Assessment Scope Kinds & Concurrent Execution

An organization can run multiple concurrent assessments simultaneously without score contamination:

| Scope Kind | Example Use Case | Isolation Rule |
|---|---|---|
| `ENTERPRISE_WIDE` | Q1 2026 SOC 2 + ISO 27001 Core SaaS Baseline (`asmt-acme-ent-2026-q1`) | Full-enterprise boundary with shared-control deduplication |
| `SUBSIDIARY` | Regional legal entity readiness (e.g., Kenya Subsidiary) | Bounded strictly to subsidiary organizational units |
| `DEPARTMENT` | Cloud Infrastructure / HR Operations targeted readiness | Bounded to specific departmental control owners |
| `FRAMEWORK_SPECIFIC` | Standalone HIPAA or PCI-DSS audit preparation | Scoped exclusively to one framework's obligations |
| `JURISDICTION_SPECIFIC` | Kenya KDPA Data Protection Readiness (`asmt-acme-ke-kdpa-2026`) | Scoped to regional statutory obligations |

---

## 3. Shared-Control Deduplication (`deduplicateSharedControlsForScope`)

When a single organizational control (e.g., `CTRL-IAM-01` — Enterprise MFA & Access Provisioning) satisfies obligations across multiple frameworks (e.g., `SOC2 CC6.1`, `ISO27001 A.5.15`, `KDPA Sec. 41`), naive summing artificially inflates or distorts readiness scores.

- `deduplicateSharedControlsForScope()` groups bindings by canonical `controlId` / `controlCode`.
- Each unique control contributes its weight **exactly once** to `deduplicatedWeightedScorePercent`.
- The service transparently reports `rawObligationMappingCount`, `uniqueControlCount`, `duplicateMappingsEliminated`, and `sharedControlCodes`.

---

## 4. Explicit Aggregation Guard & Historical Comparison Rules

### Aggregation Safety (`aggregateAssessmentsSafely`)
Rolling up multiple scoped assessments into a portfolio or executive index is **prohibited by default** unless all safeguards pass:
1. **Explicit Method Required:** Passing `aggregationMethod: 'NONE'` returns **`400 EXPLICIT_AGGREGATION_METHOD_REQUIRED`**. Supported explicit methods:
   - `WEIGHTED_CONTROL_DEDUPLICATED` (deduplicates shared controls across scopes before computing weighted readiness)
   - `MINIMUM_READINESS_CONSERVATIVE` (takes the lowest scope readiness score)
   - `EXPLICIT_SUBSIDIARY_ROLLUP` (explicit arithmetic average across peer subsidiary scopes)
2. **Same-Organization Enforcement:** Assessments from different organizations can never be aggregated.
3. **Methodology Version Compatibility:** Mixing assessments evaluated under incompatible GRAM methodology versions (e.g., `GRAM v2.1.0` vs historical `GRAM v2.0.0`) returns **`409 INCOMPATIBLE_METHODOLOGY_VERSIONS`**.
4. **Mandatory Readiness Gate Propagation:** `anyFailedMandatoryGate` bubbles up to prevent masking a critical failure in a subsidiary or framework scope.

### Historical Comparison & Snapshot Immutability
- `compareHistoricalAssessments()` compares two scopes over time, explicitly flagging `methodologyChanged: boolean` whenever methodology versions differ so trend charts disclose methodological variance.
- Once locked, an assessment emits an `assessment_snapshots` row (`prevent_snapshot_mutation()` SQL trigger + `Object.freeze()` in runtime). Future Global Knowledge regulatory amendments **never overwrite** historical snapshots.
- External audit engagements enforce `automaticallyIncreasesReadinessScore = false` (`0.0%` auto-delta) so engaging an external auditor never artificially alters GRAM scores.
