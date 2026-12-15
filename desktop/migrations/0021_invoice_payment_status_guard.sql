-- Keep invoice lifecycle state consistent with the immutable payment ledger.
-- Application checks improve feedback; these guards also protect direct SQL writes.
CREATE TRIGGER local_invoice_paid_balance_guard
BEFORE UPDATE OF status ON local_invoices
WHEN
  (NEW.status = 'PAID' AND
    (SELECT COALESCE(SUM(amount_paise), 0) FROM local_invoice_payments WHERE invoice_id = OLD.id) <> OLD.total_paise)
  OR
  (NEW.status = 'PARTIALLY_PAID' AND
    ((SELECT COALESCE(SUM(amount_paise), 0) FROM local_invoice_payments WHERE invoice_id = OLD.id) <= 0
      OR (SELECT COALESCE(SUM(amount_paise), 0) FROM local_invoice_payments WHERE invoice_id = OLD.id) >= OLD.total_paise))
BEGIN
  SELECT RAISE(ABORT, 'invoice status must match the recorded payment balance');
END;
