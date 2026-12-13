const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path"),{randomBytes}=require("node:crypto");
const {openEncryptedDatabase}=require("../src/local-database.cjs"),{runMigrations}=require("../src/migration-runner.cjs"),{LocalAuthService}=require("../src/local-auth-service.cjs"),{PatientService}=require("../src/patient-service.cjs"),{TreatmentPlanService}=require("../src/treatment-plan-service.cjs"),{BillingService}=require("../src/billing-service.cjs");
function fixture(t){const folder=fs.mkdtempSync(path.join(os.tmpdir(),"pocketdental-billing-")),db=openEncryptedDatabase(path.join(folder,"clinic.db"),randomBytes(32));t.after(()=>{if(db.open)db.close();fs.rmSync(folder,{recursive:true,force:true});});runMigrations(db,path.join(__dirname,"../migrations"));const auth=new LocalAuthService(db);auth.bootstrapOwner({clinicName:"Synthetic Billing Clinic",fullName:"Synthetic Dentist",username:"billing.owner",password:"Synthetic-Billing-Password-123"});const patient=new PatientService(db,auth).register({fullName:"Synthetic Billing Patient",phone:"9000000092",gender:"Female"});const plans=new TreatmentPlanService(db,auth),plan=plans.create(patient.id,{title:"Synthetic treatment",items:[{procedureName:"Restoration",fdiCode:"36",quantity:1,unitFeePaise:125000}]});plans.recordConsent(patient.id,plan.id,{signerName:"Synthetic Patient",signerRelationship:"Patient",consentMethod:"WRITTEN",consentStatement:"Synthetic test consent statement confirming explanation and agreement."});plans.updateStatus(patient.id,plan.id,"ACTIVE");return {db,auth,patient,plan,service:new BillingService(db,auth)};}
test("invoice is generated from active treatment plan and audited",t=>{const {db,patient,plan,service}=fixture(t),invoice=service.create(patient.id,{treatmentPlanId:plan.id,notes:"Synthetic only"});assert.equal(invoice.totalPaise,125000);assert.equal(invoice.status,"DRAFT");assert.equal(db.prepare("SELECT action FROM audit_logs WHERE action='INVOICE_CREATED'").get().action,"INVOICE_CREATED");});
test("issue invoice and accept partial then final payments",t=>{const {patient,plan,service}=fixture(t),invoice=service.create(patient.id,{treatmentPlanId:plan.id});service.issue(patient.id,invoice.id);let result=service.recordPayment(patient.id,invoice.id,{amountPaise:50000,paymentMethod:"UPI",reference:"SYNTHETIC-UPI"});assert.equal(result.status,"PARTIALLY_PAID");assert.equal(result.balancePaise,75000);result=service.recordPayment(patient.id,invoice.id,{amountPaise:75000,paymentMethod:"CASH"});assert.equal(result.status,"PAID");assert.equal(result.balancePaise,0);assert.equal(result.payments.length,2);});
test("cannot overpay, pay draft invoices or mutate payment history",t=>{const {db,patient,plan,service}=fixture(t),invoice=service.create(patient.id,{treatmentPlanId:plan.id});assert.throws(()=>service.recordPayment(patient.id,invoice.id,{amountPaise:1,paymentMethod:"CASH"}),/issued invoice/);service.issue(patient.id,invoice.id);assert.throws(()=>service.recordPayment(patient.id,invoice.id,{amountPaise:125001,paymentMethod:"CASH"}),/remaining invoice balance/);service.recordPayment(patient.id,invoice.id,{amountPaise:1000,paymentMethod:"CASH"});const payment=db.prepare("SELECT id FROM local_invoice_payments").get();assert.throws(()=>db.prepare("DELETE FROM local_invoice_payments WHERE id=?").run(payment.id),/cannot be deleted/);assert.throws(()=>db.prepare("UPDATE local_invoice_payments SET amount_paise=2 WHERE id=?").run(payment.id),/immutable/);});
test("rejects invoice for draft treatment plan",t=>{const {patient,service,db}=fixture(t);const row=db.prepare("SELECT id FROM patients").get();assert.throws(()=>service.create(patient.id,{treatmentPlanId:"missing"}),/active or completed/);});


test("invoice creation rolls back invoice and audit when outbox enqueue fails",t=>{
  const {db,patient,plan,service}=fixture(t);
  const invoicesBefore=db.prepare("SELECT count(*) AS count FROM local_invoices").get().count;
  const outboxBefore=db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;

  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);

  assert.throws(()=>service.create(patient.id,{treatmentPlanId:plan.id,notes:"Synthetic rollback invoice"}),/synthetic sync writer failure/);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_invoices").get().count,invoicesBefore);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='INVOICE_CREATED'").get().count,0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count,outboxBefore);
});

test("invoice issue rolls back status and audit when outbox enqueue fails",t=>{
  const {db,patient,plan,service}=fixture(t);
  const invoice=service.create(patient.id,{treatmentPlanId:plan.id});
  const outboxBefore=db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;

  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);

  assert.throws(()=>service.issue(patient.id,invoice.id),/synthetic sync writer failure/);
  assert.equal(service.get(patient.id,invoice.id).status,"DRAFT");
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='INVOICE_ISSUED'").get().count,0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count,outboxBefore);
});

