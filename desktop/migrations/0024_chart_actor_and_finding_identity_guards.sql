-- Enforce the same chart actor permissions and finding identity rules for direct SQL writes.
CREATE TRIGGER tooth_chart_sessions_actor_guard_insert
BEFORE INSERT ON tooth_chart_sessions
WHEN NOT EXISTS (
  SELECT 1 FROM practice_members m
  JOIN local_users u ON u.id = m.local_user_id
  WHERE m.practice_id = NEW.practice_id AND m.local_user_id = NEW.created_by
    AND m.role IN ('owner', 'admin', 'dentist') AND m.active = 1 AND u.active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'chart examination creator must be an active dentist or administrator in the same clinic');
END;

CREATE TRIGGER tooth_chart_sessions_signer_role_guard
BEFORE UPDATE OF status, signed_by, signed_at ON tooth_chart_sessions
WHEN OLD.status = 'OPEN' AND NEW.status = 'SIGNED' AND NOT EXISTS (
  SELECT 1 FROM practice_members m
  JOIN local_users u ON u.id = m.local_user_id
  WHERE m.practice_id = NEW.practice_id AND m.local_user_id = NEW.signed_by
    AND m.role IN ('owner', 'admin', 'dentist') AND m.active = 1 AND u.active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'chart examination signer must be an active dentist or administrator in the same clinic');
END;

CREATE TRIGGER tooth_surface_items_actor_guard_insert
BEFORE INSERT ON tooth_surface_items
WHEN NOT EXISTS (
  SELECT 1 FROM practice_members m
  JOIN local_users u ON u.id = m.local_user_id
  WHERE m.practice_id = NEW.practice_id AND m.local_user_id = NEW.created_by
    AND m.role IN ('owner', 'admin', 'dentist') AND m.active = 1 AND u.active = 1
) OR NOT EXISTS (
  SELECT 1 FROM practice_members m
  JOIN local_users u ON u.id = m.local_user_id
  WHERE m.practice_id = NEW.practice_id AND m.local_user_id = NEW.updated_by
    AND m.role IN ('owner', 'admin', 'dentist') AND m.active = 1 AND u.active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'chart finding actor must be an active dentist or administrator in the same clinic');
END;

CREATE TRIGGER tooth_surface_items_actor_guard_update
BEFORE UPDATE OF updated_by ON tooth_surface_items
WHEN NOT EXISTS (
  SELECT 1 FROM practice_members m
  JOIN local_users u ON u.id = m.local_user_id
  WHERE m.practice_id = NEW.practice_id AND m.local_user_id = NEW.updated_by
    AND m.role IN ('owner', 'admin', 'dentist') AND m.active = 1 AND u.active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'chart finding actor must be an active dentist or administrator in the same clinic');
END;

CREATE TRIGGER tooth_surface_items_identity_guard_update
BEFORE UPDATE ON tooth_surface_items
WHEN NEW.id IS NOT OLD.id
  OR NEW.practice_id IS NOT OLD.practice_id
  OR NEW.patient_id IS NOT OLD.patient_id
  OR NEW.session_id IS NOT OLD.session_id
  OR NEW.dentition_type IS NOT OLD.dentition_type
  OR NEW.fdi_code IS NOT OLD.fdi_code
  OR NEW.surface_code IS NOT OLD.surface_code
  OR NEW.finding_code IS NOT OLD.finding_code
  OR NEW.created_by IS NOT OLD.created_by
  OR NEW.created_at IS NOT OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'tooth chart finding identity is immutable');
END;
