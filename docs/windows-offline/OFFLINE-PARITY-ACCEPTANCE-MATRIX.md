# Offline parity acceptance matrix

This is the minimum test contract for the Windows edition. Tests must use synthetic fixtures only. A feature is not complete because a screen renders; its authorization, transaction, recovery and audit behavior must pass.

## Global fixtures

- Clinic A and Clinic B, with separate owners/admins/dentists/receptionists/assistants/accountants.
- Active and inactive memberships; active and archived patients; active and inactive branches.
- Two Windows local users and a device with no network connectivity.
- Deterministic clock and timezone set to Asia/Kolkata for clinic-facing date/time behavior.
- Temporary filesystem sandbox for RVG files and backup/restore.
- Every test must assert persisted state after process restart, not only in-memory UI state.

## Global security and durability

| ID | Scenario | Expected result |
|---|---|---|
| SEC-001 | User from Clinic A reads/writes Clinic B patient | Denied; no data changes |
| SEC-002 | Inactive membership attempts access | Denied |
| SEC-003 | Renderer supplies another actor ID | Ignored; actor derived from trusted local session |
| SEC-004 | Renderer attempts arbitrary SQL/path access | No API exists; IPC allow-list rejects request |
| SEC-005 | Role lacks command permission | Denied inside service transaction |
| SEC-006 | App crashes during domain write | Transaction rolls back entirely |
| SEC-007 | Domain write succeeds but audit append fails | Whole transaction rolls back |
| SEC-008 | Restart app after committed write | Same data and audit event available |
| SEC-009 | Expired trial/licence | Clinical data remains readable/exportable/backupable; no destructive action |
| SEC-010 | Offline operation with network disabled | All declared local workflows continue without remote calls |

## Authentication, clinic and team

| ID | Scenario | Expected result |
|---|---|---|
| AUTH-001 | First run | Owner bootstrap creates local clinic and owner identity |
| AUTH-002 | Invalid local password | No session created; rate limit/lockout policy enforced |
| AUTH-003 | Sign out | Local session invalidated; protected screens require sign-in |
| TEAM-001 | Owner creates dentist/receptionist/assistant/accountant | Allowed and audited |
| TEAM-002 | Admin creates another admin | Denied |
| TEAM-003 | Staff attempts to change own role/deactivate self | Denied |
| TEAM-004 | Owner account role change/deactivation via staff screen | Denied |
| TEAM-005 | Role change | Previous/new role and actor captured atomically |

## Patients and appointments

| ID | Scenario | Expected result |
|---|---|---|
| PAT-001 | Register valid patient | Clinic-scoped patient code, actor and audit committed |
| PAT-002 | Same normalized name + phone duplicate | Duplicate warning; no second row |
| PAT-003 | Family members share phone with different names | Allowed |
| PAT-004 | Branch from another clinic | Rejected |
| APT-001 | Book valid appointment | Saved with correct India local time conversion |
| APT-002 | Two dentists booked with overlapping times | Allowed |
| APT-003 | Same dentist overlapping times | Second booking rejected atomically |
| APT-004 | Back-to-back appointment | Allowed |
| APT-005 | Cancelled/no-show appointment overlap | Does not block new booking |
| APT-006 | Retry same submission UUID | Existing booking returned; no duplicate |
| APT-007 | Reuse same key for different payload | Conflict; no silent substitution |
| APT-008 | Concurrent booking attempts | At most one conflicting booking commits |
| APT-009 | Reschedule scheduled appointment | New branch/dentist/time/duration validated and updated atomically; audit event committed |
| APT-010 | Reschedule into overlapping dentist slot or after appointment has progressed | Rejected; original appointment and history remain unchanged |
| APT-011 | Open appointment history | Clinic-scoped create/status/reschedule events shown with actor/time; no mutation route exists |
| APT-012 | Filter appointments by India date range, status, branch and patient/dentist/reason search | Only matching clinic appointments appear; date bounds are inclusive; invalid ranges/statuses are rejected |
| APT-013 | Navigate month calendar and select a date | Month grid counts match active filters; previous/next navigation reloads month; selecting a day opens that day's schedule |

## Clinical chart, notes and examinations

| ID | Scenario | Expected result |
|---|---|---|
| CHART-001 | Valid adult/primary FDI code | Accepted |
| CHART-002 | Invalid FDI/dentition pair | Rejected |
| CHART-003 | Anatomically invalid surface for selected tooth | Rejected |
| CHART-004 | Create surface finding in OPEN session | Current projection + immutable CREATED event commit |
| CHART-005 | Update finding | Current projection + old/new UPDATED event commit |
| CHART-006 | PLANNED → BASELINE | Rejected |
| CHART-007 | COMPLETED → PLANNED/BASELINE | Rejected |
| CHART-008 | Move finding to another session | Rejected |
| CHART-009 | Copy forward | New session and copied findings commit; source unchanged |
| CHART-010 | Sign session | Signer/time recorded; subsequent ordinary chart writes rejected |
| CHART-011 | Sign twice or sign non-OPEN session | Rejected |
| CHART-012 | Imported old chart has no known exam date | Explicit unknown/import label; no fabricated date |
| NOTE-001 | Add note | Append-only note with actor/time |
| NOTE-002 | Edit/delete saved note | No ordinary mutation route |
| NOTE-003 | Unauthorized receptionist reads note body | Denied unless policy explicitly allows; current SQL does not grant it |

