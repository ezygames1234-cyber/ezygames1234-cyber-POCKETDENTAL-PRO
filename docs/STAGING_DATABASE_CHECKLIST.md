# POCKETDENTAL PRO — staging database gate

This checklist is for the isolated Supabase staging project only.

- Staging project: `pocketdental-pro-staging`
- Staging ref: `fhbhmozmjqtqkvaoflgy`
- Production project ref is intentionally not recorded in this document.
- The staging project must contain synthetic patients and synthetic radiographs only.

## 1. Verify the target

Run from `web/`:

```powershell
npx --yes supabase@latest --version
npx --yes supabase@latest projects list
npx --yes supabase@latest link --project-ref fhbhmozmjqtqkvaoflgy
```

Confirm the displayed project name/ref is `pocketdental-pro-staging / fhbhmozmjqtqkvaoflgy` before continuing. The local link state is ignored by Git.

## 2. Review migrations without applying them

```powershell
npx --yes supabase@latest migration list --remote=fhbhmozmjqtqkvaoflgy
npx --yes supabase@latest db push --dry-run --remote=fhbhmozmjqtqkvaoflgy
```

The dry-run must list the expected pending migrations in order and must not show unrelated destructive operations. Review the SQL for every pending migration, especially:

- `0023_tooth_surface_items.sql`
- `0024_chart_billing_handoff.sql`
- `0025_patient_radiographs.sql`
- `0026_billing_chart_validation.sql`
- `0027_tooth_surface_item_event_history.sql`
- `0028_preserve_radiographs_on_patient_delete.sql`
- `0029_dated_tooth_chart_sessions.sql`
- `0030_radiograph_examination_link.sql`
- `0031_invoice_chart_context.sql`
- `0032_invoice_chart_source_guard.sql`
- `0033_treatment_plan_chart_source_guard.sql`
- `0034_invoice_initial_balance_guard.sql`

Do not run `db reset`. Do not omit `--remote=fhbhmozmjqtqkvaoflgy`. Do not use a generic linked target.

## 3. Apply only after review

A staging migration application is a separate approval gate. First record the dry-run output and confirm the target ref again. Only then run:

```powershell
npx --yes supabase@latest db push --remote=fhbhmozmjqtqkvaoflgy
```

Never apply this branch's migrations to production as part of staging validation.

## 4. Clinical acceptance checks

Use synthetic patient identities and synthetic X-rays:

1. Same patient + same FDI tooth: the matching radiograph is selectable and shown with its date.
2. Same patient + different FDI tooth: it is not presented as a matching image.
3. Different patient: no image can be selected or surfaced in the explanation.
4. Multiple matching radiographs: date selection is explicit.
5. No match: a clear no-match state is shown; the 2D chart remains usable.
6. Adult and primary FDI ranges: unsupported 3D teeth fall back to the 2D chart without blocking charting.
7. Surface selection, treatment-plan handoff, estimate and invoice preserve the exact FDI surface context.
8. Role checks and practice isolation: staff cannot read or edit another clinic's records.
9. More than 30 radiographs: pagination/order remains stable and no records disappear.
10. Event history: insert and update create append-only records with old/new FDI identity, lifecycle and notes; UPDATE, DELETE and TRUNCATE are rejected.
11. Lifecycle: completed work cannot silently revert; correction workflow remains a separate future requirement.
12. Patient archive/deletion: archive remains the normal workflow; hard deletion of a patient with registered radiographs must be rejected by the `0028` RESTRICT foreign key. Confirm no private storage object is orphaned and that immutable event snapshots remain available under the approved retention policy.

## 5. Preview release gate

Only after staging migration and synthetic acceptance tests pass:

- Configure the Cloudflare preview Worker with staging Supabase URL and staging publishable key only.
- Enable Cloudflare Access before sharing the preview.
- Verify no production Supabase secrets or patient data are present.
- Do not merge PR #4 or deploy production until clinical acceptance is signed off.

## 6. Additional review findings before staging approval

