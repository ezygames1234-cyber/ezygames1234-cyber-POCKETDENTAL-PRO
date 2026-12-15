-- Patient data export/import audit events must be attributable to an active clinic owner/admin.
CREATE TRIGGER audit_logs_patient_transfer_actor_guard
BEFORE INSERT ON audit_logs
WHEN NEW.action IN ('PATIENT_EXPORT_COMPLETED', 'PATIENT_IMPORT_COMPLETED')
  AND (
    NEW.entity_type <> 'practice'
    OR NEW.entity_id <> NEW.practice_id
    OR NOT EXISTS (
      SELECT 1 FROM practice_members m
      JOIN local_users u ON u.id = m.local_user_id
      WHERE m.practice_id = NEW.practice_id
        AND m.local_user_id = NEW.actor_user_id
        AND m.active = 1 AND u.active = 1
        AND m.role IN ('owner', 'admin')
    )
  )
BEGIN
  SELECT RAISE(ABORT, 'patient transfer audit requires an active clinic owner or administrator');
END;
