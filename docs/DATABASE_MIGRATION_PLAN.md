# Grimsky Readiness — Supabase Database Migration Plan

**Sole Founder & Lead Architect:** Caroline Ikiriinya  
**Target Project:** `https://shhpanbbktysjouzxwmg.supabase.co` (`us-west-2`, `public` schema currently empty)  
**Execution Status:** **NOT EXECUTED REMOTELY** (Pre-Database Phase — Static dependency validation passed locally with 0 errors; live PostgreSQL execution awaits explicit founder cutover)

---

## 1. Legacy Draft Quarantine Status (COMPLETED)

All **11 superseded legacy un-timestamped draft files** (`002_authentication_and_memberships.sql` through `012_security_and_access_policies.sql`) have been moved out of `supabase/migrations/` and archived under:

```text
supabase/archive/legacy_migrations/
```

The active directory `supabase/migrations/` now contains **exclusively** the **8 authoritative timestamped migrations** (`001` through `006`).

**Why the 11 archived drafts must NEVER be executed:**
- They referenced obsolete `public.auth_user_id()` helpers instead of hardened `grimsky_internal.*` security-definer functions.
- They duplicated tables already hardened in `20261209024800_001_*`, `001b`, and `001c` and lacked commercial column protection triggers, composite cross-tenant FKs, SoD approval triggers, snapshot immutability triggers, and confidential workpaper isolation.

---

## 2. Authoritative 8-Step Sequential Migration Execution Order (78 Tables Total)

All 8 files record their application into `public.grimsky_schema_migrations (version, filename, description, schema_release)` using the exact ledger schema established in Migration `001`.

