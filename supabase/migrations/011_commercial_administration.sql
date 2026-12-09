-- =============================================================================
-- Grimsky Readiness — Migration 011: Commercial Administration & Entitlements
-- =============================================================================
-- Non-destructive, idempotent PostgreSQL migration compatible with Supabase.
-- Persists billing invoices and per-module entitlement licenses across the
-- 5-module suite (Assess, Risk, Govern, Assurance, Trust).
-- Immediate RLS enabled and anonymous access revoked on every table.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. billing_invoices (Subscription Billing Ledger)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.billing_invoices (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id     UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  invoice_number      VARCHAR(80) NOT NULL UNIQUE,
  stripe_invoice_id   VARCHAR(255) UNIQUE,
  amount_cents        INTEGER NOT NULL CHECK (amount_cents >= 0),
  currency            VARCHAR(8) NOT NULL DEFAULT 'USD',
  status              VARCHAR(40) NOT NULL DEFAULT 'PAID',
  period_start        DATE NOT NULL,
  period_end          DATE NOT NULL,
  invoice_pdf_url     TEXT,
  paid_at             TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_billing_invoices_org ON public.billing_invoices (organization_id, created_at DESC);

ALTER TABLE public.billing_invoices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.billing_invoices FROM anon;

-- -----------------------------------------------------------------------------
-- 2. organization_entitlements (Per-Module Licensing & Quota Controls)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organization_entitlements (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id     UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  module_id           public.product_module_id NOT NULL,
  is_enabled          BOOLEAN NOT NULL DEFAULT TRUE,
  seat_limit          INTEGER,
  storage_limit_gb    INTEGER NOT NULL DEFAULT 25,
  feature_flags       JSONB NOT NULL DEFAULT '{}'::jsonb,
  effective_from      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  effective_until     TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, module_id)
);

CREATE INDEX IF NOT EXISTS idx_org_entitlements_org ON public.organization_entitlements (organization_id);

ALTER TABLE public.organization_entitlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organization_entitlements FROM anon;

DROP TRIGGER IF EXISTS trg_org_entitlements_updated_at ON public.organization_entitlements;
CREATE TRIGGER trg_org_entitlements_updated_at
  BEFORE UPDATE ON public.organization_entitlements
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES ('011', '011_commercial_administration.sql', 'Commercial billing invoices and 5-module organization entitlements', 'v1.0.0')
ON CONFLICT (version) DO NOTHING;
