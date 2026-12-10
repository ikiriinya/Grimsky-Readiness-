-- ==============================================================================
-- GRIMSKY READINESS — Migration 006: Idempotent Workflows, Redacted Notifications,
-- Append-Only Audit Logs, Data Governance, External Integrations & Tenant Guards
-- Founder & Lead Architect: Caroline Ikiriinya
--
-- Execution Order: 8th & Final Base Schema Migration (AFTER 001–005).
-- Supersedes archived legacy drafts 009_workflows_and_remediation.sql,
-- 011_commercial_administration.sql, and 012_security_and_access_policies.sql.
-- Do NOT execute remotely without administrator review.
--
-- Scope (7 Core Operational & Security Tables):
--   1. public.workflow_events (Idempotency-Key Enforced)
--   2. public.workflow_tasks (Cross-Module Remediation Actions & Composite FK)
--   3. public.notifications (Confidential-Safe Redacted Summaries)
--   4. public.platform_audit_events (Strictly Append-Only)
--   5. public.data_governance_profiles (Actual vs Requested Region + Legal Hold)
--   6. public.external_integrations (Vault Credential Ref Only — Zero Raw Secrets)
--   7. public.integration_sync_runs (Sync History, Retries & Cross-Tenant Guard)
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

  CONSTRAINT uq_workflow_events_id_org_tenant UNIQUE (id, organization_id, tenant_id),
  CONSTRAINT uq_workflow_event_idempotency UNIQUE (organization_id, idempotency_key),
  CONSTRAINT fk_workflow_events_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

-- 2. Cross-Module Remediation & Workflow Tasks (Composite Cross-Tenant FK)
CREATE TABLE IF NOT EXISTS public.workflow_tasks (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                UUID NOT NULL,
  organization_id          UUID NOT NULL,
  source_event_id          UUID,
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
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE,
  CONSTRAINT fk_workflow_tasks_event_same_tenant
    FOREIGN KEY (source_event_id, organization_id, tenant_id)
    REFERENCES public.workflow_events(id, organization_id, tenant_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_workflow_tasks_org_status ON public.workflow_tasks (organization_id, status, due_at);

DROP TRIGGER IF EXISTS trg_workflow_tasks_updated_at ON public.workflow_tasks;
CREATE TRIGGER trg_workflow_tasks_updated_at
  BEFORE UPDATE ON public.workflow_tasks
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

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
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'AUDIT_LOG_IMMUTABLE: platform_audit_events is strictly append-only.';
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.block_platform_audit_mutation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_block_platform_audit_mutation ON public.platform_audit_events;
CREATE TRIGGER trg_block_platform_audit_mutation
  BEFORE UPDATE OR DELETE ON public.platform_audit_events
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.block_platform_audit_mutation();

REVOKE INSERT, UPDATE, DELETE ON public.platform_audit_events FROM authenticated, anon;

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

DROP TRIGGER IF EXISTS trg_data_governance_profiles_updated_at ON public.data_governance_profiles;
CREATE TRIGGER trg_data_governance_profiles_updated_at
  BEFORE UPDATE ON public.data_governance_profiles
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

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

  CONSTRAINT chk_ext_int_scope_consistency
    CHECK (
      (organization_id IS NULL AND tenant_id IS NULL)
      OR (organization_id IS NOT NULL AND tenant_id IS NOT NULL)
    ),
  CONSTRAINT fk_ext_int_org_tenant
    FOREIGN KEY (organization_id, tenant_id) REFERENCES public.organizations(id, tenant_id) ON DELETE CASCADE
);

DROP TRIGGER IF EXISTS trg_external_integrations_updated_at ON public.external_integrations;
CREATE TRIGGER trg_external_integrations_updated_at
  BEFORE UPDATE ON public.external_integrations
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- 7. Integration Sync History & Retry Telemetry (Cross-Tenant Consistency Guard)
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

CREATE OR REPLACE FUNCTION grimsky_internal.guard_integration_sync_tenant_match()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_parent_org UUID;
  v_parent_tenant UUID;
BEGIN
  SELECT organization_id, tenant_id
    INTO v_parent_org, v_parent_tenant
    FROM public.external_integrations
   WHERE id = NEW.integration_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parent external_integrations row not found.';
  END IF;

  IF NEW.organization_id IS DISTINCT FROM v_parent_org OR NEW.tenant_id IS DISTINCT FROM v_parent_tenant THEN
    RAISE EXCEPTION 'CROSS_TENANT_INTEGRITY_VIOLATION: integration_sync_runs scope must match parent external_integrations.';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.guard_integration_sync_tenant_match() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_guard_integration_sync_tenant_match ON public.integration_sync_runs;
CREATE TRIGGER trg_guard_integration_sync_tenant_match
  BEFORE INSERT OR UPDATE ON public.integration_sync_runs
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.guard_integration_sync_tenant_match();

-- -----------------------------------------------------------------------------
-- CROSS-TENANT TRANSFER PROTECTION TRIGGER ACROSS ALL MUTABLE TENANT TABLES
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION grimsky_internal.prevent_cross_tenant_reassignment()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id OR NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
    RAISE EXCEPTION 'CROSS_TENANT_TRANSFER_FORBIDDEN: Ordinary record updates cannot transfer entities between unrelated tenants or organizations.';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.prevent_cross_tenant_reassignment() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'organization_controls',
    'organization_control_obligation_mappings',
    'assessment_instances',
    'assessment_scope_controls',
    'assessment_indicator_evaluations',
    'assessment_readiness_gates',
    'shared_documents',
    'control_evidence_links',
    'risk_register_items',
    'third_party_vendors',
    'governance_policies',
    'policy_versions',
    'workforce_members',
    'workforce_training_records',
    'trust_profiles',
    'trust_disclosures',
    'trust_due_diligence_requests',
    'workflow_events',
    'workflow_tasks',
    'notifications',
    'data_governance_profiles',
    'external_integrations'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_no_xtenant_%I ON public.%I;', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_no_xtenant_%I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION grimsky_internal.prevent_cross_tenant_reassignment();',
      t, t
    );
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- GRANULAR OPERATION-SPECIFIC RLS ON ALL 7 TABLES
-- -----------------------------------------------------------------------------
ALTER TABLE public.workflow_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workflow_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.workflow_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workflow_tasks FORCE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications FORCE ROW LEVEL SECURITY;
ALTER TABLE public.platform_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_audit_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.data_governance_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_governance_profiles FORCE ROW LEVEL SECURITY;
ALTER TABLE public.external_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_integrations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.integration_sync_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_sync_runs FORCE ROW LEVEL SECURITY;

