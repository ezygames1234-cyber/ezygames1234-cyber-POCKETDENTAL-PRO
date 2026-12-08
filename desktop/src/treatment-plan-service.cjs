const { randomUUID } = require("node:crypto");
const { enqueueSyncEventInTransaction } = require("./local-sync-event-writer.cjs");

const READ_ROLES = new Set(["owner","admin","dentist","assistant"]);
const WRITE_ROLES = new Set(["owner","admin","dentist"]);
const ADULT_FDI = new Set(Array.from({length:4},(_,q)=>Array.from({length:8},(_,i)=>String((q+1)*10+i+1))).flat());
const PRIMARY_FDI = new Set(["51","52","53","54","55","61","62","63","64","65","71","72","73","74","75","81","82","83","84","85"]);

class TreatmentPlanService {
  constructor(db, authService) { this.db=db; this.authService=authService; }

  requirePatient(patientId, roles=READ_ROLES) {
    const actor=this.authService.requireActiveSession();
    if(!roles.has(actor.role)) throw new Error("Your clinic role cannot access treatment plans.");
    const patient=this.db.prepare("SELECT id FROM patients WHERE id=? AND practice_id=? AND active=1 AND archived_at IS NULL LIMIT 1").get(patientId,actor.practiceId);
    if(!patient) throw new Error("Patient not found in the active clinic.");
    return {actor,patient};
  }

  list(patientId) {
    const {actor,patient}=this.requirePatient(patientId);
    return this.db.prepare(`SELECT p.id,p.title,p.status,p.currency,p.total_amount_paise AS totalAmountPaise,
      p.notes,p.created_at AS createdAt,p.updated_at AS updatedAt,u.full_name AS createdByName,
      (SELECT count(*) FROM treatment_plan_items i WHERE i.plan_id=p.id) AS itemCount
      FROM treatment_plans p JOIN local_users u ON u.id=p.created_by
      WHERE p.practice_id=? AND p.patient_id=? ORDER BY p.created_at DESC LIMIT 100`).all(actor.practiceId,patient.id);
  }

  get(patientId,planId) {
    const {actor,patient}=this.requirePatient(patientId);
    const plan=this.db.prepare(`SELECT id,title,status,currency,total_amount_paise AS totalAmountPaise,notes,
      created_at AS createdAt,updated_at AS updatedAt FROM treatment_plans
      WHERE id=? AND practice_id=? AND patient_id=?`).get(String(planId||""),actor.practiceId,patient.id);
    if(!plan) throw new Error("Treatment plan not found for this patient.");
    const items=this.db.prepare(`SELECT id,fdi_code AS fdiCode,procedure_name AS procedureName,
      quantity,unit_fee_paise AS unitFeePaise,total_fee_paise AS totalFeePaise,created_at AS createdAt
      FROM treatment_plan_items WHERE plan_id=? AND practice_id=? AND patient_id=? ORDER BY created_at,id`)
      .all(plan.id,actor.practiceId,patient.id);
    return {...plan,items};
  }

