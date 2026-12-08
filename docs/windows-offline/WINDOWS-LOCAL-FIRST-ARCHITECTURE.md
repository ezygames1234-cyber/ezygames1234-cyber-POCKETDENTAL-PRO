# Windows offline architecture decision record (proposed)

**Status:** Proposed target architecture; must be reviewed against repository build constraints before implementation.  
**Scope:** First commercial Windows release, one computer per clinic, full local workflows, optional cloud sync.

## 1. Product shape

Build a Windows desktop distribution that reuses the current React/Next UI where practical but moves all persistence and business rules behind typed application services. The desktop edition must not be a thin WebView wrapper that still requires Supabase/network access.

Recommended components:

1. **Electron main process** — owns application lifecycle, OS integration, local DB connection, filesystem, licence verification and backup operations.
2. **Hardened renderer** — React UI only; no Node integration, no direct filesystem or SQLite access, no remote code.
3. **Preload bridge** — narrow, versioned IPC API with schema validation and explicit command allow-list.
4. **Application/domain services** — actor-aware use cases and business invariants, independent of Next.js and Supabase.
5. **SQLite repository adapter** — local transactions and relational constraints. Use a reviewed SQLCipher-compatible build or equivalent at-rest encryption; do not invent cryptography.
6. **Private file vault** — RVG and attachments stored under an app-managed directory with opaque IDs, not user-controlled path fragments.
7. **Durable outbox** — records syncable domain events transactionally with local changes.
8. **Cloud adapter** — optional Supabase synchronization when connectivity returns; no cloud dependency for local reads/writes.
9. **Licence service** — signed offline trial/licence claims, device binding and DPAPI-protected local state.
10. **Backup/restore service** — consistent SQLite snapshot plus file vault manifest and checksums.

## 2. Framework decision

### Electron is the recommended first candidate

Reason: the current product is Next.js/React/TypeScript. Electron can reuse the web UI and TypeScript domain packages with lower UI rewrite cost than a native desktop rewrite.

Security requirements:
- `nodeIntegration: false`; `contextIsolation: true`; `sandbox: true`.
- Strict Content Security Policy; no arbitrary remote navigation or remote script loading.
- Preload exposes only named, typed commands; validate every payload in main process.
- Renderer never receives SQL access, file paths, secrets, service-role keys or signing keys.
- Use OS credential protection (DPAPI) for encryption key wrapping and licence-state protection.
- Code-sign installer and update packages; verify update signatures before applying.
- Restrict external links to allow-listed browser open operations.

Before choosing final Electron packaging, prove the current Next.js app can be bundled/served locally within the hardened shell. If Next server runtime is too complex to embed, extract UI routes/components into a Vite/React renderer while retaining shared domain/UI packages. Do not commit to a fragile Next server-in-Electron shortcut without a proof-of-concept.

## 3. Application boundary and adapters

Target flow:

`Renderer → Preload IPC → Application service → Repository ports → SQLite / file vault`

PWA flow remains:

`Next.js UI/actions → same application contracts where practical → Supabase adapter`

Use typed input/output contracts and typed domain errors. The current server actions must be split into:
- presentation adapters (FormData parsing, navigation/redirects);
- domain use cases (authorization, validation, transaction orchestration);
- persistence adapters (Supabase or SQLite).

No UI component should import Supabase directly in the Windows build. The dashboard browser sign-out is an explicit migration item.

## 4. Local data model principles

Do not mechanically clone Postgres SQL. Design a local schema that preserves semantics:

- Stable UUIDs for clinic, branch, patient, appointment, chart session, surface item, event, plan, invoice, payment, stock movement, lab order and radiograph identities.
- Clinic identity on every tenant-owned row and every file metadata record.
- Composite foreign keys or equivalent transaction checks to prevent cross-clinic references.
- Integer paise for all money; GST basis points; quantities stored in a fixed-precision representation with three decimal places (scaled integer preferred).
- Explicit `created_at`, `updated_at`, `created_by`, `updated_by`, and version/revision fields where appropriate.
- Append-only tables for clinical note revisions, tooth-surface events, invoice payments, lab events, audit events and sync events.
- Examination sessions with OPEN/SIGNED state and signer identity/time.
- Separate current-state projections and immutable event/history records.
- Unique scoped idempotency keys for form submissions.
- Indexes matching patient timelines, appointments by time/dentist, invoice ledger, stock movements, lab due dates and sync outbox.
- Schema version/migrations with tested forward migration and backup-before-upgrade.

