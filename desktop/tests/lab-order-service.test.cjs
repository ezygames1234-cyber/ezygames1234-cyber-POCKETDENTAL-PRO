const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),{randomBytes,randomUUID}=require("node:crypto");
const{openEncryptedDatabase}=require("../src/local-database.cjs"),{runMigrations}=require("../src/migration-runner.cjs"),{LocalAuthService}=require("../src/local-auth-service.cjs"),{PatientService}=require("../src/patient-service.cjs"),{TreatmentPlanService}=require("../src/treatment-plan-service.cjs"),{LabOrderService,validLabDueDate}=require("../src/lab-order-service.cjs");
function fixture(t,migrateWorkTypes=true){const dir=fs.mkdtempSync(path.join(os.tmpdir(),"pocketdental-lab-")),db=openEncryptedDatabase(path.join(dir,"clinic.db"),randomBytes(32));t.after(()=>{if(db.open)db.close();fs.rmSync(dir,{recursive:true,force:true});});const migrations=path.join(__dirname,"../migrations");let initialMigrations=migrations;if(!migrateWorkTypes){initialMigrations=path.join(dir,"migrations-before-work-types");fs.mkdirSync(initialMigrations);for(const file of fs.readdirSync(migrations).filter(name=>/^\d{4}_.+\.sql$/.test(name)&&(Number(name.slice(0,4))<19||Number(name.slice(0,4))===20)))fs.copyFileSync(path.join(migrations,file),path.join(initialMigrations,file));}runMigrations(db,initialMigrations);const auth=new LocalAuthService(db);auth.bootstrapOwner({clinicName:"Synthetic Lab Clinic",fullName:"Synthetic Dentist",username:"lab.owner",password:"Synthetic-Lab-Password-123"});const patient=new PatientService(db,auth).register({fullName:"Synthetic Lab Patient",phone:"9000000093",gender:"Female"});const plans=new TreatmentPlanService(db,auth),plan=plans.create(patient.id,{title:"Crown plan",items:[{procedureName:"Crown",fdiCode:"36",quantity:1,unitFeePaise:2500000}]});plans.recordConsent(patient.id,plan.id,{signerName:"Synthetic Patient",signerRelationship:"Patient",consentMethod:"WRITTEN",consentStatement:"Synthetic test consent statement confirming explanation and agreement."});plans.updateStatus(patient.id,plan.id,"ACTIVE");return{db,auth,patient,plan,service:new LabOrderService(db,auth),migrations};}
test("creates clinic-scoped lab order linked to treatment plan with history",t=>{const{db,patient,plan,service}=fixture(t),o=service.create(patient.id,{treatmentPlanId:plan.id,workType:"Zirconia Crown",restorationMaterial:"Zirconia",shade:"A2",fdiCode:"36",labName:"Synthetic Dental Lab",technicianName:"Test Technician",dueDate:"2027-01-15",feePaise:250000,instructions:"Synthetic test only"});assert.equal(o.status,"DRAFT");assert.equal(o.orderNumber.startsWith("LAB-"),true);assert.equal(o.treatmentPlanId,plan.id);assert.equal(o.events.length,1);assert.equal(db.prepare("SELECT action FROM audit_logs WHERE action='LAB_ORDER_CREATED'").get().action,"LAB_ORDER_CREATED");});
test("stores multiple immutable work types up to the 500-character contract",t=>{const{db,patient,service}=fixture(t),workTypes=["A".repeat(250),"B".repeat(248)];const o=service.create(patient.id,{workTypes,labName:"Synthetic Dental Lab",dueDate:"2027-01-15",feePaise:0});assert.equal(o.workType,workTypes.join(", "));assert.deepEqual(o.workTypes,workTypes);assert.equal(db.prepare("SELECT work_type FROM local_lab_orders WHERE id=?").get(o.id).work_type,"See work type details");assert.equal(db.prepare("SELECT count(*) AS count FROM local_lab_order_work_types WHERE lab_order_id=?").get(o.id).count,2);assert.throws(()=>db.prepare("UPDATE local_lab_order_work_types SET work_type='Changed' WHERE lab_order_id=?").run(o.id),/immutable/);assert.throws(()=>db.prepare("DELETE FROM local_lab_order_work_types WHERE lab_order_id=?").run(o.id),/cannot be deleted/);assert.throws(()=>service.create(patient.id,{workTypes:["Crown"," crown "],labName:"Synthetic Dental Lab",dueDate:"2027-01-15",feePaise:0}),/work types/);assert.throws(()=>service.create(patient.id,{workTypes:["A".repeat(250),"B".repeat(249)],labName:"Synthetic Dental Lab",dueDate:"2027-01-15",feePaise:0}),/work types/);});
test("additive work-type migration preserves existing local orders and history",t=>{
 const{db,patient,service,migrations}=fixture(t,false),actor=service.auth.requireActiveSession(),oldId=randomUUID(),now=new Date().toISOString();
 db.prepare("INSERT INTO local_lab_orders(id,practice_id,patient_id,order_number,work_type,lab_name,due_date,status,fee_paise,instructions,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'DRAFT',0,'',?,?,?)").run(oldId,actor.practiceId,patient.id,"LAB-LEGACY-001","Legacy Crown, bridge","Synthetic Dental Lab","2027-01-15",actor.userId,now,now);
 db.prepare("INSERT INTO local_lab_order_events(id,practice_id,patient_id,lab_order_id,event_type,to_status,note,actor_user_id,created_at) VALUES(?,?,?,?,'CREATED','DRAFT','',?,?)").run(randomUUID(),actor.practiceId,patient.id,oldId,actor.userId,now);
 runMigrations(db,migrations);
 const migrated=service.get(patient.id,oldId);
 assert.deepEqual(migrated.workTypes,["Legacy Crown, bridge"]);
 assert.equal(migrated.workType,"Legacy Crown, bridge");
 assert.equal(migrated.events.length,1);
 assert.equal(db.prepare("SELECT lab_order_id FROM local_lab_order_work_types WHERE lab_order_id=?").get(oldId).lab_order_id,oldId);
 assert.equal(db.prepare("SELECT version FROM schema_migrations WHERE version='0019'").get().version,"0019");
});
test("lab order status history records dispatch, work, ready and delivery",t=>{const{patient,service}=fixture(t),o=service.create(patient.id,{workType:"Crown",labName:"Synthetic Lab",dueDate:"2027-01-15",feePaise:0});for(const status of ["SENT_TO_LAB","IN_PROGRESS","READY","DELIVERED"])service.updateStatus(patient.id,o.id,status,"Synthetic status test");const final=service.get(patient.id,o.id);assert.equal(final.status,"DELIVERED");assert.equal(final.events.length,5);assert.ok(final.events.some(event=>event.fromStatus==="READY"&&event.toStatus==="DELIVERED"));});
test("rejects invalid due date, FDI, amount, missing lab and invalid status",t=>{const{patient,service}=fixture(t),base={workType:"Crown",labName:"Synthetic Lab",dueDate:"2027-01-15",feePaise:1000};assert.equal(validLabDueDate("2027-02-29"),false);assert.throws(()=>service.create(patient.id,{...base,dueDate:"2027-02-30"}),/Check the laboratory/);assert.throws(()=>service.create(patient.id,{...base,fdiCode:"99"}),/Check the laboratory/);assert.throws(()=>service.create(patient.id,{...base,feePaise:-1}),/Check the laboratory/);assert.throws(()=>service.create(patient.id,{...base,labName:""}),/Check the laboratory/);const o=service.create(patient.id,base);assert.throws(()=>service.updateStatus(patient.id,o.id,"DELIVERED"),/transition is not allowed/);});
test("lab order records and event history cannot be deleted or rewritten",t=>{const{db,patient,service}=fixture(t),o=service.create(patient.id,{workType:"Crown",labName:"Synthetic Lab",dueDate:"2027-01-15",feePaise:0});assert.throws(()=>db.prepare("DELETE FROM local_lab_orders WHERE id=?").run(o.id),/cannot be deleted/);const event=db.prepare("SELECT id FROM local_lab_order_events LIMIT 1").get();assert.throws(()=>db.prepare("DELETE FROM local_lab_order_events WHERE id=?").run(event.id),/cannot be deleted/);assert.throws(()=>db.prepare("UPDATE local_lab_order_events SET note='tampered' WHERE id=?").run(event.id),/immutable/);});


