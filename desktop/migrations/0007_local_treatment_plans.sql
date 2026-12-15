CREATE TABLE treatment_plans (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 2 AND 160),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','ACTIVE','COMPLETED','CANCELLED')),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  total_amount_paise INTEGER NOT NULL CHECK (total_amount_paise BETWEEN 0 AND 100000000000),
  notes TEXT NOT NULL DEFAULT '' CHECK (length(notes) <= 2000),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (created_by) REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);

CREATE INDEX treatment_plans_patient_idx
  ON treatment_plans(practice_id, patient_id, created_at DESC);

CREATE TABLE treatment_plan_items (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  fdi_code TEXT,
  procedure_name TEXT NOT NULL CHECK (length(procedure_name) BETWEEN 2 AND 160),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 50),
  unit_fee_paise INTEGER NOT NULL CHECK (unit_fee_paise BETWEEN 0 AND 1000000000),
  total_fee_paise INTEGER NOT NULL CHECK (total_fee_paise BETWEEN 0 AND 50000000000),
  created_at TEXT NOT NULL,
  FOREIGN KEY (practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (patient_id) REFERENCES patients(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY (plan_id) REFERENCES treatment_plans(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);

CREATE INDEX treatment_plan_items_plan_idx ON treatment_plan_items(practice_id, patient_id, plan_id);

CREATE TRIGGER treatment_plans_same_clinic_insert
BEFORE INSERT ON treatment_plans
WHEN NOT EXISTS (
  SELECT 1 FROM patients p
  WHERE p.id = NEW.patient_id AND p.practice_id = NEW.practice_id
    AND p.active = 1 AND p.archived_at IS NULL
)
BEGIN
  SELECT RAISE(ABORT, 'treatment plan patient must belong to the active clinic');
END;

CREATE TRIGGER treatment_plan_items_same_plan_insert
BEFORE INSERT ON treatment_plan_items
WHEN NOT EXISTS (
  SELECT 1 FROM treatment_plans p
  WHERE p.id = NEW.plan_id AND p.practice_id = NEW.practice_id
    AND p.patient_id = NEW.patient_id AND p.status = 'DRAFT'
)
BEGIN
  SELECT RAISE(ABORT, 'treatment plan item must belong to a draft plan for the same patient');
END;

CREATE TRIGGER treatment_plan_items_no_update
BEFORE UPDATE ON treatment_plan_items
BEGIN
  SELECT RAISE(ABORT, 'treatment plan items are immutable');
END;

CREATE TRIGGER treatment_plan_items_no_delete
BEFORE DELETE ON treatment_plan_items
BEGIN
  SELECT RAISE(ABORT, 'treatment plan items cannot be deleted');
END;
