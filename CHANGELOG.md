## 2026-12-26 — Make billing audit events transactional
- Write invoice-created and invoice-payment-received audit records from PostgreSQL AFTER INSERT triggers in the same transaction as the billing record.
- If an audit write fails, the invoice or payment insert rolls back instead of silently succeeding without an audit event.
- Remove duplicate best-effort audit writes from Billing server actions; keep the existing actor, clinic, invoice and receipt metadata.
- Add migration `0059_transactional_billing_audit.sql`; apply it to Supabase before testing invoice and payment workflows.
- No existing invoice/payment/audit rows are rewritten; no native Android/Firebase or deployment changes.

## 2026-12-26 — Correct billing pagination page parsing
- Correct the page-number matcher so numeric query values such as `?page=2` are parsed as page numbers.
- Clarify that an empty outstanding-bills section refers only to the currently displayed invoice page.

## 2026-12-26 — Complete billing totals and paginated invoice history
- Replace the misleading latest-100/latest-300 billing calculations with exact clinic-wide invoice totals from an authorization-checked database function.
- Paginate invoice review in pages of 20 and load all receipts for the invoices shown on the current page, avoiding a global 300-receipt cutoff.
- Show exact clinic invoice count and outstanding-bill count; retain clinic RLS and payment write restrictions.
- Add migration `0058_billing_summary_rpc.sql`; apply it to Supabase before testing the updated Billing page.
- No existing invoice/payment records are changed; no native Android/Firebase or production deployment changes.

## 2026-12-26 — Enforce appointment status lifecycle
- Add migration `0057_validate_appointment_status_transitions.sql` to enforce valid appointment status changes in PostgreSQL, including direct authenticated updates.
- Allow Scheduled → Arrived / No show / Cancelled; Arrived → In treatment / No show / Cancelled; and In treatment → Completed.
- Permit same-status updates while preventing terminal statuses (Completed, No show, Cancelled) from being reopened or changed.
- Keep existing clinic-role permissions and appointment overlap protections unchanged; existing appointment rows are not rewritten.
- Apply this migration to Supabase before testing the updated appointment workflow.

## 2026-12-26 — Enforce appointment dentist membership
- Validate every assigned dentist against an active `dentist` membership in the appointment's clinic at the database boundary, including direct inserts and reassignment updates.
- Add migration `0056_validate_appointment_dentist_membership.sql`; unassigned appointments remain allowed and existing appointment rows are not rewritten.

## 2026-12-26 — Validate invoice line items in the database
- Validate every non-null treatment-plan reference in invoice items against the invoice's own patient and clinic, and reject duplicate plan references at the database boundary.
- Add migration `0055_validate_invoice_item_plan_references.sql`; it does not modify existing invoice records.
- Keep the immutable validation function executable by authenticated inserts, as PostgreSQL evaluates CHECK constraints under the inserting role; public and anonymous execution remain revoked.
- Validate every persisted invoice line item as an object with a bounded description, positive integer paise amount, and a null or UUID treatment-plan reference.
- Require the sum of item amounts to equal the invoice subtotal and cap the number of items and total at the supported limits.
- Preserve legacy invoices with an empty line-item array; no existing invoice or payment records are rewritten.
- Add migration `0054_validate_invoice_line_items.sql`. Apply it to Supabase before testing the database guard.
- No native Android/Firebase code or production deployment changes.

## 2026-12-26 — Enforce treatment-plan progress through a validated database transition
- Revoke direct authenticated UPDATE privileges on treatment plans, including previously granted column-level update privileges.
- Require every new treatment plan to start as PROPOSED with zero completed sittings and no consent; consent activation then runs through the same validated RPC.
- Add `transition_treatment_plan(uuid,text,text)` as the only permitted path for consent activation and sitting progression; it checks the clinic role, locks the plan row, validates the current state and prevents progress beyond planned sittings.
- Route the Treatment Plans server actions through the database function and retain clinic audit-log entries and patient-context redirects.
- Add migration `0053_validate_treatment_plan_transitions.sql`. Apply it to Supabase before testing these workflow changes.
- No native Android/Firebase code or production deployment changes.

