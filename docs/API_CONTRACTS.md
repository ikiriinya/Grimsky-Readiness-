# Grimsky Readiness — Backend API Contracts

**Sole Founder & Lead Architect:** Caroline Ikiriinya  
**Server Entrypoint:** `server.ts` (Express on Port `3000`)  
**Route Modules:** `server.ts`, `src/services/iamRoutes.ts`, `src/services/platformCoreRoutes.ts`, `src/services/externalAssuranceRoutes.ts`  
**Auth Middleware:** `src/middleware/authMiddleware.ts` (Verifies Supabase Auth Bearer JWTs, fails closed on DB lookup errors with `503`, enforces explicit opt-in demo mode `NODE_ENV !== 'production' && ALLOW_DEMO_MODE === 'true'`)

---

## 1. Live vs. Isolated Demonstration Persistence Contract

- **`LIVE_SUPABASE` Sessions:** NEVER fall back silently to in-memory demonstration fixtures.
  - Endpoints backed by live Supabase repositories (`GET /api/v1/organizations`, `/api/v1/iam/*`, `POST /api/v1/auth/request-access`) query PostgreSQL via `req.userSupabaseClient` (RLS-enforced) and return `HTTP 503 DATABASE_NOT_INITIALIZED` when required migrations have not been executed yet.
  - Operational endpoints whose live Supabase repositories are pending database initialization return `HTTP 503 DATABASE_NOT_INITIALIZED` or `REPOSITORY_NOT_CONFIGURED` with explicit `requiredMigrations[]`.
- **`ISOLATED_DEMO` Sessions:** Only permitted when `NODE_ENV !== 'production' && ALLOW_DEMO_MODE === 'true'` AND header `x-grimsky-demo-mode: true` is sent with a demo org ID inside `DEMO_FIXTURE_ORG_IDS`. Demo sessions have `req.userSupabaseClient = null` and NEVER invoke Supabase Auth Admin APIs.

---

## 2. Public & Diagnostic Endpoints (Zero Confidential Exposure)

| Method | Path | Auth | Purpose & Security Boundary |
|---|---|---|---|
| `GET` | `/api/health` | Public | Liveness probe (`status: UP`, `supabaseConfigPresent`, `projectHost`). |
| `GET` | `/api/v1/gram/methodology` | Public | Returns public GRAM v2.1 dimension weights and methodology metadata. |
| `GET` | `/api/v1/system/supabase-public-config` | Public | Exposes ONLY validated `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` / anon JWT to SPA. Never exposes service-role keys, DB passwords, or `GEMINI_API_KEY`. |
| `POST` | `/api/v1/auth/request-access` | Public (Zod validated) | Submits prospective client onboarding request (`autoProvisioned: false`). Persists to `public.access_requests` in live mode (`503 DATABASE_NOT_INITIALIZED` if Migration `001b` missing); uses isolated demo store only in opt-in demo mode. |
| `GET` / `POST` | `/api/v1/admin/supabase/status`, `/api/v1/admin/supabase/diagnostics` | Authenticated (`PLATFORM_ADMIN` / `OWNER`) | Live 6-stage Supabase connectivity & 78-table schema diagnostic probe. |

---

## 3. Authentication & Identity Management Endpoints (`src/services/iamRoutes.ts`)

| Method | Path | Auth & RBAC | Persistence & Behavior |
|---|---|---|---|
| `GET` | `/api/v1/session` | Authenticated | Returns verified session context (`authMode`, `schemaInitialized`, `activeUser`, `jwtClaims`) with zero fallback to demo orgs in live mode. |
| `GET` | `/api/v1/auth/context` | Authenticated | Returns server-verified `VerifiedGrimskyAuthContext` (including DB-loaded `permissions` & `authorizedOrganizationIds`). |
| `GET` | `/api/v1/iam/overview` | `membership.manage` + MFA AAL2 | `SupabaseIamRepository` in live mode (`user_profiles`, `organization_memberships`, `user_invitations`, `advisor_assignments`, `access_requests`, `auth_security_events`); `DemoIamRepository` in demo mode. |
| `POST` | `/api/v1/iam/invitations` | `invitation.manage` + MFA AAL2 | Persists to `public.user_invitations` FIRST before any Supabase Admin email call; returns honest `emailDispatchStatus` (`SENT_VIA_SUPABASE_AUTH`, `EXISTING_USER_MANUAL_NOTIFICATION_REQUIRED`, `DELIVERY_FAILED`, `QUEUED_PENDING_ADMIN_KEY`, or `DEMO_SIMULATED_ONLY`). |
| `POST` | `/api/v1/iam/invitations/:id/resend` | `invitation.manage` + MFA AAL2 | Extends expiration, increments `delivery_attempts`, retries delivery, updates `delivery_status` & `last_delivery_error`. |
| `POST` | `/api/v1/iam/invitations/:id/revoke` | `invitation.manage` + MFA AAL2 | Revokes pending invitation (`status = 'REVOKED'`, `revoked_at`). |
| `POST` | `/api/v1/iam/memberships/:id/role` | `membership.manage` + MFA AAL2 | Updates membership role (`OWNER` & Last-Owner protection enforced). |
| `POST` | `/api/v1/iam/users/:id/status` | `membership.manage` + MFA AAL2 | Updates `account_status` (`ACTIVE` / `SUSPENDED` / `DEACTIVATED`). |
| `GET` | `/api/v1/iam/security-events` | `audit_logs.read` + MFA AAL2 | Reads append-only `auth_security_events`. |

