# Windows offline clinic settings and branch parity

## Implemented local workflows

The Windows desktop workspace exposes clinic profile and branch management through the local Electron preload bridge and encrypted SQLite database. No Supabase or Google sign-in is used for this workflow.

### Clinic profile

- Read clinic identity, address, phone, email, timezone and currency from the active local practice.
- Owner can update clinic name and contact details.
- Administrator can view the profile but cannot change clinic identity/contact settings.
- Regional values are deliberately constrained to `Asia/Kolkata` and `INR` in this first India-focused release.
- Profile updates and audit events are committed in one SQLite transaction.

### Branch management

- Owner and administrator can create, rename, deactivate and reactivate branches.
- Branch names are trimmed, length-limited and unique case-insensitively within the active clinic.
- Branches are never deleted; the database rejects branch deletion and deactivation is the retention-safe operation.
- A clinic must always retain at least one active branch.
- A branch cannot be deactivated while it has active patients or scheduled/arrived/in-treatment appointments.
- Historical records remain associated with their original branch.
- Every create, rename and activation-state change is recorded in the append-only audit log.
- Branch records are scoped to the active practice.

## Validation coverage

The service test suite covers owner-only clinic profile edits, administrator branch permissions, duplicate names, name limits, branch rename/create, reactivation, last-active-branch protection, patient/appointment deactivation blockers, unknown branch IDs and audit writes.

Static bridge and renderer contracts are included in the desktop project checks. Actual Windows SQLite execution and interactive Windows acceptance still require a successful hosted runner/device test.

## Known gaps before full parity

- No UI workflow yet to move active patients between branches in bulk; users must update patient branch assignments individually before deactivating a branch.
- No branch-specific opening hours, holidays, chair/operatory resources, branch-level invoice numbering or per-branch timezone/currency.
- Regional settings are intentionally India-only; multi-currency/timezone support is not enabled.
- This local implementation is not yet synchronized with the hosted Supabase practice settings.
