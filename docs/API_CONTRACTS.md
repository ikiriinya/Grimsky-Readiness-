# Grimsky Readiness — Backend API Contracts

**Sole Founder & Lead Architect:** Caroline Ikiriinya  
**Server Entrypoint:** `server.ts` (Express 5 on Port `3000`)  
**Route Modules:** `server.ts`, `src/services/iamRoutes.ts`, `src/services/platformCoreRoutes.ts`, `src/services/externalAssuranceRoutes.ts`  
**Auth Middleware:** `src/middleware/authMiddleware.ts` (Rejects unauthenticated calls & forged client headers with `HTTP 401`)

---

## 1. Public & Diagnostic Endpoints (Zero Confidential Exposure)

| Method | Path | Auth | Purpose & Security Boundary |
|---|---|---|---|
| `GET` | `/api/health` | Public | Liveness probe (`status: ok`, `adapterMode`). |
| `GET` | `/api/v1/runtime-config` | Public | Safely exposes ONLY `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` to SPA. Never exposes service-role keys, DB URLs, or `GEMINI_API_KEY`. |
| `GET` | `/api/v1/diagnostics/supabase` | Authenticated (`PLATFORM_ADMIN` / Session) | Live 6-stage connectivity check (Config, API Reachable, Schema Initialized, Auth Configured, Storage Operational, Tenant Security). Honestly reports uninitialized DB state. |

---

## 2. Authentication & Identity Management Endpoints (`/api/v1/iam/*`)

