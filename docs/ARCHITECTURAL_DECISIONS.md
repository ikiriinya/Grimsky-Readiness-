# Grimsky Readiness — Architectural Decision Records (ADRs)

**Sole Founder & Lead Architect:** Caroline Ikiriinya  
**Status:** Pre-Supabase Baseline Architecture Log

---

## Resolved Architectural Decisions

### ADR-001: Preserve Exactly 5 Commercial Product Modules + Segregated External Auditor Portal
- **Decision:** Keep the 5 commercial modules (`Grimsky Assess`, `Grimsky Risk`, `Grimsky Govern`, `Grimsky Assurance`, `Grimsky Trust`) and isolate external assurance inside a non-commercial, engagement-scoped **Independent External Auditor Portal** (`AuditorPortalWorkspace.tsx`).
- **Rationale:** Prevents commercial SKU bloat, preserves external auditor independence requirements, and cleanly enforces zero automatic readiness score inflation (`automaticallyIncreasesReadinessScore = false`).

### ADR-002: Authoritative Timestamped Migrations (`001`–`006`, 78 Tables) Superseding Legacy Drafts (`002`–`012`)
- **Decision:** Keep hardened `20261209024800_001_*`, `001b`, and `001c` untouched and author aligned timestamped migrations `002`–`006` exclusively on top of `grimsky_internal.*` security-definer helpers. Explicitly quarantine legacy un-timestamped `002`–`012`.
- **Rationale:** Eliminates schema drift, helper-name incompatibility (`public.auth_user_id()`), and missing security triggers before any remote SQL execution.

### ADR-003: Strict Separation of Level 1 Global Admin from Confidential Client Data
- **Decision:** Level 1 (`GRIMSKY_GLOBAL_ADMIN`) governs platform configuration, Global Knowledge, and commercial billing, but is **denied by default** from reading confidential client evidence documents (requires formal advisor assignment or audited break-glass ticket) and is **unconditionally denied** from external auditor confidential workpapers.
- **Rationale:** Satisfies enterprise SOC 2 / ISO 27001 least-privilege expectations and external audit confidentiality standards.

### ADR-004: Deterministic Central Readiness Engine (GRE) with Advisory-Only Sanitized AI
- **Decision:** All GRAM readiness scores, control deduplication, and mandatory readiness gates execute deterministically in TypeScript/SQL (`gramScoringEngine.ts`, `assessmentScopeService.ts`). Gemini AI (`aiGovernanceService.ts`) runs strictly server-side with prompt-injection & PII redaction and cannot mutate authoritative scores.
- **Rationale:** Ensures audit-defensible, repeatable readiness calculations free from LLM hallucination or prompt-injection tampering.

### ADR-005: Honest Actual Infrastructure Region vs. Requested Contractual Residency
- **Decision:** Explicitly record and surface `actualInfrastructureRegion = 'West US (Oregon — us-west-2)'` separately from `requestedContractualRegion` in `dataGovernanceAndDocumentsService.ts`, UI governance views, and Migration `006`.
- **Rationale:** Prevents false compliance residency representations prior to provisioning dedicated regional Supabase instances.

### ADR-006: Vault-Only External Integration Contracts (`NOT_CONFIGURED_CONTRACT_ONLY`)
- **Decision:** Define standardized contracts for all 9 external integration categories requiring `vault://` credential references (`CHECK (credential_reference LIKE 'vault://%')` in Migration `006`), while strictly forbidding fabricated "connected" UI states or plaintext secret storage.
- **Rationale:** Eliminates credential leakage risks and establishes clean connector boundaries without deceptive mock telemetry.

### ADR-007: Controlled Cross-Tenant Immutability & Explicit Multi-Scope Aggregation Guards
- **Decision:** Prohibit cross-tenant record transfers via both service validation (`403 CROSS_TENANT_TRANSFER_FORBIDDEN`) and PostgreSQL trigger (`prevent_cross_tenant_transfer()`), and prohibit multi-scope score aggregation without an explicit `aggregationMethod` and matching `methodologyVersion`.
- **Rationale:** Prevents accidental tenant boundary violations and mathematically invalid compliance score rollups.

---

## Open / Unresolved Decisions Requiring Sign-Off Before Supabase Cutover

| ID | Decision Topic | Options & Recommendation | Target Timing |
|---|---|---|---|
| **OPEN-01** | **Legacy Draft Migration Cleanup** | Delete vs. move un-timestamped `002`–`012` to `archive/legacy_draft_migrations/` (**Recommended: Archive out of `supabase/migrations/`**). | Mandatory before executing Migration `001` |
| **OPEN-02** | **Server-Side Supabase Repository Pattern** | Forward user Bearer JWT via `@supabase/supabase-js` client (native PostgreSQL RLS) vs. Prisma with manual `SET LOCAL` claims (**Recommended: Forwarded-JWT Supabase Client**). | Immediately after Migration `006` |
| **OPEN-03** | **Regional Hosting Strategy for EU/UK/Kenya Clients** | Accept `us-west-2` for initial pilot vs. provision dedicated EU (`eu-west-1` / `eu-central-1`) Supabase project for GDPR/KDPA clients. | Prior to onboarding regulated non-US clients |
| **OPEN-04** | **Payment Delinquency Grace Period** | `14 days` vs. `30 days` before automatic transition to `SUSPENDED_READ_ONLY` (preserving `autoDeleteOnCancellation = false`). | Prior to enabling Stripe billing webhooks |
| **OPEN-05** | **First Production External Integration Connector** | Prioritize Enterprise IdP (OIDC/SAML) vs. Cloud CSPM (AWS/GCP/Azure) vs. Issue Tracking (Jira/Linear). | Post-database cutover Phase 2 |
