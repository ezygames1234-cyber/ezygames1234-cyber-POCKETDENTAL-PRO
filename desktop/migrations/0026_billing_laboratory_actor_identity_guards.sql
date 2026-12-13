-- Protect billing and laboratory identity/actor relationships against direct local SQL writes.
CREATE TRIGGER local_invoice_active_patient_insert
BEFORE INSERT ON local_invoices
WHEN NOT EXISTS (
  SELECT 1 FROM patients p
  WHERE p.id = NEW.patient_id AND p.practice_id = NEW.practice_id
    AND p.active = 1 AND p.archived_at IS NULL
)
BEGIN SELECT RAISE(ABORT, 'invoice patient must be an active clinic patient'); END;

CREATE TRIGGER local_invoice_active_author_insert
BEFORE INSERT ON local_invoices
WHEN NOT EXISTS (
  SELECT 1 FROM practice_members m JOIN local_users u ON u.id = m.local_user_id
  WHERE m.practice_id = NEW.practice_id AND m.local_user_id = NEW.created_by
    AND m.active = 1 AND u.active = 1
    AND m.role IN ('owner', 'admin', 'dentist', 'receptionist', 'accountant')
)
BEGIN SELECT RAISE(ABORT, 'invoice author must be an active billing member'); END;

CREATE TRIGGER local_invoice_identity_guard_update
BEFORE UPDATE ON local_invoices
WHEN NEW.id IS NOT OLD.id OR NEW.practice_id IS NOT OLD.practice_id
  OR NEW.patient_id IS NOT OLD.patient_id OR NEW.treatment_plan_id IS NOT OLD.treatment_plan_id
  OR NEW.invoice_number IS NOT OLD.invoice_number OR NEW.currency IS NOT OLD.currency
  OR NEW.subtotal_paise IS NOT OLD.subtotal_paise OR NEW.tax_paise IS NOT OLD.tax_paise
  OR NEW.total_paise IS NOT OLD.total_paise OR NEW.created_by IS NOT OLD.created_by
  OR NEW.created_at IS NOT OLD.created_at
BEGIN SELECT RAISE(ABORT, 'invoice identity and financial basis are immutable'); END;

CREATE TRIGGER local_invoice_payment_active_receiver_insert
BEFORE INSERT ON local_invoice_payments
WHEN NOT EXISTS (
  SELECT 1 FROM practice_members m JOIN local_users u ON u.id = m.local_user_id
  WHERE m.practice_id = NEW.practice_id AND m.local_user_id = NEW.received_by
    AND m.active = 1 AND u.active = 1
    AND m.role IN ('owner', 'admin', 'dentist', 'receptionist', 'accountant')
)
BEGIN SELECT RAISE(ABORT, 'payment receiver must be an active billing member'); END;

CREATE TRIGGER local_lab_order_active_author_insert
BEFORE INSERT ON local_lab_orders
WHEN NOT EXISTS (
  SELECT 1 FROM practice_members m JOIN local_users u ON u.id = m.local_user_id
  WHERE m.practice_id = NEW.practice_id AND m.local_user_id = NEW.created_by
    AND m.active = 1 AND u.active = 1
    AND m.role IN ('owner', 'admin', 'dentist', 'receptionist')
)
BEGIN SELECT RAISE(ABORT, 'laboratory order author must be an active laboratory member'); END;

CREATE TRIGGER local_lab_order_id_immutable_guard
BEFORE UPDATE ON local_lab_orders
WHEN NEW.id IS NOT OLD.id
BEGIN SELECT RAISE(ABORT, 'laboratory order identity is immutable'); END;

CREATE TRIGGER local_lab_event_parent_actor_guard_insert
BEFORE INSERT ON local_lab_order_events
WHEN NOT EXISTS (
  SELECT 1 FROM local_lab_orders o WHERE o.id = NEW.lab_order_id
    AND o.practice_id = NEW.practice_id AND o.patient_id = NEW.patient_id
) OR NOT EXISTS (
  SELECT 1 FROM practice_members m JOIN local_users u ON u.id = m.local_user_id
  WHERE m.practice_id = NEW.practice_id AND m.local_user_id = NEW.actor_user_id
    AND m.active = 1 AND u.active = 1
    AND m.role IN ('owner', 'admin', 'dentist', 'receptionist')
)
BEGIN SELECT RAISE(ABORT, 'laboratory event must match its order and have an active laboratory actor'); END;

CREATE TRIGGER local_lab_work_type_active_actor_insert
BEFORE INSERT ON local_lab_order_work_types
WHEN NOT EXISTS (
  SELECT 1 FROM local_lab_orders o
  JOIN practice_members m ON m.practice_id = o.practice_id AND m.local_user_id = o.created_by
  JOIN local_users u ON u.id = m.local_user_id
  WHERE o.id = NEW.lab_order_id AND o.practice_id = NEW.practice_id
    AND o.patient_id = NEW.patient_id AND m.active = 1 AND u.active = 1
    AND m.role IN ('owner', 'admin', 'dentist', 'receptionist')
)
BEGIN SELECT RAISE(ABORT, 'laboratory work type must belong to an order created by an active laboratory member'); END;