-- 1. workflow_events
DROP POLICY IF EXISTS workflow_events_tenant_scoped ON public.workflow_events;
CREATE POLICY workflow_events_select ON public.workflow_events FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'workflows.read', FALSE));
CREATE POLICY workflow_events_insert ON public.workflow_events FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'workflows.manage', TRUE));

-- 2. workflow_tasks
DROP POLICY IF EXISTS workflow_tasks_tenant_scoped ON public.workflow_tasks;
CREATE POLICY workflow_tasks_select ON public.workflow_tasks FOR SELECT TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'workflows.read', FALSE));
CREATE POLICY workflow_tasks_insert ON public.workflow_tasks FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'workflows.manage', TRUE));
CREATE POLICY workflow_tasks_update ON public.workflow_tasks FOR UPDATE TO authenticated
  USING (grimsky_internal.has_org_permission(organization_id, 'workflows.manage', TRUE))
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'workflows.manage', TRUE));

-- 3. notifications (Users may read/mark-read own notifications; workflow managers may create org notifications)
DROP POLICY IF EXISTS notifications_tenant_scoped ON public.notifications;
CREATE POLICY notifications_select ON public.notifications FOR SELECT TO authenticated
  USING (
    recipient_user_id = grimsky_internal.current_user_profile_id()
    OR grimsky_internal.has_org_permission(organization_id, 'workflows.read', FALSE)
  );
CREATE POLICY notifications_insert ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (grimsky_internal.has_org_permission(organization_id, 'workflows.manage', TRUE));
CREATE POLICY notifications_update ON public.notifications FOR UPDATE TO authenticated
  USING (
    recipient_user_id = grimsky_internal.current_user_profile_id()
    OR grimsky_internal.has_org_permission(organization_id, 'workflows.manage', TRUE)
  )
  WITH CHECK (
    recipient_user_id = grimsky_internal.current_user_profile_id()
    OR grimsky_internal.has_org_permission(organization_id, 'workflows.manage', TRUE)
  );

