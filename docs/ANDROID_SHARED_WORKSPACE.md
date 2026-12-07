# Android shared workspace architecture

## Product rule
The Android app must show the same POCKETDENTAL PRO workspace as Web/PWA. It must not create a second clinic identity, patient directory, or parallel set of clinical records.

## Implementation
- Android launches the configured HTTPS POCKETDENTAL PRO web application inside a native WebView shell.
- The web application remains the single source of truth for Supabase authentication, clinic memberships, role-based access, patients, appointments, clinical records, treatment plans, billing, laboratory, inventory, reports, and contextual Help.
- Android and browser users therefore use the same login and clinic membership. A patient created on either platform is read from the same Supabase database.
- The Android shell supports browser history/back navigation, same-origin navigation, file selection for uploads, and handing PDF/download links to an installed viewer.
- The Android application ID is intentionally retained as `com.aistudio.dentdesk.kqmzxp` so existing installations can be updated. The launcher display name is POCKETDENTAL PRO.

## Data safety
- The legacy Firestore repository is no longer the active Android workspace.
- Its demo seeding entry point now fails closed and cannot create synthetic patients, appointments, or clinic profiles.
- Existing Firestore data is not deleted or migrated by this change.
- No Firebase-to-Supabase bulk copy is attempted. The shared web application reads only the clinic records already present in the configured Supabase project.
- No Firebase/Google sign-in is required by the Android shell. Users sign in through the same POCKETDENTAL PRO Supabase login as Web/PWA.

## Deployment configuration
The Android build reads `POCKETDENTAL_WEB_APP_URL` from a Gradle property or environment variable. The default is the known production Worker URL:
`https://ezygames1234-cyber-pocketdental-pro.ezygames1234.workers.dev`

To build against a separate test environment, pass an explicit HTTPS URL:
`-PPOCKETDENTAL_WEB_APP_URL=https://your-approved-preview.example`

Do not point a real-patient build at the synthetic-data staging project. Do not put Supabase service-role keys, passwords, or patient data in Android resources or BuildConfig.

## Acceptance checks before release
1. Sign in on Android using the same Supabase account as Web/PWA.
2. Verify the selected clinic name and membership match Web/PWA.
3. Verify the same patient count and patient codes on both platforms.
4. Create a synthetic test patient on Web and confirm it appears on Android; repeat in the opposite direction.
5. Verify a patient update is visible on both platforms after refresh.
6. Verify a user without clinic membership cannot view another clinic.
7. Verify role restrictions for patient registration, clinical records, billing, and staff access.
8. Verify patient-file uploads and PDF handbook opening on Android.
9. Verify back navigation, session persistence, sign-out, and expired-session handling.
10. Inventory the retired Firebase workspace and verify whether it contains any user-entered real patient records; back up and reconcile those records before any retirement decision. Do not delete them.
11. Do not merge or release until production Worker availability, production Supabase schema, and the above acceptance checks are confirmed.

## Known release gate
The production Worker previously returned HTTP 500 in the project history. This Git change does not claim that the production Worker or production database migrations are healthy. Restore and verify the production web deployment before distributing a production APK.
