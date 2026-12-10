-- =============================================================================
-- Grimsky Readiness — Migration 002: Authentication & Memberships
-- =============================================================================
-- Non-destructive, idempotent PostgreSQL migration compatible with Supabase.
-- Links Supabase Auth (`auth.users`) to Grimsky tenant users, RBAC memberships,
-- pending team invitations, and cross-tenant advisor assignments.
-- Immediate RLS enabled and anonymous access revoked on every table.
-- =============================================================================

DO $$ BEGIN
  CREATE TYPE public.membership_role AS ENUM (
    'OWNER',
    'ADMIN',
    'COMPLIANCE_MANAGER',
    'CONTRIBUTOR',
    'ADVISOR',
    'EXTERNAL_AUDITOR',
    'VIEWER'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.membership_status AS ENUM (
    'ACTIVE',
    'INVITED',
    'SUSPENDED',
    'REVOKED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 1. users (Maps auth.users.id -> Grimsky identity)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supabase_auth_id  UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  email             VARCHAR(320) NOT NULL UNIQUE,
  full_name         VARCHAR(255) NOT NULL,
  job_title         VARCHAR(150),
  avatar_url        TEXT,
  mfa_enabled       BOOLEAN NOT NULL DEFAULT FALSE,
  last_login_at     TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_supabase_auth_id ON public.users (supabase_auth_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users (email);

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.users FROM anon;

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. organization_members (Tenant Membership & Role-Based Access)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.organization_members (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id          UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role             public.membership_role NOT NULL DEFAULT 'CONTRIBUTOR',
  status           public.membership_status NOT NULL DEFAULT 'ACTIVE',
  department       VARCHAR(120),
  invited_by_id    UUID REFERENCES public.users(id) ON DELETE SET NULL,
  joined_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_org_members_org_id ON public.organization_members (organization_id);
CREATE INDEX IF NOT EXISTS idx_org_members_user_id ON public.organization_members (user_id);
CREATE INDEX IF NOT EXISTS idx_org_members_role_status ON public.organization_members (organization_id, role, status);

ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.organization_members FROM anon;

DROP TRIGGER IF EXISTS trg_org_members_updated_at ON public.organization_members;
CREATE TRIGGER trg_org_members_updated_at
  BEFORE UPDATE ON public.organization_members
  FOR EACH ROW EXECUTE FUNCTION public.grimsky_set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. team_invitations (Pending Email Invites with Expiry & Token Hash)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.team_invitations (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email            VARCHAR(320) NOT NULL,
  role             public.membership_role NOT NULL DEFAULT 'CONTRIBUTOR',
  token_hash       VARCHAR(128) NOT NULL UNIQUE,
  invited_by_id    UUID REFERENCES public.users(id) ON DELETE SET NULL,
  expires_at       TIMESTAMPTZ NOT NULL,
  accepted_at      TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_team_invitations_org_email ON public.team_invitations (organization_id, email);

ALTER TABLE public.team_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_invitations FROM anon;

-- -----------------------------------------------------------------------------
-- 4. advisor_client_assignments (Advisory Console Portfolio Scopes)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.advisor_client_assignments (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  advisor_user_id          UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  client_organization_id   UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  engagement_lead          BOOLEAN NOT NULL DEFAULT FALSE,
  scope_notes              TEXT,
  assigned_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at               TIMESTAMPTZ,
  UNIQUE (advisor_user_id, client_organization_id)
);

CREATE INDEX IF NOT EXISTS idx_advisor_assignments_advisor ON public.advisor_client_assignments (advisor_user_id);
CREATE INDEX IF NOT EXISTS idx_advisor_assignments_client ON public.advisor_client_assignments (client_organization_id);

ALTER TABLE public.advisor_client_assignments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.advisor_client_assignments FROM anon;

INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES ('002', '002_authentication_and_memberships.sql', 'Users linked to auth.users, tenant RBAC memberships, team invitations, and advisor assignments', 'v1.0.0')
ON CONFLICT (version) DO NOTHING;