-- 4. platform_audit_events (Append-only; SELECT only for Platform Admin or org audit_logs.read)
DROP POLICY IF EXISTS platform_audit_events_select ON public.platform_audit_events;
CREATE POLICY platform_audit_events_select ON public.platform_audit_events FOR SELECT TO authenticated
  USING (
    grimsky_internal.is_platform_admin()
    OR (organization_id IS NOT NULL AND grimsky_internal.has_org_permission(organization_id, 'audit_logs.read', FALSE))
  );

-- 5. data_governance_profiles
DROP POLICY IF EXISTS data_gov_profiles_scoped ON public.data_governance_profiles;
CREATE POLICY data_gov_profiles_select ON public.data_governance_profiles FOR SELECT TO authenticated
  USING (
    grimsky_internal.has_org_permission(organization_id, 'organization.read', FALSE)
    OR grimsky_internal.is_platform_admin()
  );
CREATE POLICY data_gov_profiles_insert ON public.data_governance_profiles FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.current_session_has_mfa()
    AND (grimsky_internal.has_org_permission(organization_id, 'organization.update', TRUE) OR grimsky_internal.is_platform_admin())
  );
CREATE POLICY data_gov_profiles_update ON public.data_governance_profiles FOR UPDATE TO authenticated
  USING (
    grimsky_internal.current_session_has_mfa()
    AND (grimsky_internal.has_org_permission(organization_id, 'organization.update', TRUE) OR grimsky_internal.is_platform_admin())
  )
  WITH CHECK (
    grimsky_internal.current_session_has_mfa()
    AND (grimsky_internal.has_org_permission(organization_id, 'organization.update', TRUE) OR grimsky_internal.is_platform_admin())
  );

-- 6. external_integrations
DROP POLICY IF EXISTS external_integrations_scoped ON public.external_integrations;
CREATE POLICY external_integrations_select ON public.external_integrations FOR SELECT TO authenticated
  USING (
    (organization_id IS NULL AND grimsky_internal.is_platform_admin())
    OR (organization_id IS NOT NULL AND grimsky_internal.has_org_permission(organization_id, 'organization.read', FALSE))
  );
CREATE POLICY external_integrations_insert ON public.external_integrations FOR INSERT TO authenticated
  WITH CHECK (
    grimsky_internal.current_session_has_mfa()
    AND (
      (organization_id IS NULL AND grimsky_internal.is_platform_admin())
      OR (organization_id IS NOT NULL AND grimsky_internal.has_org_permission(organization_id, 'organization.update', TRUE))
    )
  );
CREATE POLICY external_integrations_update ON public.external_integrations FOR UPDATE TO authenticated
  USING (
    grimsky_internal.current_session_has_mfa()
    AND (
      (organization_id IS NULL AND grimsky_internal.is_platform_admin())
      OR (organization_id IS NOT NULL AND grimsky_internal.has_org_permission(organization_id, 'organization.update', TRUE))
    )
  )
  WITH CHECK (
    grimsky_internal.current_session_has_mfa()
    AND (
      (organization_id IS NULL AND grimsky_internal.is_platform_admin())
      OR (organization_id IS NOT NULL AND grimsky_internal.has_org_permission(organization_id, 'organization.update', TRUE))
    )
  );
CREATE POLICY external_integrations_delete ON public.external_integrations FOR DELETE TO authenticated
  USING (
    grimsky_internal.current_session_has_mfa()
    AND (
      (organization_id IS NULL AND grimsky_internal.is_platform_admin())
      OR (organization_id IS NOT NULL AND grimsky_internal.has_org_permission(organization_id, 'organization.update', TRUE))
    )
  );

-- 7. integration_sync_runs (Read-only for authenticated; written by trusted backend workers)
DROP POLICY IF EXISTS integration_sync_runs_select ON public.integration_sync_runs;
CREATE POLICY integration_sync_runs_select ON public.integration_sync_runs FOR SELECT TO authenticated
  USING (
    (organization_id IS NULL AND grimsky_internal.is_platform_admin())
    OR (organization_id IS NOT NULL AND grimsky_internal.has_org_permission(organization_id, 'organization.read', FALSE))
  );

REVOKE INSERT, UPDATE, DELETE ON public.integration_sync_runs FROM authenticated, anon;

INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES (
  '006',
  '20261209090000_006_workflows_notifications_integrations_and_governance.sql',
  '7 tables for idempotent workflow events, tasks, redacted notifications, append-only audit logs, data governance, vault-backed integrations, operation-specific RLS, and cross-tenant transfer protection triggers across all mutable tenant tables.',
  'v1.0.0-hardened'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
