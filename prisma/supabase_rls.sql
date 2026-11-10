-- ==============================================================================
-- GRIMSKY READINESS — Supabase Row-Level Security (RLS) & Multi-Tenant Isolation
-- Founder & Lead Architect: Caroline Ikiriinya
-- Database: PostgreSQL 15+ / Supabase
-- Version: 7 (Expanded multi-role views, automated checks, tenant isolation,
--            billing & plan management, risk registry, and secure auditor portal)
-- ==============================================================================

-- 1. SECURITY HELPER FUNCTIONS
-- ------------------------------------------------------------------------------

-- Returns current authenticated Supabase user ID mapped to internal UUID
CREATE OR REPLACE FUNCTION public.auth_user_id()
RETURNS UUID AS $$
BEGIN
  RETURN COALESCE(
    auth.uid(),
    (current_setting('request.jwt.claims', true)::jsonb ->> 'sub')::uuid
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- Returns all active organization IDs for the current authenticated user
CREATE OR REPLACE FUNCTION public.get_user_org_ids()
RETURNS SETOF UUID AS $$
BEGIN
  RETURN QUERY
  SELECT organization_id
  FROM public.organization_members
  WHERE user_id = public.auth_user_id()
    AND status = 'ACTIVE';
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- Checks if the user holds one of the allowed roles within the target organization
CREATE OR REPLACE FUNCTION public.has_org_role(
  target_org_id UUID,
  allowed_roles TEXT[]
)
RETURNS BOOLEAN AS $$
DECLARE
  v_role TEXT;
BEGIN
  SELECT role::text INTO v_role
  FROM public.organization_members
  WHERE organization_id = target_org_id
    AND user_id = public.auth_user_id()
    AND status = 'ACTIVE'
  LIMIT 1;

  IF v_role IS NOT NULL AND v_role = ANY(allowed_roles) THEN
    RETURN TRUE;
  END IF;

  RETURN FALSE;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- Validates external auditor share token (/api/v1/auditor-share/{token})
CREATE OR REPLACE FUNCTION public.verify_audit_share_token(
  token_hash_param TEXT,
  target_org_id UUID
)
RETURNS BOOLEAN AS $$
DECLARE
  v_valid BOOLEAN := FALSE;
BEGIN
  SELECT TRUE INTO v_valid
  FROM public.audit_share_tokens
  WHERE token_hash = token_hash_param
    AND organization_id = target_org_id
    AND is_revoked = FALSE
    AND expires_at > NOW()
  LIMIT 1;

  RETURN COALESCE(v_valid, FALSE);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 2. ENABLE ROW-LEVEL SECURITY ON ALL TABLES
-- ------------------------------------------------------------------------------
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_share_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_framework_scopes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_controls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evidence_lockers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evidence_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.policy_acknowledgments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.risks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integration_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automated_telemetry_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Global catalog tables (read-only to all active authenticated users)
ALTER TABLE public.compliance_frameworks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.controls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.framework_control_mappings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Global frameworks viewable by all authenticated users"
  ON public.compliance_frameworks FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Global controls viewable by all authenticated users"
  ON public.controls FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Global mappings viewable by all authenticated users"
  ON public.framework_control_mappings FOR SELECT
  TO authenticated
  USING (true);

-- ------------------------------------------------------------------------------
-- 3. ORGANIZATIONS & BILLING POLICIES
-- ------------------------------------------------------------------------------
CREATE POLICY "org_select_members"
  ON public.organizations FOR SELECT
  TO authenticated
  USING (id IN (SELECT public.get_user_org_ids()));

-- Only OWNER can update organization details, billing tiers, or Stripe settings
CREATE POLICY "org_update_owner_only"
  ON public.organizations FOR UPDATE
  TO authenticated
  USING (public.has_org_role(id, ARRAY['OWNER']))
  WITH CHECK (public.has_org_role(id, ARRAY['OWNER']));

-- Billing Invoices: OWNER can view and manage; others are blocked
CREATE POLICY "billing_select_owner_only"
  ON public.billing_invoices FOR SELECT
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER']));

CREATE POLICY "billing_write_owner_only"
  ON public.billing_invoices FOR ALL
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER']));

-- ------------------------------------------------------------------------------
-- 4. ORGANIZATION MEMBERS & INVITATIONS POLICIES
-- ------------------------------------------------------------------------------
CREATE POLICY "members_select"
  ON public.organization_members FOR SELECT
  TO authenticated
  USING (organization_id IN (SELECT public.get_user_org_ids()));

CREATE POLICY "members_insert_owner_only"
  ON public.organization_members FOR INSERT
  TO authenticated
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER']));

CREATE POLICY "members_update_owner_only"
  ON public.organization_members FOR UPDATE
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER']));

CREATE POLICY "members_delete_owner_only"
  ON public.organization_members FOR DELETE
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER']));

CREATE POLICY "invites_owner_only"
  ON public.team_invitations FOR ALL
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER']));

-- ------------------------------------------------------------------------------
-- 5. AUDIT SHARE TOKENS & PACKAGES (/api/v1/auditor-share/{token})
-- Editors, Viewers cannot create or revoke audit tokens; OWNER ONLY.
-- ------------------------------------------------------------------------------
CREATE POLICY "tokens_select_org_members"
  ON public.audit_share_tokens FOR SELECT
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER', 'AUDITOR']));

CREATE POLICY "tokens_insert_owner_only"
  ON public.audit_share_tokens FOR INSERT
  TO authenticated
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER']));

CREATE POLICY "tokens_update_owner_only"
  ON public.audit_share_tokens FOR UPDATE
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER']));

CREATE POLICY "tokens_delete_owner_only"
  ON public.audit_share_tokens FOR DELETE
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER']));

-- Audit Packages (compiled evidence bundles)
CREATE POLICY "audit_packages_select"
  ON public.audit_packages FOR SELECT
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR', 'VIEWER', 'AUDITOR']));

CREATE POLICY "audit_packages_write_owner_only"
  ON public.audit_packages FOR ALL
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER']));

-- ------------------------------------------------------------------------------
-- 6. ORGANIZATION CONTROLS POLICIES
-- ------------------------------------------------------------------------------
CREATE POLICY "org_controls_select"
  ON public.organization_controls FOR SELECT
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR', 'VIEWER', 'AUDITOR']));

CREATE POLICY "org_controls_insert"
  ON public.organization_controls FOR INSERT
  TO authenticated
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR']));

CREATE POLICY "org_controls_update"
  ON public.organization_controls FOR UPDATE
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR']));

-- ------------------------------------------------------------------------------
-- 7. EVIDENCE LOCKER POLICIES (Hierarchical S3: {org_id}/controls/{control_id}/file)
-- ------------------------------------------------------------------------------
CREATE POLICY "evidence_select"
  ON public.evidence_lockers FOR SELECT
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR', 'VIEWER', 'AUDITOR']));

CREATE POLICY "evidence_insert_owner_editor"
  ON public.evidence_lockers FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR'])
    AND s3_key LIKE (organization_id::text || '/controls/%')
  );

