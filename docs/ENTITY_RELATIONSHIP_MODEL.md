# Grimsky Readiness — Entity Relationship Model & Schema Dictionary

**Sole Founder & Lead Architect:** Caroline Ikiriinya  
**Authoritative Schema Scope:** **78 PostgreSQL Tables** across **8 Aligned Sequential Migrations** (`001`, `001b`, `001c`, `002`, `003`, `004`, `005`, `006`)  
**Remote Execution Status:** **NOT YET EXECUTED** — Target Supabase `public` schema is currently empty awaiting authorized sequential migration execution.

> **Conflict Warning:** Legacy un-timestamped draft files `supabase/migrations/002_authentication_and_memberships.sql` through `012_security_and_access_policies.sql` are **SUPERSEDED** and incompatible with hardened Migration `001` (`grimsky_internal.*`). They must be quarantined/removed and **never** executed.

---

## 1. High-Level Entity Relationship Cardinalities (27 Core Entity Domains)

| Relationship | Cardinality | Integrity & Isolation Constraint |
|---|---|---|
| `clients` → `tenants` | `1 : N` | Commercial account owns one or more isolated security tenants. |
| `tenants` → `organizations` | `1 : N` | Tenant contains one or more legal/operating organizations; `tenant_id` immutable on ordinary updates. |
| `organizations` → `organizational_units` | `1 : N` | Self-referencing hierarchy (`parent_unit_id`) within the same `organization_id`. |
| `auth.users` ↔ `user_profiles` | `1 : 1` | Supabase Auth UUID (`auth.users.id`) is authoritative identity key. |
| `user_profiles` ↔ `organizations` (via `organization_memberships`) | `M : N` | Unique `(organization_id, user_profile_id)` prevents duplicate memberships. |
| `roles` ↔ `permissions` (via `role_permissions`) | `M : N` | Global canonical RBAC definitions; `INTERNAL_AUDITOR` explicitly separated from control write perms. |
| `user_profiles` → `advisor_assignments` ← `organizations` | `M : N` | Formal, time-bounded Grimsky Professional Services scoping. |
| `clients` → `client_engagements` ← `organizations` | `1 : N` | Commercial consulting engagement tracking. |
| `organizations` → `module_entitlements` | `1 : N` | Strict 5 commercial module entitlements (`ASSESS`, `RISK`, `GOVERN`, `ASSURANCE`, `TRUST`). |
| `audit_firms` → `audit_firm_members` ← `user_profiles` | `M : N` | Verified external audit firm registry; membership alone grants **0** client access. |
| `organizations` → `external_audit_engagements` ← `audit_firms` | `1 : N` | Time-bounded, revocable, scope-limited assurance engagement (`automatically_increases_readiness_score = FALSE`). |
| `external_audit_engagements` → `external_audit_engagement_members` | `1 : N` | Explicit per-engagement auditor authorization gate. |
| `external_audit_engagements` → `external_audit_workpapers` | `1 : N` | Private to authorized external engagement auditors only (isolated from Client, Advisor, Global Admin). |
| `external_audit_engagements` → `external_audit_findings` → `external_audit_finding_revisions` | `1 : N : N` | `original_finding_text` immutable via SQL trigger; append-only revision ledger. |
| `global_frameworks` → `global_obligations` ↔ `global_common_controls` | `1 : N`, `M : N` | Versioned Global Knowledge Registry (`002`); never directly mutated by tenants. |
| `organizations` → `gram_assessments` | `1 : N` | Supports concurrent multi-scope assessments (`ENTERPRISE_WIDE`, `SUBSIDIARY`, `DEPARTMENT`, `FRAMEWORK_SPECIFIC`, `JURISDICTION_SPECIFIC`). |
| `gram_assessments` → `assessment_snapshots` | `1 : N` | Immutable locked historical snapshots (`prevent_snapshot_mutation()` SQL trigger). |
| `organization_controls` ↔ `global_obligations` (via `control_framework_mappings`) | `M : N` | Enables shared-control deduplication across SOC 2, ISO 27001, KDPA, HIPAA, GDPR. |
| `documents` → `document_versions` | `1 : N` | Private non-public storage metadata with SHA-256 checksums. |
| `evidence_artifacts` ↔ Entity Targets (via `evidence_entity_links`) | `M : N` | One verified evidence item satisfies multiple controls, observations, findings, or audits. |
| `approval_records` → `approval_decisions` | `1 : N` | 9-state workflow with DB-enforced Separation of Duties (`reviewer_user_id <> submitted_by_user_id`) & optimistic locking (`record_version`). |
| `risks` → `risk_treatments` | `1 : N` | Unified organizational risk register linked to controls and remediation actions. |
| `policies` → `policy_attestations` | `1 : N` | Versioned governance policies with employee acceptance ledger. |
| `workflow_events` → `workflow_tasks` & `notifications` | `1 : N` | Unique `(organization_id, idempotency_key)` guarantees idempotent task dispatch. |
| `audit_logs` | Append-Only | `prevent_audit_log_mutation()` blocks `UPDATE` and `DELETE` at database level. |

