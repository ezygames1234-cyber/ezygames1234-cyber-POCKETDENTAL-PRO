# POCKETDENTAL PRO — Web application

Web workspace for POCKETDENTAL PRO by SVANAM SOFTS. The Android project remains at the repository root; this app is isolated in `web/`.

## Requirements
- Node.js 20.9+ (Node 22 LTS recommended)
- npm
- A Supabase project is optional for the initial UI preview and required when data/auth integration is enabled.

## Run locally
```powershell
cd web
Copy-Item .env.example .env.local
npm install
npm run dev
```
Open http://localhost:3000.

The dashboard currently uses clearly labelled synthetic demo values. The patient registration dialog is a UI preview and does not save patient data.

## Environment
Set these in `.env.local` when a Supabase project is ready:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Never put a Supabase service-role key, database password, signing key, or real patient information in source control or browser-exposed variables.

## Database foundation
Apply `supabase/migrations/0001_initial_schema.sql` to a fresh Supabase project. It establishes practices, memberships, branches, patients, appointments, audit records, and initial tenant-membership RLS. This is a development foundation, not a completed production security review. Role-specific authorization, secure clinic onboarding, append-only financial records, backup/restore tests, and independent security review are still required before real patient data.

## Included first milestone
- Responsive clinic dashboard shell
- Navigation for all planned modules
- Schedule, activity, quick-action and operational summary panels
- Patient registration UI preview (not persisted)
- Supabase browser/server client scaffolding
- Initial multi-tenant SQL migration
- GitHub Actions typecheck/build workflow

## Planned modules
Patients and family phone grouping, appointments and conflict checks, FDI charting, SOAP notes and prescriptions, treatment plans, billing and paise-safe receipts, lab tracking, inventory, reports, staff permissions, audit exports, and offline-safe draft handling.
