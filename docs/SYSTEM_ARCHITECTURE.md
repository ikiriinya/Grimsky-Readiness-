# Grimsky Readiness — System Architecture

**Document Classification:** Internal Engineering & Enterprise Architecture Baseline  
**Sole Founder & Lead Architect:** Caroline Ikiriinya  
**Platform Phase:** Pre-Supabase Architecture Completion (Database Migrations `001`–`006` Authored, Pending Authorized Remote Execution)  
**Production Status:** **NOT PRODUCTION-READY** — Application currently operates on hardened Express routes backed by `DEVELOPMENT_IN_MEMORY_ADAPTER` pending Supabase PostgreSQL initialization.

---

## 1. Executive Architecture Overview

Grimsky Readiness is a multi-tenant enterprise Governance, Risk, Compliance (GRC), and Audit Readiness SaaS platform engineered around five commercial product modules, a deterministic **Central Grimsky Readiness Engine (GRE)** implementing the **Grimsky Readiness Assessment Methodology (GRAM)**, three strictly separated administrative levels, and an **Independent External Auditor Portal**.

### Core Commercial Product Architecture (Strictly 5 Commercial Modules)
1. **Grimsky Assess (`ASSESS`)** — Multi-scope regulatory applicability, GRAM indicator evaluations, readiness gates, immutable historical snapshots, and cross-framework shared-control deduplication.
2. **Grimsky Risk (`RISK`)** — Unified organizational risk register, likelihood/impact scoring, treatment plans, residual risk tracking, and vendor risk linkage.
3. **Grimsky Govern (`GOVERN`)** — Policy lifecycle management, formal executive approvals (9-state + Separation of Duties), committee decisions, and workforce compliance training/attestations.
4. **Grimsky Assurance (`ASSURANCE`)** — Continuous control monitoring, evidence locker (private storage architecture), internal audit testing (`INTERNAL_AUDITOR` independence), and remediation tracking.
5. **Grimsky Trust (`TRUST`)** — External-facing Trust Center posture summaries, controlled security disclosure packages, and NDA-gated document sharing (strictly excluding confidential audit workpapers).

### Independent External Assurance Environment (Non-Commercial Extension)
- **Independent External Auditor Portal (`AuditorPortalWorkspace.tsx`)** — 15-section segregated workspace for verified external audit firms (`EXTERNAL_AUDITOR`). Enforces engagement-scoped read-only client access, immutable original external audit findings, private confidential workpapers isolation, and `0.0%` automatic readiness-score delta neutrality.

---

## 2. Layered Technical Architecture

```text
+-----------------------------------------------------------------------------+
|                        FRONTEND SPA (React 19 + Vite + Tailwind)            |
|  - 5 Commercial Modules (Assess, Risk, Govern, Assurance, Trust)            |
|  - Unified Auth (Login, Activation, Invite, Verify, Reset, MFA AAL2 Gate)   |
|  - 3 Admin Level Views + Independent External Auditor Portal (15 sections)  |
|  - Contexts: AuthRouterContext, AuthSessionContext, GramAssessmentContext   |
+------------------------------------+----------------------------------------+
                                     | Verified Bearer JWT (Authorization header)
                                     v
+-----------------------------------------------------------------------------+
|                     EXPRESS API GATEWAY (server.ts :3000)                   |
|  - Auth Middleware (authMiddleware.ts): Verifies Supabase JWT, rejects      |
|    forged client headers (x-user-role, x-organization-id), checks MFA AAL2  |
|  - Evidence Locker Middleware (evidenceLockerMiddleware.ts)                 |
|  - Route Groups:                                                            |
|      * /api/v1/iam/*                 (src/services/iamRoutes.ts)            |
|      * /api/v1/platform/*            (src/services/platformCoreRoutes.ts)   |
|      * /api/v1/external-assurance/*  (src/services/externalAssuranceRoutes) |
|      * /api/v1/organizations|controls|evidence|risks|audit-logs|ai/*        |
+------------------------------------+----------------------------------------+
                                     |
                                     v
+-----------------------------------------------------------------------------+
|                    DOMAIN SERVICES & CENTRAL READINESS ENGINE               |
|  - Central GRAM Scoring Engine (src/engine/gramScoringEngine.ts)            |
|  - Global Knowledge Registry (src/services/globalKnowledgeRegistry.ts)      |
|  - Master Data Registry — 18 Domains (src/services/masterDataRegistry.ts)   |
|  - Multi-Scope Assessment Service (src/services/assessmentScopeService.ts)  |
|  - Organizational Lifecycle Service (organizationalLifecycleService.ts)     |
|  - Controlled Record Lifecycle Policy — 15 Entities (recordLifecyclePolicy) |
|  - Enterprise Config Registry — 13 Domains (enterpriseConfigRegistry.ts)    |
|  - Workflow Engine & 16 Business Rules (workflowEngine.ts, businessRules)   |
|  - Common Approval & Snapshot Service (approvalAndVersioningService.ts)     |
|  - Data Governance & Private Storage (dataGovernanceAndDocumentsService.ts) |
|  - Shared Reporting Service — 14 Templates (sharedReportingService.ts)      |
|  - External Integration Contracts — 9 Categories (externalIntegrationArch)  |
|  - AI Governance & Prompt-Injection Sanitizer (aiGovernanceService.ts)      |
+------------------------------------+----------------------------------------+
                                     |
             +-----------------------+-----------------------+
             | Current Runtime (Pre-DB)                      | Target Runtime (Post-Migration)
             v                                               v
+--------------------------------------+     +--------------------------------------+
| DEVELOPMENT_IN_MEMORY_ADAPTER        |     | SUPABASE POSTGRESQL + AUTH + STORAGE |
| - Deterministic fixtures & state     |     | - 78 Tables across Migrations 001-006|
| - Strict org-ID scoping in services  |     | - Row-Level Security (grimsky_int.*) |
| - Explicit adapterMode transparency  |     | - Private Buckets (Signed URLs only) |
+--------------------------------------+     +--------------------------------------+
```

