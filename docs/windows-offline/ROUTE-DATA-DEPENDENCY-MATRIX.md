# POCKETDENTAL PRO Windows Edition — Route and data dependency matrix

Audit branch: `feature/windows-offline-desktop`  
Source baseline: `feature/patient-tooth-explanation` at `69ad4c8f1d8ddf1da1d48e9fc38de71a3ae997e8`

This matrix records the Supabase data references found in the audited Next.js route/page and server-action files. The local Windows adapter must implement these operations before claiming the corresponding feature works offline.

| Area / source | Tables / RPC / storage references | Offline implementation obligation |
|---|---|---|
| Dashboard `app/page.tsx` | practice_members, practices, branches, patients, appointments | Local clinic context and dashboard aggregates |
| Patient list `patients/page.tsx` | practice_members, practices, patients, branches | Search, filter, register, archive and branch association locally |
| Patient registration action | practice_members, patients, branches, audit_logs | Transactional create + duplicate check + audit event |
| Patient workspace `patients/[id]/page.tsx` | practice_members, patients, clinical_notes, appointments, tooth_surface_item_events, tooth_chart_sessions, tooth_surface_items, patient_radiographs, bucket `pocketdental-rvg` | Local patient aggregate, history, chart/exam state and radiograph metadata/files |
| Patient chart actions | practice_members, patients, tooth_states, clinical_notes, tooth_chart_sessions, tooth_surface_items, audit_logs; RPC create_tooth_chart_session, sign_tooth_chart_session | Preserve FDI chart rules, examination lifecycle, signature/lock semantics and audit |
| Radiograph upload action | practice_members, patients, tooth_chart_sessions, patient_radiographs, audit_logs; bucket `pocketdental-rvg` | Validate image bytes/type/size; save file and metadata atomically/recoverably; verify exam linkage |
| Appointments page/action | practice_members, patients, branches, appointments, audit_logs | Local schedule, overlap checks, status transitions and audit |
| Clinical records page | practice_members, clinical_notes, patients | Local clinical note storage and patient linkage |
| Treatment plans page/action | practice_members, patients, treatment_plans, tooth_surface_items, tooth_chart_sessions, audit_logs | Local treatment plans with chart linkage and lifecycle validation |
| Billing page/action | practice_members, patients, invoices, invoice_payments, practices; RPC get_invoice_chart_context and can_invoice_completed_surface_item; invoice/payment functions | Paise-safe calculations, payment allocation, chart source validation and immutable financial history |
| Inventory page/action | practice_members, inventory_items, inventory_suppliers, inventory_movements, branches, audit_logs | Stock movement transaction, supplier/item records and stock invariants |
| Laboratory page/action | practice_members, patients, branches, lab_orders, audit_logs; RPC transition_lab_order | Lab order workflow, multiple work types, transition rules and event history |
| Reports page | practice_members, patients, appointments, invoices, invoice_payments | Local report queries and PDF/export generation |
| Team page/action | practice_members, practice_invitations; Supabase Auth admin invite flow | Local staff accounts/roles. Email invitations remain deferred until online or replaced by a controlled local staff-creation workflow |
| Settings page/action | practice_members, practices, branches, audit_logs | Local clinic settings, branch management and audit |
| Login/setup/auth callback/password reset | Supabase SSR auth, auth.users, cookies, redirect/callback flows | Local authentication/session/owner bootstrap. Cloud password reset/invitation callback is not available offline |
| Shared Supabase clients and middleware | `@supabase/ssr`, Supabase URL and publishable key, `auth.getUser()` | Backend adapter and local auth provider for Windows; leave web provider intact |

## SQL/migration domain map

The source tree contains 38 ordered SQL migration files (`0001`–`0038`). The migration set defines or evolves:

- Clinic identity, memberships, roles, branches and invitations.
- Patient registration and appointment scheduling, including dentist overlap and submission idempotency guards.
- Clinical notes, tooth states, tooth surfaces, surface event history, lifecycle guards, dated chart sessions and signed examination behavior.
- Treatment plans and chart-to-treatment linkage.
- Invoices, invoice payments, payment-application logic, chart-to-invoice validation and initial-balance guards.
- Inventory items, suppliers, stock movements and movement application.
- Laboratory orders, transition verification, event recording/immutability and multiple work types.
- Patient radiographs, private Storage bucket policies, examination linkage and storage access/cleanup guards.
- Tenant-scoped RLS policies, role helper functions and SECURITY DEFINER trigger guards.

Key database behaviors identified from the inspected migrations include `has_practice_role`, `manage_practice_member`, `accept_practice_invitation`, `apply_invoice_payment`, `apply_inventory_movement`, `transition_lab_order`, `record_lab_order_event`, `guard_tooth_surface_lifecycle`, `record_tooth_surface_item_event`, `create_tooth_chart_session`, `sign_tooth_chart_session`, `guard_patient_radiograph_chart_session`, and `can_invoice_completed_surface_item`. The local service must reproduce semantics and tests, not copy Postgres function names mechanically.

## Audit limitations / next verification

- This is a source-reference inventory, not yet a complete behavioral equivalence proof.
- Before implementing each domain, enumerate all SQL function bodies, constraints, indexes, trigger ordering, RLS policies and storage policies from all 38 migrations and build a traceable requirement/test for each behavior.
- Run a complete static search for every Supabase SDK call, environment variable, server action and direct browser API dependency; include generated/conditional paths and auth flows.
- Confirm schema parity against a schema-only export of the actual staging database before data migration. Do not connect this audit to production or copy patient data.
- The PWA and Android projects remain unchanged by this audit branch.