## Treatment, billing and inventory

| ID | Scenario | Expected result |
|---|---|---|
| TX-001 | Create plan from PLANNED FDI item for same patient/tooth | Allowed; source link immutable |
| TX-002 | Plan source is COMPLETED/BASELINE or wrong tooth/patient | Rejected |
| TX-003 | Retry same submission key | No duplicate plan |
| TX-004 | Activate plan without consent | Rejected |
| TX-005 | Concurrent sitting progress from stale state | Only one compare-and-set succeeds |
| BILL-001 | Issue invoice | Zero paid balance, ISSUED status |
| BILL-002 | Invoice source points to COMPLETED item | Allowed |
| BILL-003 | Invoice source points to PLANNED item | Rejected |
| BILL-004 | Replace/remove existing invoice source | Rejected |
| BILL-005 | Record valid payment | Payment receipt + invoice balance/status atomic |
| BILL-006 | Concurrent payments exceed outstanding amount | Excess payment rejected; no over-collection |
| BILL-007 | Pay void invoice | Rejected |
| BILL-008 | Edit/delete receipt | Rejected |
| BILL-009 | Paise/GST calculations | Exact integer arithmetic; no floating-point drift |
| INV-001 | Purchase without supplier | Rejected |
| INV-002 | Valid purchase/usage/adjustment | Ledger + current stock atomic |
| INV-003 | Movement creates negative stock | Rejected |
| INV-004 | Concurrent movements | Serialized; no lost updates/negative stock |
| INV-005 | Quantity precision beyond 3 decimals | Rejected |

## Laboratory, radiographs and reporting

| ID | Scenario | Expected result |
|---|---|---|
| LAB-001 | Create order with multiple work types (combined 2–500 chars) | Normalized work types are saved without truncation and survive restart; immutable work type history remains clinic/order scoped |
| LAB-002 | Allowed status transition | Status + immutable event with note and actor |
| LAB-003 | Invalid transition or terminal-state update | Rejected |
| LAB-004 | Edit/delete event history | Rejected |
| RVG-001 | Valid JPEG/PNG/WebP within 20 MiB | Stored privately with metadata |
| RVG-002 | Spoofed MIME/header or oversize file | Rejected |
| RVG-003 | Metadata insert fails after file write | Recoverable cleanup journal; no silent orphan |
| RVG-004 | Link to OPEN session same patient/clinic | Allowed |
| RVG-005 | Link to signed/other-patient session | Rejected |
| RVG-006 | Delete patient with retained RVG | Blocked pending explicit retention workflow |
| RVG-007 | Backup and restore | Database metadata and image bytes both restored and verified |
| REP-001 | Reports with known fixture data | Totals reconcile to source ledgers |
| REP-002 | India day boundary / timezone change | Correct date grouping and appointment day |
| REP-003 | Export local dashboard for a selected date range | Native CSV save dialog exports clinic-scoped summary metrics, status totals, collections and low-stock rows; runtime pending |

## Backup, restore, sync and licensing

| ID | Scenario | Expected result |
|---|---|---|
| BKP-001 | Create backup while app open | Consistent DB + files snapshot |
| BKP-002 | Restore to clean machine/profile | All data and RVG integrity checks pass |
| BKP-003 | Corrupt/incomplete backup | Restore refuses destructive overwrite; source remains intact |
| SYNC-001 | Offline changes queued | Durable outbox survives restart |
| SYNC-002 | Retry same event | Idempotent server apply |
| SYNC-003 | Network drops mid-sync | Resume without duplicate or data loss |
| SYNC-004 | Conflict on signed clinical/financial history | No silent last-write-wins; explicit conflict workflow |
| SYNC-005 | Outbox payload altered or corrupted before claim | SHA-256 mismatch or invalid JSON blocks the claim; event remains unleased and is not transmitted |
| LIC-001 | First run | 90-day signed trial starts once and persists |
| LIC-002 | Change system clock backwards | Tamper signal recorded; no data deletion |
| LIC-003 | Offline extension token for same device | Verified and applied |
| LIC-004 | Extension token for another device | Rejected |
| LIC-005 | Licence expires | No destructive lockout of patient records/export/backup |
| LIC-006 | Paid licence bound to device | Signature and device binding verified offline |

