# Grimsky Readiness — Authoritative Master Data Dictionary

**Sole Founder & Lead Architect:** Caroline Ikiriinya  
**Authoritative Code Registry:** `src/services/masterDataRegistry.ts`, `src/repositories/repositoryContracts.ts`  
**API Endpoint:** `GET /api/v1/platform/master-data`  
**Database Migrations:** `001` (Identity/Org/RBAC) and `002` (Global Knowledge & Master Data)

---

## 1. Master Data Governance Principles

1. **Single Authoritative Source:** Every domain maps to one canonical PostgreSQL table name across Migrations `001`–`006` and one TypeScript repository contract. UI modules (`Assess`, `Risk`, `Govern`, `Assurance`, `Trust`) never maintain competing canonical registries.
2. **Global Master vs. Tenant Implementation Separation:**
   - **`GLOBAL_MASTER` (10 Domains):** Maintained exclusively by Level 1 (`GRIMSKY_GLOBAL_ADMIN`). Read-only for authenticated tenants and advisors. Semantic versioning ensures historical snapshots retain point-in-time definitions.
   - **`TENANT_IMPLEMENTATION` (8 Domains):** Scoped strictly to `(organization_id, tenant_id)` with composite cross-tenant FKs and `prevent_cross_tenant_reassignment()` triggers.
3. **Commercial Boundary Integrity:** Exactly **5 commercial product modules** exist (`ASSESS`, `RISK`, `GOVERN`, `ASSURANCE`, `TRUST`) enforced by `module_entitlements` (`001`). The Independent External Auditor Portal is a segregated assurance workspace (`001c`), never a 6th commercial module.

---

## 2. Complete 18-Domain Master Data Catalog (Exact Canonical SQL Table Names)

| # | Domain ID | Scope | Canonical PostgreSQL Table(s) | Migration | Stable ID Format | Authoritative Owner |
|---|---|---|---|---|---|---|
| 1 | `CLIENTS` | `TENANT_IMPLEMENTATION` | `clients` | `001` | UUID | Global Admin (Commercial) |
| 2 | `TENANTS` | `TENANT_IMPLEMENTATION` | `tenants` | `001` | UUID | Global Admin (Provisioning) |
| 3 | `ORGANIZATIONS` | `TENANT_IMPLEMENTATION` | `organizations` | `001` | UUID | Global Admin (Commercial) / Client Admin (Profile) |
| 4 | `ORGANIZATIONAL_UNITS` | `TENANT_IMPLEMENTATION` | `organizational_units` | `001` | UUID | Client Org Admin |
| 5 | `USERS` | `TENANT_IMPLEMENTATION` | `user_profiles` | `001` | UUID (`auth_user_id → auth.users`) | Supabase Auth + Self / Org Admin |
| 6 | `ROLES` | `GLOBAL_MASTER` | `roles` | `001`, `001c` | UUID (`code` unique for system roles) | Global Admin |
| 7 | `PERMISSIONS` | `GLOBAL_MASTER` | `permissions`, `role_permissions` | `001`, `001b`, `001c` | UUID (52 canonical `resource.action` codes) | Global Admin |
| 8 | `JURISDICTIONS` | `GLOBAL_MASTER` | `global_jurisdictions` | `002` | UUID | Global Admin (Regulatory Intel) |
| 9 | `REGULATORY_AUTHORITIES` | `GLOBAL_MASTER` | `global_regulatory_authorities` | `002` | UUID | Global Admin (Regulatory Intel) |
| 10 | `INDUSTRIES` | `GLOBAL_MASTER` | `global_industries` | `002` | UUID | Global Admin |
| 11 | `FRAMEWORKS` | `GLOBAL_MASTER` | `global_frameworks`, `global_framework_versions` | `002` | UUID | Global Admin (Methodology) |
| 12 | `OBLIGATIONS` | `GLOBAL_MASTER` | `global_obligations`, `global_obligation_versions` | `002` | UUID | Global Admin (Methodology) |
| 13 | `CONTROLS` | `TENANT_IMPLEMENTATION` | `global_common_controls` (`002`) → `organization_controls` (`003`) | `002`/`003` | UUID | Global Master Catalog + Tenant Implementation |
| 14 | `RISK_CLASSIFICATIONS` | `GLOBAL_MASTER` | `global_risk_classifications` | `002` | UUID | Global Admin |
| 15 | `DOCUMENT_CLASSIFICATIONS` | `GLOBAL_MASTER` | `global_document_classifications` | `002` | UUID | Global Admin (Security) |
| 16 | `ASSESSMENT_INDICATORS` | `GLOBAL_MASTER` | `global_assessment_indicators` | `002` | UUID | Global Admin (GRAM Methodology) |
| 17 | `METHODOLOGY_VERSIONS` | `GLOBAL_MASTER` | `global_methodology_versions` | `002` | UUID | Global Admin (GRAM Methodology) |
| 18 | `PRODUCT_MODULES` | `GLOBAL_MASTER` | `module_entitlements` (`001`, CHECK 5 modules) + `enterprise_config_versions` (`002`) | `001`/`002` | Enum (`ASSESS`, `RISK`, `GOVERN`, `ASSURANCE`, `TRUST`) | Global Admin (Commercial) |

---

## 3. Canonical Reference Master Value Sets

### 3.1 Commercial Product Modules
- `ASSESS` — Grimsky Assess (GRAM Readiness & Multi-Scope Assessments)
- `RISK` — Grimsky Risk (Enterprise Risk Register & Treatment)
- `GOVERN` — Grimsky Govern (Policies, Approvals, Committees, Workforce Training)
- `ASSURANCE` — Grimsky Assurance (Evidence Locker, Continuous Monitoring, Internal Audit)
- `TRUST` — Grimsky Trust (Trust Center & Controlled Security Disclosures)

### 3.2 Document Classifications (`global_document_classifications`)
- `PUBLIC` — Approved for public Trust Center display
- `NDA_CONTROLLED` — Requires approved `trust_due_diligence_requests` NDA workflow
- `INTERNAL_CONFIDENTIAL` — Restricted to authenticated organization members & assigned advisors
- `RESTRICTED_COMPLIANCE_EVIDENCE` — Private bucket (`grimsky-compliance-evidence`), signed URLs only
- `AUDITOR_CONFIDENTIAL_WORKPAPER` — Private bucket (`grimsky-audit-workpapers`), strictly restricted to authorized external engagement auditors (`confidential_audit_workpapers`)

---

## 4. Authoritative Persistence Strategy (`src/repositories/repositoryContracts.ts`)

1. **One Live Strategy:** Supabase PostgreSQL accessed via user-scoped Bearer JWT clients (`req.userSupabaseClient`) so PostgreSQL RLS enforces tenant and role boundaries natively on every read/write.
2. **Server-Only Privileged Admin Operations:** `getPrivilegedSupabaseAdminClient(auth)` is strictly restricted to non-demo, server-only administrative actions (e.g., Supabase Auth `inviteUserByEmail`) and never exposed to browsers or demo sessions.
3. **Zero Silent Fallback:** When a live table is uninitialized or a live repository is not yet wired, `LIVE_SUPABASE` requests fail explicitly with HTTP `503` (`DATABASE_NOT_INITIALIZED` or `REPOSITORY_NOT_CONFIGURED`).
