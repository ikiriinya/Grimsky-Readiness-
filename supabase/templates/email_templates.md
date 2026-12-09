# Grimsky Readiness — Supabase Auth Email Templates, SMTP & MFA Recovery Guide

**Platform:** Grimsky Readiness  
**Founder & Lead Architect:** Caroline Ikiriinya  
**Supabase Project:** `shhpanbbktysjouzxwmg.supabase.co` (`us-west-2`)

---

## 1. Supabase Auth Dashboard Configuration Checklist

Configure the following settings in **Supabase Dashboard → Authentication**:

1. **Providers → Email**
   - Enable Email provider: **ON**
   - Confirm email (require email verification): **ON**
   - Allow new users to sign up (public self-signup): **OFF** (Invitation-only onboarding)
   - Minimum password length: **12 characters** (require uppercase, lowercase, number, and symbol)
2. **Multi-Factor Authentication (MFA)**
   - Enable **TOTP (App Authenticator)**: **ON**
   - Enforced at application & database policy level (`aal2`) for Platform Administrators, Grimsky Advisors, Client Owners/Admins, and External Auditors.
3. **URL Configuration → Site URL & Redirect URL Allowlist**
   - **Site URL:** `https://<your-production-domain>` (or active AI Studio preview origin during development)
   - **Approved Redirect URLs (Exact Allowlist — NO Wildcard Open Redirects):**
     - `https://<your-domain>/auth/callback`
     - `https://<your-domain>/accept-invitation`
     - `https://<your-domain>/reset-password`
     - `https://<your-domain>/verify-email`
     - `http://localhost:3000/auth/callback` (development only)
     - `http://localhost:3000/accept-invitation` (development only)
     - `http://localhost:3000/reset-password` (development only)

---

## 2. Branded Grimsky Readiness HTML Email Templates

Apply these clean corporate navy-blue (`#00205b`) and white templates under **Supabase Dashboard → Authentication → Email Templates**.

### A. Account Invitation (`Invite user`)
- **Subject:** `Invitation to Grimsky Readiness — Activate Your Workspace Access`
```html
<div style="font-family: 'IBM Plex Sans', Arial, sans-serif; background:#f8fafc; padding:32px;">
  <div style="max-width:560px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; overflow:hidden;">
    <div style="background:#00205b; color:#ffffff; padding:24px 28px;">
      <div style="font-size:18px; font-weight:700; letter-spacing:-0.01em;">Grimsky Readiness</div>
      <div style="font-size:12px; color:#bfdbfe; margin-top:4px;">Enterprise Compliance, Risk, Governance &amp; Assurance</div>
    </div>
    <div style="padding:28px; color:#1e293b; font-size:14px; line-height:1.6;">
      <h2 style="margin:0 0 12px; font-size:18px; color:#0f172a;">You have been invited to Grimsky Readiness</h2>
      <p style="margin:0 0 16px;">An authorized administrator has issued a workspace invitation for <strong>{{ .Email }}</strong>. Activate your account and verify your email address to join your assigned organization.</p>
      <p style="margin:24px 0;">
        <a href="{{ .ConfirmationURL }}" style="display:inline-block; background:#00205b; color:#ffffff; text-decoration:none; font-weight:600; padding:12px 22px; border-radius:8px; font-size:14px;">Accept Invitation &amp; Activate Account</a>
      </p>
      <p style="font-size:12px; color:#64748b; margin:20px 0 0;">This invitation link is bound strictly to {{ .Email }} and expires automatically. If you did not expect this invitation, you may safely ignore this message.</p>
    </div>
    <div style="background:#f8fafc; border-top:1px solid #e2e8f0; padding:16px 28px; font-size:11px; color:#64748b;">
      Grimsky Readiness · Security &amp; Identity Services
    </div>
  </div>
</div>
```

