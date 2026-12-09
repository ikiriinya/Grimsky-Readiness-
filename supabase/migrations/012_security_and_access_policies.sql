-- =============================================================================
-- Grimsky Readiness — Migration 012: Security, RLS Policies, Storage & Health RPC
-- =============================================================================
-- Non-destructive, idempotent PostgreSQL migration compatible with Supabase.
-- 1. Installs hardened SECURITY DEFINER identity & RBAC helpers (locked search_path).
-- 2. Verifies RLS enabled + anon revoked across ALL 48 Grimsky tables.
-- 3. Grants least-privilege authenticated permissions & installs scoped tenant
--    isolation RLS policies on ALL 48 tables.
-- 4. Provisions private `grimsky-compliance-evidence` storage bucket + tenant
--    path-prefix RLS on `storage.objects`.
-- 5. Installs zero-PII `public.grimsky_connection_health()` RPC for live
--    Backend Infrastructure diagnostics without exposing tenant rows or secrets.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Hardened SECURITY DEFINER Identity & RBAC Helper Functions
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.auth_user_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.id
  FROM public.users u
  WHERE u.supabase_auth_id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.get_user_org_ids()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT om.organization_id
  FROM public.organization_members om
  WHERE om.user_id = public.auth_user_id()
    AND om.status = 'ACTIVE'
  UNION
  SELECT aca.client_organization_id
  FROM public.advisor_client_assignments aca
  WHERE aca.advisor_user_id = public.auth_user_id()
    AND aca.revoked_at IS NULL;
$$;

