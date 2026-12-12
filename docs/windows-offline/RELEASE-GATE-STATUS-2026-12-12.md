# Windows offline release-gate status

**Checked:** 13 December 2026  
**Branch:** `feature/windows-offline-desktop`  
**PR:** #12 — draft, open and unmerged  
**Latest verified source:** `3d84d11cf7b4a495b77648ca91775c80b54b963a` passed all three workflows. Installation identity source is newly committed at `b3afe3cf3a02b39e2200c1fe2e1e252f8188bd68`; its workflows are pending.

This is a verification ledger, not a production-readiness declaration.

## Latest automated verification

The licensing-token correction commit `3d84d11cf7b4a495b77648ca91775c80b54b963a` completed all three applicable workflows successfully. The newer installation-identity commit is not yet verified; its three workflows are queued.

| Workflow on latest branch head | Run | Result |
|---|---:|---|
| Windows Offline Project Checks | [49029757307](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48941159340) | PASS |
| Web CI | [49029757238](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48941159466) | PASS |
| Windows Installer Build | [49029757243](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48941159317) | PASS — automated checks, web build, Windows packaging and installer upload |

The latest installer workflow uploaded CI artifact `pocketdental-pro-windows-installer-x64` (artifact ID `16602507270`, 159,451,024 bytes), expiring 26 December 2026. It is a CI test artifact only, not a final release or user-acceptance sign-off. The build diagnostic log is artifact `16602477323`. No tests were manually repeated; the three latest runs were automatically triggered by the branch-head commit.

The installer workflow uses `cancel-in-progress: false`, so a newer run does not automatically cancel an in-progress installer build for the same concurrency group. The manual Windows Desktop POC workflow remains manual-only because the installer workflow already runs the desktop test suite; this avoids duplicate execution of the same checks. Reuse passing test evidence and rerun only suites affected by a later source change or a failure requiring targeted investigation.

## Implemented Windows foundations evidenced in the branch

- Electron Windows desktop shell with isolated, sandboxed renderer and a narrow preload IPC bridge.
- Encrypted local SQLite storage, Windows OS-protected database-key storage, migration runner and local username/password authentication. A separate random installation secret is now encrypted with OS-backed storage and exposed as a stable `pd1_` installation ID; this is not a hardware fingerprint or a complete licence-enforcement system.
- Local patient, appointment, clinical note, dated FDI chart, RVG, treatment plan, billing, laboratory, inventory, reports, team and clinic-settings services.
- Local durable sync outbox and domain event writers. This is a local queue only; it does not prove cloud synchronization.
- Encrypted backup/restore services and a synthetic cross-module restore test covering appointments, treatment plans, invoices/payments, laboratory, inventory, audit history and RVG bytes.
- Interactive 2D FDI chart and an adult permanent-tooth 3D viewer. The current 3D model supports 28 permanent teeth; primary teeth and third molars are not represented.
- Contextual in-app help and an HTML module handbook route.

## Release gates still open

| Gate | Current evidence | Status |
|---|---|---|
| Core Windows module workflows | The local web-shell workspace has migrated patient registration/workspace, appointments, clinical notes, FDI chart/2D comparison/3D viewer, RVG, treatment estimates, invoices/payments, laboratory orders, inventory, reports, team and clinic/branch settings. The page itself still labels the milestone as partial and states that settings and remaining full-app screens are not yet migrated to local storage; complete workflow parity and installed-app acceptance are not established. | IN PROGRESS |
| Offline operation | Static/offline project checks pass; full installed-app acceptance with Wi-Fi physically disabled remains outstanding | NOT ACCEPTED |
| Backup and recovery | Cross-module synthetic clean-directory restore test and installer CI pass; clean-device restore and interrupted-write acceptance remain outstanding | IN PROGRESS |
| Licensing and device binding | Ed25519 offline token verifier and OS-protected installation identity foundation exist. Trial persistence, activation UI/IPC, feature gating, trusted-clock/rollback policy and issuer operations remain open. Installation identity is per-installation, not a hardware fingerprint or tamper-proof lock. | IN PROGRESS |
| Cloud synchronization | Encrypted local outbox exists; authenticated transport, device registration, remote idempotency, background transfer, blob transfer and conflict UI are absent | NOT IMPLEMENTED |
| PDF handbook packaging | HTML handbook and contextual Help are present; the supplied 15-page PDF is not currently in the repository or installer bundle | NOT IMPLEMENTED |
| 3D dentition coverage | Adult permanent teeth model coverage is limited to 28 supported teeth; primary and third molars need properly licensed anatomy assets | PARTIAL |
| Installer signing and update channel | CI can produce an unsigned test installer; signing, update channel and upgrade/rollback acceptance remain open | NOT IMPLEMENTED |
| User acceptance | Installed application has not yet passed the user's end-to-end Windows acceptance | PENDING |

## UI parity audit note

The desktop workspace source (`web/src/app/desktop/page.tsx`) confirms that the dental chart includes the 2D odontogram, comparison view and adult permanent-tooth 3D viewer, alongside local RVG, treatment, billing, laboratory, inventory, reporting, team and settings workflows. Its own milestone footer explicitly says that settings and remaining full-app screens are not yet migrated to local storage. Therefore, these service-backed screens must not be treated as complete web-app parity until each workflow is exercised in the installed Windows build. This is a source inspection only; no test suite was rerun for this documentation clarification.

The Windows clinical-record index now reads the latest 200 notes through one clinic-scoped local query and supports patient/code/note-text search and signed/unsigned filtering. Its index remains read-only, and installed-Windows workflow acceptance is still outstanding; this does not close the core workflow parity gate.

Windows lab orders now store multiple work types in a normalized, append-only child table, preserving the 500-character PWA contract without changing the existing order table or losing older local orders. Synthetic migration, bounds, duplicate and immutability tests cover this source implementation; installed-Windows acceptance remains outstanding.

## Release policy

- Keep PR #12 draft, open and unmerged until the user explicitly approves otherwise.
- Do not deploy production or staging, change the PWA/Android branches, or reset local clinic data.
- Do not use real patient data in automated tests.
- Do not describe the CI installer artifact as a production release.
- Do not claim cloud sync, licensing, full 3D dentition, PDF bundling or complete offline acceptance until the corresponding gates have evidence.
- Consolidate related implementation changes into logical commits. Reuse passing test evidence and rerun only suites affected by a later change.