### B. Email Verification (`Confirm signup`)
- **Subject:** `Verify your work email for Grimsky Readiness`
```html
<div style="font-family: 'IBM Plex Sans', Arial, sans-serif; background:#f8fafc; padding:32px;">
  <div style="max-width:560px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; overflow:hidden;">
    <div style="background:#00205b; color:#ffffff; padding:24px 28px;">
      <div style="font-size:18px; font-weight:700;">Grimsky Readiness</div>
      <div style="font-size:12px; color:#bfdbfe; margin-top:4px;">Identity Verification Required</div>
    </div>
    <div style="padding:28px; color:#1e293b; font-size:14px; line-height:1.6;">
      <h2 style="margin:0 0 12px; font-size:18px; color:#0f172a;">Confirm your email address</h2>
      <p style="margin:0 0 16px;">Please confirm that <strong>{{ .Email }}</strong> belongs to you before accessing Grimsky Readiness workspaces.</p>
      <p style="margin:24px 0;">
        <a href="{{ .ConfirmationURL }}" style="display:inline-block; background:#00205b; color:#ffffff; text-decoration:none; font-weight:600; padding:12px 22px; border-radius:8px; font-size:14px;">Verify Email Address</a>
      </p>
      <p style="font-size:12px; color:#64748b;">If you did not request this verification, contact your organization administrator immediately.</p>
    </div>
  </div>
</div>
```

### C. Password Recovery (`Reset password`)
- **Subject:** `Reset your Grimsky Readiness password`
```html
<div style="font-family: 'IBM Plex Sans', Arial, sans-serif; background:#f8fafc; padding:32px;">
  <div style="max-width:560px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; overflow:hidden;">
    <div style="background:#00205b; color:#ffffff; padding:24px 28px;">
      <div style="font-size:18px; font-weight:700;">Grimsky Readiness</div>
      <div style="font-size:12px; color:#bfdbfe; margin-top:4px;">Password Recovery Notice</div>
    </div>
    <div style="padding:28px; color:#1e293b; font-size:14px; line-height:1.6;">
      <h2 style="margin:0 0 12px; font-size:18px; color:#0f172a;">Reset your password</h2>
      <p style="margin:0 0 16px;">A password reset was requested for your Grimsky Readiness account (<strong>{{ .Email }}</strong>). Use the secure one-time link below to choose a new password.</p>
      <p style="margin:24px 0;">
        <a href="{{ .ConfirmationURL }}" style="display:inline-block; background:#00205b; color:#ffffff; text-decoration:none; font-weight:600; padding:12px 22px; border-radius:8px; font-size:14px;">Set New Password</a>
      </p>
      <p style="font-size:12px; color:#64748b;">If you did not initiate this request, your password has not changed. Consider reviewing your MFA configuration after signing in.</p>
    </div>
  </div>
</div>
```

### D. Security Notification Template (Application / Admin Dispatch)
- **Subject:** `Grimsky Readiness Security Notice — Account or Role Change`
- Used for MFA enrollment, account suspension/reactivation, and ownership transfers (never includes tokens, passwords, or secrets).

---

## 3. Development vs Production SMTP Configuration

| Environment | SMTP Provider | Sender Address | Rate Limits & Deliverability |
| :--- | :--- | :--- | :--- |
| **Development / Staging** | Supabase Built-in Mailer | Default Supabase Auth sender | Strict built-in rate limits (suitable only for initial setup & small internal verification) |
| **Production (Enterprise)** | Custom Authenticated SMTP (AWS SES, Postmark, or Resend) | `no-reply@grimskyreadiness.com` | Configure SPF, DKIM, and DMARC DNS records; set custom SMTP credentials inside Supabase Auth Settings → SMTP Settings |

---

## 4. Multifactor Authentication (MFA) Account Recovery Runbook

If a privileged user (Platform Administrator, Advisor, Client Owner/Admin, or External Auditor) loses access to their authenticator device:

1. **Out-of-Band Identity Verification:** Verify the user's identity through two independent channels (e.g., corporate directory confirmation + live video/voice confirmation by a Grimsky Platform Administrator).
2. **Factor Reset (Authorized Platform Administrator Only):**
   - In Supabase Dashboard → **Authentication → Users**, locate the verified user UUID, inspect enrolled TOTP factors, and unenroll the lost factor via Supabase Admin API (`supabase.auth.admin.mfa.deleteFactor`).
   - Do **not** disable the mandatory MFA policy globally.
3. **Forced Re-Enrollment:** Upon the user's next login, Grimsky's lifecycle gate automatically detects `MFA_SETUP_REQUIRED` and routes the user directly to `/mfa/setup` before granting access to any workspace.
4. **Audit Record:** Record the verified recovery action in `public.auth_security_events` with actor, target user, and ticket reference (zero secrets or TOTP seeds).
5. **Last Platform Administrator Safeguard:** Maintain at least two break-glass Platform Administrator accounts or a hardware-backed backup TOTP seed stored in an offline organizational vault so Platform Administration can never be locked out.