CREATE OR REPLACE FUNCTION public.has_org_role(
  target_org_id UUID,
  allowed_roles public.membership_role[]
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.organization_id = target_org_id
      AND om.user_id = public.auth_user_id()
      AND om.status = 'ACTIVE'
      AND om.role = ANY(allowed_roles)
  )
  OR (
    'ADVISOR'::public.membership_role = ANY(allowed_roles)
    AND EXISTS (
      SELECT 1
      FROM public.advisor_client_assignments aca
      WHERE aca.client_organization_id = target_org_id
        AND aca.advisor_user_id = public.auth_user_id()
        AND aca.revoked_at IS NULL
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.verify_audit_share_token(raw_token_hash TEXT)
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ast.organization_id
  FROM public.audit_share_tokens ast
  WHERE ast.token_hash = raw_token_hash
    AND ast.revoked_at IS NULL
    AND ast.expires_at > NOW()
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.auth_user_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_user_org_ids() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.has_org_role(UUID, public.membership_role[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.verify_audit_share_token(TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.auth_user_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_org_ids() TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_org_role(UUID, public.membership_role[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_audit_share_token(TEXT) TO authenticated;

-- -----------------------------------------------------------------------------
-- 2. Enforce RLS Enabled & Revoke Anon Across All 48 Tables + Grant Authenticated
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
  all_tables TEXT[] := ARRAY[
    'grimsky_schema_migrations',
    'organizations',
    'users',
    'organization_members',
    'team_invitations',
    'advisor_client_assignments',
    'compliance_frameworks',
    'organization_framework_scopes',
    'regulatory_obligations',
    'controls',
    'framework_control_mappings',
    'organization_controls',
    'obligation_control_mappings',
    'risks',
    'risk_control_links',
    'vendors',
    'vendor_control_links',
    'policies',
    'policy_acknowledgments',
    'policy_control_links',
    'governance_committees',
    'training_requirements',
    'training_completions',
    'evidence_lockers',
    'evidence_requests',
    'control_testing_records',
    'integration_connections',
    'automated_telemetry_checks',
    'security_alerts',
    'audit_share_tokens',
    'audit_packages',
    'methodology_versions',
    'methodology_changelog',
    'gram_assessments',
    'gram_indicators',
    'gram_score_adjustments',
    'gram_readiness_gates',
    'gram_assessment_snapshots',
    'governance_domain_assessments',
    'assessment_observations',
    'unified_remediation_actions',
    'platform_events',
    'audit_logs',
    'trust_disclosures',
    'external_certifications',
    'stakeholder_info_requests',
    'billing_invoices',
    'organization_entitlements'
  ];
BEGIN
  FOREACH tbl IN ARRAY all_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon;', tbl);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated;', tbl);
  END LOOP;
END $$;

-- Grant write privileges only on mutable operational tables (RLS still enforces tenant + role checks)
GRANT INSERT, UPDATE, DELETE ON
  public.organizations,
  public.users,
  public.organization_members,
  public.team_invitations,
  public.advisor_client_assignments,
  public.organization_framework_scopes,
  public.regulatory_obligations,
  public.organization_controls,
  public.obligation_control_mappings,
  public.risks,
  public.risk_control_links,
  public.vendors,
  public.vendor_control_links,
  public.policies,
  public.policy_acknowledgments,
  public.policy_control_links,
  public.governance_committees,
  public.training_requirements,
  public.training_completions,
  public.evidence_lockers,
  public.evidence_requests,
  public.control_testing_records,
  public.integration_connections,
  public.automated_telemetry_checks,
  public.security_alerts,
  public.audit_share_tokens,
  public.audit_packages,
  public.gram_assessments,
  public.gram_indicators,
  public.gram_score_adjustments,
  public.gram_readiness_gates,
  public.gram_assessment_snapshots,
  public.governance_domain_assessments,
  public.assessment_observations,
  public.unified_remediation_actions,
  public.platform_events,
  public.trust_disclosures,
  public.external_certifications,
  public.stakeholder_info_requests,
  public.billing_invoices,
  public.organization_entitlements
TO authenticated;

-- Append-only audit logs: SELECT + INSERT only (never UPDATE/DELETE by authenticated users)
GRANT INSERT ON public.audit_logs TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. Global Read-Only Catalog & Schema Ledger Policies
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "migrations_authenticated_read" ON public.grimsky_schema_migrations;
CREATE POLICY "migrations_authenticated_read"
  ON public.grimsky_schema_migrations FOR SELECT TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "frameworks_authenticated_read" ON public.compliance_frameworks;
CREATE POLICY "frameworks_authenticated_read"
  ON public.compliance_frameworks FOR SELECT TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "controls_authenticated_read" ON public.controls;
CREATE POLICY "controls_authenticated_read"
  ON public.controls FOR SELECT TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "framework_control_mappings_read" ON public.framework_control_mappings;
CREATE POLICY "framework_control_mappings_read"
  ON public.framework_control_mappings FOR SELECT TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "methodology_versions_read" ON public.methodology_versions;
CREATE POLICY "methodology_versions_read"
  ON public.methodology_versions FOR SELECT TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "methodology_changelog_read" ON public.methodology_changelog;
CREATE POLICY "methodology_changelog_read"
  ON public.methodology_changelog FOR SELECT TO authenticated
  USING (TRUE);

-- -----------------------------------------------------------------------------
-- 4. Identity, Organization & Membership Policies
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "organizations_tenant_select" ON public.organizations;
CREATE POLICY "organizations_tenant_select"
  ON public.organizations FOR SELECT TO authenticated
  USING (id IN (SELECT public.get_user_org_ids()));

DROP POLICY IF EXISTS "organizations_owner_admin_update" ON public.organizations;
CREATE POLICY "organizations_owner_admin_update"
  ON public.organizations FOR UPDATE TO authenticated
  USING (public.has_org_role(id, ARRAY['OWNER','ADMIN']::public.membership_role[]))
  WITH CHECK (public.has_org_role(id, ARRAY['OWNER','ADMIN']::public.membership_role[]));

DROP POLICY IF EXISTS "users_self_or_colleague_select" ON public.users;
CREATE POLICY "users_self_or_colleague_select"
  ON public.users FOR SELECT TO authenticated
  USING (
    supabase_auth_id = auth.uid()
    OR id IN (
      SELECT om.user_id
      FROM public.organization_members om
      WHERE om.organization_id IN (SELECT public.get_user_org_ids())
        AND om.status = 'ACTIVE'
    )
  );

DROP POLICY IF EXISTS "users_self_update" ON public.users;
CREATE POLICY "users_self_update"
  ON public.users FOR UPDATE TO authenticated
  USING (supabase_auth_id = auth.uid())
  WITH CHECK (supabase_auth_id = auth.uid());

DROP POLICY IF EXISTS "org_members_tenant_select" ON public.organization_members;
CREATE POLICY "org_members_tenant_select"
  ON public.organization_members FOR SELECT TO authenticated
  USING (organization_id IN (SELECT public.get_user_org_ids()));

DROP POLICY IF EXISTS "org_members_admin_manage" ON public.organization_members;
CREATE POLICY "org_members_admin_manage"
  ON public.organization_members FOR ALL TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER','ADMIN']::public.membership_role[]))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER','ADMIN']::public.membership_role[]));

DROP POLICY IF EXISTS "team_invitations_admin_all" ON public.team_invitations;
CREATE POLICY "team_invitations_admin_all"
  ON public.team_invitations FOR ALL TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER','ADMIN']::public.membership_role[]))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER','ADMIN']::public.membership_role[]));

