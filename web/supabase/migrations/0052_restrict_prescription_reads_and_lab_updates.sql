-- POCKETDENTAL PRO: close direct laboratory status-update and broad prescription-read paths.
--
-- Laboratory status changes must go through transition_lab_order(), which validates
-- the clinic role and legal state transition before updating the row. The function
-- is SECURITY DEFINER and retains its explicit authenticated EXECUTE grant.
revoke update on table public.lab_orders from public, anon, authenticated;

-- Prescription history is limited to the same clinical roles authorised to issue
-- prescriptions. Receptionists and other non-clinical clinic members cannot read it.
drop policy if exists "clinic members read patient prescriptions"
  on public.patient_prescriptions;

create policy "clinical staff read patient prescriptions"
  on public.patient_prescriptions
  for select
  to authenticated
  using (
    public.has_practice_role(practice_id, array['owner','admin','dentist'])
  );
