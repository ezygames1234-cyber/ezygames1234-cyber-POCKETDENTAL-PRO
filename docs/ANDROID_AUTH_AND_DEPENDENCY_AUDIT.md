# Android authentication and dependency audit

- **Date:** 2026-12-07
- **Branch:** `feature/android-shared-workspace`
- **Scope:** Static source review only; no Android device, Firebase, Supabase, or patient records accessed.

## Verified build constraints

Source: `app/build.gradle.kts`

- `minSdk = 24`; this is the current compatibility floor and must remain unchanged unless the product owner explicitly approves otherwise.
- Java source/target compatibility is 11.
- Firebase Auth and Firestore are active dependencies through the Firebase BOM.
- OkHttp, Retrofit, Moshi, and DataStore are present in the version catalog but their implementation dependencies are currently commented out.
- No Supabase Android SDK/client dependency is active.
- The current project uses Kotlin coroutines and Compose.

Source: `gradle/libs.versions.toml`

- OkHttp 4.10.0, Retrofit 2.12.0, Moshi 1.15.2, and Preferences DataStore 1.1.7 are catalogued.
- Catalog presence does not mean a dependency is packaged or that its transitive dependencies have been verified against API 24.
- Before adding any auth/network library, inspect its published minSdk, bytecode requirements, transitive dependencies, and release compatibility. Confirm with an API-24 build and device/emulator test.

## Verified current Android auth flow

Sources:
- `app/src/main/java/com/example/auth/FirebaseSessionManager.kt`
- `app/src/main/java/com/example/MainActivity.kt`
- `app/src/main/java/com/example/ui/screens/AuthScreen.kt`
- `app/src/main/java/com/example/ui/viewmodel/ClinicViewModel.kt`
- `app/src/main/java/com/example/data/repository/ClinicRepository.kt`

1. `AppContent` observes Firebase Auth state.
2. If Firebase has no current user, `attemptAnonymousSignIn` is invoked automatically.
3. If the Firebase user is still null, the UI temporarily renders `AuthScreen`.
4. `AuthScreen` offers an anonymous Firebase sign-in action, not email/password Supabase sign-in.
5. Once a Firebase user exists, `ClinicPracticeShell` is keyed by that Firebase UID and constructs a Firestore-backed `ClinicRepository`.
6. `ClinicViewModel` immediately calls `ensureSeededPractice(uid)` and subscribes to Firestore collections under that UID.
7. The repository verifies that the active Firebase UID equals the requested UID before Firestore operations.

Consequences:
- The current app has no Supabase login, refresh-token lifecycle, or Supabase membership lookup.
- A Firebase anonymous session may persist across app restarts, so the app can enter the clinic workspace without showing the temporary AuthScreen.
- The current clinic workspace is scoped to the Firebase UID, not the Supabase Auth UUID or a verified `practice_members` row.
- Replacing only the AuthScreen would be unsafe: MainActivity, ClinicPracticeShell, ClinicViewModel, and ClinicRepository are all coupled to Firebase UID and Firestore.
- The current role/branch selection is stored in the Firestore profile; it is not equivalent to a server-authorized Supabase membership role.
- The repository's `requireUserId()` error message says “signed in with Google” although the actual code uses Firebase anonymous sign-in. That wording is stale and misleading; it must be corrected in a separately tested UI/code change.

## Existing profile initialization detail

`ensureSeededPractice` now avoids creating fictional patient/appointment/clinical data. For a previously existing profile without `seeded == true`, it still updates the profile's `seeded` and `updatedAt` fields. It does not delete or rewrite the profile's patient subcollections. New Firebase users receive a basic profile with a default OWNER role and “My Dental Clinic”; that default is acceptable only within the current isolated Firebase workspace and must never be reused as a Supabase membership or authorization rule.

## PWA auth behavior verified from source

Sources:
- `web/src/app/login/page.tsx`
- `web/src/lib/supabase/client.ts`
- `web/src/lib/supabase/server.ts`

- PWA login calls `supabase.auth.signInWithPassword({ email, password })`.
- The UI says credentials are provided by the clinic administrator and access is invitation-only.
- Browser/server Supabase clients use `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, with a legacy anon-key fallback.
- PWA auth state is managed through `@supabase/ssr` cookies and middleware refresh behavior; this is not automatically transferable to Android token storage.

## Safe implementation boundary

Do not change the Android auth flow or add a live Supabase client until:
- the staging and production Supabase project identities are verified by an authorized operator without exposing key values;
- API-24-compatible dependency/client and secure token storage choices are validated;
- membership resolution and RLS are tested using provisioned staging accounts;
- the Firebase coexistence and rollback plan is approved.

A future migration must replace the Firebase-coupled composition and repository wiring as a coordinated change. Do not leave automatic anonymous sign-in active alongside a new Supabase login in a way that silently routes users to an empty Firebase workspace.

## Validation performed

- Read source files from the PR branch.
- No source code, Gradle dependencies, app configuration, secrets, backend settings, patient records, or deployments were changed by this audit.
