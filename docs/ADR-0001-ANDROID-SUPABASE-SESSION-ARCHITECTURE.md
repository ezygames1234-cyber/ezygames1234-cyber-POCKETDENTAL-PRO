# ADR-0001: Android authentication and shared clinic workspace

- **Status:** Proposed; documentation only
- **Date:** 2026-12-07
- **Scope:** Native Android application and the POCKETDENTAL PRO Web/PWA
- **Decision owner:** Product owner approval required before implementation or backend cutover

## Context

The native Android application currently uses Firebase anonymous authentication and Cloud Firestore under `users/{firebaseUid}`. The Web/PWA uses Supabase email/password authentication and Postgres with `practices` and `practice_members` as the clinic tenancy model.

A Firebase anonymous UID is not a Supabase Auth user ID. The two identities cannot be equated, and the current Android Firestore repository is not a shared-data repository. The PWA's staging hostname is known, but the exact Supabase project identity, live migration state, and live RLS behavior have not been independently verified.

The Android app has a minimum SDK of 24. No implementation may silently raise that minimum or introduce a dependency that excludes API 24.

## Decision

Adopt Supabase Auth as the eventual shared sign-in authority for Android and PWA, using the same invitation-provisioned email/password account model as the PWA. Do not add Google Sign-In. Do not implement the backend connection until the project identity, API-24-compatible client approach, and membership/RLS behavior have been verified.

Keep the existing Firebase/Firestore implementation intact during the transition. Do not automatically link Firebase anonymous users to Supabase users, copy or delete Firestore data, or switch production reads/writes as part of this ADR.

## Proposed Android architecture

Separate identity/session concerns from clinic data access:

1. **AuthGateway** — sign in with email/password, refresh a session, restore a session, sign out, and expose explicit states: signed out, authenticating, authenticated, reauthentication required, and network unavailable.
2. **SecureSessionStore** — persist only the minimum Supabase session material required to restore the session. Never persist a password.
3. **MembershipRepository** — after authentication, query the signed-in user's active `practice_members` membership using the user's access token. Return a typed result: active membership, no active membership, multiple memberships requiring an explicit selection policy, or unavailable/error.
4. **ClinicDataSource** — a backend-neutral interface for clinic reads and writes. A future Supabase implementation must use the signed-in user's access token and preserve Postgres RLS. The current Firebase implementation remains a separate adapter until an approved cutover.
5. **SessionCoordinator** — serialize refresh operations, prevent concurrent refresh-token rotation, clear invalid local session state, and gate clinic screens on a valid session plus resolved membership.

Do not infer clinic access from user metadata, email domain, a locally cached role, or a client-supplied practice ID. The server-side membership and RLS policies remain authoritative.

## API 24 session storage requirements

Before selecting a Supabase SDK or HTTP stack, verify its published minimum Android API and dependency graph against minSdk 24. Do not raise minSdk to accommodate a library without explicit product approval.

If a compatible SDK is unavailable, evaluate a small HTTPS-based adapter rather than weakening the minimum SDK. Any such adapter must implement the provider's documented Auth and PostgREST protocols and be covered by integration tests; do not hand-roll cryptography or token validation.

For local persistence, use an API-23+ Android Keystore-backed AES-GCM key and store the encrypted session payload in app-private storage. The payload may contain the access token, refresh token, expiry metadata, and user ID only as needed. Requirements:

- Never store the user's password, service-role key, database password, or Supabase secret key.
- Do not put tokens in logs, analytics, crash reports, intents, clipboard, or plaintext preferences.
- Exclude session storage from Android backup/device-transfer rules.
- Write rotated refresh tokens atomically; only replace the previous token after a successful refresh response.
- Serialize refresh attempts so two requests cannot race a rotating refresh token.
- If the Keystore key is unavailable or invalidated, discard the unusable local session and require sign-in again; do not fall back to plaintext.
- Clear local session material on sign-out and on confirmed invalid/revoked refresh-token responses.
- Treat transient network failures differently from invalid credentials: preserve a still-valid session where safe, show offline/unavailable state, and retry only under bounded backoff.
- Never treat an unexpired locally stored access token as proof of authorization; server RLS remains decisive.

## Login and membership flow

1. User enters the same email/password credentials used by the PWA.
2. Android calls Supabase Auth using only the public project URL and publishable/anon key, never a service-role credential.
3. Android validates the returned session and securely stores it.
4. Android queries the signed-in user's active `practice_members` rows using that user's bearer token.
5. If exactly one eligible membership is returned, load the associated practice/branch context from authorized server data.
6. If no active membership exists, show a controlled “clinic access not assigned — contact your clinic administrator” state. Do not create a practice, owner membership, sample patients, or a default role.
7. If membership selection is genuinely needed, show only memberships returned by the authorized query and require an explicit selection. Do not guess.
8. All subsequent clinic requests use the same user-scoped credentials and rely on RLS and database constraints for tenant and role enforcement.

