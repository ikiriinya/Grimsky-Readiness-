-- ==============================================================================
-- GRIMSKY READINESS — Migration 001b Authentication & IAM SQL Integration Tests
-- Founder & Lead Architect: Caroline Ikiriinya
--
-- Execute in Supabase SQL Editor AFTER running Migration 001 and Migration 001b.
-- Entire script runs inside a transaction and finishes with ROLLBACK so no test
-- artifacts remain in the database.
-- ==============================================================================

BEGIN;

DO $$
DECLARE
  v_tables_count INTEGER;
  v_rls_count    INTEGER;
BEGIN
  -- 1. Verify Migration 001b tables exist
  SELECT COUNT(*) INTO v_tables_count
    FROM information_schema.tables
   WHERE table_schema = 'public'
     AND table_name IN ('user_invitations', 'access_requests', 'auth_security_events');

  IF v_tables_count <> 3 THEN
    RAISE EXCEPTION 'FAIL: Expected 3 Migration 001b tables, found %.', v_tables_count;
  END IF;

  -- 2. Verify FORCE ROW LEVEL SECURITY is active on all 3 tables
  SELECT COUNT(*) INTO v_rls_count
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND c.relname IN ('user_invitations', 'access_requests', 'auth_security_events')
     AND c.relrowsecurity = TRUE
     AND c.relforcerowsecurity = TRUE;

  IF v_rls_count <> 3 THEN
    RAISE EXCEPTION 'FAIL: FORCE ROW LEVEL SECURITY missing on one or more Migration 001b tables (found %).', v_rls_count;
  END IF;

  -- 3. Verify append-only immutability on auth_security_events
  INSERT INTO public.auth_security_events (
    event_type,
    actor_email,
    actor_role,
    target_summary,
    outcome,
    details
  )
  VALUES (
    'LOGIN_SUCCEEDED',
    'test.verify@grimsky.invalid',
    'PLATFORM_ADMIN',
    'Immutability test record',
    'SUCCESS',
    'Inserted during rollback-wrapped verification.'
  );

  BEGIN
    UPDATE public.auth_security_events
       SET details = 'tampered'
     WHERE actor_email = 'test.verify@grimsky.invalid';
    RAISE EXCEPTION 'FAIL: UPDATE on public.auth_security_events should have been blocked.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: UPDATE blocked on append-only public.auth_security_events.';
  END;

  BEGIN
    DELETE FROM public.auth_security_events
     WHERE actor_email = 'test.verify@grimsky.invalid';
    RAISE EXCEPTION 'FAIL: DELETE on public.auth_security_events should have been blocked.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: DELETE blocked on append-only public.auth_security_events.';
  END;

  -- 4. Verify credential-storage guardrail on auth_security_events metadata
  BEGIN
    INSERT INTO public.auth_security_events (
      event_type,
      actor_email,
      actor_role,
      target_summary,
      outcome,
      metadata
    )
    VALUES (
      'LOGIN_FAILED',
      'test.secret@grimsky.invalid',
      'VIEWER',
      'Secret guard test',
      'BLOCKED',
      '{"password": "should-never-be-stored"}'::jsonb
    );
    RAISE EXCEPTION 'FAIL: Credential metadata check did not block password key.';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'PASS: Credential metadata constraint rejected password key.';
  END;

  -- 5. Verify access_requests isolation (prospective client intake never creates tenant/org)
  INSERT INTO public.access_requests (
    full_name,
    work_email,
    organization_name,
    industry,
    jurisdiction,
    target_frameworks,
    notes
  )
  VALUES (
    'Test Prospective Client',
    'prospective.client@example.invalid',
    'Prospective Corp',
    'FinTech',
    'United States',
    ARRAY['SOC2', 'ISO27001'],
    'Rollback-wrapped intake isolation check.'
  );

  IF EXISTS (SELECT 1 FROM public.organizations WHERE name = 'Prospective Corp') THEN
    RAISE EXCEPTION 'FAIL: access_requests auto-provisioned an organization.';
  END IF;
  RAISE NOTICE 'PASS: access_requests recorded intake with zero auto-provisioning.';

  -- 6. Verify accept_user_invitation rejects unauthenticated calls
  BEGIN
    PERFORM public.accept_user_invitation(gen_random_uuid());
    RAISE EXCEPTION 'FAIL: Unauthenticated accept_user_invitation call should fail.';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS: accept_user_invitation rejected unauthenticated caller.';
  END;

  RAISE NOTICE 'ALL MIGRATION 001b STRUCTURAL & SECURITY ASSERTIONS PASSED (rolling back test transaction).';
END $$;

ROLLBACK;