DROP POLICY IF EXISTS "advisor_assignments_scoped_select" ON public.advisor_client_assignments;
CREATE POLICY "advisor_assignments_scoped_select"
  ON public.advisor_client_assignments FOR SELECT TO authenticated
  USING (
    advisor_user_id = public.auth_user_id()
    OR public.has_org_role(client_organization_id, ARRAY['OWNER','ADMIN']::public.membership_role[])
  );

DROP POLICY IF EXISTS "advisor_assignments_owner_manage" ON public.advisor_client_assignments;
CREATE POLICY "advisor_assignments_owner_manage"
  ON public.advisor_client_assignments FOR ALL TO authenticated
  USING (public.has_org_role(client_organization_id, ARRAY['OWNER']::public.membership_role[]))
  WITH CHECK (public.has_org_role(client_organization_id, ARRAY['OWNER']::public.membership_role[]));

-- -----------------------------------------------------------------------------
-- 5. Standard Tenant-Isolated Operational Tables (35 Tenant Tables)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
  operational_tables TEXT[] := ARRAY[
    'organization_framework_scopes',
    'regulatory_obligations',
    'organization_controls',
    'obligation_control_mappings',
    'risks',
    'risk_control_links',
    'vendors',
    'vendor_control_links',
    'policies',
    'policy_acknowledgments',
    'policy_control_links',
    'governance_committees',
    'training_requirements',
    'training_completions',
    'evidence_lockers',
    'evidence_requests',
    'control_testing_records',
    'integration_connections',
    'automated_telemetry_checks',
    'security_alerts',
    'audit_packages',
    'gram_assessments',
    'gram_indicators',
    'gram_score_adjustments',
    'gram_readiness_gates',
    'gram_assessment_snapshots',
    'governance_domain_assessments',
    'assessment_observations',
    'unified_remediation_actions',
    'platform_events',
    'trust_disclosures',
    'external_certifications',
    'stakeholder_info_requests'
  ];
BEGIN
  FOREACH t IN ARRAY operational_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS "%s_tenant_select" ON public.%I;', t, t);
    EXECUTE format(
      'CREATE POLICY "%s_tenant_select" ON public.%I FOR SELECT TO authenticated USING (organization_id IN (SELECT public.get_user_org_ids()));',
      t, t
    );

    EXECUTE format('DROP POLICY IF EXISTS "%s_tenant_write" ON public.%I;', t, t);
    EXECUTE format(
      'CREATE POLICY "%s_tenant_write" ON public.%I FOR INSERT TO authenticated WITH CHECK (public.has_org_role(organization_id, ARRAY[''OWNER'',''ADMIN'',''COMPLIANCE_MANAGER'',''CONTRIBUTOR'',''ADVISOR'']::public.membership_role[]));',
      t, t
    );

    EXECUTE format('DROP POLICY IF EXISTS "%s_tenant_update" ON public.%I;', t, t);
    EXECUTE format(
      'CREATE POLICY "%s_tenant_update" ON public.%I FOR UPDATE TO authenticated USING (public.has_org_role(organization_id, ARRAY[''OWNER'',''ADMIN'',''COMPLIANCE_MANAGER'',''CONTRIBUTOR'',''ADVISOR'']::public.membership_role[])) WITH CHECK (public.has_org_role(organization_id, ARRAY[''OWNER'',''ADMIN'',''COMPLIANCE_MANAGER'',''CONTRIBUTOR'',''ADVISOR'']::public.membership_role[]));',
      t, t
    );

    EXECUTE format('DROP POLICY IF EXISTS "%s_tenant_delete" ON public.%I;', t, t);
    EXECUTE format(
      'CREATE POLICY "%s_tenant_delete" ON public.%I FOR DELETE TO authenticated USING (public.has_org_role(organization_id, ARRAY[''OWNER'',''ADMIN'']::public.membership_role[]));',
      t, t
    );
  END LOOP;
