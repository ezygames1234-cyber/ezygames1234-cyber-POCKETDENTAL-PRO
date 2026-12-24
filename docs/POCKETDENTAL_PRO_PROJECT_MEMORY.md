# PocketDental PRO — Project Memory / Handover
_Last updated: 2026-12-24 (Asia/Kolkata)_

This file is the durable project handover for future work on PocketDental PRO. It records the work and decisions from the 23–24 December 2026 sessions, plus the operational context needed to continue safely. Update this file whenever substantial work is completed.

## 1. Repository and scope

- Repository: `ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO`
- Active branch: `feature/pocketdental-pro-3d`
- Web application: Next.js 15 under `web/`
- Backend: Supabase Auth, Postgres, Storage and SQL migrations.
- Hosting: Cloudflare Workers / OpenNext.
- Staging URL: https://pocketdental-pro-preview.ezygames1234.workers.dev
- Staging Supabase project: `pocketdental-pro-staging`, URL `https://fhbhmozmjqtqkvaoflgy.supabase.co`, region `ap-northeast-1`.
- Production Supabase project: `pocketdental-pro`. **Do not modify it.**
- Scope is the PocketDental PRO web app and its PWA only. Do not touch the separate Windows offline/Electron app.

## 2. Mandatory operating rules

1. Work only on the PocketDental PRO web app/PWA and the active feature branch unless explicitly instructed otherwise.
2. Use staging and synthetic/test data only.
3. No production deployment, production database changes, or production patient-data changes without explicit approval.
4. Never claim code is deployed unless a successful staging deployment is verified. Report the states separately: committed, CI-verified, and deployed.
5. Do not expose, request, or paste service-role keys or other secrets in chat, source files, logs, or this memory file.
6. The user is non-technical and prefers one clear step at a time, with guided clicks/screenshots when user action is needed.
7. Do not ask the user to run SQL until the migration has been fully reviewed and is ready.
8. Keep the separate Windows offline/Electron application untouched.

## 3. Central clinic licensing model — confirmed requirements

These are explicit product decisions and must not be changed without asking:

- One central PocketDental PRO licence controller, managed by provider/platform administrators.
- Each clinic is an independent business. Patients, appointments, billing, charts, imaging and all other clinic records remain isolated.
- A doctor/staff login identity may belong to multiple clinics (for example one, two or three) and select the active clinic workspace after signing in.
- Each clinic has its own independent licence start date, expiry date and status. Expiry or suspension of one clinic must not block access to another clinic where the same user has a valid membership.
- Licence durations: 3, 6, 9 or 12 calendar months.
- Onboarding: provider creates clinic licence and invites clinic owner; owner privately sets their own password and manages clinic staff.
- Expiry/suspension blocks access to the affected clinic but preserves its stored data. Renewal restores access.
- Renewal uses calendar-month arithmetic, not fixed 30-day approximations.
- Early renewal stacks the next term after the current expiry and must not interrupt access during the already-paid term.
- Existing staging clinics are grandfathered as legacy-active until assigned term licences.

## 4. Application work completed or integrated in the recent sessions

### 4.1 Multi-clinic identity and workspace selection

- Added shared active-clinic resolution in `web/src/lib/active-practice.ts`.
- The helper validates the selected clinic against the signed-in user's active memberships and chooses a safe active membership when needed.
- Added server action `switchActivePractice` in `web/src/app/actions/practice.ts`; it verifies membership and sets a server-managed clinic-selection cookie.
- Dashboard receives the user's memberships, clinic options and active clinic. The clinic selector is shown when the user belongs to more than one clinic.
- The selected clinic persists while navigating through app routes.
- Converted major pages and server actions to use the shared active-clinic context, including appointments, inventory, laboratory, reports, activity, settings, clinical records, treatment plans, patients, patient detail/FDI chart, billing and team.
- Patient registration and key write actions are scoped to the active clinic. Billing actions verify that the submitted clinic matches the user's active membership.
- The dashboard selector is the main workspace switch point; some individual module selectors were removed to avoid conflicting clinic context.
- Important caveat to revisit: an expired/suspended clinic is filtered from active memberships, so it may not appear as an option beside a user's other active clinics. Ensure status visibility is clear without blocking access to a different valid clinic.

