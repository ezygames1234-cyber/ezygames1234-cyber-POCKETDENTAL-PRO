# Release and versioning policy

POCKETDENTAL PRO uses Semantic Versioning: `MAJOR.MINOR.PATCH`.

- **MAJOR**: incompatible changes or a major workflow/data-model change.
- **MINOR**: new backward-compatible functionality.
- **PATCH**: backward-compatible fixes and small improvements.

## Required process for every update

1. Create a separate feature branch and pull request. Do not overwrite the last approved baseline.
2. Add a dated/numbered entry under `[Unreleased]` in `CHANGELOG.md`, describing user-visible changes, migrations, and known limitations.
3. Before staging deployment, choose the exact branch/ref, a new version number, and concise release notes in the **POCKETDENTAL PRO Staging Deploy** GitHub Actions workflow.
4. The workflow validates the version, builds and deploys only to the staging Worker, writes `/version.json` into the deployed app, saves a deployment-manifest artifact, and creates an immutable Git tag plus GitHub Release after a successful deploy.
5. Never reuse a version number. Each deployed version must have a unique `vMAJOR.MINOR.PATCH` tag.
6. Test and approve staging before promoting anything toward production. Production deployment remains a separate, explicit action.

## Rollback

- To undo an update in source control, revert the relevant feature PR/commit or create a rollback PR that restores the previous known-good version.
- To restore a deployed staging version, redeploy the previous tagged commit using the staging workflow and assign a **new** version number (for example, deploy old code as `0.2.1`, not by reusing `0.1.0`). This preserves an auditable history of the rollback.
- Database migrations are not automatically reversed by application rollback. Any migration rollback must be separately reviewed and tested; never drop or rewrite patient data as part of an application rollback.

## Version record

Each successful staging deployment exposes a machine-readable `/version.json` with the version, source ref, exact commit SHA, deployment timestamp, environment, and release notes. GitHub Releases/tags and the uploaded deployment manifest provide the durable release history.
