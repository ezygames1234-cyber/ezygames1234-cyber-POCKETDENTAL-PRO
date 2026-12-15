CREATE TABLE patient_radiographs (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  fdi_code TEXT,
  image_type TEXT NOT NULL CHECK (image_type IN ('RVG','OPG','CBCT','INTRAORAL_PHOTO','OTHER')),
  label TEXT NOT NULL CHECK (length(label) BETWEEN 1 AND 160),
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp')),
  byte_size INTEGER NOT NULL CHECK (byte_size BETWEEN 1 AND 20971520),
  iv BLOB NOT NULL CHECK (length(iv) = 12),
  auth_tag BLOB NOT NULL CHECK (length(auth_tag) = 16),
  ciphertext BLOB NOT NULL,
  sha256 TEXT NOT NULL CHECK (length(sha256) = 64),
  uploaded_by TEXT NOT NULL,
  uploaded_at TEXT NOT NULL,
  FOREIGN KEY (practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (uploaded_by) REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);

CREATE INDEX patient_radiographs_patient_date_idx
  ON patient_radiographs(practice_id, patient_id, uploaded_at DESC);

CREATE TRIGGER patient_radiographs_same_clinic_insert
BEFORE INSERT ON patient_radiographs
WHEN NOT EXISTS (
  SELECT 1 FROM patients p
  WHERE p.id = NEW.patient_id AND p.practice_id = NEW.practice_id
    AND p.active = 1 AND p.archived_at IS NULL
)
BEGIN
  SELECT RAISE(ABORT, 'radiograph patient must belong to the active clinic');
END;

CREATE TRIGGER patient_radiographs_immutable_update
BEFORE UPDATE ON patient_radiographs
BEGIN
  SELECT RAISE(ABORT, 'radiograph records are immutable');
END;

CREATE TRIGGER patient_radiographs_no_delete
BEFORE DELETE ON patient_radiographs
BEGIN
  SELECT RAISE(ABORT, 'radiograph records cannot be deleted');
END;
