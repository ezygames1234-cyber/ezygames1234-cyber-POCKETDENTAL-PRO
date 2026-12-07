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
Copy-Item .\snapshot.template.json .\snapshot.local.json
# Replace only with a controlled, approved local export; never commit real records.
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


## Financial reconciliation gates (Android PaymentRecord)

The planner mirrors the current Android calculation for source validation:
- taxable base = subtotalPaise - discountPaise
- Android GST = integer floor of taxable * gstBps / 10000
- Android total = taxable base + Android GST
- paid amount = cash + UPI + card
- status must agree with DUE / PARTIAL / PAID based on that balance

The SQL invoice schema derives tax using PostgreSQL round(...), not Android integer truncation. If the Android total is internally consistent but differs from the SQL-generated total due to rounding, the record is REVIEW_REQUIRED (SQL_ROUNDING_DIFFERENCE), never silently adjusted.

Discounts remain REVIEW_REQUIRED because the reviewed SQL invoice schema has no discount column. Reversed payments are REJECTED pending an approved reversal ledger. Any paid Android record is REVIEW_REQUIRED (AGGREGATED_TENDER_HISTORY): Android stores current cash/UPI/card aggregates on one mutable PaymentRecord, while SQL expects append-only receipt rows with individual timestamps and actors. The planner must not fabricate those historical receipt events.

This is conservative validation only. It does not create invoice rows, payment rows, or receipts.


The snapshot must include all ten collection keys as arrays, even when a collection is genuinely empty. Missing collections or malformed collection values stop planning instead of being interpreted as zero records. The file-bytes verification list must also be an array.


The snapshot also requires a raw profile object and a branch_crosswalk object. Include the profile's exact _present_fields list; a Kotlin PracticeProfile with constructor defaults is not sufficient. Each source branchId used by a record must map to an approved target branch UUID in branch_crosswalk. Android's profile stores branch display names separately from branch IDs, so do not infer this mapping from list order or names. The branch map is a reviewed local input, not proof of live Supabase branch membership.

The Android profile's activeRole is not treated as a verified Supabase membership role. Known Android roles still receive ROLE_MAPPING_UNCONFIRMED until an explicit role crosswalk and authenticated membership review exist; unknown values receive UNMAPPED_ROLE.


## Identity and role reconciliation

Android currently creates anonymous Firebase Auth sessions; the resulting Firebase UID is not a Supabase Auth user ID. Never copy it into SQL user UUID columns or assume the two providers share identities. The snapshot may include identity_crosswalk entries keyed by Firebase UID. Each entry must contain a valid supabase_user_id UUID, membership_verified=true, and a non-empty verification_reference identifying the trusted membership check. The same Supabase user UUID must not be assigned to multiple Firebase UIDs. Invalid mappings reject affected records; missing mappings or membership verification remain review-required.

The profile role must be mapped explicitly in role_crosswalk. Each Android role entry must contain supabase_role (one of owner/admin/dentist/receptionist/assistant/accountant) and reviewed=true. OWNER is not automatically treated as owner or admin. This offline marker records an explicit human review; it does not query or prove live Supabase membership or permissions.

Do not put access tokens, passwords, service-role keys, patient data, or personal identifiers into Git. Keep real crosswalk and snapshot files local and access-controlled.

The profile owner userId is subject to the same Firebase UID to Supabase Auth mapping and membership verification as collection records. The planner operates on a defensive copy of identity_crosswalk and must leave the supplied snapshot unchanged.


## Appointment, laboratory and inventory gates

Appointment start timestamps must be positive and within the supported date range; duration must be 1–1440 minutes and the computed end must remain representable. A display-only doctorName is not a Supabase dentist_user_id; it remains REVIEW_REQUIRED until a verified dentist identity mapping is supplied.

Android lab cases do not carry the SQL lab order number or creator Auth UUID. Those fields are not fabricated; records remain review-required until an order-number and creator reconciliation is completed. Existing Android lab statuses must also be reconciled with the SQL state machine before import.

Android inventory stores only a current quantity. SQL requires inventory item creator identity and immutable inventory_movements for stock changes. The planner validates non-negative quantities and flags missing creator/history; it never creates a synthetic purchase or adjustment movement to force the opening balance to match.
