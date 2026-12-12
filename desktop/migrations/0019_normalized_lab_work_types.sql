CREATE TABLE local_lab_order_work_types (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  lab_order_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL CHECK(sort_order BETWEEN 0 AND 24),
  work_type TEXT NOT NULL CHECK(length(work_type) BETWEEN 2 AND 500),
  created_at TEXT NOT NULL,
  UNIQUE(lab_order_id, sort_order),
  UNIQUE(lab_order_id, work_type COLLATE NOCASE),
  FOREIGN KEY(practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(patient_id) REFERENCES patients(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(lab_order_id) REFERENCES local_lab_orders(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);

CREATE INDEX local_lab_work_types_order_idx
  ON local_lab_order_work_types(practice_id, lab_order_id, sort_order);

INSERT INTO local_lab_order_work_types(
  id, practice_id, patient_id, lab_order_id, sort_order, work_type, created_at
)
SELECT lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
             substr(hex(randomblob(2)), 2) || '-a' ||
             substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))),
       practice_id, patient_id, id, 0, work_type, created_at
FROM local_lab_orders;

CREATE TRIGGER local_lab_work_type_parent_guard
BEFORE INSERT ON local_lab_order_work_types
WHEN NOT EXISTS (
  SELECT 1 FROM local_lab_orders o
  WHERE o.id=NEW.lab_order_id AND o.practice_id=NEW.practice_id AND o.patient_id=NEW.patient_id
)
BEGIN
  SELECT RAISE(ABORT,'lab work type must belong to its order, patient and clinic');
END;

CREATE TRIGGER local_lab_work_type_no_update
BEFORE UPDATE ON local_lab_order_work_types
BEGIN
  SELECT RAISE(ABORT,'laboratory work types are immutable');
END;

CREATE TRIGGER local_lab_work_type_no_delete
BEFORE DELETE ON local_lab_order_work_types
BEGIN
  SELECT RAISE(ABORT,'laboratory work types cannot be deleted');
END;