## 2026-12-26 — Tighten laboratory update and prescription read permissions
- Revoke direct table UPDATE on laboratory orders for authenticated users; workflow status changes must use the validated `transition_lab_order()` RPC.
- Replace the all-members prescription read policy with an owner/admin/dentist-only policy, matching the currently defined prescription issuing roles.
- Add migration `0052_restrict_prescription_reads_and_lab_updates.sql`. Apply it to the target Supabase project before treating the permission changes as active.
- No patient data, native Android/Firebase code, or deployment settings changed.

## 2026-12-26 — Remove legacy broad clinical-record read policies
- Add migration `0051_remove_legacy_member_read_policies.sql` to remove the original member-wide patient and appointment SELECT policies.
- Keep the existing role-specific RLS policies as the effective authorization rules; PostgreSQL OR-combines permissive policies, so leaving the older policies in place would bypass those role restrictions.
- This migration is additive and safe for an already-migrated database; apply it to the target Supabase project before onboarding doctors with real patient records.
- No application data, Android/Firebase code, or deployment configuration changed.

## 2026-12-26 — Preserve patient context and align licence access checks
- Preserve the originating patient when consent is recorded or treatment sittings are advanced, and return Billing to the originating patient workspace after invoice creation, duplicate detection or payment recording.
- Validate the Billing return patient against the authenticated active clinic before showing a patient-specific Back to workspace link; keep the dashboard fallback for independently opened Billing.
- Align the licence-status gate with the database licence rule, including future start dates and `access_until` carry-forward access for early renewals; show scheduled and preserved-access details without changing licence records.
- No Android, Firebase, database schema, or production deployment changes.

## 2026-12-26 — Return to the originating Clinical Workspace after treatment estimates
- Preserve the selected patient ID when a treatment estimate is saved or a duplicate submission is detected.
- Make the Treatment Plans “Back to workspace” link return to that patient’s Clinical Workspace when the patient belongs to the active clinic; retain the dashboard fallback for plans opened without a patient context.
- Keep treatment-plan records, consent handling, and Android/Firebase code unchanged.

## 2026-12-26 — FDI selected-tooth actions without mandatory X-rays
- Added immediate patient-explanation and treatment-estimate actions for a single selected FDI tooth, available before the finding is saved.
- Carried the selected tooth, surface, and mapped procedure into Treatment Plans; saved chart records retain their existing source-linked estimate action.
- Made X-rays explicitly optional in the patient explanation. The tooth illustration and clinical explanation remain available when no radiograph is attached.
- Added mobile-first, full-width touch targets for the selected-tooth actions. No Android, Firebase, authentication, database schema, or patient-record storage changes.

## 2026-12-26 — Cloudflare metadata icon runtime compatibility
- Removed explicit Edge Runtime declarations from the generated app and Apple metadata icon routes so OpenNext can bundle them with the default server runtime.
- Preserves the generated 512px app icon and 180px Apple touch icon; no clinical data, auth, database, or Android code changed.

## 2026-12-26 — CI build validation
- Extended unified web/PWA CI beyond TypeScript checking to run the same OpenNext Cloudflare Worker build command used by staging deployment.
- Build validation uses non-secret placeholder public Supabase settings; it does not connect to or modify any clinic database, and it does not deploy.

## 2026-12-26 — PWA icon compatibility and cache isolation
- Added generated 512px app and 180px Apple touch PNG icon routes using Next.js metadata file conventions.
- Marked the manifest icon as maskable for supported Android launchers.
- Restricted service-worker cache cleanup to PocketDental-owned cache names so it cannot delete unrelated same-origin application caches.

## 2026-12-26 — Browser-installable PWA foundation
- Added a web app manifest, PocketDental Pro app icon, and client-side service-worker registration for the unified web/PWA branch.
- Added a conservative service worker that caches only versioned Next.js static build assets; it does not cache pages, authentication, API responses, Supabase traffic, patient records, or form submissions.
- Added standalone display metadata for supported mobile browsers. Offline access to live clinic workflows is intentionally not enabled because clinical data must remain server-authoritative.