END $$;

-- Strict Admin/Owner policies for audit_share_tokens, billing_invoices, organization_entitlements, and append-only audit_logs
DROP POLICY IF EXISTS "audit_share_tokens_admin_all" ON public.audit_share_tokens;
CREATE POLICY "audit_share_tokens_admin_all"
  ON public.audit_share_tokens FOR ALL TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER','ADMIN','COMPLIANCE_MANAGER']::public.membership_role[]))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER','ADMIN','COMPLIANCE_MANAGER']::public.membership_role[]));

DROP POLICY IF EXISTS "billing_invoices_owner_admin_select" ON public.billing_invoices;
CREATE POLICY "billing_invoices_owner_admin_select"
  ON public.billing_invoices FOR SELECT TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER','ADMIN']::public.membership_role[]));

DROP POLICY IF EXISTS "org_entitlements_tenant_select" ON public.organization_entitlements;
CREATE POLICY "org_entitlements_tenant_select"
  ON public.organization_entitlements FOR SELECT TO authenticated
  USING (organization_id IN (SELECT public.get_user_org_ids()));

DROP POLICY IF EXISTS "org_entitlements_owner_manage" ON public.organization_entitlements;
CREATE POLICY "org_entitlements_owner_manage"
  ON public.organization_entitlements FOR ALL TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER']::public.membership_role[]))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['OWNER']::public.membership_role[]));

DROP POLICY IF EXISTS "audit_logs_tenant_select" ON public.audit_logs;
CREATE POLICY "audit_logs_tenant_select"
  ON public.audit_logs FOR SELECT TO authenticated
  USING (public.has_org_role(organization_id, ARRAY['OWNER','ADMIN','COMPLIANCE_MANAGER','ADVISOR','EXTERNAL_AUDITOR']::public.membership_role[]));

DROP POLICY IF EXISTS "audit_logs_tenant_insert" ON public.audit_logs;
CREATE POLICY "audit_logs_tenant_insert"
  ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (organization_id IN (SELECT public.get_user_org_ids()));

-- -----------------------------------------------------------------------------
-- 6. Private Evidence Storage Bucket & Tenant Path-Prefix RLS
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'grimsky-compliance-evidence',
  'grimsky-compliance-evidence',
  FALSE,
  52428800,
  ARRAY[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'text/csv',
    'application/json',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
ON CONFLICT (id) DO UPDATE
SET public = FALSE,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "evidence_bucket_tenant_read" ON storage.objects;
CREATE POLICY "evidence_bucket_tenant_read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'grimsky-compliance-evidence'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND ((storage.foldername(name))[1])::uuid IN (SELECT public.get_user_org_ids())
  );

DROP POLICY IF EXISTS "evidence_bucket_tenant_upload" ON storage.objects;
CREATE POLICY "evidence_bucket_tenant_upload"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'grimsky-compliance-evidence'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.has_org_role(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['OWNER','ADMIN','COMPLIANCE_MANAGER','CONTRIBUTOR','ADVISOR']::public.membership_role[]
    )
  );

DROP POLICY IF EXISTS "evidence_bucket_tenant_delete" ON storage.objects;
CREATE POLICY "evidence_bucket_tenant_delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'grimsky-compliance-evidence'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND public.has_org_role(
      ((storage.foldername(name))[1])::uuid,
      ARRAY['OWNER','ADMIN']::public.membership_role[]
    )
  );

-- -----------------------------------------------------------------------------
-- 7. Record Migration 012 & Install Zero-PII Connection Health Diagnostic RPC
-- -----------------------------------------------------------------------------
INSERT INTO public.grimsky_schema_migrations (version, filename, description, schema_release)
VALUES ('012', '012_security_and_access_policies.sql', 'Hardened RBAC helpers, 48-table RLS policies, private evidence bucket, and zero-PII health RPC', 'v1.0.0')
ON CONFLICT (version) DO NOTHING;

