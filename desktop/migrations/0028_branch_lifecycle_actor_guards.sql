-- Branch creation and lifecycle writes must identify an active owner/admin in the same clinic.
ALTER TABLE branches ADD COLUMN created_by TEXT
  REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE branches ADD COLUMN updated_by TEXT
  REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT;

CREATE UNIQUE INDEX branches_practice_name_ci_uidx
  ON branches(practice_id, name COLLATE NOCASE);

CREATE TRIGGER branches_active_creator_guard_insert
BEFORE INSERT ON branches
WHEN NEW.created_by IS NULL OR NOT EXISTS (
  SELECT 1 FROM practice_members m
  JOIN local_users u ON u.id = m.local_user_id
  WHERE m.practice_id = NEW.practice_id
    AND m.local_user_id = NEW.created_by
    AND m.active = 1 AND u.active = 1
    AND m.role IN ('owner', 'admin')
)
BEGIN
  SELECT RAISE(ABORT, 'branch creator must be an active clinic owner or administrator');
END;

CREATE TRIGGER branches_active_actor_guard_update
BEFORE UPDATE ON branches
WHEN NEW.id IS NOT OLD.id
  OR NEW.practice_id IS NOT OLD.practice_id
  OR NEW.created_at IS NOT OLD.created_at
  OR NEW.created_by IS NOT OLD.created_by
  OR NEW.updated_by IS NULL
  OR NOT EXISTS (
    SELECT 1 FROM practice_members m
    JOIN local_users u ON u.id = m.local_user_id
    WHERE m.practice_id = OLD.practice_id
      AND m.local_user_id = NEW.updated_by
      AND m.active = 1 AND u.active = 1
      AND m.role IN ('owner', 'admin')
  )
BEGIN
  SELECT RAISE(ABORT, 'branch updates require an active clinic owner or administrator and immutable identity');
END;

CREATE TRIGGER branches_keep_one_active_guard
BEFORE UPDATE OF is_active ON branches
WHEN OLD.is_active = 1 AND NEW.is_active = 0
  AND (SELECT COUNT(*) FROM branches WHERE practice_id = OLD.practice_id AND is_active = 1) <= 1
BEGIN
  SELECT RAISE(ABORT, 'a clinic must keep at least one active branch');
END;

CREATE TRIGGER branches_active_patient_guard
BEFORE UPDATE OF is_active ON branches
WHEN OLD.is_active = 1 AND NEW.is_active = 0
  AND EXISTS (
    SELECT 1 FROM patients p
    WHERE p.practice_id = OLD.practice_id AND p.branch_id = OLD.id
      AND p.active = 1 AND p.archived_at IS NULL
  )
BEGIN
  SELECT RAISE(ABORT, 'branch with active patients cannot be deactivated');
END;

CREATE TRIGGER branches_active_appointment_guard
BEFORE UPDATE OF is_active ON branches
WHEN OLD.is_active = 1 AND NEW.is_active = 0
  AND EXISTS (
    SELECT 1 FROM appointments a
    WHERE a.practice_id = OLD.practice_id AND a.branch_id = OLD.id
      AND a.status IN ('scheduled', 'arrived', 'in_treatment')
  )
BEGIN
  SELECT RAISE(ABORT, 'branch with active appointments cannot be deactivated');
END;
