# Grimsky Readiness — Supabase Database Migration Plan

**Sole Founder & Lead Architect:** Caroline Ikiriinya  
**Target Project:** `https://shhpanbbktysjouzxwmg.supabase.co` (`us-west-2`, `public` schema currently empty)  
**Execution Status:** **NOT EXECUTED REMOTELY** (Pre-Database Phase — Do not run until explicit founder authorization & legacy file cleanup)

---

## 1. Mandatory Pre-Execution Quarantine Step (Superseded Legacy Drafts)

**CRITICAL:** The directory `supabase/migrations/` currently contains **11 superseded legacy un-timestamped draft files** created prior to the hardened Migration `001` security review:
- `002_authentication_and_memberships.sql`
- `003_governance_and_policies.sql`
- `004_risk_management.sql`
- `005_compliance_frameworks_and_controls.sql`
- `006_assessments_and_gram_engine.sql`
- `007_evidence_and_documents.sql`
- `008_remediation_and_workflows.sql`
- `009_assurance_and_audits.sql`
- `010_trust_center_and_disclosures.sql`
- `011_notifications_and_audit_logs.sql`
- `012_security_and_access_policies.sql`

**Why They Must NOT Be Executed:**
- They reference obsolete `public.auth_user_id()` helpers instead of hardened `grimsky_internal.*` security-definer functions.
- They duplicate tables already hardened in `20261209024800_001_*`, `001b`, and `001c`, and lack commercial column protection triggers, SoD approval triggers, snapshot immutability triggers, and confidential workpaper isolation.

**Required Pre-Flight Action:** Move or delete those 11 un-timestamped files out of `supabase/migrations/` (e.g., to `archive/legacy_draft_migrations/` or delete from git) **before** running `supabase db push` or applying migrations via Supabase SQL Editor.

---

## 2. Authoritative 8-Step Sequential Migration Execution Order (78 Tables Total)

Execute the following **8 timestamped migrations** strictly in chronological order:

| Step | Filename | Tables | Key Objects, Triggers & RLS Dependencies |
|---|---|---|---|
| **1** | `20261209024800_001_organizational_identity.sql` | **13** | `clients`, `tenants`, `organizations`, `organizational_units`, `user_profiles`, `roles`, `permissions`, `role_permissions`, `organization_memberships`, `advisor_assignments`, `client_engagements`, `module_entitlements`, `platform_admins`; `grimsky_internal.*` helpers; commercial-column update guard trigger. |
| **2** | `20261209033000_001b_invitations_access_requests_and_auth_events.sql` | **3** | `organization_invitations`, `organization_access_requests`, `auth_security_events`. Depends on `001`. |
| **3** | `20261209040000_001c_external_assurance_and_auditor_portal.sql` | **13** | 13 External Assurance tables (`audit_firms` through `external_audit_activity_logs`); `INTERNAL_AUDITOR` role separation; `original_finding_text` immutability trigger; strict auditor-only RLS on `external_audit_workpapers`. Depends on `001`, `001b`. |
| **4** | `20261209050000_002_global_knowledge_and_master_data.sql` | **15** | Versioned Global Knowledge & MDM tables (`jurisdictions`, `regulatory_authorities`, `industries`, `risk_classifications`, `document_classifications`, `product_modules`, `global_methodology_versions`, `global_frameworks`, `global_framework_versions`, `global_obligations`, `global_common_controls`, `global_control_obligation_mappings`, `global_assessment_indicators`, `global_templates`, `regulatory_intelligence_alerts`). Depends on `001`. |
| **5** | `20261209060000_003_assessments_controls_and_readiness_engine.sql` | **9** | Multi-scope GRAM assessments, org controls, cross-framework mappings, indicator evaluations, observations, readiness gates, `assessment_snapshots` (with `prevent_snapshot_mutation()` trigger), remediation actions. Depends on `001`, `002`. |
| **6** | `20261209070000_004_documents_evidence_and_approvals.sql` | **6** | `documents`, `document_versions`, `evidence_artifacts`, `evidence_entity_links`, `approval_records`, `approval_decisions`; DB-enforced SoD & optimistic locking trigger (`enforce_approval_sod_and_version()`). Depends on `001`, `001c`, `002`, `003`. |
| **7** | `20261209080000_005_risks_governance_workforce_and_trust.sql` | **12** | Unified risks, treatments, policies, attestations, committees, decisions, workforce trainings, internal audits, vendors, continuous monitoring, Trust Center disclosures. Depends on `001`, `002`, `003`, `004`. |
| **8** | `20261209090000_006_workflows_notifications_integrations_and_governance.sql` | **7** | Idempotent `workflow_events`, `workflow_tasks`, `notifications`, append-only `audit_logs` (`prevent_audit_log_mutation()`), `data_governance_profiles`, `enterprise_config_versions`, vault-only `external_integration_configs`, and `prevent_cross_tenant_transfer()` triggers. Depends on `001`–`005`. |

**Total Authoritative Tables:** `13 + 3 + 13 + 15 + 9 + 6 + 12 + 7 = 78 tables`.

---

## 3. Post-Migration Storage & Auth Provisioning Checklist

Immediately following successful execution of Steps 1–8:
1. Create private non-public Supabase Storage bucket `grimsky-compliance-evidence` (`public = false`) and apply `storage.objects` RLS policies binding object paths `org/{organizationId}/...` to `grimsky_internal.can_access_org_workspace()`.
2. Create private non-public Supabase Storage bucket `grimsky-audit-workpapers` (`public = false`) and apply `storage.objects` RLS policies binding `engagement/{engagementId}/...` **exclusively** to `grimsky_internal.is_active_engagement_auditor()`.
3. Seed canonical Global Master rows (roles, permissions, 5 commercial modules, risk/document classifications, initial GRAM v2.1.0 methodology, and baseline frameworks).
4. Provision initial Level 1 Global Admin account in Supabase Auth with mandatory MFA (`AAL2`) enrolled and linked to `platform_admins`.
5. Execute the live PostgreSQL RLS & Storage security verification suite (`docs/SECURITY_TEST_PLAN.md` Section 2) before switching adapters from `DEVELOPMENT_IN_MEMORY_ADAPTER` to Supabase repositories.
