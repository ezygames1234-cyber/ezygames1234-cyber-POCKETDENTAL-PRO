# Exact source call-site inventory — automated baseline

**Source snapshot:** `dcc804ba4151c24dadf0b7a1de2522a5e9d006d7`  
**Successful workflow:** [48032805636](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48032805636)  
**Artifact:** `windows-offline-dependency-audit`, JSON + Markdown; artifact expires 2027-01-07.  
**Scope:** static literal-target scan of 40 TS/TSX/JS/JSX source files under `web/src` and `web/app`. This scan cannot resolve dynamic table names, indirect imports or runtime-generated queries.

## Verified scan totals

- SQL migration files: **38**, contiguous 0001–0038, no missing or duplicate numbers.
- Web source files: **40**.
- Files containing Supabase-related signals: **32**.
- Scanner now records literal table targets, RPC targets, storage bucket names and exported functions/actions per file.

## File-level dependencies

| Source file | Tables | RPCs | Storage | Exported actions |
|---|---|---|---|---|
| `app/appointments/actions.ts` | appointments, audit_logs, branches, patients, practice_members | — | — | createAppointment, updateAppointmentStatus |
| `app/appointments/page.tsx` | appointments, branches, patients, practice_members | — | — | — |
| `app/auth/callback/route.ts` | — | accept_practice_invitation | — | GET |
| `app/billing/actions.ts` | audit_logs, invoice_payments, invoices, patients, practice_members | can_invoice_completed_surface_item | — | createInvoice, recordInvoicePayment |
| `app/billing/page.tsx` | invoice_payments, invoices, patients, practice_members, practices | get_invoice_chart_context | — | — |
| `app/clinical-records/page.tsx` | clinical_notes, patients, practice_members | — | — | — |
| `app/dashboard-client.tsx` | — | — | — | — |
| `app/forgot-password/page.tsx` | — | — | — | — |
| `app/inventory/actions.ts` | audit_logs, inventory_items, inventory_movements, inventory_suppliers, practice_members | — | — | createInventoryItem, createInventorySupplier, recordInventoryMovement |
| `app/inventory/page.tsx` | branches, inventory_items, inventory_movements, inventory_suppliers, practice_members | — | — | — |
| `app/laboratory/actions.ts` | audit_logs, branches, lab_orders, patients, practice_members | transition_lab_order | — | createLabOrder, updateLabOrderStatus |
| `app/laboratory/page.tsx` | branches, lab_orders, patients, practice_members | — | — | — |
| `app/login/page.tsx` | — | — | — | — |
| `app/page.tsx` | appointments, branches, patients, practice_members, practices | — | — | — |
| `app/patients/[id]/actions.ts` | audit_logs, clinical_notes, patients, practice_members, tooth_chart_sessions, tooth_states, tooth_surface_items | create_tooth_chart_session, sign_tooth_chart_session | — | addClinicalNote, createToothChartSession, saveToothState, saveToothSurfaceItem, signToothChartSession |
| `app/patients/[id]/page.tsx` | appointments, clinical_notes, patient_radiographs, patients, practice_members, tooth_chart_sessions, tooth_surface_item_events, tooth_surface_items | — | pocketdental-rvg | — |
| `app/patients/[id]/radiograph-actions.ts` | audit_logs, patient_radiographs, patients, practice_members, tooth_chart_sessions | — | pocketdental-rvg | uploadPatientRadiograph |
| `app/patients/actions.ts` | audit_logs, branches, patients, practice_members | — | — | registerPatient |
| `app/patients/page.tsx` | branches, patients, practice_members, practices | — | — | — |
| `app/reports/page.tsx` | appointments, invoice_payments, invoices, patients, practice_members | — | — | — |
| `app/reset-password/page.tsx` | — | — | — | — |
| `app/settings/actions.ts` | audit_logs, branches, practice_members, practices | — | — | addBranch, updateClinicName |
| `app/settings/page.tsx` | branches, practice_members, practices | — | — | — |
| `app/setup/clinic/page.tsx` | practice_members | — | — | — |
| `app/setup/clinic/sign-out-button.tsx` | — | — | — | — |
| `app/team/actions.ts` | practice_invitations, practice_members | manage_practice_member | — | inviteTeamMember, updateTeamMember |
| `app/team/page.tsx` | practice_invitations, practice_members | — | — | — |
| `app/treatment-plans/actions.ts` | audit_logs, patients, practice_members, tooth_surface_items, treatment_plans | — | — | advanceTreatmentSitting, createTreatmentPlan |
| `app/treatment-plans/page.tsx` | patients, practice_members, tooth_chart_sessions, tooth_surface_items, treatment_plans | — | — | — |
| `lib/supabase/client.ts` | — | — | — | createClient |
| `lib/supabase/server.ts` | — | — | — | createClient |
| `middleware.ts` | — | — | — | middleware |

> Paths above are relative to `web/src`. The complete artifact includes exact `web/src/...` paths and per-file signal counts.

## Literal RPC inventory

- `accept_practice_invitation`
- `can_invoice_completed_surface_item`
- `create_tooth_chart_session`
- `get_invoice_chart_context`
- `manage_practice_member`
- `sign_tooth_chart_session`
- `transition_lab_order`

## Storage bucket inventory

- `pocketdental-rvg` (private RVG image storage)

## Review follow-ups

1. Trace every dynamic or indirect data access not captured by literal `.from("...")` / `.rpc("...")` patterns.
2. Check all UI pages for query projections, pagination, ordering and timezone assumptions.
3. Identify every mutation not exposed as a named server action (including direct browser client calls).
4. Add a test ensuring the scanner continues to include newly added source files and migrations.
5. Keep the generated artifact attached to each relevant CI run; this Markdown file is a reviewed baseline, not the generated source of truth.