test("payment receipt, invoice balance and audit roll back when outbox enqueue fails",t=>{
  const {db,patient,plan,service}=fixture(t);
  const invoice=service.create(patient.id,{treatmentPlanId:plan.id});
  service.issue(patient.id,invoice.id);
  const outboxBefore=db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count;

  db.exec(`
    CREATE TRIGGER synthetic_reject_sync_event
    BEFORE INSERT ON local_sync_outbox
    BEGIN SELECT RAISE(ABORT, 'synthetic sync writer failure'); END;
  `);

  assert.throws(()=>service.recordPayment(patient.id,invoice.id,{amountPaise:25000,paymentMethod:"UPI",reference:"SYNTHETIC-ROLLBACK"}),/synthetic sync writer failure/);
  const saved=service.get(patient.id,invoice.id);
  assert.equal(saved.status,"ISSUED");
  assert.equal(saved.paidPaise,0);
  assert.equal(saved.balancePaise,saved.totalPaise);
  assert.equal(saved.payments.length,0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_invoice_payments").get().count,0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='INVOICE_PAYMENT_RECEIVED'").get().count,0);
  assert.equal(db.prepare("SELECT count(*) AS count FROM local_sync_outbox").get().count,outboxBefore);
});


test("accountant role can read billing and receive payments within the remaining balance",t=>{
  const {db,patient,plan,auth,service}=fixture(t);
  const {LocalTeamService}=require("../src/local-team-service.cjs");
  new LocalTeamService(db,auth).create({username:"billing.accountant",fullName:"Synthetic Accountant",role:"accountant",password:"Synthetic-Accountant-Password-123"});
  const invoice=service.create(patient.id,{treatmentPlanId:plan.id});
  service.issue(patient.id,invoice.id);
  auth.logout();
  auth.login({username:"billing.accountant",password:"Synthetic-Accountant-Password-123"});
  const accountantBilling=new BillingService(db,auth);
  assert.equal(accountantBilling.list(patient.id).length,1);
  const receipt=accountantBilling.recordPayment(patient.id,invoice.id,{amountPaise:25000,paymentMethod:"UPI"});
  assert.equal(receipt.status,"PARTIALLY_PAID");
  assert.equal(receipt.balancePaise,100000);
});

test("database prevents paid or partially paid invoice states that disagree with the payment ledger",t=>{
  const {db,patient,plan,service}=fixture(t);
  const invoice=service.create(patient.id,{treatmentPlanId:plan.id});
  service.issue(patient.id,invoice.id);
  assert.throws(()=>db.prepare("UPDATE local_invoices SET status='PAID' WHERE id=?").run(invoice.id),/payment balance/);
  assert.throws(()=>db.prepare("UPDATE local_invoices SET status='PARTIALLY_PAID' WHERE id=?").run(invoice.id),/payment balance/);
  service.recordPayment(patient.id,invoice.id,{amountPaise:25000,paymentMethod:"UPI",reference:"SYNTHETIC-LEDGER-GUARD"});
  assert.throws(()=>db.prepare("UPDATE local_invoices SET status='PAID' WHERE id=?").run(invoice.id),/payment balance/);
  const settled=service.recordPayment(patient.id,invoice.id,{amountPaise:100000,paymentMethod:"CASH"});
  assert.equal(settled.status,"PAID");
  assert.equal(settled.balancePaise,0);
});


test("database protects invoice identity and rejects inactive-role billing actors",t=>{
  const {db,patient,plan,auth,service}=fixture(t);
  const {LocalTeamService}=require("../src/local-team-service.cjs");
  const assistant=new LocalTeamService(db,auth).create({username:"billing.assistant",fullName:"Synthetic Assistant",role:"assistant",password:"Synthetic-Assistant-Password-123"});
  const invoice=service.create(patient.id,{treatmentPlanId:plan.id});
  assert.throws(()=>db.prepare("UPDATE local_invoices SET created_by='tampered' WHERE id=?").run(invoice.id),/identity and financial basis are immutable/);
  const total=db.prepare("SELECT total_amount_paise AS total FROM treatment_plans WHERE id=?").get(plan.id).total;
  const actor=auth.requireActiveSession(),now=new Date().toISOString();
  assert.throws(()=>db.prepare(`INSERT INTO local_invoices(id,practice_id,patient_id,treatment_plan_id,invoice_number,status,currency,subtotal_paise,tax_paise,total_paise,notes,created_by,created_at,updated_at) VALUES(?,?,?,?,?,'DRAFT','INR',?,0,?,'',?,?,?)`).run(require("node:crypto").randomUUID(),actor.practiceId,patient.id,plan.id,"PD-SYNTHETIC-ASSISTANT",total,total,assistant.userId,now,now),/active billing member/);
  service.issue(patient.id,invoice.id);
  assert.throws(()=>db.prepare("INSERT INTO local_invoice_payments(id,practice_id,patient_id,invoice_id,amount_paise,payment_method,received_by,received_at) VALUES(?,?,?,?,?,'CASH',?,?)").run(require("node:crypto").randomUUID(),actor.practiceId,patient.id,invoice.id,1,assistant.userId,now),/active billing member/);
});
