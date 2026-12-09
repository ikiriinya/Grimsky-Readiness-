-- ==============================================================================
-- GRIMSKY READINESS — Migration 006: Idempotent Workflows, Redacted Notifications,
-- Append-Only Audit Logs, Data Governance, External Integrations & Tenant Guards
-- Founder & Lead Architect: Caroline Ikiriinya
--
-- Execution Order: 8th & Final Base Schema Migration (AFTER 001–005).
-- Supersedes legacy drafts 009_workflows_and_remediation.sql,
-- 011_commercial_administration.sql, and 012_security_and_access_policies.sql.
-- Do NOT execute remotely without administrator review.
--
-- Scope (7 Core Operational & Security Tables):
--   1. public.workflow_events (Idempotency-Key Enforced)
--   2. public.workflow_tasks (Cross-Module Remediation Actions & SLAs)
--   3. public.notifications (Confidential-Safe Redacted Summaries)
--   4. public.platform_audit_events (Strictly Append-Only)
--   5. public.data_governance_profiles (Actual vs Requested Region + Legal Hold)
--   6. public.external_integrations (Vault Credential Ref Only — Zero Raw Secrets)
--   7. public.integration_sync_runs (Sync History, Retries & Validation Errors)
-- ==============================================================================

BEGIN;

-- 1. Idempotent Workflow Events
CREATE TABLE IF NOT EXISTS public.workflow_events (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                UUID NOT NULL,
  organization_id          UUID NOT NULL,
  idempotency_key          VARCHAR(180) NOT NULL,
  event_type               VARCHAR(64) NOT NULL,
  source_module            VARCHAR(32) NOT NULL,
  source_entity_type       VARCHAR(80) NOT NULL,
  source_entity_id         VARCHAR(128) NOT NULL,
  actor_user_id            UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  payload_json             JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed_status         VARCHAR(24) NOT NULL DEFAULT 'PROCESSED' CHECK (processed_status IN ('QUEUED', 'PROCESSED', 'FAILED_RETRYABLE', 'DEAD_LETTER')),
  occurred_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_workflow_event_idempotency UNIQUE (organization_id, idempotency_key),
  CONSTRAINT fk_workflow_events_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 2. Cross-Module Remediation & Workflow Tasks
CREATE TABLE IF NOT EXISTS public.workflow_tasks (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                UUID NOT NULL,
  organization_id          UUID NOT NULL,
  source_event_id          UUID REFERENCES public.workflow_events(id) ON DELETE SET NULL,
  rule_id                  VARCHAR(32) NOT NULL,
  title                    VARCHAR(240) NOT NULL,
  description              TEXT NOT NULL,
  priority                 VARCHAR(16) NOT NULL CHECK (priority IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
  status                   VARCHAR(32) NOT NULL DEFAULT 'OPEN',
  assigned_role            VARCHAR(48) NOT NULL,
  assigned_user_id         UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  due_at                   TIMESTAMPTZ NOT NULL,
  completed_at             TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_workflow_tasks_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_workflow_tasks_org_status ON public.workflow_tasks (organization_id, status, due_at);

-- 3. Unified Notifications (Redacted Summaries — Never Raw Confidential Content)
CREATE TABLE IF NOT EXISTS public.notifications (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                UUID NOT NULL,
  organization_id          UUID NOT NULL,
  recipient_user_id        UUID REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  recipient_role           VARCHAR(48),
  source_module            VARCHAR(32) NOT NULL,
  priority                 VARCHAR(16) NOT NULL CHECK (priority IN ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')),
  title                    VARCHAR(200) NOT NULL,
  safe_summary             TEXT NOT NULL,
  read_status              VARCHAR(16) NOT NULL DEFAULT 'UNREAD' CHECK (read_status IN ('UNREAD', 'READ')),
  email_dispatched_at      TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_notifications_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 4. Append-Only Platform & Compliance Audit Events
CREATE TABLE IF NOT EXISTS public.platform_audit_events (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                UUID,
  organization_id          UUID,
  audit_domain             VARCHAR(48) NOT NULL,
  event_type               VARCHAR(80) NOT NULL,
  actor_user_id            UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  actor_email              VARCHAR(255) NOT NULL,
  actor_tier               VARCHAR(48) NOT NULL,
  entity_type              VARCHAR(80) NOT NULL,
  entity_id                VARCHAR(128) NOT NULL,
  changes_summary          TEXT NOT NULL,
  reason                   TEXT,
  occurred_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_platform_audit_org_time ON public.platform_audit_events (organization_id, occurred_at DESC);

CREATE OR REPLACE FUNCTION grimsky_internal.block_platform_audit_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'AUDIT_LOG_IMMUTABLE: platform_audit_events is strictly append-only.';
END;
$$;

DROP TRIGGER IF EXISTS trg_block_platform_audit_mutation ON public.platform_audit_events;
CREATE TRIGGER trg_block_platform_audit_mutation
  BEFORE UPDATE OR DELETE ON public.platform_audit_events
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.block_platform_audit_mutation();

REVOKE UPDATE, DELETE ON public.platform_audit_events FROM authenticated, anon;

-- 5. Data Governance Profiles (Distinguishes Actual Region vs Requested Residency + Legal Hold)
CREATE TABLE IF NOT EXISTS public.data_governance_profiles (
  id                              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                       UUID NOT NULL,
  organization_id                 UUID NOT NULL UNIQUE,
  default_classification          VARCHAR(40) NOT NULL DEFAULT 'CONFIDENTIAL',
  retention_policy_days           INTEGER NOT NULL DEFAULT 2555 CHECK (retention_policy_days BETWEEN 90 AND 3650),
  legal_hold_active               BOOLEAN NOT NULL DEFAULT FALSE,
  legal_hold_reason               TEXT,
  actual_infrastructure_region    VARCHAR(120) NOT NULL DEFAULT 'West US (Oregon — us-west-2)',
  requested_contractual_residency VARCHAR(160) NOT NULL DEFAULT 'West US (Oregon — us-west-2)',
  auto_delete_on_cancellation     BOOLEAN NOT NULL DEFAULT FALSE CHECK (auto_delete_on_cancellation = FALSE),
  offboarding_grace_days          INTEGER NOT NULL DEFAULT 90 CHECK (offboarding_grace_days BETWEEN 30 AND 365),
  updated_at                      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_data_gov_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 6. External Integration Connectors (Vault Alias Only — Zero Plaintext Credentials)
CREATE TABLE IF NOT EXISTS public.external_integrations (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                UUID,
  organization_id          UUID,
  category                 VARCHAR(48) NOT NULL,
  provider_key             VARCHAR(80) NOT NULL,
  display_name             VARCHAR(180) NOT NULL,
  auth_method              VARCHAR(48) NOT NULL,
  credential_vault_ref     TEXT NOT NULL CHECK (credential_vault_ref LIKE 'vault://%'),
  availability_status      VARCHAR(40) NOT NULL DEFAULT 'NOT_CONFIGURED_CONTRACT_ONLY',
  read_only_enforced       BOOLEAN NOT NULL DEFAULT TRUE,
  retry_policy_json        JSONB NOT NULL DEFAULT '{"maxAttempts":4,"initialDelayMs":2000,"backoffMultiplier":2}'::jsonb,
  created_by_user_id       UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_ext_int_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 7. Integration Sync History & Retry Telemetry
CREATE TABLE IF NOT EXISTS public.integration_sync_runs (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  integration_id           UUID NOT NULL REFERENCES public.external_integrations(id) ON DELETE CASCADE,
  tenant_id                UUID,
  organization_id          UUID,
  status                   VARCHAR(32) NOT NULL CHECK (status IN ('SUCCEEDED', 'FAILED_RETRYABLE', 'FAILED_PERMANENT', 'DRY_RUN_CONTRACT')),
  records_ingested         INTEGER NOT NULL DEFAULT 0,
  validation_errors_count  INTEGER NOT NULL DEFAULT 0,
  safe_error_summary       TEXT,
  started_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at             TIMESTAMPTZ
);

-- Cross-Tenant Transfer Protection Trigger (Reusable across tenant-owned tables)
CREATE OR REPLACE FUNCTION grimsky_internal.prevent_cross_tenant_reassignment()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
    RAISE EXCEPTION 'CROSS_TENANT_TRANSFER_FORBIDDEN: Ordinary record updates cannot transfer entities between unrelated tenants or organizations.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_no_xtenant_org_controls ON public.organization_controls;
CREATE TRIGGER trg_no_xtenant_org_controls
  BEFORE UPDATE ON public.organization_controls
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.prevent_cross_tenant_reassignment();

DROP TRIGGER IF EXISTS trg_no_xtenant_assessments ON public.assessment_instances;
CREATE TRIGGER trg_no_xtenant_assessments
  BEFORE UPDATE ON public.assessment_instances
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.prevent_cross_tenant_reassignment();

DROP TRIGGER IF EXISTS trg_no_xtenant_shared_docs ON public.shared_documents;
CREATE TRIGGER trg_no_xtenant_shared_docs
  BEFORE UPDATE ON public.shared_documents
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.prevent_cross_tenant_reassignment();

DROP TRIGGER IF EXISTS trg_no_xtenant_risks ON public.risk_register_items;
CREATE TRIGGER trg_no_xtenant_risks
  BEFORE UPDATE ON public.risk_register_items
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.prevent_cross_tenant_reassignment();

-- RLS on all 7 tables
ALTER TABLE public.workflow_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workflow_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_governance_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_sync_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS workflow_events_tenant_scoped ON public.workflow_events;
CREATE POLICY workflow_events_tenant_scoped ON public.workflow_events FOR ALL TO authenticated
  USING (grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id))
  WITH CHECK (grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id));

DROP POLICY IF EXISTS workflow_tasks_tenant_scoped ON public.workflow_tasks;
CREATE POLICY workflow_tasks_tenant_scoped ON public.workflow_tasks FOR ALL TO authenticated
  USING (grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id))
  WITH CHECK (grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id));

DROP POLICY IF EXISTS notifications_tenant_scoped ON public.notifications;
CREATE POLICY notifications_tenant_scoped ON public.notifications FOR ALL TO authenticated
  USING (
    grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id)
    OR recipient_user_id = grimsky_internal.current_user_profile_id()
  )
  WITH CHECK (grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id));

DROP POLICY IF EXISTS platform_audit_events_select ON public.platform_audit_events;
CREATE POLICY platform_audit_events_select ON public.platform_audit_events FOR SELECT TO authenticated
  USING (
    grimsky_internal.is_platform_admin()
    OR (organization_id IS NOT NULL AND grimsky_internal.has_org_permission(organization_id, 'audit_logs.read'))
  );

DROP POLICY IF EXISTS data_gov_profiles_scoped ON public.data_governance_profiles;
CREATE POLICY data_gov_profiles_scoped ON public.data_governance_profiles FOR ALL TO authenticated
  USING (grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id) OR grimsky_internal.is_platform_admin())
  WITH CHECK (
    grimsky_internal.current_session_has_mfa()
    AND (grimsky_internal.has_org_permission(organization_id, 'organization.update') OR grimsky_internal.is_platform_admin())
  );

DROP POLICY IF EXISTS external_integrations_scoped ON public.external_integrations;
CREATE POLICY external_integrations_scoped ON public.external_integrations FOR ALL TO authenticated
  USING (
    (organization_id IS NULL AND grimsky_internal.is_platform_admin())
    OR (organization_id IS NOT NULL AND grimsky_internal.has_org_permission(organization_id, 'organization.update'))
  )
  WITH CHECK (
    grimsky_internal.current_session_has_mfa()
    AND (
      (organization_id IS NULL AND grimsky_internal.is_platform_admin())
      OR (organization_id IS NOT NULL AND grimsky_internal.has_org_permission(organization_id, 'organization.update'))
    )
  );

DROP POLICY IF EXISTS integration_sync_runs_select ON public.integration_sync_runs;
CREATE POLICY integration_sync_runs_select ON public.integration_sync_runs FOR SELECT TO authenticated
  USING (
    (organization_id IS NULL AND grimsky_internal.is_platform_admin())
    OR (organization_id IS NOT NULL AND grimsky_internal.is_client_or_assigned_advisor_for_org(organization_id))
  );

INSERT INTO public.grimsky_schema_migrations (version, name, checksum_notes)
VALUES (
  '20261209090000',
  '006_workflows_notifications_integrations_and_governance',
  '7 tables for idempotent workflow events, tasks, redacted notifications, append-only audit logs, data governance, vault-backed integrations, and cross-tenant transfer protection triggers.'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
