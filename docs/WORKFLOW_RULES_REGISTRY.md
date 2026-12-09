# Grimsky Readiness — Workflow, Business Rules & Lifecycle Registry

**Sole Founder & Lead Architect:** Caroline Ikiriinya  
**Authoritative Code:**
- 16 Centralized Platform Business Rules: `src/services/businessRulesRegistry.ts` & `src/services/workflowEngine.ts`
- 15 Controlled Record Lifecycles: `src/config/recordLifecyclePolicy.ts`
- 20 Organizational Lifecycle Operations: `src/services/organizationalLifecycleService.ts`
- 9-State Common Approvals: `src/services/approvalAndVersioningService.ts`

---

## 1. Platform-Governed Business Rules Registry (16 Rules — Non-Client-Modifiable)

All 16 rules execute idempotently via `(organization_id, idempotency_key)` inside `workflowEngine.ts` and never produce duplicate remediation tasks on replayed events.

| Rule ID | Rule Name | Trigger Event | Responsible Owner | SLA | Priority |
|---|---|---|---|---|---|
| `BR-001` | Critical Control Failure Escalation | `CRITICAL_CONTROL_FAILED` | `COMPLIANCE_MANAGER` | 3d | `CRITICAL` |
| `BR-002` | Mandatory Readiness Gate Block | `READINESS_GATE_FAILED` | `OWNER` | 5d | `CRITICAL` |
| `BR-003` | Evidence Expiration Pre-Alert | `EVIDENCE_EXPIRING_SOON` | `CONTROL_OWNER` | 14d | `HIGH` |
| `BR-004` | Expired Evidence Auto-Downgrade | `EVIDENCE_EXPIRED` | `CONTROL_OWNER` | 2d | `CRITICAL` |
| `BR-005` | Unverified Evidence Verification Queue | `EVIDENCE_UPLOADED` | `ADVISOR` / Independent Reviewer | 5d | `MEDIUM` |
| `BR-006` | High/Critical Risk Treatment Mandate | `HIGH_RISK_IDENTIFIED` | `OWNER` | 7d | `HIGH` |
| `BR-007` | Policy Review Cycle Renewal | `POLICY_REVIEW_DUE` | `COMPLIANCE_MANAGER` | 15d | `MEDIUM` |
| `BR-008` | Policy Attestation Non-Compliance | `POLICY_ATTESTATION_OVERDUE` | `ORG_ADMIN` | 7d | `MEDIUM` |
| `BR-009` | External Audit PBC Request Routing | `AUDIT_PBC_REQUESTED` | `COMPLIANCE_MANAGER` | 5d | `HIGH` |
| `BR-010` | External Audit Finding Remediation Spawn | `EXTERNAL_AUDIT_FINDING_ISSUED` | `COMPLIANCE_MANAGER` | 10d | `HIGH` |
| `BR-011` | Overdue Remediation Escalation | `REMEDIATION_OVERDUE` | `OWNER` | 3d | `HIGH` |
| `BR-012` | Regulatory Amendment Client Review Notice | `GLOBAL_FRAMEWORK_AMENDED` | `COMPLIANCE_MANAGER` | 30d | `MEDIUM` |
| `BR-013` | Engagement Expiry Warning | `AUDIT_ENGAGEMENT_EXPIRING` | `ORG_ADMIN` | 7d | `MEDIUM` |
| `BR-014` | Continuous Monitoring Drift Incident | `MONITORING_DRIFT_DETECTED` | `CONTROL_OWNER` | 2d | `CRITICAL` |
| `BR-015` | Vendor Critical Risk Reassessment | `VENDOR_RISK_ELEVATED` | `COMPLIANCE_MANAGER` | 14d | `HIGH` |
| `BR-016` | Workforce Training Delinquency Alert | `TRAINING_OVERDUE` | `ORG_ADMIN` | 10d | `LOW` |

---

## 2. Controlled Record Lifecycles (15 Entity Types)

Enforced at runtime by `validateRecordLifecycleTransition()`. Arbitrary jumps (e.g., `POLICY: DRAFT -> PUBLISHED`) are blocked with `409 ARBITRARY_STATUS_TRANSITION_BLOCKED`.