## Exit rule

A domain can move to **PASS** only when:
1. Its tests run in CI against the local SQLite adapter.
2. Its role and cross-clinic negative tests pass.
3. Its transaction/crash-recovery tests pass.
4. Its persistence survives process restart.
5. The equivalent PWA regression suite still passes.
6. Evidence (run URL, test report and build SHA) is attached to the PR.

Do not use live patient data for any test. All fixtures must be synthetic.


## Windows desktop local foundation — implementation tracking

The following items have source-level implementations and targeted tests, but remain **NOT RUNTIME-VERIFIED** until the Windows runner executes the current branch and the desktop acceptance flow is completed.

| ID | Scenario | Current implementation / required evidence |
|---|---|---|
| CLINIC-001 | Owner updates clinic identity and contact details | Local service + atomic audit event; service test; Windows SQLite run pending |
| CLINIC-002 | Administrator attempts to change clinic identity | Rejected; targeted role test; Windows SQLite run pending |
| BRANCH-001 | Owner/admin create and rename branch | Local service, case-insensitive duplicate checks and audit events; Windows SQLite run pending |
| BRANCH-002 | Deactivate final active branch | Rejected; targeted service test |
| BRANCH-003 | Deactivate branch with active patients or active appointments | Rejected; targeted service tests |
| BRANCH-004 | Reactivate inactive branch | Allowed and audited; targeted service test |
| BRANCH-005 | Create branch directly in SQLite without an active same-clinic owner/admin | Rejected by database trigger; active creator persisted for application-created branches |
| BRANCH-006 | Rename/reactivate/deactivate branch without active same-clinic owner/admin actor or while changing branch identity | Rejected by database trigger; audit and sync remain in the service transaction |
| BRANCH-007 | Deactivate last active branch or branch with active patients/appointments | Rejected by database triggers even when service-layer checks are bypassed |
| BRANCH-008 | Duplicate branch names differing only by case | Rejected by clinic-scoped unique index |
| AUTH-001 | Five failed local sign-ins within 15 minutes | Persisted lockout record in encrypted SQLite |
| AUTH-002 | Restart app while account is locked | New auth-service instance remains locked; runtime test pending |
| AUTH-003 | Successful sign-in after lockout expiry | Clears matching hashed-username failure record |
| AUTH-004 | Local session idle for more than 30 minutes | Main-process session check clears session and requires sign-in |
| AUTH-005 | Google/hosted OAuth absent from local Windows sign-in | Local username/password route; static bridge checks |

These rows are not release PASS states. The GitHub Actions runs for the latest changes are failing before job steps begin (steps are null and runner name is empty); this is not evidence that the tests themselves passed or failed.


## Offline synchronization queue foundation — implementation tracking

| ID | Scenario | Current implementation / required evidence |
|---|---|---|
| SYNC-OUTBOX-001 | Enqueue same event twice with same clinic idempotency key | Returns the existing event; targeted test |
| SYNC-OUTBOX-002 | Reuse key with a different event or payload | Rejected; targeted test |
| SYNC-OUTBOX-003 | Claim due events | Bounded batch, per-event lease and attempt count; targeted test |
| SYNC-OUTBOX-004 | Old worker acknowledges after lease was reclaimed | Rejected by lease-token check; targeted test |
| SYNC-OUTBOX-005 | Temporary network failure | Retry timestamp and attempt count retained; targeted test |
| SYNC-OUTBOX-006 | Remote conflict | Event retained in CONFLICT for manual reconciliation; targeted test |
| SYNC-OUTBOX-007 | Edit/delete queued event payload/history | Rejected by SQLite triggers; targeted test 
| SYNC-OUTBOX-008 | Patient, appointment, clinical note, FDI chart, treatment plan, invoice/payment, lab, inventory, clinic/branch and team changes | Shared event writer called inside the same SQLite transaction as business + audit writes; producer runtime/rollback tests pending |
| SYNC-OUTBOX-009 | Patient registration outbox insert fails | Patient row and audit row both roll back; synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-010 | Clinical note outbox insert fails | Clinical note and audit row both roll back; synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-011 | Appointment creation outbox insert fails | Appointment row and audit row both roll back; synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-012 | FDI surface save outbox insert fails | Surface projection, immutable surface event and audit row all roll back; synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-013 | Appointment reschedule outbox insert fails | Original appointment schedule and audit history remain unchanged; synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-014 | Appointment status update outbox insert fails | Original appointment status and audit history remain unchanged; synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-015 | FDI session creation outbox insert fails | New examination session and audit row both roll back; synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-016 | FDI examination signing outbox insert fails | Session remains OPEN without signer/time; audit row rolls back; synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-017 | Treatment plan creation outbox insert fails | Plan, all plan items and audit row roll back; synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-018 | Treatment plan status outbox insert fails | Original plan status and audit history remain unchanged; synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-019 | Invoice creation outbox insert fails | Invoice and audit row roll back; synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-020 | Invoice issue outbox insert fails | Invoice remains DRAFT and audit row rolls back; synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-021 | Payment receipt outbox insert fails | Payment row, invoice balance/status and audit row all roll back; synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-022 | Laboratory order creation outbox insert fails | Order, initial event and audit row all roll back; synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-023 | Laboratory status update outbox insert fails | Status, event history and audit row remain unchanged; synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-024 | Inventory item creation outbox insert fails | Item and audit row roll back; synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-025 | Manual stock movement outbox insert fails | Movement ledger, on-hand quantity and audit row roll back; synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-026 | Lab material consumption outbox insert fails | Consumption ledger, stock quantity and audit row roll back; synthetic trigger test added, runtime pending |

