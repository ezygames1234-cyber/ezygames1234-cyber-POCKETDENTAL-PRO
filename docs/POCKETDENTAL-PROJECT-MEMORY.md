# POCKETDENTAL PRO — Project Memory and Handover

> Purpose: durable project context for future development sessions and contributors. This is a maintained project handover, not a verbatim export of every ChatGPT conversation. Update the status and evidence whenever the repository changes.

**Last reconciled:** 2026-12-15  
**Repository:** https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO  
**Active work branch:** `feature/windows-offline-desktop`  
**Pull request:** [#12 — Plan standalone Windows offline edition](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/pull/12)  
**Branch head when this file was added:** `da9dd7595131671db5b8ceadf0e0425aef6a486d`

## 1. Non-negotiable workflow and safety rules

The user's standing instruction is:

> CONTINUE POCKETDENTAL PRO — AUTOMATIC GIT WORKFLOW. Inspect the latest GitHub state and CI, fix any failures, complete the next largest logical development batch with related tests, commit and push it in one consolidated commit, verify the result, then automatically proceed to the next task. Do not ask me for routine approval. Keep PR #12 OPEN, DRAFT and UNMERGED. Never deploy, merge, delete user work or claim tests passed without evidence. Stop only when genuinely blocked by missing access, required input, or an external limit.

Apply these rules on every continuation:

- Keep PR #12 **OPEN, DRAFT, UNMERGED** until the user explicitly changes that instruction.
- Never merge, deploy, delete user work, force-push, reset user data, or rewrite branch history.
- Work only on the intended Windows offline branch for this stream. Do not alter production/staging deployments, databases, Android, or unrelated branches.
- Inspect the live branch head and PR state before writing. Use a fast-forward update with an expected-head check; if the branch moved, stop and reconcile rather than overwrite.
- Group related implementation, tests, and documentation into meaningful consolidated commits. Avoid tiny commits and avoid repeating already-passing tests without a reason.
- Reuse CI evidence only for the exact tested commit and scope. A docs-only commit does not inherit a claim that its content was runtime-tested; identify the implementation commit whose tests are being referenced.
- Report exactly what was run, what passed, what was not run, and what remains manual. Do not equate a CI installer artifact with a signed release or clean-device acceptance.
- Use synthetic data in CI. Never reset or overwrite the user's local clinic data.
- Continue automatically to the next feasible logical batch. Stop only for a real access, input, licensing/asset, or external-service blocker.

## 2. Product identity and scope

**Product:** POCKETDENTAL PRO by SVANAM SOFTS.

The requested Windows deliverable is a standalone Windows offline desktop edition based on the web product—not the old Android application. The Android build previously displayed the name “DentDesk” and outdated demo data; do not treat that build as the target product.

Core product modules expected in the broader application:

- Overview/dashboard
- Appointments
- Patients
- Dental chart
- Treatment plans and estimates
- Clinical records/notes
- Billing and payments
- Laboratory
- Inventory
- Reports
- Team
- Settings
- Product Help / handbook

Windows product requirements:

- One Windows computer per clinic for normal offline operation.
- Local username/password authentication; no Google sign-in in Windows mode.
- Local clinic data must remain safe and usable without internet.
- Optional cloud sync only after local workflows are proven safe.
- Intended 90-day trial and hardware/device-bound paid licensing. Expiry must never delete or corrupt clinic data.
- Preserve clinic workflows and data; no release claim until acceptance gates are complete.

## 3. Repository and deployment context

- GitHub repository: `ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO`
- Windows offline branch: `feature/windows-offline-desktop`
- PR #12 base branch: `feature/patient-tooth-explanation`
- PR #12 URL: https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/pull/12
- Web/PWA source was previously worked on under `E:\\POCKETDENTAL_PRO\\source\\web`.
- Windows offline workspace was previously at `E:\\POCKETDENTAL_PRO\\windows-offline-desktop`.
- A prior checkout was reported on `feature/patient-tooth-explanation` with three modified `web/` files. Do not discard or overwrite such work; inspect actual current Git state before any operation.

Previously recorded technology versions (verify current lockfiles before changing):
- Next.js 15.5.29 (an accidental upgrade to 16.5.0 was previously reverted)
- React 19.3.1
- OpenNext Cloudflare 1.20.20
- Wrangler 4.171.0

Previously recorded deployment/database context (reference only; do not deploy or mutate):
- Production Worker: `ezygames1234-cyber-pocketdental-pro.ezygames1234.workers.dev`
- Staging preview: `pocketdental-pro-preview.ezygames1234.workers.dev`
- Staging workspace/branch reference: `staging-deploy-28ead4a`
- Production Supabase project URL: `https://pkvhykmtdqjynyldyrpq.supabase.co`
- Staging Supabase project ref: `fhbhmozmjqtqkvaoflgy` (Tokyo; previously reported 21 tables, 49 policies, 212 functions, 34 migrations; migrations 0035–0037 were repaired/applied).
- Do not expose or commit credentials, API keys, publishable keys, service-role keys, tokens, or local environment files.

## 4. Current Git and PR checkpoint

At the time this handover was created:

- Branch head: `da9dd7595131671db5b8ceadf0e0425aef6a486d`
- Head commit message: `docs(desktop): record integrated clinical acceptance coverage`
- Tree: `05f14aa19896c6e0760b1c47d9fc945c76d3ca17`
- PR #12: state `open`, `draft=true`, `merged=false`; head matched the branch at `da9dd7595131671db5b8ceadf0e0425aef6a486d`.
- The branch was confirmed by GitHub API before this memory file was created.
- The branch has a prior empty commit `469a036ec0811152acdcc93947cd0889eb4e51c7`; do not rewrite history to remove it.

Recent commits of note:
- `6567d8ad16af0279689f4e66488a8d2127f4c88e` — integrated Electron acceptance coverage for team and clinic/branch settings.
- `425b040c697751b525da91861a367b4e5ebd00b0` — documentation reconciliation of offline validation status.
- `da9dd7595131671db5b8ceadf0e0425aef6a486d` — latest README evidence/status correction at the time of handover.

After this memory-file commit, update this section with the new branch head and verify PR #12 remains open/draft/unmerged.

## 5. Verified CI evidence and what it means

Implementation commit `6567d8ad16af0279689f4e66488a8d2127f4c88e` had three successful workflow runs on 2026-12-14:

| Workflow | Run ID | Result / scope |
|---|---:|---|
| Windows Offline Project Checks | 49232239018 | Passed; roadmap/project-context validation |
| Windows Installer Build | 49232238950 | Passed; integrated Electron acceptance, web build, installer packaging and artifact upload |
| Web CI | 49232239041 | Passed; dependency install, report-only security audit, TypeScript typecheck, Next.js build and Cloudflare OpenNext build |

The Windows installer workflow included synthetic-data integrated Electron acceptance for:
- clinic setup and patient workflows;
- clinical notes and dated FDI chart sessions, including signing/locking;
- RVG import, retrieval and file-picker cancellation;
- CSV report export;
- team administration;
- clinic profile and branch settings.

The team/settings acceptance covered owner/admin permissions, branch create/rename/activate/deactivate, team-member create/role change/activate/deactivate/password reset, administrator login, prohibited admin actions, SQL persistence and audit events.

Installer artifact from run `49232238950`:
- x64 installer artifact ID: `16725084049`
- diagnostic/build log artifact ID: `16725038768`
- The installer artifact is a CI test artifact, not a signed production release or proof of clean-device installation.
- Artifact link: https://api.github.com/repos/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/artifacts/16725084049/zip

Important evidence boundary:
- These runs tested `6567d8ad`, not the later documentation-only head `da9dd7595131671db5b8ceadf0e0425aef6a486d`.
- No workflow run was triggered by the docs-only commit at `da9dd7595131671db5b8ceadf0e0425aef6a486d`.
- Do not say that the docs-only head itself ran all application tests. State that the latest implementation CI evidence is from `6567d8ad` and identify the tested scope.
- A prior implementation commit `ab9cf5b7c72e8172aa75483370d22156aa440af0` also had successful CI, but its installer artifact is older and must not be represented as current.

## 6. Implemented foundations and current acceptance status

Reported/implemented Windows foundations include:
- Electron desktop shell with context isolation, sandboxing, restricted navigation, CSP and a narrow preload IPC bridge.
- Encrypted SQLite local storage, Windows OS-protected database-key storage, local migrations and local username/password authentication.
- Local services and desktop web-shell screens for patients, appointments, clinical notes, dated FDI chart sessions/surfaces, 2D comparison, adult permanent-tooth 3D viewer, RVG, treatment plans, billing/payments, laboratory orders, inventory, reports, team and clinic/branch settings.
- Durable encrypted local sync outbox and atomic domain-event writer integration. This is a local queue, **not cloud sync**.
- Encrypted backup/restore service and a synthetic cross-module restore test covering appointment, treatment plan, invoice/payment, lab order, inventory, audit history and RVG bytes.
- Interactive 2D FDI chart, patient-friendly explanations, and an adult permanent-tooth 3D viewer.
- Contextual Help and an HTML module handbook route.

Do not infer complete parity from the presence of screens or services. The PR description and parity docs explicitly leave full Windows workflow parity open. Some screens/settings are not yet migrated to local storage or accepted end-to-end.

## 7. Dental chart and 3D FDI status

Relevant files:
- `web/src/app/patients/[id]/tooth-3d-viewer.tsx`
- `desktop/tests/tooth-3d-viewer-safety-contract.test.cjs`
- `docs/windows-offline/FDI-CHART-PARITY.md`
- `desktop/renderer/chart-visual.js`

Verified source-level behavior:
- The 3D viewer uses Three.js and GLTF loader with `/models/teeth.glb`.
- It maps permanent FDI quadrants 1–4 and positions 1–7 (28 teeth).
- Position 8 (third molars) is deliberately unsupported by this model.
- Primary dentition is deliberately unsupported by this model.
- Unsupported teeth show a clear fallback message directing the user to the 2D FDI chart.
- Safety tests verify that primary teeth and third molars do not receive misleading 3D anatomy highlights; the 2D chart continues to expose adult and primary dentition.
- Viewer has model lifecycle/disposal, resize handling, controls and fallback behavior.

Do not fake or remap missing anatomy. Extending 3D to primary teeth and third molars requires a properly licensed, anatomically suitable asset and corresponding tests. This is an asset/licensing blocker, not a reason to remove safety checks.

## 8. Product Help / original 15-page PDF

The user supplied an original 15-page PDF named:
`POCKETDENTAL_PRO_Product_Guidance_and_Module_Walkthrough(1).pdf`

Verified original Library file details:
- file ID: `file_000000005f9c8211acf131f7bae16cb6`
- Library file ID: `libfile_54f3c55ed5288191adcbf1cd0969dce0`
- 15 pages; 71,727 bytes.
- Materialized working path at the time: `/mnt/data/files/POCKETDENTAL_PRO_Product_Guidance_and_Module_Walkthrough(1).pdf`
- Intended repository destination: `web/public/docs/POCKETDENTAL_PRO_Product_Guidance_and_Module_Walkthrough.pdf`
- Existing handbook page: `web/src/app/desktop/handbook/page.tsx`
- Packaging config: `desktop/scripts/build-web.cjs`

A second similarly named Library PDF was model-generated and must not be substituted for the original. Exact original bytes were verified. A safe way to transfer the binary into GitHub was not available during the prior session; GitHub text/base64 blob APIs exist, but transferring the entire ~95,636-character base64 payload from the file runtime was not yet solved. Do not create a placeholder, reconstruct the PDF, or claim integration until the exact original bytes are committed and packaged. Re-investigate a reliable binary transfer path if this becomes possible.

## 9. Other user-facing requirements and known product details

- Remove Google login prompt from Windows mode; retain PDF help functionality. Do not remove unrelated PWA authentication or PDF help.
- Windows login should be local username/password only.
- User wants stable in-app, screen-aware doctor journey guidance across registration, examination plans, billing and reminders/automessages; avoid jumpy/blurred overlay arrows.
- Product branding palette: `#0B1F44`, `#007BFF`, `#00C6FF`, `#F5F7FA`.
- Brand: SVANAM SOFTS; website reference: https://svanamsofts.com
- User has previously reported offline UI gaps/errors to verify against current source before acting: sign/lock behavior; RVG import validation message (“Enter a valid image type and label”); dental chart visibility; 3D comparison; predefined treatments/material dropdowns; lab suggestions/types; Help integration.
- A local test clinic was previously created with owner “Shrishail”, clinic “SVanamsofts”, timezone Asia/Kolkata, INR and Main Branch. This was test context only. Do not assume current local DB state or reset it.
- User once requested a testing reset without backup after a local login error. Do not repeat any reset; user data must be preserved.
- Earlier PWA menu navigation issue was reported on a deployed preview URL; do not make deployment changes as part of this Windows branch workflow.

## 10. Remaining release gates (not complete)

1. Full module-by-module Windows offline workflow parity and installed-app acceptance.
2. Physical Wi-Fi-disabled offline acceptance on representative Windows hardware.
3. Clean-device backup/restore and interrupted-write recovery acceptance.
4. Product Help: commit the exact original 15-page PDF, wire the handbook/help links, and verify it is included in the Windows package.
5. Dental chart: verify full 2D FDI workflows, explanations, surfaces, dated chart sessions and signing; extend 3D only with properly licensed primary/third-molar anatomy.
6. Clinical records, treatment plans, lab and inventory: complete local persistence and end-to-end workflow parity, not just UI routes.
7. Licensing: implement and verify 90-day trial, device binding, signed offline extensions, clock rollback/tamper handling and graceful expiry. Complete licensing was not present at the last checkpoint.
8. Cloud sync: authenticated transport, device registration, remote idempotency, background transfer, encrypted/resumable RVG transfer and conflict resolution. Existing outbox is local only.
9. Code signing, update channel, upgrade/rollback and uninstall/data-preservation acceptance.
10. User's final installed-app acceptance before any final release claim.

Do not use real patient data until Windows runtime, backup/restore, security, migrations and clinical acceptance gates pass.

## 11. Suggested next-work selection

At each continuation:
1. Inspect branch, PR, tree and recent CI state.
2. Inspect existing roadmap/parity matrices and source callsites before selecting work.
3. Choose the largest coherent batch that is actually unblocked and within branch scope.
4. Prefer source-backed workflow parity and meaningful integrated tests over status-only documentation edits.
5. Avoid re-running expensive suites unless code changed in the tested area, a run failed, or a gate requires fresh evidence.
6. For blocked tasks, continue with another unblocked module; record the blocker precisely.
7. For 3D unsupported teeth, seek an appropriately licensed model asset or proceed with non-asset parity work.
8. For PDF integration, solve exact-byte transfer without altering the original PDF.
9. Commit once per coherent batch, push via non-force expected-head update, then verify branch head, PR state, CI and artifacts.

## 12. Useful repository documentation

The following existing docs are part of the source of truth and should be read before making overlapping changes:

- `docs/windows-offline/PROJECT-CONTEXT.md`
- `docs/windows-offline/ROADMAP.md`
- `docs/windows-offline/RELEASE-GATE-STATUS-2026-12-12.md`
- `docs/windows-offline/OFFLINE-PARITY-ACCEPTANCE-MATRIX.md`
- `docs/windows-offline/FDI-CHART-PARITY.md`
- `docs/windows-offline/LOCAL-AUTH-SECURITY.md`
- `docs/windows-offline/CLINIC-SETTINGS-PARITY.md`
- `docs/windows-offline/CLINICAL-NOTE-PARITY.md`
- `docs/windows-offline/APPOINTMENT-PARITY.md`
- `docs/windows-offline/WEB-UI-PARITY-PLAN.md`
- `docs/windows-offline/WEB-WORKFLOW-SERVICE-MAP.md`
- `docs/windows-offline/REPOSITORY-AND-DATABASE-AUDIT.md`
- `docs/windows-offline/SYNC-OUTBOX-FOUNDATION.md`
- `desktop/README.md`

---
**Maintenance rule:** This file is a handover, not an authority over live Git state. Always verify branch/PR/CI and source before acting. Update this file in a later consolidated commit when material project decisions, test evidence, blockers, or acceptance status change.
