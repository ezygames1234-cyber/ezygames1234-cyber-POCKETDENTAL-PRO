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

- No SQLite database is connected.
- No encryption/key recovery exists yet.
- No local user login or clinic bootstrap exists.
- No existing POCKETDENTAL workflows are ported.
- No RVG file vault, backup, cloud sync or licensing implementation exists.
- No installer or code signing is configured.

## Next vertical slice

1. Select and validate the SQLite driver/encryption packaging.
2. Add local schema migrations and a database integrity test.
3. Add local owner bootstrap and password-based authentication.
4. Add one patient registration/list/detail workflow behind typed IPC and application services.
5. Verify restart persistence and transactionally written audit event.
6. Run on Windows with internet disabled and preserve existing PWA regression checks.

Do not enter real patient data into this POC.