### 4.2 Central licensing implementation

Main files:
- `web/supabase/migrations/0040_central_clinic_licensing.sql`
- `web/src/app/platform/licences/actions.ts`
- `web/src/app/platform/licences/page.tsx`
- `web/src/app/license-status/page.tsx`

Implemented:
- Central platform licence administration.
- One licence record per clinic, with supported plan durations and active/suspended status.
- Legacy-active backfill for existing practices.
- Server-only service-role operations for platform administration.
- Clinic creation, licence assignment, owner invitation/attachment, renewal, suspension and activation flows.
- Clinic licence status enforcement in membership/role helper functions.
- Clinic-specific licence status page and routing.
- Platform admin allowlist uses `POCKETDENTAL_PLATFORM_ADMIN_EMAILS` on the server/Worker. This is for access to central platform licence administration only; it is not the list of clinic doctors or clinic staff.
- Clinic owners invite/manage their own staff through the Team area; ordinary doctors do not need platform-admin allowlist access.

### 4.3 Licensing correctness and safety fixes

- Owner account lookup now paginates through Supabase Auth users in batches of 1,000 until a match is found or there are no more users. The batch size is not a clinic limit and does not cap the number of clinics.
- Licence routing was corrected so expired/suspended or unavailable memberships go through `/license-status`, rather than being incorrectly redirected to clinic setup.
- Early renewal metadata now sets `starts_at` to the effective stacked start date, matching the expiry calculation.
- Migration 0042 changes `is_practice_license_active(target_practice uuid)` so a future `starts_at` value for an early-renewed next term does not interrupt access during the still-valid current term. A null expiry remains legacy-active.
- Licence changes require audit records. If the audit insert fails, the licence update is rolled back. Rollback errors are surfaced rather than silently reported as success.
- Clinic provisioning cleanup failures now raise an explicit error and identify the clinic requiring verification before retry; the system must not falsely claim that rollback succeeded.
- Licence updates use optimistic concurrency on `updated_at`. If another administrator changed the licence, the operation asks the administrator to reload instead of overwriting newer changes. Rollback is also guarded so it cannot overwrite a newer update.

### 4.4 Team-management security

- Migration 0041 scopes team-member role/active changes to the exact selected clinic.
- The app passes `expected_practice` from the selected membership to the `manage_practice_member` RPC.
- The RPC checks authentication, non-null clinic and role, allowed roles, target membership ownership by that clinic, active clinic licence, actor owner/admin authority, and restrictions on self/owner/admin changes.
- The update is scoped to both the target membership ID and expected clinic ID; audit logging is included.
- Public/anonymous execution is revoked and authenticated execution is granted.
- A follow-up SQL fix explicitly rejects null `new_role`.

### 4.5 Dental chart, imaging and clinical workspace context

The broader PRO clinical workspace work already present in the branch includes:
- Interactive FDI tooth chart with tooth-surface selection and lifecycle states.
- Clinical finding lifecycle tracking and preservation of original chart author, with latest editor tracking.
- Links from planned findings to treatment estimates and from completed chart procedures to invoices, including prefilled handoffs and duplicate-invoice protection.
- Role-aware billing handoff permissions.
- Private patient-linked RVG/radiograph storage, secure upload, signature validation, image viewer and tooth-filtered radiograph history.
- WhatsApp patient reminder link with phone normalization and appointment-aware messaging.
- Clinical workspace migration bundle and secure patient imaging policies.

Do not assume any new UI request is complete solely because it was discussed. Verify the actual branch and staging app before reporting it as implemented.

## 5. Database migration status — staging