- The current dependency audit on PR head `058fe07e` reports 6 advisories: 5 moderate and 1 high. The high advisory is in transitive `postcss`; npm's suggested remediation requires a Next.js 16 major upgrade. OpenNext remediation also reports a major-version change. Do not run `npm audit fix --force`; first test compatible patched versions on a separate dependency branch, then rerun the complete CI matrix.
- Migration `0027` creates immutable event snapshots without foreign keys by design. Confirm the clinic's retention, correction, export, and lawful-erasure policy before using real patient data. The trigger and RLS behavior must be integration-tested on staging with ordinary authenticated users and a privileged migration owner.
- Migration `0025` originally cascaded deletion of radiograph metadata when a patient was hard-deleted, but Supabase Storage objects do not participate in PostgreSQL foreign-key cascades. Migration `0028` changes the radiograph-to-patient foreign key to `ON DELETE RESTRICT`, preventing hard deletion while registered radiographs exist. Test that the restriction works on staging. Patient archival remains preferred; a future audited retention/deletion workflow must explicitly clean up private Storage objects before metadata is removed.
- Migration `0025` currently grants clinical users SELECT/INSERT on radiograph metadata and has no ordinary-user DELETE policy. Keep this intentional until an authorized, audited cleanup workflow exists; do not add broad delete permissions as a quick fix.
- The 3D model currently highlights the whole tooth, not an independently segmented surface. Surface-level clinical selection remains in the 2D FDI chart and must remain the source of truth.

18. Concurrency: race a chart save and radiograph link against signing the same examination. Sign-off must wait for in-flight writes or cause later writes to fail; no item or image may be attached after SIGNED status commits.
19. Date boundary: verify an India-local examination date around midnight Asia/Kolkata is accepted for the local current date and future dates are rejected server-side.

20. Signed radiograph immutability: after sign-off, attempt to unlink, replace, edit, or delete a radiograph associated with that examination; all ordinary client writes must fail. Unassigned legacy radiographs must remain visible and unchanged.
21. Legacy import date: verify the generated label uses the Asia/Kolkata calendar date and clearly states that the original clinical examination date is unavailable.

22. Retention integrity: after creating chart events, test the approved patient retention/deletion path. Immutable event snapshots must not be deleted or block patient deletion solely because of a session foreign key; radiograph retention remains governed separately by migration 0028 and its explicit cleanup policy.

23. Archived patient session operations: attempt to create a dated examination and to sign an existing examination for an archived patient; both RPCs must reject the request. Race session creation and sign-off against patient archival and confirm the patient row lock serializes each operation so no new session is created or signed after archival commits. The examination must remain unchanged after rejected sign-off.
24. Archived patient radiograph association: attempt to insert or link a radiograph to an OPEN examination after its patient is archived; the database trigger must reject the association. Race radiograph linking against patient archival and confirm the patient row lock serializes the operations so a link cannot be committed against an archived patient. Existing unassigned legacy radiographs must remain unaffected.

25. Invoice clinical traceability: create an invoice linked to a completed chart item and verify authorized billing roles see only that invoice's patient, FDI tooth, surface, finding and dated examination context. Verify the RPC rejects unauthorized roles and never returns records from another practice. Confirm invoices without a linked chart item continue to display normally, and legacy linked items clearly show that the examination date is unavailable.


26. Invoice source database guard: attempt to insert an invoice linked to a BASELINE or PLANNED chart item; the database must reject it even if the application validation RPC is bypassed. Verify a completed item from another patient or practice is rejected. Race invoice creation against a chart-item lifecycle update and confirm the row lock yields a consistent result. After invoice issue, attempt to remove or replace its source item; the trigger must reject the change. Confirm unlinked invoices remain allowed and the trigger does not grant billing roles general chart-table read access.


27. Treatment-plan FDI source guard: create a plan linked to a PLANNED finding for the same active patient/practice and verify success. Attempt BASELINE and COMPLETED source states, a source from another patient/practice, and a source belonging to an archived patient; all must be rejected by the database trigger even when the application action is bypassed. Race plan creation against a source lifecycle update and patient archive; row locking must produce a consistent result. Attempt to remove or replace a plan's existing source and verify rejection. Confirm unlinked treatment plans still work.