| Method | Path | Auth & RBAC | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/iam/me` | Bearer JWT | Resolves verified user profile, memberships, active org, administrative tier, and MFA AAL2 status. |
| `GET` | `/api/v1/iam/invitations` | Bearer + Org Admin / Global Admin | Lists scoped organization invitations. |
| `POST` | `/api/v1/iam/invitations` | Bearer + Org Admin / Global Admin | Creates cryptographically tokenized invitation (`201`). |
| `POST` | `/api/v1/iam/invitations/accept` | Bearer JWT | Validates token, binds membership, prevents duplicate membership. |
| `GET` / `POST` | `/api/v1/iam/access-requests` | Bearer JWT | Submits or reviews organization access requests. |
| `GET` | `/api/v1/iam/security-events` | Bearer + Admin | Lists append-only authentication & security events. |

---

## 3. Operational GRC Endpoints (`/api/v1/*`)

All operational endpoints require verified Bearer JWT (`401` otherwise) and enforce strict `organizationId` scoping:
- `GET / POST / PATCH /api/v1/organizations` (Commercial columns blocked for Client Admins)
- `GET / POST / PATCH /api/v1/controls` (Denied write for `INTERNAL_AUDITOR` & `EXTERNAL_AUDITOR`)
- `GET / POST /api/v1/evidence` (Uploads default to `UPLOADED_UNVERIFIED`; `evidenceLockerMiddleware.ts`)
- `GET / POST / PATCH /api/v1/risks`
- `GET /api/v1/audit-logs` (Read-only append-only ledger)
- `POST /api/v1/ai/risk-summary` (Server-side `GEMINI_API_KEY` proxy with `aiGovernanceService.ts` prompt-injection & PII redaction; advisory-only)

---

## 4. Platform Core & Enterprise Architecture Endpoints (`/api/v1/platform/*`)

All routes registered in `src/services/platformCoreRoutes.ts` behind `requireAuthenticatedSession` + Zod request validation:

| Method | Path | RBAC / Guards | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/platform/admin-boundaries` | Authenticated | Returns 3-tier + External Assurance boundary matrix and active environment policy. |
| `GET` | `/api/v1/platform/global-knowledge` | Authenticated | Returns versioned Global Knowledge snapshot (frameworks, obligations, controls, jurisdictions, templates). |
| `GET` / `POST` | `/api/v1/platform/workflows` | Authenticated | Lists org-scoped workflow tasks or dispatches idempotent workflow events (`idempotencyKey`). |
| `GET` / `POST` | `/api/v1/platform/approvals` | Authenticated | 9-state approval queue; `POST .../decide` enforces `403 SEPARATION_OF_DUTIES_VIOLATION` & `409 OPTIMISTIC_CONCURRENCY_CONFLICT`. |
| `GET` / `POST` | `/api/v1/platform/snapshots` | Authenticated | Lists or creates frozen immutable historical assessment snapshots. |
| `GET` | `/api/v1/platform/documents` | Authenticated + Confidential Doc Policy | Denies `GRIMSKY_GLOBAL_ADMIN` without advisor assignment or break-glass ticket (`403`). |
| `GET` | `/api/v1/platform/data-governance` | Authenticated | Returns actual (`us-west-2`) vs requested residency, retention, legal hold, and non-deletion cancellation policy. |
| `GET` | `/api/v1/platform/master-data` | Authenticated | Returns all 18 MDM domain descriptors, Global vs Tenant separation, and 5 commercial modules. |
| `GET` | `/api/v1/platform/lifecycles` | Authenticated | Returns 15 controlled record lifecycles & 20 organizational lifecycle operations. |
| `POST` | `/api/v1/platform/lifecycles/validate-transition` | Authenticated (Zod validated) | Validates controlled status transition (`409 ARBITRARY_STATUS_TRANSITION_BLOCKED`, `403` SoD/Permission). |
| `GET` | `/api/v1/platform/enterprise-config` | Authenticated | Returns all 13 enterprise configuration domains & security-sensitive change history. |
| `GET` | `/api/v1/platform/assessment-scopes` | Authenticated | Lists multi-scope GRAM assessments for active org with shared-control deduplication stats. |
| `POST` | `/api/v1/platform/assessment-scopes/aggregate` | Authenticated (Zod validated) | Aggregates compatible scopes; returns `400` on `NONE` method and `409` on incompatible methodology versions. |
| `GET` | `/api/v1/platform/reports/catalog` | Authenticated | Lists all 14 standardized shared report templates. |
| `POST` | `/api/v1/platform/reports/generate` | Authenticated + Tier Gate (Zod validated) | Generates attributed, methodology-stamped report with confidential workpapers automatically excluded (`403` on unauthorized tier). |
| `GET` | `/api/v1/platform/integrations/contracts` | Authenticated | Lists all 9 vault-only external integration contracts (honestly reports `NOT_CONFIGURED_CONTRACT_ONLY`). |

---

## 5. Independent External Assurance Endpoints (`/api/v1/external-assurance/*`)

Registered in `src/services/externalAssuranceRoutes.ts` behind verified Bearer auth + engagement authorization guard:
- `GET /api/v1/external-assurance/audit-firms`
- `GET / POST /api/v1/external-assurance/engagements`
- `POST /api/v1/external-assurance/engagements/:id/revoke` (Client Admin / Global Admin — immediately causes `403 ENGAGEMENT_REVOKED` for auditors)
- `GET /api/v1/external-assurance/engagements/:id/evidence` (`403 ENGAGEMENT_AUTHORIZATION_REQUIRED` for unassigned firm colleagues)
- `GET / POST /api/v1/external-assurance/engagements/:id/pbc`
- `GET / POST /api/v1/external-assurance/engagements/:id/workpapers` (**STRICT `403` for Client Admin, Advisor, and Global Admin; authorized engagement auditors ONLY**)
- `GET / POST / PATCH /api/v1/external-assurance/engagements/:id/findings` (Authoring/revising restricted strictly to authorized external auditors; `originalFindingText` immutable)
- `POST /api/v1/external-assurance/findings/:findingId/management-response` (Client management response channel)

---

## 6. Standardized Error Envelope

```json
{
  "error": {
    "code": "SEPARATION_OF_DUTIES_VIOLATION",
    "message": "Submitter cannot self-approve this record.",
    "status": 403
  }
}
```