The user confirmed successful application in the **staging** Supabase SQL Editor:
- `0040_central_clinic_licensing.sql`
- `0041_scope_team_management_to_licensed_clinic.sql`
- `0042_preserve_access_during_early_renewal.sql`

Earlier staging migration `0039_clinic_activity_feed.sql` was also confirmed applied successfully.

Never apply these to production without explicit approval.

## 6. Important commits and CI evidence

Recent relevant commits on the feature branch (full SHA):
- `b8ea8d4f90a8d01c4d9ed95da2083677e8c3dafd` — central licensing migration/server actions.
- `747845add6dc0e250bac9fc91c83fef04415d757` — paginate clinic owner account lookup.
- `0ba17644af069a5500bf974536a114c7c9eb4edb` — route licence status redirects correctly.
- `46dfb7a3d436f7c2af92e70836fe488c7f475706` — staging workflow preflight checks for required licensing secrets.
- `96e2b3e1aeb4ed4d4f0bc67b15faeb1cbd8bee68` — include staging deploy workflow in CI path filter.
- `ca470221d9a57f12d5bddbbfd63f97d0e1576b79` — align renewal start date with stacked expiry.
- `761dc5b5fb17ff7f794856b566ec93881afd30e4` — preserve access during early renewal (migration 0042).
- `85b851b5e3fb9c8b24ada43d53756ed05e5e12a2` — require audit records for licence changes (follow-up also completed field restoration).
- `01cff0318824a81e32e90bc6ade4e765c2ee50e9` — surface clinic provisioning rollback failures.
- `febdc8d6bf67ad86c82db48ddc9472facf0e9b67` — protect concurrent licence updates.

Verified CI runs:
- `51390258727` — multi-clinic membership reference fix passed.
- `51391279363` — team-management migration security fix passed.
- `51392346097` — owner lookup pagination passed.
- `51394000511` — licence-status redirect correction passed.
- `51396015428` — staging workflow path filter and CI passed.
- `51397495174` — renewal date alignment passed.
- `51401235744` — early-renewal access migration passed.
- `51406633171` — audit-record reliability change passed; note that CI association to the subsequent small follow-up field-selection correction was not independently established.
- `51408541540` — provisioning rollback failure handling passed.
- `51410200517` — concurrent licence update protection passed.

The latest confirmed CI run above is successful. CI success does not mean the staging Worker has been deployed.

## 7. Staging deployment setup and current checkpoint (2026-12-24)

Workflow:
- `.github/workflows/deploy-staging.yml`
- Workflow name: `POCKETDENTAL PRO Staging Deploy`
- Manual trigger (`workflow_dispatch`) on `feature/pocketdental-pro-3d`.
- It checks out the feature branch, configures Node, validates staging variables and required licence secrets, installs dependencies, runs typecheck, sets server-only Worker secrets using Wrangler, and deploys the preview Worker.

