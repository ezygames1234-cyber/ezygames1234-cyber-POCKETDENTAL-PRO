-- Every new local audit record must be attributable to an active user with an active membership in the same clinic.
-- Role-specific restrictions (for example, patient transfer owner/admin) remain enforced by dedicated guards.
CREATE TRIGGER audit_logs_active_same_clinic_actor_guard
BEFORE INSERT ON audit_logs
WHEN NEW.action NOT IN ('PATIENT_EXPORT_COMPLETED', 'PATIENT_IMPORT_COMPLETED')
  AND NOT EXISTS (
  SELECT 1
  FROM local_users u
  JOIN practice_members m ON m.local_user_id = u.id
  WHERE u.id = NEW.actor_user_id
    AND u.active = 1
    AND m.practice_id = NEW.practice_id
    AND m.active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'audit log actor must be an active member of the same clinic');
END;