| SYNC-OUTBOX-027 | Clinic identity update outbox insert fails | Clinic profile and audit row roll back; encrypted-SQLite synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-028 | Branch creation outbox insert fails | Branch and audit row roll back; encrypted-SQLite synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-029 | Branch rename outbox insert fails | Branch name and audit row roll back; encrypted-SQLite synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-030 | Branch deactivation outbox insert fails | Branch activation/deactivation state and audit row roll back; encrypted-SQLite synthetic trigger tests added, runtime pending |
| SYNC-OUTBOX-031 | Team account creation outbox insert fails | Local user, membership and audit row roll back; encrypted-SQLite synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-032 | Team role change outbox insert fails | Previous role and audit history remain unchanged; encrypted-SQLite synthetic trigger test added, runtime pending |
| SYNC-OUTBOX-033 | Team activation/deactivation outbox insert fails | Membership deactivation/reactivation state and audit history remain unchanged; encrypted-SQLite synthetic trigger tests added, runtime pending |

| DATA-TRANSFER-001 | Export patient records | Owner/admin only; AES-256-GCM encrypted export; audit event is written only after file persistence succeeds and records count and SHA-256 of encrypted file |
| SECURITY-AUDIT-001 | Audit attribution | Every audit insert requires an active user and active membership in the same clinic; role-specific event guards remain stricter where required |\n| DATA-TRANSFER-002 | Import patient records | Owner/admin only; immutable audit event records imported count, source export timestamp, source encrypted-file SHA-256 and format version; database-enforced for active same-clinic owner/admin |
| DATA-TRANSFER-003 | Directly insert patient import/export audit event as dentist, inactive member or cross-clinic actor | Rejected by SQLite trigger; synthetic regression tests |

**Not implemented yet:** authenticated transport, remote idempotency endpoint, background worker, device registration, encrypted/resumable radiograph blob transfer and conflict-resolution UI. Domain producers listed in SYNC-OUTBOX-008 are implemented at source level but are NOT runtime-verified. Therefore SYNC-001 through SYNC-004 in the original cloud-sync acceptance section remain NOT PASS.


## Protected installation identity path integrity

The Windows installation identity store rejects symbolic-link or special-file state paths and refuses a redirected data directory before reading or writing the per-installation secret. Regression coverage verifies that linked files and directories cannot redirect identity reads or writes; platform environments that prohibit creating test symlinks report an explicit skip. This hardening does not make the installation identifier a hardware fingerprint or protect against an administrator restoring an older OS snapshot.


## Backup and restore path integrity hardening

Backup creation now rejects symbolic links in the clinic database path and backup destination path before checkpointing or copying. The copied encrypted database, recovery-key envelope and manifest are flushed before the completed backup folder is atomically published. Restore checks the destination with lstat semantics before validating or staging data, including dangling links that existsSync would miss; the restore parent and staging directory must be real directories. Regression tests verify that linked external files/directories are not read or written through and that existing clinic data remains untouched. This does not replace clean-device recovery, interrupted-power-loss acceptance or Windows hardware acceptance.


## Windows local web-process environment isolation

The Electron local Next.js server now receives a strict runtime environment allow-list (OS paths, profile/temp locations and locale only), plus explicit desktop-mode public placeholders and fixed loopback/production runtime settings. It no longer inherits arbitrary parent-process variables such as Supabase service-role credentials, database URLs, CI tokens, Node preload options or issuer configuration. Only the public placeholder keys required by shared web modules can be overridden. A regression test injects representative sensitive environment variables and asserts that none reach the child process.


## Versioned local password hashing

Migration 0031 adds a per-user password hash version with legacy rows defaulting to version 1. New owner/staff credentials and password resets use scrypt N=32768, r=8, p=1. A valid legacy sign-in upgrades its salt, hash and version in one immediate transaction with a same-clinic audit event; invalid passwords leave legacy credential bytes unchanged. The migration is backward-compatible with existing encrypted clinic databases and does not require a password reset.
