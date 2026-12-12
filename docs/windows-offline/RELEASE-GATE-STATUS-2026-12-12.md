# Windows offline release-gate status

**Checked:** 12 December 2026  
**Branch:** `feature/windows-offline-desktop`  
**PR:** #12 — draft, open and unmerged  
**Implementation source verified:** `dc5da8365fdaceb623bc3ba0372d035ed856da6f`

This is a verification ledger, not a production-readiness declaration.

## Latest automated verification

All three PR workflows completed successfully on implementation source commit `dc5da8365fdaceb623bc3ba0372d035ed856da6f`:

| Workflow | Run | Result |
|---|---:|---|
| Windows Offline Project Checks | [48930903465](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48930903465) | PASS |
| Web CI | [48930903468](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48930903468) | PASS — dependency install, report-only security audit, typecheck, Next.js build and Cloudflare OpenNext build |
| Windows Installer Build | [48930903467](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48930903467) | PASS — automated checks, web build, Windows packaging and installer artifact upload |

The Windows installer artifact is a CI test artifact only, not a final release or user-acceptance sign-off. The artifact expires on 26 December 2026. No test suite was repeated for this ledger correction; the results above are tied to the implementation source commit, not to this documentation-only update.

The installer workflow uses `cancel-in-progress: false`, so a newer run does not automatically cancel an in-progress installer build for the same concurrency group. The manual Windows Desktop POC workflow remains manual-only because the installer workflow already runs the desktop test suite; this avoids duplicate execution of the same checks. Reuse passing test evidence and rerun only suites affected by a later source change or a failure requiring targeted investigation.

## Implemented Windows foundations evidenced in the branch

- Electron Windows desktop shell with isolated, sandboxed renderer and a narrow preload IPC bridge.
- Encrypted local SQLite storage, Windows OS-protected database-key storage, migration runner and local username/password authentication.
- Local patient, appointment, clinical note, dated FDI chart, RVG, treatment plan, billing, laboratory, inventory, reports, team and clinic-settings services.
- Local durable sync outbox and domain event writers. This is a local queue only; it does not prove cloud synchronization.
- Encrypted backup/restore services and a synthetic cross-module restore test covering appointments, treatment plans, invoices/payments, laboratory, inventory, audit history and RVG bytes.
- Interactive 2D FDI chart and an adult permanent-tooth 3D viewer. The current 3D model supports 28 permanent teeth; primary teeth and third molars are not represented.
- Contextual in-app help and an HTML module handbook route.

## Release gates still open

| Gate | Current evidence | Status |
|---|---|---|
| Core Windows module workflows | Services, UI and synthetic tests exist; complete real-world workflow parity has not been accepted | IN PROGRESS |
| Offline operation | Static/offline project checks pass; full installed-app acceptance with Wi-Fi physically disabled remains outstanding | NOT ACCEPTED |
| Backup and recovery | Cross-module synthetic clean-directory restore test and installer CI pass; clean-device restore and interrupted-write acceptance remain outstanding | IN PROGRESS |
| Licensing and device binding | No complete Windows trial/licence implementation is present in the current desktop source tree | NOT IMPLEMENTED |
| Cloud synchronization | Encrypted local outbox exists; authenticated transport, device registration, remote idempotency, background transfer, blob transfer and conflict UI are absent | NOT IMPLEMENTED |
| PDF handbook packaging | HTML handbook and contextual Help are present; the supplied 15-page PDF is not currently in the repository or installer bundle | NOT IMPLEMENTED |
| 3D dentition coverage | Adult permanent teeth model coverage is limited to 28 supported teeth; primary and third molars need properly licensed anatomy assets | PARTIAL |
| Installer signing and update channel | CI can produce an unsigned test installer; signing, update channel and upgrade/rollback acceptance remain open | NOT IMPLEMENTED |
| User acceptance | Installed application has not yet passed the user's end-to-end Windows acceptance | PENDING |

## Release policy

- Keep PR #12 draft, open and unmerged until the user explicitly approves otherwise.
- Do not deploy production or staging, change the PWA/Android branches, or reset local clinic data.
- Do not use real patient data in automated tests.
- Do not describe the CI installer artifact as a production release.
- Do not claim cloud sync, licensing, full 3D dentition, PDF bundling or complete offline acceptance until the corresponding gates have evidence.
- Consolidate related implementation changes into logical commits. Reuse passing test evidence and rerun only suites affected by a later change.
