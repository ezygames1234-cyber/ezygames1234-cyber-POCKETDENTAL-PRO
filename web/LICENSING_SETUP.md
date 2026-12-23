# PocketDental PRO central clinic licensing (staging)

## What this adds

- One `practice_licenses` record per clinic.
- Supported term lengths: 3, 6, 9 and 12 calendar months.
- Independent active, expired and suspended status per clinic.
- A platform-only page at `/platform/licences`.
- New clinic owner invitation, or direct owner membership when the email already has a PocketDental account.
- Database RLS membership checks reject expired and suspended clinics.
- Clinic data is retained when a licence expires; renewal restores access.

## Staging-only setup

1. Confirm the target Supabase project is **pocketdental-pro-staging**. Do not run this migration on `pocketdental-pro` (production).
2. In the staging Supabase SQL Editor, apply `supabase/migrations/0040_central_clinic_licensing.sql`.
3. In GitHub repository Settings → Secrets and variables → Actions → the `staging` environment, add:
   - `STAGING_SUPABASE_SERVICE_ROLE_KEY`: the service-role/secret key from the staging Supabase project only.
   - `STAGING_PLATFORM_ADMIN_EMAILS`: comma-separated email addresses allowed to administer clinic licences.
4. Confirm the existing staging secrets are present:
   - `STAGING_SUPABASE_URL`
   - `STAGING_SUPABASE_PUBLISHABLE_KEY`
   - `STAGING_SITE_URL`
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
5. Run the **POCKETDENTAL PRO Staging Deploy** workflow manually after CI passes.
6. Open the staging URL and sign in using an email listed in `STAGING_PLATFORM_ADMIN_EMAILS`. Visit `/platform/licences`.

The deploy workflow installs the two server-only values as Cloudflare Worker secrets. The Supabase service-role key must never be exposed in browser code, committed to Git, or prefixed with `NEXT_PUBLIC_`.

## Existing clinics

Migration 0040 creates a legacy-active licence for each existing practice in the staging database, with no expiry. This is intentional to avoid unexpectedly locking existing test clinics. Assign a term licence from the platform page when ready.

## Important operational notes

- Licence creation starts immediately when the clinic is created.
- Renewals extend from the later of today or the current expiry date.
- Suspending a clinic blocks tenant access without deleting its records.
- Reactivation is allowed only while the existing term has not expired; expired licences must be renewed.
- A new owner receives an invitation email and creates their own password. If the email already belongs to a PocketDental account, that user is linked as the new clinic owner.
- The current application still selects the first active clinic membership in several workspace routes. A full multi-clinic selector and active-clinic context must be completed and tested separately before advertising seamless multi-clinic switching.
- This migration and workflow are for staging only. Do not apply to production or deploy production without explicit approval.
