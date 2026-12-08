CREATE TABLE tooth_chart_sessions (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  examination_date TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'SIGNED')),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  signed_by TEXT,
  signed_at TEXT,
  copied_from_session_id TEXT,
  CHECK (length(examination_date) = 10 AND date(examination_date) = examination_date),
  CHECK (length(title) <= 160),
  CHECK (
    (status = 'OPEN' AND signed_by IS NULL AND signed_at IS NULL)
    OR (status = 'SIGNED' AND signed_by IS NOT NULL AND signed_at IS NOT NULL)
  ),
  UNIQUE (id, practice_id, patient_id),
  FOREIGN KEY (practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (created_by) REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (signed_by) REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (copied_from_session_id, practice_id, patient_id)
    REFERENCES tooth_chart_sessions(id, practice_id, patient_id) ON UPDATE RESTRICT ON DELETE RESTRICT
);

CREATE INDEX tooth_chart_sessions_patient_date_idx
  ON tooth_chart_sessions(practice_id, patient_id, examination_date DESC, created_at DESC);

CREATE TRIGGER tooth_chart_sessions_same_clinic_insert
BEFORE INSERT ON tooth_chart_sessions
WHEN NOT EXISTS (
  SELECT 1 FROM patients p
  WHERE p.id = NEW.patient_id AND p.practice_id = NEW.practice_id
    AND p.active = 1 AND p.archived_at IS NULL
)
BEGIN
  SELECT RAISE(ABORT, 'chart session patient must belong to the active clinic');
END;

CREATE TRIGGER tooth_chart_sessions_immutable_update
BEFORE UPDATE ON tooth_chart_sessions
WHEN NOT (
  OLD.status = 'OPEN' AND NEW.status = 'SIGNED'
  AND NEW.id = OLD.id AND NEW.practice_id = OLD.practice_id
  AND NEW.patient_id = OLD.patient_id AND NEW.examination_date = OLD.examination_date
  AND NEW.title = OLD.title AND NEW.created_by = OLD.created_by
  AND NEW.created_at = OLD.created_at AND NEW.copied_from_session_id IS OLD.copied_from_session_id
  AND NEW.signed_by IS NOT NULL AND NEW.signed_at IS NOT NULL
)
BEGIN
  SELECT RAISE(ABORT, 'chart examination is immutable except for OPEN to SIGNED transition');
END;

CREATE TRIGGER tooth_chart_sessions_no_delete
BEFORE DELETE ON tooth_chart_sessions
BEGIN
  SELECT RAISE(ABORT, 'chart examination sessions cannot be deleted');
END;

