# POCKETDENTAL PRO — Complete Project Memory & Handover

_Last updated: 2026-12-12 (Asia/Kolkata); historical baseline retained below._

This file is the durable project handover for future development sessions. Read it before changing code, migrations, deployment configuration, or product behavior. Update it whenever a material decision, implementation, migration, deployment, or validation result changes.

## 1. Product identity

- Product name: **POCKETDENTAL PRO** (web app and Android app).
- Product owner/company website for documentation and branding: **www.svanamsofts.com** (user-provided attribution; not independently verified here).
- GitHub repository: `ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO`
- Local Windows workspace: `E:\POCKETDENTAL_PRO`
- Local repository checkout: `E:\POCKETDENTAL_PRO\source`
- Web application root: `E:\POCKETDENTAL_PRO\source\web`
- Main production branch: `main`
- Active development branch: `feature/patient-tooth-explanation`
- Open pull request: [PR #4 — Add patient tooth explanation and matched RVG comparison](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/pull/4)
- Production Worker URL: https://ezygames1234-cyber-pocketdental-pro.ezygames1234.workers.dev
- Original safety backup: `E:\POCKETDENTAL_PRO\BACKUPS\POCKETDENTALPRO_ORIGINAL_20261206_010301`

## 2. Operating rules for future work

1. Preserve working functionality. Prefer small, targeted, reviewable changes over rewrites.
2. Back up before risky changes, especially schema, authentication, deployment, and data lifecycle changes.
3. Work on `feature/patient-tooth-explanation` unless the user explicitly chooses another branch.
4. Keep PR #4 open and unmerged until staging validation and all agreed acceptance tests pass.
5. Do not deploy to production while the PR is under validation.
6. Never claim to have run commands on the user's Windows PC, committed local changes, applied migrations, or deployed unless a tool actually did so.
7. Do not ask the user to paste passwords, service-role keys, API tokens, or other secrets into chat. Never put production credentials in Preview configuration.
8. Use synthetic patient data in staging. Protect previews with Cloudflare Access before any real patient information is used.
9. Keep clinical chart data as the source of truth. Patient-facing visualizations must not silently change clinical records.
10. Avoid duplicate modules: inspect and extend the existing chart, radiograph, treatment plan, and billing flows.
11. The user prefers concise, concrete PowerShell instructions and continuous forward progress without repeated setup questions.

## 3. Product goals and clinical workflow

POCKETDENTAL PRO is intended to provide a practical dental clinic workflow, including patient registration, clinical charting, treatment planning, radiographs, appointments, staff/roles, inventory/laboratory workflows, and billing.

The current feature focus is a patient-friendly tooth explanation experience attached to the existing FDI chart:

1. Dentist records a clinical finding on the patient's existing 2D FDI tooth/surface chart.
2. Dentist opens the patient explanation action for that finding.
3. The patient explanation shows the selected tooth, a 3D anatomical model where supported, and a clear explanation of the recorded finding.
4. The clinician can compare the same patient's relevant RVG/radiograph where a valid match exists.
5. Treatment recommendation and estimate remain connected to the charted finding.
6. Treatment progress is recorded through the existing treatment-plan workflow.
7. Billing remains linked to completed clinical work, with server-side validation.

### Clinical safety and data rules

- The existing 2D FDI chart remains the clinical source of truth for tooth selection, surface selection, finding, planned/completed status, treatment-plan linkage, estimate, and billing.
- The 3D view is an explanatory aid, not a replacement for the 2D chart and not a diagnostic system.
- Never describe an illustrative or generic tooth image as the patient's actual X-ray or actual anatomy.
- Only show a patient's own radiographs. Match by the same patient and FDI tooth. If multiple matches exist, allow date selection.
- If no matching X-ray exists, say so clearly and provide a path to the patient's radiograph section.
- Do not claim automatic AI diagnosis.
- Any patient-facing treatment visualization must be clearly illustrative and must not imply a guaranteed clinical outcome.
- Billing currently represents an MVP workflow. Do not describe it as a fully GST-compliant tax invoice generator without appropriate accounting/tax review.

## 4. Current implementation in PR #4

The feature branch currently includes:

- Patient explanation action for a recorded FDI finding: **“Explain to patient · 2D + X-ray”**.
- Same-patient, same-FDI-tooth radiograph matching.
- Date selection when multiple matching radiographs are available.
- A clear no-matching-radiograph state and navigation to the patient's radiograph section.
- Three.js, GLTFLoader, and OrbitControls integration.
- A licensed GLB dental model at `web/public/models/teeth.glb`.
- Interactive 3D tooth viewing with rotation/zoom and selected-tooth highlighting.
- Existing treatment estimate and invoice navigation preserved.
- Selected FDI surface is now carried into the treatment-plan URL, displayed on the estimate using the linked source chart row, and included in the invoice description.
- Patient workspace now displays the append-only FDI chart event history when migration 0027 is installed.

Relevant source files:

- `web/src/app/patients/[id]/tooth-3d-viewer.tsx`
- `web/src/app/patients/[id]/fdi-surface-chart.tsx`
- `web/src/app/patients/[id]/radiographs.tsx`
- `web/src/app/patients/[id]/radiograph-actions.ts`

The feature branch has been reported as 12 commits ahead of `main`, 0 behind, with 7 changed files at the time of this handover. Confirm live GitHub state before relying on those counts.

### Known feature gaps (do not mistake these for completed functionality)

- 3D highlighting currently identifies the whole tooth, not a separately segmented anatomical surface.
- The selected surface remains available in the 2D chart and text, but the 3D GLB is not segmented for individual surface highlighting.
- No complete procedure animation/illustration library yet (filling, crown, root canal, etc.).
- No before/after comparison experience yet.
- No polished dedicated patient presentation mode yet.
- The current model does not cover primary teeth and third molars; unsupported cases need a clear fallback.
- No DICOM integration or direct USB/RVG device capture. Current upload support is JPEG/PNG/WebP up to 20 MB.
- The radiograph viewer has brightness, contrast, and invert controls and can open the original image in a new tab; robust in-popup zoom still needs review.
- Patient workspace radiograph retrieval now pages through all matching rows in stable batches of 100 ordered by `created_at` and `id`; verify this against a staging dataset with more than 30 images.
- Treatment-plan estimates now display the surface from the linked source chart row; verify this end-to-end on staging.
- The chart upsert path remains a current-state projection and can update the existing row for the same tooth/surface/finding. Migration 0027 adds an append-only event record for every insert/update; verify this on staging.
- Some audit-log insertion errors are ignored by actions and need explicit handling.
- Migration 0027 blocks lifecycle regression from COMPLETED and PLANNED to earlier states. Explicit correction/reversal workflow remains future work.

## 5. Database and migrations

Migrations already present on GitHub `main` and the feature branch at last inspection:

- `0001_initial_schema.sql`
- `0002_role_based_access.sql`
- `0003_clinic_settings.sql`
- `0004_patient_registration.sql`
- `0005_branch_contact_fields.sql`
- `0006_clinical_workspace.sql`
- `0007_treatment_plans.sql`
- `0008_treatment_plan_submission_guard.sql`
- `0009_billing_invoices_payments.sql`
- `0010_team_role_management.sql`
- `0011_inventory_management.sql`
- `0012_laboratory_management.sql`
- `0013_branches_read_grant.sql`
- `0014_laboratory_transition_verification.sql`
- `0015_appointments_read_grant.sql`
- `0016_dentist_appointment_overlap_guard.sql`
- `0017_appointment_write_grants.sql`
- `0018_appointment_submission_idempotency.sql`
- `0019_staff_invitations.sql`
- `0020_verified_invitation_acceptance.sql`
- `0021_remove_legacy_invitation_rpc.sql`
- `0022_practices_read_grant.sql`
- `0023_tooth_surface_items.sql`
- `0024_chart_billing_handoff.sql`
- `0025_patient_radiographs.sql`
- `0026_billing_chart_validation.sql`
- `0027_tooth_surface_item_event_history.sql` (new on the active feature branch; not yet applied to staging)

The initial schema and migrations cover the clinic foundation, role-based access, settings, patient registration, clinical workspace, treatment plans, billing, staff, inventory, laboratory, appointments, and related permissions/guards.

### Important migration/code constraints

- Migration 0023 defines `updated_by uuid NOT NULL`; update triggers set it on update, but insert paths must provide it.
- Migration 0024 adds chart-source foreign-key linkage and a unique partial index.
- Migration 0025 creates the private radiograph storage bucket `pocketdental-rvg` and clinic-scoped storage access policies.
- Migration 0026 adds the `can_invoice_completed_surface_item` RPC using `SECURITY DEFINER` and `has_practice_role`.
- Treatment-plan creation validates that the linked chart source is PLANNED and belongs to the same patient and practice.
- Billing validates completed chart work for the same patient/practice and an authorized billing role.
- Treatment-plan and invoice source uniqueness currently constrain a chart source to one plan/invoice; review intended business behavior before changing this.
- `advanceTreatmentSitting` uses compare-and-set on the old `sittings_completed` value. Preserve this concurrency protection.

### Migration 0027 — append-only chart event history

Added on the active feature branch; not yet applied or validated against staging:

- Adds append-only chart event/history records for chart creation and updates, including actor, practice, patient, FDI tooth, surface, finding, lifecycle state, notes, and timestamp.
- Preserve actor, practice, patient, FDI tooth, surface, finding/procedure, old/new lifecycle state, timestamp, and relevant source references.
- Use server-side authorization and tenant scoping.
- Do not silently rewrite historical events.
- Prevents silent lifecycle regression from COMPLETED and PLANNED to earlier states; a separate explicit correction workflow remains future work.
- Keep the current chart row as the current-state projection if that is the least disruptive approach.
- Add SQL/integration tests for authorization, tenant isolation, duplicate submissions, concurrency, event immutability, and valid/invalid lifecycle transitions before staging rollout.
- Review audit-log error handling and fail safely where auditability is required.
- Do not edit or renumber old migrations; add a new migration.

## 6. Supabase environments

### Production project — do not use for preview/testing

- URL: `https://pkvhykmtdqjynyldyrpq.supabase.co`
- This is the existing production Supabase project.
- Keep production environment variables unchanged during staging setup.

### Staging project — use for preview and validation

- Name: `pocketdental-pro-staging`
- Project ref: `fhbhmozmjqtqkvaoflgy`
- URL: `https://fhbhmozmjqtqkvaoflgy.supabase.co`
- Status at last report: Healthy, Nano, Free, no migrations applied yet.

Cloudflare Preview Base should use staging-only values:

- `NEXT_PUBLIC_SUPABASE_URL=https://fhbhmozmjqtqkvaoflgy.supabase.co`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: staging project's publishable key.
- `SUPABASE_SERVICE_ROLE_KEY`: staging-only secret/service role key, only if required by server code.
- `NEXT_PUBLIC_SITE_URL`: the preview URL, not the production URL.

Never paste or commit credentials. Never put production keys or production database URLs into Preview. Do not point Preview's `WORKER_SELF_REFERENCE` service binding to the production Worker. Service bindings target deployed Workers; omit if unused or use a separate staging Worker after source inspection. Check whether the `IMAGES` binding is actually used before configuring it.

### Supabase CLI setup status

- On the user's Windows machine, `supabase --version` was not recognized.
- A safe one-off check was recommended: `npx --yes supabase@latest --version` (Node.js >=20).
- Supabase CLI v3 changes remote DB behavior: explicitly target remote staging with `--remote=fhbhmozmjqtqkvaoflgy`; do not assume remote is the default.
- A dry-run must clearly show the staging target and intended migrations before applying anything.
- Local migration folder previously showed only migrations 0001–0018, while GitHub has 0001–0026. The local checkout may be stale.
- Local `web/supabase/config.toml` was absent at last inspection.
- The feature branch did not have `web/supabase/config.toml` or `config.jsonc` at last inspection.
- Do not run `supabase init` blindly over an existing migrations directory. Inspect CLI v3 init behavior and preserve all existing migrations.
- Do not run `db push` until branch checkout is reconciled, CLI/config are ready, and dry-run confirms the correct staging project and ordered migration set.
- Apply all migrations 0001–0026 to the empty staging project in order only after the dry-run is verified. Then test migration behavior and storage policies.

## 7. Cloudflare deployment and adapter

Production Worker:

- `https://ezygames1234-cyber-pocketdental-pro.ezygames1234.workers.dev`
- Production branch: `main`
- Workers Builds repository: `ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO`
- Root directory: `/web`
- Build command currently reported: `npm run build`
- Deploy command currently reported: `npx wrangler deploy --keep-vars`
- Include paths: `*`
- Exclude paths: `node_modules/**`, `.git/`

Production environment currently reported:

- `NEXT_PUBLIC_SITE_URL` set to production Worker URL.
- `NEXT_PUBLIC_SUPABASE_URL` points to production Supabase.
- Production publishable key and service-role key configured as secrets.
- `IMAGES` binding configured.
- `WORKER_SELF_REFERENCE` binding points to production Worker.
- Runtime compatibility flag reported: `global_fetch_strictly_public`; inspect current settings before changing.

### Known Cloudflare build problem

The Next.js build itself succeeded (Next.js 15.5.29, TypeScript/lint, static generation 18/18), but the feature-branch preview deployment failed after build with:

`Your Wrangler configuration is missing a previews block to run this command.`

At last inspection:

- No `web/wrangler.toml`, `web/wrangler.jsonc`, `web/wrangler.json`, or root Wrangler config existed in the GitHub branch/main.
- Wrangler was not a dependency in `web/package.json`; npx fetched Wrangler 4.171.0.
- `@opennextjs/cloudflare` was not a dependency.
- The current Workers Builds deployment commands do not appear to be a complete Next.js-on-Workers adapter setup.

### Recommended deployment direction

For this existing Next.js 15 application, evaluate the OpenNext Cloudflare adapter rather than adding only an empty `previews` block. Cloudflare also recommends vinext for new projects, but OpenNext is the compatibility route to maintain an existing Next.js application.

Expected OpenNext pieces (verify current package versions and official docs before editing):

- Add `@opennextjs/cloudflare`.
- Add `wrangler` as a dev dependency.
- Add `open-next.config.ts` using `defineCloudflareConfig`.
- Add a `wrangler.jsonc` with `main: ".open-next/worker.js"`, `compatibility_flags: ["nodejs_compat"]`, a supported compatibility date, assets directory `.open-next/assets`, and `ASSETS` binding.
- Update scripts to use OpenNext build/preview/deploy commands.
- Generate Cloudflare types where appropriate.

Do not copy a guessed config. First inspect the complete web package, Next.js configuration, source references to `IMAGES` and `WORKER_SELF_REFERENCE`, required environment bindings, image handling, and any Next.js features unsupported by the adapter. Ensure preview bindings point only to staging resources. Test the preview path end-to-end before merging.

### Credential hygiene

A Cloudflare API token was pasted into a dashboard text area during earlier setup. Treat that token as exposed: revoke/rotate it and update the appropriate GitHub secret/Cloudflare setting. Never reproduce the token in project memory, source code, logs, or chat.

## 8. CI and PR state at last confirmed check

- PR #4 remains open and unmerged.
- Feature branch: `feature/patient-tooth-explanation`.
- CI run #130, run ID `47569907821`, on commit `db2795531025bd4bf72d4775b996e925784d41fa`, completed successfully.
- Passed checks included dependency install, TypeScript typecheck, and production build.
- Commit `db27955`: `Add licensed 3D dental anatomy model asset`.
- A diagnostic report previously mentioned version 1.1 / versionCode 3 in a separate Android context; it is not relevant to this web project.
- Re-check live GitHub status and rerun CI after every material code/config/migration change.

## 9. Required acceptance tests before PR merge

Use staging only and synthetic patient records.

### Environment and migration validation
- Confirm local checkout is on the feature branch and fast-forwarded to origin.
- Confirm all expected migration files 0001–0026 exist locally and match GitHub.
- Confirm Supabase CLI version and configuration.
- Dry-run explicitly targeting project ref `fhbhmozmjqtqkvaoflgy`.
- Apply migrations only after dry-run is clean.
- Verify schema, RLS, role helpers, private bucket, and storage policies.

### Patient, chart, and clinical workflow
- Register/open a synthetic patient.
- Chart a finding on an FDI tooth and specific surface.
- Confirm persisted chart data is scoped to the correct patient/practice.
- Confirm existing chart state is not lost on repeated edits.
- Verify unauthorized staff cannot edit another practice's records.
- Verify lifecycle transitions and audit events.

### Patient explanation and 3D
- Open the explanation from a charted finding.
- Verify the correct FDI tooth and selected surface are displayed.
- Verify 3D rotation/zoom, model loading, and unsupported-tooth fallback.
- Confirm no misleading claim of surface-level 3D segmentation where not available.
- Verify the patient-facing explanation is understandable and clinically cautious.
- Verify presentation mode does not expose staff-only controls or unrelated patient data.

### Radiographs
- Upload a synthetic patient's own JPEG/PNG/WebP radiograph.
- Verify private storage and clinic access control.
- Verify same-patient and same-FDI-tooth matching.
- Verify multiple-match date selection.
- Verify no-match state.
- Verify a different patient's image can never be returned.
- Test pagination/older images after retrieval limit is addressed.
- Verify brightness/contrast/invert and safe image viewing.

### Treatment plan, estimate, progress, billing
- Create a plan from a valid PLANNED chart source.
- Reject source rows from another patient or practice, and reject non-PLANNED rows.
- Verify tooth and surface are visible in estimate and treatment details.
- Advance sittings and test concurrent updates; preserve compare-and-set behavior.
- Verify valid completion transitions and prevent accidental completed-to-planned regression.
- Create invoice only for a completed chart source and authorized billing role.
- Reject invoice attempts for incomplete findings, other patients/practices, or unauthorized roles.
- Verify audit failures are visible and handled safely.
- Verify existing treatment estimate/invoice links continue to work.

### Cloudflare preview
- Preview is protected by Cloudflare Access.
- Preview uses staging Supabase credentials only.
- No production service binding or production database access from preview.
- Confirm all required image/service bindings are understood and configured.
- Test login/session, server actions, image loading, radiograph upload/read, and all acceptance flows.
- Verify no production data or secrets leak into client bundles or preview logs.

## 10. Immediate next steps (ordered)

1. Obtain the output of the previously supplied PowerShell reconciliation script. It checks the local Git status, fetches origin, fast-forwards the feature branch safely, checks Supabase CLI via npx, counts local migrations, and checks for Supabase config.
2. If the local worktree is dirty, do not overwrite or reset it. Inspect and preserve user changes first.
3. Confirm the local branch contains migrations 0001–0026 and is current with GitHub.
4. Inspect Supabase CLI v3 help and safe initialization/configuration options without touching the migration files.
5. Configure and dry-run staging using explicit project ref `fhbhmozmjqtqkvaoflgy`; only then apply migrations.
6. Audit all migrations 0001–0026 for clean-database ordering, role helper dependencies, RLS, and storage policy dependencies.
7. Inspect the complete web source/package and Cloudflare bindings; implement a complete OpenNext Cloudflare configuration on the feature branch.
8. Add the append-only chart history migration (proposed 0027), safe lifecycle transitions, audit error handling, and surface-aware estimate display.
9. Fix radiograph retrieval pagination and robust image zoom; retain same-patient/same-tooth safeguards.
10. Add patient presentation mode and procedure illustrations as clearly labeled explanatory visuals, not diagnostic outputs.
11. Run CI and the full staging acceptance test matrix.
12. Update PR #4 description/checklist with evidence; merge only after all tests pass and the user authorizes it.
13. Deploy production only after merge and explicit production readiness approval.

## 11. Safe local memory file location

Keep this project memory in the repository at:

`docs/PROJECT_MEMORY.md`

For a local durable copy, keep the same content at:

`E:\POCKETDENTAL_PRO\PROJECT_MEMORY.md`

Optionally also copy it into the repo root as `PROJECT_MEMORY.md` if the team prefers a highly visible entry point. Avoid maintaining multiple independently edited copies; the repository version should be canonical.

## 12. Update protocol

At the end of each meaningful development session, update this document with:

- Date/time and current branch/commit.
- Files changed and why.
- Migrations added/applied (and exact environment).
- CI run/result.
- Preview URL and tests completed.
- Known defects and deferred scope.
- Next exact action.
- Whether PR is still open and whether production is untouched.

Never store credentials, private keys, patient-identifying data, or real patient images in this memory file.


## 13. Live repository audit — 2026-12-06

Verified directly against GitHub during the current session:

- PR #4 is open and not merged. At the first audit snapshot, its head was `9d0f0e52e48d3495f43f8287b64415d116064d08` and the branch was 13 commits ahead of `main`, 0 behind. After correcting the PR description and updating this audit record, the latest PR head is `7b98af4c5090d101440b4c443d3207657641de90` (14 commits in PR). Re-check mergeability and compare counts after CI settles.
- GitHub Actions run #134 passed on an earlier feature snapshot. Run #135 (ID `47574816850`) failed TypeScript after the first pagination edit due to stale tuple destructuring; commit `5e2be17b302f58282e924413864c2f23c6b91ed6` corrected it. Later pagination, event-history UI, and surface-handoff commits still need a fresh CI run; staging and Cloudflare preview remain unvalidated.
- The PR's last Cloudflare Workers build comment reported failure for commit `db27955`, with deployment state `Not deployed`. The reported cause in the earlier investigation was the missing Wrangler previews configuration. Production deployment has not been confirmed or performed by this session.
- The PR description was found stale: actual feature-branch source contains `tooth-3d-viewer.tsx`, Three.js, GLTFLoader, OrbitControls, and the licensed `teeth.glb` asset. The viewer supports rotation/zoom and highlights a whole tooth. It does NOT provide separately segmented surface highlighting. The 2D chart still supplies the surface designation.
- `web/src/app/patients/[id]/page.tsx` currently queries patient radiographs with `.limit(30)`, signs URLs for those returned records, and passes them to both the chart explanation and radiograph workspace. This can omit older matching images. The actual radiograph component supports switching among matching records that were loaded, but does not implement server pagination yet.
- `web/src/app/patients/[id]/radiograph-actions.ts` writes an audit log after successful upload but does not inspect the audit insert error. `web/src/app/patients/[id]/actions.ts` similarly logs some audit failures only to console or ignores them for some clinical actions. These require a deliberate audit reliability design; do not make chart writes appear to fail after a successful clinical write without a reconciliation strategy.
- Migration 0024 adds a unique partial index for one treatment plan and one invoice per source surface item. This behavior needs product confirmation before changing it; do not remove the uniqueness constraint casually.
- The current PR body was identified as inaccurate and should be corrected to describe the interactive 3D viewer and explicit limitations, including the older-X-ray retrieval limit and failed Cloudflare preview.

### Current exact blockers

1. Local machine reconciliation output is still outstanding. No claim is made that the E: drive memory copy, local checkout, or local Supabase CLI setup has been completed.
2. Staging project `fhbhmozmjqtqkvaoflgy` was previously reported empty. No migrations are confirmed applied.
3. Cloudflare preview deployment remains unresolved. Do not add an incomplete Wrangler preview-only block; implement and validate the correct Next.js Workers adapter with staging-only bindings.
4. Older radiograph pagination and complete audit event history remain open work.
5. PR #4 remains open; production remains protected from this feature branch.

### Next exact actions

- Correct PR #4 description to match the actual 3D implementation and limitations.
- Design proper radiograph pagination so the clinician can reach older images and the explanation modal can reliably find all same-patient/same-FDI matches, rather than increasing the arbitrary query limit.
- Design a robust audit strategy and append-only chart event history migration 0027 before editing clinical lifecycle semantics.
- Continue Supabase staging setup only after the user returns local reconciliation output and CLI dry-run is verified against the staging project.
- Continue OpenNext/Cloudflare adapter implementation after inspecting all runtime bindings and package configuration.


### Follow-up repository writes — 2026-12-06

- Updated PR #4 description to accurately describe the interactive 3D viewer, whole-tooth highlighting limitation, same-patient/same-FDI radiograph matching, 30-image retrieval limit, and unresolved Cloudflare preview/staging validation.
- Added this live audit section to project memory. Latest memory update commit: `7b98af4c5090d101440b4c443d3207657641de90`.
- GitHub Actions run #132, ID `47574088258`, was queued for the latest PR head at the time checked. Do not mark it passed until its final conclusion is read.
- PR API reported `mergeable=false` immediately after the PR update. This may be transient while checks recalculate; do not attempt merge. Re-check after CI.

## 12. GitHub-first development automation (2026-12-06)

- The active feature branch is the authoritative development workspace; do not require the user to repeatedly synchronize E: drive for every remote code correction.
- `.github/workflows/web-ci.yml` now runs on pushes to both `main` and `feature/patient-tooth-explanation`, and on pull requests. It installs dependencies, runs `npm run typecheck`, then `npm run build`. Concurrency cancels superseded runs.
- `scripts/sync-and-validate.ps1` preserves known generated local artifacts including `web/tsconfig.tsbuildinfo` before it checks for unexpected local changes. It intentionally refuses to reset or overwrite unknown local work.
- Commit `2900f6a0ca4b1b67595958de792a8b7d6fa41126` normalizes nullable radiograph notes for the viewer prop.
- Commit `e68f8c3e7b96e7cf7f2ba12cd73a70c1d681f0cd` teaches the local sync script to preserve the TypeScript build-info cache.
- Commit `b6d4784cb625e3ee095f66350813450806a25ced` enables feature-branch push CI.
- GitHub Actions run `47577478788` (PR event) and `47577474755` (push event) started for commit `b6d4784...`; dependency installation and TypeScript validation passed, production build was still running at last check. Do not mark build green until run conclusion is success.
- The user's E: drive is not directly controlled by the assistant. Remote GitHub edits and hosted CI can proceed without local sync; local runtime/manual acceptance testing still requires the user or a connected remote execution environment.
- Do not run `npm audit fix --force` without reviewing the dependency tree and planned breaking changes.
- PR #4 remains open and unmerged. No staging migrations or production deployment have been performed.

## 13. Open validation concerns

- Review migration 0027 against actual staging schema before applying. The history trigger relies on `tooth_surface_items.created_by`, `updated_by`, and non-null `notes`, which are present in migration 0023. The composite patient/practice foreign-key pattern also appears in migration 0023; verify the live migration state and constraints before applying.
- Migration 0027's history table has no direct write grants for authenticated users; event creation occurs through a SECURITY DEFINER trigger. Review owner/RLS behavior and consider explicit protection against UPDATE/DELETE if append-only enforcement is required for privileged roles.
- Explicit clinical correction/reversal workflow remains unimplemented; the lifecycle guard should not be mistaken for a complete correction process.
- Staging remains the only permitted target for migration dry-runs and application. Production must remain untouched until all release gates pass.
### Follow-up validation update

- Both GitHub Actions runs for `b6d4784cb625e3ee095f66350813450806a25ced` completed successfully: push run `47577474755` and pull-request run `47577478788`. Dependency installation, TypeScript validation, and Next.js production build all passed on that source snapshot.
- Subsequent documentation-only commit: `fd1f8a469e02e011118898f422fcb4acf743e5e4`.
- Migration 0027 was further hardened in commit `9e75aeb3f179521fc7325a1829b4602124daf2a2`: service-role table DML is explicitly revoked and UPDATE/DELETE attempts are rejected by a database trigger. This migration change has not yet been applied or validated against staging.
- Because migration 0027 changed after the successful CI run, a fresh CI run for the latest feature-branch commit is required before considering the current branch green.
## 14. Cloudflare preview toolchain (2026-12-06)

- Added an isolated OpenNext preview setup without replacing the existing production deployment path: `web/open-next.config.ts`, `web/wrangler.preview.jsonc` targeting the distinct Worker `pocketdental-pro-preview`, and scripts `cf:build`, `cf:preview`, `cf:deploy-preview`.
- Added `@opennextjs/cloudflare` `^1.20.20` and Wrangler `^4.171.0`; upgraded Next.js from `^15.1.6` to `^15.5.29`. The current OpenNext release requires a supported patched Next.js 15 version; do not revert to the earlier 15.1.x line.
- `.gitignore` now excludes OpenNext/Wrangler generated output and local `.dev.vars` files.
- Added `docs/CLOUDFLARE_STAGING_PREVIEW.md`. Preview must use only Supabase staging URL and staging publishable key, synthetic patient/radiograph data, and Cloudflare Access protection. No production secrets are permitted.
- GitHub Actions now runs `npm run cf:build` after the normal Next.js build. CI does not deploy. Existing production Worker settings and production deployment commands were not changed.
- Latest Cloudflare/OpenNext CI run for commit `e5a916277098ebf3fdce7f291a3489d4e5d15157` is `47577781915`; result pending at the time this note was written. Earlier CI run `47577624193` passed dependency installation, TypeScript validation, and standard Next.js production build.
- Do not deploy the preview Worker until the OpenNext build passes and staging-only environment variables and access controls are configured. Do not run the preview deploy command against production.
### Latest database hardening

- Migration 0027 also rejects TRUNCATE on `tooth_surface_item_events` through a statement-level trigger, commit `84d6a8c60a29034c921da880c61a8e6f65850c3f`. This has not been applied to staging.
- Latest feature branch head at this note: `84d6a8c60a29034c921da880c61a8e6f65850c3f`. GitHub Actions push run `47577833800` was queued; OpenNext validation run for earlier commit `e5a916277098ebf3fdce7f291a3489d4e5d15157` remained in progress at last inspection. Do not claim current branch checks pass until the latest run completes.
- Known migration review item: history rows currently reference patient and practice with `ON DELETE CASCADE`, while immutable-row triggers reject DELETE. This interaction needs an explicit retention/deletion policy decision and staging test before applying migration 0027; do not assume patient/practice hard deletion will work.

## 15. Follow-up implementation and CI — 2026-12-06

- Confirmed CI run #203 (47582679472) passed on commit 786189c5d4a38beb3c37170cfc329e0402665188: dependency installation, report-only security audit, TypeScript typecheck, Next.js production build, and Cloudflare OpenNext build all succeeded.
- Added migration 0028_preserve_radiographs_on_patient_delete.sql. It changes the patient-radiograph composite FK from ON DELETE CASCADE to ON DELETE RESTRICT, preventing a hard patient delete from removing metadata while leaving private Storage objects orphaned. It is committed but not applied to staging or production.
- Updated the staging checklist for migration 0028 and archive vs. hard-delete acceptance checks.
- Fixed duplicate-detection whitespace normalization in web/src/app/patients/actions.ts. Commit: 5a0f1994aead58038b97f95647123a94d53290e1.
- CI run #204 (47583000822) was queued for commit 5a0f1994 at the time of this update; poll it before claiming this latest commit is validated.
- PR #4 remains open and unmerged. Staging migration application, staging acceptance tests, Cloudflare preview deployment, and production deployment have not been performed.
- Remaining multi-clinic limitation: patient list and registration still choose the first active practice membership. Patient-specific workspace and chart/radiograph actions resolve the patient's actual practice, but an explicit clinic selector for list/register workflows is not yet implemented.
- 3D model limitation remains: whole-tooth highlighting only; no validated per-surface segmentation. Do not simulate or claim anatomical surface localization in 3D.

## 16. Current development continuation — 2026-12-06

- Latest completed validation before the newest radiograph change: GitHub Actions run #211, ID `47583612328`, passed all eight steps on commit `83aa7f92ce9e5c129ed0826b59700aeeec6a04b6`: dependency install, report-only dependency audit, TypeScript typecheck, Next.js production build, and Cloudflare OpenNext build.
- During review of the patient explanation modal, confirmed the intended precision boundary is explicitly shown in the UI: the 2D FDI chart supplies the exact surface; the 3D educational model highlights the whole tooth only. The viewer caption states this limitation and the model disclaimer says it is not a diagnostic image.
- Confirmed radiograph selection in the patient workspace is scoped to both patient ID and practice ID; the explanation component then filters only the selected patient's radiographs to the same FDI code. It supports selecting among multiple matching images and presents a no-match message otherwise.
- Found a reliability defect: signed-URL creation errors were silently converted to null entries, which could make an existing but inaccessible X-ray appear to be “no X-ray tagged”. Fixed in commit `02d6cf812989b61a2993160a50e6a1f8c9b6562a`: failed signing now logs patient/radiograph context and fails the image list closed with an explicit error rather than silently dropping the image.
- CI for commit `02d6cf812989b61a2993160a50e6a1f8c9b6562a` must complete before that fix is considered validated.
- PR #4 description now records run #211 as passed and the radiograph signing change as pending CI. PR remains open and unmerged.
- Remaining concerns: patient workspace currently signs all loaded radiographs in one request batch after paging through the entire patient history; for patients with very large image histories, consider a server-paginated viewer and per-tooth lookup rather than signing every image at once. Preserve same-patient and same-practice authorization when redesigning this.
- No migrations have been applied to staging or production. No preview deployment or production deployment has been performed. E: drive has not been modified by remote GitHub changes.

## 17. Dated FDI examinations and paired radiographs — 2026-12-06

- Added migration `0029_dated_tooth_chart_sessions.sql` on the active feature branch. It creates patient/practice-scoped dated examination sessions, backfills existing surface findings into an explicitly labelled legacy-import session (the original examination date is stated as unavailable), adds session-scoped finding uniqueness, and provides authorized create/copy-forward and sign-and-lock RPCs. Signed sessions are read-only for ordinary chart changes.
- Added dated examination navigation, blank/copy-forward creation, sign-off, and previous-versus-current 2D chart comparison. Comparison reports NEW, CHANGED, NOT RECORDED, and UNCHANGED entries; absence from the current chart is deliberately not labelled as resolved.
- Fixed two escaping defects discovered in review: the examination date regex now accepts YYYY-MM-DD, and finding labels now capitalize words correctly.
- Added migration `0030_radiograph_examination_link.sql`. Newly uploaded radiographs can be associated with the selected dated examination; the patient comparison shows previous/current examination images side by side. Existing radiographs remain unassigned because their historical examination association cannot safely be inferred.
- Updated the staging database checklist with migration 0029/0030 and synthetic acceptance checks.
- Latest known passing CI before these follow-up edits: run #252, ID `47620100019`, passed on commit `30dfd20f908a1326154283414b237ba9551259c2`.
- CI run #259, ID `47620697258`, is the latest run observed for commit `1ee9047e6eb627409622d202597bc50b729f96e5`; it was still in progress at last check (dependency installation running). Do not claim the current head passes until the latest run completes.
- Current branch contains additional commits after the dated session implementation; confirm the live head and CI before further writes.
- No migration has been applied to staging or production. No Cloudflare preview or production deployment has been performed. PR #4 remains open and unmerged. Remote GitHub edits do not modify the user's E: drive checkout.
- Next: wait for CI #259, fix any type/build failures, review SQL/RLS and session sign-off behavior, then extend the staging acceptance test matrix. Do not merge, apply migrations, or deploy without the user's explicit approval.

## 18. Follow-up integrity review — 2026-12-06

- CI run #262 (ID `47620888684`) completed successfully on commit `803be4744e8629690d23669d8aec7e3cd320943c`; dependency install, security-audit step, TypeScript typecheck, Next.js build, and Cloudflare OpenNext build all passed.
- Subsequent hardening added a database trigger preventing radiographs from being linked to a signed examination. Existing radiographs remain unassigned; new uploads can link only to an OPEN session. The upload action now rejects a signed session and the UI does not preselect a signed session.
- Hardened sign-off concurrency: chart-item and radiograph-link triggers take a shared lock on the session row while validating OPEN status; signing takes an exclusive row lock. Copy-forward also locks its source session while copying, preventing races with edits/sign-off.
- Server-side examination-date validation now uses the same Asia/Kolkata calendar date as the patient-facing form, avoiding a UTC/India date-boundary mismatch.
- These hardening commits are newer than CI #262. Wait for the latest CI run on the current branch head before calling it validated.
- No migrations applied to staging or production; no preview or production deployment. PR #4 remains open/unmerged. Remote GitHub changes do not modify the E: drive checkout.
- Next: confirm latest CI; review staging SQL behavior with ordinary authenticated roles; execute synthetic migration acceptance tests; then continue chart comparison and patient-presentation polish. Do not merge, apply migrations, or deploy without explicit user approval.

- Additional integrity review: migration 0030 now rejects changes/deletion of a radiograph already attached to a signed examination, not just new links to signed sessions. Migration 0029 legacy-import session date now uses Asia/Kolkata local calendar date. The visual comparison now applies whole-tooth lifecycle status across all displayed surfaces, while a more recent surface-specific status takes precedence.
- Added staging acceptance cases for signed radiograph immutability and India-local legacy import date. These are code-level changes only; staging integration tests are still outstanding.
- Retention correction: removed the new session foreign key from immutable tooth chart event snapshots. The event table retains a nullable session UUID plus a partial lookup index, preserving the existing design that event snapshots do not block patient/session retention operations. Added a staging retention-integrity test. Migration 0029 remains unapplied.
- Sign-off authorization additionally joins the live patient row and rejects signing when the patient is archived; the new behavior is included in staging acceptance checks.


## 19. Treatment-plan traceability and archived-patient radiograph guard — 2026-12-06

- CI run #280 (ID `47622400378`) passed on commit `34c2b733634ebab4a695149c17b6ecb67cd1e144`: dependency install, report-only security audit, TypeScript typecheck, Next.js production build, and Cloudflare OpenNext build all succeeded.
- Treatment-plan listing now resolves each linked source chart finding and its dated examination, displaying the finding, surface, and examination date/title. Query failures fail closed rather than silently presenting incomplete clinical context.
- Follow-up database review found that migration 0030's radiograph association trigger verified OPEN examination status and patient/practice identity but did not independently reject an archived patient. Hardened the new-association check to join the patient row and require `archived_at IS NULL`, while retaining the session shared lock used to serialize against sign-off.
- Added staging acceptance case 24 for attempting to associate a radiograph with an OPEN examination after the patient is archived. Existing unassigned legacy radiographs remain unaffected.
- The archived-patient guard and checklist edits are newer than CI #280. Run a fresh CI check on the latest feature-branch head before considering it validated.
- No staging or production migrations have been applied; no preview or production deployment has occurred. PR #4 remains open and unmerged. Remote GitHub changes do not modify the user's E: drive checkout.


## 20. Invoice clinical source traceability — 2026-12-06

- CI run #283 (ID `47622786314`) passed completely on feature head `2247ad00da7dd42b6d8e37848c4a550c7d536010`: dependency install, report-only security audit, TypeScript, Next.js build, and Cloudflare OpenNext build.
- Billing review found that invoices stored `source_surface_item_id` and creation validated a completed item, but the billing list did not show the clinical context. Billing roles intentionally lack general read access to `tooth_surface_items`.
- Added migration `0031_invoice_chart_context.sql` with a SECURITY DEFINER, practice-scoped RPC that returns only the clinical source fields attached to the supplied invoice IDs. It checks owner/admin/receptionist/accountant role and does not grant general chart-table access.
- Billing page now calls that RPC for the latest listed invoices and displays FDI tooth, surface, finding, and examination date/title. If the linked source cannot be resolved, the invoice explicitly shows that chart details are unavailable rather than implying no source exists. Unlinked invoices remain unchanged.
- Added staging acceptance case 25 covering billing-role access, tenant isolation, linked and unlinked invoices, and legacy chart items without examination dates.
- Migration `0031` is not applied to staging or production. Validate the SQL and app behavior through CI and staging only after explicit approval.
- No staging/production database changes, deployments, or PR merge were performed. Remote branch changes do not modify the user's E: drive checkout.


## 21. Invoice source integrity and payment concurrency review — 2026-12-06

- CI run #287 failed at TypeScript only: the invoice chart-context map inferred an empty object type. Added an explicit `InvoiceChartContext` type and map generic in commit `03eb4a782a4919cc0121b60d63ef4785bae46195`; CI run #288 is validating this fix.
- Reviewed billing role semantics: `has_practice_role(uuid,text[])` checks the authenticated user's active membership and exact practice, matching the role gate in migration `0031`.
- Reviewed duplicate invoice and payment concurrency controls: migration `0024` has a unique partial index on non-null `source_surface_item_id`, preventing a second invoice for the same chart item. Migration `0009` locks the invoice row in the payment trigger and rejects receipts exceeding the current balance, so concurrent payments cannot over-collect even if the page's pre-check is stale.
- Found a remaining gap: completed-item validation in the action RPC and invoice insert were separate statements. Added migration `0032_invoice_chart_source_guard.sql` with a SECURITY DEFINER trigger that locks and validates the same-practice, same-patient chart item at invoice insert/update time. It rejects non-completed sources and prevents an issued invoice source from being removed or replaced. It grants no general chart-table access.
- Migration `0032` is code-only and unapplied. Add staging acceptance for incomplete source rejection, cross-patient/practice rejection, concurrent completion/update serialization, and immutable invoice source. Recheck CI #288 and then the new migration through static review; staging validation still requires explicit approval.
- No staging or production database changes, deployments, or PR merge were performed. Remote GitHub changes do not modify the user's E: drive checkout.


## 22. Treatment-plan source integrity — 2026-12-06

- CI run #290 (ID `47624005164`) passed on commit `1ccfc8a97f01f1388e5aba2a1d707c12e2b44857`: dependency installation, report-only dependency audit, TypeScript, Next.js build, and Cloudflare OpenNext build all succeeded.
- Reviewed the FDI chart-to-treatment-plan handoff. The server action checked that a source item was PLANNED and matched the patient/tooth, but the read and plan insert were separate requests; direct inserts could also bypass that action-level check.
- Added migration `0033_treatment_plan_chart_source_guard.sql`. The database trigger validates a PLANNED source item for the same patient/practice and requires the patient to remain active. It takes shared locks on the source chart item and patient to serialize against concurrent chart changes/archive. It prevents an existing treatment plan source from being removed or replaced. Unlinked treatment plans remain supported.
- Migration `0033` is code-only and unapplied. Added staging acceptance coverage for unplanned source rejection, cross-patient/practice rejection, archived patient rejection, concurrent source-state changes, immutable source linkage, and unlinked plans.
- No staging/production database changes, deployments, or PR merge were performed. Remote GitHub changes do not modify the user's E: drive checkout.


## 23. Multi-clinic treatment-plan authorization correction (2026-12-06)
- Commit `396ff0259c418dec72c5c8b0c919db4590c75557` updates `web/src/app/treatment-plans/actions.ts`.
- The previous action helper selected only the first active clinic membership (`limit(1)`). In accounts belonging to multiple clinics, a patient or treatment plan from another valid clinic could be incorrectly rejected or evaluated against the wrong clinic.
- The helper now loads the user's active memberships (up to 100), resolves the target patient's clinic before authorizing plan creation, and checks the user's role in that exact clinic.
- Treatment sitting updates now resolve the treatment plan within all of the user's active clinic memberships, then authorize owner/admin/dentist against the plan's actual clinic.
- Patient lookup for plan creation excludes archived patients and is scoped to the user's active clinic memberships.
- No database schema, migration, staging, production, or deployment changes were made. GitHub Actions run #294 is validating this commit.


## 24. Multi-clinic treatment-plan page alignment (2026-12-06)
- Commit `931c371260fa6173a6a9632457500cf35d14fdd5` updates `web/src/app/treatment-plans/page.tsx`.
- The page previously loaded only the first active practice membership, even though server actions now resolve the actual clinic from all active memberships.
- The page now loads active patients and treatment plans across the user's active practices, limits the patient picker to clinics where the user's role can create plans, resolves linked chart/examination context across those practices, and shows progress controls only for plans in practices where the user is owner/admin/dentist.
- RLS remains the read boundary; server actions independently enforce role checks against the exact plan/patient practice.
- No database migrations, staging changes, production changes, or deployment were performed. CI run #295 was started on the documentation commit after the prior code commit; latest head may queue a newer run.


## 25. 3D viewer late-load resource cleanup (2026-12-06)
- Commit `d319015ccdd17b69b5f93802641c709c217e5cb6` updates `web/src/app/patients/[id]/tooth-3d-viewer.tsx`.
- If the patient explanation popup was closed or navigated away while the GLB was still loading, the loader callback previously returned without disposing the late-arriving model. Models without a matching FDI structure also returned without releasing loaded geometry/material resources.
- Added a shared cleanup helper for model geometries, materials and textures. It is called for late callbacks, unsupported model structures, and normal component teardown.
- The 3D viewer remains educational whole-tooth highlighting only; 2D FDI surface selection remains the clinical source of truth.
- No clinical records, database, staging, production or deployment settings were changed.


## 26. Nullable chart notes in immutable event history (2026-12-06)
- During focused review of the dental chart write path, confirmed that chart-item notes are nullable in the application model, while the append-only event table requires `new_notes` to be non-null.
- The event trigger previously copied `new.notes` directly. Updating a legacy chart row whose notes value is NULL could therefore fail at the history trigger and block an otherwise valid clinical chart update.
- Commits `a211e854e3c51c70f4837e0c1869746fd9817055` and `08dce50fa58c743730c416a41f34ffaf20963e1b` now store `coalesce(new.notes,'')` in the event snapshot in migrations 0027 and 0029. The snapshot retains the note text when present and uses an empty string when the source is NULL.
- This is a static code correction only. CI must validate the latest feature head; SQL behavior still requires staging integration tests before migration approval. No staging/production migration, deployment, or PR merge was performed. Remote GitHub commits do not update the user's E: drive checkout.


## 27. Treatment-plan source FDI identity integrity (2026-12-06)
- Further static review of migration 0033 found that the database guard verified the source finding's patient, clinic and PLANNED state, but did not independently compare the source finding's FDI tooth number with the treatment plan's FDI tooth number.
- Commit `48f5336436898c6c6e5982cb5209d59461d64e6a` extends the trigger to require `item.fdi_code IS NOT DISTINCT FROM new.fdi_code`. This prevents a direct database insert from attaching a valid planned finding for one tooth to a treatment plan labelled for another tooth. The application action already performed this comparison; the database now enforces it too.
- This is an unapplied SQL migration edit. CI does not execute Postgres migrations; staging acceptance remains required. No staging/production database changes, deployment, or PR merge were performed.


## 28. Consistent primary-dentition display in examination comparison (2026-12-06)
- Review of the 2D comparison found that each mini-chart independently decided whether to render primary arches based only on that session's findings. If primary findings existed in the previous examination but none were entered in the current one, the current mini-chart hid the primary arches entirely, making the two charts structurally inconsistent.
- Commit `ec4099a0b875d35abc4ed2a86251fe35eff1a54a` derives primary-dentition visibility from both comparison sessions and passes the same setting to both mini-charts. Empty primary arches now remain visible on either side when the other session contains primary findings.
- UI-only change; no clinical data, schema, staging, production, deployment, or PR merge changes. CI run is required for the latest feature head. E-drive checkout remains unchanged.


## 29. Deterministic whole-tooth versus surface lifecycle rendering (2026-12-06)
- Review of the examination mini-chart found that its sort comparator did not define a consistent ordering when two surface-specific findings shared the same `updated_at` timestamp. Equal timestamps can occur in batch writes. An inconsistent comparator could make the visual lifecycle chosen for a tooth surface vary with row order.
- Commit `1d80040ad73d4a47260e1d6426032a3cca1e22fd` now orders by newest update first, then prefers a surface-specific finding over a whole-tooth fallback on an exact timestamp tie, then uses stable row ID ordering. A genuinely newer whole-tooth entry still overrides an older surface-specific entry; a newer surface-specific entry still overrides an older whole-tooth entry.
- UI-only determinism fix. CI validation pending. No clinical data, database, deployment, staging, production or E-drive changes.


## 30. Clarified same-dentition multi-tooth chart selection (2026-12-06)
- The FDI entry action accepts one dentition type per save. In Mixed view, switching from an adult tooth to a primary tooth intentionally starts a separate selection; the toolbar previously did not explain this and could make the selection reset look unexpected.
- Commit `7488136eaa4a962f3c21e0aa6ea91f3a15674f0e` updates the chart instructions to state that multi-tooth batches must use one dentition at a time and that switching dentition starts a separate selection. This clarifies existing behavior without changing clinical data handling or save semantics.
- UI-only copy change. CI validation pending; no database, deployment, staging, production or E-drive changes.


## 31. Whole-tooth findings now render across the 2D surface diagram (2026-12-06)
- Focused review of the interactive FDI chart found that a finding recorded with surface code `WHOLE` appeared in the history list but did not color or otherwise mark the five visible tooth-surface polygons. The mini comparison chart already treated whole-tooth findings as a fallback, but the live chart did not.
- Commit `cf365855ab66b31b72a9ab2d8fd6f64fa5b028d6` now considers both the matching surface entry and whole-tooth entries for each polygon. The most recently updated entry controls the visible lifecycle; on equal timestamps a surface-specific entry takes precedence. This makes a whole-tooth finding visible across the diagram while preserving a newer, more specific surface status.
- No database or stored clinical data changes. CI validation pending; no staging, production, deployment or E-drive changes.


## 32. Radiograph timestamps display in India local time (2026-12-06)
- The patient chart's 2D+X-ray explanation modal and dated comparison previously formatted radiograph `created_at` values using the browser's default timezone. A clinician travelling or using a device configured to another timezone could see a different calendar date for the same stored image.
- Commits `3f82ee08fb06e5dfd2785756ae9ad0dd62a0894c` and `2ce6c33030516888b823de0fef30d222921dcf1e` explicitly format these radiograph dates in `Asia/Kolkata`, consistent with the product's India-local examination date handling and the main image list.
- Display-only change. CI validation pending; no stored timestamps, database, staging, production, deployment or E-drive changes.


## 33. Archived-patient invoice source guard (2026-12-06)
- Static review found migration 0032 validated that an invoice source was a COMPLETED chart finding for the same patient and clinic, but did not independently reject a source belonging to an archived patient.
- Migration 0032 now joins and share-locks the matching patient row as well as the chart item, requires `patient.archived_at IS NULL`, and rejects the new invoice source link for archived patients. This serializes invoice creation against concurrent patient archival.
- Existing invoices are not modified; unlinked invoices remain supported. This is an unapplied SQL migration edit only. Staging acceptance test #34 covers archived-patient rejection. No staging/production migration, deployment, or PR merge was performed; remote GitHub commits do not update the E-drive checkout.


## 34. Invoice initial balance integrity (2026-12-06)
- Review of migration 0009 and the billing action found that the app's invoice creation action omits paid/status fields (so defaults create an unpaid ISSUED invoice), but the database INSERT policy did not independently enforce those defaults. An authorized direct insert could otherwise supply a fabricated paid balance or PAID status without an append-only receipt.
- Added migration `0034_invoice_initial_balance_guard.sql`, with a BEFORE INSERT trigger requiring `paid_paise = 0` and `status = 'ISSUED'`. Existing `invoice_payments` insert trigger remains responsible for advancing invoice balance/status after validating and locking the invoice row. The new guard does not interfere with that trigger's subsequent UPDATE.
- Migration 0034 is code-only and unapplied. Added staging acceptance test #35 for rejected fabricated initial balances/status, valid normal invoice creation, and valid receipt processing. No staging/production database changes, deployment, or PR merge. Remote GitHub changes do not update the E-drive checkout.

## 35. Multi-clinic billing selector and patient-prefill validation (2026-12-06)

- Review of the multi-clinic billing page found that only the currently selected clinic name was loaded; other clinics in the selector displayed truncated practice IDs. The selector now loads names for all active memberships and displays the corresponding clinic name, with a neutral fallback if a name is unavailable.
- Removed the inert select change handler; the GET form submit remains the explicit clinic-switch action.
- Patient prefill now fails closed if the patient-to-clinic lookup returns a database error. A patient ID is retained in the invoice form only when the active patient lookup confirms it belongs to the selected clinic; a source chart item prefill is also cleared when that patient context is not valid.
- An explicitly requested clinic must match an active membership; otherwise the page redirects to the first accessible clinic rather than silently treating the untrusted ID as the selected clinic. Server actions independently continue to validate exact clinic membership and billing role for invoice creation and payment recording.
- Commit `0ad124a472f40bb380a8c374e6902c99a762268a` updates `web/src/app/billing/page.tsx`. Added staging acceptance case 36 for two-clinic selector names, patient/source prefill isolation, forged clinic IDs, and role enforcement.
- CI run #322 passed on the previous billing-context commit; a new pull-request run is in progress for this commit. No database migrations, staging or production changes, deployment, PR merge, or E-drive checkout changes were made.

## 36. Whole-tooth finding accessibility in the live FDI chart (2026-12-06)

- Review found a mismatch between the live 2D chart's visual state and its accessible/hover history: whole-tooth findings correctly coloured all five polygons, but each polygon's label and title counted/listed only surface-specific findings.
- Updated `web/src/app/patients/[id]/fdi-surface-chart.tsx` so each polygon's accessible label and title include both applicable surface-specific findings and whole-tooth findings, and announce the effective latest lifecycle state. Existing ordering remains newest update first, with surface-specific entries winning exact timestamp ties.
- Added staging acceptance case 37 to verify whole-tooth accessibility, later surface-specific overrides, and keyboard selection.
- Commit `84382b0cb290ab15aee5c889d03ce30ab18cf9e4`. No database changes or deployment.

## 37. Radiograph link serialization against patient archival (2026-12-06)

- Static review of migration `0030_radiograph_examination_link.sql` found that its active-patient check joined the patient row but locked only the examination session. A concurrent patient archival could therefore race the association check.
- Updated the radiograph association query to use `FOR SHARE OF s, p`, locking both the open examination and its patient while validating the active-patient condition. This serializes association with a concurrent patient-row update/archive.
- Expanded staging acceptance case 24 to exercise the race, not only the already-archived case.
- Commit `a2ac8f47c6bfbd24835abcee1fb77ae79f9a9fa5`. Migration remains unapplied; static review only. No staging or production database was changed.
## 38. De-duplicated acceptance checks and patient-archive locking (2026-12-06)

- Reviewed the staging checklist for overlapping confirmations. The separate whole-tooth accessibility case #37 repeated the same whole-tooth/surface override and keyboard checks already covered by #32. Removed #37 and folded its accessibility assertions into #32, keeping one end-to-end test for that behavior. Test #31 remains separate because it covers dated comparison ordering, while #32 covers the live interactive chart.
- Static review of migration `0029_dated_tooth_chart_sessions.sql` found that session creation and sign-off checked an active patient but did not lock the patient row. A concurrent archival could race those checks. Session creation now takes `FOR SHARE OF p`; sign-off locks the session `FOR UPDATE` and patient `FOR SHARE` in the same statement.
- Expanded existing staging case #23 to cover archived-patient session creation and sign-off, including races against archival. No new duplicate test was added.
- Commits: migration `564d758ff538aeadb28fe5228a755d5d597d74ea`; checklist deduplication `c2517d2c46a3a9ccb988390a92a4d79bafb0671e`. These SQL changes remain unapplied. No staging or production database changes or deployment.
## 39. 3D viewer material resource cleanup (2026-12-06)

- Continued static review of the patient-facing 3D tooth viewer. Each GLTF mesh replaces its source material(s) with cloned highlight/fade materials. The teardown helper already disposes the cloned materials, geometry and shared textures, including late-loaded models after unmount; however, the replaced source material objects were no longer attached to the meshes and were not explicitly disposed.
- The loader now disposes each replaced source material immediately after installing its clones. It deliberately does not dispose texture maps at that point because the clones still reference those shared textures; the existing model teardown remains responsible for texture disposal.
- Added a distinct staging acceptance case #38 for repeated open/close, closing during load, unsupported/error fallback, and resource lifecycle. This does not duplicate the existing clinical radiograph matching or chart comparison checks.
- Commit: `b43e5ee56e684622e80a969a4d2b64c0ce702034`. No database, staging, production, deployment, or E-drive changes.
## 40. Unambiguous examination comparison labels (2026-12-06)

- Review found that the before/after chart captions showed only examination dates and the X-ray columns showed only Previous/Current. Clinics can create multiple dated sessions on the same day, so those labels could make the compared clinical records ambiguous.
- Comparison chart captions and both X-ray column headers now show the examination date, optional session title, and session creation time formatted in Asia/Kolkata. No clinical data or session selection logic changed.
- Expanded existing acceptance check #31 rather than adding a duplicate comparison test.
- Commit: `474895839b9d31126bb0d7583b8128dba4eab8d1`. No database or deployment changes.

## 41. Consolidated dental-chart static review (2026-12-06)

- Completed a connected static review of the live FDI surface chart, patient explanation modal, 3D viewer lifecycle, radiograph upload/association flow, dated 2D comparison, same-patient examination-linked X-ray comparison, patient page data loading, chart save/sign/session actions, and migrations 0029–0034.
- Confirmed the 2D FDI chart remains the editable clinical source; the 3D model is explanatory whole-tooth highlighting only. The explanation modal deliberately offers same-patient/same-FDI images across the patient's history with dates, while the before/after comparison includes only images explicitly linked to each examination. Unassigned legacy radiographs are not assigned invented examination dates.
- Confirmed chart writes and sign-off serialize through the examination-session row lock; radiograph association also checks and locks the active patient and open session. Invoice and treatment-plan source guards validate the linked chart item at the database boundary. Migration 0034's initial invoice balance guard is consistent with the non-null invoice columns and existing receipt trigger.
- Confirmed the repository migration sequence is present continuously from 0001 through 0034. Corrected the staging checklist's migration-review list to include migration 0034, which was covered by acceptance case #35 but omitted from the list of migrations called out for explicit SQL review.
- No additional clinical-code change or duplicate acceptance test was warranted by this static pass. CI on the current PR head `b6f48725a5bdd3763b1e3aebe1939a085d12c256` passed. All migrations remain unapplied; staging, production, deployment, PR merge, and the user's E-drive checkout remain unchanged.


---

# Authoritative continuation — Project Status Recall (1–69) and Windows offline track

_Last consolidated: 2026-12-12 (Asia/Kolkata)_  
_This section supersedes older branch/PR/status statements above wherever they conflict. Older entries remain as historical records, not current instructions._

## A. How to use this memory

This repository memory is the durable handover for future ChatGPT/Codex/GitHub automation sessions. Read this section and the current Windows offline documents before editing. The conversation series named **Project Status Recall (1) through Project Status Recall (69)** spans the product's transition from the original web/PWA dental workflow into the standalone Windows offline edition. Available prior-conversation records and the retained project handover establish the key decisions and checkpoints below; not every individual numbered conversation transcript is available in full. Therefore this is a consolidated, evidence-qualified history, not a verbatim transcript or a claim that every numbered chat was independently recovered.

When information conflicts:
1. Prefer current repository source and current CI evidence over an old chat status.
2. Prefer the latest dated section in this file and `docs/windows-offline/RELEASE-GATE-STATUS-2026-12-12.md` over older status notes.
3. Treat CI success as evidence for the exact tested commit only. A later documentation-only commit does not inherit a code test claim; a later source change needs the affected suite.
4. Mark unknowns as unknown. Never invent user acceptance, local-PC execution, deployment, migration application, signing, licensing or cloud-sync completion.

## B. Product decisions and user constraints carried forward

- Product name is **POCKETDENTAL PRO**, formerly DentDesk. Company/brand is SVANAM SOFTS; website attribution is `www.svanamsofts.com`.
- Existing web/PWA workflows are the product baseline. Windows is a separate offline-first desktop edition; do not regress or silently alter the online PWA.
- The user's current main priority is the Windows desktop product, especially the interactive FDI dental chart and 3D tooth explanation. Do not answer with generic project plans or claim the core modules are absent: the Windows branch already contains substantial local services and UI.
- Keep the current Windows PR **#12 open, draft and unmerged** until the user explicitly changes that instruction. Do not merge, deploy production, or release an installer without explicit approval and completed acceptance gates.
- The user wants the Git automation to continue with consolidated logical commits, minimal interruptions, no repeated successful tests, and status updates only when meaningful or input is required. Do not ask for repeated tiny PowerShell commands when GitHub automation can do the work.
- Do not provide a final installer as a release candidate until all agreed acceptance criteria are met and the user has visually tested the installed application.
- Remove Google authentication only from the Windows local sign-in flow. Keep local username/password authentication for Windows. Do not remove or alter the PWA's existing email/password sign-in as part of that request.
- Do not reset clinic/demo data without explicit authorization. The user previously said there was no special patient data in the Windows trial and authorized a reset as part of a planned transition, but that is not blanket permission for future resets.
- Use synthetic patient data in automated tests. Never use production patient data in test fixtures.
- No production Supabase changes, production deployment, or paid service activation as an incidental part of this work.
- Keep the visual direction: deep navy `#0B1F44`, primary blue `#007BFF`, sky blue `#00C6FF`, light grey `#F5F7FA`; user later requested a lighter navy main background. SVANAM SOFTS logo should be compact and centered at the top with a restrained blue accent fitted to the “A”, link to the company website, and a lower-left “Product of / SVANAM SOFTS” footer link.
- The user has asked for contextual Help popups and a product/module walkthrough PDF with diagrams and numbered steps. Preserve Help work while removing Google sign-in. The supplied PDF is not yet bundled (see release gates).

## C. Historical project progression (consolidated, evidence-qualified)

### Original web/PWA product and patient-tooth explanation work — early December 2026
- The product began as a web/PWA clinic workflow with patient registration, appointments, clinical notes, FDI charting, treatment plans, billing, laboratory, inventory, reports, team and settings.
- The original active feature track was `feature/patient-tooth-explanation`, PR #4, for patient-facing tooth explanation and matched RVG comparison. PR #4 was kept open/unmerged during validation; it is historical and is not the active Windows PR.
- The tooth explanation flow was designed to use the existing clinical chart as source of truth: selected FDI tooth/surface and finding, supported 3D illustration, same-patient/same-tooth radiograph matching, treatment recommendation/estimate, and existing treatment plan/billing navigation.
- 2D chart data remains the clinical source of truth. 3D is explanatory only, not diagnostic. Never describe generic anatomy as the patient's actual X-ray or anatomy; never claim AI diagnosis.
- Prior feature commits included `4cfb39e` (more visible authentication errors) and `ab714e1` (examination title dropdown/custom title, lab/inventory catalogues and theme work). A migration `0038_lab_multiple_work_types.sql` was added on the web feature branch but was reported unapplied at that checkpoint.
- A licensed GLB dental model was added in commit `db27955`; its later Windows viewer implementation still has anatomical coverage limitations documented below.
- A staging deployment workflow was added in `fdf35dd` and targeted the preview Worker, not production. A previous Cloudflare deployment reached 100% traffic after successful build/upload/deploy, but an earlier deployment failed despite GitHub CI success. Do not assume a historical deploy proves current deployment health.
- Production Supabase URL recorded for the web app: `https://pkvhykmtdqjynyldyrpq.supabase.co`. Staging project: `pocketdental-pro-staging`, ref `fhbhmozmjqtqkvaoflgy`, URL `https://fhbhmozmjqtqkvaoflgy.supabase.co`. Keep production and staging strictly separate.
- Historical staging migration status later included migrations through `0034`, with `0035`–`0037` recorded as applied by the user. Migration `0038_lab_multiple_work_types.sql` was separately reported pending at an earlier checkpoint; do not infer its current remote state without checking.
- The canonical preview hostname recorded for the web branch was `https://pocketdental-pro-preview.ezygames1234.workers.dev`; a similar hostname with a different account suffix caused confusion and should not be substituted.
- The production Worker is `https://ezygames1234-cyber-pocketdental-pro.ezygames1234.workers.dev`. Production must not be used for preview testing.
- A production staff invitation issue (“Invitation setup is incomplete…”) and a production Worker HTTP 500 were historical issues. Missing Cloudflare/Supabase environment variables were suspected in the 500 incident; do not assume those issues are current or fixed without current evidence.
- Never expose, copy or commit credentials. A Cloudflare API token was once pasted into a dashboard field and was considered exposed; rotate it if still active. Never store secrets in this memory file.

### Transition to Windows offline desktop — December 8–10, 2026
- The user shifted the main goal to converting the existing product workflows into a standalone Windows offline application, not a general redesign of the web app.
- The local desktop direction is Electron with hardened process boundaries, an encrypted SQLite database, DPAPI-backed key protection, local user accounts and offline domain services. Core clinic work must function with networking physically disabled.
- User specifically rejected Google sign-in for normal Windows use. The expected Windows sign-in is local username/password; no Google or hosted OAuth required.
- The user encountered local login error text: “Invalid username or password, or this local account is inactive.” They asked whether the local trial data could be reset because they had no special patient data during trials. This was part of the planned test-data transition, not permission to erase real clinic data later.
- Earlier cloud-signed/remote login assumptions were identified as inappropriate for normal Windows offline use. Windows local authentication is distinct from the PWA's online auth.
- The user requested that the Windows install experience and navigation match the existing web app, rather than creating a generic desktop demo.
- The user explicitly said not to issue an installer until the Windows app is complete and visually tested. APK/PWA outputs were also requested earlier, but the current priority in this branch is Windows desktop.

### Current Windows offline development — through Project Status Recall (69), 2026-12-12
- Active repository: `ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO`.
- Active branch: `feature/windows-offline-desktop`.
- Active PR: [#12](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/pull/12), must remain draft/open/unmerged.
- Local paths remembered from the user's Windows setup: `E:\POCKETDENTAL_PRO\source\web`; staging deploy workspace previously `E:\POCKETDENTAL_PRO\staging-deploy-28ead4a\web`; an earlier original backup was `E:\POCKETDENTAL_PRO\BACKUPS\POCKETDENTALPRO_ORIGINAL_20261206_010301`. These are historical local paths; do not claim access to the user's PC.
- The branch has an Electron Windows shell with context isolation, sandboxed renderer, renderer Node integration disabled, narrow preload IPC bridge, CSP/navigation restrictions, encrypted local SQLite, migration runner, DPAPI-protected key material and local username/password authentication.
- Authentication security documentation records salted scrypt password hashes, five failed attempts followed by a 15-minute lockout, persisted lockout state in encrypted SQLite with a username hash, and a 30-minute idle session timeout enforced in the main process. Owner recovery remains an open gap.
- Local Windows service/UI coverage exists for clinic/branch settings, patients, appointments, clinical notes/records, dated FDI chart sessions/surfaces/sign/copy-forward, radiographs/RVG, treatment plans, billing/invoices/payments, laboratory orders, inventory/stock, reports and team.
- The user's demo clinic/web testing history included Demo Clinic / Main Branch / owner role; synthetic acceptance patient `PD Acceptance Test · PD-6AF5F35F · 9000000001`; and a test chart entry for FDI 36, occlusal caries, planned. Treat all these as synthetic test references, not real patient records. Never use these literals as production patient examples.
- The user requested enabling Clinical records, lab multiple-work-type suggestions, inventory item suggestions, examination title dropdown/custom title, highlighted open-chart dates, and Help walkthroughs. Do not assume a requested UI detail is complete just because a related backend exists; verify source and installed UI.

## D. Dental chart and 3D acceptance requirements

### 2D FDI odontogram
- Permanent adult FDI teeth: 18–11, 21–28, 48–41, 31–38.
- Primary FDI teeth: 55–51, 61–65, 85–81, 71–75.
- Surface mapping must preserve orientation: I/O, F/B and P/L with quadrant-specific flips.
- Lifecycle states: BASELINE (grey), PLANNED (yellow), COMPLETED (green); active selection blue.
- Comparison identity is `dentitionType|fdiCode|surfaceCode|findingCode`.
- Comparison states: NEW, NOT_RECORDED, CHANGED, UNCHANGED. A finding missing from the current exam must not silently be treated as resolved.
- Only examination-linked radiographs belong in chart comparison; unassigned images must not appear as matched clinical evidence.
- Show primary arches if either compared exam contains primary-dentition findings.
- Dated examination sessions, signing/locking, copy-forward and event history must preserve immutable clinical history and actor/tenant scope.
- Installed-app acceptance remains outstanding; automated tests do not replace visual dentist workflow review.

### 3D viewer
- Source: `web/src/app/patients/[id]/tooth-3d-viewer.tsx`; asset: `web/public/models/teeth.glb`.
- Uses Three.js, GLTFLoader and OrbitControls; supports rotation/zoom and selected-tooth highlighting, with loading/error/unsupported states and cleanup.
- Current model supports 28 permanent teeth (positions 1–7 in each quadrant); third molars and primary teeth are unsupported. Do not fake coverage by mapping unsupported teeth to adult teeth.
- Current 3D model highlights the selected tooth, not individually segmented clinical surfaces. The 2D chart and text carry the selected surface.
- Additional correctly licensed primary/third-molar anatomy assets and licensing/attribution review are required before full dentition support.
- 3D is patient explanation only, not a diagnostic tool.

## E. Windows local data, sync, backup and recovery

### Local sync outbox — foundation only
- Relevant files: `desktop/src/local-sync-outbox-service.cjs`, `desktop/src/local-sync-event-writer.cjs`, `desktop/tests/local-sync-outbox-service.test.cjs`, `docs/windows-offline/SYNC-OUTBOX-FOUNDATION.md`.
- The outbox is clinic-scoped and encrypted in SQLite; idempotent enqueue uses practice plus key; payload integrity uses SHA-256; batch claims use lease tokens/expiry; expired leases can be reclaimed after crashes; states include SYNCED, RETRY and CONFLICT; retry/payload/receipt sizes are bounded.
- Domain event writer commits local event with the corresponding business transaction. Producers have been connected across patients, appointments, clinical notes, FDI sessions/copy-forward/surface saves/signing, treatment plans, invoices/payments, lab orders/status, inventory/stock/lab consumption, clinic/branch settings and team changes.
- This is **not cloud sync**. No authenticated remote transport, device registration, server idempotency endpoint, remote cursor protocol, background network worker, conflict resolution UI or radiograph blob transfer is complete.
- Radiograph binary transfer is intentionally excluded from JSON event payloads. It needs a separate authenticated, encrypted and resumable blob protocol.
- Never display or claim “Synced” until the server has returned a verified acknowledgement.

### Backup and restore
- Encrypted backup/restore foundations and synthetic cross-module restore tests exist.
- The synthetic restore fixture includes an appointment, treatment plan with FDI 36, invoice with partial payment and remaining balance, lab order/event, inventory item/stock, audit logs and RVG image bytes/tagging.
- CI test validates restoration into a clean directory and confirms original RVG bytes. This is not yet equivalent to restore acceptance on a separate clean Windows device or interrupted power-loss/write acceptance.
- Outstanding: clean-device restore, interrupted-write/crash recovery, pre-restore safety copy, and user-visible restore workflow acceptance.

## F. Help and handbook

- Contextual in-app Help and an HTML handbook route exist. Help source is `web/src/app/desktop/desktop-help.tsx`; handbook route is `web/src/app/desktop/handbook/page.tsx`.
- User supplied a 15-page PDF: **POCKETDENTAL PRO Product Guidance and Module Walkthrough(1).pdf** (15 pages, 71,727 bytes). It was materialized for inspection during an earlier session, but was not uploaded to the Git repository and is not in the Windows installer bundle.
- Do not claim the PDF is integrated until the exact PDF binary is present in the repository, included in the packaged app, reachable from the installed Help UI, and verified in a Windows installer test.
- The latest contextual Help change adds dialog focus trapping, Escape-to-close, focus restoration, and accessible description. It was corrected to use a React keyboard event type for the React handler and a native browser KeyboardEvent type for the global listener. Confirm current source and CI before further edits.

## G. Git/commit/CI workflow rules

- Repository: `ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO`.
- Branch: `feature/windows-offline-desktop`.
- PR #12: open, draft, unmerged. Do not merge.
- Do not rewrite/rebase the existing branch history. It previously contained a large established history; use normal child commits.
- Prefer one logical consolidated commit per coherent implementation batch. Avoid a chain of tiny commits for the same fix. If a just-pushed commit has a defect, fix it in the next logical commit; do not rewrite public history.
- Before every commit, fetch the current branch head and its tree SHA. Create the blob/tree/commit with that parent, then update the branch ref with a non-force compare-and-swap against the expected previous SHA. Verify branch and PR head afterwards.
- Keep PR #12 open/draft/unmerged after every push.
- Do not run the same successful suite again just because a new documentation-only commit was pushed. Reuse successful evidence for the exact source commit and state its SHA.
- If a source change affects only a narrow suite, run that suite first. Run broader web/desktop/installer workflows only when coverage or packaging requires them. If a failure occurs, inspect its actual logs, fix the cause, and rerun the failed/affected suite; never rerun unchanged failing code.
- Avoid rapid repeated pushes while workflows are still running; they can cancel in-progress jobs and waste CI. Batch related fixes before pushing where possible.
- CI installer artifacts are validation artifacts only, not a production release. No signing, public release or user installation request until the release gates are met.
- Never claim tests passed on a commit that was not actually tested. Record exact commit SHA, run ID, workflow name, conclusion and artifact status.

### Recent Git and CI checkpoints
- Earlier all-three-workflow pass was verified on source commit `37668cf061f3f2c6e54032b46bd0bb2f4945b9f7`:
  - Windows Offline Project Checks run `48926705009`: PASS.
  - Web CI run `48926705147`: PASS.
  - Windows Installer Build run `48926705063`: PASS; CI installer artifact uploaded.
  - These results apply to `37668cf` only and must not be presented as validation of later commits.
- Documentation commits `187dca4` and `b4e85e7` updated release status and roadmap; no source tests were rerun for those documentation-only commits.
- A contextual Help accessibility change was then pushed; follow-up corrections were made to the keyboard event handler and TypeScript types. The intermediate `d2b38f0` Web CI run `48927656168` failed; Windows Offline Project Checks run `48927656178` passed; installer run `48927656230` was still in progress at the time of the check.
- The failed type issue was corrected in commit `acfd90ec90734ad9d3ee9c533fc1cd963371b9d6` (“Fix contextual help keyboard event type compatibility”). Fresh runs on that commit were observed as:
  - Web CI `48927827976`: in progress at last check.
  - Windows Offline Project Checks `48927828103`: in progress at last check.
  - Windows Installer Build `48927827997`: queued/in progress at last check.
- Therefore **do not report the latest `acfd90e` CI as passed** until its run conclusions are rechecked. The latest branch head at the time of this memory update is expected to be `acfd90e`; fetch live GitHub state before acting.

## H. Remaining release gates — do not mark complete prematurely

1. **Windows workflow parity and user acceptance:** verify each module end-to-end in the installed app against the web app; especially patient workspace, FDI chart, RVG, treatment plan, billing, lab, inventory, reports, team, settings and clinical records.
2. **Full offline acceptance:** physically disable Wi-Fi/network on a representative Windows machine and complete normal clinic workflows, app restart and data persistence. Automated static checks alone do not pass this gate.
3. **Backup/recovery:** clean-device restore, interrupted write/power loss, integrity verification, RVG bytes, audit history and data preservation.
4. **Licensing:** no complete implementation yet. Required: 90-day signed trial, device binding, DPAPI-protected state, offline extension tokens, signed claims, private issuer key outside repository/package, public-key verification in app, expiry preserving clinic data, anti-tamper/clock rollback/replay/wrong-device tests and documented hardware replacement.
5. **Cloud sync:** remote authenticated transport, device registration, remote idempotent apply, cursors, background retry/backoff, encrypted/resumable RVG/blob transfer, conflict inbox/UI and verified server acknowledgements. The local outbox is only a foundation.
6. **Supplied PDF handbook:** add the exact 15-page PDF binary, package it, expose it through installed Help and verify it in the Windows installer. HTML handbook is not a substitute for the user's requested PDF.
7. **3D dentition:** obtain and validate properly licensed primary and third-molar anatomy assets; add mesh mapping and tests without misrepresenting unsupported teeth.
8. **Installer and release engineering:** code signing, signed update channel, versioned upgrades, rollback, uninstall/data-preservation behavior, diagnostics and clean supported-Windows install tests.
9. **Final user acceptance:** user visually tests the installed candidate on their Windows PC. No release until explicit acceptance.

## I. Next-session execution checklist

1. Fetch live branch head, PR #12 state and all latest workflow conclusions. Confirm PR still open/draft/unmerged.
2. Inspect current code and workflow logs before deciding next code change. Resolve the current Help accessibility CI outcome first; do not repeat successful checks.
3. Continue with substantive release-gate work rather than adding status-only documentation commits.
4. For PDF packaging, use a binary-safe repository upload path. Do not recreate or approximate the supplied PDF from extracted text, and do not claim it is bundled until verified in the tree and installer.
5. Keep all changes on the Windows feature branch, logically consolidated, and preserve PWA/Android and production environments.
6. Update this memory file and the relevant release-gate ledger after material decisions, implementations or verified test results.

---
