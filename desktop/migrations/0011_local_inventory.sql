CREATE TABLE local_inventory_items (
 id TEXT PRIMARY KEY, practice_id TEXT NOT NULL, item_name TEXT NOT NULL CHECK(length(item_name) BETWEEN 2 AND 160),
 category TEXT NOT NULL DEFAULT 'GENERAL' CHECK(length(category)<=80), unit TEXT NOT NULL CHECK(unit IN ('PCS','G','KG','ML','L','PACK')),
 current_quantity_milli INTEGER NOT NULL DEFAULT 0 CHECK(current_quantity_milli>=0),
 reorder_level_milli INTEGER NOT NULL DEFAULT 0 CHECK(reorder_level_milli>=0),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
 UNIQUE(practice_id,item_name), FOREIGN KEY(practice_id) REFERENCES practices(id) ON DELETE RESTRICT,
 FOREIGN KEY(created_by) REFERENCES local_users(id) ON DELETE RESTRICT
);
CREATE INDEX local_inventory_items_practice_idx ON local_inventory_items(practice_id,active,item_name);
CREATE TABLE local_inventory_movements (
 id TEXT PRIMARY KEY, practice_id TEXT NOT NULL, inventory_item_id TEXT NOT NULL,
 movement_type TEXT NOT NULL CHECK(movement_type IN ('STOCK_IN','STOCK_OUT','ADJUSTMENT','LAB_CONSUMPTION')),
 quantity_milli INTEGER NOT NULL CHECK(quantity_milli>0), signed_delta_milli INTEGER NOT NULL CHECK(signed_delta_milli<>0),
 reference_type TEXT NOT NULL DEFAULT 'MANUAL' CHECK(reference_type IN ('MANUAL','LAB_ORDER')),
 reference_id TEXT, notes TEXT NOT NULL DEFAULT '' CHECK(length(notes)<=1000), actor_user_id TEXT NOT NULL, created_at TEXT NOT NULL,
 FOREIGN KEY(practice_id) REFERENCES practices(id) ON DELETE RESTRICT,
 FOREIGN KEY(inventory_item_id) REFERENCES local_inventory_items(id) ON DELETE RESTRICT,
 FOREIGN KEY(actor_user_id) REFERENCES local_users(id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX local_inventory_lab_consumption_once ON local_inventory_movements(practice_id,inventory_item_id,reference_id) WHERE movement_type='LAB_CONSUMPTION';
CREATE INDEX local_inventory_movements_item_idx ON local_inventory_movements(practice_id,inventory_item_id,created_at DESC);
CREATE TRIGGER local_inventory_movement_scope BEFORE INSERT ON local_inventory_movements
WHEN NOT EXISTS(SELECT 1 FROM local_inventory_items i WHERE i.id=NEW.inventory_item_id AND i.practice_id=NEW.practice_id AND i.active=1)
BEGIN SELECT RAISE(ABORT,'inventory item must belong to the active clinic'); END;
CREATE TRIGGER local_inventory_movement_delta BEFORE INSERT ON local_inventory_movements
WHEN (NEW.movement_type='STOCK_IN' AND NEW.signed_delta_milli<>NEW.quantity_milli)
 OR (NEW.movement_type IN ('STOCK_OUT','LAB_CONSUMPTION') AND NEW.signed_delta_milli<>-NEW.quantity_milli)
 OR (NEW.movement_type='ADJUSTMENT' AND abs(NEW.signed_delta_milli)<>NEW.quantity_milli)
BEGIN SELECT RAISE(ABORT,'inventory movement quantity does not match movement type'); END;
CREATE TRIGGER local_inventory_no_negative_stock BEFORE INSERT ON local_inventory_movements
WHEN (SELECT current_quantity_milli FROM local_inventory_items WHERE id=NEW.inventory_item_id)+NEW.signed_delta_milli<0
BEGIN SELECT RAISE(ABORT,'insufficient inventory stock'); END;
CREATE TRIGGER local_inventory_apply_movement AFTER INSERT ON local_inventory_movements
BEGIN UPDATE local_inventory_items SET current_quantity_milli=current_quantity_milli+NEW.signed_delta_milli,updated_at=NEW.created_at WHERE id=NEW.inventory_item_id; END;
CREATE TRIGGER local_inventory_movement_no_update BEFORE UPDATE ON local_inventory_movements BEGIN SELECT RAISE(ABORT,'inventory movement history is immutable'); END;
CREATE TRIGGER local_inventory_movement_no_delete BEFORE DELETE ON local_inventory_movements BEGIN SELECT RAISE(ABORT,'inventory movement history cannot be deleted'); END;
CREATE TRIGGER local_inventory_item_identity BEFORE UPDATE ON local_inventory_items
WHEN NEW.practice_id<>OLD.practice_id OR NEW.item_name<>OLD.item_name OR NEW.unit<>OLD.unit OR NEW.created_by<>OLD.created_by OR NEW.created_at<>OLD.created_at
BEGIN SELECT RAISE(ABORT,'inventory item identity is immutable'); END;
CREATE TRIGGER local_inventory_item_no_delete BEFORE DELETE ON local_inventory_items BEGIN SELECT RAISE(ABORT,'inventory items cannot be deleted'); END;