28. Nullable legacy chart notes: create or retain a chart item whose notes field is NULL, then update its lifecycle/details in an OPEN examination. The chart write and append-only event trigger must succeed; the event snapshot should store an empty string for the missing note without losing any non-empty note text. Confirm event history remains append-only and signed-session protections still apply.


29. Treatment-plan tooth identity: attempt to attach a PLANNED chart finding for FDI tooth 36 to a treatment plan whose `fdi_code` is 46. The database trigger must reject the mismatch, even when inserting directly and bypassing the server action. A matching source tooth and plan tooth must continue to succeed.


30. Primary dentition comparison alignment: when the previous examination contains primary-tooth findings and the current examination contains none, verify both side-by-side mini FDI charts still render the primary upper and lower arches. The current side must show empty primary teeth rather than hiding the entire dentition; reverse the scenario as well.


31. Whole-tooth and surface-specific comparison ordering: create a whole-tooth finding and a surface-specific finding with equal `updated_at` timestamps. The mini-chart must consistently display the surface-specific state for that surface. Then vary timestamps: the later update must win regardless of whether it is whole-tooth or surface-specific. Repeat with multiple surface-specific findings sharing timestamps and confirm stable rendering after refresh; confirm both chart and radiograph comparison headers show each examination's date, optional title and Asia/Kolkata creation time so same-day sessions are distinguishable.


32. Whole-tooth surface visualization and accessible history: save a `WHOLE` finding for an FDI tooth and verify all five visible surface polygons reflect its lifecycle state and expose the whole-tooth finding in their accessible labels and hover/title history. Add a newer surface-specific finding and verify only that surface displays and announces the newer state while the remaining surfaces retain and announce the whole-tooth state. Repeat with the whole-tooth update newer than the surface-specific entry and verify it takes precedence on all surfaces. Check equal timestamps: surface-specific state wins on its matching surface. Confirm keyboard activation still selects the requested surface.


33. Radiograph date timezone consistency: upload or link a radiograph with a timestamp near UTC midnight and open it from the patient image list, the 2D+X-ray explanation modal and previous/current examination comparison. Confirm all three show the same calendar date in Asia/Kolkata, including when the browser device timezone is configured outside India.


34. Archived-patient invoice source guard: attempt to insert a new invoice linked to a COMPLETED chart item after the patient has been archived. The database trigger must reject the new source link and leave existing invoices unchanged. Confirm the same completed source for an active patient remains valid, unlinked invoices remain supported, and patient/item row locking produces a consistent result when invoice creation races patient archival.


35. Invoice initial balance guard: attempt to insert a new invoice with `paid_paise > 0`, `status = 'PAID'`, or any non-`ISSUED` status. The database trigger must reject each attempt. Confirm a normal new invoice with zero paid balance and `ISSUED` status succeeds, and a separately inserted valid receipt still updates the balance/status through the existing payment trigger. Confirm unlinked invoices remain supported.

36. Multi-clinic billing isolation: use a test account with active memberships in two clinics. Verify the clinic selector displays each clinic's actual name and switching clinics scopes patients, invoices, receipts and invoice-linked FDI context to the selected clinic only. Verify a patient prefill from another clinic is not retained after switching, and an invalid/unjoined clinic ID falls back to an accessible clinic without exposing data. Attempt invoice creation and payment recording with a forged clinic ID and with a user lacking a billing role in that clinic; both actions must be rejected. Confirm valid billing roles can create invoices and record receipts only within their selected clinic.

38. 3D viewer resource lifecycle: on a supported permanent tooth, open the 3D explanation, allow the model to load, close it, and repeat several times. Confirm the canvas and animation loop are removed on close, replaced GLTF source materials are disposed without prematurely disposing textures shared by cloned materials, and cloned materials/geometries/textures are disposed on teardown. Also close while the model is still loading and confirm late-loaded resources are disposed; verify unsupported primary/third-molar fallback and load-error fallback leave the 2D chart and X-ray usable.
