const {randomUUID}=require("node:crypto");
const {enqueueSyncEventInTransaction}=require("./local-sync-event-writer.cjs");
const READ_ROLES=new Set(["owner","admin","dentist","assistant","receptionist","accountant"]);
const WRITE_ROLES=new Set(["owner","admin","dentist","receptionist","accountant"]);
class BillingService {
  constructor(db,authService){this.db=db;this.authService=authService;}
  scope(patientId,write=false){
    const actor=this.authService.requireActiveSession();
    if(!(write?WRITE_ROLES:READ_ROLES).has(actor.role)) throw new Error("Your clinic role cannot access billing.");
    const patient=this.db.prepare("SELECT id FROM patients WHERE id=? AND practice_id=? AND active=1 AND archived_at IS NULL").get(patientId,actor.practiceId);
    if(!patient) throw new Error("Patient not found in the active clinic.");
    return {actor,patient};
  }
  list(patientId){
    const {actor,patient}=this.scope(patientId);
    return this.db.prepare(`SELECT i.id,i.invoice_number AS invoiceNumber,i.status,i.subtotal_paise AS subtotalPaise,i.tax_paise AS taxPaise,i.total_paise AS totalPaise,i.notes,i.created_at AS createdAt,
      COALESCE((SELECT SUM(p.amount_paise) FROM local_invoice_payments p WHERE p.invoice_id=i.id),0) AS paidPaise
      FROM local_invoices i WHERE i.practice_id=? AND i.patient_id=? ORDER BY i.created_at DESC LIMIT 100`).all(actor.practiceId,patient.id);
  }
  create(patientId,input){
    const {actor,patient}=this.scope(patientId,true);
    const plan=this.db.prepare("SELECT id,title,status,total_amount_paise AS total FROM treatment_plans WHERE id=? AND practice_id=? AND patient_id=?").get(String(input&&input.treatmentPlanId||""),actor.practiceId,patient.id);
    if(!plan||!["ACTIVE","COMPLETED"].includes(plan.status)) throw new Error("Choose an active or completed treatment plan.");
    const notes=String(input&&input.notes||"").trim();
    if(notes.length>2000||!Number.isSafeInteger(plan.total)||plan.total<0) throw new Error("Invalid invoice details.");
    const count=this.db.prepare("SELECT COUNT(*) AS n FROM local_invoices WHERE practice_id=?").get(actor.practiceId).n+1;
    const invoiceNumber="PD-"+new Date().toISOString().slice(0,10).replaceAll("-","")+"-"+String(count).padStart(4,"0");
    const id=randomUUID(),now=new Date().toISOString();
    this.db.transaction(()=>{
      this.db.prepare(`INSERT INTO local_invoices(id,practice_id,patient_id,treatment_plan_id,invoice_number,status,subtotal_paise,tax_paise,total_paise,notes,created_by,created_at,updated_at)
        VALUES(?,?,?,?,?,'DRAFT',?,0,?,?,?, ?,?)`).run(id,actor.practiceId,patient.id,plan.id,invoiceNumber,plan.total,plan.total,notes,actor.userId,now,now);
      this.db.prepare("INSERT INTO audit_logs(id,practice_id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,'INVOICE_CREATED','patient',?,?,?)")
        .run(randomUUID(),actor.practiceId,actor.userId,patient.id,JSON.stringify({invoiceId:id,invoiceNumber,totalPaise:plan.total}),now);
      enqueueSyncEventInTransaction(this.db, actor, {
        aggregateType: "INVOICE", aggregateId: id, eventType: "INVOICE_CREATED", createdAt: now,
        payload: { invoiceId: id, patientId: patient.id, treatmentPlanId: plan.id, invoiceNumber,
          status: "DRAFT", subtotalPaise: plan.total, taxPaise: 0, totalPaise: plan.total,
          notes, createdAt: now, createdBy: actor.userId }
      });
    }).immediate();
    return this.get(patient.id,id);
  }
  get(patientId,invoiceId){
    const {actor,patient}=this.scope(patientId);
    const invoice=this.db.prepare(`SELECT id,invoice_number AS invoiceNumber,status,subtotal_paise AS subtotalPaise,tax_paise AS taxPaise,total_paise AS totalPaise,notes,created_at AS createdAt FROM local_invoices WHERE id=? AND practice_id=? AND patient_id=?`).get(invoiceId,actor.practiceId,patient.id);
    if(!invoice) throw new Error("Invoice not found.");
    invoice.payments=this.db.prepare(`SELECT id,amount_paise AS amountPaise,payment_method AS paymentMethod,reference,notes,received_at AS receivedAt FROM local_invoice_payments WHERE invoice_id=? ORDER BY received_at`).all(invoice.id);
    invoice.paidPaise=invoice.payments.reduce((sum,p)=>sum+p.amountPaise,0);
    invoice.balancePaise=invoice.totalPaise-invoice.paidPaise;
    return invoice;
  }
  issue(patientId,invoiceId){
    const {actor,patient}=this.scope(patientId,true);
    const row=this.db.prepare("SELECT status FROM local_invoices WHERE id=? AND practice_id=? AND patient_id=?").get(invoiceId,actor.practiceId,patient.id);
    if(!row||row.status!=="DRAFT") throw new Error("Only a draft invoice can be issued.");
    const now=new Date().toISOString();
    this.db.transaction(()=>{
      this.db.prepare("UPDATE local_invoices SET status='ISSUED',updated_at=? WHERE id=?").run(now,invoiceId);
      this.db.prepare("INSERT INTO audit_logs(id,practice_id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,'INVOICE_ISSUED','patient',?,?,?)")
        .run(randomUUID(),actor.practiceId,actor.userId,patient.id,JSON.stringify({invoiceId}),now);
      enqueueSyncEventInTransaction(this.db, actor, {
        aggregateType: "INVOICE", aggregateId: invoiceId, eventType: "INVOICE_ISSUED", createdAt: now,
        payload: { invoiceId, patientId: patient.id, status: "ISSUED", issuedAt: now, issuedBy: actor.userId }
      });
    }).immediate();
    return this.get(patient.id,invoiceId);
  }
  recordPayment(patientId,invoiceId,input){
    const {actor,patient}=this.scope(patientId,true);
    const amountPaise=Number(input&&input.amountPaise),method=String(input&&input.paymentMethod||"").toUpperCase();
    const reference=String(input&&input.reference||"").trim(),notes=String(input&&input.notes||"").trim();
    if(!Number.isSafeInteger(amountPaise)||amountPaise<1||amountPaise>100000000000||!["CASH","UPI","CARD","BANK_TRANSFER","OTHER"].includes(method)||reference.length>160||notes.length>1000) throw new Error("Enter a valid payment amount and method.");
    const id=randomUUID(),now=new Date().toISOString();
    this.db.transaction(()=>{
      const invoice=this.db.prepare(`SELECT i.id,i.status,i.total_paise AS total,
        COALESCE((SELECT SUM(p.amount_paise) FROM local_invoice_payments p WHERE p.invoice_id=i.id),0) AS paid
        FROM local_invoices i WHERE i.id=? AND i.practice_id=? AND i.patient_id=?`).get(invoiceId,actor.practiceId,patient.id);
      if(!invoice) throw new Error("Invoice not found for this patient.");
      if(!["ISSUED","PARTIALLY_PAID"].includes(invoice.status)) throw new Error("Only an issued invoice with a balance can receive payment.");
      if(!Number.isSafeInteger(invoice.total)||amountPaise>invoice.total-invoice.paid) throw new Error("Payment exceeds the remaining invoice balance.");
      this.db.prepare("INSERT INTO local_invoice_payments(id,practice_id,patient_id,invoice_id,amount_paise,payment_method,reference,notes,received_by,received_at) VALUES(?,?,?,?,?,?,?,?,?,?)")
        .run(id,actor.practiceId,patient.id,invoiceId,amountPaise,method,reference,notes,actor.userId,now);
      const totals=this.db.prepare("SELECT total_paise AS total,(SELECT SUM(amount_paise) FROM local_invoice_payments WHERE invoice_id=?) AS paid FROM local_invoices WHERE id=?").get(invoiceId,invoiceId);
      const status=totals&&totals.paid>=totals.total?"PAID":"PARTIALLY_PAID";
      this.db.prepare("UPDATE local_invoices SET status=?,updated_at=? WHERE id=?").run(status,now,invoiceId);
      this.db.prepare("INSERT INTO audit_logs(id,practice_id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,'INVOICE_PAYMENT_RECEIVED','patient',?,?,?)")
        .run(randomUUID(),actor.practiceId,actor.userId,patient.id,JSON.stringify({invoiceId,paymentId:id,amountPaise,method}),now);
      enqueueSyncEventInTransaction(this.db, actor, {
        aggregateType: "PAYMENT", aggregateId: id, eventType: "INVOICE_PAYMENT_RECEIVED", createdAt: now,
        payload: { paymentId: id, invoiceId, patientId: patient.id, amountPaise,
          paymentMethod: method, reference: reference || null, notes: notes || null,
          invoiceStatus: status, receivedAt: now, receivedBy: actor.userId }
      });
    }).immediate();
    return this.get(patient.id,invoiceId);
  }
}
module.exports={BillingService};