CREATE OR REPLACE FUNCTION public.grimsky_connection_health()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, storage, pg_catalog
AS $$
DECLARE
  expected_tables TEXT[] := ARRAY[
    'grimsky_schema_migrations',
    'organizations',
    'users',
    'organization_members',
    'team_invitations',
    'advisor_client_assignments',
    'compliance_frameworks',
    'organization_framework_scopes',
    'regulatory_obligations',
    'controls',
    'framework_control_mappings',
    'organization_controls',
    'obligation_control_mappings',
    'risks',
    'risk_control_links',
    'vendors',
    'vendor_control_links',
    'policies',
    'policy_acknowledgments',
    'policy_control_links',
    'governance_committees',
    'training_requirements',
    'training_completions',
    'evidence_lockers',
    'evidence_requests',
    'control_testing_records',
    'integration_connections',
    'automated_telemetry_checks',
    'security_alerts',
    'audit_share_tokens',
    'audit_packages',
    'methodology_versions',
    'methodology_changelog',
    'gram_assessments',
    'gram_indicators',
    'gram_score_adjustments',
    'gram_readiness_gates',
    'gram_assessment_snapshots',
    'governance_domain_assessments',
    'assessment_observations',
    'unified_remediation_actions',
    'platform_events',
    'audit_logs',
    'trust_disclosures',
    'external_certifications',
    'stakeholder_info_requests',
    'billing_invoices',
    'organization_entitlements'
  ];
  present_tables TEXT[];
  missing_tables TEXT[];
  rls_enabled_tables TEXT[];
  rls_missing_tables TEXT[];
  policies_count INTEGER := 0;
  helpers_count INTEGER := 0;
  applied_migrations TEXT[];
  latest_release TEXT := 'v1.0.0';
  bucket_exists BOOLEAN := FALSE;
  bucket_private BOOLEAN := FALSE;
BEGIN
  SELECT COALESCE(array_agg(c.relname::TEXT ORDER BY c.relname), ARRAY[]::TEXT[])
  INTO present_tables
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind = 'r'
    AND c.relname = ANY(expected_tables);

  SELECT COALESCE(array_agg(t ORDER BY t), ARRAY[]::TEXT[])
  INTO missing_tables
  FROM unnest(expected_tables) AS t
  WHERE NOT (t = ANY(present_tables));

  SELECT COALESCE(array_agg(c.relname::TEXT ORDER BY c.relname), ARRAY[]::TEXT[])
  INTO rls_enabled_tables
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind = 'r'
    AND c.relrowsecurity = TRUE
    AND c.relname = ANY(expected_tables);

  SELECT COALESCE(array_agg(t ORDER BY t), ARRAY[]::TEXT[])
  INTO rls_missing_tables
  FROM unnest(present_tables) AS t
  WHERE NOT (t = ANY(rls_enabled_tables));

  SELECT COUNT(*)::INTEGER
  INTO policies_count
  FROM pg_catalog.pg_policies
  WHERE schemaname = 'public'
    AND tablename = ANY(expected_tables);

  SELECT COUNT(*)::INTEGER
  INTO helpers_count
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN ('auth_user_id', 'get_user_org_ids', 'has_org_role', 'verify_audit_share_token');

  SELECT COALESCE(array_agg(filename ORDER BY version), ARRAY[]::TEXT[])
  INTO applied_migrations
  FROM public.grimsky_schema_migrations;

  SELECT COALESCE(
    (SELECT schema_release FROM public.grimsky_schema_migrations ORDER BY version DESC LIMIT 1),
    'v1.0.0'
  ) INTO latest_release;

  SELECT EXISTS (
    SELECT 1 FROM storage.buckets WHERE id = 'grimsky-compliance-evidence'
  ) INTO bucket_exists;

  SELECT EXISTS (
    SELECT 1 FROM storage.buckets WHERE id = 'grimsky-compliance-evidence' AND public = FALSE
  ) INTO bucket_private;

  RETURN jsonb_build_object(
    'schemaVersion', latest_release,
    'appliedMigrations', applied_migrations,
    'expectedTablesCount', array_length(expected_tables, 1),
    'presentTablesCount', COALESCE(array_length(present_tables, 1), 0),
    'presentTables', present_tables,
    'missingTables', missing_tables,
    'rlsEnabledCount', COALESCE(array_length(rls_enabled_tables, 1), 0),
    'rlsMissingTables', rls_missing_tables,
    'rlsPoliciesCount', policies_count,
    'helperFunctionsPresent', (helpers_count >= 4),
    'evidenceBucketExists', bucket_exists,
    'evidenceBucketPrivate', bucket_private,
    'checkedAt', NOW()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.grimsky_connection_health() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.grimsky_connection_health() TO anon, authenticated;