| # | Entity Type | Governed States & Key Guards |
|---|---|---|
| 1 | `REGULATORY_FRAMEWORK_OR_OBLIGATION` | `DRAFT` → `UNDER_REVIEW` → `PUBLISHED` → `AMENDED` → `DEPRECATED` (Global Admin only; never overwrites locked snapshots) |
| 2 | `ORGANIZATIONAL_CONTROL` | `NOT_IMPLEMENTED` → `IN_PROGRESS` → `IMPLEMENTED` → `VERIFIED` → `DRIFT_DETECTED` → `RETIRED` |
| 3 | `POLICY` | `DRAFT` → `SUBMITTED_FOR_APPROVAL` → `APPROVED` → `PUBLISHED` → `UNDER_REVISION` → `SUPERSEDED` (Requires SoD approval) |
| 4 | `RISK` | `IDENTIFIED` → `ASSESSED` → `TREATMENT_PLANNED` → `MITIGATING` → `ACCEPTED` (Executive approval + SoD) / `MITIGATED` → `CLOSED` |
| 5 | `EVIDENCE` | `UPLOADED_UNVERIFIED` → `UNDER_REVIEW` → `VERIFIED` (Independent reviewer SoD) / `REJECTED` → `EXPIRED` → `ARCHIVED` |
| 6 | `ASSESSMENT_OBSERVATION` | `OPEN` → `VALIDATED` → `REMEDIATION_LINKED` → `CLOSED` |
| 7 | `ASSESSMENT` | `SCOPED` → `IN_PROGRESS` → `READY_FOR_VALIDATION` → `VALIDATED` → `LOCKED_SNAPSHOT` → `ARCHIVED` |
| 8 | `READINESS_EVALUATION` | `DRAFT` → `COMPUTED` → `VALIDATED` → `LOCKED` |
| 9 | `AUDIT_ENGAGEMENT` | `DRAFT` → `SCOPED_PENDING_ACCEPTANCE` → `ACTIVE` → `FIELDWORK_COMPLETE` → `CLOSED` / `REVOKED` / `EXPIRED` |
| 10 | `AUDIT_FINDING` | `DRAFT_AUDITOR` → `ISSUED` → `MANAGEMENT_RESPONDED` → `REMEDIATION_UNDER_AUDITOR_REVIEW` → `VERIFIED_RESOLVED` (External auditor verification required) |
| 11 | `REMEDIATION_ACTION` | `OPEN` → `IN_PROGRESS` → `PENDING_VERIFICATION` → `VERIFIED_CLOSED` / `REOPENED` |
| 12 | `TRUST_DISCLOSURE` | `DRAFT` → `LEGAL_REVIEW` → `APPROVED` → `PUBLISHED` → `REVOKED` (SoD required) |
| 13 | `INVITATION` | `PENDING` → `ACCEPTED` / `EXPIRED` / `REVOKED` |
| 14 | `MEMBERSHIP` | `INVITED` → `ACTIVE` → `SUSPENDED` → `REVOKED` |
| 15 | `SUBSCRIPTION` | `TRIALING` → `ACTIVE` → `PAST_DUE` → `SUSPENDED_READ_ONLY` → `CANCELLED_PRESERVED` (Never auto-deletes records) |

---

## 3. Organizational Lifecycle Operations (20 Governed Operations)

Enforced by `src/services/organizationalLifecycleService.ts`:
1. `PROSPECTIVE_CLIENT_REGISTRATION`
2. `CLIENT_ONBOARDING_AND_TENANT_PROVISIONING`
3. `INITIAL_ORG_ADMIN_BOOTSTRAP`
4. `SUBSCRIPTION_AND_ENTITLEMENT_ACTIVATION`
5. `SUBSIDIARY_OR_UNIT_CREATION`
6. `ORGANIZATIONAL_PROFILE_UPDATE`
7. `FRAMEWORK_APPLICABILITY_CHANGE`
8. `COMMERCIAL_PLAN_UPGRADE_OR_DOWNGRADE`
9. `ADVISOR_ENGAGEMENT_ASSIGNMENT`
10. `ADVISOR_ENGAGEMENT_REVOCATION`
11. `EXTERNAL_AUDITOR_ENGAGEMENT_ACTIVATION`
12. `EXTERNAL_AUDITOR_ENGAGEMENT_REVOCATION`
13. `PAYMENT_DELINQUENCY_GRACE_PERIOD`
14. `COMMERCIAL_SUSPENSION_READ_ONLY`
15. `REACTIVATION_FROM_SUSPENSION`
16. `LEGAL_HOLD_PLACEMENT`
17. `LEGAL_HOLD_RELEASE`
18. `CLIENT_OFFBOARDING_AND_DATA_EXPORT`
19. `READ_ONLY_ARCHIVAL`
20. `CONTROLLED_DELETION` (Requires `ARCHIVED` state, `legalHoldActive = false`, MFA AAL2, and Dual Executive Approval)

**Cross-Tenant Transfer Prohibition:** `validateTenantImmutability()` and SQL trigger `prevent_cross_tenant_transfer()` unconditionally block transferring any organization or child record to an unrelated `tenant_id` (`403 CROSS_TENANT_TRANSFER_FORBIDDEN`).
