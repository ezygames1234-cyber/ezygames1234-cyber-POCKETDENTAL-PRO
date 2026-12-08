# Windows build automation

## One-command local build

From the repository root on Windows:

```powershell
cd desktop
npm install --no-audit --no-fund
npm run build:win:auto
```

The command checks the desktop source, runs the automated tests, builds and stages the real Next.js standalone application, runs the Electron web-shell smoke test, creates the x64 NSIS installer, and verifies that a non-empty installer executable was produced.

The detailed run log is written to `desktop/build-logs/windows-build.log`. Successful installers are written to `desktop/release/`.

## GitHub Actions

The Windows Installer Build workflow runs on pushes to `feature/windows-offline-desktop`, pull requests targeting `feature/patient-tooth-explanation`, and manual workflow dispatch. It uploads the diagnostic log even when a build step fails and uploads the installer only after a successful verified build.

## Automatic recovery policy

Only errors matching known transient network/download conditions receive one bounded retry. Source syntax errors, failing tests, TypeScript/build errors, missing assets, native module failures, and packaging errors stop the pipeline and preserve the log. The pipeline never edits application source, skips a failing test, disables security checks, or reports a failed build as successful.

A script in GitHub cannot autonomously send a new message to ChatGPT or grant ChatGPT repository write authority. The workflow provides repeatable execution and diagnostics; ChatGPT can inspect the resulting failure evidence in a subsequent conversation and prepare a reviewed correction on this feature branch.

## Release safeguards

- The workflow creates an artifact only; it does not deploy, publish a GitHub Release, or merge a pull request.
- Keep PR #12 draft and unmerged until the Windows installer has been installed and verified on a Windows machine.
- A successful installer build does not by itself prove complete offline parity. Verify installation, first-run clinic setup, local sign-in, core workflows, restart persistence, backup/restore, and operation without internet separately.
