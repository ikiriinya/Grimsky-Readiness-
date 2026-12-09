-- =============================================================================
-- Grimsky Readiness — Migration 001: Organizational Identity & Schema Ledger
-- =============================================================================
-- Non-destructive, idempotent PostgreSQL migration compatible with Supabase.
-- Establishes extensions, billing enums, migration ledger, and core tenant root
-- (`organizations`) with immediate restrictive Row-Level Security.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
  CREATE TYPE public.subscription_tier AS ENUM (
    'STARTER',
    'GROWTH',
    'ENTERPRISE',
    'ADVISORY_PARTNER'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.billing_cycle AS ENUM (
    'MONTHLY',
    'ANNUAL'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 1. grimsky_schema_migrations (Version-Controlled Migration Ledger)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.grimsky_schema_migrations (
  version          VARCHAR(64) PRIMARY KEY,
  filename         VARCHAR(255) NOT NULL UNIQUE,
  description      TEXT NOT NULL,
  schema_release   VARCHAR(32) NOT NULL DEFAULT 'v1.0.0',
  applied_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.grimsky_schema_migrations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.grimsky_schema_migrations FROM anon;

-- -----------------------------------------------------------------------------
-- 2. organizations (Multi-Tenant Root Entity)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organizations (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                     VARCHAR(255) NOT NULL,
  slug                     VARCHAR(120) NOT NULL UNIQUE,
  industry                 VARCHAR(120) NOT NULL DEFAULT 'Financial Services',
  jurisdiction             VARCHAR(120) NOT NULL DEFAULT 'Global',
  employee_count           INTEGER,
  primary_domain           VARCHAR(255),
  logo_url                 TEXT,
  subscription_tier        public.subscription_tier NOT NULL DEFAULT 'GROWTH',
  billing_cycle            public.billing_cycle NOT NULL DEFAULT 'ANNUAL',
  stripe_customer_id       VARCHAR(255) UNIQUE,
  stripe_subscription_id   VARCHAR(255) UNIQUE,
  subscription_status      VARCHAR(64) NOT NULL DEFAULT 'ACTIVE',
  trial_ends_at            TIMESTAMPTZ,
  readiness_score_cached   NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  is_active                BOOLEAN NOT NULL DEFAULT TRUE,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_organizations_slug ON public.organizations (slug);
CREATE INDEX IF NOT EXISTS idx_organizations_tier ON public.organizations (subscription_tier);

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organizations FROM anon;

-- Shared updated_at trigger function (security invoker, locked search_path)
CREATE OR REPLACE FUNCTION public.grimsky_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_organizations_updated_at ON public.organizations;
CREATE TRIGGER trg_organizations_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES ('001', '001_organizational_identity.sql', 'Extensions, billing enums, schema migration ledger, and organizations tenant root', 'v1.0.0')
ON CONFLICT (version) DO NOTHING;