---

## 4. Operational GRC Endpoints (`server.ts`)

| Method | Path | Live Mode Behavior (`LIVE_SUPABASE`) | Demo Mode Behavior (`ISOLATED_DEMO`) |
|---|---|---|---|
| `GET` | `/api/v1/organizations` | Queries `public.organizations` via `SupabaseOrganizationRepository` under RLS (`503 DATABASE_NOT_INITIALIZED` if Migration `001` missing) | Returns scoped `DemoOrganizationRepository` fixtures |
| `GET` / `PATCH` | `/api/v1/controls`, `/api/v1/controls/:id` | `503 DATABASE_NOT_INITIALIZED` / `REPOSITORY_NOT_CONFIGURED` (Migration `003`) | In-memory fixture controls |
| `GET` / `POST` | `/api/v1/evidence`, `/api/v1/evidence/upload` | `503` (Migration `004`) | In-memory fixture evidence (uploads start `PENDING_REVIEW`) |
| `GET` / `POST` | `/api/v1/telemetry`, `/api/v1/telemetry/sync` | `503` (Migration `006`) | In-memory fixture telemetry |
| `GET` | `/api/v1/risks` | `503` (Migration `005`) | In-memory fixture risks |
| `GET` | `/api/v1/audit-logs` | `503` (Migration `006`) | In-memory fixture logs (`403` for `AUDITOR`) |
| `GET` / `POST` | `/api/v1/auditor-tokens`, `/api/v1/auditor-share*` | `503` (Migration `001c`) | Demo share token gateway |
| `POST` | `/api/v1/billing/plan` | `503` (Migration `001` commercial admin) | Demo billing plan update (`PLATFORM_ADMIN`/`OWNER`) |
| `POST` | `/api/v1/compliance/risk-summary` | Authenticated + authorized `organizationId` required (`403` for `AUDITOR` or missing org); server-side `GEMINI_API_KEY` with `safeAiGovernanceService` | Advisory summary (scoped to demo org) |

---

## 5. Platform Core Endpoints (`src/services/platformCoreRoutes.ts` — `/api/v1/platform/*`)

- **Static Reference Catalogs (Authenticated Read):** `GET /admin-boundaries`, `GET /knowledge`, `GET /business-rules`, `GET /commercial`, `GET /master-data`, `GET /enterprise-config`, `GET /reports/catalog`, `GET /integrations/contracts`, `POST /lifecycles/validate-transition`.
- **Tenant-Scoped Operational Endpoints (`503 DATABASE_NOT_INITIALIZED` / `REPOSITORY_NOT_CONFIGURED` in `LIVE_SUPABASE`; isolated in-memory in `ISOLATED_DEMO`):**
  - `POST /knowledge/obligations/:id/amend` (`002`)
  - `GET /workflows`, `POST /workflows/events` (`006`)
  - `GET /approvals`, `POST /approvals`, `POST /approvals/:id/decide` (`004`)
  - `GET /snapshots`, `POST /snapshots` (`003`)
  - `GET /notifications`, `POST /notifications/:id/read` (`006`)
  - `GET /documents`, `POST /documents/:id/verify` (`004`)
  - `GET /data-governance`, `PATCH /data-governance` (`006`)
  - `GET /audit-events` (`006`)
  - `GET /lifecycles` (`001`)
  - `GET /assessment-scopes`, `POST /assessment-scopes/aggregate` (`003`)
  - `POST /reports/generate` (`003`, `005`)

---

## 6. Independent External Assurance Endpoints (`src/services/externalAssuranceRoutes.ts` — `/api/v1/external-assurance/*`)

All endpoints enforce `requireAuthenticated` AND return `HTTP 503 DATABASE_NOT_INITIALIZED` / `REPOSITORY_NOT_CONFIGURED` (Migration `001c`) in `LIVE_SUPABASE` mode until live `001c` repositories are active:
- `GET / POST /firms`
- `GET / POST /engagements`, `POST /engagements/:engagementId/revoke`
- `GET /engagements/:engagementId/evidence`, `POST /engagements/:engagementId/evidence/grant`
- `GET / POST /engagements/:engagementId/evidence-requests`
- `GET / POST /engagements/:engagementId/control-tests`
- `GET / POST /engagements/:engagementId/findings`, `PATCH /findings/:findingId/verify`, `POST /findings/:findingId/management-response`
- `GET / POST /engagements/:engagementId/workpapers` (**STRICT `403` for Client, Advisor, and Global Admin**)
- `GET / POST /engagements/:engagementId/reports`, `GET /engagements/:engagementId/access-logs`

---

## 7. Standardized Non-Fallback 503 Error Envelope

```json
{
  "success": false,
  "code": "DATABASE_NOT_INITIALIZED",
  "error": "Database Schema Not Initialized",
  "domain": "organization_controls",
  "requiredMigrations": [
    "20261209060000_003_assessments_controls_and_readiness_engine.sql"
  ],
  "persistenceMode": "LIVE_SUPABASE_NON_FALLBACK"
}
```
