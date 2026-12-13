# Windows offline local authentication controls

## Implemented

- The Windows edition uses local username/password authentication; Google and hosted OAuth are not required for the local desktop sign-in flow.
- Passwords are stored as salted scrypt hashes, not plaintext. Hash profile version 2 uses scrypt N=32768, r=8, p=1; the version is stored per user so existing records remain verifiable.
- Login failures are rate-limited to five attempts in a 15-minute window.
- Lockout state is persisted in the encrypted local SQLite database, so closing and reopening the desktop application does not reset the failure counter or active lockout.
- The lockout table stores a SHA-256 digest of the normalized username rather than a second plaintext copy of the username.
- New owner/staff passwords and owner/admin password resets use scrypt profile version 2. Existing version-1 hashes (N=16384) are upgraded only after the correct password is verified; the replacement salt/hash/version and `LOCAL_PASSWORD_HASH_UPGRADED` audit event commit atomically. Failed sign-in never changes a legacy hash.
- Successful authentication clears the matching failure record.
- Local sessions expire after 30 minutes without an authenticated activity. The expiry is checked in the main-process service before protected local operations; an expired session is cleared and the user must sign in again.
- The lockout update and credential check occur in the Electron main-process local service; renderer code cannot access the database directly.
- Inactive user, membership or clinic records cannot establish a session.

## Validation

The auth/patient service test suite exercises five failed attempts, verifies the lockout row is persisted without the plaintext username, constructs a fresh auth-service instance to simulate application restart, verifies the correct password is still blocked during lockout, and checks that successful authentication after expiry clears the record. A separate test advances a session past the 30-minute inactivity limit and verifies it is cleared.

## Remaining security work

- A local owner recovery process for forgotten passwords is not yet implemented.
- The idle timeout is fixed at 30 minutes in this first implementation; no configurable workstation lock policy is implemented yet.
- There is no remote administrator reset channel while offline; account recovery must be designed without bypassing the encrypted database key.
- The local Windows security model still requires a Windows-device security review and acceptance testing before real patient data is used.