## 5. Concurrency and transactions

Even one-PC-per-clinic, multiple app windows or background operations can race. Use SQLite WAL mode and short explicit transactions. For every domain command:
1. Resolve authenticated local actor and active clinic.
2. Validate role and same-clinic references.
3. Lock/serialize conflicting resource via SQLite transaction/conditional update.
4. Write primary row and related ledger/event rows.
5. Write audit event and sync outbox record in the same transaction.
6. Commit; only then report success to UI.

Required transaction groups:
- appointment booking + overlap guard + idempotency;
- invoice payment + invoice balance/status + receipt;
- stock movement + on-hand projection;
- chart item update + immutable event;
- session creation + copy-forward findings + audit;
- session signing + audit;
- lab transition + immutable event;
- treatment progression + compare-and-set + audit;
- sync apply + deduplication marker.

## 6. RVG file vault

- Store files beneath an application-owned directory, partitioned by opaque clinic/patient IDs.
- Never trust original filenames as paths; preserve original display name only as metadata.
- Verify file signature (JPEG/PNG/WebP), MIME, byte size and content hash.
- Use temp-write → fsync where supported → atomic rename → DB metadata commit, with a recoverable journal for crash windows.
- Read through IPC streams or controlled file handles; never return unrestricted local file URLs.
- Patient deletion must be blocked while retained radiographs exist unless an approved audited retention/deletion workflow is invoked.
- Backup manifests include file ID, relative opaque key, byte size, SHA-256 hash and associated metadata.
- Restore verifies all hashes before declaring backup healthy.

## 7. Optional cloud synchronization

Sync is an adapter, not the source of truth while offline.

- Every local mutation creates a durable outbox event in the same transaction.
- Events have stable event UUID, clinic/device ID, aggregate type/ID, schema version, actor, event time, monotonic local sequence and payload hash.
- Upload uses idempotent server application; retry must never duplicate an invoice payment, stock movement, chart event or lab transition.
- Server acknowledgement marks event applied; failures retain event with retry metadata.
- Store a local sync cursor and last successful sync.
- Use per-aggregate version/causal metadata; wall-clock timestamps alone are insufficient.
- Conflict policy: never silently overwrite signed clinical sessions, clinical notes, issued invoices, payments, stock ledger entries or immutable lab/chart events. Surface a reviewable conflict.
- Define tombstones and retention explicitly; deletes must not silently remove clinical history.
- Sync RVG objects separately but link them through stable IDs and checksums. Missing object upload/download must be retryable.
- Authentication credentials for cloud sync are separate from local login; local workflows remain available if remote auth expires.

## 8. Backup and restore

Backup is independent from sync:
- Snapshot database consistently (SQLite backup API or equivalent), not by copying a live DB file casually.
- Include RVG vault, manifest, schema version, application version, clinic ID and checksums.
- Encrypt backup with a user-held recovery secret or documented recovery mechanism; DPAPI-only encryption must not make backups unrestorable on another computer.
- Restore to a temporary location, verify DB integrity + every file hash, then swap into place with rollback capability.
- Never overwrite an existing clinic dataset without explicit confirmation and a pre-restore backup.
- Test restore on a clean Windows profile and separate machine.

## 9. Trial and licence security

- 90-day trial begins at first successful local clinic bootstrap; use a signed issuer claim containing product, device binding, issue time, expiry, licence ID and entitlement version.
- Keep private signing key outside source control, build pipeline logs and distributed application. App embeds only public verification key.
- Protect local licence state with DPAPI and integrity checks. DPAPI protects local secrets but does not itself prevent system-clock rollback or hardware spoofing.
- Hardware fingerprint should be resilient to minor hardware changes and privacy-conscious; derive from a documented set of stable identifiers, not raw personal data.
- Offline extension token is signed and bound to the device fingerprint, licence/trial ID, extension duration/expiry and nonce.
- Detect suspicious clock rollback using last-seen trusted time and monotonic evidence where available; do not destroy data or brick the app.
- Paid licence activation and renewal can use cloud when available; existing offline clinic use remains subject to clear grace-period policy.
- Expiry may disable new paid operations after clear warning, but never delete records or block export/backup/activation.
- Do not implement a hidden bypass or embed private issuer secrets in the client.

## 10. Decisions still requiring proof/approval