  create(patientId,input) {
    const {actor,patient}=this.requirePatient(patientId,WRITE_ROLES);
    const title=String(input&&input.title||"").trim();
    const notes=String(input&&input.notes||"").trim();
    const items=Array.isArray(input&&input.items)?input.items:[];
    if(title.length<2||title.length>160||notes.length>2000||items.length<1||items.length>50) throw new Error("Enter a valid treatment plan title, notes and 1–50 items.");
    let totalAmountPaise=0;
    const normalized=items.map(item=>{
      const procedureName=String(item&&item.procedureName||"").trim();
      const fdiCode=String(item&&item.fdiCode||"").trim()||null;
      const quantity=Number(item&&item.quantity);
      const unitFeePaise=Number(item&&item.unitFeePaise);
      if(procedureName.length<2||procedureName.length>160||!Number.isInteger(quantity)||quantity<1||quantity>50||
        !Number.isSafeInteger(unitFeePaise)||unitFeePaise<0||unitFeePaise>1000000000||
        (fdiCode&&!ADULT_FDI.has(fdiCode)&&!PRIMARY_FDI.has(fdiCode))) throw new Error("Check each treatment item, FDI tooth, quantity and fee.");
      const totalFeePaise=quantity*unitFeePaise;
      if(!Number.isSafeInteger(totalFeePaise)||totalFeePaise>50000000000) throw new Error("Treatment item total is too large.");
      totalAmountPaise+=totalFeePaise;
      return {procedureName,fdiCode,quantity,unitFeePaise,totalFeePaise};
    });
    if(!Number.isSafeInteger(totalAmountPaise)||totalAmountPaise>100000000000) throw new Error("Treatment plan total is too large.");
    const id=randomUUID(),now=new Date().toISOString(),auditId=randomUUID();
    const insert=this.db.transaction(()=>{
      this.db.prepare(`INSERT INTO treatment_plans(id,practice_id,patient_id,title,status,currency,total_amount_paise,notes,created_by,created_at,updated_at)
        VALUES(?,?,?,?,'DRAFT','INR',?,?,?,?,?)`).run(id,actor.practiceId,patient.id,title,totalAmountPaise,notes,actor.userId,now,now);
      const insertItem=this.db.prepare(`INSERT INTO treatment_plan_items(id,practice_id,patient_id,plan_id,fdi_code,procedure_name,quantity,unit_fee_paise,total_fee_paise,created_at)
        VALUES(?,?,?,?,?,?,?,?,?,?)`);
      for(const item of normalized) insertItem.run(randomUUID(),actor.practiceId,patient.id,id,item.fdiCode,item.procedureName,item.quantity,item.unitFeePaise,item.totalFeePaise,now);
      this.db.prepare(`INSERT INTO audit_logs(id,practice_id,actor_user_id,action,entity_type,entity_id,details_json,created_at)
        VALUES(?,?,?,'TREATMENT_PLAN_CREATED','patient',?,?,?)`).run(auditId,actor.practiceId,actor.userId,patient.id,JSON.stringify({planId:id,totalAmountPaise,itemCount:normalized.length}),now);
      enqueueSyncEventInTransaction(this.db, actor, {
        aggregateType: "TREATMENT_PLAN", aggregateId: id, eventType: "TREATMENT_PLAN_CREATED", createdAt: now,
        payload: { planId: id, patientId: patient.id, title, status: "DRAFT", currency: "INR",
          totalAmountPaise, notes, items: normalized, createdAt: now, createdBy: actor.userId }
      });
    });
    insert.immediate();
    return this.get(patient.id,id);
  }

  updateStatus(patientId,planId,status) {
    const {actor,patient}=this.requirePatient(patientId,WRITE_ROLES);
    const next=String(status||"").trim().toUpperCase();
    if(!["ACTIVE","COMPLETED","CANCELLED"].includes(next)) throw new Error("Choose a valid treatment plan status.");
    const plan=this.db.prepare("SELECT id,status FROM treatment_plans WHERE id=? AND practice_id=? AND patient_id=?").get(String(planId||""),actor.practiceId,patient.id);
    if(!plan) throw new Error("Treatment plan not found for this patient.");
    const allowed={DRAFT:["ACTIVE","CANCELLED"],ACTIVE:["COMPLETED","CANCELLED"]};
    if(!(allowed[plan.status]||[]).includes(next)) throw new Error("This treatment plan status transition is not allowed.");
    const now=new Date().toISOString(),auditId=randomUUID();
    const update=this.db.transaction(()=>{
      this.db.prepare("UPDATE treatment_plans SET status=?,updated_at=? WHERE id=? AND practice_id=? AND patient_id=?")
        .run(next,now,plan.id,actor.practiceId,patient.id);
      this.db.prepare(`INSERT INTO audit_logs(id,practice_id,actor_user_id,action,entity_type,entity_id,details_json,created_at)
        VALUES(?,?,?,'TREATMENT_PLAN_STATUS_UPDATED','patient',?,?,?)`).run(auditId,actor.practiceId,actor.userId,patient.id,JSON.stringify({planId:plan.id,status:next}),now);
      enqueueSyncEventInTransaction(this.db, actor, {
        aggregateType: "TREATMENT_PLAN", aggregateId: plan.id, eventType: "TREATMENT_PLAN_STATUS_UPDATED", createdAt: now,
        payload: { planId: plan.id, patientId: patient.id, status: next, updatedAt: now, updatedBy: actor.userId }
      });
    });
    update.immediate();
    return this.get(patient.id,plan.id);
  }
}

module.exports={TreatmentPlanService};
