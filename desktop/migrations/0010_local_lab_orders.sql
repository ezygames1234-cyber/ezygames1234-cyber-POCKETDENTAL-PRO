CREATE TABLE local_lab_orders (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  treatment_plan_id TEXT,
  order_number TEXT NOT NULL,
  work_type TEXT NOT NULL CHECK(length(work_type) BETWEEN 2 AND 100),
  restoration_material TEXT NOT NULL DEFAULT '' CHECK(length(restoration_material)<=100),
  shade TEXT NOT NULL DEFAULT '' CHECK(length(shade)<=40),
  fdi_code TEXT,
  lab_name TEXT NOT NULL CHECK(length(lab_name) BETWEEN 2 AND 160),
  technician_name TEXT NOT NULL DEFAULT '' CHECK(length(technician_name)<=120),
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','SENT_TO_LAB','IN_PROGRESS','READY','DELIVERED','CANCELLED')),
  fee_paise INTEGER NOT NULL DEFAULT 0 CHECK(fee_paise BETWEEN 0 AND 100000000000),
  instructions TEXT NOT NULL DEFAULT '' CHECK(length(instructions)<=3000),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(practice_id,order_number),
  FOREIGN KEY(practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(patient_id) REFERENCES patients(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(treatment_plan_id) REFERENCES treatment_plans(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(created_by) REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);
CREATE INDEX local_lab_orders_patient_idx ON local_lab_orders(practice_id,patient_id,created_at DESC);
CREATE TABLE local_lab_order_events (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  lab_order_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK(event_type IN ('CREATED','STATUS_CHANGED','DETAILS_UPDATED')),
  from_status TEXT,
  to_status TEXT,
  note TEXT NOT NULL DEFAULT '' CHECK(length(note)<=1000),
  actor_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(patient_id) REFERENCES patients(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(lab_order_id) REFERENCES local_lab_orders(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(actor_user_id) REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);
CREATE INDEX local_lab_events_order_idx ON local_lab_order_events(practice_id,lab_order_id,created_at);
CREATE TRIGGER local_lab_order_patient_guard BEFORE INSERT ON local_lab_orders
WHEN NOT EXISTS(SELECT 1 FROM patients p WHERE p.id=NEW.patient_id AND p.practice_id=NEW.practice_id AND p.active=1 AND p.archived_at IS NULL)
BEGIN SELECT RAISE(ABORT,'lab order patient must belong to the active clinic'); END;
CREATE TRIGGER local_lab_order_plan_guard BEFORE INSERT ON local_lab_orders
WHEN NEW.treatment_plan_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM treatment_plans p WHERE p.id=NEW.treatment_plan_id AND p.practice_id=NEW.practice_id AND p.patient_id=NEW.patient_id AND p.status IN ('ACTIVE','COMPLETED'))
BEGIN SELECT RAISE(ABORT,'lab order treatment plan must belong to the same patient and clinic'); END;
CREATE TRIGGER local_lab_order_no_delete BEFORE DELETE ON local_lab_orders BEGIN SELECT RAISE(ABORT,'lab orders cannot be deleted'); END;
CREATE TRIGGER local_lab_order_identity_guard BEFORE UPDATE ON local_lab_orders
WHEN NEW.practice_id<>OLD.practice_id OR NEW.patient_id<>OLD.patient_id OR NEW.treatment_plan_id IS NOT OLD.treatment_plan_id OR NEW.order_number<>OLD.order_number OR NEW.created_by<>OLD.created_by OR NEW.created_at<>OLD.created_at
BEGIN SELECT RAISE(ABORT,'lab order identity is immutable'); END;
CREATE TRIGGER local_lab_event_no_update BEFORE UPDATE ON local_lab_order_events BEGIN SELECT RAISE(ABORT,'lab order history is immutable'); END;
CREATE TRIGGER local_lab_event_no_delete BEFORE DELETE ON local_lab_order_events BEGIN SELECT RAISE(ABORT,'lab order history cannot be deleted'); END;
CREATE TRIGGER local_lab_status_guard BEFORE UPDATE OF status ON local_lab_orders
WHEN NOT (
 (OLD.status='DRAFT' AND NEW.status IN ('SENT_TO_LAB','CANCELLED')) OR
 (OLD.status='SENT_TO_LAB' AND NEW.status IN ('IN_PROGRESS','READY','CANCELLED')) OR
 (OLD.status='IN_PROGRESS' AND NEW.status IN ('READY','CANCELLED')) OR
 (OLD.status='READY' AND NEW.status IN ('DELIVERED','IN_PROGRESS')) OR
 (OLD.status='DELIVERED' AND NEW.status='DELIVERED')
)
BEGIN SELECT RAISE(ABORT,'lab order status transition is not allowed'); END;
