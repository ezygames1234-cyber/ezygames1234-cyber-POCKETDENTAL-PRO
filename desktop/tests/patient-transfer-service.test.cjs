const test=require("node:test");const assert=require("node:assert/strict");const fs=require("node:fs");const os=require("node:os");const path=require("node:path");const {randomBytes,createDecipheriv,createCipheriv,scryptSync}=require("node:crypto");const {openEncryptedDatabase}=require("../src/local-database.cjs");const {runMigrations}=require("../src/migration-runner.cjs");const {LocalAuthService}=require("../src/local-auth-service.cjs");const {PatientService}=require("../src/patient-service.cjs");const {PatientTransferService}=require("../src/patient-transfer-service.cjs");const {LocalTeamService}=require("../src/local-team-service.cjs");
function fixture(t,clinic,username){const folder=fs.mkdtempSync(path.join(os.tmpdir(),"pocketdental-transfer-"));const db=openEncryptedDatabase(path.join(folder,"clinic.db"),randomBytes(32));t.after(()=>{if(db.open)db.close();fs.rmSync(folder,{recursive:true,force:true});});runMigrations(db,path.join(__dirname,"../migrations"));const auth=new LocalAuthService(db);auth.bootstrapOwner({clinicName:clinic,fullName:"Synthetic Owner",username,password:"Synthetic-Transfer-Password-123"});const patients=new PatientService(db,auth);return{db,auth,patients,transfer:new PatientTransferService(db,auth,patients)};}
const passphrase="Synthetic-Export-Passphrase-2026";
test("encrypted patient export imports demographics into another clinic without exposing plaintext",t=>{const source=fixture(t,"Source Synthetic Clinic","source.owner");const branch=source.patients.listBranches()[0];source.patients.register({fullName:"Encrypted Transfer Patient",phone:"9000000071",gender:"Female",dateOfBirth:"1992-03-04",address:"Synthetic Address",emergencyContact:"9000000072",phoneRelationLabel:"Spouse",medicalAlerts:["Latex allergy"],whatsappOptOut:true,branchId:branch.id});const exported=source.transfer.exportEncrypted(passphrase);assert.equal(exported.count,1);assert.match(exported.fileSha256,/^[a-f0-9]{64}$/);assert.equal(exported.fileSha256,require("node:crypto").createHash("sha256").update(exported.file).digest("hex"));assert.equal(exported.file.includes(Buffer.from("Encrypted Transfer Patient")),false);assert.equal(source.db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='PATIENT_EXPORT_COMPLETED' AND actor_user_id=?").get(source.auth.session.userId).count,0);source.transfer.recordExportCompleted(exported);assert.equal(source.db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='PATIENT_EXPORT_COMPLETED' AND actor_user_id=?").get(source.auth.session.userId).count,1);const target=fixture(t,"Target Synthetic Clinic","target.owner");const imported=target.transfer.importEncrypted(exported.file,passphrase);assert.equal(imported.importedCount,1);const row=target.patients.list()[0];assert.equal(row.fullName,"Encrypted Transfer Patient");assert.equal(row.dateOfBirth,"1992-03-04");assert.deepEqual(row.medicalAlerts,["Latex allergy"]);assert.equal(row.whatsappOptOut,true);assert.equal(row.branchName,"Main Branch");const importAudit=target.db.prepare("SELECT details_json FROM audit_logs WHERE action='PATIENT_IMPORT_COMPLETED'").get();assert.equal(target.db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='PATIENT_IMPORT_COMPLETED'").get().count,1);const importDetails=JSON.parse(importAudit.details_json);assert.equal(importDetails.importedCount,1);assert.equal(importDetails.sourceFileSha256,require("node:crypto").createHash("sha256").update(exported.file).digest("hex"));assert.equal(importDetails.formatVersion,1);});
test("patient transfer rejects wrong passphrases, invalid format and oversized files",t=>{const source=fixture(t,"Source Synthetic Clinic","source.owner");source.patients.register({fullName:"Transfer Fixture",phone:"9000000073",gender:"Male"});const exported=source.transfer.exportEncrypted(passphrase);const target=fixture(t,"Target Synthetic Clinic","target.owner");assert.throws(()=>target.transfer.importEncrypted(exported.file,"Wrong-Passphrase-2026"),/Could not decrypt/);assert.throws(()=>target.transfer.importEncrypted(Buffer.from("{bad json"),passphrase),/not a valid/);assert.throws(()=>target.transfer.importEncrypted(Buffer.alloc(25*1024*1024+1),passphrase),/25 MB/);});
test("patient import is atomic when a duplicate patient is encountered",t=>{const source=fixture(t,"Source Synthetic Clinic","source.owner");source.patients.register({fullName:"Duplicate Transfer Patient",phone:"9000000074",gender:"Female"});const exported=source.transfer.exportEncrypted(passphrase);const target=fixture(t,"Target Synthetic Clinic","target.owner");target.patients.register({fullName:"Duplicate Transfer Patient",phone:"9000000074",gender:"Female"});assert.throws(()=>target.transfer.importEncrypted(exported.file,passphrase),/already registered/);assert.equal(target.patients.list().length,1);assert.equal(target.db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='PATIENT_IMPORT_COMPLETED'").get().count,0);});
test("patient export and import are restricted to clinic owner and admin",t=>{const f=fixture(t,"Role Synthetic Clinic","role.owner");const team=new LocalTeamService(f.db,f.auth);team.create({username:"role.dentist",fullName:"Synthetic Dentist",role:"dentist",password:"Synthetic-Dentist-Password-2026"});f.auth.logout();f.auth.login({username:"role.dentist",password:"Synthetic-Dentist-Password-2026"});assert.throws(()=>f.transfer.exportEncrypted(passphrase),/Only the clinic owner or an administrator/);assert.throws(()=>f.transfer.importEncrypted(Buffer.from("{}"),passphrase),/Only the clinic owner or an administrator/);});

test("patient import rejects malformed decrypted records before writing any patient", t => {
  const source=fixture(t,"Malformed Source Clinic","malformed.source");
  source.patients.register({fullName:"Valid Export Patient",phone:"9000000075",gender:"Female"});
  const exported=source.transfer.exportEncrypted(passphrase);
  const envelope=JSON.parse(exported.file.toString("utf8"));
  const salt=Buffer.from(envelope.salt,"base64"),iv=Buffer.from(envelope.iv,"base64");
  const key=scryptSync(passphrase,salt,32,{N:16384,r:8,p:1,maxmem:64*1024*1024});
  const decipher=createDecipheriv("aes-256-gcm",key,iv);
  decipher.setAAD(Buffer.from("POCKETDENTAL_PATIENT_EXPORT_v1"));
  decipher.setAuthTag(Buffer.from(envelope.tag,"base64"));
  const payload=JSON.parse(Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext,"base64")),decipher.final()]).toString("utf8"));
  payload.patients[0].medicalAlerts="not-an-array";
  const nextIv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,nextIv);
  cipher.setAAD(Buffer.from("POCKETDENTAL_PATIENT_EXPORT_v1"));
  const ciphertext=Buffer.concat([cipher.update(Buffer.from(JSON.stringify(payload))),cipher.final()]);
  envelope.iv=nextIv.toString("base64");envelope.tag=cipher.getAuthTag().toString("base64");envelope.ciphertext=ciphertext.toString("base64");
  const target=fixture(t,"Malformed Target Clinic","malformed.target");
  assert.throws(()=>target.transfer.importEncrypted(Buffer.from(JSON.stringify(envelope)),passphrase),/invalid or incomplete patient record/);
  assert.equal(target.patients.list().length,0);
  assert.equal(target.db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='PATIENT_IMPORT_COMPLETED'").get().count,0);
});

test("patient import rejects duplicate patients inside one export before writing", t => {
  const source=fixture(t,"Duplicate Source Clinic","duplicate.source");
  source.patients.register({fullName:"Repeated Export Patient",phone:"9000000076",gender:"Male"});
  const exported=source.transfer.exportEncrypted(passphrase);
  const envelope=JSON.parse(exported.file.toString("utf8"));
  const salt=Buffer.from(envelope.salt,"base64"),iv=Buffer.from(envelope.iv,"base64");
  const key=scryptSync(passphrase,salt,32,{N:16384,r:8,p:1,maxmem:64*1024*1024});
  const decipher=createDecipheriv("aes-256-gcm",key,iv);
  decipher.setAAD(Buffer.from("POCKETDENTAL_PATIENT_EXPORT_v1"));
  decipher.setAuthTag(Buffer.from(envelope.tag,"base64"));
  const payload=JSON.parse(Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext,"base64")),decipher.final()]).toString("utf8"));
  payload.patients.push({...payload.patients[0]});
  const nextIv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,nextIv);
  cipher.setAAD(Buffer.from("POCKETDENTAL_PATIENT_EXPORT_v1"));
  const ciphertext=Buffer.concat([cipher.update(Buffer.from(JSON.stringify(payload))),cipher.final()]);
  envelope.iv=nextIv.toString("base64");envelope.tag=cipher.getAuthTag().toString("base64");envelope.ciphertext=ciphertext.toString("base64");
  const target=fixture(t,"Duplicate Target Clinic","duplicate.target");
  assert.throws(()=>target.transfer.importEncrypted(Buffer.from(JSON.stringify(envelope)),passphrase),/duplicate patient names and phone numbers/);
  assert.equal(target.patients.list().length,0);
});
