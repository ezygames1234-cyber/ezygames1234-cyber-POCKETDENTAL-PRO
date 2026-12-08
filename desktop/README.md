# POCKETDENTAL PRO — Windows desktop proof of concept

This folder is the first desktop shell only. It is not yet the offline clinic application.

## Current POC

- Electron pinned to 45.6.1 (stable release on 2026-12-08).
- Main process creates a local-file renderer; no Next.js server or remote web page is used.
- Renderer has no Node integration and receives one narrow API through preload.
- Context isolation, sandbox, web security and a restrictive Content Security Policy are enabled.
- Navigation and new windows are restricted to the exact local renderer URL.
- The current bridge returns runtime metadata only. It does not access patient data, SQLite, Supabase or network services.

## Run on Windows

From this directory:

```powershell
npm install
npm run check
npm test
npm start
```

The first run downloads the pinned Electron runtime. Internet is needed for installation only; the running shell itself uses local files and does not make network requests.

## Current limitations

- Encrypted SQLite is initialized in the main process using the `better-sqlite3-multiple-ciphers` candidate and the sqleet/ChaCha20-Poly1305 cipher.
- The 32-byte database key is wrapped by Electron `safeStorage` (Windows DPAPI) and stored under the app user-data directory. No plaintext fallback is allowed.
- Key recovery after loss of the Windows user profile is not implemented; do not store real patient data.
- First-run local owner/clinic bootstrap and username/password sign-in are implemented in the POC.
- A synthetic patient register/list vertical slice is implemented with clinic-scoped IDs and an atomic audit event.
- No existing full POCKETDENTAL clinical workflows are ported yet.
- No RVG file vault, backup, cloud sync or licensing implementation exists.
- No installer or code signing is configured.

## Next vertical slice

1. Validate the local foundation and patient vertical slice with Windows CI.
2. Add a durable session policy, persistent lockout controls and account recovery.
3. Add the full patient field model, search, edit/archive and import/export parity.
4. Add backup/recovery before entering any real patient data.
5. Expand into appointments, clinical notes, FDI chart and dated examinations.

Do not enter real patient data into this POC.

## Verified CI checkpoint

Windows workflow [48034788904](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48034788904) passed: 16 Node tests, Electron SQLite native addon smoke test, Windows safeStorage/DPAPI smoke test, and security-contract checks. All test records are synthetic. This is not a packaged app or clinical-feature release.
