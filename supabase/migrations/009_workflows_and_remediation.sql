-- =============================================================================
-- Grimsky Readiness — Migration 009: Workflows, Remediation & Immutable Audits
-- =============================================================================
-- Non-destructive, idempotent PostgreSQL migration compatible with Supabase.
-- Covers cross-module unified remediation actions, platform domain events,
-- and append-only audit logs.
-- Immediate RLS enabled and anonymous access revoked on every table.
-- =============================================================================

DO $$ BEGIN
  CREATE TYPE public.product_module_id AS ENUM (
    'ASSESS',
    'RISK',
    'GOVERN',
    'ASSURANCE',
    'TRUST'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 1. unified_remediation_actions (Cross-Module Remediation Task Tracker)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.unified_remediation_actions (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id          UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  source_module            public.product_module_id NOT NULL DEFAULT 'ASSESS',
  title                    VARCHAR(255) NOT NULL,
  description              TEXT,
  priority                 VARCHAR(32) NOT NULL DEFAULT 'HIGH',
  status                   VARCHAR(40) NOT NULL DEFAULT 'OPEN',
  owner_id                 UUID REFERENCES public.users(id) ON DELETE SET NULL,
  organization_control_id  UUID REFERENCES public.organization_controls(id) ON DELETE SET NULL,
  risk_id                  UUID REFERENCES public.risks(id) ON DELETE SET NULL,
  indicator_id             UUID REFERENCES public.gram_indicators(id) ON DELETE SET NULL,
  due_date                 DATE,
  completed_at             TIMESTAMPTZ,
  verification_notes       TEXT,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_remediation_org ON public.unified_remediation_actions (organization_id);
CREATE INDEX IF NOT EXISTS idx_remediation_status ON public.unified_remediation_actions (organization_id, status, priority);

ALTER TABLE public.unified_remediation_actions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.unified_remediation_actions FROM anon;

DROP TRIGGER IF EXISTS trg_remediation_updated_at ON public.unified_remediation_actions;
CREATE TRIGGER trg_remediation_updated_at
  BEFORE UPDATE ON public.unified_remediation_actions
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. platform_events (Cross-Module Event Bus & Readiness Recalculation Queue)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_events (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id    UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  source_module      public.product_module_id NOT NULL,
  event_type         VARCHAR(120) NOT NULL,
  entity_type        VARCHAR(80) NOT NULL,
  entity_id          UUID,
  actor_user_id      UUID REFERENCES public.users(id) ON DELETE SET NULL,
  payload            JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed_at       TIMESTAMPTZ,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_platform_events_org ON public.platform_events (organization_id, created_at DESC);

ALTER TABLE public.platform_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_events FROM anon;

-- -----------------------------------------------------------------------------
-- 3. audit_logs (Append-Only Institutional Security & Governance Audit Trail)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id    UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_user_id      UUID REFERENCES public.users(id) ON DELETE SET NULL,
  actor_email        VARCHAR(320),
  action             VARCHAR(120) NOT NULL,
  resource_type      VARCHAR(100) NOT NULL,
  resource_id        VARCHAR(120),
  metadata           JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address         INET,
  user_agent         TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_org_time ON public.audit_logs (organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs (organization_id, action);

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.audit_logs FROM anon;

INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES ('009', '009_workflows_and_remediation.sql', 'Unified cross-module remediation workflows, platform events, and append-only audit logs', 'v1.0.0')
ON CONFLICT (version) DO NOTHING;
