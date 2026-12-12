const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {randomBytes}=require("node:crypto");
const {openEncryptedDatabase}=require("../src/local-database.cjs");
const {runMigrations}=require("../src/migration-runner.cjs");
const {LocalAuthService}=require("../src/local-auth-service.cjs");
const {PatientService}=require("../src/patient-service.cjs");
const {TreatmentPlanService}=require("../src/treatment-plan-service.cjs");

function fixture(t){
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),"pocketdental-treatment-plan-"));
  const db=openEncryptedDatabase(path.join(folder,"clinic.db"),randomBytes(32));
  t.after(()=>{if(db.open)db.close();fs.rmSync(folder,{recursive:true,force:true});});
  runMigrations(db,path.join(__dirname,"../migrations"));
  const auth=new LocalAuthService(db);
  auth.bootstrapOwner({clinicName:"Synthetic Treatment Clinic",fullName:"Synthetic Dentist",username:"plan.owner",password:"Synthetic-Plan-Password-123"});
  const patient=new PatientService(db,auth).register({fullName:"Synthetic Plan Patient",phone:"9000000091",gender:"Female"});
  return {db,patient,service:new TreatmentPlanService(db,auth)};
}

test("treatment plans save multiple priced items and audit the total",t=>{
  const {db,patient,service}=fixture(t);
  const plan=service.create(patient.id,{title:"Initial restorative plan",notes:"Synthetic fixture only",items:[
    {procedureName:"Composite restoration",fdiCode:"36",quantity:2,unitFeePaise:150000},
    {procedureName:"Dental examination",fdiCode:null,quantity:1,unitFeePaise:50000}
  ]});
  assert.equal(plan.status,"DRAFT");
  assert.equal(plan.totalAmountPaise,350000);
  assert.equal(plan.items.length,2);
  assert.equal(service.list(patient.id)[0].itemCount,2);
  assert.equal(db.prepare("SELECT action FROM audit_logs WHERE action='TREATMENT_PLAN_CREATED' AND entity_id=?").get(patient.id).action,"TREATMENT_PLAN_CREATED");
  assert.throws(()=>db.prepare("DELETE FROM treatment_plan_items WHERE plan_id=?").run(plan.id),/cannot be deleted/);
});

test("treatment plan status transitions are one-way and audited",t=>{
  const {db,patient,service}=fixture(t);
  const plan=service.create(patient.id,{title:"Crown plan",items:[{procedureName:"Crown",fdiCode:"16",quantity:1,unitFeePaise:2500000}]});
  assert.throws(()=>service.updateStatus(patient.id,plan.id,"ACTIVE"),/record treatment plan consent/);
  service.recordConsent(patient.id,plan.id,{signerName:"Synthetic Patient",signerRelationship:"Patient",consentMethod:"WRITTEN",consentStatement:"Synthetic test consent statement confirming explanation and agreement."});
  assert.equal(service.updateStatus(patient.id,plan.id,"ACTIVE").status,"ACTIVE");
  assert.equal(service.updateStatus(patient.id,plan.id,"COMPLETED").status,"COMPLETED");
  assert.throws(()=>service.updateStatus(patient.id,plan.id,"ACTIVE"),/transition is not allowed/);
  assert.throws(()=>db.prepare("UPDATE treatment_plans SET status='ACTIVE' WHERE id=?").run(plan.id),/forward status transitions/);
  assert.throws(()=>db.prepare("DELETE FROM treatment_plans WHERE id=?").run(plan.id),/cannot be deleted/);
});

test("treatment plan consent is unique, immutable and bound to a plan snapshot",t=>{
  const {db,patient,service}=fixture(t);
  const plan=service.create(patient.id,{title:"Consent snapshot plan",notes:"Synthetic only",items:[
    {procedureName:"Restoration",fdiCode:"36",quantity:1,unitFeePaise:125000}
  ]});
  assert.equal(service.list(patient.id)[0].hasConsent,0);
  const consent=service.recordConsent(patient.id,plan.id,{signerName:"Synthetic Guardian",signerRelationship:"Parent",consentMethod:"VERBAL",consentStatement:"Synthetic test consent statement confirming explanation and agreement."});
  assert.equal(consent.planSnapshotSha256.length,64);
  assert.equal(service.list(patient.id)[0].hasConsent,1);
  assert.throws(()=>service.recordConsent(patient.id,plan.id,{signerName:"Another Signer",signerRelationship:"Patient",consentMethod:"WRITTEN",consentStatement:"A second synthetic consent statement for this same plan."}),/already been recorded/);
  assert.throws(()=>db.prepare("UPDATE treatment_plan_consents SET signer_name='Changed' WHERE id=?").run(consent.id),/immutable/);
  assert.throws(()=>db.prepare("DELETE FROM treatment_plan_consents WHERE id=?").run(consent.id),/cannot be deleted/);
});

test("treatment plan rejects invalid FDI, fee, quantity and empty items",t=>{
  const {patient,service}=fixture(t);
  assert.throws(()=>service.create(patient.id,{title:"Invalid FDI",items:[{procedureName:"Filling",fdiCode:"99",quantity:1,unitFeePaise:1000}]}),/Check each treatment item/);
  assert.throws(()=>service.create(patient.id,{title:"Invalid fee",items:[{procedureName:"Filling",quantity:1,unitFeePaise:-1}]}),/Check each treatment item/);
  assert.throws(()=>service.create(patient.id,{title:"Empty plan",items:[]}),/1–50 items/);
});


test("treatment plan creation rolls back plan, items and audit when outbox enqueue fails",t=>{
  const {db,patient,service}=fixture(t);
  const plansBefore=db.prepare("SELECT count(*) AS count FROM treatment_plans").get().count;
  const itemsBefore=db.prepare("SELECT count(*) AS count FROM treatment_plan_items").get().count;
  const outboxBefore=db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;

  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);

  assert.throws(()=>service.create(patient.id,{title:"Rejected synthetic plan",notes:"Rollback test",items:[
    {procedureName:"Restoration",fdiCode:"36",quantity:2,unitFeePaise:125000}
  ]}),/synthetic sync writer failure/);
  assert.equal(db.prepare("SELECT count(*) AS count FROM treatment_plans").get().count,plansBefore);
  assert.equal(db.prepare("SELECT count(*) AS count FROM treatment_plan_items").get().count,itemsBefore);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='TREATMENT_PLAN_CREATED'").get().count,0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count,outboxBefore);
});

test("treatment plan status rolls back when outbox enqueue fails",t=>{
  const {db,patient,service}=fixture(t);
  const plan=service.create(patient.id,{title:"Status rollback plan",items:[
    {procedureName:"Restoration",fdiCode:"36",quantity:1,unitFeePaise:125000}
  ]});
  service.recordConsent(patient.id,plan.id,{signerName:"Synthetic Patient",signerRelationship:"Patient",consentMethod:"VERBAL",consentStatement:"Synthetic test consent statement confirming explanation and agreement."});
  const outboxBefore=db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;

  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);

  assert.throws(()=>service.updateStatus(patient.id,plan.id,"ACTIVE"),/synthetic sync writer failure/);
  assert.equal(service.get(patient.id,plan.id).status,"DRAFT");
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='TREATMENT_PLAN_STATUS_UPDATED'").get().count,0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count,outboxBefore);
});
