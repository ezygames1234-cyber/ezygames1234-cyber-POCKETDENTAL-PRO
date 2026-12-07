# POCKETDENTAL PRO Android/Web data alignment

## Current verified architecture
- Android is the native Kotlin/Jetpack Compose clinic application. Its operational modules use Firebase Authentication (anonymous sign-in) and Firestore.
- Web/PWA is a Next.js application using Supabase Auth and Postgres. Its patient list and registration routes contain Supabase queries/actions; its initial SQL migration defines practices, memberships, branches, patients, appointments and audit logs.
- These are currently separate identity and data systems. There is no verified Firebase-to-Supabase synchronization or shared patient identity mapping.
- The Web/PWA still has modules and production hardening that must be audited before it can replace the native clinical workflows. Do not use a WebView wrapper as a substitute for this work.
- Android keeps its native screens, workflows, PDF help, and contextual help in this change. The launcher display name is POCKETDENTAL PRO. The application ID remains unchanged for update compatibility.

## Demo-data prevention
- New Android Firebase users now receive an empty clinic profile ("My Dental Clinic" / "Main Clinic") rather than seeded fictional patients, appointments, notes, invoices, lab cases, treatment plans, and stock.
- Existing Firestore documents are not deleted, rewritten, or migrated by this change.
- Existing accounts with a profile are left intact. Historical demo rows already written to Firestore require a read-only inventory and explicit reconciliation; do not delete rows just because they resemble examples.
- Firebase anonymous sign-in remains in place. Google Sign-In is not required.

## Web/PWA data foundation
- Web patient routes query Supabase using the authenticated user's active practice membership.
- The repository contains sequential Supabase migrations through `0038_lab_multiple_work_types.sql`, covering the web app's patient, appointment, clinical charting/radiographs, treatment-plan, billing, team, inventory and laboratory features. These schemas are not yet proven to match the Android Firestore model field-for-field. Audit all migrations and role-specific RLS before using them as the shared production contract.
- Do not put service-role credentials in Android or browser code.

## Required shared-data project before claiming parity
1. Verify the actual production Worker hostname and its health; do not guess a hostname or point the app at the staging environment.
2. Verify which Supabase project contains the user's intended live clinic records and whether production migrations have been applied.
3. Inventory the existing Firestore user/clinic documents and collections read-only, including patients, appointments, tooth states, treatment plans, clinical notes, payments, lab cases, inventory, files and audit logs.
4. Back up and export existing Firestore data before any migration or deletion.
5. Design a complete Supabase schema for all required modules, including tenant/branch ownership, staff membership, role-specific RLS, audit immutability and file storage.
6. Define a stable mapping from Firebase UIDs and Firestore document IDs to Supabase auth users and UUIDs. Never match patients by name alone.
7. Build an idempotent migration with dry-run, row counts, checksums, rejected-row report and rollback plan. Preserve original IDs as external source IDs.
8. Test the migrated data in an isolated Supabase project using synthetic data first.
9. Add Android data access against the same secured Supabase schema, preserving all native workflows and enforcing the same role rules.
10. Run cross-platform acceptance: same clinic, same patient count and identifiers, patient creation/update in both directions, appointments, clinical history, treatment plans, billing, labs, inventory, files, sign-out and permission denial.
11. Only after verified parity, plan a controlled cutover. Keep Firebase data and backups intact until the user explicitly approves retirement.

## Release gate
This PR does not claim Android and Web/PWA are synchronized. It is a safe incremental step: retain the native app, stop seeding fictional records for new accounts, and change the Android display branding. Do not merge/release until CI passes and the shared-data migration and device acceptance are complete.
