-- ==============================================================================
-- GRIMSKY READINESS — Migration 001b: Invitations, Access Requests & Auth Events
-- Founder & Lead Architect: Caroline Ikiriinya
--
-- Coordinated companion to:
--   20261209024800_001_organizational_identity.sql
--
-- IMPORTANT: Execute Migration 001 FIRST, then execute this Migration 001b in
-- the Supabase SQL Editor. Do NOT auto-execute without administrator review.
--
-- Establishes:
--   1. public.user_invitations
--      Persistent, auditable invitation store strictly separate from active
--      organization_memberships and advisor_assignments, including email
--      delivery state, retry counts, and error tracking.
--   2. public.access_requests
--      Isolated prospective client onboarding intake table (never auto-creates
--      tenants, organizations, auth accounts, or memberships).
--   3. public.auth_security_events
--      Append-only authentication & authorization security log (zero passwords,
--      bearer tokens, or recovery secrets).
--   4. public.accept_user_invitation(p_invitation_id UUID)
--      Transactional, email-verified invitation redemption supporting both
--      first-time activation and existing multi-org user linking without
--      duplicate auth accounts, enforcing organization lifecycle checks and
--      canonical advisor_assignments(client_id, organization_id, tenant_id).
-- ==============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 0. SEED IAM PERMISSIONS REQUIRED BY MIGRATION 001b RLS POLICIES
-- -----------------------------------------------------------------------------
INSERT INTO public.permissions (code, resource, action, description)
VALUES
  ('invitation.manage', 'invitation', 'manage', 'Issue, view, retry, and revoke organization user invitations'),
  ('audit_logs.read',   'audit_log',  'read',   'Read organization-scoped security and compliance audit logs')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM public.roles r
JOIN public.permissions p ON (
  (r.code IN ('OWNER', 'ADMIN') AND p.code IN ('invitation.manage', 'audit_logs.read'))
  OR (r.code IN ('COMPLIANCE_MANAGER', 'ADVISOR') AND p.code = 'audit_logs.read')
)
WHERE r.tenant_id IS NULL
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 1. ENUM TYPES (IDEMPOTENT)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'invitation_status') THEN
    CREATE TYPE public.invitation_status AS ENUM (
      'PENDING',
      'ACCEPTED',
      'EXPIRED',
      'REVOKED'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'access_request_status') THEN
    CREATE TYPE public.access_request_status AS ENUM (
      'SUBMITTED',
      'UNDER_REVIEW',
      'APPROVED_FOR_INVITE',
      'DECLINED'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'auth_security_event_outcome') THEN
    CREATE TYPE public.auth_security_event_outcome AS ENUM (
      'SUCCESS',
      'BLOCKED',
      'PENDING'
    );
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 2. TABLE: public.user_invitations (SEPARATE FROM ACTIVE MEMBERSHIPS)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_invitations (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id                 UUID NOT NULL,
  organization_id           UUID NOT NULL,
  organizational_unit_id    UUID,
  target_email              VARCHAR(255) NOT NULL,
  proposed_role             public.membership_role NOT NULL,
  advisor_assignment_role   VARCHAR(40),
  scoped_engagement_id      UUID,
  allowed_frameworks        TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  auditor_access_expires_at TIMESTAMPTZ,
  invited_by_user_id        UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  accepted_by_user_id       UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  status                    public.invitation_status NOT NULL DEFAULT 'PENDING',
  delivery_status           VARCHAR(40) NOT NULL DEFAULT 'PENDING_DISPATCH',
  delivery_attempts         INTEGER NOT NULL DEFAULT 0,
  last_dispatched_at        TIMESTAMPTZ,
  last_delivery_error       TEXT,
  expires_at                TIMESTAMPTZ NOT NULL,
  accepted_at               TIMESTAMPTZ,
  revoked_at                TIMESTAMPTZ,
  revoked_by_user_id        UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT fk_user_invitations_org_tenant
    FOREIGN KEY (organization_id, tenant_id)
    REFERENCES public.organizations(id, tenant_id)
    ON DELETE CASCADE,
  CONSTRAINT fk_user_invitations_unit_same_org
    FOREIGN KEY (organizational_unit_id, organization_id)
    REFERENCES public.organizational_units(id, organization_id)
    ON DELETE RESTRICT,
  CONSTRAINT fk_user_invitations_scoped_engagement_same_org
    FOREIGN KEY (scoped_engagement_id, organization_id)
    REFERENCES public.client_engagements(id, organization_id)
    ON DELETE RESTRICT,
  CONSTRAINT chk_user_invitations_email_lowercase
    CHECK (target_email = LOWER(TRIM(target_email)) AND POSITION('@' IN target_email) > 1),
  CONSTRAINT chk_user_invitations_expiry_after_create
    CHECK (expires_at > created_at),
  CONSTRAINT chk_user_invitations_delivery_status
    CHECK (
      delivery_status IN (
        'PENDING_DISPATCH',
        'SENT_VIA_SUPABASE_AUTH',
        'EXISTING_USER_MANUAL_NOTIFICATION_REQUIRED',
        'DELIVERY_FAILED'
      )
    ),
  CONSTRAINT chk_user_invitations_delivery_attempts
    CHECK (delivery_attempts >= 0),
  CONSTRAINT chk_user_invitations_auditor_scope
    CHECK (
      (
        proposed_role = 'AUDITOR'
        AND scoped_engagement_id IS NOT NULL
        AND auditor_access_expires_at IS NOT NULL
        AND cardinality(allowed_frameworks) > 0
      )
      OR (
        proposed_role <> 'AUDITOR'
        AND scoped_engagement_id IS NULL
      )
    ),
  CONSTRAINT chk_user_invitations_status_timestamps
    CHECK (
      (status = 'PENDING' AND accepted_at IS NULL AND revoked_at IS NULL)
      OR (status = 'ACCEPTED' AND accepted_at IS NOT NULL AND accepted_by_user_id IS NOT NULL)
      OR (status = 'REVOKED' AND revoked_at IS NOT NULL)
      OR (status = 'EXPIRED' AND accepted_at IS NULL)
    )
);

