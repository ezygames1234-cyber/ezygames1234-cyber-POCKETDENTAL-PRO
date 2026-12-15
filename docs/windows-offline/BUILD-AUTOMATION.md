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

The Windows Installer Build workflow runs for pull requests targeting `feature/patient-tooth-explanation` when files under `desktop/**`, `web/**`, or the workflow itself change. It can also be started manually with workflow dispatch. The Windows offline feature branch is the PR head branch; it is not a separate push trigger, which avoids running the same installer/test pipeline twice for one PR update.

The workflow uploads the diagnostic log even when a build step fails and uploads the installer only after a successful verified build. Its concurrency group has `cancel-in-progress: false`, so a newer update will not automatically cancel an installer build already in progress.

The Windows Desktop POC workflow is manual-only. Its Electron checks overlap with the installer workflow's automated suite, so it is intentionally not run automatically for every PR update.

## Automatic recovery policy

Only errors matching known transient network/download conditions receive one bounded retry. Source syntax errors, failing tests, TypeScript/build errors, missing assets, native module failures, and packaging errors stop the pipeline and preserve the log. The pipeline never edits application source, skips a failing test, disables security checks, or reports a failed build as successful.

A GitHub workflow cannot autonomously send a new message to ChatGPT or grant ChatGPT repository write authority. The workflow provides repeatable execution and diagnostics; ChatGPT can inspect the resulting failure evidence in a subsequent conversation and prepare a reviewed correction on this feature branch.

## Release safeguards

- The workflow creates an artifact only; it does not deploy, publish a GitHub Release, or merge a pull request.
- Keep PR #12 draft and unmerged until the Windows installer has been installed and verified on a Windows machine.
- A successful installer build does not by itself prove complete offline parity. Verify installation, first-run clinic setup, local sign-in, core workflows, restart persistence, backup/restore, and operation without internet separately.
