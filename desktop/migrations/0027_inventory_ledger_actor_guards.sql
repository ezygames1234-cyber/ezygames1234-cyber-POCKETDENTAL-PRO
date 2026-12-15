-- Keep on-hand stock derived exclusively from the append-only movement ledger.
CREATE TRIGGER local_inventory_quantity_ledger_guard
BEFORE UPDATE OF current_quantity_milli ON local_inventory_items
WHEN NEW.current_quantity_milli IS NOT OLD.current_quantity_milli
  AND NEW.current_quantity_milli <> COALESCE((
    SELECT SUM(m.signed_delta_milli)
    FROM local_inventory_movements m
    WHERE m.practice_id = OLD.practice_id
      AND m.inventory_item_id = OLD.id
  ), 0)
BEGIN
  SELECT RAISE(ABORT, 'inventory quantity must match the immutable movement ledger');
END;

-- Direct SQL movement inserts must carry a currently authorized clinic actor.
CREATE TRIGGER local_inventory_movement_active_actor_guard
BEFORE INSERT ON local_inventory_movements
WHEN NOT EXISTS (
  SELECT 1 FROM practice_members m
  JOIN local_users u ON u.id = m.local_user_id
  WHERE m.practice_id = NEW.practice_id
    AND m.local_user_id = NEW.actor_user_id
    AND m.active = 1 AND u.active = 1
    AND m.role IN ('owner', 'admin', 'dentist', 'receptionist')
)
BEGIN
  SELECT RAISE(ABORT, 'inventory movement actor must be an active inventory member');
END;

-- Manual adjustments cannot impersonate laboratory consumption, and lab consumption
-- must reference an order for the same clinic that is still being fulfilled.
CREATE TRIGGER local_inventory_movement_reference_guard
BEFORE INSERT ON local_inventory_movements
WHEN (NEW.movement_type = 'LAB_CONSUMPTION' AND (
    NEW.reference_type <> 'LAB_ORDER'
    OR NEW.reference_id IS NULL
    OR NOT EXISTS (
      SELECT 1 FROM local_lab_orders o
      WHERE o.id = NEW.reference_id
        AND o.practice_id = NEW.practice_id
        AND o.status IN ('SENT_TO_LAB', 'IN_PROGRESS', 'READY')
    )
  ))
  OR (NEW.movement_type <> 'LAB_CONSUMPTION' AND (
    NEW.reference_type <> 'MANUAL' OR NEW.reference_id IS NOT NULL
  ))
BEGIN
  SELECT RAISE(ABORT, 'inventory movement reference does not match its movement type');
END;