1. Electron + embedded Next runtime versus Vite/React renderer. Prove packaging first.
2. Exact SQLCipher/SQLite binary distribution, licensing, update and Windows signing approach.
3. Local account recovery and encryption recovery-key process.
4. Whether a single clinic PC can have multiple Windows user profiles and how they share one encrypted clinic database.
5. Offline correction/addendum UX for signed clinical records.
6. Cloud conflict review and deletion/tombstone semantics.
7. Trial clock rollback and licence grace-period policy.

## 11. Architecture exit gates

- Desktop proof-of-concept opens with network disabled.
- Renderer cannot access Node, SQL or filesystem directly.
- Local user/clinic bootstrap and protected local persistence work.
- One complete vertical slice (patient register → reopen after restart → audit record) passes automated tests.
- Local backup/restore works before adding RVG or sync.
- Existing PWA build and behavior remain unchanged.
- Security review of IPC, encryption and licence signature model passes before commercial release.


## 12. First desktop proof-of-concept implementation

A minimal shell now exists under `desktop/`:

- Electron pinned to **45.6.1**, the stable release shown by the official Electron release feed on 2026-12-08.
- Local static renderer, restrictive CSP with `connect-src 'none'`, no remote scripts and no remote navigation.
- BrowserWindow uses context isolation, sandbox, web security and `nodeIntegration: false`.
- Preload exposes only `getRuntimeInfo()`; main process checks the exact local renderer origin.
- A Windows CI workflow installs the pinned Electron runtime, syntax-checks the app, runs security-contract tests and reports the Electron version.
- This POC deliberately has no database, encryption, clinic login, patient workflows, installer, code signing, RVG vault or sync. It must not be used with real patient data.

Electron's official release page reports 45.6.1 as the stable release published 2026-12-03: https://releases.electronjs.org/release/v45.6.1. Electron's support policy is the latest three stable major releases: https://www.electronjs.org/docs/latest/tutorial/electron-timelines.

The next vertical slice is to select the SQLite/encryption packaging, add migrations and local owner bootstrap, then implement synthetic patient registration with transactionally persisted audit and restart verification.


## 13. SQLite encryption candidate and local key handling

The POC now evaluates `better-sqlite3-multiple-ciphers@13.2.0` with Electron 45.6.1:

- The upstream package documents Windows x64/arm64 prebuilds and Electron v35+ support, and is MIT licensed.
- Its bundled SQLite3 Multiple Ciphers extension supports authenticated cipher schemes. The project's own documentation recommends sqleet (ChaCha20-Poly1305) as the default; it uses PBKDF2 for passphrase-derived keys and per-database/per-page random bytes.
- The POC generates a random 32-byte database key, passes it as raw key material to the cipher, and stores only the OS-encrypted key record on disk.
- Electron `safeStorage` asynchronous APIs wrap the key. On Windows, Electron documents DPAPI protection tied to the same Windows logon credentials. This protects against another Windows user or offline file theft, but not malware running as the same Windows user or a machine administrator.
- The key manager fails closed if OS-backed encryption is unavailable, if the key record is corrupt, or if the Windows profile cannot unlock the key. It never silently creates a new key over an existing database.
- POC tests cover encrypted file/WAL plaintext checks, correct-key reopen, wrong-key rejection, and DPAPI key persistence in an Electron process.

References:
- Package and cipher details: https://github.com/m4heshd/better-sqlite3-multiple-ciphers
- Cipher security overview: https://utelle.github.io/SQLite3MultipleCiphers/
- Key and raw-key PRAGMA semantics: https://utelle.github.io/SQLite3MultipleCiphers/docs/configuration/config_sql_pragmas/
- Electron DPAPI/safeStorage semantics: https://www.electronjs.org/docs/latest/api/safe-storage/

**Important:** This is a candidate integration, not a completed security certification. Windows CI must pass before accepting the driver. Before real clinic data, complete threat modelling, key rotation, recovery/export secret design, encrypted backup restore, crash/power-loss tests, package/license review and independent security review. DPAPI-only key protection must not be the only recovery route for backups moved to another Windows account/device.

### Verified POC test evidence

The Windows CI run [48034020513](https://github.com/ezygames1234-cyber/POCKETDENTAL-PRO/actions/runs/48034020513) passed the native addon test under Electron 45.6.1, encrypted SQLite create/write/reopen/wrong-key checks, synthetic plaintext leakage checks across DB/WAL/SHM, and Windows safeStorage/DPAPI key wrapping. No patient data was used. This verifies the chosen dependency combination at POC level, not a production security certification.
