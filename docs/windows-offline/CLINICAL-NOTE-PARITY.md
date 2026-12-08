# Clinical note parity — Windows offline POC

**Reviewed against:** `web/src/app/patients/[id]/actions.ts`, patient workspace clinical note query and migration `0006_clinical_workspace.sql`.  
**Local implementation:** `desktop/migrations/0003_append_only_clinical_notes.sql`, `src/clinical-note-service.cjs`.

## Implemented local behavior

- One note belongs to one patient and one clinic; author is the authenticated local user.
- Fields: subjective, objective, assessment, plan text and prescription summary.
- At least one field must be non-empty; each field is limited to 5,000 characters.
- New notes are always created unsigned.
- Read list shows the latest 30 notes, newest first, with author and local timestamp.
- Role allow-list matches the current web workspace: owner, admin, dentist and assistant.
- Clinical note insert and `CLINICAL_NOTE_ADDED` audit event commit in one SQLite transaction.
- SQLite triggers reject update and delete. Corrections must be a new note/addendum, not overwrite of the original.
- Patient lookup is clinic-scoped and excludes archived/inactive patients.

## UI and IPC

- Patient list has an Open record action.
- Patient detail shows demographics/contact data and medical alerts.
- The clinical note form is available from the patient record.
- Renderer calls only narrow preload methods; SQL, database key and filesystem access stay in the Electron main process.

## Remaining clinical parity

- Existing clinical note history import from Supabase.
- Signed-note workflow, if/when a signed-note operation is enabled in the web product.
- Clinical records module-wide search/filter, attachments and export.
- Full patient detail sections: dated examinations, FDI chart, treatment plan, RVG, appointments and billing.
- Test all role combinations against the exact current RLS policies, not just the POC owner role.

All tests use synthetic data. This is not a production clinical record system yet.

## Latest verification

Windows CI [48038612010](https://github.com/ezygames1234-cyber/ezygames1234-cyber-POCKETDENTAL-PRO/actions/runs/48038612010) passed 28/28 tests and an Electron main-process smoke test that created a synthetic patient and clinical note through the actual preload IPC, then reopened the encrypted database and verified the note/audit records.