-- Prevent duplicate active PENDING invitations for the same email + organization
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_invitations_pending_email_org
  ON public.user_invitations (organization_id, LOWER(target_email))
  WHERE status = 'PENDING';

CREATE INDEX IF NOT EXISTS idx_user_invitations_target_email_status
  ON public.user_invitations (LOWER(target_email), status);

CREATE INDEX IF NOT EXISTS idx_user_invitations_org_status
  ON public.user_invitations (organization_id, status, expires_at);

DROP TRIGGER IF EXISTS trg_user_invitations_updated_at ON public.user_invitations;
CREATE TRIGGER trg_user_invitations_updated_at
  BEFORE UPDATE ON public.user_invitations
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. TABLE: public.access_requests (PROSPECTIVE CLIENT INTAKE — ISOLATED)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.access_requests (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name           VARCHAR(120) NOT NULL,
  work_email          VARCHAR(255) NOT NULL,
  organization_name   VARCHAR(160) NOT NULL,
  industry            VARCHAR(100) NOT NULL,
  jurisdiction        VARCHAR(100) NOT NULL,
  target_frameworks   TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  notes               TEXT NOT NULL DEFAULT '',
  status              public.access_request_status NOT NULL DEFAULT 'SUBMITTED',
  reviewed_by_user_id UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  reviewed_at         TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_access_requests_email
    CHECK (work_email = LOWER(TRIM(work_email)) AND POSITION('@' IN work_email) > 1),
  CONSTRAINT chk_access_requests_frameworks_nonempty
    CHECK (cardinality(target_frameworks) >= 1)
);

CREATE INDEX IF NOT EXISTS idx_access_requests_status_created
  ON public.access_requests (status, created_at DESC);

DROP TRIGGER IF EXISTS trg_access_requests_updated_at ON public.access_requests;
CREATE TRIGGER trg_access_requests_updated_at
  BEFORE UPDATE ON public.access_requests
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. TABLE: public.auth_security_events (APPEND-ONLY SECURITY AUDIT LOG)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.auth_security_events (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type        VARCHAR(64) NOT NULL,
  actor_user_id     UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  actor_email       VARCHAR(255) NOT NULL,
  actor_role        VARCHAR(64) NOT NULL,
  tenant_id         UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  organization_id   UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  target_summary    VARCHAR(255) NOT NULL,
  outcome           public.auth_security_event_outcome NOT NULL,
  details           TEXT NOT NULL DEFAULT '',
  metadata          JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Guardrail against accidental credential storage in metadata JSON
  CONSTRAINT chk_auth_security_events_no_secrets
    CHECK (
      NOT (metadata ? 'password')
      AND NOT (metadata ? 'access_token')
      AND NOT (metadata ? 'refresh_token')
      AND NOT (metadata ? 'secret')
    )
);

