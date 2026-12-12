# Windows edition — reuse the existing web application UI

**Decision:** The Windows product must reuse the existing POCKETDENTAL PRO Next.js/React application UI and navigation. The separate /desktop pilot workspace is not the final product interface.

## Verified repository facts

- The existing product UI lives under web/src/app and includes dashboard, patients and patient detail, appointments, clinical records, FDI chart, radiographs, treatment plans, billing, laboratory, inventory, reports, team, settings, login and clinic setup.
- The Windows installer currently stages the Next.js standalone build, but Electron currently opens the local /desktop route.
- web/src/app/desktop/page.tsx is a separate, locally backed UI. It is not the same interface as the normal web application.
- The regular web application uses Supabase SSR in server components, middleware and server actions. Desktop mode now bypasses Supabase session refresh in middleware and the server Supabase adapter throws if accidentally called; each migrated route must still select its local screen before invoking Supabase. A packaged Next.js server alone does not make those flows work offline.
- Electron main process owns the encrypted SQLite database and domain services. Existing local services cover several core entities, but this is not yet a complete adapter for every web workflow.

## Target architecture

1. **One UI:** Keep the existing Next.js pages, React components, CSS, navigation, forms and patient-facing explanations as the shared UI. Do not recreate these screens in a second desktop renderer.
2. **Explicit data boundary:** Introduce typed application-service/repository ports for authentication, clinic/branches, patients, appointments, clinical records, FDI chart, RVG files, treatment plans, invoices/payments, laboratory, inventory, reports, team, settings and audit history.
3. **PWA adapter:** Preserve the existing Supabase implementation and behavior for web/PWA. Do not change production or staging configuration as part of this work.
4. **Windows adapter:** Implement the same ports against the Electron-owned encrypted local database and protected local file vault. Enforce the same role checks, clinic scoping, validation, transaction boundaries, immutable history and audit requirements as the web/Postgres implementation.
5. **Trusted local bridge:** Next.js server actions and route handlers must communicate with the Electron main-process service through a loopback-only, per-launch authenticated bridge. Do not expose SQLite, database keys, arbitrary SQL, or privileged service methods to the renderer. Bind only to loopback, use an unguessable per-launch capability, validate origin and request shape, and shut the bridge down with the app.
6. **Auth and middleware:** Add an explicit desktop runtime mode. Local login/session handling must be independent of Supabase cookies and Google auth. The PWA middleware and Supabase auth path must remain unchanged outside desktop mode.
7. **Offline files:** Store RVG images and documents in an encrypted local vault with stable metadata, hashes, authorization checks, backup/restore coverage and safe migrations.
8. **Optional sync:** Add sync only after local workflows are correct. Use durable idempotent events, conflict review and explicit acknowledgements. A local queued event must never be described as cloud-synchronized without a verified server receipt.

## Implementation sequence

### A. UI parity baseline
- Enumerate every existing web route, shared navigation item, dialog, form and role-gated action.
- Capture a route-to-use-case matrix and mark each route as shared UI, PWA data adapter, Windows data adapter, and acceptance test.
- Make the Windows app open the shared application entry point only after the local auth/data adapter is ready. Do not simply change /desktop to / while the root route still requires Supabase.

### B. Server-side data boundary
- Inventory all Supabase imports, auth calls, table queries, RPC calls, storage calls, middleware checks and server actions.
- Move business rules into typed use cases/repositories while preserving the existing web adapter.
- Implement the authenticated loopback bridge and Windows adapter; route every desktop operation through it.
- Remove direct browser Supabase access in desktop mode; keep PWA behavior unchanged.

### C. Domain and data parity
- Map every checked-in migration, trigger, function, constraint, RLS rule and storage policy to local schema/service tests.
- Complete all local services and transactions for the web app's full workflow set.
- Include file vault, backup/restore, audit history, import/export and upgrade migrations.

### D. Verification and release gates
- Route-by-route visual/UI parity checks against the web application.
- Synthetic end-to-end tests for every role and every workflow on Windows.
- Run with network access blocked and verify that no Supabase request is attempted in desktop mode.
- Verify encrypted database and file storage, backup/restore, upgrade and crash recovery.
- Verify PWA CI and existing web behavior remain unchanged.
- Build the Windows installer only from the same tested commit. Keep PR #12 draft and unmerged until explicit approval.

## Non-goals and safety

- Do not change the PWA, Android wrapper, production/staging databases or production deployments.
- Do not use real patient data in CI.
- Do not claim full parity because the installer launches or because the /desktop pilot works.
- Do not delete the current local pilot or any clinic data until a safe migration/export path is designed and tested.
- Do not make the local UI depend on cloud credentials or Google authentication.

## Current status

**IN PROGRESS — route migration and desktop isolation underway.** The Windows build still opens the transitional /desktop workspace, which now links to local-data screens for patient, appointment, clinical-record, treatment, billing, laboratory, inventory, report, team and settings routes. Middleware bypass and server-adapter guards prevent normal Supabase session access in desktop mode. These are interim local screens, not full visual/workflow parity. The complete typed adapter, full workflow coverage, network-blocked acceptance and release gates remain open. No feature-complete Windows build is claimed.
