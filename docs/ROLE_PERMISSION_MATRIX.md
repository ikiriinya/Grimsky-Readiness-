# Grimsky Readiness — Role, Permission & Administrative Boundary Matrix

**Sole Founder & Lead Architect:** Caroline Ikiriinya  
**Authoritative Policy Code:** `src/config/rbacPolicy.ts`, `src/services/authAuthorizationService.ts`, `src/services/externalAssuranceService.ts`  
**Database Enforcement:** Migrations `001` (`grimsky_internal.*` helpers), `001c` (External Assurance RLS & `INTERNAL_AUDITOR` separation), `004` (Confidential Document & SoD triggers)

---

## 1. Three Administrative Levels + Independent External Assurance Architecture

| Level | Tier Code | Primary Scope | MFA AAL2 | Confidential Client Documents | Confidential Audit Workpapers |
|---|---|---|---|---|---|
| **Level 1** | `GRIMSKY_GLOBAL_ADMIN` | Global platform, methodology, frameworks, commercial billing, entitlements, audit firm registration, platform telemetry | **Mandatory** | **DENIED by default** (requires formal advisor assignment OR audited break-glass ticket) | **STRICTLY DENIED (0 rows)** |
| **Level 2** | `GRIMSKY_PROFESSIONAL_SERVICES` | Assigned client portfolios, readiness assessments, validation, remediation coaching, QA | **Mandatory** | **Authorized ONLY for actively assigned client organizations** | **STRICTLY DENIED (0 rows)** |
| **Level 3** | `CLIENT_ORG_ADMIN` | Own organization profile, units, members, controls, evidence, risks, policies, engagements | **Mandatory** | **Authorized for own organization only** (Blocked from commercial billing/quota columns) | **STRICTLY DENIED (0 rows)** |
| **Independent** | `EXTERNAL_AUDITOR` | Segregated External Auditor Portal (`AuditorPortalWorkspace.tsx`), active scoped engagements | **Mandatory** | **Read-only ONLY for evidence explicitly granted to an active, non-expired, non-revoked engagement** | **AUTHORIZED ONLY for own active engagement** |

---

## 2. Canonical Role-Permission Matrix

| Role Code | Administrative Tier | Key Granted Permissions | Explicit Security Exclusions |
|---|---|---|---|
| `PLATFORM_ADMIN` | `GRIMSKY_GLOBAL_ADMIN` | `platform.admin`, `commercial.manage`, `knowledge.publish`, `audit_firms.verify`, `config.manage`, `reports.platform` | Cannot read confidential client evidence without break-glass; cannot read/edit external audit workpapers or findings. |
| `ADVISOR` | `GRIMSKY_PROFESSIONAL_SERVICES` | `assessments.read`, `assessments.validate`, `controls.read`, `evidence.verify`, `risks.read`, `remediation.plan`, `reports.advisory` | Scoped strictly to active `advisor_assignments`; cannot alter commercial plans; cannot access external audit workpapers or modify independent audit findings. |
| `OWNER` | `CLIENT_ORG_ADMIN` | `org.manage`, `members.invite`, `controls.write`, `evidence.write`, `evidence.verify` (non-self), `risks.write`, `governance.write`, `governance.approve` (non-self), `engagements.manage`, `trust.publish` | Blocked from modifying `plan`, `billing_cycle`, `billing_status`, `stripe_customer_id`, `max_frameworks`, `max_seats`, `storage_quota_mb`, `tenant_id`, `client_id` (Migration `001` trigger). Cannot access auditor workpapers. |
| `ORG_ADMIN` | `CLIENT_ORG_ADMIN` | `org.manage`, `members.invite`, `controls.write`, `evidence.write`, `risks.write`, `governance.write`, `engagements.manage` | Same commercial-column and auditor-workpaper restrictions as `OWNER`. |
| `COMPLIANCE_MANAGER` | `CLIENT_ORG_ADMIN` (Operational) | `assessments.write`, `controls.write`, `evidence.write`, `risks.write`, `governance.write`, `pbc.respond` | Cannot manage organization billing, delete orgs, or self-approve own submissions (SoD). |
| `CONTROL_OWNER` | Client Operational | `controls.implement`, `evidence.upload`, `remediation.execute`, `pbc.respond` | Uploads enter `UPLOADED_UNVERIFIED`; cannot verify own evidence or approve policies. |
| `INTERNAL_AUDITOR` | Client Independent Assurance | `internal_audit.test`, `controls.read`, `evidence.read`, `risks.read`, `assessments.read`, `audit_logs.read` | **Explicitly denied `controls.write`, `evidence.write`, `policies.write`** to preserve internal audit independence (verified in `ARCH-EXT-14`). |
| `VIEWER` | Client Read-Only | `dashboard.read`, `assessments.read`, `reports.read` | Strictly read-only; no mutations or downloads of restricted artifacts. |
| `AUDITOR` | `EXTERNAL_AUDITOR` | `ext_audit.scope.read`, `ext_audit.evidence.read`, `ext_audit.pbc.create`, `ext_audit.workpapers.manage`, `ext_audit.findings.author`, `ext_audit.findings.verify` | Audit firm membership alone grants **0** client access (`403 ENGAGEMENT_AUTHORIZATION_REQUIRED`). Revocation/expiration immediately returns `403 ENGAGEMENT_REVOKED`. Cannot mutate client controls, policies, risks, or GRAM scores (`automaticallyIncreasesReadinessScore = false`). |

---

## 3. Critical Access Enforcement Rules

1. **No Spoofed Client Headers:** `authMiddleware.ts` ignores and rejects unauthenticated requests carrying `x-user-role` or `x-organization-id` headers (`HTTP 401`). Identity and memberships derive exclusively from the verified Supabase JWT + server-side authorization lookup.
2. **Separation of Duties (SoD):** For evidence verification, policy approval, risk acceptance, and assessment sign-off, `reviewer_user_id !== submitted_by_user_id` is enforced both in `approvalAndVersioningService.ts` (`403 SEPARATION_OF_DUTIES_VIOLATION`) and PostgreSQL trigger `enforce_approval_sod_and_version()` (Migration `004`).
3. **Immutable Independent Findings:** External auditors author findings in `external_audit_findings`. `original_finding_text` is protected by SQL immutability trigger (`001c`); Client Admins, Advisors, and Global Admins receive `403` on any attempt to edit or delete an independent finding. Clients respond exclusively through `external_audit_management_responses`.
4. **Report Tier Gating:** Platform commercial reports (`COMMERCIAL_AND_PLATFORM_OPERATIONS`) return `403 REPORT_ACCESS_FORBIDDEN` for `CLIENT_ORG_ADMIN`, `ADVISOR`, and `EXTERNAL_AUDITOR` tiers (`sharedReportingService.ts`).
