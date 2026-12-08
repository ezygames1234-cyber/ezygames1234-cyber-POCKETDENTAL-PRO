# Android APK — shared POCKETDENTAL PRO web application

**Implementation status:** initial WebView wrapper committed for preview validation. This is not yet a release-ready APK.

## Architecture
- The Android launcher opens the existing POCKETDENTAL PRO PWA at the configured HTTPS URL.
- The current build target is the staging preview: https://pocketdental-pro-preview.ezygames1234.workers.dev/
- The web app remains the single source of truth for UI, Supabase email/password authentication, clinic membership, role checks and patient data.
- No Google Sign-In or separate Firebase clinic session is used by the launcher.
- Android WebView enables JavaScript and DOM storage for the Next.js/Supabase web application, keeps the app's own HTTPS origins inside the app, opens unrelated HTTPS destinations externally, and supports WebView back navigation.

## Important boundaries
- The wrapper does not copy the website's source code into the APK; it loads the deployed web app over HTTPS. An internet connection is required.
- The APK can show only features currently deployed at the configured web URL. A staging URL is used for validation; production URL must not be substituted until staging tests pass and the owner approves the target.
- Camera/file chooser, downloads, notifications, external intents, PDF behavior, keyboard handling, session persistence, and Android device compatibility still require explicit device testing and may need native bridges.
- The old Kotlin/Firebase source files are retained in this branch for rollback and comparison but are no longer the launcher experience. Their data must not be deleted or migrated as part of this wrapper change.
- No production deploy, Supabase migration, data migration, release signing, or PR merge is performed here.

## Acceptance gates before calling the APK ready
1. CI compiles and packages the wrapper.
2. Install the resulting APK on a physical Android device.
3. Confirm web email/password login and session persistence.
4. Confirm all 12 web modules load and real clinic actions operate against the same Supabase practice.
5. Verify FDI chart, RVG upload, PDFs/help, file picker/camera, downloads and back navigation.
6. Test offline/error/retry behavior, screen rotation, keyboard and Android API 24+.
7. Only after the above, point the release build to the approved production URL and create a signed release APK/AAB.

## Build URL configuration
The current preview URL is configured as `BuildConfig.POCKETDENTAL_WEB_URL` in `app/build.gradle.kts`. Change it only through a reviewed branch/build configuration update.