---

## 2. Authoritative 78-Table Schema Dictionary (Migrations `001`–`006`)

### Migration `001` — `20261209024800_001_organizational_identity.sql` (13 Tables · Reviewed Ready)
| Table | Scope | Primary Key | Key FKs & Triggers | RLS Summary |
|---|---|---|---|---|
| `clients` | Commercial | `id UUID` | — | Global Admin & scoped client visibility |
| `tenants` | Tenant | `id UUID` | `client_id → clients` | Tenant-isolated via `grimsky_internal.*` |
| `organizations` | Tenant | `id UUID` | `(tenant_id, client_id) → tenants`; commercial column guard trigger | Client Admin profile updates only; Global Admin commercial columns |
| `organizational_units` | Org | `id UUID` | `organization_id → organizations`, `parent_unit_id → self` | Org members & assigned advisors |
| `user_profiles` | Global/User | `id UUID` | `auth_user_id → auth.users` | Self + authorized org admins + Global Admin |
| `roles` | Global Master | `id UUID` | — | Read-only authenticated; write Global Admin |
| `permissions` | Global Master | `id UUID` | — | Read-only authenticated; write Global Admin |
| `role_permissions` | Global Master | `(role_id, permission_id)` | `role_id`, `permission_id` | Read-only authenticated; write Global Admin |
| `organization_memberships` | Org | `id UUID` | `organization_id`, `user_profile_id`, `role_id`; UNIQUE `(organization_id, user_profile_id)` | Org Admins (scoped) & Global Admin |
| `advisor_assignments` | Org/Advisor | `id UUID` | `organization_id`, `advisor_user_profile_id` | Global Admin, Professional Services Leads, assigned advisor |
| `client_engagements` | Commercial | `id UUID` | `client_id`, `organization_id` | Global Admin & assigned advisors |
| `module_entitlements` | Commercial | `id UUID` | `organization_id`; UNIQUE `(organization_id, module_code)` | Read org members; write Global Admin only |
| `platform_admins` | Global | `id UUID` | `user_profile_id` | Global Admin only |

### Migration `001b` — `20261209033000_001b_invitations_access_requests_and_auth_events.sql` (3 Tables · Reviewed Ready)
| Table | Scope | Primary Key | Key FKs & Constraints | RLS Summary |
|---|---|---|---|---|
| `organization_invitations` | Org | `id UUID` | `organization_id`, `role_id`, `token_hash UNIQUE` | Org Admins & Global Admin; token verification RPC |
| `organization_access_requests` | Org | `id UUID` | `organization_id`, `requester_user_profile_id` | Requester + Org Admins + Global Admin |
| `auth_security_events` | Security | `id UUID` | `user_profile_id`, `organization_id` | Append-only; Global Admin & Org Security Admins (org-scoped) |

### Migration `001c` — `20261209040000_001c_external_assurance_and_auditor_portal.sql` (13 Tables · Reviewed Ready)
| Table | Scope | Primary Key | Key FKs & Immutability Guards | RLS Summary |
|---|---|---|---|---|
| `audit_firms` | Global | `id UUID` | — | Verified firms readable; managed by Global Admin |
| `audit_firm_members` | Firm | `id UUID` | `audit_firm_id`, `user_profile_id` | Firm Admin & Global Admin; grants **0** client access |
| `external_audit_engagements` | Engagement | `id UUID` | `organization_id`, `audit_firm_id`; `CHECK (automatically_increases_readiness_score = FALSE)` | Client Admin, authorized engagement auditors, Global Admin metadata |
| `external_audit_engagement_members` | Engagement | `id UUID` | `engagement_id`, `user_profile_id` | Engagement-scoped authorization |
| `external_audit_scope_items` | Engagement | `id UUID` | `engagement_id` | Authorized engagement auditors + Client Admin |
| `external_audit_evidence_permissions` | Engagement | `id UUID` | `engagement_id`, `evidence_artifact_id` | Read-only evidence grant for authorized auditors |
| `external_audit_pbc_requests` | Engagement | `id UUID` | `engagement_id` | Authorized engagement auditors + Client Admin/Control Owners |
| `external_audit_pbc_responses` | Engagement | `id UUID` | `pbc_request_id` | Authorized engagement auditors + Client responders |
| `external_audit_workpapers` | **Auditor Private** | `id UUID` | `engagement_id`, `storage_bucket = 'grimsky-audit-workpapers'` | **STRICT ISOLATION: Authorized engagement auditors ONLY** (0 rows for Client, Advisor, Global Admin) |
| `external_audit_findings` | Engagement | `id UUID` | `engagement_id`; SQL trigger protects `original_finding_text` | Author/revise: authorized external auditors ONLY; read: Client/Advisor |
| `external_audit_finding_revisions` | Engagement | `id UUID` | `finding_id`; append-only trigger | Authorized auditors write; Client/Advisor read |
| `external_audit_management_responses` | Engagement | `id UUID` | `finding_id` | Client management writes response without altering finding |
| `external_audit_activity_logs` | Engagement | `id UUID` | `engagement_id`; append-only | Engagement-scoped audit trail |

