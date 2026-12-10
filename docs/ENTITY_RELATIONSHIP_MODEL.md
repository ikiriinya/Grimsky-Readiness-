# Grimsky Readiness — Entity Relationship Model & Schema Dictionary

**Sole Founder & Lead Architect:** Caroline Ikiriinya  
**Authoritative Schema Scope:** **78 Canonical PostgreSQL Tables** across **8 Aligned Sequential Migrations** (`001`, `001b`, `001c`, `002`, `003`, `004`, `005`, `006`)  
**Remote Execution Status:** **NOT YET EXECUTED** — Target Supabase `public` schema remains empty pending founder cutover. Legacy drafts (`002`–`012`) are quarantined in `supabase/archive/legacy_migrations/`.

---

## 1. High-Level Entity Relationship Cardinalities & Cross-Tenant Integrity

| Relationship | Cardinality | Cross-Tenant & Integrity Constraint |
|---|---|---|
| `tenants` → `clients` → `organizations` | `1 : N : N` | Composite FK `(client_id, tenant_id)` binds organizations strictly within their tenant; commercial columns protected by SQL trigger (`001`). |
| `organizations` → `organizational_units` | `1 : N` | Self-referencing hierarchy within the same `(organization_id, tenant_id)`. |
| `auth.users` ↔ `user_profiles` | `1 : 1` | Supabase Auth UUID (`auth_user_id`) is the authoritative identity key. |
| `user_profiles` ↔ `organizations` (via `organization_memberships`) | `M : N` | Unique `(organization_id, user_profile_id)`; `access_expires_at` enforced across **all** roles (`001c`). |
| `roles` ↔ `permissions` (via `role_permissions`) | `M : N` | **52 canonical seeded permissions** across 8 roles; `INTERNAL_AUDITOR` explicitly separated from operational write permissions. |
| `organizations` → `user_invitations` | `1 : N` | Persisted before email dispatch; tracks `delivery_status`, `delivery_attempts`, `last_dispatched_at`, `last_delivery_error` (`001b`). |
| `audit_firms` → `audit_firm_memberships` ← `user_profiles` | `M : N` | Firm membership alone grants **0** client data access (`001c`). |
| `organizations` → `external_audit_engagements` ← `audit_firms` | `1 : N` | Time-bounded, revocable, operational-org checked; `automatically_increases_readiness_score = FALSE`. |
| `external_audit_engagements` → `confidential_audit_workpapers` | `1 : N` | Composite FK `(engagement_id, organization_id, tenant_id)`; strictly isolated to active authorized engagement auditors ONLY. |
| `external_audit_engagements` → `independent_audit_findings` → `management_responses` | `1 : N : N` | Composite cross-tenant FKs; `original_finding_text` immutable via SQL trigger (`001c`). |
| `global_frameworks` → `global_framework_versions` → `global_obligations` → `global_obligation_versions` | `1 : N` | Versioned Global Knowledge Registry (`002`); read-only for tenants; write restricted to `is_platform_admin()`. |
| `organizations` → `organization_controls` ↔ `global_obligations` (`organization_control_obligation_mappings`) | `1 : N`, `M : N` | Composite FK `(organization_control_id, organization_id, tenant_id)` + `ON DELETE RESTRICT` on `organizational_unit_id` (`003`). |
| `organizations` → `assessment_instances` → `assessment_snapshots` | `1 : N : N` | Composite cross-tenant FKs; `assessment_snapshots` strictly append-only (`prevent_assessment_snapshot_mutation()` + `guard_assessment_snapshot_publish()`). |
| `shared_documents` → `document_versions` & `control_evidence_links` | `1 : N` | Composite cross-tenant FKs; `guard_shared_document_integrity()` blocks self-verification; `document_versions` immutable (`004`). |
| `approval_records` → `approval_decision_history` | `1 : N` | `enforce_approval_sod_and_version()` enforces DB-level SoD, optimistic concurrency (`record_version`), and entity-specific approval permissions (`004`). |
| `risk_register_items` → `risk_control_mappings` | `1 : N` | Composite cross-tenant FKs; `guard_risk_acceptance()` enforces `risks.accept` permission and SoD (`005`). |
| `governance_policies` → `policy_versions` → `policy_attestations` | `1 : N : N` | Composite cross-tenant FKs; `guard_policy_lifecycle_approval()` & `guard_policy_version_integrity()` enforce `policies.approve` and SoD (`005`). |
| `trust_profiles` → `trust_disclosures` → `trust_due_diligence_requests` | `1 : N : N` | Composite cross-tenant FKs to `assessment_snapshots` and `independent_audit_reports`; `guard_trust_disclosure_publish()` enforces `trust.publish` (`005`). |
| `workflow_events` → `workflow_tasks` & `notifications` | `1 : N` | Unique `(organization_id, idempotency_key)`; composite FK on `workflow_tasks`; `platform_audit_events` strictly append-only (`006`). |

