const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),{randomBytes}=require("node:crypto");
const{openEncryptedDatabase}=require("../src/local-database.cjs"),{runMigrations}=require("../src/migration-runner.cjs"),{LocalAuthService}=require("../src/local-auth-service.cjs"),{InventoryService}=require("../src/inventory-service.cjs"),{PatientService}=require("../src/patient-service.cjs"),{LabOrderService}=require("../src/lab-order-service.cjs");
function fixture(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),"pocketdental-inventory-")),db=openEncryptedDatabase(path.join(dir,"clinic.db"),randomBytes(32));t.after(()=>{if(db.open)db.close();fs.rmSync(dir,{recursive:true,force:true});});runMigrations(db,path.join(__dirname,"../migrations"));const auth=new LocalAuthService(db);auth.bootstrapOwner({clinicName:"Synthetic Inventory Clinic",fullName:"Synthetic Dentist",username:"inventory.owner",password:"Synthetic-Inventory-Password-123"});const patient=new PatientService(db,auth).register({fullName:"Synthetic Patient",phone:"9000000088",gender:"Other"});const labService=new LabOrderService(db,auth),lab=labService.create(patient.id,{workType:"Crown",labName:"Synthetic Lab",dueDate:"2027-01-15",feePaise:0});labService.updateStatus(patient.id,lab.id,"SENT_TO_LAB");const inventory=new InventoryService(db,auth),item=inventory.create({itemName:"Zirconia Block",category:"Dental material",unit:"PCS",reorderLevelMilli:2000});return{db,patient,lab,inventory,item};}
test("inventory APIs reject non-object payloads and coercible field types",t=>{const{item,inventory}=fixture(t);for(const invalid of [null,[], "stock"])assert.throws(()=>inventory.create(invalid),/input must be an object/);assert.throws(()=>inventory.create({itemName:42,unit:"PCS"}),/itemName must be text/);assert.throws(()=>inventory.create({itemName:"Valid item",unit:7}),/unit must be text/);assert.throws(()=>inventory.create({itemName:"Valid item",unit:"PCS",reorderLevelMilli:"10"}),/reorder level must be a number/);for(const invalid of [null,[], "stock"])assert.throws(()=>inventory.move(item.id,invalid),/input must be an object/);assert.throws(()=>inventory.move(item.id,{movementType:7,quantityMilli:100}),/fields have invalid types/);assert.throws(()=>inventory.move(item.id,{movementType:"STOCK_IN",quantityMilli:"100"}),/fields have invalid types/);assert.throws(()=>inventory.move(item.id,{movementType:"STOCK_IN",quantityMilli:100,notes:42}),/fields have invalid types/);assert.throws(()=>inventory.consumeForLabOrder("patient","order",null),/input must be an object/);assert.throws(()=>inventory.consumeForLabOrder("patient","order",{itemId:42,quantityMilli:10}),/fields have invalid types/);assert.throws(()=>inventory.consumeForLabOrder("patient","order",{itemId:"item",quantityMilli:"10"}),/fields have invalid types/);});

test("stock-in, stock-out and adjustment update on-hand quantities with immutable movement history",t=>{const{db,item,inventory}=fixture(t);inventory.move(item.id,{movementType:"STOCK_IN",quantityMilli:5000});inventory.move(item.id,{movementType:"STOCK_OUT",quantityMilli:1000});inventory.move(item.id,{movementType:"ADJUSTMENT",quantityMilli:500});assert.equal(inventory.list().find(x=>x.id===item.id).currentQuantityMilli,3500);assert.equal(inventory.movements(item.id).length,3);assert.equal(inventory.list().find(x=>x.id===item.id).lowStock, false);assert.throws(()=>db.prepare("DELETE FROM local_inventory_movements WHERE inventory_item_id=?").run(item.id),/cannot be deleted/);});
test("rejects stock below zero and malformed inventory quantities",t=>{const{item,inventory}=fixture(t);assert.throws(()=>inventory.move(item.id,{movementType:"STOCK_OUT",quantityMilli:1}),/insufficient inventory/);assert.throws(()=>inventory.move(item.id,{movementType:"STOCK_IN",quantityMilli:0}),/valid stock movement/);assert.throws(()=>inventory.create({itemName:"X",unit:"PCS"}),/valid inventory item/);});
test("lab material consumption is linked to an active lab order and cannot be duplicated",t=>{const{db,patient,lab,item,inventory}=fixture(t);inventory.move(item.id,{movementType:"STOCK_IN",quantityMilli:5000});inventory.consumeForLabOrder(patient.id,lab.id,{itemId:item.id,quantityMilli:1000,notes:"Synthetic test"});assert.equal(inventory.list().find(x=>x.id===item.id).currentQuantityMilli,4000);assert.throws(()=>inventory.consumeForLabOrder(patient.id,lab.id,{itemId:item.id,quantityMilli:1000}),/UNIQUE constraint/);assert.equal(db.prepare("SELECT COUNT(*) AS n FROM local_inventory_movements WHERE movement_type='LAB_CONSUMPTION'").get().n,1);});
test("low-stock indicator appears at or below reorder threshold",t=>{const{item,inventory}=fixture(t);inventory.move(item.id,{movementType:"STOCK_IN",quantityMilli:2000});assert.equal(inventory.list().find(x=>x.id===item.id).lowStock,true);});


