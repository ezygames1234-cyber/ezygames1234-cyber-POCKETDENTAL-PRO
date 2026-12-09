const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),{randomBytes}=require("node:crypto");
const{openEncryptedDatabase}=require("../src/local-database.cjs"),{runMigrations}=require("../src/migration-runner.cjs"),{LocalAuthService}=require("../src/local-auth-service.cjs"),{PatientService}=require("../src/patient-service.cjs"),{TreatmentPlanService}=require("../src/treatment-plan-service.cjs"),{LabOrderService,validLabDueDate}=require("../src/lab-order-service.cjs");
function fixture(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),"pocketdental-lab-")),db=openEncryptedDatabase(path.join(dir,"clinic.db"),randomBytes(32));t.after(()=>{if(db.open)db.close();fs.rmSync(dir,{recursive:true,force:true});});runMigrations(db,path.join(__dirname,"../migrations"));const auth=new LocalAuthService(db);auth.bootstrapOwner({clinicName:"Synthetic Lab Clinic",fullName:"Synthetic Dentist",username:"lab.owner",password:"Synthetic-Lab-Password-123"});const patient=new PatientService(db,auth).register({fullName:"Synthetic Lab Patient",phone:"9000000093",gender:"Female"});const plans=new TreatmentPlanService(db,auth),plan=plans.create(patient.id,{title:"Crown plan",items:[{procedureName:"Crown",fdiCode:"36",quantity:1,unitFeePaise:2500000}]});plans.updateStatus(patient.id,plan.id,"ACTIVE");return{db,patient,plan,service:new LabOrderService(db,auth)};}
test("creates clinic-scoped lab order linked to treatment plan with history",t=>{const{db,patient,plan,service}=fixture(t),o=service.create(patient.id,{treatmentPlanId:plan.id,workType:"Zirconia Crown",restorationMaterial:"Zirconia",shade:"A2",fdiCode:"36",labName:"Synthetic Dental Lab",technicianName:"Test Technician",dueDate:"2027-01-15",feePaise:250000,instructions:"Synthetic test only"});assert.equal(o.status,"DRAFT");assert.equal(o.orderNumber.startsWith("LAB-"),true);assert.equal(o.treatmentPlanId,plan.id);assert.equal(o.events.length,1);assert.equal(db.prepare("SELECT action FROM audit_logs WHERE action='LAB_ORDER_CREATED'").get().action,"LAB_ORDER_CREATED");});
test("lab order status history records dispatch, work, ready and delivery",t=>{const{patient,service}=fixture(t),o=service.create(patient.id,{workType:"Crown",labName:"Synthetic Lab",dueDate:"2027-01-15",feePaise:0});for(const status of ["SENT_TO_LAB","IN_PROGRESS","READY","DELIVERED"])service.updateStatus(patient.id,o.id,status,"Synthetic status test");const final=service.get(patient.id,o.id);assert.equal(final.status,"DELIVERED");assert.equal(final.events.length,5);assert.ok(final.events.some(event=>event.fromStatus==="READY"&&event.toStatus==="DELIVERED"));});
test("rejects invalid due date, FDI, amount, missing lab and invalid status",t=>{const{patient,service}=fixture(t),base={workType:"Crown",labName:"Synthetic Lab",dueDate:"2027-01-15",feePaise:1000};assert.equal(validLabDueDate("2027-02-29"),false);assert.throws(()=>service.create(patient.id,{...base,dueDate:"2027-02-30"}),/Check the laboratory/);assert.throws(()=>service.create(patient.id,{...base,fdiCode:"99"}),/Check the laboratory/);assert.throws(()=>service.create(patient.id,{...base,feePaise:-1}),/Check the laboratory/);assert.throws(()=>service.create(patient.id,{...base,labName:""}),/Check the laboratory/);const o=service.create(patient.id,base);assert.throws(()=>service.updateStatus(patient.id,o.id,"DELIVERED"),/transition is not allowed/);});
test("lab order records and event history cannot be deleted or rewritten",t=>{const{db,patient,service}=fixture(t),o=service.create(patient.id,{workType:"Crown",labName:"Synthetic Lab",dueDate:"2027-01-15",feePaise:0});assert.throws(()=>db.prepare("DELETE FROM local_lab_orders WHERE id=?").run(o.id),/cannot be deleted/);const event=db.prepare("SELECT id FROM local_lab_order_events LIMIT 1").get();assert.throws(()=>db.prepare("DELETE FROM local_lab_order_events WHERE id=?").run(event.id),/cannot be deleted/);assert.throws(()=>db.prepare("UPDATE local_lab_order_events SET note='tampered' WHERE id=?").run(event.id),/immutable/);});


test("laboratory order creation rolls back order, event and audit when outbox enqueue fails",t=>{
 const{db,patient,service}=fixture(t);
 const ordersBefore=db.prepare("SELECT count(*) AS count FROM local_lab_orders").get().count;
 const eventsBefore=db.prepare("SELECT count(*) AS count FROM local_lab_order_events").get().count;
 const outboxBefore=db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;
  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);
 assert.throws(()=>service.create(patient.id,{workType:"Synthetic Crown",labName:"Rollback Lab",dueDate:"2027-01-15",feePaise:125000}),/synthetic sync writer failure/);
 assert.equal(db.prepare("SELECT count(*) AS count FROM local_lab_orders").get().count,ordersBefore);
 assert.equal(db.prepare("SELECT count(*) AS count FROM local_lab_order_events").get().count,eventsBefore);
 assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='LAB_ORDER_CREATED'").get().count,0);
 assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count,outboxBefore);
});

test("laboratory status update rolls back order, event and audit when outbox enqueue fails",t=>{
 const{db,patient,service}=fixture(t);
 const order=service.create(patient.id,{workType:"Synthetic Crown",labName:"Rollback Lab",dueDate:"2027-01-15",feePaise:0});
 const eventsBefore=db.prepare("SELECT count(*) AS count FROM local_lab_order_events WHERE lab_order_id=?").get(order.id).count;
 const outboxBefore=db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;
  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);
 assert.throws(()=>service.updateStatus(patient.id,order.id,"SENT_TO_LAB","Synthetic rollback"),/synthetic sync writer failure/);
 assert.equal(service.get(patient.id,order.id).status,"DRAFT");
 assert.equal(db.prepare("SELECT count(*) AS count FROM local_lab_order_events WHERE lab_order_id=?").get(order.id).count,eventsBefore);
 assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='LAB_ORDER_STATUS_UPDATED'").get().count,0);
 assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count,outboxBefore);
});
