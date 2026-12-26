# Changelog

## 2026-12-26
- Fixed the web/PWA FDI chart save redirect so the selected tooth numbers, dentition and selected surface are restored after saving and reloading the patient workspace.
- Added an explicit successful-save confirmation and pending state on the chart save button.
- Improved mobile clinical chart usability with larger tooth diagrams and touch targets, responsive dentition controls, readable form fields, and a wrapped selection summary.
- Kept clinical data on the existing Supabase workflow; no Android application, Google Authentication, Firebase, Firestore, or database schema changes.
