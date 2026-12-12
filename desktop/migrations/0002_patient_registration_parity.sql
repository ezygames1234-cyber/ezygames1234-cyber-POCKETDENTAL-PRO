CREATE TABLE branches (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 120),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  UNIQUE (practice_id, id),
  FOREIGN KEY (practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);

ALTER TABLE patients ADD COLUMN date_of_birth TEXT;
ALTER TABLE patients ADD COLUMN gender TEXT NOT NULL DEFAULT 'Prefer not to say'
  CHECK (gender IN ('Male', 'Female', 'Other', 'Prefer not to say'));
ALTER TABLE patients ADD COLUMN address TEXT
  CHECK (address IS NULL OR length(address) <= 500);
ALTER TABLE patients ADD COLUMN emergency_contact TEXT
  CHECK (emergency_contact IS NULL OR length(emergency_contact) <= 120);
ALTER TABLE patients ADD COLUMN phone_relation_label TEXT NOT NULL DEFAULT 'Self'
  CHECK (length(phone_relation_label) <= 40);
ALTER TABLE patients ADD COLUMN medical_alerts_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE patients ADD COLUMN whatsapp_opt_out INTEGER NOT NULL DEFAULT 0
  CHECK (whatsapp_opt_out IN (0, 1));
ALTER TABLE patients ADD COLUMN branch_id TEXT
  REFERENCES branches(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
ALTER TABLE patients ADD COLUMN archived_at TEXT;
ALTER TABLE patients ADD COLUMN full_name_normalized TEXT NOT NULL DEFAULT '';

UPDATE patients
SET full_name_normalized = lower(trim(full_name)),
    phone = phone_normalized
WHERE full_name_normalized = '';

CREATE INDEX branches_practice_active_idx ON branches(practice_id, is_active, name);
CREATE INDEX patients_practice_recent_idx ON patients(practice_id, active, archived_at, created_at DESC);
CREATE UNIQUE INDEX patients_practice_name_phone_active_uidx
  ON patients(practice_id, phone_normalized, full_name_normalized)
  WHERE archived_at IS NULL;

CREATE TRIGGER patients_branch_same_practice_insert
BEFORE INSERT ON patients
WHEN NEW.branch_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM branches b
  WHERE b.id = NEW.branch_id AND b.practice_id = NEW.practice_id AND b.is_active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'patient branch must be active and belong to the same clinic');
END;

CREATE TRIGGER patients_branch_same_practice_update
BEFORE UPDATE OF branch_id, practice_id ON patients
WHEN NEW.branch_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM branches b
  WHERE b.id = NEW.branch_id AND b.practice_id = NEW.practice_id AND b.is_active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'patient branch must be active and belong to the same clinic');
END;

CREATE TRIGGER patients_phone_validation_insert
BEFORE INSERT ON patients
WHEN length(NEW.phone_normalized) NOT BETWEEN 10 AND 13
  OR NEW.phone_normalized GLOB '*[^0-9]*'
BEGIN
  SELECT RAISE(ABORT, 'patient phone must contain 10 to 13 digits');
END;
