# Windows offline release-gate status

**Checked:** 13 December 2026 (updated at `cec9f19aa86b977aaaea4648f6d7ce5dbcfc58d4`)  
**Branch:** `feature/windows-offline-desktop`  
**PR:** #12 — draft, open and unmerged  
**Latest source:** `cec9f19aa86b977aaaea4648f6d7ce5dbcfc58d4`. Windows Offline Project Checks passed for this head; Web CI is in progress and the Windows Installer Build is pending. A source audit at this head found 71 IPC handlers and confirmed first-statement trusted-renderer authentication in all 71. This is static source evidence, not a substitute for runtime acceptance.

This is a verification ledger, not a production-readiness declaration.

## Latest automated verification

The latest PR-head workflows were checked on 13 December 2026. No test suite was manually rerun for this ledger update.

| Workflow on PR head `cec9f19aa86b977aaaea4648f6d7ce5dbcfc58d4` | Run | Result |
|---|---:|---|
| Windows Offline Project Checks | [49034832776](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/49034832776) | PASS |
| Web CI | [49034832826](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/49034832826) | IN PROGRESS at ledger update |
| Windows Installer Build | [49034832942](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/49034832942) | PENDING at ledger update |

For preceding source commit `2608a39a45d00c213ce924962aa3d590c0ec3249`, Windows Offline Project Checks passed (run `49034617052`), Web CI was cancelled after a newer commit superseded it (run `49034617677`), and the installer build was still running at the last check (run `49034617728`). Pending or cancelled workflows are not passes.

The `cec9f19` security-contract regression test enumerates IPC handlers and checks that `assertTrustedRenderer(event)` is the first statement. An independent source audit at the same head found 71 handlers and 0 missing first-statement checks. This is static source evidence; CI and runtime verification remain separate gates.

No manual test suite was repeated for this update. Reuse existing passing evidence and run only workflows affected by subsequent code changes or targeted investigations required by failures.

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