The Android UI may hide unavailable actions for usability, but UI checks are not authorization. Every write must still be rejected by server-side policy when the user lacks permission.

## Session lifecycle and failure behavior

| Condition | Required behavior |
|---|---|
| App restart with valid stored session | Restore securely, refresh when required, then resolve membership |
| Access token expired | Refresh once through the serialized coordinator |
| Refresh token rotated | Persist the new refresh token atomically |
| Refresh token revoked/invalid | Clear session and require sign-in |
| Keystore data cannot be decrypted | Clear unusable session and require sign-in |
| Network unavailable | Show offline state; do not fabricate empty clinic data or silently create a local clinic |
| No active membership | Block clinic workspace and provide administrator-contact guidance |
| User signs out | Clear local tokens and in-memory clinic state; do not delete server records |
| Membership removed while session remains valid | Subsequent server requests must fail under RLS; refresh membership state and block access |

Do not keep sensitive patient data available from an old account after sign-out or account switching. Any future offline clinical cache requires a separate threat model, encryption, retention, account-isolation, and device-loss review.

## Tenant and role authorization

- `practice_members` is the tenant-membership boundary.
- The server derives the authenticated user identity from the verified bearer token.
- The client must not supply or override the effective role.
- Android role names must be explicitly mapped to the PWA's lowercase role values. In particular, Android `OWNER` must not be silently mapped to `admin`.
- Do not add ordinary client-side membership insert/update/delete operations. Use the existing trusted provisioning/admin workflow and approved RPCs.
- Never bundle Supabase service-role credentials in the APK, PWA browser bundle, repository, CI artifacts, or logs.
- Keep existing RLS policies and immutable event/ledger workflows intact. Do not bypass RLS with privileged edge credentials for ordinary clinic access.

## Project identity and environment gate

Before any Android Supabase connection is implemented, an authorized operator must verify that the staging Worker hostname is configured with the intended Supabase project URL and publishable key, and separately identify the production project. Secret values must not be displayed or copied into Git. Record only non-secret project identifiers/environment labels and the verification method.

Also verify that the staging database has the expected migration history through migration 0038 and inspect effective RLS behavior using test users representing each role. Source migrations alone do not prove live schema state.

## Firebase coexistence, migration, and rollback

- Keep Firebase Auth/Firestore available until the owner approves a staged cutover.
- Preserve all existing Firestore documents and local file references.
- Do not equate Firebase UIDs with Supabase Auth UUIDs.
- Before importing any legacy data, take a verified backup, create an explicit identity/practice/branch/role crosswalk, dry-run the offline migration planner, compare row counts and checksums, and review all rejected or ambiguous rows.
- Preserve source IDs and original timestamps/authors; do not invent DOBs, staff identities, invoice/payment history, inventory movements, examination dates, or file bytes.
- Run any approved import first against an isolated staging project with a rollback procedure and reconciliation report.
- Define a cutover checkpoint and rollback path before redirecting Android reads/writes. Do not run dual writes without idempotency, conflict resolution, and a tested recovery procedure.

## Test strategy before release

### Unit tests
- Session state transitions and expiry calculations.
- Refresh serialization and refresh-token rotation.
- Atomic secure-store replacement and recovery after interrupted writes.
- Keystore unavailable/key invalidated behavior.
- Sign-out clearing of in-memory and persisted session state.
- No-membership, inactive-membership, multiple-membership, and role mapping cases.
- Network timeout versus invalid/revoked credential classification.

### Integration/security tests in isolated staging
- Sign in using a provisioned PWA test account.
- Verify membership lookup returns only the authenticated user's authorized memberships.
- Test every supported role against read/write permissions and cross-practice access attempts.
- Verify unauthorized requests are rejected by RLS even if a client manually calls the endpoint.
- Test token expiry, refresh rotation, revoked sessions, sign-out, account switching, and offline recovery.
- Confirm no service-role key or patient data appears in APK resources, logs, crash output, or CI artifacts.

### Device compatibility
- Build and run on API 24 and a current Android release.
- Verify encrypted session restoration, process death, app update, device reboot, and Keystore failure paths.
- Confirm the native Compose application remains native; no WebView replacement.

## Explicit non-goals of this ADR

This document does not implement Supabase authentication, change Firebase configuration, create or alter database rows, run migrations, modify RLS, access patient data, deploy the PWA, or produce a release APK/AAB. Those require separate implementation review and explicit approval at the relevant live-system gates.

## Acceptance gates

- [ ] Staging and production Supabase project identities independently verified.
- [ ] API-24-compatible dependency/client approach selected and tested.
- [ ] Secure session-store implementation reviewed.
- [ ] Membership resolution and RLS tested with role-specific staging accounts.
- [ ] Android/PWA schema and workflow parity verified.
- [ ] Existing Firestore backup and migration reconciliation completed.
- [ ] Cutover and rollback approved by product owner.
- [ ] Device acceptance completed before release.
