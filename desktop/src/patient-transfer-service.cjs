const { randomBytes, createCipheriv, createDecipheriv, scryptSync, randomUUID } = require("node:crypto");
const FORMAT="POCKETDENTAL_PATIENT_EXPORT";
const AAD=Buffer.from("POCKETDENTAL_PATIENT_EXPORT_v1");
const MAX_FILE_BYTES=25*1024*1024;
const MAX_PATIENTS=5000;
function derive(passphrase,salt){return scryptSync(passphrase,salt,32,{N:16384,r:8,p:1,maxmem:64*1024*1024});}
class PatientTransferService{
 constructor(db,auth,patients){this.db=db;this.auth=auth;this.patients=patients;}
 actor(){const actor=this.auth.requireActiveSession();if(!["owner","admin"].includes(actor.role))throw new Error("Only the clinic owner or an administrator can import or export patient records.");return actor;}
 exportEncrypted(passphrase){
  const actor=this.actor();if(typeof passphrase!=="string"||passphrase.length<12||passphrase.length>128)throw new Error("Use an export passphrase of 12 to 128 characters.");
  const rows=this.db.prepare(`SELECT patient_code AS patientCode,full_name AS fullName,phone,date_of_birth AS dateOfBirth,gender,address,emergency_contact AS emergencyContact,phone_relation_label AS phoneRelationLabel,medical_alerts_json AS medicalAlertsJson,whatsapp_opt_out AS whatsappOptOut,b.name AS branchName,p.created_at AS createdAt FROM patients p LEFT JOIN branches b ON b.id=p.branch_id WHERE p.practice_id=? AND p.active=1 AND p.archived_at IS NULL ORDER BY p.created_at,p.patient_code`).all(actor.practiceId);
  if(rows.length>MAX_PATIENTS)throw new Error("This export exceeds the 5,000-patient safety limit. Export smaller groups by branch.");
  const payload={format:FORMAT,version:1,exportedAt:new Date().toISOString(),patients:rows.map(row=>({...row,medicalAlerts:JSON.parse(row.medicalAlertsJson||"[]"),whatsappOptOut:Boolean(row.whatsappOptOut)}))};
  const salt=randomBytes(16),iv=randomBytes(12),key=derive(passphrase,salt),cipher=createCipheriv("aes-256-gcm",key,iv);
  cipher.setAAD(AAD);const ciphertext=Buffer.concat([cipher.update(Buffer.from(JSON.stringify(payload),"utf8")),cipher.final()]);
  return {file:Buffer.from(JSON.stringify({format:FORMAT,version:1,kdf:"scrypt-16384",salt:salt.toString("base64"),iv:iv.toString("base64"),tag:cipher.getAuthTag().toString("base64"),ciphertext:ciphertext.toString("base64")}),"utf8"),count:rows.length};
 }
 importEncrypted(file,passphrase){
  const actor=this.actor();if(typeof passphrase!=="string"||passphrase.length<12||passphrase.length>128)throw new Error("Use an import passphrase of 12 to 128 characters.");
  const buffer=Buffer.isBuffer(file)?file:Buffer.from(file||"");if(!buffer.length||buffer.length>MAX_FILE_BYTES)throw new Error("The patient import file is empty or exceeds the 25 MB limit.");
  let envelope;try{envelope=JSON.parse(buffer.toString("utf8"));}catch{throw new Error("This is not a valid POCKETDENTAL patient export file.");}
  if(envelope.format!==FORMAT||envelope.version!==1||envelope.kdf!=="scrypt-16384")throw new Error("Unsupported patient export format.");
  let payload;try{const salt=Buffer.from(envelope.salt,"base64"),iv=Buffer.from(envelope.iv,"base64"),tag=Buffer.from(envelope.tag,"base64"),ciphertext=Buffer.from(envelope.ciphertext,"base64");if(salt.length!==16||iv.length!==12||tag.length!==16||!ciphertext.length)throw new Error("invalid envelope");const decipher=createDecipheriv("aes-256-gcm",derive(passphrase,salt),iv);decipher.setAAD(AAD);decipher.setAuthTag(tag);payload=JSON.parse(Buffer.concat([decipher.update(ciphertext),decipher.final()]).toString("utf8"));}catch{throw new Error("Could not decrypt this patient export. Check the passphrase and file integrity.");}
  if(payload.format!==FORMAT||payload.version!==1||!Array.isArray(payload.patients)||payload.patients.length>MAX_PATIENTS)throw new Error("The decrypted patient export has an invalid structure or exceeds 5,000 records.");
  const branches=this.db.prepare("SELECT id,name FROM branches WHERE practice_id=? AND is_active=1").all(actor.practiceId);
  const defaultBranch=branches[0];if(!defaultBranch&&payload.patients.length)throw new Error("Create an active clinic branch before importing patients.");
  const branchByName=new Map(branches.map(branch=>[String(branch.name).trim().toLowerCase(),branch.id]));
  const imported=this.db.transaction(()=>{
   const results=[];
   for(const row of payload.patients){
    if(!row||typeof row!=="object"||Array.isArray(row))throw new Error("The patient export contains an invalid record.");
    const mappedBranch=branchByName.get(String(row.branchName||"").trim().toLowerCase())||defaultBranch.id;
    results.push(this.patients.register({fullName:row.fullName,phone:row.phone,dateOfBirth:row.dateOfBirth||undefined,gender:row.gender,address:row.address||"",emergencyContact:row.emergencyContact||"",phoneRelationLabel:row.phoneRelationLabel||"Self",medicalAlerts:Array.isArray(row.medicalAlerts)?row.medicalAlerts:[],whatsappOptOut:Boolean(row.whatsappOptOut),branchId:mappedBranch}));
   }
   this.db.prepare("INSERT INTO audit_logs(id,practice_id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,'PATIENT_IMPORT_COMPLETED','practice',?,?,?)").run(randomUUID(),actor.practiceId,actor.userId,actor.practiceId,JSON.stringify({importedCount:results.length,sourceExportedAt:payload.exportedAt||null}),new Date().toISOString());
   return results;
  }).immediate();
  return {importedCount:imported.length,patients:imported.map(row=>({id:row.id,patientCode:row.patientCode,fullName:row.fullName}))};
 }
}
module.exports={PatientTransferService,MAX_FILE_BYTES,MAX_PATIENTS};
