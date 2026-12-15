const { randomBytes, createCipheriv, createDecipheriv, scryptSync, randomUUID, createHash } = require("node:crypto");
const FORMAT = "POCKETDENTAL_PATIENT_EXPORT";
const AAD = Buffer.from("POCKETDENTAL_PATIENT_EXPORT_v1");
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_PATIENTS = 5000;
const GENDERS = new Set(["Male", "Female", "Other", "Prefer not to say"]);

function derive(passphrase, salt) {
  return scryptSync(passphrase, salt, 32, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function validateImportedPatients(payload) {
  if (!isPlainObject(payload) || payload.format !== FORMAT || payload.version !== 1 ||
      !Array.isArray(payload.patients) || payload.patients.length > MAX_PATIENTS ||
      typeof payload.exportedAt !== "string" ||
      Number.isNaN(Date.parse(payload.exportedAt)) ||
      new Date(payload.exportedAt).toISOString() !== payload.exportedAt) {
    throw new Error("The decrypted patient export has an invalid structure or exceeds 5,000 records.");
  }

  const seen = new Set();
  return payload.patients.map((row) => {
    if (!isPlainObject(row) ||
        typeof row.fullName !== "string" || row.fullName.trim().length < 2 || row.fullName.length > 120 ||
        typeof row.phone !== "string" || !/^\d{10,13}$/.test(row.phone) ||
        typeof row.gender !== "string" || !GENDERS.has(row.gender) ||
        (row.dateOfBirth !== null && row.dateOfBirth !== undefined && typeof row.dateOfBirth !== "string") ||
        (row.address !== null && row.address !== undefined && typeof row.address !== "string") ||
        (row.emergencyContact !== null && row.emergencyContact !== undefined && typeof row.emergencyContact !== "string") ||
        (row.phoneRelationLabel !== null && row.phoneRelationLabel !== undefined && typeof row.phoneRelationLabel !== "string") ||
        (row.branchName !== null && row.branchName !== undefined && typeof row.branchName !== "string") ||
        !Array.isArray(row.medicalAlerts) || row.medicalAlerts.length > 20 ||
        row.medicalAlerts.some((alert) => typeof alert !== "string" || !alert.trim() || alert.length > 120) ||
        typeof row.whatsappOptOut !== "boolean") {
      throw new Error("The patient export contains an invalid or incomplete patient record.");
    }

    if ((row.address || "").length > 500 || (row.emergencyContact || "").length > 120 ||
        (row.phoneRelationLabel || "Self").length > 40) {
      throw new Error("The patient export contains patient details that exceed supported limits.");
    }
    if (row.dateOfBirth) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(row.dateOfBirth)) {
        throw new Error("The patient export contains an invalid date of birth.");
      }
      const date = new Date(row.dateOfBirth + "T00:00:00.000Z");
      if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== row.dateOfBirth ||
          row.dateOfBirth > new Date().toISOString().slice(0, 10)) {
        throw new Error("The patient export contains an invalid date of birth.");
      }
    }

    const duplicateKey = row.fullName.trim().replace(/\s+/g, " ").toLocaleLowerCase() + "|" + row.phone;
    if (seen.has(duplicateKey)) {
      throw new Error("The patient export contains duplicate patient names and phone numbers.");
    }
    seen.add(duplicateKey);
    return row;
  });
}

class PatientTransferService {
  constructor(db, auth, patients) {
    this.db = db;
    this.auth = auth;
    this.patients = patients;
  }

  actor() {
    const actor = this.auth.requireActiveSession();
    if (!["owner", "admin"].includes(actor.role)) {
      throw new Error("Only the clinic owner or an administrator can import or export patient records.");
    }
    return actor;
  }

  exportEncrypted(passphrase) {
    const actor = this.actor();
    if (typeof passphrase !== "string" || passphrase.length < 12 || passphrase.length > 128) {
      throw new Error("Use an export passphrase of 12 to 128 characters.");
    }
    const rows = this.db.prepare(`SELECT patient_code AS patientCode,full_name AS fullName,phone,date_of_birth AS dateOfBirth,gender,address,emergency_contact AS emergencyContact,phone_relation_label AS phoneRelationLabel,medical_alerts_json AS medicalAlertsJson,whatsapp_opt_out AS whatsappOptOut,b.name AS branchName,p.created_at AS createdAt FROM patients p LEFT JOIN branches b ON b.id=p.branch_id WHERE p.practice_id=? AND p.active=1 AND p.archived_at IS NULL ORDER BY p.created_at,p.patient_code`).all(actor.practiceId);
    if (rows.length > MAX_PATIENTS) {
      throw new Error("This export exceeds the 5,000-patient safety limit. Export smaller groups by branch.");
    }
    const payload = {
      format: FORMAT,
      version: 1,
      exportedAt: new Date().toISOString(),
      patients: rows.map((row) => ({
        ...row,
        medicalAlerts: JSON.parse(row.medicalAlertsJson || "[]"),
        whatsappOptOut: Boolean(row.whatsappOptOut)
      }))
    };
    const salt = randomBytes(16);
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", derive(passphrase, salt), iv);
    cipher.setAAD(AAD);
    const ciphertext = Buffer.concat([cipher.update(Buffer.from(JSON.stringify(payload), "utf8")), cipher.final()]);
    const file = Buffer.from(JSON.stringify({
      format: FORMAT, version: 1, kdf: "scrypt-16384",
      salt: salt.toString("base64"), iv: iv.toString("base64"),
      tag: cipher.getAuthTag().toString("base64"), ciphertext: ciphertext.toString("base64")
    }), "utf8");
    const fileSha256 = createHash("sha256").update(file).digest("hex");
    return { file, count: rows.length, fileSha256 };
  }

