-- =============================================================================
-- Grimsky Readiness — Migration 001 Executable Security Acceptance Test Suite
-- =============================================================================
-- File:    supabase/tests/001_organizational_identity_security_tests.sql
-- Purpose: End-to-end integration tests verifying all 13 security invariants
--          using REAL PostgreSQL roles (`anon` and `authenticated`) with
--          simulated Supabase JWT claims (`request.jwt.claims`).
-- Safety:  Wrapped in BEGIN ... ROLLBACK so ZERO synthetic test records remain
--          in auth.users or public tables after execution.
-- Usage:   Paste into Supabase SQL Editor AFTER running Migration 001.
--          If all tests pass, you will see NOTICE messages ending with
--          "ALL 13 MIGRATION 001 SECURITY ACCEPTANCE TESTS PASSED."
-- =============================================================================

BEGIN;

DO $$
DECLARE
  -- Ephemeral synthetic auth.users UUIDs (rolled back at end of transaction)
  v_auth_platform_admin UUID := gen_random_uuid();
  v_auth_advisor        UUID := gen_random_uuid();
  v_auth_owner_a        UUID := gen_random_uuid();
  v_auth_admin_a        UUID := gen_random_uuid();
  v_auth_editor_a       UUID := gen_random_uuid();
  v_auth_auditor_a      UUID := gen_random_uuid();
  v_auth_owner_b        UUID := gen_random_uuid();
  v_auth_random         UUID := gen_random_uuid();

  -- Corresponding public.user_profiles UUIDs (auto-created by auth.users trigger)
  v_prof_platform_admin UUID;
  v_prof_advisor        UUID;
  v_prof_owner_a        UUID;
  v_prof_admin_a        UUID;
  v_prof_editor_a       UUID;
  v_prof_auditor_a      UUID;
  v_prof_owner_b        UUID;
  v_prof_random         UUID;

  -- Onboarded tenant/client/org/engagement UUIDs
  v_onboard_a           JSONB;
  v_onboard_b           JSONB;
  v_tenant_a            UUID;
  v_client_a            UUID;
  v_org_a               UUID;
  v_owner_mem_a         UUID;
  v_tenant_b            UUID;
  v_client_b            UUID;
  v_org_b               UUID;
  v_eng_a_active        UUID;
  v_eng_a_other         UUID;

  -- Role IDs
  v_role_owner          UUID;
  v_role_admin          UUID;
  v_role_editor         UUID;
  v_role_viewer         UUID;
  v_role_advisor        UUID;
  v_role_auditor        UUID;

  -- Scratch counters & flags
  v_cnt                 INTEGER;
  v_blocked             BOOLEAN;
  v_invited_by          UUID;
  v_unit_id             UUID;
  v_transfer_res        JSONB;
