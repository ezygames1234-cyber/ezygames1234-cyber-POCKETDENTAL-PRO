-- Grant the authenticated application role access to the append-only
-- prescription table. Row-level security policies in migration 0047 continue
-- to enforce clinic membership, clinician role, patient scope, and authorship.
grant select, insert on public.patient_prescriptions to authenticated;