CREATE POLICY "evidence_update_owner_editor"
  ON public.evidence_lockers FOR UPDATE
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR']));

CREATE POLICY "evidence_delete_owner_only"
  ON public.evidence_lockers FOR DELETE
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER']));

-- ------------------------------------------------------------------------------
-- 8. POLICIES & RISK REGISTRY POLICIES
-- ------------------------------------------------------------------------------
CREATE POLICY "policies_select"
  ON public.policies FOR SELECT
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR', 'VIEWER', 'AUDITOR']));

CREATE POLICY "policies_write_owner_editor"
  ON public.policies FOR ALL
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR']));

CREATE POLICY "risks_select"
  ON public.risks FOR SELECT
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR', 'VIEWER', 'AUDITOR']));

CREATE POLICY "risks_write_owner_editor"
  ON public.risks FOR ALL
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR']));

-- ------------------------------------------------------------------------------
-- 9. AUTOMATED TELEMETRY & INTEGRATIONS
-- ------------------------------------------------------------------------------
CREATE POLICY "integrations_select"
  ON public.integration_connections FOR SELECT
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR']));

CREATE POLICY "integrations_write_owner_only"
  ON public.integration_connections FOR ALL
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER']));

CREATE POLICY "telemetry_select"
  ON public.automated_telemetry_checks FOR SELECT
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR', 'VIEWER', 'AUDITOR']));

CREATE POLICY "alerts_select"
  ON public.security_alerts FOR SELECT
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR', 'VIEWER', 'AUDITOR']));

-- ------------------------------------------------------------------------------
-- 10. IMMUTABLE AUDIT LOGS (Owner & Auditor Read-Only, No Updates or Deletes)
-- ------------------------------------------------------------------------------
CREATE POLICY "audit_logs_select"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER', 'AUDITOR']));

CREATE POLICY "audit_logs_insert"
  ON public.audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER', 'EDITOR', 'VIEWER']));

-- ------------------------------------------------------------------------------
-- 11. SUPABASE STORAGE BUCKET RLS (Hierarchical S3 Pattern)
-- ------------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'grimsky-compliance-evidence',
  'grimsky-compliance-evidence',
  false,
  52428800, -- 50 MB
  ARRAY['application/pdf', 'image/png', 'image/jpeg', 'application/json', 'text/csv', 'application/zip']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 52428800;

CREATE POLICY "Evidence Objects Read Policy"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'grimsky-compliance-evidence'
    AND public.has_org_role(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['OWNER', 'EDITOR', 'VIEWER', 'AUDITOR']
    )
  );

CREATE POLICY "Evidence Objects Upload Policy"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'grimsky-compliance-evidence'
    AND public.has_org_role(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['OWNER', 'EDITOR']
    )
    AND (storage.foldername(name))[2] = 'controls'
  );

CREATE POLICY "Evidence Objects Delete Policy"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'grimsky-compliance-evidence'
    AND public.has_org_role(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['OWNER']
    )
  );
