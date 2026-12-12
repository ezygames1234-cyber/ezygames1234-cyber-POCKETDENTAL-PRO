# Shared web UI route inventory — Windows parity baseline

This inventory is derived from the checked-in Next.js App Router source on feature/windows-offline-desktop. It records the current route surface; it is not proof that every route is fully migrated to local storage.

| Route | Source | Current data dependency | Windows parity target |
|---|---|---|---|
| / | web/src/app/page.tsx | Supabase SSR auth, membership, dashboard queries | Same dashboard UI backed by local adapter |
| /login | web/src/app/login/page.tsx | Supabase authentication | Local Windows login; preserve Supabase login on PWA |
| /forgot-password | web/src/app/forgot-password/page.tsx | Supabase password recovery | Desktop-specific local account recovery/help; no Google login |
| /reset-password | web/src/app/reset-password/page.tsx | Supabase password reset | Desktop-specific local credential change/recovery |
| /setup/clinic | web/src/app/setup/clinic/page.tsx | Supabase owner/clinic bootstrap | Local owner/clinic bootstrap |
| /patients | web/src/app/patients/page.tsx | Supabase patient list/search/actions | Same patient UI backed by local database |
| /patients/[id] | web/src/app/patients/[id]/page.tsx | Supabase patient, notes, chart, treatment and radiograph queries | Same patient detail UI backed by local services and file vault |
| /appointments | web/src/app/appointments/page.tsx | Supabase appointments, branches, patients, dentists and actions | Same appointment UI with local conflict checks and audit |
| /clinical-records | web/src/app/clinical-records/page.tsx | Clinical record data/actions | Same clinical-record UI backed by local clinical history |
| /treatment-plans | web/src/app/treatment-plans/page.tsx | Supabase treatment plans and actions | Same treatment plan UI backed by local service |
| /billing | web/src/app/billing/page.tsx | Supabase invoices, payments and actions | Same billing UI with atomic local financial ledger |
| /laboratory | web/src/app/laboratory/page.tsx | Supabase lab orders and actions | Same lab UI with local event history |
| /inventory | web/src/app/inventory/page.tsx | Supabase stock, items and movements | Same inventory UI with transactional local stock ledger |
| /reports | web/src/app/reports/page.tsx | Supabase report queries | Same reports UI from local records; label statutory limitations accurately |
| /team | web/src/app/team/page.tsx | Supabase memberships, roles and invitations | Same team UI with local role enforcement |
| /settings | web/src/app/settings/page.tsx | Supabase practice/branch settings and actions | Same settings UI backed by local settings service |
| /auth/callback | web/src/app/auth/callback/route.ts | Supabase OAuth/session callback | Not used for local Windows sign-in; PWA callback unchanged |
| /desktop | web/src/app/desktop/page.tsx | Electron preload API and local services | Transitional pilot only; not the final Windows UI |

## Shared UI components and workflows

- Shared shell: web/src/app/layout.tsx and web/src/app/globals.css.
- Dashboard UI: web/src/app/dashboard-client.tsx.
- Patient chart components: dental-chart.tsx, fdi-surface-chart.tsx, fdi-chart-comparison.tsx and tooth-3d-viewer.tsx.
- RVG components/actions: radiographs.tsx and radiograph-actions.ts.
- Appointment, billing, inventory, laboratory, team and settings server actions live beside their respective routes.
- Examination title and searchable picker components are shared UI and must remain available in Windows mode.

## Known architectural blockers before switching the Windows entry route

1. The root route calls Supabase auth and database queries directly in a server component.
2. Desktop middleware bypass and a server Supabase-client guard are now implemented. Continue route/action testing to prove every Windows path stays on local services.
3. Most module actions use Supabase server client calls; simply loading / in Electron will still invoke the cloud adapter.
4. The patient detail page and RVG flow include private object-storage operations; these need a local encrypted file-vault adapter.
5. Some client components use the Supabase browser client. These calls must be routed through an explicit desktop-safe server boundary without changing the PWA path.
6. Existing local SQLite services are not yet a complete replacement for every query, RPC, trigger, RLS rule, storage policy or transaction.

## Acceptance rule

Every route above must render the shared web UI in Windows mode and complete its required synthetic workflows with network access disabled. A route is not marked PASS merely because it returns HTML or because its page can be opened. PWA regression tests must continue to pass.

## Interim Windows route implementation status — 2026-12-10

The following routes now have desktop-mode branches that render local-data screens through the typed `window.pocketDental` bridge. These are **functional migration screens, not yet visual or workflow parity with the complete PWA screens**. The regular PWA branch remains the existing Supabase implementation.

| Route | Windows-local screen | Current coverage | Important remaining parity work |
|---|---|---|---|
| /patients | `patients/desktop-page.tsx` | Local patient search and registration/list | Match full web patient list, filters, edit/archive UX and validation |
| /patients/[id] | `patients/[id]/desktop-page.tsx` | Patient detail, notes, basic FDI findings, RVG, plan/invoice/lab summaries | Full editable demographics, visual 2D FDI chart, 3D explanation, complete RVG comparison and CRUD handoffs |
| /appointments | `appointments/desktop-page.tsx` | Local booking, filters, status changes and history | Visual calendar/day views and complete reschedule workflow parity |
| /clinical-records | `clinical-records/desktop-page.tsx` | Read-only index of up to 200 matching local notes, searchable by patient/code/note text and filterable by signature state | Full record/signature workflow and installed-Windows acceptance |
| /treatment-plans | `treatment-plans/desktop-page.tsx` | Create one-procedure plans; activate/complete | Multi-item editing, sittings, consent, chart handoff and richer estimate workflow |
| /billing | `billing/desktop-page.tsx` | Issue invoice from approved plan; receive payments | GST/tax particulars, invoice print/PDF, receipts, void/credit-note and chart-source validation |
| /laboratory | `laboratory/desktop-page.tsx` | Create patient-linked order with normalized multiple work types (up to 500 combined characters), plan link and status transitions | Full event review, lab dispatch/receipt/fit workflow and inventory consumption |
| /inventory | `inventory/desktop-page.tsx` | Item register, reorder levels, stock movements/history | Supplier/purchase orders, category/stock valuation parity and lab consumption UX |
| /reports | `reports/desktop-page.tsx` | Local operational summaries and CSV export | Full report catalogue, filters, print/PDF and reconciliation parity |
| /team | `team/desktop-page.tsx` | Local staff creation, roles, activation and password reset | Audit review and role-by-role acceptance tests |
| /settings | `settings/desktop-page.tsx` | Local clinic profile and branch management | Branch contact/address fields, complete preferences and settings acceptance tests |

The transitional `/desktop` route now links to these module routes after local sign-in. Electron still opens `/desktop`; do not switch the entry route until the shared application shell, route authorization, local adapter coverage and offline acceptance are complete. Middleware bypasses Supabase session refresh in desktop mode, and the server Supabase adapter rejects accidental calls.

### Verification boundary

- A successful offline-project documentation/audit workflow is not a web typecheck or UI acceptance test.
- The Windows installer workflow compiles/packages the current app, but a successful package alone does not prove all clinical workflows or visual parity.
- All new module screens must pass TypeScript/build checks and synthetic offline interaction tests before their rows can be marked PASS.
- No production/staging database, PWA deployment, Android build or live patient data is changed by this migration.
