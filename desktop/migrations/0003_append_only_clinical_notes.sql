CREATE TABLE clinical_notes (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  author_user_id TEXT NOT NULL,
  subjective TEXT,
  objective TEXT,
  assessment TEXT,
  plan_text TEXT,
  prescription_summary TEXT,
  signed INTEGER NOT NULL DEFAULT 0 CHECK (signed IN (0, 1)),
  created_at TEXT NOT NULL,
  CHECK (
    coalesce(length(subjective), 0) <= 5000 AND
    coalesce(length(objective), 0) <= 5000 AND
    coalesce(length(assessment), 0) <= 5000 AND
    coalesce(length(plan_text), 0) <= 5000 AND
    coalesce(length(prescription_summary), 0) <= 5000
  ),
  CHECK (
    length(trim(coalesce(subjective, ''))) +
    length(trim(coalesce(objective, ''))) +
    length(trim(coalesce(assessment, ''))) +
    length(trim(coalesce(plan_text, ''))) +
    length(trim(coalesce(prescription_summary, ''))) > 0
  ),
  FOREIGN KEY (practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (author_user_id) REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);

CREATE INDEX clinical_notes_patient_recent_idx
  ON clinical_notes(practice_id, patient_id, created_at DESC);

CREATE TRIGGER clinical_notes_same_practice_insert
BEFORE INSERT ON clinical_notes
WHEN NOT EXISTS (
  SELECT 1 FROM patients p
  WHERE p.id = NEW.patient_id AND p.practice_id = NEW.practice_id AND p.archived_at IS NULL
)
BEGIN
  SELECT RAISE(ABORT, 'clinical note patient must belong to the same active clinic');
END;

CREATE TRIGGER clinical_notes_no_update
BEFORE UPDATE ON clinical_notes
BEGIN
  SELECT RAISE(ABORT, 'clinical notes are append-only');
END;

CREATE TRIGGER clinical_notes_no_delete
BEFORE DELETE ON clinical_notes
BEGIN
  SELECT RAISE(ABORT, 'clinical notes are append-only');
END;
