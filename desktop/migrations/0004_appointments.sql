CREATE TABLE appointments (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  branch_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  dentist_user_id TEXT,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'arrived', 'in_treatment', 'completed', 'no_show', 'cancelled')),
  reason TEXT CHECK (reason IS NULL OR length(reason) <= 300),
  submission_key TEXT,
  created_at TEXT NOT NULL,
  CHECK (ends_at > starts_at),
  UNIQUE (practice_id, submission_key),
  FOREIGN KEY (practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (branch_id) REFERENCES branches(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (dentist_user_id) REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);

CREATE INDEX appointments_practice_start_idx ON appointments(practice_id, starts_at);
CREATE INDEX appointments_dentist_time_idx ON appointments(practice_id, dentist_user_id, starts_at, ends_at)
  WHERE dentist_user_id IS NOT NULL AND status NOT IN ('cancelled', 'no_show');

CREATE TRIGGER appointments_same_clinic_insert
BEFORE INSERT ON appointments
WHEN NOT EXISTS (
  SELECT 1 FROM patients p
  WHERE p.id = NEW.patient_id AND p.practice_id = NEW.practice_id
    AND p.active = 1 AND p.archived_at IS NULL
) OR NOT EXISTS (
  SELECT 1 FROM branches b
  WHERE b.id = NEW.branch_id AND b.practice_id = NEW.practice_id AND b.is_active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'appointment patient and branch must belong to the active clinic');
END;

CREATE TRIGGER appointments_dentist_role_insert
BEFORE INSERT ON appointments
WHEN NEW.dentist_user_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM practice_members m
  JOIN local_users u ON u.id = m.local_user_id
  WHERE m.practice_id = NEW.practice_id AND m.local_user_id = NEW.dentist_user_id
    AND m.role = 'dentist' AND m.active = 1 AND u.active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'appointment dentist must be an active dentist in the same clinic');
END;

CREATE TRIGGER appointments_dentist_no_overlap_insert
BEFORE INSERT ON appointments
WHEN NEW.dentist_user_id IS NOT NULL AND NEW.status NOT IN ('cancelled', 'no_show')
  AND EXISTS (
    SELECT 1 FROM appointments a
    WHERE a.practice_id = NEW.practice_id
      AND a.dentist_user_id = NEW.dentist_user_id
      AND a.status NOT IN ('cancelled', 'no_show')
      AND a.starts_at < NEW.ends_at AND a.ends_at > NEW.starts_at
  )
BEGIN
  SELECT RAISE(ABORT, 'dentist appointment overlaps an existing booking');
END;

CREATE TRIGGER appointments_dentist_no_overlap_update
BEFORE UPDATE OF practice_id, dentist_user_id, starts_at, ends_at, status ON appointments
WHEN NEW.dentist_user_id IS NOT NULL AND NEW.status NOT IN ('cancelled', 'no_show')
  AND EXISTS (
    SELECT 1 FROM appointments a
    WHERE a.id <> NEW.id AND a.practice_id = NEW.practice_id
      AND a.dentist_user_id = NEW.dentist_user_id
      AND a.status NOT IN ('cancelled', 'no_show')
      AND a.starts_at < NEW.ends_at AND a.ends_at > NEW.starts_at
  )
BEGIN
  SELECT RAISE(ABORT, 'dentist appointment overlaps an existing booking');
END;

CREATE TRIGGER appointments_same_clinic_update
BEFORE UPDATE OF practice_id, branch_id, patient_id ON appointments
WHEN NOT EXISTS (
  SELECT 1 FROM patients p
  WHERE p.id = NEW.patient_id AND p.practice_id = NEW.practice_id
    AND p.active = 1 AND p.archived_at IS NULL
) OR NOT EXISTS (
  SELECT 1 FROM branches b
  WHERE b.id = NEW.branch_id AND b.practice_id = NEW.practice_id AND b.is_active = 1
)
BEGIN
  SELECT RAISE(ABORT, 'appointment patient and branch must belong to the active clinic');
END;