BEGIN
  -- ---------------------------------------------------------------------------
  -- SETUP: Create ephemeral synthetic auth.users (trigger auto-creates profiles)
  -- ---------------------------------------------------------------------------
  INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at)
  VALUES
    (v_auth_platform_admin, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-padmin@example.invalid',  'not-a-real-hash', NOW(), '{"full_name":"Test Platform Admin"}', NOW(), NOW()),
    (v_auth_advisor,        '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-advisor@example.invalid', 'not-a-real-hash', NOW(), '{"full_name":"Test Verified Advisor"}', NOW(), NOW()),
    (v_auth_owner_a,        '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-owner-a@example.invalid', 'not-a-real-hash', NOW(), '{"full_name":"Test Owner A"}', NOW(), NOW()),
    (v_auth_admin_a,        '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-admin-a@example.invalid', 'not-a-real-hash', NOW(), '{"full_name":"Test Admin A"}', NOW(), NOW()),
    (v_auth_editor_a,       '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-editor-a@example.invalid','not-a-real-hash', NOW(), '{"full_name":"Test Editor A"}', NOW(), NOW()),
    (v_auth_auditor_a,      '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-auditor-a@example.invalid','not-a-real-hash',NOW(), '{"full_name":"Test External Auditor A"}', NOW(), NOW()),
    (v_auth_owner_b,        '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-owner-b@example.invalid', 'not-a-real-hash', NOW(), '{"full_name":"Test Owner B"}', NOW(), NOW()),
    (v_auth_random,         '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'test-random@example.invalid',  'not-a-real-hash', NOW(), '{"full_name":"Test Unaffiliated User"}', NOW(), NOW());

  -- Verify trigger auto-created profiles with zero default privileges
  SELECT id INTO v_prof_platform_admin FROM public.user_profiles WHERE auth_user_id = v_auth_platform_admin AND is_platform_admin = FALSE;
  SELECT id INTO v_prof_advisor        FROM public.user_profiles WHERE auth_user_id = v_auth_advisor        AND is_grimsky_advisor = FALSE;
  SELECT id INTO v_prof_owner_a        FROM public.user_profiles WHERE auth_user_id = v_auth_owner_a;
  SELECT id INTO v_prof_admin_a        FROM public.user_profiles WHERE auth_user_id = v_auth_admin_a;
  SELECT id INTO v_prof_editor_a       FROM public.user_profiles WHERE auth_user_id = v_auth_editor_a;
  SELECT id INTO v_prof_auditor_a      FROM public.user_profiles WHERE auth_user_id = v_auth_auditor_a;
  SELECT id INTO v_prof_owner_b        FROM public.user_profiles WHERE auth_user_id = v_auth_owner_b;
  SELECT id INTO v_prof_random         FROM public.user_profiles WHERE auth_user_id = v_auth_random;

  IF v_prof_platform_admin IS NULL OR v_prof_advisor IS NULL THEN
    RAISE EXCEPTION 'SETUP FAILED: auth.users trigger did not auto-create unprivileged user_profiles.';
  END IF;

  -- Bootstrap platform admin & verified Grimsky advisor (trusted SQL admin step)
  UPDATE public.user_profiles SET is_platform_admin = TRUE WHERE id = v_prof_platform_admin;
  UPDATE public.user_profiles SET is_grimsky_advisor = TRUE WHERE id = v_prof_advisor;

  SELECT id INTO v_role_owner   FROM public.roles WHERE code = 'OWNER'   AND tenant_id IS NULL;
  SELECT id INTO v_role_admin   FROM public.roles WHERE code = 'ADMIN'   AND tenant_id IS NULL;
  SELECT id INTO v_role_editor  FROM public.roles WHERE code = 'EDITOR'  AND tenant_id IS NULL;
  SELECT id INTO v_role_viewer  FROM public.roles WHERE code = 'VIEWER'  AND tenant_id IS NULL;
  SELECT id INTO v_role_advisor FROM public.roles WHERE code = 'ADVISOR' AND tenant_id IS NULL;
  SELECT id INTO v_role_auditor FROM public.roles WHERE code = 'AUDITOR' AND tenant_id IS NULL;

  -- ===========================================================================
  -- TEST 1: ANONYMOUS ACCESS REJECTION (anon role)
  -- ===========================================================================
  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', TRUE);
  SET LOCAL ROLE anon;

  v_blocked := FALSE;
  BEGIN
    PERFORM * FROM public.organizations LIMIT 1;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 1 FAILED: anon was able to query public.organizations.';
  END IF;

  v_blocked := FALSE;
  BEGIN
    PERFORM public.admin_onboard_client('x','x','X1','X','x','X',v_prof_owner_a);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 1 FAILED: anon was able to execute admin_onboard_client.';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', TRUE);
  RAISE NOTICE 'PASS [1/13]: Anonymous access rejection verified.';

  -- ===========================================================================
  -- TEST 2: TRANSACTIONAL CLIENT ONBOARDING (ATOMIC SUCCESS + ROLLBACK)
  -- ===========================================================================
  -- 2a: Non-admin authenticated user cannot onboard a client
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_random, 'role', 'authenticated')::text, TRUE);
  SET LOCAL ROLE authenticated;

  v_blocked := FALSE;
  BEGIN
    PERFORM public.admin_onboard_client('unauth-t','Unauth','UNAUTH1','Unauth Inc','unauth-org','Unauth Org',v_prof_random);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 2a FAILED: non-admin user executed admin_onboard_client.';
  END IF;

  -- 2b: Platform admin onboarding with non-advisor must roll back atomically (0 orphans)
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_platform_admin, 'role', 'authenticated')::text, TRUE);
  v_blocked := FALSE;
  BEGIN
    PERFORM public.admin_onboard_client(
      'rollback-tenant', 'Rollback Tenant', 'RB01', 'Rollback LLC',
      'rollback-org', 'Rollback Org', v_prof_owner_a,
      ARRAY['ASSESS']::public.product_module_id[],
      'GROWTH_TIER', 'ANNUAL', 'ACTIVE', NULL, NULL, 'Global',
      v_prof_random -- NOT a verified advisor!
    );
  EXCEPTION WHEN check_violation THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 2b FAILED: onboarding accepted an unverified advisor.';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', TRUE);

  SELECT COUNT(*) INTO v_cnt FROM public.tenants WHERE tenant_key = 'rollback-tenant';
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'TEST 2b FAILED: failed onboarding left orphan tenant rows.';
  END IF;

  -- 2c: Platform admin onboarding succeeds atomically for Tenant A & Tenant B
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_platform_admin, 'role', 'authenticated')::text, TRUE);
  SET LOCAL ROLE authenticated;

  v_onboard_a := public.admin_onboard_client(
    'sec-test-tenant-a', 'Sec Test Tenant A', 'SECTA', 'Sec Test Client A Ltd',
    'sec-test-org-a', 'Sec Test Org A', v_prof_owner_a,
    ARRAY['ASSESS','RISK','GOVERN']::public.product_module_id[],
    'ENTERPRISE_ANNUAL', 'ANNUAL', 'ACTIVE', 'eu-west-1', 'Fintech', 'Kenya',
    v_prof_advisor, 'billing-a@example.invalid'
  );
  v_onboard_b := public.admin_onboard_client(
    'sec-test-tenant-b', 'Sec Test Tenant B', 'SECTB', 'Sec Test Client B Ltd',
    'sec-test-org-b', 'Sec Test Org B', v_prof_owner_b,
    ARRAY['ASSESS']::public.product_module_id[],
    'STARTER', 'MONTHLY', 'ACTIVE', NULL, 'SaaS', 'US',
    NULL, 'billing-b@example.invalid'
  );

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', TRUE);

  v_tenant_a    := (v_onboard_a ->> 'tenant_id')::uuid;
  v_client_a    := (v_onboard_a ->> 'client_id')::uuid;
  v_org_a       := (v_onboard_a ->> 'organization_id')::uuid;
  v_owner_mem_a := (v_onboard_a ->> 'owner_membership_id')::uuid;
  v_tenant_b    := (v_onboard_b ->> 'tenant_id')::uuid;
  v_client_b    := (v_onboard_b ->> 'client_id')::uuid;
  v_org_b       := (v_onboard_b ->> 'organization_id')::uuid;

  IF (v_onboard_a ->> 'entitlement_count')::int <> 3 THEN
    RAISE EXCEPTION 'TEST 2c FAILED: expected 3 entitlements for Tenant A.';
  END IF;
  RAISE NOTICE 'PASS [2/13]: Transactional client onboarding (atomic success & rollback) verified.';

  -- Add ADMIN and EDITOR members to Org A via Owner A authenticated session
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_owner_a, 'role', 'authenticated')::text, TRUE);
  SET LOCAL ROLE authenticated;

  INSERT INTO public.organization_memberships (tenant_id, organization_id, user_profile_id, role_id, role, perspective, status, invited_by_user_id)
  VALUES
    (v_tenant_a, v_org_a, v_prof_admin_a,  v_role_admin,  'ADMIN',  'CLIENT', 'ACTIVE', v_prof_random), -- deliberately spoofed invited_by_user_id!
    (v_tenant_a, v_org_a, v_prof_editor_a, v_role_editor, 'EDITOR', 'STAFF',  'ACTIVE', v_prof_random);

  -- Create two engagements on Org A (one in AUDIT_PREP, one in ONBOARDING)
  INSERT INTO public.client_engagements (tenant_id, client_id, organization_id, lead_advisor_user_id, engagement_code, title, stage, target_frameworks, status)
  VALUES
    (v_tenant_a, v_client_a, v_org_a, v_prof_advisor, 'ENG-A-01', 'SOC2 Audit Prep', 'AUDIT_PREP', ARRAY['SOC2'], 'ACTIVE')
  RETURNING id INTO v_eng_a_active;

  INSERT INTO public.client_engagements (tenant_id, client_id, organization_id, lead_advisor_user_id, engagement_code, title, stage, target_frameworks, status)
  VALUES
    (v_tenant_a, v_client_a, v_org_a, v_prof_advisor, 'ENG-A-02', 'Internal Readiness', 'ONBOARDING', ARRAY['ISO27001'], 'ACTIVE')
  RETURNING id INTO v_eng_a_other;

  -- Add engagement-scoped external auditor on ENG-A-01 only
  INSERT INTO public.organization_memberships (
    tenant_id, organization_id, user_profile_id, role_id, role, perspective, status,
    scoped_engagement_id, allowed_frameworks, approved_evidence_only, access_expires_at
  )
  VALUES (
    v_tenant_a, v_org_a, v_prof_auditor_a, v_role_auditor, 'AUDITOR', 'AUDITOR', 'ACTIVE',
    v_eng_a_active, ARRAY['SOC2'], TRUE, NOW() + INTERVAL '14 days'
  );

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', TRUE);

  -- ===========================================================================
  -- TEST 3: UNAUTHORIZED CROSS-TENANT ACCESS REJECTION
  -- ===========================================================================
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_owner_b, 'role', 'authenticated')::text, TRUE);
  SET LOCAL ROLE authenticated;

  SELECT COUNT(*) INTO v_cnt FROM public.organizations WHERE id = v_org_a;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'TEST 3 FAILED: Tenant B owner could read Tenant A organization.';
  END IF;

  SELECT COUNT(*) INTO v_cnt FROM public.client_engagements WHERE organization_id = v_org_a;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'TEST 3 FAILED: Tenant B owner could read Tenant A engagements.';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', TRUE);
  RAISE NOTICE 'PASS [3/13]: Cross-tenant read/access isolation verified.';

  -- ===========================================================================
  -- TEST 4: CROSS-TENANT FOREIGN KEY INTEGRITY REJECTION
  -- ===========================================================================
  v_blocked := FALSE;
  BEGIN
    INSERT INTO public.organizations (tenant_id, client_id, slug, name)
    VALUES (v_tenant_a, v_client_b, 'cross-tenant-org', 'Cross Tenant Org');
  EXCEPTION WHEN foreign_key_violation THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 4 FAILED: Cross-tenant (tenant_a, client_b) organization insert was not rejected.';
  END IF;
  RAISE NOTICE 'PASS [4/13]: Cross-tenant composite foreign-key rejection verified.';

  -- ===========================================================================
  -- TEST 5: CLIENT OWNER/ADMIN BLOCKED FROM COMMERCIAL & IDENTITY MUTATIONS
  -- ===========================================================================
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_owner_a, 'role', 'authenticated')::text, TRUE);
  SET LOCAL ROLE authenticated;

  -- 5a: Attempt to alter subscription plan
  v_blocked := FALSE;
  BEGIN
    UPDATE public.organizations SET plan = 'CUSTOM_AUDIT_READY' WHERE id = v_org_a;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 5a FAILED: Client OWNER modified organizations.plan.';
  END IF;

  -- 5b: Attempt to alter client_id / tenant_id
  v_blocked := FALSE;
  BEGIN
    UPDATE public.organizations SET tenant_id = v_tenant_b WHERE id = v_org_a;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 5b FAILED: Client OWNER modified organizations.tenant_id.';
  END IF;

  -- 5c: Attempt to alter client commercial stripe_customer_id
  v_blocked := FALSE;
  BEGIN
    UPDATE public.clients SET stripe_customer_id = 'cus_hijacked' WHERE id = v_client_a;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 5c FAILED: Client OWNER modified clients.stripe_customer_id.';
  END IF;

  -- 5d: Legitimate non-commercial profile update DOES succeed
  UPDATE public.organizations SET primary_color = '#003087' WHERE id = v_org_a;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', TRUE);
  RAISE NOTICE 'PASS [5/13]: Commercial administration & immutable identity lockdown verified.';

  -- ===========================================================================
  -- TEST 6: WORKSPACE ADMIN BLOCKED FROM DELETING OR DEMOTING OWNER
  -- ===========================================================================
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_admin_a, 'role', 'authenticated')::text, TRUE);
  SET LOCAL ROLE authenticated;

  v_blocked := FALSE;
  BEGIN
    DELETE FROM public.organization_memberships WHERE id = v_owner_mem_a;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 6a FAILED: Workspace ADMIN deleted an OWNER membership.';
  END IF;

  v_blocked := FALSE;
  BEGIN
    UPDATE public.organization_memberships SET role_id = v_role_viewer, role = 'VIEWER' WHERE id = v_owner_mem_a;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 6b FAILED: Workspace ADMIN demoted an OWNER membership.';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', TRUE);
  RAISE NOTICE 'PASS [6/13]: Non-owner deletion/demotion of OWNER memberships blocked.';

  -- ===========================================================================
  -- TEST 7: LAST-OWNER PROTECTION & CONTROLLED OWNERSHIP TRANSFER
  -- ===========================================================================
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_owner_a, 'role', 'authenticated')::text, TRUE);
  SET LOCAL ROLE authenticated;

  -- 7a: Last active OWNER cannot delete themselves
  v_blocked := FALSE;
  BEGIN
    DELETE FROM public.organization_memberships WHERE id = v_owner_mem_a;
  EXCEPTION WHEN check_violation THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 7a FAILED: Last active OWNER was deleted.';
  END IF;

  -- 7b: Last active OWNER cannot suspend themselves
  v_blocked := FALSE;
  BEGIN
    UPDATE public.organization_memberships SET status = 'SUSPENDED' WHERE id = v_owner_mem_a;
  EXCEPTION WHEN check_violation THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 7b FAILED: Last active OWNER was suspended.';
  END IF;

  -- 7c: Controlled ownership transfer succeeds atomically (Owner A -> Admin A)
  v_transfer_res := public.transfer_organization_ownership(v_org_a, v_prof_admin_a, 'ADMIN');

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', TRUE);

  SELECT COUNT(*) INTO v_cnt
  FROM public.organization_memberships
  WHERE organization_id = v_org_a AND role = 'OWNER' AND status = 'ACTIVE';
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'TEST 7c FAILED: Expected exactly 1 active OWNER after transfer, found %.', v_cnt;
  END IF;

  -- Transfer back to Owner A for subsequent tests
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_admin_a, 'role', 'authenticated')::text, TRUE);
  SET LOCAL ROLE authenticated;
  PERFORM public.transfer_organization_ownership(v_org_a, v_prof_owner_a, 'ADMIN');
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', TRUE);
  RAISE NOTICE 'PASS [7/13]: Last-owner protection & controlled ownership transfer verified.';

  -- ===========================================================================
  -- TEST 8: UNAUTHORIZED ADVISOR ASSIGNMENT & ADVISOR BYPASS REJECTION
  -- ===========================================================================
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_owner_a, 'role', 'authenticated')::text, TRUE);
  SET LOCAL ROLE authenticated;

  -- 8a: Client OWNER cannot insert into advisor_assignments
  v_blocked := FALSE;
  BEGIN
    INSERT INTO public.advisor_assignments (tenant_id, client_id, organization_id, advisor_user_id)
    VALUES (v_tenant_a, v_client_a, v_org_a, v_prof_random);
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 8a FAILED: Client OWNER inserted into advisor_assignments.';
  END IF;

  -- 8b: Cannot bypass advisor eligibility via role = 'ADVISOR' in organization_memberships
  v_blocked := FALSE;
  BEGIN
    INSERT INTO public.organization_memberships (tenant_id, organization_id, user_profile_id, role_id, role)
    VALUES (v_tenant_a, v_org_a, v_prof_random, v_role_advisor, 'ADVISOR');
  EXCEPTION WHEN check_violation THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 8b FAILED: ADVISOR role bypass in organization_memberships was allowed.';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', TRUE);
  RAISE NOTICE 'PASS [8/13]: Advisor eligibility & anti-bypass protections verified.';

  -- ===========================================================================
  -- TEST 9: UNAUTHORIZED MEMBERSHIP PROMOTION & ROLE MUTATION REJECTION
  -- ===========================================================================
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_admin_a, 'role', 'authenticated')::text, TRUE);
  SET LOCAL ROLE authenticated;

  -- 9a: Workspace ADMIN cannot promote an EDITOR to OWNER
  v_blocked := FALSE;
  BEGIN
    UPDATE public.organization_memberships
       SET role_id = v_role_owner, role = 'OWNER'
     WHERE organization_id = v_org_a AND user_profile_id = v_prof_editor_a;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 9a FAILED: Workspace ADMIN promoted EDITOR to OWNER.';
  END IF;

  -- 9b: EDITOR cannot add members
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_editor_a, 'role', 'authenticated')::text, TRUE);
  v_blocked := FALSE;
  BEGIN
    INSERT INTO public.organization_memberships (tenant_id, organization_id, user_profile_id, role_id, role)
    VALUES (v_tenant_a, v_org_a, v_prof_random, v_role_viewer, 'VIEWER');
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 9b FAILED: EDITOR inserted a new organization membership.';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', TRUE);
  RAISE NOTICE 'PASS [9/13]: Unauthorized membership promotion blocked.';

  -- ===========================================================================
  -- TEST 10: SUSPENDED & ARCHIVED TENANT LIFECYCLE RESTRICTIONS
  -- ===========================================================================
  UPDATE public.tenants SET status = 'SUSPENDED' WHERE id = v_tenant_a;

  -- 10a: OWNER has read-only visibility on SUSPENDED tenant, but writes are DENIED
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_owner_a, 'role', 'authenticated')::text, TRUE);
  SET LOCAL ROLE authenticated;

  SELECT COUNT(*) INTO v_cnt FROM public.organizations WHERE id = v_org_a;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'TEST 10a FAILED: OWNER lost read-only visibility on SUSPENDED tenant.';
  END IF;

  v_blocked := FALSE;
  BEGIN
    INSERT INTO public.organizational_units (tenant_id, organization_id, unit_code, name)
    VALUES (v_tenant_a, v_org_a, 'SUSP-UNIT', 'Should Fail');
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 10a FAILED: OWNER mutated SUSPENDED tenant.';
  END IF;

  -- 10b: Verified ADVISOR loses access when tenant is SUSPENDED
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_advisor, 'role', 'authenticated')::text, TRUE);
  SELECT COUNT(*) INTO v_cnt FROM public.organizations WHERE id = v_org_a;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'TEST 10b FAILED: ADVISOR bypassed SUSPENDED tenant restriction.';
  END IF;

  -- 10c: ARCHIVED tenant blocks even OWNER read access
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', TRUE);
  UPDATE public.tenants SET status = 'ARCHIVED' WHERE id = v_tenant_a;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_owner_a, 'role', 'authenticated')::text, TRUE);
  SET LOCAL ROLE authenticated;
  SELECT COUNT(*) INTO v_cnt FROM public.organizations WHERE id = v_org_a;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'TEST 10c FAILED: OWNER could read ARCHIVED tenant.';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', TRUE);
  UPDATE public.tenants SET status = 'ACTIVE' WHERE id = v_tenant_a;
  RAISE NOTICE 'PASS [10/13]: Suspended & archived tenant lifecycle restrictions verified.';

  -- ===========================================================================
  -- TEST 11: RESTRICTED ENGAGEMENT-SCOPED EXTERNAL AUDITOR ACCESS
  -- ===========================================================================
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_auditor_a, 'role', 'authenticated')::text, TRUE);
  SET LOCAL ROLE authenticated;

  -- 11a: External auditor DENIED broad access to orgs, units, entitlements
  SELECT COUNT(*) INTO v_cnt FROM public.organizations;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'TEST 11a FAILED: External AUDITOR could read public.organizations.';
  END IF;

  SELECT COUNT(*) INTO v_cnt FROM public.module_entitlements;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'TEST 11a FAILED: External AUDITOR could read public.module_entitlements.';
  END IF;

  -- 11b: External auditor sees ONLY their scoped AUDIT_PREP engagement (1 row, NOT ENG-A-02)
  SELECT COUNT(*) INTO v_cnt FROM public.client_engagements;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'TEST 11b FAILED: External AUDITOR saw % engagements instead of 1 scoped engagement.', v_cnt;
  END IF;

  -- 11c: External auditor sees ONLY their own membership row (1 row, not colleagues)
  SELECT COUNT(*) INTO v_cnt FROM public.organization_memberships;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'TEST 11c FAILED: External AUDITOR saw % memberships instead of only self.', v_cnt;
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', TRUE);
  RAISE NOTICE 'PASS [11/13]: Engagement-scoped external auditor isolation verified.';

  -- ===========================================================================
  -- TEST 12: FORGED USER ROLES, PERSPECTIVE & SPOOFED AUDIT COLUMNS
  -- ===========================================================================
  -- 12a: Verify invited_by_user_id was derived from Owner A, NOT spoofed v_prof_random
  SELECT invited_by_user_id INTO v_invited_by
  FROM public.organization_memberships
  WHERE organization_id = v_org_a AND user_profile_id = v_prof_admin_a;

  IF v_invited_by IS DISTINCT FROM v_prof_owner_a THEN
    RAISE EXCEPTION 'TEST 12a FAILED: Spoofed invited_by_user_id was trusted instead of authenticated session.';
  END IF;

  -- 12b: Setting default_perspective = 'ADVISOR' grants ZERO advisor privileges
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_random, 'role', 'authenticated')::text, TRUE);
  SET LOCAL ROLE authenticated;
  UPDATE public.user_profiles SET default_perspective = 'ADVISOR' WHERE auth_user_id = v_auth_random;

  SELECT COUNT(*) INTO v_cnt FROM public.organizations;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'TEST 12b FAILED: default_perspective=ADVISOR granted unauthorized organization visibility.';
  END IF;

  -- 12c: Unrelated user cannot be assigned as organizational_units.head_user_id
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_owner_a, 'role', 'authenticated')::text, TRUE);
  v_blocked := FALSE;
  BEGIN
    INSERT INTO public.organizational_units (tenant_id, organization_id, unit_code, name, head_user_id)
    VALUES (v_tenant_a, v_org_a, 'SEC-UNIT', 'Security Ops', v_prof_random)
    RETURNING id INTO v_unit_id;
  EXCEPTION WHEN check_violation THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 12c FAILED: Unrelated user was assigned as organizational unit head.';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', TRUE);
  RAISE NOTICE 'PASS [12/13]: Derived audit actors, perspective isolation & relationship validation verified.';

  -- ===========================================================================
  -- TEST 13: UNAUTHORIZED USER PROFILE PRIVILEGE & EMAIL ESCALATION REJECTION
  -- ===========================================================================
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_auth_random, 'role', 'authenticated')::text, TRUE);
  SET LOCAL ROLE authenticated;

  v_blocked := FALSE;
  BEGIN
    UPDATE public.user_profiles SET is_platform_admin = TRUE WHERE auth_user_id = v_auth_random;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 13a FAILED: User self-promoted is_platform_admin.';
  END IF;

  v_blocked := FALSE;
  BEGIN
    UPDATE public.user_profiles SET email = 'impersonated@example.invalid' WHERE auth_user_id = v_auth_random;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 13b FAILED: User modified synchronized email directly.';
  END IF;

  v_blocked := FALSE;
  BEGIN
    UPDATE public.user_profiles SET mfa_enabled = TRUE WHERE auth_user_id = v_auth_random;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := TRUE;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'TEST 13c FAILED: User self-reported mfa_enabled.';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '', TRUE);
  RAISE NOTICE 'PASS [13/13]: Profile privilege, email & MFA hardening verified.';
  RAISE NOTICE '================================================================';
  RAISE NOTICE 'ALL 13 MIGRATION 001 SECURITY ACCEPTANCE TESTS PASSED.';
  RAISE NOTICE '================================================================';
END $$;

ROLLBACK;
