-- Optional dated-examination association for locally encrypted radiographs.
-- Existing images stay unassigned; no historical relationship is inferred.
ALTER TABLE patient_radiographs ADD COLUMN tooth_chart_session_id TEXT;

CREATE INDEX patient_radiographs_chart_session_idx
  ON patient_radiographs(practice_id, patient_id, tooth_chart_session_id, uploaded_at DESC)
  WHERE tooth_chart_session_id IS NOT NULL;

CREATE TRIGGER patient_radiographs_chart_session_same_patient_insert
BEFORE INSERT ON patient_radiographs
WHEN NEW.tooth_chart_session_id IS NOT NULL
 AND NOT EXISTS (
   SELECT 1 FROM tooth_chart_sessions s
   WHERE s.id=NEW.tooth_chart_session_id
     AND s.practice_id=NEW.practice_id
     AND s.patient_id=NEW.patient_id
     AND s.status='OPEN'
 )
BEGIN
  SELECT RAISE(ABORT, 'radiographs can only be linked to an open examination for the same patient');
END;

DROP TRIGGER patient_radiographs_immutable_update;
CREATE TRIGGER patient_radiographs_immutable_update
BEFORE UPDATE ON patient_radiographs
WHEN NOT (
  OLD.tooth_chart_session_id IS NULL
  AND NEW.tooth_chart_session_id IS NOT NULL
  AND NEW.id=OLD.id
  AND NEW.practice_id=OLD.practice_id
  AND NEW.patient_id=OLD.patient_id
  AND NEW.fdi_code IS OLD.fdi_code
  AND NEW.image_type=OLD.image_type
  AND NEW.label=OLD.label
  AND NEW.mime_type=OLD.mime_type
  AND NEW.byte_size=OLD.byte_size
  AND NEW.iv=OLD.iv
  AND NEW.auth_tag=OLD.auth_tag
  AND NEW.ciphertext=OLD.ciphertext
  AND NEW.sha256=OLD.sha256
  AND NEW.uploaded_by=OLD.uploaded_by
  AND NEW.uploaded_at=OLD.uploaded_at
  AND EXISTS (
    SELECT 1 FROM tooth_chart_sessions s
    WHERE s.id=NEW.tooth_chart_session_id
      AND s.practice_id=NEW.practice_id
      AND s.patient_id=NEW.patient_id
      AND s.status='OPEN'
  )
)
BEGIN
  SELECT RAISE(ABORT, 'radiograph records are immutable except for one-time linking to an open examination');
END;