  recordExportCompleted(exportResult) {
    const actor = this.actor();
    if (!exportResult || !Buffer.isBuffer(exportResult.file) ||
        !Number.isInteger(exportResult.count) || exportResult.count < 0 ||
        typeof exportResult.fileSha256 !== "string" ||
        !/^[a-f0-9]{64}$/.test(exportResult.fileSha256) ||
        createHash("sha256").update(exportResult.file).digest("hex") !== exportResult.fileSha256) {
      throw new Error("The encrypted patient export result failed its integrity check; completion was not recorded.");
    }
    const exportedAt = new Date().toISOString();
    this.db.transaction(() => {
      this.db.prepare("INSERT INTO audit_logs(id,practice_id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,'PATIENT_EXPORT_COMPLETED','practice',?,?,?)")
        .run(randomUUID(), actor.practiceId, actor.userId, actor.practiceId,
          JSON.stringify({ exportedCount: exportResult.count, fileSha256: exportResult.fileSha256, formatVersion: 1 }), exportedAt);
    }).immediate();
    return { exportedAt, fileSha256: exportResult.fileSha256, count: exportResult.count };
  }

  importEncrypted(file, passphrase) {
    const actor = this.actor();
    if (typeof passphrase !== "string" || passphrase.length < 12 || passphrase.length > 128) {
      throw new Error("Use an import passphrase of 12 to 128 characters.");
    }
    const buffer = Buffer.isBuffer(file) ? file : Buffer.from(file || "");
    if (!buffer.length || buffer.length > MAX_FILE_BYTES) {
      throw new Error("The patient import file is empty or exceeds the 25 MB limit.");
    }
    const sourceFileSha256 = createHash("sha256").update(buffer).digest("hex");
    let envelope;
    try {
      envelope = JSON.parse(buffer.toString("utf8"));
    } catch {
      throw new Error("This is not a valid POCKETDENTAL patient export file.");
    }
    if (!isPlainObject(envelope) || envelope.format !== FORMAT || envelope.version !== 1 ||
        envelope.kdf !== "scrypt-16384") {
      throw new Error("Unsupported patient export format.");
    }

    let payload;
    try {
      const salt = Buffer.from(envelope.salt, "base64");
      const iv = Buffer.from(envelope.iv, "base64");
      const tag = Buffer.from(envelope.tag, "base64");
      const ciphertext = Buffer.from(envelope.ciphertext, "base64");
      if (salt.length !== 16 || iv.length !== 12 || tag.length !== 16 ||
          !ciphertext.length || ciphertext.length > MAX_FILE_BYTES) {
        throw new Error("invalid envelope");
      }
      const decipher = createDecipheriv("aes-256-gcm", derive(passphrase, salt), iv);
      decipher.setAAD(AAD);
      decipher.setAuthTag(tag);
      payload = JSON.parse(Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8"));
    } catch {
      throw new Error("Could not decrypt this patient export. Check the passphrase and file integrity.");
    }

    const patients = validateImportedPatients(payload);
    const branches = this.db.prepare("SELECT id,name FROM branches WHERE practice_id=? AND is_active=1").all(actor.practiceId);
    const defaultBranch = branches[0];
    if (!defaultBranch && patients.length) {
      throw new Error("Create an active clinic branch before importing patients.");
    }
    const branchByName = new Map();
    for (const branch of branches) {
      const key = String(branch.name).trim().toLowerCase();
      if (branchByName.has(key)) throw new Error("This clinic has branch names that are ambiguous for patient import. Rename the duplicate branches first.");
      branchByName.set(key, branch.id);
    }

    const imported = this.db.transaction(() => {
      const results = [];
      for (const row of patients) {
        const mappedBranch = branchByName.get(String(row.branchName || "").trim().toLowerCase()) || defaultBranch.id;
        results.push(this.patients.register({
          fullName: row.fullName,
          phone: row.phone,
          dateOfBirth: row.dateOfBirth || undefined,
          gender: row.gender,
          address: row.address || "",
          emergencyContact: row.emergencyContact || "",
          phoneRelationLabel: row.phoneRelationLabel || "Self",
          medicalAlerts: row.medicalAlerts,
          whatsappOptOut: row.whatsappOptOut,
          branchId: mappedBranch
        }));
      }
      this.db.prepare("INSERT INTO audit_logs(id,practice_id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,'PATIENT_IMPORT_COMPLETED','practice',?,?,?)")
        .run(randomUUID(), actor.practiceId, actor.userId, actor.practiceId,
          JSON.stringify({ importedCount: results.length, sourceExportedAt: payload.exportedAt, sourceFileSha256, formatVersion: 1 }), new Date().toISOString());
      return results;
    }).immediate();
    return {
      importedCount: imported.length,
      patients: imported.map((row) => ({ id: row.id, patientCode: row.patientCode, fullName: row.fullName }))
    };
  }
}

module.exports = { PatientTransferService, MAX_FILE_BYTES, MAX_PATIENTS };
