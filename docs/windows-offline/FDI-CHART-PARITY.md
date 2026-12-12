# FDI chart parity — Windows offline POC

**Reviewed against:** web migrations 0023, 0027 and 0029 plus `saveToothSurfaceItem`, `createToothChartSession` and `signToothChartSession` server actions.  
**Local implementation:** `desktop/migrations/0005_fdi_chart_sessions_and_history.sql`, `src/tooth-chart-service.cjs`.

## Implemented data rules

- Adult FDI teeth: 11–18, 21–28, 31–38, 41–48.
- Primary FDI teeth: 51–55, 61–65, 71–75, 81–85.
- Surfaces: M, D, O, I, B, F, L, P, WHOLE.
- Findings: CARIES, RESTORATION, FRACTURE, SEALANT, RCT, CROWN, EXTRACTION, IMPLANT, OTHER.
- Lifecycle: BASELINE, PLANNED, COMPLETED.
- Anatomical surface checks match the web action: incisal/facial for anterior teeth; occlusal/buccal for posterior teeth; palatal for upper arch; lingual for lower arch; mesial/distal/whole-tooth for either.
- Notes max 1,500 characters; unique finding key is session + dentition + FDI + surface + finding.
- Assistant can read; owner/admin/dentist can create/edit/sign.
- Planned findings cannot return to baseline. Completed findings cannot move backwards.
- Surface findings cannot be deleted. Corrections require a separately authorized workflow.

## Dated sessions

- Sessions are OPEN or SIGNED; title max 160 characters; examination date cannot be in the future (Asia/Kolkata).
- Session creation and optional copy-forward run in one immediate transaction. Source session is not modified.
- Copy-forward duplicates the source session's findings into a new OPEN session and records the source session ID.
- Signing records local signer and timestamp, freezes the session and prevents ordinary edits.
- A signed session cannot be reopened or deleted. Create a new session for subsequent changes.

## Immutable event history

- Every surface finding insert/update creates an event snapshot with old/new values, actor, session and timestamp.
- Current-state rows and event rows are written in the same SQLite transaction.
- Event rows reject update/delete and are not foreign-key-cascaded away with patient deletion.

## UI

- Patient record includes dated examination selector, create/copy-forward form, FDI tooth/surface/finding/lifecycle editor, finding list and sign/freeze control.
- Interactive 2D adult and primary FDI odontogram is present in both the Windows desktop workspace and patient chart. It highlights recorded surfaces by BASELINE, PLANNED and COMPLETED lifecycle and opens a patient-friendly tooth explanation.
- Surface-map orientation follows the patient's four permanent and four primary quadrants: mesial/distal points toward the midline; buccal/facial and lingual/palatal positions follow the outer and inner arches.
- Session-linked RVG is supported for an OPEN examination belonging to the same patient. The local vault permits only the initial one-time association; image records cannot be edited or deleted, and the association remains intact when the examination is signed. Regression coverage verifies the signed-session attachment is retained and cannot be cleared or deleted.
- The Windows desktop workspace includes the shared individual-tooth Three.js viewer. The current educational GLB supports permanent teeth positions 1–7 only; third molars (position 8) and primary dentition are explicitly unsupported and fall back to the 2D chart.
- Signed sessions are read-only. Assistant role sees chart history without write controls.

## Remaining chart parity

- Local whole-tooth `tooth_states` storage and service read/write layer now mirror the web condition vocabulary, with separate persistence from dated surface findings, clinic-scoped triggers, role checks, audit and durable outbox events. The patient workspace now exposes a separate Whole-tooth condition section with adult/primary FDI selection, condition vocabulary, notes, and a read-only list; selecting a tooth in the odontogram preselects the corresponding whole-tooth editor.
- Define the patient-chart interaction and reviewed reconciliation workflow without converting surface findings into whole-tooth diagnoses or fabricating historical session dates.
- Treatment-plan handoff from PLANNED findings and invoice handoff from COMPLETED findings.
- Historical chart/session import and legacy date handling.
- Correction workflow for erroneous completed findings and signed examinations.
- Full role matrix and concurrency tests against every original PostgreSQL trigger/RLS behavior.

All Windows chart fixtures are synthetic.
