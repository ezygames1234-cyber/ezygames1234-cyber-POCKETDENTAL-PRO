# Dated tooth-chart sessions: implementation decision

Status: design decision for feature branch; not a database migration and not applied to any Supabase project.

## Why this is required

`tooth_surface_items` is currently a patient-level current-state projection. Its unique key is (patient, dentition, FDI tooth, surface, finding), so an upsert for a later visit replaces the earlier row. The append-only `tooth_surface_item_events` preserves edits to that projection, but it does not make each examination a separately reviewable chart snapshot.

A "new examination" action must therefore not upsert into the existing patient-level key.

## Target model

1. Add `tooth_chart_sessions`, tenant-scoped to practice and patient. A session records its examination date, optional title, status (OPEN or SIGNED), creator, creation time, optional signer and signed time, and optional `copied_from_session_id`.
2. Add a required `session_id` to each new `tooth_surface_items` row and include it in the unique key. Keep the stable item UUID so existing treatment-plan and invoice links remain valid.
3. Add nullable `session_id` to event snapshots. Existing immutable events remain unassigned legacy history; do not rewrite or delete them. New events record their session.
4. Preserve existing patient-level chart rows by assigning them to a clearly labelled legacy-import session. Do not invent exact historical examination dates. Use a documented approximate/import date and make the UI label explicit.
5. Keep the existing append-only event trigger and completed-work lifecycle protections. Session signing must prevent ordinary edits to that session; corrections should be explicit and auditable.
6. Enforce tenant and patient consistency with composite foreign keys, RLS policies based on the existing `has_practice_role` helper, and server-side role checks. Only owner/admin/dentist may create/edit/sign sessions; clinical assistants may read them.
7. Make session creation and optional copy-forward atomic in the database. Copy-forward creates new rows in the new session; it never changes source rows. Preserve findings and lifecycle labels as a snapshot, but require clinician review before signing.
8. Do not automatically mark linked treatment plans, invoices, or radiographs complete/changed when a chart session is copied. Those are separate clinical and financial records.
9. Keep RVG images patient-scoped initially. A later explicit image-to-session association may be added without changing the patient's existing radiograph records.

## Patient explanation and chart comparison scope

The existing patient explanation modal is already implemented in the FDI finding history:
- The clinician opens it with **Explain to patient · 2D + X-ray**.
- It presents plain-language meaning and lifecycle status, an interactive rotatable/zoomable 3D tooth model, and a same-patient radiograph selector filtered to the same FDI tooth.
- The model is educational and currently highlights the whole tooth only. It does not provide independently segmented surfaces, automated image interpretation, or primary/third-molar coverage. Keep the 2D FDI chart authoritative.
- Follow-up UI work should make this explanation action discoverable directly from a selected tooth/finding, retain the same-patient/same-FDI image guard, and keep the modal usable on narrow screens. Do not imply that the 3D model diagnoses disease.

A separate **examination-to-examination chart comparison** is still outstanding and must be built on dated sessions, not inferred from the edit-event log. Once sessions exist:
1. Let an authorized clinician choose two sessions for the same patient; default to the selected session and its immediately preceding session.
2. Render two read-only 2D FDI charts side by side on wide screens and stacked on mobile, with examination dates and signed/open status visible.
3. Provide a synchronized difference layer and concise counts for new, changed, completed, removed/corrected, and unchanged findings. Match by dentition, FDI tooth, surface, and finding; do not treat a missing entry as clinically resolved unless the session snapshot explicitly records that state.
4. Selecting a difference must show both prior and current details, including lifecycle and notes. Preserve the original chart records; comparison is read-only.
5. Provide an accessible list/table equivalent to the visual chart so differences are not conveyed by colour alone.
6. Keep radiograph comparison separate and same-patient only. Where two dated images are available, allow the clinician to open them side by side; never auto-interpret them.

## Migration and rollout sequence

- Add the session table and indexes.
- Create one labelled legacy-import session per patient with existing chart rows; assign those rows to it.
- Add session identifiers to new event snapshots while retaining all existing event rows unchanged.
- Replace the old patient-level uniqueness rule with session-scoped uniqueness only after backfill succeeds.
- Add the RPC/transaction for create-and-copy-forward, with bounded row counts and server-side membership validation.
- Update the patient workspace to select a session, show examination date/status, create a new session, and compare prior sessions.
- Update the chart save action to require an open session and include its ID in writes.
- Verify treatment-plan/invoice foreign keys still resolve to the same stable surface-item IDs.
- Run migration tests, typecheck, app build, Cloudflare OpenNext build, and role/RLS regression tests before considering deployment.

## Safety invariants

- Never overwrite or delete a prior examination to create a new one.
- Never fabricate dates for legacy findings or events.
- Never allow an assistant/receptionist/accountant to mutate a clinical chart session.
- Never edit a signed session through the normal chart form.
- Never apply this migration to staging or production without explicit approval and a verified backup.
- The 2D FDI chart remains the clinical source of truth; the 3D view is educational, and RVG images remain supporting evidence rather than an automated diagnosis.

## Current implementation boundary

The current UI and data model remain unchanged until the full migration, server actions, session-aware chart reads/writes, and regression coverage can land together. This document is a design checkpoint, not a claim that dated sessions are already implemented.