test("inventory item creation rolls back item and audit when outbox enqueue fails",t=>{
 const{db,inventory}=fixture(t);
 const before=db.prepare("SELECT count(*) AS count FROM local_inventory_items").get().count;
 const outboxBefore=db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;
 const auditBefore=db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='INVENTORY_ITEM_CREATED'").get().count;
  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);
 assert.throws(()=>inventory.create({itemName:"Rejected synthetic stock",category:"Test",unit:"PCS",reorderLevelMilli:1000}),/synthetic sync writer failure/);
 assert.equal(db.prepare("SELECT count(*) AS count FROM local_inventory_items").get().count,before);
 assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='INVENTORY_ITEM_CREATED'").get().count,auditBefore);
 assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count,outboxBefore);
});

test("manual stock movement rolls back ledger, quantity and audit when outbox enqueue fails",t=>{
 const{db,item,inventory}=fixture(t);
 const before=inventory.list().find(x=>x.id===item.id).currentQuantityMilli;
 const movementsBefore=db.prepare("SELECT count(*) AS count FROM local_inventory_movements WHERE inventory_item_id=?").get(item.id).count;
 const outboxBefore=db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;
  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);
 assert.throws(()=>inventory.move(item.id,{movementType:"STOCK_IN",quantityMilli:2500,notes:"Synthetic rollback"}),/synthetic sync writer failure/);
 assert.equal(inventory.list().find(x=>x.id===item.id).currentQuantityMilli,before);
 assert.equal(db.prepare("SELECT count(*) AS count FROM local_inventory_movements WHERE inventory_item_id=?").get(item.id).count,movementsBefore);
 assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='INVENTORY_STOCK_IN'").get().count,0);
 assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count,outboxBefore);
});

test("laboratory material consumption rolls back stock ledger and audit when outbox enqueue fails",t=>{
 const{db,patient,lab,item,inventory}=fixture(t);
 inventory.move(item.id,{movementType:"STOCK_IN",quantityMilli:4000});
 const before=inventory.list().find(x=>x.id===item.id).currentQuantityMilli;
 const movementsBefore=db.prepare("SELECT count(*) AS count FROM local_inventory_movements WHERE inventory_item_id=?").get(item.id).count;
 const outboxBefore=db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;
  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);
 assert.throws(()=>inventory.consumeForLabOrder(patient.id,lab.id,{itemId:item.id,quantityMilli:1000,notes:"Synthetic failed consumption"}),/synthetic sync writer failure/);
 assert.equal(inventory.list().find(x=>x.id===item.id).currentQuantityMilli,before);
 assert.equal(db.prepare("SELECT count(*) AS count FROM local_inventory_movements WHERE inventory_item_id=?").get(item.id).count,movementsBefore);
 assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='LAB_INVENTORY_CONSUMED'").get().count,0);
 assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count,outboxBefore);
});

test("on-hand quantity cannot be changed outside the append-only movement ledger",t=>{
 const{db,item,inventory}=fixture(t);
 inventory.move(item.id,{movementType:"STOCK_IN",quantityMilli:3000});
 assert.throws(
  ()=>db.prepare("UPDATE local_inventory_items SET current_quantity_milli=9000 WHERE id=?").run(item.id),
  /inventory quantity must match the immutable movement ledger/
 );
 assert.equal(inventory.list().find(x=>x.id===item.id).currentQuantityMilli,3000);
});

test("direct movement inserts require an active authorized clinic actor",t=>{
 const{db,item}=fixture(t);
 assert.throws(()=>db.prepare(`INSERT INTO local_inventory_movements
  (id,practice_id,inventory_item_id,movement_type,quantity_milli,signed_delta_milli,reference_type,reference_id,notes,actor_user_id,created_at)
  SELECT lower(hex(randomblob(16))),practice_id,id,'STOCK_IN',1000,1000,'MANUAL',NULL,'Synthetic unauthorized actor','missing-user',datetime('now')
  FROM local_inventory_items WHERE id=?`).run(item.id),
  /inventory movement actor must be an active inventory member/
 );
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM local_inventory_movements WHERE inventory_item_id=?").get(item.id).n,0);
});

test("laboratory consumption must reference a same-clinic active lab order",t=>{
 const{db,item,patient}=fixture(t);
 assert.throws(()=>db.prepare(`INSERT INTO local_inventory_movements
  (id,practice_id,inventory_item_id,movement_type,quantity_milli,signed_delta_milli,reference_type,reference_id,notes,actor_user_id,created_at)
  SELECT lower(hex(randomblob(16))),i.practice_id,i.id,'LAB_CONSUMPTION',1000,-1000,'LAB_ORDER','missing-lab-order','Synthetic invalid reference',i.created_by,datetime('now')
  FROM local_inventory_items i WHERE i.id=?`).run(item.id),
  /inventory movement reference does not match its movement type/
 );
 assert.equal(db.prepare("SELECT COUNT(*) AS n FROM local_inventory_movements WHERE inventory_item_id=?").get(item.id).n,0);
});
