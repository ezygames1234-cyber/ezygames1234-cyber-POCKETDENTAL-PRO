CREATE TRIGGER treatment_plans_status_guard_update
BEFORE UPDATE ON treatment_plans
WHEN NOT (
  (
    (OLD.status = 'DRAFT' AND NEW.status IN ('ACTIVE','CANCELLED'))
    OR (OLD.status = 'ACTIVE' AND NEW.status IN ('COMPLETED','CANCELLED'))
  )
  AND NEW.id = OLD.id
  AND NEW.practice_id = OLD.practice_id
  AND NEW.patient_id = OLD.patient_id
  AND NEW.title = OLD.title
  AND NEW.currency = OLD.currency
  AND NEW.total_amount_paise = OLD.total_amount_paise
  AND NEW.notes = OLD.notes
  AND NEW.created_by = OLD.created_by
  AND NEW.created_at = OLD.created_at
)
BEGIN
  SELECT RAISE(ABORT, 'treatment plan only allows forward status transitions');
END;

CREATE TRIGGER treatment_plans_no_delete
BEFORE DELETE ON treatment_plans
BEGIN
  SELECT RAISE(ABORT, 'treatment plans cannot be deleted');
END;
