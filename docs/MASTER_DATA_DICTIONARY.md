# Grimsky Readiness — Authoritative Master Data Dictionary

**Sole Founder & Lead Architect:** Caroline Ikiriinya  
**Authoritative Code Registry:** `src/services/masterDataRegistry.ts`  
**API Endpoint:** `GET /api/v1/platform/master-data`  
**Database Migrations:** `001` (Identity/Org/RBAC) and `002` (Global Knowledge & Master Data)

---

## 1. Master Data Governance Principles

1. **Single Authoritative Source:** Every domain has one canonical table/registry, one stable ID format, and one authoritative lifecycle owner. UI modules (`Assess`, `Risk`, `Govern`, `Assurance`, `Trust`) consume shared repositories (`SharedRepositoryContract<T>`) and never maintain duplicate local catalogs.
2. **Global Master vs. Tenant Implementation Separation:**
   - **`GLOBAL_MASTER` (10 Domains):** Maintained exclusively by Level 1 (`GRIMSKY_GLOBAL_ADMIN`). Read-only for tenants and advisors. Semantic versioning ensures historical assessments retain point-in-time definitions.
   - **`TENANT_IMPLEMENTATION` (8 Domains):** Scoped strictly to `tenant_id` / `organization_id`. Isolated by RLS and service-layer tenancy boundaries; cannot be transferred across tenants.
3. **Commercial Boundary Integrity:** Exactly **5 commercial product modules** exist (`ASSESS`, `RISK`, `GOVERN`, `ASSURANCE`, `TRUST`). The Independent External Auditor Portal is a segregated assurance workspace, never a 6th commercial module.

---

## 2. Complete 18-Domain Master Data Catalog

| # | Domain ID | Scope | Target DB Table(s) | Migration | Stable ID Prefix | Authoritative Owner |
|---|---|---|---|---|---|---|
| 1 | `CLIENTS` | `TENANT_IMPLEMENTATION` | `clients` | `001` | `cli-` (UUID) | Global Admin (Commercial) |
| 2 | `TENANTS` | `TENANT_IMPLEMENTATION` | `tenants` | `001` | `ten-` (UUID) | Global Admin (Provisioning) |
| 3 | `ORGANIZATIONS` | `TENANT_IMPLEMENTATION` | `organizations` | `001` | `org-` (UUID) | Global Admin (Commercial) / Client Admin (Profile) |
| 4 | `ORGANIZATIONAL_UNITS` | `TENANT_IMPLEMENTATION` | `organizational_units` | `001` | `ou-` (UUID) | Client Org Admin |
| 5 | `USERS` | `TENANT_IMPLEMENTATION` | `user_profiles` | `001` | `usr-` (`auth.users.id`) | Supabase Auth + Self / Org Admin |
| 6 | `ROLES` | `GLOBAL_MASTER` | `roles` | `001` | `role-` | Global Admin |
| 7 | `PERMISSIONS` | `GLOBAL_MASTER` | `permissions`, `role_permissions` | `001` | `perm-` | Global Admin |
| 8 | `JURISDICTIONS` | `GLOBAL_MASTER` | `jurisdictions` | `002` | `jur-` | Global Admin (Regulatory Intel) |
| 9 | `REGULATORY_AUTHORITIES` | `GLOBAL_MASTER` | `regulatory_authorities` | `002` | `regauth-` | Global Admin (Regulatory Intel) |
| 10 | `INDUSTRIES` | `GLOBAL_MASTER` | `industries` | `002` | `ind-` | Global Admin |
| 11 | `FRAMEWORKS` | `GLOBAL_MASTER` | `global_frameworks`, `global_framework_versions` | `002` | `gfw-` | Global Admin (Methodology) |
| 12 | `OBLIGATIONS` | `GLOBAL_MASTER` | `global_obligations` | `002` | `gobl-` | Global Admin (Methodology) |
| 13 | `CONTROLS` | `TENANT_IMPLEMENTATION` | `global_common_controls` (`002`) → `organization_controls` (`003`) | `002`/`003` | `gctrl-` / `ctrl-` | Global Master Catalog + Tenant Implementation |
| 14 | `RISK_CLASSIFICATIONS` | `GLOBAL_MASTER` | `risk_classifications` | `002` | `rcls-` | Global Admin |
| 15 | `DOCUMENT_CLASSIFICATIONS` | `GLOBAL_MASTER` | `document_classifications` | `002` | `dcls-` | Global Admin (Security) |
| 16 | `ASSESSMENT_INDICATORS` | `GLOBAL_MASTER` | `global_assessment_indicators` | `002` | `gind-` | Global Admin (GRAM Methodology) |
| 17 | `METHODOLOGY_VERSIONS` | `GLOBAL_MASTER` | `global_methodology_versions` | `002` | `gmeth-` | Global Admin (GRAM Methodology) |
| 18 | `PRODUCT_MODULES` | `GLOBAL_MASTER` | `product_modules` + `module_entitlements` (`001`) | `002`/`001` | `mod-` | Global Admin (Commercial) |

---

## 3. Canonical Reference Master Value Sets

### 3.1 Commercial Product Modules (`PRODUCT_MODULES_MASTER`)
- `ASSESS` — Grimsky Assess (GRAM Readiness & Multi-Scope Assessments)
- `RISK` — Grimsky Risk (Enterprise Risk Register & Treatment)
- `GOVERN` — Grimsky Govern (Policies, Approvals, Committees, Workforce Training)
- `ASSURANCE` — Grimsky Assurance (Evidence Locker, Continuous Monitoring, Internal Audit)
- `TRUST` — Grimsky Trust (Trust Center & Controlled Security Disclosures)

### 3.2 Risk Classifications (`RISK_CLASSIFICATIONS_MASTER`)
- `RCLS-REG` — Regulatory & Legal Non-Compliance
- `RCLS-SEC` — Information Security & Cyber Resilience
- `RCLS-PRV` — Data Privacy & Cross-Border Processing
- `RCLS-OPS` — Operational & Business Continuity
- `RCLS-TPV` — Third-Party & Vendor Concentration
- `RCLS-AI` — AI Governance & Model Integrity

### 3.3 Document Classifications (`DOCUMENT_CLASSIFICATIONS_MASTER`)
- `PUBLIC` — Approved for public Trust Center display
- `NDA_CONTROLLED` — Requires active NDA / Trust Center request approval
- `INTERNAL_CONFIDENTIAL` — Restricted to authenticated organization members & assigned advisors
- `RESTRICTED_COMPLIANCE_EVIDENCE` — Private bucket (`grimsky-compliance-evidence`), signed URLs only, Global Admin blocked without break-glass
- `AUDITOR_CONFIDENTIAL_WORKPAPER` — Private bucket (`grimsky-audit-workpapers`), strictly restricted to authorized external engagement auditors ONLY

---

## 4. Shared Repository Contract (`SharedRepositoryContract<TEntity>`)

All future Supabase persistence repositories replacing in-memory development adapters must implement:
- `listByScope({ organizationId, includeArchived })` — Enforces mandatory tenant/organization scope for tenant entities and archived-record filtering.
- `findById(id, organizationId)` — Prevents cross-tenant ID enumeration by requiring explicit `organizationId` verification alongside RLS.
- Deterministic error codes (`403 CROSS_TENANT_ACCESS_DENIED`, `404 NOT_FOUND`, `409 OPTIMISTIC_CONCURRENCY_CONFLICT`).