---

## 3. Core Architectural Invariants

1. **Tenant & Organizational Immutability:** Every client operational table is scoped by `organization_id` (and `tenant_id` where applicable). Ordinary record updates can **never** move an entity to another tenant (`403 CROSS_TENANT_TRANSFER_FORBIDDEN` in service layer + `prevent_cross_tenant_transfer()` SQL trigger in Migration `006`).
2. **Global Master vs. Tenant Implementation Separation:** Versioned frameworks, obligations, common controls, GRAM methodology versions, jurisdictions, and templates reside in Global Master tables (`002`). Publishing a regulatory amendment emits review notices and **never mutates** historical locked client assessments (`003`).
3. **Three Administrative Tiers + Independent External Assurance:**
   - **Level 1 (`GRIMSKY_GLOBAL_ADMIN`)**: Commercial/platform/methodology governance. **Denied** confidential client documents without formal advisor assignment or audited break-glass ticket.
   - **Level 2 (`GRIMSKY_PROFESSIONAL_SERVICES`)**: Scoped exclusively to formally assigned client engagements.
   - **Level 3 (`CLIENT_ORG_ADMIN`)**: Scoped strictly to own organization; blocked from commercial billing/entitlement columns (`plan`, `max_seats`, `max_frameworks`, `storage_quota_mb`, `stripe_customer_id`) via SQL trigger in Migration `001`.
   - **Independent (`EXTERNAL_AUDITOR`)**: Scoped strictly to active, non-expired, non-revoked engagements. Audit firm membership alone grants **zero** client access. Confidential audit workpapers are isolated from Client Admins, Grimsky Advisors, and Global Admins alike.
4. **Deterministic Central Readiness Engine (GRE):** All readiness scores, band classifications, and mandatory readiness gates execute deterministically in `src/engine/gramScoringEngine.ts`. AI services (`aiGovernanceService.ts`) are strictly advisory, sanitized against prompt injection and PII leakage, and never mutate authoritative scores.
5. **Private Evidence & Document Architecture:** All compliance evidence and audit workpapers use non-public Supabase Storage buckets (`grimsky-compliance-evidence`, `grimsky-audit-workpapers`). Uploads enter `UPLOADED_UNVERIFIED` and require an independent reviewer (DB + service Separation of Duties) to reach `VERIFIED`.
6. **Honest Infrastructure & Residency Disclosure:** The configured Supabase project (`shhpanbbktysjouzxwmg.supabase.co`) is hosted in **West US (Oregon, `us-west-2`)**. Contractual data residency preferences are tracked separately from actual infrastructure hosting region and are never conflated.
7. **Vault-Only External Integration Contracts:** All 9 integration categories require `vault://` secret references and honestly report `NOT_CONFIGURED_CONTRACT_ONLY` until real external credentials and connectors are provisioned post-database initialization.

---

## 4. Runtime Configuration & Security Boundary

- **Public Frontend Config:** Served safely via `/api/v1/runtime-config` (exposes ONLY `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`).
- **Confidential Secrets:** `GEMINI_API_KEY`, service-role keys (when provisioned), and database connection strings remain strictly server-side (`process.env`). Never exposed in client bundles or frontend state.
- **Unauthenticated API Protection:** All operational, platform, IAM, and external-assurance endpoints enforce verified Bearer JWT authentication and reject spoofed `x-user-role` / `x-organization-id` headers with HTTP `401`.
