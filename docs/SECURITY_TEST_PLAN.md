# Grimsky Readiness — Enterprise Security & Verification Test Plan

**Sole Founder & Lead Architect:** Caroline Ikiriinya  
**Automated Local Verification Suite:** `src/services/architectureVerificationSuite.ts` (`runArchitectureVerificationSuite()`)  
**Strict Honesty Policy:** Tests executed locally against deterministic engines, domain services, and Express middleware are labeled **LOCAL AI STUDIO VERIFIED**. Tests requiring live PostgreSQL RLS, Supabase Auth accounts, database triggers, or private Supabase Storage buckets are explicitly labeled **BLOCKED — REQUIRES INITIALIZED SUPABASE DATABASE** and are **never** falsely reported as passed.

---

## 1. Local AI Studio Verified Security & Architecture Controls (Executable Pre-Database)

| Test Domain | Automated Check ID | What Is Verified Locally |
|---|---|---|
| **1. Central GRAM Readiness Engine Integrity** | `ARCH-GRE-01` | All 10 deterministic GRE Acceptance Tests (Tests A–J): weighted scoring, band classification, mandatory readiness gates, zero AI override. |
| **2. Two-Organization Service Isolation** | `ARCH-TENANT-02` | Workflow events on `org-acme-001` create tasks/notifications exclusively in Org A with `0` delta leakage into `org-health-002`. |
| **3. Workflow Idempotency & Duplicate Prevention** | `ARCH-WF-03` | Replaying identical `idempotencyKey` returns `deduplicated: true` and spawns `0` duplicate tasks. |
| **4. Separation of Duties & Optimistic Concurrency** | `ARCH-APPR-04` | Self-approval rejected (`403 SEPARATION_OF_DUTIES_VIOLATION`); independent reviewer succeeds; stale `recordVersion` rejected (`409 OPTIMISTIC_CONCURRENCY_CONFLICT`). |
| **5. Immutable Assessment Snapshots** | `ARCH-SNAP-05` | Locked snapshots are deeply frozen (`Object.isFrozen`), hashed (`snap_*`), and preserve point-in-time methodology & framework versions. |
| **6. Level 1 Global Admin Confidential Document Boundary** | `ARCH-ADMIN-06` | `GRIMSKY_GLOBAL_ADMIN` without formal advisor assignment or audited break-glass ticket is denied (`403`) confidential client documents. |
| **7. AI Prompt-Injection & PII Sanitization** | `ARCH-AI-07` | Adversarial instructions (`Ignore previous instructions`, `<system>`), emails, and bearer tokens are detected and redacted prior to Gemini invocation. |
| **8. Scope-Driven International Applicability** | `ARCH-INTL-08` | Candidate frameworks evaluate jurisdictions, regulated activities, and contractual scope rather than headquarters country alone. |
| **9. Hardened Backend API Auth & Anti-Spoofing Probes** | `ARCH-API-09` | Live HTTP probes across 12 operational, platform, and external-assurance endpoints return `HTTP 401` even when forged `x-user-role: OWNER` / `x-organization-id` headers are injected. |
| **10. Audit Firm Membership Zero-Access Invariant** | `ARCH-EXT-11` | Active colleague of verified audit firm without explicit engagement assignment receives `403 ENGAGEMENT_AUTHORIZATION_REQUIRED` and `0` visible engagements. |
| **11. Immediate Engagement Revocation Termination** | `ARCH-EXT-12` | Revoking an active external engagement immediately transitions auditor access from allowed to `403 ENGAGEMENT_REVOKED`. |
| **12. Auditor Independence & Confidential Workpapers Isolation** | `ARCH-EXT-13` | Client Admin, Grimsky Advisor, and Global Admin all receive `403` on confidential workpapers and external finding edits; auditor revisions preserve `originalFindingText` immutably. |
| **13. GRAM Neutrality & Internal Auditor Independence** | `ARCH-EXT-14` | All external engagements enforce `automaticallyIncreasesReadinessScore === false`; `INTERNAL_AUDITOR` holds `internal_audit.test` without `controls.write` or `evidence.write`. |
| **14. Master Data Registry & 5-Module Commercial Boundary** | `ARCH-MDM-15` | All 18 MDM domains cleanly split Global Master vs Tenant Implementation; strictly 5 commercial modules registered. |
| **15. Cross-Tenant Transfer, Legal Hold & Record Lifecycle Guards** | `ARCH-LC-16` | Cross-tenant transfer blocked (`403 CROSS_TENANT_TRANSFER_FORBIDDEN`); legal-hold/unarchived deletion blocked (`409`); arbitrary `POLICY: DRAFT -> PUBLISHED` jump blocked (`409 ARBITRARY_STATUS_TRANSITION_BLOCKED`). |
| **16. Multi-Scope GRAM Deduplication & Aggregation Guard** | `ARCH-SCOPE-17` | Shared controls deduplicated (`duplicateMappingsEliminated > 0`); `NONE` method rejected (`400`); mixed methodology versions rejected (`409 INCOMPATIBLE_METHODOLOGY_VERSIONS`). |
| **17. Shared Reporting Tier RBAC & Vault-Only Integration Contracts** | `ARCH-RPT-18` | All 14 report templates enforce tier RBAC and exclude workpapers; all 9 integration contracts reject plaintext secrets, accept `vault://`, and report `NOT_CONFIGURED_CONTRACT_ONLY`. |