CREATE TABLE tooth_surface_items (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  dentition_type TEXT NOT NULL CHECK (dentition_type IN ('ADULT', 'PRIMARY')),
  fdi_code TEXT NOT NULL,
  surface_code TEXT NOT NULL CHECK (surface_code IN ('M','D','O','I','B','F','L','P','WHOLE')),
  finding_code TEXT NOT NULL CHECK (finding_code IN ('CARIES','RESTORATION','FRACTURE','SEALANT','RCT','CROWN','EXTRACTION','IMPLANT','OTHER')),
  lifecycle_state TEXT NOT NULL CHECK (lifecycle_state IN ('BASELINE','PLANNED','COMPLETED')),
  notes TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 1500),
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (
    (dentition_type = 'ADULT' AND fdi_code GLOB '[1-4][1-8]')
    OR (dentition_type = 'PRIMARY' AND fdi_code GLOB '[5-8][1-5]')
  ),
  UNIQUE (session_id, dentition_type, fdi_code, surface_code, finding_code),
  FOREIGN KEY (practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (session_id, practice_id, patient_id)
    REFERENCES tooth_chart_sessions(id, practice_id, patient_id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (created_by) REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (updated_by) REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);

CREATE INDEX tooth_surface_items_patient_idx
  ON tooth_surface_items(practice_id, patient_id, session_id, fdi_code);

CREATE TRIGGER tooth_surface_items_session_open_insert
BEFORE INSERT ON tooth_surface_items
WHEN NOT EXISTS (
  SELECT 1 FROM tooth_chart_sessions s
  WHERE s.id = NEW.session_id AND s.practice_id = NEW.practice_id
    AND s.patient_id = NEW.patient_id AND s.status = 'OPEN'
)
BEGIN
  SELECT RAISE(ABORT, 'new chart findings can only be added to an open examination');
END;

CREATE TRIGGER tooth_surface_items_lifecycle_guard_update
BEFORE UPDATE ON tooth_surface_items
WHEN NEW.session_id <> OLD.session_id
  OR NOT EXISTS (
    SELECT 1 FROM tooth_chart_sessions s
    WHERE s.id = OLD.session_id AND s.practice_id = OLD.practice_id
      AND s.patient_id = OLD.patient_id AND s.status = 'OPEN'
  )
  OR (OLD.lifecycle_state = 'COMPLETED' AND NEW.lifecycle_state <> 'COMPLETED')
  OR (OLD.lifecycle_state = 'PLANNED' AND NEW.lifecycle_state = 'BASELINE')
  OR NEW.created_by <> OLD.created_by
BEGIN
  SELECT RAISE(ABORT, 'signed sessions are read-only; chart lifecycle cannot move backwards');
END;

CREATE TRIGGER tooth_surface_items_no_delete
BEFORE DELETE ON tooth_surface_items
BEGIN
  SELECT RAISE(ABORT, 'tooth surface findings cannot be deleted; use an authorized correction workflow');
END;

CREATE TABLE tooth_surface_item_events (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  surface_item_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  actor_user_id TEXT,
  event_type TEXT NOT NULL CHECK (event_type IN ('CREATED', 'UPDATED')),
  old_dentition_type TEXT,
  new_dentition_type TEXT NOT NULL,
  old_fdi_code TEXT,
  new_fdi_code TEXT NOT NULL,
  old_surface_code TEXT,
  new_surface_code TEXT NOT NULL,
  old_finding_code TEXT,
  new_finding_code TEXT NOT NULL,
  old_lifecycle_state TEXT,
  new_lifecycle_state TEXT NOT NULL,
  old_notes TEXT,
  new_notes TEXT NOT NULL,
  occurred_at TEXT NOT NULL
);

CREATE INDEX tooth_surface_item_events_patient_time_idx
  ON tooth_surface_item_events(practice_id, patient_id, occurred_at DESC, id DESC);
CREATE INDEX tooth_surface_item_events_source_idx
  ON tooth_surface_item_events(practice_id, surface_item_id, occurred_at DESC);

CREATE TRIGGER tooth_surface_item_events_no_update
BEFORE UPDATE ON tooth_surface_item_events
BEGIN
  SELECT RAISE(ABORT, 'tooth surface history is append-only');
END;

CREATE TRIGGER tooth_surface_item_events_no_delete
BEFORE DELETE ON tooth_surface_item_events
BEGIN
  SELECT RAISE(ABORT, 'tooth surface history is append-only');
END;

CREATE TRIGGER tooth_surface_items_record_created_event
AFTER INSERT ON tooth_surface_items
BEGIN
  INSERT INTO tooth_surface_item_events(
    id, practice_id, patient_id, surface_item_id, session_id, actor_user_id, event_type,
    new_dentition_type, new_fdi_code, new_surface_code, new_finding_code,
    new_lifecycle_state, old_notes, new_notes, occurred_at
  ) VALUES (
    lower(hex(randomblob(16))), NEW.practice_id, NEW.patient_id, NEW.id, NEW.session_id, NEW.created_by, 'CREATED',
    NEW.dentition_type, NEW.fdi_code, NEW.surface_code, NEW.finding_code,
    NEW.lifecycle_state, NULL, NEW.notes, NEW.created_at
  );
END;

CREATE TRIGGER tooth_surface_items_record_updated_event
AFTER UPDATE ON tooth_surface_items
BEGIN
  INSERT INTO tooth_surface_item_events(
    id, practice_id, patient_id, surface_item_id, session_id, actor_user_id, event_type,
    old_dentition_type, new_dentition_type, old_fdi_code, new_fdi_code,
    old_surface_code, new_surface_code, old_finding_code, new_finding_code,
    old_lifecycle_state, new_lifecycle_state, old_notes, new_notes, occurred_at
  ) VALUES (
    lower(hex(randomblob(16))), NEW.practice_id, NEW.patient_id, NEW.id, NEW.session_id, NEW.updated_by, 'UPDATED',
    OLD.dentition_type, NEW.dentition_type, OLD.fdi_code, NEW.fdi_code,
    OLD.surface_code, NEW.surface_code, OLD.finding_code, NEW.finding_code,
    OLD.lifecycle_state, NEW.lifecycle_state, OLD.notes, NEW.notes, NEW.updated_at
  );
END;
