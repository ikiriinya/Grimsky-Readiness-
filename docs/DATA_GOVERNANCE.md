# Grimsky Readiness — Data Governance, Residency, Storage & Retention Policy

**Sole Founder & Lead Architect:** Caroline Ikiriinya  
**Authoritative Code:** `src/services/dataGovernanceAndDocumentsService.ts`, `src/services/organizationalLifecycleService.ts`, `src/services/masterDataRegistry.ts`  
**Database Migrations:** `004` (`documents`, `document_versions`, `evidence_artifacts`), `006` (`data_governance_profiles`, `audit_logs`, cross-tenant transfer triggers)

---

## 1. Honest Infrastructure & Data Residency Architecture

Grimsky enforces strict transparency between **requested contractual data residency** and **actual deployed infrastructure region**:

| Property | Value / Policy |
|---|---|
| **Configured Supabase Project** | `https://shhpanbbktysjouzxwmg.supabase.co` |
| **Actual Infrastructure Hosting Region (Verified)** | **West US (Oregon — `us-west-2`)** |
| **Contractual Residency Tracking** | Tracked independently per organization in `data_governance_profiles.requested_contractual_region` vs `actual_infrastructure_region`. |
| **Zero Misrepresentation Rule** | The platform **never** claims EU/UK/Kenya physical data residency while operating on the `us-west-2` Supabase project. Regional data residency commitments require provisioning dedicated regional Supabase/PostgreSQL infrastructure before contractual activation. |

---

## 2. Five-Tier Data Confidentiality Classification

| Class | Storage & Access Boundary | External / Trust Center Exposure |
|---|---|---|
| `PUBLIC` | Standard metadata / published Trust Center summaries | Allowed publicly when `status = 'PUBLISHED'` |
| `NDA_CONTROLLED` | Controlled disclosure packages | Allowed only after verified NDA & Trust approval |
| `INTERNAL_CONFIDENTIAL` | Tenant-isolated PostgreSQL tables (`organization_id` RLS) | Never public; org members & formally assigned advisors only |
| `RESTRICTED_COMPLIANCE_EVIDENCE` | Private bucket `grimsky-compliance-evidence` (`public = false`) | Signed short-lived URLs only; Global Admin denied without formal assignment or audited break-glass ticket |
| `AUDITOR_CONFIDENTIAL_WORKPAPER` | Private bucket `grimsky-audit-workpapers` (`public = false`) | **Strictly isolated to authorized external engagement auditors ONLY.** Excluded from Client Admins, Advisors, Global Admins, Trust Center, and all 14 shared reports. |

---

## 3. Private Storage Architecture & Canonical Paths

- **Bucket 1:** `grimsky-compliance-evidence` (`publicAccessible: false`)
  - Canonical Object Path: `org/{organizationId}/{documentType}/{documentId}/v{version}/{sanitizedFilename}`
- **Bucket 2:** `grimsky-audit-workpapers` (`publicAccessible: false`)
  - Canonical Object Path: `engagement/{engagementId}/workpaper/{workpaperId}/v{version}/{sanitizedFilename}`
- **Verification Invariant:** Every uploaded compliance evidence file enters `UPLOADED_UNVERIFIED` with a computed SHA-256 digest. Transition to `VERIFIED` requires an independent reviewer (`reviewer_user_id <> uploaded_by_user_id`).

---

## 4. Retention, Cancellation Preservation, Legal Hold & Controlled Deletion

1. **No Auto-Delete on Cancellation (`autoDeleteOnCancellation: false`):** Subscription expiration, payment delinquency, or contract cancellation transitions an organization to `SUSPENDED_READ_ONLY` or `CANCELLED_PRESERVED`. Historical assessments, audit logs, evidence manifests, and immutable snapshots are **never** automatically purged.
2. **Legal Hold Override (`legalHoldActive: true`):** When a legal hold is active, **all** deletion requests are unconditionally blocked (`409 LEGAL_HOLD_ACTIVE_DELETION_BLOCKED`) across both service and database layers.
3. **Structured Client Offboarding:** Supports complete tenant-scoped data export package generation (excluding private external auditor workpapers) prior to archival.
4. **Controlled Deletion Gate:** Permitted **only** when:
   - Organization is in `ARCHIVED` state,
   - Contractual retention window has elapsed,
   - `legalHoldActive === false`,
   - Caller is `GRIMSKY_GLOBAL_ADMIN` with verified MFA (`AAL2`), AND
   - Dual executive authorization (`dualApprovalConfirmed === true`) is recorded in append-only `audit_logs`.
5. **Append-Only Audit Trail:** `audit_logs` and `external_audit_activity_logs` are protected by PostgreSQL triggers (`prevent_audit_log_mutation()`) rejecting all `UPDATE` and `DELETE` operations.
6. **AI Data Minimization:** `sanitizeUntrustedAiText()` strips email addresses, bearer tokens, secrets, and adversarial prompt-injection directives before any text is sent to server-side Gemini inference.
