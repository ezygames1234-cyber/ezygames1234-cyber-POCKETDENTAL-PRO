# Offline Firestore to Supabase migration planner

This is a local, offline assessment tool, not a migration or synchronization engine.

## Safety boundary
- No Firebase or Supabase SDK/client is included.
- No network access is performed.
- No source export is changed.
- No database rows are inserted, updated, or deleted.
- No patient-file bytes are uploaded.
- Only explicitly named report and optional crosswalk output files are written.

Never add service-role keys, Firebase Admin credentials, environment files, or real patient exports to Git.

## Input contract
Provide a local JSON snapshot:
{
  "practice_mapping_confirmed": false,
  "file_bytes_verified_ids": [],
  "collections": {
    "patients": [], "appointments": [], "toothStates": [], "treatmentPlans": [],
    "clinicalNotes": [], "payments": [], "labCases": [], "inventoryItems": [],
    "patientFiles": [], "auditLogs": []
  }
}

Each raw document should include _source_id (original Firestore document ID) and _present_fields (exact keys present in the raw Firestore document). Without _present_fields, the planner flags the record because Kotlin constructor defaults do not prove that a value was stored.

file_bytes_verified_ids must list only IDs whose actual local file bytes were independently checked. A URI or declared size is not proof of available bytes.

## Run (PowerShell)
python -m unittest -v
python planner.py --input .\snapshot.local.json --output .\report.local.json --crosswalk .\crosswalk.local.json --crosswalk-output .\crosswalk-next.local.json

Keep real exports and reports outside Git in a protected local folder. Do not commit patient data.

## Status
- READY: no implemented gate triggered. This is not authorization to import.
- REVIEW_REQUIRED: identity link, schema extension, field-presence proof, or file-byte check is needed.
- REJECTED: a hard integrity issue prevents safe mapping.

UUIDv5 IDs are deterministic from a fixed namespace and collection/source ID. Existing crosswalk values are reused only if they match the deterministic proposal; conflicting entries are rejected.

## Limits
This first version is a conservative scaffold, not a complete financial reconciliation engine. Practice-scope comparison is only as trustworthy as the `_practice_key` metadata supplied by the controlled export; it does not prove actual Supabase membership or RLS isolation. It reports source checksums and row-level issues but does not prove deployed schema, Supabase RLS, authenticated identity, or tenant isolation. Review output against docs/ANDROID_SUPABASE_FIELD_MAPPING.md before designing any writer.