Expected GitHub Actions secrets:
- Repository secret `STAGING_SUPABASE_SERVICE_ROLE_KEY`.
- Repository secret `STAGING_PLATFORM_ADMIN_EMAILS` (workflow maps this into Worker variable `POCKETDENTAL_PLATFORM_ADMIN_EMAILS`).
- Environment `staging` secrets: `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `STAGING_SITE_URL`, `STAGING_SUPABASE_PUBLISHABLE_KEY`, `STAGING_SUPABASE_URL`.
- Other pre-existing repository secrets include Firebase configuration secrets; do not expose their values.

Deployment troubleshooting and verified result:
- Earlier run `51416198435` failed at **Verify required staging licensing secrets** because `STAGING_PLATFORM_ADMIN_EMAILS` was empty. The repository previously contained a similarly named but incorrect secret `POCKETDENTAL_PLATFORM_ADMIN_EMAILS`.
- User added the exact **Repository secret** `STAGING_PLATFORM_ADMIN_EMAILS`. Do not copy secret values into this file or ask the user to share the service-role key.
- **Successful staging deployment:** run `51419490694` (workflow run #37), triggered manually on `feature/pocketdental-pro-3d`.
- Run URL: https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/51419490694
- Deployed commit: `febdc8d6bf67ad86c82db48ddc9472facf0e9b67`.
- Job `Build and deploy staging preview only` completed with conclusion `success`; all 9 substantive steps succeeded: checkout, Node setup, staging environment, licensing secret preflight, dependency installation, typecheck, Worker secret setup, OpenNext build and Cloudflare deploy.
- Logs confirmed both `SUPABASE_SERVICE_ROLE_KEY` and `POCKETDENTAL_PLATFORM_ADMIN_EMAILS` were successfully uploaded as secrets to Worker `pocketdental-pro-preview`; values were masked.
- Next.js 15.5.31 build succeeded; OpenNext build completed; Wrangler uploaded assets and deployed the Worker.
- Cloudflare reported Worker version ID `401b28c7-134f-4a9e-a1f7-9a7d6f85ef4a`.
- Staging URL: https://pocketdental-pro-preview.ezygames1234.workers.dev
- **Status:** staging deployment is confirmed successful by GitHub Actions and Cloudflare deployment output. Browser-level verification of sign-in, clinic workflows and multi-clinic isolation is still pending. Do not imply these user flows have already been tested.
- Continue with staging-only functional verification using synthetic data. Production remains untouched.

## 8. Product UI request to verify

The user requested:
- Place **DENTAL INTELLIGENCE** below the clinic module and **Workspace status** in the current UI/UX layout.
- In Dental Intelligence, use more than one stable knowledge source, not only one source.
- Add a separate **Indian Dental News** button/section with recent updates and daily refresh.

There was earlier user feedback that the requested implementation was not visible in the app and needed rechecking. Treat this as an outstanding verification item unless the current branch and staging UI demonstrate it is complete. Do not claim the feature is implemented based only on the request.

## 9. Next recommended work sequence

1. Verify the new repository secret by rerunning the staging deploy workflow; do not ask the user to reveal any secret.
2. Confirm the run reaches and passes dependency installation, typecheck, Worker secret setup, build and Cloudflare deployment.
3. Verify the staging preview URL and basic health/login flow, using only staging/synthetic data.
4. Test central platform admin access and clinic creation/owner invitation in staging.
5. Test one user belonging to multiple clinics: switch clinics, confirm each clinic's patient/appointment/billing/chart data remains isolated, and confirm an expired/suspended clinic does not block another active clinic.
6. Test early renewal, expiry, suspension, reactivation and audit-log failure/concurrency safeguards.
7. Recheck the Dental Intelligence and Indian Dental News UI request against the actual running staging app.
8. Keep production and the Windows offline/Electron app untouched.

## 10. Terminology for future status reports

- **Committed:** changes exist in the Git branch.
- **CI-verified:** the relevant GitHub Actions checks passed for the commit.
- **Staging-deployed:** the staging deployment workflow completed successfully and the deployed preview was verified.
- **Production-deployed:** only after explicit user approval and verified production deployment.

Never conflate these states.


## 11. Latest invitation-email rate-limit issue (2026-12-24)

### Current observed result
- The latest code change added clinic-provisioning failure diagnostics:
  - `0814c74a6abd54213f3d08d697f91a1feee70d61` — add safe stage/code/message diagnostics for clinic provisioning failures.
  - `71920aadab9187121a5e9c4fc63833ea941e1273` — catch clinic-creation action failures and return a readable error to the platform licences page while preserving Next.js redirect behavior.
  - `cca3985987b1b73ec2ae59f5dcb974462de91760` — show the returned clinic-creation error on the platform licences page.
- CI run `51448857745` passed for exact head SHA `cca3985987b1b73ec2ae59f5dcb974462de91760`.
- Staging deployment run `51449522248` completed successfully for that same SHA:
  https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/51449522248
- User tested clinic creation and the page displayed:
  `Clinic creation failed. Clinic was rolled back because the owner invitation could not be sent: email rate limit exceeded. No further attempt is needed until this message is reviewed.`
- This confirms the provisioning flow reached Supabase Auth's owner-invitation email send step. The email send was rejected due to a rate limit, and the current cleanup path rolled back the newly created clinic. Do not assume a clinic from this failed attempt exists; do not repeat clinic creation until checking the clinic list first.
- The email limit is a temporary Auth email-delivery/provider limit, not a limit on clinic count or licence duration. Exact reset timing for this project/provider has not been independently verified. The user was advised to wait before another attempt and to configure custom SMTP for reliable invitations.

### Important next engineering decision
- Review `web/src/app/platform/licences/actions.ts` around clinic provisioning, invitation-row creation, `inviteUserByEmail`, and `cleanup()`.
- Current behavior deletes the clinic/licence/invitation if the Auth invitation email cannot be sent. Consider changing this safely so a transient email-delivery failure does **not** destroy a successfully created clinic and licence: retain the pending invitation record, show a clear “clinic created; invitation email pending” warning, and provide a deliberate resend path after email delivery is restored.
- Before changing this behavior, inspect the full transaction/order and database constraints, ensure pending invitations cannot create duplicate clinics or duplicate memberships, and add tests. Do not silently leave a partially provisioned clinic without clear status.
- Do not ask the user to create the same clinic again. First inspect the staging clinic list and confirm whether any record remains from the failed attempt.

### Email provider / operational boundary
- Custom SMTP is configured in the **staging Supabase Auth project settings**, not by putting SMTP credentials into application source code.
- A provider account and verified sender domain may be needed. Never ask the user to paste SMTP passwords, API keys, or service-role keys into chat. Guide the user through the provider dashboard and Supabase settings one step at a time; use secure secret-entry fields only.
- Keep all email-provider work limited to staging project `pocketdental-pro-staging`. Do not modify production Supabase project `pocketdental-pro`.
- Do not retry invitations repeatedly while the rate limit is active. Do not claim an exact reset time unless verified from the active provider/project settings.

### Next action
1. Inspect the current staging clinic list before any retry.
2. Inspect and improve the provisioning/invitation failure handling as described above, with tests and CI.
3. Configure custom SMTP for staging, then send one controlled test invitation.
4. Verify the one-time invitation callback and private password-setup flow end-to-end. Each doctor must use their own account/password; never share passwords.

## 11. Owner invitation email rate-limit handling (2026-12-24)

- Staging reported: `email rate limit exceeded` while creating a clinic for a new owner.
- Supabase's built-in Auth email provider currently documents a project-wide limit of 2 emails per hour across Auth email-sending endpoints. Invitations, password resets and other Auth emails share this limit. The limit applies on every plan; configure custom SMTP or a Send Email Auth Hook for higher-volume delivery. The precise next reset time cannot be inferred from the error alone.
- Code correction on `feature/pocketdental-pro-3d`:
  - If sending a new clinic owner's invitation fails, preserve the already-created clinic, licence, audit record and pending invitation instead of deleting the clinic.
  - Platform licence page shows a warning that clinic/licence creation succeeded but email delivery failed.
  - Platform licence page lists pending owner invitations and provides a retry action that resends the email for the existing invitation; it does not create another clinic or licence.
- Commits:
  - `2b44d81375e39c8179b27663fc946d8a34c7f76a` — preserve clinic when owner invitation email is rate limited.
  - `68262e528cd40813d58a60e12debfcce6cb326a2` — show and retry pending clinic owner invitations.
- Status at handover: committed to feature branch; CI and staging deployment not yet verified for these commits. No Supabase Auth configuration was changed. Production remains untouched.
- Next: run CI, deploy staging only after explicit user approval, then configure custom SMTP for the staging Supabase project if the user wants to send invitations to arbitrary owner addresses reliably. Do not disable email confirmation as a workaround.



## 12. Existing account owner-invitation correction (2026-12-24)

- User retried the pending owner invitation for Sreeshtti Dental clinic and Supabase returned: `A user with this email address has already been registered`. Clinic and 3-month licence remain intact; pending invitation remains intact.
- Root cause in the app flow: the clinic was created when the email did not resolve to an existing Auth user, so a pending owner invitation was saved. The recipient subsequently registered independently. The resend action still called `inviteUserByEmail`, which cannot invite an already-registered Auth identity.
- Updated `web/src/app/platform/licences/actions.ts` in commit `0db3029e1fd1b6bfe0a13b2ebd9548be6f6ccc54`: resend now searches Auth users in pages; if the exact email exists and is verified, it upserts that user as owner for the pending clinic, marks the invitation accepted, writes an audit record, and redirects with a linked-success state. If the account exists but email is unverified, it stops and preserves the pending invitation/licence. If no account exists, it retains the normal email invitation path.
- Updated `web/src/app/platform/licences/page.tsx` in commit `6523f0cf75871bd4f22a0649122b6e157a3237ea`: displays the distinct existing-account-linked success message and clarifies the pending action checks for an existing account before sending email.
- Both commits are on `feature/pocketdental-pro-3d`. CI and staging deployment for these two commits are **not yet verified**. Do not tell the user to retry until the new staging code is deployed.
- Production and production Supabase remain untouched. No clinic, licence, or patient data was changed by these code commits.

- Follow-up audit attribution correction: commit `ed563b0ed6e72b0b170770599a7e4caa24036d40` records the platform administrator as the actor for the owner-link audit event (rather than the linked owner). The final code head is this commit plus the page and memory commits that follow; check CI against the latest branch head before staging deployment.


## 13. Patient registration training and contextual help (2026-12-24)

User requested a detailed Lesson 2 Patient Registration PDF plus first-time animated walkthrough popups and persistent floating help on the Patients module.

Implemented on `feature/pocketdental-pro-3d`:
- `web/src/app/patients/patient-registration-help.tsx`: first-run guided tour covering the actual form anchors in order: full name, mobile, DOB, gender, branch, phone relationship, address, emergency contact, medical alerts, Register patient. Each step explains purpose, how to use, example and next action. Supports Back, Next, Skip, Finish and restart.
- The tour uses browser localStorage key `pd-patients-tour-v1`; first-run status is per browser/device, not synced across accounts/devices. Users can restart via the floating Help launcher.
- `web/src/app/patients/page.tsx`: wires the help component only when the registration form is available and adds the submit button anchor.
- `web/src/app/globals.css`: adds animated tour card, field highlight, floating Help dock, responsive layout, reduced-motion support and printable guide styling.
- `web/src/app/guides/patient-registration/page.tsx`: printable in-app field guide; browser Print -> Save as PDF is available from that page.
- A separate ChatGPT-generated training PDF was delivered in the conversation as `PocketDental_PRO_Patient_Registration_Training.pdf`; it is not yet stored in the repository's public assets.

Latest implementation commit: `703081464762b94c372f97e19318b84401d43947`.
CI run `51611033939` passed for that exact commit (typecheck, build and Cloudflare OpenNext build all succeeded).
- Earlier CI attempts exposed TypeScript nullable-step errors; those were corrected before the passing run.
- Staging deployment has NOT been run for this feature. Do not claim it is live on the preview URL until the staging workflow is run and the browser UI is verified.
- User-provided module URL: `https://pocketdental-pro-preview.ezygames1234.workers.dev/patients`.
- Next: deploy to staging only after explicit approval (if not already understood from the user's implementation request), then verify first-time tour, skip/restart behavior, all 10 anchors, floating help, printable guide route, mobile/responsive layout, reduced motion, and no interference with registration. Use synthetic patient data only. Production remains untouched.