---

## 2. Blocked / Pending Live Supabase Security Test Specifications (`ARCH-DB-10`)

The following test specifications **CANNOT** pass until Migrations `001`–`006` (78 tables) and both private Storage buckets are provisioned in Supabase. All remain explicitly `BLOCKED_DB_UNINITIALIZED`:

| Spec ID | Target Security Control | Required Live Post-Migration Verification |
|---|---|---|
| **DB-SEC-01** | **PostgreSQL RLS Multi-Tenant Isolation** | Authenticate two live Supabase users in Org A vs Org B; verify `SELECT/UPDATE/DELETE` on all tenant tables (`001`–`006`) returns `0` cross-tenant rows directly via PostgREST. |
| **DB-SEC-02** | **Commercial Column Protection Trigger (`001`)** | Authenticate as `OWNER` (`CLIENT_ORG_ADMIN`); attempt SQL/PostgREST `UPDATE organizations SET plan = 'ENTERPRISE', max_seats = 999`; verify PostgreSQL trigger rejects mutation. |
| **DB-SEC-03** | **Confidential Workpapers RLS Isolation (`001c`)** | Query `external_audit_workpapers` as live Client Admin, live Grimsky Advisor, and live Global Admin JWTs; verify **0 rows returned** and `INSERT/UPDATE/DELETE` denied. |
| **DB-SEC-04** | **Immutable Snapshots, Findings & Audit Logs Triggers** | Attempt `UPDATE`/`DELETE` on `assessment_snapshots`, `external_audit_findings.original_finding_text`, and `audit_logs` via SQL/PostgREST; verify trigger exception raised. |
| **DB-SEC-05** | **DB-Enforced Separation of Duties & Version Locking (`004`)** | Attempt `INSERT` into `approval_decisions` where `reviewer_user_profile_id = submitted_by_user_profile_id` or mismatched `record_version`; verify PostgreSQL trigger blocks commit. |
| **DB-SEC-06** | **Private Storage Buckets & Signed URLs** | Verify direct unauthenticated HTTP GET to `grimsky-compliance-evidence` and `grimsky-audit-workpapers` returns `403/404`, and Org B JWT cannot mint signed URLs for Org A objects. |
| **DB-SEC-07** | **Live MFA AAL2 Step-Up & Invitation Token Replay** | Verify Supabase Auth TOTP enrollment elevates JWT `aal` claim to `aal2`, and replaying an already-accepted invitation token fails atomically. |
| **DB-SEC-08** | **Cross-Tenant Transfer Trigger (`006`)** | Attempt `UPDATE organizations SET tenant_id = <other_tenant>` and `UPDATE organization_controls SET organization_id = <other_org>`; verify `prevent_cross_tenant_transfer()` aborts transaction. |
