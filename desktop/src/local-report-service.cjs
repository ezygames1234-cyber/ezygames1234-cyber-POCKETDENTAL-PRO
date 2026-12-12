const REPORT_ROLES=new Set(["owner","admin","dentist","accountant"]);
function validDay(value){const day=String(value||"");if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;const d=new Date(day+"T00:00:00.000Z");return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===day;}
function indiaToday(){return new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});}
function indiaBoundary(day){return new Date(day+"T00:00:00+05:30").toISOString();}

function csvCell(value){let text=String(value??"");if(typeof value==="string"&&/^[\s]*[=+\-@]/.test(text))text="'"+text;return /[",\r\n]/.test(text)?'"'+text.replace(/"/g,'""')+'"':text;}
function inrFromPaise(value){return (Number(value||0)/100).toFixed(2);}
function reportCsv(report){
 const rows=[["POCKETDENTAL PRO — Offline Clinic Report"],["From",report.from],["To",report.to],["Generated at",report.generatedAt],[],["Metric","Value"],["Active patients",report.patients.total],["New patients in range",report.patients.newInRange],["Invoices issued",report.invoices.issuedCount],["Billed in range (INR)",inrFromPaise(report.invoices.billedPaise)],["Collected in range (INR)",inrFromPaise(report.collected.totalPaise)],["Outstanding balance (INR)",inrFromPaise(report.invoices.outstandingPaise)],["Payment count",report.collected.paymentCount],["Inventory items",report.inventory.itemCount],["Low-stock items",report.inventory.lowStockCount],[],["Appointments by status","Count"],...report.appointments.map(x=>[x.status,x.count]),[],["Laboratory orders","Count","Fee (INR)"],...report.labOrders.map(x=>[x.status,x.count,inrFromPaise(x.feePaise)]),[],["Treatment plans","Count","Total (INR)"],...report.treatmentPlans.map(x=>[x.status,x.count,inrFromPaise(x.totalPaise)]),[],["Daily collections","Payments","Amount (INR)"],...report.revenueByDay.map(x=>[x.day,x.payments,inrFromPaise(x.amountPaise)]),[],["Low stock item","Unit","Current quantity (milli)","Reorder level (milli)"],...report.inventory.lowStockItems.map(x=>[x.itemName,x.unit,x.currentQuantityMilli,x.reorderLevelMilli])];
 return "\uFEFF"+rows.map(row=>row.map(csvCell).join(",")).join("\r\n")+"\r\n";
}

class LocalReportService{
 constructor(db,auth){this.db=db;this.auth=auth;}
 toCsv(report){const object=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);const valid=object(report)&&validDay(report.from)&&validDay(report.to)&&report.from<=report.to&&object(report.patients)&&object(report.invoices)&&object(report.collected)&&object(report.inventory)&&Array.isArray(report.appointments)&&Array.isArray(report.labOrders)&&Array.isArray(report.treatmentPlans)&&Array.isArray(report.revenueByDay)&&Array.isArray(report.inventory.lowStockItems);if(!valid)throw new Error("A valid local report is required for export.");return reportCsv(report);}
 dashboard(input={}){
  const actor=this.auth.requireActiveSession();if(!REPORT_ROLES.has(actor.role))throw new Error("Your clinic role cannot view financial and clinical reports.");
  const today=indiaToday(),from=String(input.from||new Date(Date.now()-29*86400000).toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"})),to=String(input.to||today);
  if(!validDay(from)||!validDay(to)||from>to||Date.parse(to+"T00:00:00Z")-Date.parse(from+"T00:00:00Z")>366*86400000)throw new Error("Choose a valid report date range of no more than 367 days.");
  const practice=actor.practiceId,start=indiaBoundary(from),end=new Date(Date.parse(indiaBoundary(to))+86400000).toISOString();
  const scalar=(sql,...args)=>this.db.prepare(sql).get(...args);
  const patients=scalar("SELECT COUNT(*) AS total, SUM(CASE WHEN created_at>=? AND created_at<? THEN 1 ELSE 0 END) AS newInRange FROM patients WHERE practice_id=? AND active=1 AND archived_at IS NULL",start,end,practice);
  const appointments=this.db.prepare("SELECT status,COUNT(*) AS count FROM appointments WHERE practice_id=? AND starts_at>=? AND starts_at<? GROUP BY status ORDER BY status").all(practice,start,end);
  const invoices=scalar("SELECT COALESCE(SUM(CASE WHEN status NOT IN ('DRAFT','CANCELLED') AND created_at>=? AND created_at<? THEN total_paise ELSE 0 END),0) AS billedPaise,COALESCE(SUM(CASE WHEN status IN ('ISSUED','PARTIALLY_PAID') THEN total_paise-(SELECT COALESCE(SUM(p.amount_paise),0) FROM local_invoice_payments p WHERE p.invoice_id=local_invoices.id) ELSE 0 END),0) AS outstandingPaise,COUNT(CASE WHEN status NOT IN ('DRAFT','CANCELLED') AND created_at>=? AND created_at<? THEN 1 END) AS issuedCount FROM local_invoices WHERE practice_id=?",start,end,start,end,practice);
  const collected=scalar("SELECT COALESCE(SUM(amount_paise),0) AS totalPaise,COUNT(*) AS paymentCount FROM local_invoice_payments WHERE practice_id=? AND received_at>=? AND received_at<?",practice,start,end);
  const revenueByDay=this.db.prepare("SELECT date(received_at, '+5 hours', '+30 minutes') AS day,SUM(amount_paise) AS amountPaise,COUNT(*) AS payments FROM local_invoice_payments WHERE practice_id=? AND received_at>=? AND received_at<? GROUP BY date(received_at, '+5 hours', '+30 minutes') ORDER BY day").all(practice,start,end);
  const treatmentPlans=this.db.prepare("SELECT status,COUNT(*) AS count,COALESCE(SUM(total_amount_paise),0) AS totalPaise FROM treatment_plans WHERE practice_id=? AND created_at>=? AND created_at<? GROUP BY status ORDER BY status").all(practice,start,end);
  const labOrders=this.db.prepare("SELECT status,COUNT(*) AS count,COALESCE(SUM(fee_paise),0) AS feePaise FROM local_lab_orders WHERE practice_id=? AND created_at>=? AND created_at<? GROUP BY status ORDER BY status").all(practice,start,end);
  const inventory=this.db.prepare("SELECT COUNT(*) AS itemCount,COALESCE(SUM(CASE WHEN current_quantity_milli<=reorder_level_milli THEN 1 ELSE 0 END),0) AS lowStockCount FROM local_inventory_items WHERE practice_id=? AND active=1").get(practice);
  const lowStockItems=this.db.prepare("SELECT item_name AS itemName,unit,current_quantity_milli AS currentQuantityMilli,reorder_level_milli AS reorderLevelMilli FROM local_inventory_items WHERE practice_id=? AND active=1 AND current_quantity_milli<=reorder_level_milli ORDER BY item_name LIMIT 50").all(practice);
  return {from,to,generatedAt:new Date().toISOString(),patients:{total:patients.total||0,newInRange:patients.newInRange||0},appointments,invoices:{...invoices},collected:{totalPaise:collected.totalPaise||0,paymentCount:collected.paymentCount||0},revenueByDay,treatmentPlans,labOrders,inventory:{...inventory,lowStockItems}};
 }
}
module.exports={LocalReportService,validReportDay:validDay,reportCsv};