## 2026-12-26 — Unified web/PWA integration
- Made the unified web/PWA branch the sole selectable source for the staging deployment workflow and added a dedicated branch-scoped TypeScript CI workflow; no deployment was triggered.
- Integrated the web/PWA FDI chart selection-restoration fix from the 3D feature branch while preserving the prescription-builder branch's patient workspace and prescription workflows.
- Added a visible save confirmation and pending state for dental chart saves, plus mobile-friendly FDI chart touch targets and layout.
- Added editable Indian dental-practice phrase suggestions for Subjective, Objective, Assessment and Plan clinical note fields; free typing and manual editing remain available.
- Kept clinical notes append-only and unsigned on save. No native Android, Firebase, Google Sign-In, Firestore, or database schema changes.

- Fix global loading indicator TypeScript errors by including form operations in the operation type and explicitly typing the XMLHttpRequest async flag.
- Add a centered global “Doctor Ji, Just Wait…” indicator tied to in-flight same-origin fetch/XHR requests and internal page navigation; show real activity state without fabricated percentage progress.

- Fix staff invitation activation when Supabase omits the invitation ID from verified auth metadata: recover only one unexpired pending invitation for the exact verified email, reject ambiguous matches, and retain the database RPC's verified-email and exact-invitation checks.\n\n# POCKETDENTAL PRO — Changelog

All notable application updates are recorded here. Versions follow Semantic Versioning: `MAJOR.MINOR.PATCH`.

## [Unreleased]

- Give each patient a stable, distinct colour tab and matching invoice-card accent in Outstanding Bills so reception staff can visually track multiple invoices by patient; invoice amount edits remain separate from saved treatment-plan estimates.

- Add a Clinical Workspace first-visit walkthrough and floating Help menu covering patient overview, dated examinations, copy-forward and signing, FDI tooth/surface findings, RVG uploads, comparisons, chart history, prescriptions and clinical notes; add a printable step-by-step guide at `/guides/clinical-workspace`.

- Show only unpaid and partially paid invoices in the main Billing screen; move fully paid invoices into a collapsible Invoice History that displays only invoice date and amount paid.

- Add grouped dropdown presets for common Indian dental-clinic additional invoice charges, including consultation, imaging, preventive care, restorations, endodontics, prosthetics, surgery, orthodontics, implants, paediatric services, materials and laboratory fees; retain a custom-charge option with editable amounts.
- Simplify the printed invoice/PDF developer footer to the clickable `Developer: www.svanamsofts.com` credit.

- Add a patient-specific planned-procedure picker to Billing, editable procedure fees, custom additional charge rows, live subtotal/GST/total calculations, server-side treatment-plan ownership checks, and persisted itemized invoice lines for history, print/PDF and WhatsApp sharing. Original treatment-plan estimates remain unchanged.

- Add print / Save PDF and WhatsApp sharing actions to each saved billing invoice, including invoice totals, paid amount, outstanding balance, and a centered SVANAM SOFTS developer credit with website link on printed bills.

- Add a searchable predefined invoice-description catalogue covering common Indian dental consultations, diagnostics, preventive care, restorations, endodontics, crowns and bridges, oral surgery, periodontics, prosthodontics, implants, orthodontics, paediatric dentistry, trauma, follow-up and laboratory services; retain custom descriptions.

- Require exactly 10 digits for patient mobile numbers in the registration form and server action; reject 11-digit and other-length entries with a clear validation message.

- Add a mobile PWA usability layer with safe-area-aware spacing, a sticky compact dashboard header, improved touch targets, cleaner mobile cards and grids, responsive clinic forms, horizontal table handling, and mobile-friendly modal layouts. Presentation-only changes; app architecture, routes, database, authentication, and business logic remain unchanged.


- Replace in-page prescription printing with an isolated print document so hidden patient-workspace content cannot create repeated pages or push thermal receipts to later pages. Generate a content-sized thermal page and scale A4/A5 content to fit one sheet.

- Keep a selected medicine visible in the medicine-name field while its details are completed; clear the field only after Add medicine is clicked.
- Rework A4, A5, 80 mm and 58 mm prescription print layouts to isolate a single page/receipt, contain overflow and avoid trailing blank PDF pages.
- Make searchable dropdowns close on Escape or outside click, restoring the last committed value when Escape is pressed.
- Replace the prescription medicine datalist with the shared searchable picker so medicine entry matches the rest of the app while supporting custom names and brand-strength autofill.
- Apply predefined plan-title suggestions and exact procedure matching when creating a treatment plan from an individual patient's FDI chart; retain manual entry.