| Step | Filename | Tables | Exact Canonical Tables, Triggers & RLS Dependencies |
|---|---|---|---|
| **1** | `20261209024800_001_organizational_identity.sql` | **13** | `grimsky_schema_migrations`, `tenants`, `clients`, `organizations`, `user_profiles`, `organizational_units`, `roles`, `permissions`, `role_permissions`, `client_engagements`, `organization_memberships`, `advisor_assignments`, `module_entitlements`; `grimsky_internal.*` helpers; commercial-column guard trigger. *(Preserved unmodified.)* |
| **2** | `20261209033000_001b_invitations_access_requests_and_auth_events.sql` | **3** | `user_invitations` (with `delivery_status`, `delivery_attempts`, `last_dispatched_at`, `last_delivery_error`), `access_requests`, `auth_security_events`; `accept_user_invitation()` operational org + `client_id` binding; authoritative `invited_by_user_id` trigger; seeds `invitation.manage` and `audit_logs.read`. Depends on `001`. |
| **3** | `20261209040000_001c_external_assurance_and_auditor_portal.sql` | **13** | `audit_firms`, `audit_firm_memberships`, `external_audit_engagements`, `audit_engagement_members`, `audit_scopes`, `evidence_access_permissions`, `external_evidence_requests`, `independent_control_tests`, `independent_audit_findings`, `management_responses`, `confidential_audit_workpapers`, `independent_audit_reports`, `audit_access_logs`. Seeds `INTERNAL_AUDITOR` + 36 operational/assurance permissions (52 total); enforces universal `access_expires_at` across all roles; composite cross-tenant FKs; granular operation-specific RLS; auditor-only workpaper isolation. Depends on `001`, `001b`. |
| **4** | `20261209050000_002_global_knowledge_and_master_data.sql` | **15** | `global_jurisdictions`, `global_regulatory_authorities`, `global_industries`, `global_risk_classifications`, `global_document_classifications`, `global_frameworks`, `global_framework_versions`, `global_obligations`, `global_obligation_versions`, `global_common_controls`, `global_obligation_control_mappings`, `global_methodology_versions`, `global_assessment_indicators`, `global_templates`, `enterprise_config_versions` (append-only trigger + `REVOKE UPDATE, DELETE`). Granular RLS (`SELECT` authenticated, `INSERT`/`UPDATE`/`DELETE` platform admin). Depends on `001`. |
| **5** | `20261209060000_003_assessments_controls_and_readiness_engine.sql` | **9** | `organization_controls` (`ON DELETE RESTRICT` on unit FK), `organization_control_obligation_mappings`, `assessment_instances`, `assessment_scope_controls`, `assessment_indicator_evaluations`, `assessment_observations` (authoritative origin trigger), `assessment_readiness_gates`, `readiness_evaluations`, `assessment_snapshots` (`prevent_assessment_snapshot_mutation()` + `guard_assessment_snapshot_publish()`). Composite `(id, organization_id, tenant_id)` FKs & granular RLS. Depends on `001`, `001c`, `002`. |
| **6** | `20261209070000_004_documents_evidence_and_approvals.sql` | **6** | `shared_documents` (`guard_shared_document_integrity()`), `document_versions` (append-only + `REVOKE`), `control_evidence_links`, `internal_control_tests` (`guard_internal_control_test()`), `approval_records` (`enforce_approval_sod_and_version()` with optimistic concurrency & entity-specific permissions), `approval_decision_history` (auto-recorded & immutable). Composite cross-tenant FKs & granular RLS. Depends on `001`, `001c`, `003`. |
| **7** | `20261209080000_005_risks_governance_workforce_and_trust.sql` | **12** | `risk_register_items` (`guard_risk_acceptance()`), `risk_control_mappings`, `third_party_vendors`, `vendor_risk_assessments`, `governance_policies` (`guard_policy_lifecycle_approval()`), `policy_versions` (`guard_policy_version_integrity()` with SoD), `workforce_members`, `workforce_training_records`, `policy_attestations`, `trust_profiles` (`guard_trust_profile_publish()`), `trust_disclosures` (`guard_trust_disclosure_publish()`), `trust_due_diligence_requests`. Composite cross-tenant FKs & domain-specific RLS. Depends on `001`, `001c`, `002`, `003`, `004`. |
| **8** | `20261209090000_006_workflows_notifications_integrations_and_governance.sql` | **7** | `workflow_events` (unique `(organization_id, idempotency_key)`), `workflow_tasks` (composite FK to `workflow_events`), `notifications`, `platform_audit_events` (append-only trigger + `REVOKE`), `data_governance_profiles`, `external_integrations` (`vault://` secret reference check), `integration_sync_runs` (tenant match trigger). Attaches `prevent_cross_tenant_reassignment()` to all 22 mutable tenant tables across `003`–`006`. Depends on `001`–`005`. |

**Total Authoritative Public Tables:** `13 + 3 + 13 + 15 + 9 + 6 + 12 + 7 = 78 tables`.  
**Static Validation:** Verified locally via `npx tsx scripts/validateSqlMigrations.ts` (0 static errors across ledger columns, table/FK references, RLS coverage, composite FK delete semantics, and function dependencies). Live PostgreSQL execution against Supabase remains pending.

---

## 3. Post-Migration Storage & Auth Provisioning Checklist

Immediately following successful execution of Steps 1–8 against Supabase PostgreSQL:
1. Create private non-public Supabase Storage bucket `grimsky-compliance-evidence` (`public = false`) and apply `storage.objects` RLS policies binding `org/{organizationId}/...` to authorized organization workspaces.
2. Create private non-public Supabase Storage bucket `grimsky-audit-workpapers` (`public = false`) and apply `storage.objects` RLS policies binding `engagement/{engagementId}/...` **exclusively** to `grimsky_internal.has_active_external_audit_engagement()`.
3. Seed canonical Global Master rows (jurisdictions, authorities, industries, risk/document classifications, GRAM v2.1 methodology, baseline frameworks).
4. Provision initial Level 1 Global Admin account in Supabase Auth with mandatory MFA (`AAL2`) enrolled and linked to `user_profiles` (`is_platform_admin = TRUE`).
5. Execute live PostgreSQL RLS, trigger, Storage, and end-to-end authentication tests (`docs/SECURITY_TEST_PLAN.md`) before admitting live customer tenants.
