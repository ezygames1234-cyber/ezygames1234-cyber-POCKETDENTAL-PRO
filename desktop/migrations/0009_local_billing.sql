CREATE TABLE local_invoices (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  treatment_plan_id TEXT NOT NULL,
  invoice_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','ISSUED','PARTIALLY_PAID','PAID','CANCELLED')),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK(currency='INR'),
  subtotal_paise INTEGER NOT NULL CHECK(subtotal_paise BETWEEN 0 AND 100000000000),
  tax_paise INTEGER NOT NULL DEFAULT 0 CHECK(tax_paise BETWEEN 0 AND 100000000000),
  total_paise INTEGER NOT NULL CHECK(total_paise BETWEEN 0 AND 100000000000),
  notes TEXT NOT NULL DEFAULT '' CHECK(length(notes)<=2000),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(practice_id,invoice_number),
  FOREIGN KEY(practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(patient_id) REFERENCES patients(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(treatment_plan_id) REFERENCES treatment_plans(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(created_by) REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);
CREATE INDEX local_invoices_patient_idx ON local_invoices(practice_id,patient_id,created_at DESC);
CREATE TABLE local_invoice_payments (
  id TEXT PRIMARY KEY,
  practice_id TEXT NOT NULL,
  patient_id TEXT NOT NULL,
  invoice_id TEXT NOT NULL,
  amount_paise INTEGER NOT NULL CHECK(amount_paise BETWEEN 1 AND 100000000000),
  payment_method TEXT NOT NULL CHECK(payment_method IN ('CASH','UPI','CARD','BANK_TRANSFER','OTHER')),
  reference TEXT NOT NULL DEFAULT '' CHECK(length(reference)<=160),
  notes TEXT NOT NULL DEFAULT '' CHECK(length(notes)<=1000),
  received_by TEXT NOT NULL,
  received_at TEXT NOT NULL,
  FOREIGN KEY(practice_id) REFERENCES practices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(patient_id) REFERENCES patients(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(invoice_id) REFERENCES local_invoices(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  FOREIGN KEY(received_by) REFERENCES local_users(id) ON UPDATE RESTRICT ON DELETE RESTRICT
);
CREATE INDEX local_invoice_payments_invoice_idx ON local_invoice_payments(practice_id,invoice_id,received_at);
CREATE TRIGGER local_invoice_same_patient_insert BEFORE INSERT ON local_invoices
WHEN NOT EXISTS(SELECT 1 FROM treatment_plans p WHERE p.id=NEW.treatment_plan_id AND p.practice_id=NEW.practice_id AND p.patient_id=NEW.patient_id AND p.status IN ('ACTIVE','COMPLETED'))
BEGIN SELECT RAISE(ABORT,'invoice must reference an active or completed treatment plan for the same patient'); END;
CREATE TRIGGER local_invoice_no_delete BEFORE DELETE ON local_invoices BEGIN SELECT RAISE(ABORT,'invoices cannot be deleted'); END;
CREATE TRIGGER local_invoice_items_no_update BEFORE UPDATE ON local_invoices
WHEN NEW.practice_id<>OLD.practice_id OR NEW.patient_id<>OLD.patient_id OR NEW.treatment_plan_id<>OLD.treatment_plan_id OR NEW.invoice_number<>OLD.invoice_number OR NEW.subtotal_paise<>OLD.subtotal_paise OR NEW.tax_paise<>OLD.tax_paise OR NEW.total_paise<>OLD.total_paise
BEGIN SELECT RAISE(ABORT,'issued invoice financial details are immutable'); END;
CREATE TRIGGER local_invoice_payment_guard BEFORE INSERT ON local_invoice_payments
WHEN NOT EXISTS(SELECT 1 FROM local_invoices i WHERE i.id=NEW.invoice_id AND i.practice_id=NEW.practice_id AND i.patient_id=NEW.patient_id AND i.status IN ('ISSUED','PARTIALLY_PAID') AND NEW.amount_paise <= i.total_paise-(SELECT COALESCE(SUM(p.amount_paise),0) FROM local_invoice_payments p WHERE p.invoice_id=i.id))
BEGIN SELECT RAISE(ABORT,'payment exceeds invoice balance or invoice is not payable'); END;
CREATE TRIGGER local_invoice_payments_no_update BEFORE UPDATE ON local_invoice_payments BEGIN SELECT RAISE(ABORT,'payment records are immutable'); END;
CREATE TRIGGER local_invoice_payments_no_delete BEFORE DELETE ON local_invoice_payments BEGIN SELECT RAISE(ABORT,'payment records cannot be deleted'); END;

CREATE TRIGGER local_invoice_status_guard BEFORE UPDATE OF status ON local_invoices
WHEN NOT (
  (OLD.status='DRAFT' AND NEW.status='ISSUED') OR
  (OLD.status='ISSUED' AND NEW.status IN ('PARTIALLY_PAID','PAID')) OR
  (OLD.status='PARTIALLY_PAID' AND NEW.status='PAID')
)
BEGIN SELECT RAISE(ABORT,'invoice status transition is not allowed'); END;