CREATE INDEX IF NOT EXISTS idx_auth_security_events_org_created
  ON public.auth_security_events (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_auth_security_events_type_created
  ON public.auth_security_events (event_type, created_at DESC);

-- Enforce strict append-only immutability on auth_security_events
CREATE OR REPLACE FUNCTION grimsky_internal.prevent_auth_event_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'public.auth_security_events is append-only; UPDATE and DELETE are forbidden.'
    USING ERRCODE = '42501';
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.prevent_auth_event_mutation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_auth_security_events_immutable ON public.auth_security_events;
CREATE TRIGGER trg_auth_security_events_immutable
  BEFORE UPDATE OR DELETE ON public.auth_security_events
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.prevent_auth_event_mutation();

-- -----------------------------------------------------------------------------
-- 5. INVITATION GOVERNANCE VALIDATION TRIGGER
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION grimsky_internal.validate_user_invitation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, grimsky_internal
AS $$
DECLARE
  v_is_platform_admin BOOLEAN;
  v_caller_profile_id UUID;
BEGIN
  NEW.target_email := LOWER(TRIM(NEW.target_email));

  -- Trusted backend (service_role) or postgres admin bypasses user-session checks
  IF grimsky_internal.is_trusted_backend() THEN
    RETURN NEW;
  END IF;

  v_is_platform_admin := grimsky_internal.is_platform_admin();
  v_caller_profile_id := grimsky_internal.current_user_profile_id();

  IF v_caller_profile_id IS NULL THEN
    RAISE EXCEPTION 'Active user profile is required to manage invitations.'
      USING ERRCODE = '42501';
  END IF;

  -- Privileged invitation operations require AAL2 MFA on live sessions
  IF NOT grimsky_internal.current_session_has_mfa() THEN
    RAISE EXCEPTION 'MFA (AAL2) verification is required to manage invitations.'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- Authoritative actor binding: never trust client-supplied invited_by_user_id
    NEW.invited_by_user_id := v_caller_profile_id;

    IF NOT grimsky_internal.is_org_operational(NEW.organization_id) THEN
      RAISE EXCEPTION 'Cannot issue invitations for an inactive, suspended, or archived organization.'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.proposed_role = 'ADVISOR' AND NOT v_is_platform_admin THEN
      RAISE EXCEPTION 'Only Grimsky Platform Administrators may issue Grimsky Advisor invitations.'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.proposed_role = 'OWNER'
       AND NOT v_is_platform_admin
       AND NOT grimsky_internal.has_org_role(NEW.organization_id, ARRAY['OWNER']::public.membership_role[]) THEN
      RAISE EXCEPTION 'Only an active Organization Owner or Platform Administrator may invite an OWNER.'
        USING ERRCODE = '42501';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
       OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
       OR NEW.target_email IS DISTINCT FROM OLD.target_email
       OR NEW.proposed_role IS DISTINCT FROM OLD.proposed_role
       OR NEW.invited_by_user_id IS DISTINCT FROM OLD.invited_by_user_id THEN
      RAISE EXCEPTION 'Immutable invitation identity fields cannot be modified after creation.'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.status = 'REVOKED' AND OLD.status <> 'REVOKED' THEN
      NEW.revoked_by_user_id := v_caller_profile_id;
      NEW.revoked_at := COALESCE(NEW.revoked_at, NOW());
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION grimsky_internal.validate_user_invitation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_validate_user_invitation ON public.user_invitations;
CREATE TRIGGER trg_validate_user_invitation
  BEFORE INSERT OR UPDATE ON public.user_invitations
  FOR EACH ROW EXECUTE FUNCTION grimsky_internal.validate_user_invitation();

-- -----------------------------------------------------------------------------
-- 6. TRANSACTIONAL INVITATION REDEMPTION FUNCTION (EMAIL-BOUND & EXISTING-USER SAFE)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.accept_user_invitation(p_invitation_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, grimsky_internal
AS $$
DECLARE
  v_auth_uid        UUID := auth.uid();
  v_auth_email      TEXT;
  v_email_confirmed TIMESTAMPTZ;
  v_profile         public.user_profiles%ROWTYPE;
  v_inv             public.user_invitations%ROWTYPE;
  v_client_id       UUID;
  v_role_id         UUID;
  v_perspective     public.user_perspective_role;
  v_membership_id   UUID;
BEGIN
  IF v_auth_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to accept an invitation.'
      USING ERRCODE = '42501';
  END IF;

  -- Verify authoritative email and confirmation status directly from auth.users
  SELECT LOWER(TRIM(u.email)), u.email_confirmed_at
    INTO v_auth_email, v_email_confirmed
    FROM auth.users u
   WHERE u.id = v_auth_uid;

  IF v_auth_email IS NULL OR v_email_confirmed IS NULL THEN
    RAISE EXCEPTION 'Verified email address is required before accepting an organization invitation.'
      USING ERRCODE = '42501';
  END IF;

  -- Lock invitation row to prevent race conditions or duplicate reuse
  SELECT *
    INTO v_inv
    FROM public.user_invitations
   WHERE id = p_invitation_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation record not found.'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_inv.status = 'REVOKED' THEN
    RAISE EXCEPTION 'This invitation has been revoked by an administrator.'
      USING ERRCODE = '42501';
  END IF;

  IF v_inv.status = 'ACCEPTED' THEN
    RAISE EXCEPTION 'This invitation has already been accepted and cannot be reused.'
      USING ERRCODE = '22023';
  END IF;

  IF v_inv.status = 'EXPIRED' OR v_inv.expires_at < NOW() THEN
    UPDATE public.user_invitations
       SET status = 'EXPIRED'
     WHERE id = v_inv.id AND status = 'PENDING';
    RAISE EXCEPTION 'This invitation has expired. Request a new invitation from your administrator.'
      USING ERRCODE = '22023';
  END IF;

  -- Enforce operational organization lifecycle before redemption
  IF NOT grimsky_internal.is_org_operational(v_inv.organization_id) THEN
    RAISE EXCEPTION 'Target organization is not currently operational and cannot accept invitations.'
      USING ERRCODE = '42501';
  END IF;

  -- Strict email binding: invitation can ONLY be accepted by the matching verified email
  IF LOWER(TRIM(v_inv.target_email)) <> v_auth_email THEN
    RAISE EXCEPTION 'Authenticated email (%) does not match invitation recipient (%).',
      v_auth_email, v_inv.target_email
      USING ERRCODE = '42501';
  END IF;

  -- Load caller profile linked to auth.uid()
  SELECT *
    INTO v_profile
    FROM public.user_profiles
   WHERE auth_user_id = v_auth_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not synchronized for authenticated user.'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_profile.account_status <> 'ACTIVE' THEN
    RAISE EXCEPTION 'Suspended or deactivated accounts cannot accept invitations.'
      USING ERRCODE = '42501';
  END IF;

  -- Route ADVISOR invitations into advisor_assignments (never organization_memberships)
  IF v_inv.proposed_role = 'ADVISOR' THEN
    IF NOT v_profile.is_grimsky_advisor THEN
      RAISE EXCEPTION 'Account is not registered as an approved Grimsky Advisor.'
        USING ERRCODE = '42501';
    END IF;

    -- Resolve authoritative client_id required by fk_advisor_assignments_org_client_tenant
    SELECT o.client_id
      INTO v_client_id
      FROM public.organizations o
     WHERE o.id = v_inv.organization_id
       AND o.tenant_id = v_inv.tenant_id;

    IF v_client_id IS NULL THEN
      RAISE EXCEPTION 'Target organization client hierarchy could not be resolved for advisor assignment.'
        USING ERRCODE = 'P0002';
    END IF;

    INSERT INTO public.advisor_assignments (
      tenant_id,
      client_id,
      organization_id,
      advisor_user_id,
      assignment_role,
      status,
      assigned_by_user_id,
      revoked_at
    )
    VALUES (
      v_inv.tenant_id,
      v_client_id,
      v_inv.organization_id,
      v_profile.id,
      COALESCE(v_inv.advisor_assignment_role, 'SUPPORTING_ADVISOR'),
      'ACTIVE',
      v_inv.invited_by_user_id,
      NULL
    )
    ON CONFLICT (organization_id, advisor_user_id)
    DO UPDATE SET
      client_id = EXCLUDED.client_id,
      assignment_role = EXCLUDED.assignment_role,
      status = 'ACTIVE',
      revoked_at = NULL,
      updated_at = NOW();
  ELSE
    -- Resolve canonical role_id from public.roles
    SELECT r.id INTO v_role_id
      FROM public.roles r
     WHERE r.code = v_inv.proposed_role::TEXT
       AND r.is_system_role = TRUE
       AND r.tenant_id IS NULL
     LIMIT 1;

    IF v_role_id IS NULL THEN
      RAISE EXCEPTION 'Canonical system role % not found in public.roles.', v_inv.proposed_role
        USING ERRCODE = 'P0002';
    END IF;

    v_perspective := CASE
      WHEN v_inv.proposed_role IN ('OWNER', 'ADMIN', 'COMPLIANCE_MANAGER') THEN 'CLIENT'::public.user_perspective_role
      WHEN v_inv.proposed_role = 'AUDITOR' THEN 'AUDITOR'::public.user_perspective_role
      ELSE 'STAFF'::public.user_perspective_role
    END;

    -- Supports existing users joining additional organizations without duplicate auth accounts
    INSERT INTO public.organization_memberships (
      tenant_id,
      organization_id,
      user_profile_id,
      organizational_unit_id,
      role_id,
      role,
      perspective,
      status,
      invited_by_user_id,
      joined_at,
      scoped_engagement_id,
      allowed_frameworks,
      approved_evidence_only,
      access_expires_at,
      revoked_at
    )
    VALUES (
      v_inv.tenant_id,
      v_inv.organization_id,
      v_profile.id,
      v_inv.organizational_unit_id,
      v_role_id,
      v_inv.proposed_role,
      v_perspective,
      'ACTIVE',
      v_inv.invited_by_user_id,
      NOW(),
      v_inv.scoped_engagement_id,
      CASE WHEN v_inv.proposed_role = 'AUDITOR' THEN v_inv.allowed_frameworks ELSE ARRAY[]::TEXT[] END,
      TRUE,
      v_inv.auditor_access_expires_at,
      NULL
    )
    ON CONFLICT (organization_id, user_profile_id)
    DO UPDATE SET
      role_id = EXCLUDED.role_id,
      role = EXCLUDED.role,
      perspective = EXCLUDED.perspective,
      status = 'ACTIVE',
      revoked_at = NULL,
      scoped_engagement_id = EXCLUDED.scoped_engagement_id,
      allowed_frameworks = EXCLUDED.allowed_frameworks,
      access_expires_at = EXCLUDED.access_expires_at,
      updated_at = NOW()
    RETURNING id INTO v_membership_id;
  END IF;

  -- Mark invitation consumed
  UPDATE public.user_invitations
     SET status = 'ACCEPTED',
         accepted_at = NOW(),
         accepted_by_user_id = v_profile.id
   WHERE id = v_inv.id;

  -- Append security audit event
  INSERT INTO public.auth_security_events (
    event_type,
    actor_user_id,
    actor_email,
    actor_role,
    tenant_id,
    organization_id,
    target_summary,
    outcome,
    details
  )
  VALUES (
    'MEMBERSHIP_CREATED',
    v_profile.id,
    v_auth_email,
    v_inv.proposed_role::TEXT,
    v_inv.tenant_id,
    v_inv.organization_id,
    'Invitation accepted for organization ' || v_inv.organization_id::TEXT,
    'SUCCESS',
    'Verified email matched pending invitation and provisioned authorized membership.'
  );

  RETURN jsonb_build_object(
    'accepted', TRUE,
    'invitation_id', v_inv.id,
    'organization_id', v_inv.organization_id,
    'role', v_inv.proposed_role,
    'membership_id', v_membership_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.accept_user_invitation(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_user_invitation(UUID) TO authenticated;

-- -----------------------------------------------------------------------------
-- 7. ROW-LEVEL SECURITY (RLS) POLICIES ON ALL NEW TABLES
-- -----------------------------------------------------------------------------
ALTER TABLE public.user_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_invitations FORCE ROW LEVEL SECURITY;

ALTER TABLE public.access_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.access_requests FORCE ROW LEVEL SECURITY;

ALTER TABLE public.auth_security_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_security_events FORCE ROW LEVEL SECURITY;

-- user_invitations policies (granular per operation)
DROP POLICY IF EXISTS user_invitations_select_authorized ON public.user_invitations;
CREATE POLICY user_invitations_select_authorized
  ON public.user_invitations
  FOR SELECT
  TO authenticated
  USING (
    grimsky_internal.is_platform_admin()
    OR grimsky_internal.has_org_permission(organization_id, 'invitation.manage', FALSE)
    OR LOWER(target_email) = LOWER(COALESCE((auth.jwt() ->> 'email'), ''))
  );

DROP POLICY IF EXISTS user_invitations_insert_authorized ON public.user_invitations;
CREATE POLICY user_invitations_insert_authorized
  ON public.user_invitations
  FOR INSERT
  TO authenticated
  WITH CHECK (
    grimsky_internal.current_session_has_mfa()
    AND (
      grimsky_internal.is_platform_admin()
      OR grimsky_internal.has_org_permission(organization_id, 'invitation.manage', TRUE)
    )
  );

DROP POLICY IF EXISTS user_invitations_update_authorized ON public.user_invitations;
CREATE POLICY user_invitations_update_authorized
  ON public.user_invitations
  FOR UPDATE
  TO authenticated
  USING (
    grimsky_internal.current_session_has_mfa()
    AND (
      grimsky_internal.is_platform_admin()
      OR grimsky_internal.has_org_permission(organization_id, 'invitation.manage', TRUE)
    )
  )
  WITH CHECK (
    grimsky_internal.current_session_has_mfa()
    AND (
      grimsky_internal.is_platform_admin()
      OR grimsky_internal.has_org_permission(organization_id, 'invitation.manage', TRUE)
    )
  );

REVOKE DELETE ON public.user_invitations FROM authenticated, anon;

-- access_requests policies (Platform Admin read/review only; public inserts via backend API)
DROP POLICY IF EXISTS access_requests_select_platform_admin ON public.access_requests;
CREATE POLICY access_requests_select_platform_admin
  ON public.access_requests
  FOR SELECT
  TO authenticated
  USING (
    grimsky_internal.is_platform_admin()
    AND grimsky_internal.current_session_has_mfa()
  );

DROP POLICY IF EXISTS access_requests_update_platform_admin ON public.access_requests;
CREATE POLICY access_requests_update_platform_admin
  ON public.access_requests
  FOR UPDATE
  TO authenticated
  USING (
    grimsky_internal.is_platform_admin()
    AND grimsky_internal.current_session_has_mfa()
  )
  WITH CHECK (
    grimsky_internal.is_platform_admin()
    AND grimsky_internal.current_session_has_mfa()
  );

REVOKE DELETE ON public.access_requests FROM authenticated, anon;

-- auth_security_events policies (append-only; Platform Admin or authorized org reader)
DROP POLICY IF EXISTS auth_security_events_select_authorized ON public.auth_security_events;
CREATE POLICY auth_security_events_select_authorized
  ON public.auth_security_events
  FOR SELECT
  TO authenticated
  USING (
    grimsky_internal.is_platform_admin()
    OR (
      organization_id IS NOT NULL
      AND grimsky_internal.has_org_permission(organization_id, 'audit_logs.read', FALSE)
    )
  );

-- Direct client inserts/updates/deletes blocked; writes occur via SECURITY DEFINER functions or trusted backend
REVOKE INSERT, UPDATE, DELETE ON public.auth_security_events FROM authenticated, anon;

-- -----------------------------------------------------------------------------
-- 8. RECORD MIGRATION 001b IN APPEND-ONLY LEDGER (MATCHING MIGRATION 001 SCHEMA)
-- -----------------------------------------------------------------------------
INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES (
  '001b',
  '20261209033000_001b_invitations_access_requests_and_auth_events.sql',
  'Persistent invitations with delivery/retry tracking, isolated prospective client access requests, append-only auth security events, IAM permissions, and transactional email-bound invitation acceptance.',
  'v1.0.0-hardened'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