test("laboratory order creation rolls back order, event and audit when outbox enqueue fails",t=>{
 const{db,patient,service}=fixture(t);
 const ordersBefore=db.prepare("SELECT count(*) AS count FROM local_lab_orders").get().count;
 const eventsBefore=db.prepare("SELECT count(*) AS count FROM local_lab_order_events").get().count;
 const outboxBefore=db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;
 const workTypesBefore=db.prepare("SELECT count(*) AS count FROM local_lab_order_work_types").get().count;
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
 assert.equal(db.prepare("SELECT count(*) AS count FROM local_lab_order_work_types").get().count,workTypesBefore);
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


test("database requires active laboratory actors and immutable order identity",t=>{
 const {db,patient,service,auth}=fixture(t);
 const {LocalTeamService}=require("../src/local-team-service.cjs");
 const assistant=new LocalTeamService(db,auth).create({username:"lab.assistant",fullName:"Synthetic Assistant",role:"assistant",password:"Synthetic-Assistant-Password-123"});
 const order=service.create(patient.id,{workType:"Synthetic Crown",labName:"Synthetic Lab",dueDate:"2027-01-15",feePaise:0});
 assert.throws(()=>db.prepare("UPDATE local_lab_orders SET id=? WHERE id=?").run(randomUUID(),order.id),/identity is immutable/);
 const actor=auth.requireActiveSession(),now=new Date().toISOString();
 assert.throws(()=>db.prepare("INSERT INTO local_lab_orders(id,practice_id,patient_id,order_number,work_type,lab_name,due_date,status,fee_paise,instructions,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'DRAFT',0,'',?,?,?)").run(randomUUID(),actor.practiceId,patient.id,"LAB-SYNTHETIC-ASSISTANT","Synthetic Crown","Synthetic Lab","2027-01-15",assistant.userId,now,now),/active laboratory member/);
 assert.throws(()=>db.prepare("INSERT INTO local_lab_order_events(id,practice_id,patient_id,lab_order_id,event_type,to_status,note,actor_user_id,created_at) VALUES(?,?,?,?,'CREATED','DRAFT','',?,?)").run(randomUUID(),actor.practiceId,patient.id,order.id,assistant.userId,now),/active laboratory actor/);
});

test("rejects malformed laboratory order payloads without coercing values",t=>{
 const{patient,service}=fixture(t),base={workType:"Crown",labName:"Synthetic Lab",dueDate:"2027-01-15",feePaise:1000};
 for(const input of [null,[], "Crown", 42])assert.throws(()=>service.create(patient.id,input),/must be an object/);
 for(const input of [
  {...base,workTypes:"Crown"},
  {...base,workTypes:["Crown",7]},
  {...base,workType:7},
  {...base,restorationMaterial:{}},
  {...base,shade:[]},
  {...base,fdiCode:36},
  {...base,labName:42},
  {...base,technicianName:{}},
  {...base,dueDate:20270115},
  {...base,instructions:[]},
  {...base,treatmentPlanId:9},
  {...base,feePaise:"1000"}
 ])assert.throws(()=>service.create(patient.id,input),/must be (an array of strings|strings|a number)/);
 const order=service.create(patient.id,base);
 for(const [status,note] of [[7,"note"],[null,"note"],["SENT_TO_LAB",{}],["SENT_TO_LAB",7]])assert.throws(()=>service.updateStatus(patient.id,order.id,status,note),/must be strings/);
});