- Add a centered bottom-of-page developer credit to printed prescriptions, with a clickable https://www.svanamsofts.com link that remains interactive in supported PDF exports and when the PDF is shared as a WhatsApp document.

- Close searchable dropdowns with Escape and restore the last committed selection, discarding unfinished text.
- Search the full clinic patient list rather than restricting patient matches to the latest 100 records.
- Add dashboard-wide clinic search across patients, appointments, treatment plans, laboratory orders, invoices, inventory and authorized clinical notes.

- Allow up to four predefined or custom dental instructions per prescription and print them at the lower-left of the A5 prescription.
- Enforce the four-instruction limit on the server and expand the dental aftercare instruction library.
- Refine the prescription medicine picker to visually match the frequency selector while retaining free-text medicine entry.
- Constrain prescription printing to one A5 page and suppress extra blank pages with a dedicated print-only layout.
- Add searchable predefined Indian dental laboratory instructions / notes, with custom notes supported.
- Add searchable predefined treatment-plan titles and dental procedures, retaining custom entry and required-field validation.
- Improve global Dental Intelligence research queries and show clear empty/error states instead of leaving stale or blank loading content.

- Add app-wide scroll preservation for form submissions and server actions across the workspace. Save the viewport position before a form action and restore it after redirects, page refreshes, or server-rendered content updates; do not force navigation clicks to retain an old page position.
- Use one medicine-name field with clinic-brand suggestions while allowing any typed medicine to be added with the same Add medicine control; remove the separate manual-entry block.
- Collapse prescription history behind one toggle button and reveal only the prescription label and date when opened.
- Preserve the doctor's current page scroll position when a prescription is saved and the patient page reloads.

- Allow clinicians to add medicines manually when a drug is absent from the clinic brand list; manually entered name and strength are included in saved prescription items, print/PDF, and WhatsApp summary.
- Keep print/PDF and WhatsApp sharing available for the just-saved prescription, and keep prescription history compact (label and date only).

- Simplify the prescription composer: remove dose and duration fields, add selectable dental instruction templates with editable custom text, retain next-visit scheduling, and use a compact A5 print layout without browser print headers/footers.

- Grant authenticated read/insert privileges for structured prescriptions while retaining append-only RLS authorization.

- Keep patient workspace available if the optional structured prescription-history read fails; show a clear warning instead of crashing the entire patient page.
- Correct next-visit date validation in prescription saving.
- Make dashboard patient search responsive and connect it to clinic-scoped patient lookup by name, mobile number, or patient code.
- Restrict the staging deployment selector to the approved prescription feature branch to prevent accidental baseline deployments.

## [0.2.0] — Prescription builder candidate (not deployed)

- Add structured dental prescriptions with editable medicine, dose, frequency, and duration fields.
- Add clinic and doctor details, next-visit scheduling, print/PDF layout, and WhatsApp text sharing.
- Add clinic-scoped prescription history and authorization.
- Staging deployment is pending approval and the required Supabase staging migration.

## [0.1.0] — Existing baseline

- Baseline version before structured prescription builder.
- Existing clinic dashboard, patient workspace, and dental chart functionality.

- Redesign the prescription pad around a clinic-owned medicine brand list (brand and strength only), separate from inventory.
- Add saved clinic address/contact and per-doctor qualification/registration details for prescription headers.
- Add compact medicine selection, clinician-entered dose/duration, quick frequency choices, next-visit date, print/PDF and WhatsApp text sharing.
- Add staging migration `0048_prescription_profile_and_brands.sql`; apply it to staging before testing the redesign.

- Fix prescription printing so the A5 prescription is isolated from the hidden application layout and constrained to one page.

- Keep the chosen medicine name visible until it is added to the prescription, then reset the picker and medicine-entry fields.
- Replace conflicting prescription print overrides with fixed one-page A4/A5 canvases and compact continuous thermal receipts; keep receipt content within a single print job for end-of-job cutting.

## Unreleased
- Reworked prescription print output into a standalone print document with fixed A4/A5 page canvases and independently sized 58mm/80mm thermal receipts; removed the oversized fixed-height thermal page and corrected receipt content flow.
- Constrained standard paper output to one physical page and scaled content to fit instead of generating repeated overflow pages. Browser/PDF and physical thermal-printer verification remains required.
