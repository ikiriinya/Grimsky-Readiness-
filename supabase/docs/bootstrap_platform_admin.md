# Grimsky Readiness — Secure Platform Administrator Bootstrap Process

This runbook defines the **separate, controlled procedure** for initializing the first Grimsky Platform Administrator after executing Migration 001 (`20261209024800_001_organizational_identity.sql`).

> **Security Policy**
> - Never embed administrator credentials or plaintext passwords in SQL migrations or source code.
> - Never automatically promote newly registered users to platform administrator.
> - Execute this bootstrap **only once** for a verified real Supabase Auth identity via the privileged Supabase SQL Editor.

---

## Step 1: Create the Real Administrator Account in Supabase Auth

1. Open **Supabase Dashboard → Authentication → Users** for your Grimsky Readiness project.
2. Click **Add user → Create new user** (or invite the verified Grimsky administrator via email).
3. Enter the administrator's real corporate email address and confirm the account.
4. Require the administrator to enroll **Multi-Factor Authentication (MFA / TOTP)** upon first sign-in.
5. Copy the generated **User UID** (`auth.users.id`).

---

## Step 2: Verify Automatic Profile Creation (Zero Privileges Assigned)

When the user is created in `auth.users`, the `on_auth_user_created_grimsky` trigger automatically initializes a linked `public.user_profiles` row with `is_platform_admin = FALSE`, `is_grimsky_advisor = FALSE`, and `account_status = 'ACTIVE'`.

Verify both the `auth.users` record and the linked `public.user_profiles` record in the **Supabase SQL Editor**:

```sql
SELECT
  au.id            AS auth_user_id,
  au.email         AS auth_email,
  au.email_confirmed_at,
  up.id            AS profile_id,
  up.email         AS profile_email,
  up.account_status,
  up.is_platform_admin,
  up.is_grimsky_advisor
FROM auth.users au
LEFT JOIN public.user_profiles up ON up.auth_user_id = au.id
WHERE au.id = '<VERIFIED_AUTH_USER_UUID>'::uuid;
```

Confirm:
- Exactly **1 row** is returned.
- `auth_email` matches `profile_email`.
- `is_platform_admin` is currently `false`.

---

## Step 3: Grant Platform Administrator Privileges (Explicit, Verified Transaction)

Replace `<VERIFIED_AUTH_USER_UUID>` and `<VERIFIED_ADMIN_EMAIL>` with the verified values from Step 2 and run in the **Supabase SQL Editor**:

```sql
BEGIN;

DO $$
DECLARE
  v_target_auth_id UUID := '<VERIFIED_AUTH_USER_UUID>'::uuid;
  v_target_email   TEXT := lower(trim('<VERIFIED_ADMIN_EMAIL>'));
  v_updated_rows   INTEGER;
BEGIN
  -- Verify the auth.users record exists and email matches exactly
  IF NOT EXISTS (
    SELECT 1
    FROM auth.users au
    WHERE au.id = v_target_auth_id
      AND lower(trim(au.email)) = v_target_email
  ) THEN
    RAISE EXCEPTION 'Bootstrap aborted: auth.users UUID and email verification failed.';
  END IF;

  -- Promote ONLY the verified profile
  UPDATE public.user_profiles
     SET is_platform_admin  = TRUE,
         is_grimsky_advisor = TRUE, -- Set to FALSE if admin will not perform client advisory reviews
         account_status     = 'ACTIVE',
         updated_at         = NOW()
   WHERE auth_user_id = v_target_auth_id
     AND lower(trim(email)) = v_target_email;

  GET DIAGNOSTICS v_updated_rows = ROW_COUNT;

  IF v_updated_rows <> 1 THEN
    RAISE EXCEPTION 'Bootstrap aborted: expected 1 updated user_profiles row, got %.', v_updated_rows;
  END IF;
END $$;

COMMIT;
```

---

## Step 4: Post-Bootstrap Security Verification

Confirm that only the intended administrator holds elevated privileges and that ordinary public signups remain unprivileged:

```sql
SELECT
  id,
  auth_user_id,
  email,
  account_status,
  is_platform_admin,
  is_grimsky_advisor,
  created_at
FROM public.user_profiles
WHERE is_platform_admin = TRUE OR is_grimsky_advisor = TRUE;
```

Also verify in **Supabase Dashboard → Authentication → Providers / Settings** that:
- Public self-signup is restricted (invite-only) prior to production rollout.
- Email confirmations and MFA enrollment are enabled for administrative accounts.