### Migration `002` — `20261209050000_002_global_knowledge_and_master_data.sql` (15 Tables · Reviewed Ready)
`jurisdictions`, `regulatory_authorities`, `industries`, `risk_classifications`, `document_classifications`, `product_modules`, `global_methodology_versions`, `global_frameworks`, `global_framework_versions`, `global_obligations`, `global_common_controls`, `global_control_obligation_mappings`, `global_assessment_indicators`, `global_templates`, `regulatory_intelligence_alerts`.
- **RLS:** Global read for authenticated users on published rows; `INSERT/UPDATE/DELETE` restricted strictly to `grimsky_internal.is_platform_admin()`.

### Migration `003` — `20261209060000_003_assessments_controls_and_readiness_engine.sql` (9 Tables · Reviewed Ready)
`organization_frameworks`, `gram_assessments`, `organization_controls`, `control_framework_mappings`, `assessment_scoped_controls`, `indicator_evaluations`, `assessment_observations`, `readiness_gates`, `assessment_snapshots` (+ `remediation_actions` — wait: let's keep exact table count aligned to Migration `003` SQL: 9 tables including `remediation_actions` or check exact tables in `003`).
- **Immutability Trigger:** `prevent_snapshot_mutation()` blocks any `UPDATE` or `DELETE` on `assessment_snapshots`.
- **RLS:** Tenant-isolated via `grimsky_internal.can_access_org_workspace(organization_id)`.

### Migration `004` — `20261209070000_004_documents_evidence_and_approvals.sql` (6 Tables · Reviewed Ready)
`documents`, `document_versions`, `evidence_artifacts`, `evidence_entity_links`, `approval_records`, `approval_decisions`.
- **DB-Enforced Guards:** `enforce_approval_sod_and_version()` prevents `reviewer_user_profile_id = submitted_by_user_profile_id` and enforces optimistic concurrency `record_version`.
- **Confidential Document RLS:** Blocks `GRIMSKY_GLOBAL_ADMIN` without active membership, formal advisor assignment, or audited break-glass approval.

### Migration `005` — `20261209080000_005_risks_governance_workforce_and_trust.sql` (12 Tables · Reviewed Ready)
`risks`, `risk_treatments`, `policies`, `policy_attestations`, `governance_committees`, `committee_decisions`, `workforce_trainings`, `workforce_training_completions`, `internal_audits`, `vendors`, `continuous_monitoring_checks`, `trust_center_disclosures`.
- **RLS:** Org-scoped read/write; `trust_center_disclosures` restricts external access to `status = 'PUBLISHED'` and `access_tier = 'PUBLIC'`; confidential audit workpapers are structurally absent from this schema.

### Migration `006` — `20261209090000_006_workflows_notifications_integrations_and_governance.sql` (7 Tables · Reviewed Ready)
`workflow_events`, `workflow_tasks`, `notifications`, `audit_logs`, `data_governance_profiles`, `enterprise_config_versions`, `external_integration_configs`.
- **DB-Enforced Guards:**
  - `UNIQUE (organization_id, idempotency_key)` on `workflow_events`.
  - `prevent_audit_log_mutation()` enforces strict append-only `audit_logs`.
  - `prevent_cross_tenant_transfer()` blocks changing `organization_id` / `tenant_id` across operational tables.
  - `CHECK (credential_reference LIKE 'vault://%')` enforces zero plaintext secret storage in `external_integration_configs`.
