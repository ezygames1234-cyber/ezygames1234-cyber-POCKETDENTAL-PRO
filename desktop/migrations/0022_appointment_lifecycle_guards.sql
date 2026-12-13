-- Appointment lifecycle and identity guards must also hold for direct local DB writes.
CREATE TRIGGER appointments_identity_immutable
BEFORE UPDATE OF id, practice_id, patient_id, created_at, submission_key ON appointments
WHEN NEW.id IS NOT OLD.id
  OR NEW.practice_id IS NOT OLD.practice_id
  OR NEW.patient_id IS NOT OLD.patient_id
  OR NEW.created_at IS NOT OLD.created_at
  OR NEW.submission_key IS NOT OLD.submission_key
BEGIN
  SELECT RAISE(ABORT, 'appointment identity is immutable');
END;

CREATE TRIGGER appointments_dentist_role_update
BEFORE UPDATE OF practice_id, dentist_user_id ON appointments
WHEN NEW.dentist_user_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM practice_members m
  JOIN local_users u ON u.id = m.local_user_id
  WHERE m.practice_id = NEW.practice_id
    AND m.local_user_id = NEW.dentist_user_id
    AND m.role = 'dentist' AND m.active = 1 AND u.active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'appointment dentist must be an active dentist in the same clinic');
END;

CREATE TRIGGER appointments_status_transition_guard
BEFORE UPDATE OF status ON appointments
WHEN NEW.status <> OLD.status AND NOT (
  (OLD.status = 'scheduled' AND NEW.status IN ('arrived', 'in_treatment', 'completed', 'no_show', 'cancelled')) OR
  (OLD.status = 'arrived' AND NEW.status IN ('in_treatment', 'completed', 'no_show', 'cancelled')) OR
  (OLD.status = 'in_treatment' AND NEW.status IN ('completed', 'cancelled'))
)
BEGIN
  SELECT RAISE(ABORT, 'appointment status transition is not allowed');
END;