---

## 2. Authoritative 78-Table Schema Dictionary (Exact SQL Names)

### Migration `001` — `20261209024800_001_organizational_identity.sql` (13 Tables)
`grimsky_schema_migrations`, `tenants`, `clients`, `organizations`, `user_profiles`, `organizational_units`, `roles`, `permissions`, `role_permissions`, `client_engagements`, `organization_memberships`, `advisor_assignments`, `module_entitlements`.

### Migration `001b` — `20261209033000_001b_invitations_access_requests_and_auth_events.sql` (3 Tables)
`user_invitations`, `access_requests`, `auth_security_events`.

### Migration `001c` — `20261209040000_001c_external_assurance_and_auditor_portal.sql` (13 Tables)
`audit_firms`, `audit_firm_memberships`, `external_audit_engagements`, `audit_engagement_members`, `audit_scopes`, `evidence_access_permissions`, `external_evidence_requests`, `independent_control_tests`, `independent_audit_findings`, `management_responses`, `confidential_audit_workpapers`, `independent_audit_reports`, `audit_access_logs`.

### Migration `002` — `20261209050000_002_global_knowledge_and_master_data.sql` (15 Tables)
`global_jurisdictions`, `global_regulatory_authorities`, `global_industries`, `global_risk_classifications`, `global_document_classifications`, `global_frameworks`, `global_framework_versions`, `global_obligations`, `global_obligation_versions`, `global_common_controls`, `global_obligation_control_mappings`, `global_methodology_versions`, `global_assessment_indicators`, `global_templates`, `enterprise_config_versions`.

### Migration `003` — `20261209060000_003_assessments_controls_and_readiness_engine.sql` (9 Tables)
`organization_controls`, `organization_control_obligation_mappings`, `assessment_instances`, `assessment_scope_controls`, `assessment_indicator_evaluations`, `assessment_observations`, `assessment_readiness_gates`, `readiness_evaluations`, `assessment_snapshots`.

### Migration `004` — `20261209070000_004_documents_evidence_and_approvals.sql` (6 Tables)
`shared_documents`, `document_versions`, `control_evidence_links`, `internal_control_tests`, `approval_records`, `approval_decision_history`.

### Migration `005` — `20261209080000_005_risks_governance_workforce_and_trust.sql` (12 Tables)
`risk_register_items`, `risk_control_mappings`, `third_party_vendors`, `vendor_risk_assessments`, `governance_policies`, `policy_versions`, `workforce_members`, `workforce_training_records`, `policy_attestations`, `trust_profiles`, `trust_disclosures`, `trust_due_diligence_requests`.

### Migration `006` — `20261209090000_006_workflows_notifications_integrations_and_governance.sql` (7 Tables)
`workflow_events`, `workflow_tasks`, `notifications`, `platform_audit_events`, `data_governance_profiles`, `external_integrations`, `integration_sync_runs`.

---

## 3. Cross-Tenant Immutability Coverage (`006`)

`grimsky_internal.prevent_cross_tenant_reassignment()` is attached via `BEFORE UPDATE` triggers to all **22 mutable tenant-owned operational tables** across Migrations `003`–`006` (excluding append-only tables whose `UPDATE` is already blocked outright).
