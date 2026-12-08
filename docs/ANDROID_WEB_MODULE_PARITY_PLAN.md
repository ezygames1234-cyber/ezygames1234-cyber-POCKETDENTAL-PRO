# Android ↔ Web Module Parity Plan

**Status:** audit and implementation plan; no menu expansion or backend migration is claimed complete.

## Product requirement

The native Android app must expose the same clinic modules as the POCKETDENTAL PRO Web/PWA, use the same authenticated Supabase clinic membership and practice data, and enforce the same server-side role permissions. Android remains a native Jetpack Compose application; this plan does not replace it with a WebView.

## Verified Web/PWA navigation

Source: `web/src/app/dashboard-client.tsx` on `feature/android-shared-workspace`.

The dashboard navigation contains:
- Overview
- Appointments
- Patients
- Dental chart
- Treatment plans
- Clinical records
- Billing
- Laboratory
- Inventory
- Reports
- Team
- Settings

The dashboard also exposes contextual guided Help. Web route directories exist for appointments, patients, treatment-plans, clinical-records, billing, laboratory, inventory, reports, team, settings and help. Dental chart is part of the patient workspace routes.

## Verified Android navigation today

Source: `app/src/main/java/com/example/ui/viewmodel/ClinicViewModel.kt` and `app/src/main/java/com/example/MainActivity.kt`.

Android currently declares only six top-level modules:
- Today
- Schedule
- Patients
- Billing
- Labs & Stock
- Reports

The Android screens combine some Web modules (Laboratory + Inventory; Reports + Settings), and dental chart/treatment plans/clinical records are currently reached through the patient workspace rather than equivalent top-level destinations. There is no top-level Team destination or Overview label matching the Web navigation.

**Therefore the Android menu is not yet at Web parity.** Simply adding labels would be misleading: each destination needs a real screen, data source, loading/error states, role permissions and tests.

## Required Android destination map

| Web/PWA module | Native Android destination required | Current Android status |
|---|---|---|
| Overview | Overview dashboard | Today screen exists; parity review required |
| Appointments | Appointments | Schedule screen exists; rename/align |
| Patients | Patients | Exists |
| Dental chart | Dental chart / patient chart entry | Patient workspace tab exists; top-level entry absent |
| Treatment plans | Treatment plans | Patient workspace actions exist; top-level screen absent |
| Clinical records | Clinical records | Patient workspace clinical notes exist; top-level screen absent |
| Billing | Billing | Exists |
| Laboratory | Laboratory | Combined Labs & Stock screen |
| Inventory | Inventory | Combined Labs & Stock screen |
| Reports | Reports | Combined Reports & Settings screen |
| Team | Team | No equivalent top-level screen verified |
| Settings | Settings | Combined Reports & Settings screen |

## Implementation sequence and acceptance gates

1. **Navigation contract:** define stable module IDs, labels, ordering, icons, route ownership and role visibility. Preserve current module state and Android back behavior.
2. **Native screen parity:** split combined destinations where useful and add missing overview, dental chart entry, treatment plans, clinical records, team and settings screens. Reuse native patient workspace components where appropriate; do not create fake or placeholder functionality.
3. **Shared identity:** replace Firebase-anonymous-only workspace admission with Supabase email/password session and verified `practice_members` membership. No Google Sign-In. Do not equate Firebase UID with Supabase Auth UUID or infer a role from client state.
4. **Shared data:** implement repository interfaces and Supabase-backed implementations for each destination, respecting existing SQL RPCs, RLS, immutable ledgers/events, Storage and branch scope. Do not bulk-copy or dual-write Firestore records.
5. **Role enforcement:** derive capabilities from verified membership and server policy. Keep OWNER/admin role mapping explicit and reviewed.
6. **Quality gates:** unit tests for navigation and role visibility; repository contract tests; authenticated staging RLS tests; API 24 device validation; Android CI; accessibility and small-screen/large-screen navigation checks.
7. **Data transition:** inventory existing Firestore workspaces and plan a separately approved, reversible migration only after field-level mapping, identity verification, file-byte verification and reconciliation are complete.

## Safety boundaries

- Keep PR #8 draft and unmerged unless the user explicitly approves merge.
- No production deployment, release APK/AAB, live Supabase changes, migrations, auth changes, patient-data export or bulk data migration without explicit approval.
- Preserve Firestore records during the transition. Do not silently route existing users into an empty Supabase or Firebase clinic.
- Keep `minSdk = 24`; verify every new dependency and API before adoption.
- Never commit real clinic snapshots, credentials, tokens, service-role keys or patient data.

## Definition of done

Android and Web/PWA show the same twelve modules for the same verified clinic membership; every module performs the corresponding real workflow on shared Supabase records; role-based visibility and server-side authorization agree; no Google login is required; existing Firestore data remains preserved until an explicitly approved migration; and CI plus API 24 device tests pass.
