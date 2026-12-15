const { randomBytes, randomUUID } = require("node:crypto");
const { enqueueSyncEventInTransaction } = require("./local-sync-event-writer.cjs");

const GENDERS = new Set(["Male", "Female", "Other", "Prefer not to say"]);
const PATIENT_ROLES = new Set(["owner", "admin", "dentist", "assistant", "receptionist"]);

function normalizePhone(value) {
  return String(value || "").replace(/\D/g, "");
}

function normalizeName(value) {
  return String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function parseAlerts(value) {
  const source = Array.isArray(value) ? value : String(value || "").split(",");
  return [...new Set(source.map((item) => String(item).trim()).filter(Boolean))].slice(0, 20);
}

function validateDateOfBirth(value, now = new Date()) {
  const dob = String(value || "").trim();
  if (!dob) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) throw new Error("Enter a valid date of birth.");
  const parsed = new Date(dob + "T00:00:00.000Z");
  const indiaToday = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(now);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== dob || dob > indiaToday) {
    throw new Error("Enter a valid date of birth.");
  }
  return dob;
}

class PatientService {
  constructor(db, authService) {
    this.db = db;
    this.authService = authService;
  }

  getById(patientId) {
    const actor = this.authService.requireActiveSession();
    const patient = this.db.prepare(`
      SELECT p.id, p.patient_code AS patientCode, p.full_name AS fullName,
             p.phone, p.date_of_birth AS dateOfBirth, p.gender,
             p.address, p.emergency_contact AS emergencyContact,
             p.phone_relation_label AS phoneRelationLabel,
             p.medical_alerts_json AS medicalAlertsJson,
             p.whatsapp_opt_out AS whatsappOptOut,
             p.branch_id AS branchId, b.name AS branchName,
             p.created_at AS createdAt
      FROM patients p
      LEFT JOIN branches b ON b.id = p.branch_id
      WHERE p.id = ? AND p.practice_id = ? AND p.active = 1 AND p.archived_at IS NULL
      LIMIT 1
    `).get(patientId, actor.practiceId);
    if (!patient) throw new Error("Patient not found in the active clinic.");
    return { ...patient, medicalAlerts: JSON.parse(patient.medicalAlertsJson || "[]"), whatsappOptOut: Boolean(patient.whatsappOptOut) };
  }

  listBranches() {
    const actor = this.authService.requireActiveSession();
    return this.db.prepare(`
      SELECT id, name
      FROM branches
      WHERE practice_id = ? AND is_active = 1
      ORDER BY name COLLATE NOCASE
    `).all(actor.practiceId);
  }

  register(input) {
    const actor = this.authService.requireActiveSession();
    if (!PATIENT_ROLES.has(actor.role)) throw new Error("Your local clinic role cannot register patients.");
    const fullName = String(input && input.fullName || "").trim().replace(/\s+/g, " ");
    const fullNameNormalized = normalizeName(fullName);
    const phoneNormalized = normalizePhone(input && input.phone);
    const dateOfBirth = validateDateOfBirth(input && input.dateOfBirth);
    const gender = String(input && input.gender || "").trim();
    const address = String(input && input.address || "").trim();
    const emergencyContact = String(input && input.emergencyContact || "").trim();
    const phoneRelationLabel = String(input && input.phoneRelationLabel || "Self").trim() || "Self";
    const medicalAlerts = parseAlerts(input && input.medicalAlerts);
    const branchIdInput = String(input && input.branchId || "").trim();

    if (fullName.length < 2 || fullName.length > 120) throw new Error("Enter a valid patient name.");
    if (phoneNormalized.length < 10 || phoneNormalized.length > 13) throw new Error("Enter a valid 10 to 13 digit phone number.");
    if (!GENDERS.has(gender)) throw new Error("Select a gender.");
    if (address.length > 500 || emergencyContact.length > 120 || phoneRelationLabel.length > 40) {
      throw new Error("Please shorten the contact details.");
    }
    if (medicalAlerts.length > 20 || medicalAlerts.some((alert) => alert.length > 120)) {
      throw new Error("Enter up to 20 medical alerts, each no longer than 120 characters.");
    }

    const branch = branchIdInput
      ? this.db.prepare("SELECT id FROM branches WHERE id = ? AND practice_id = ? AND is_active = 1").get(branchIdInput, actor.practiceId)
      : this.db.prepare("SELECT id FROM branches WHERE practice_id = ? AND is_active = 1 ORDER BY name COLLATE NOCASE LIMIT 1").get(actor.practiceId);
    if (!branch) throw new Error("Choose an active branch in this clinic.");

    const duplicate = this.db.prepare(`
      SELECT id, patient_code
      FROM patients
      WHERE practice_id = ? AND phone_normalized = ? AND full_name_normalized = ? AND archived_at IS NULL
      LIMIT 1
    `).get(actor.practiceId, phoneNormalized, fullNameNormalized);
    if (duplicate) throw new Error("This patient is already registered (" + duplicate.patient_code + "). Families may share a phone number when patient names differ.");

    const id = randomUUID();
    const auditId = randomUUID();
    const now = new Date().toISOString();
    let patientCode = "";
    for (let i = 0; i < 8; i += 1) {
      patientCode = "PD-" + randomBytes(4).toString("hex").toUpperCase();
      if (!this.db.prepare("SELECT 1 FROM patients WHERE practice_id = ? AND patient_code = ?").get(actor.practiceId, patientCode)) break;
      patientCode = "";
    }
    if (!patientCode) throw new Error("Could not allocate a unique patient code. Please retry.");

    const insert = this.db.transaction(() => {
      this.db.prepare(`
        INSERT INTO patients(
          id, practice_id, patient_code, full_name, phone, phone_normalized,
          created_by, created_at, date_of_birth, gender, address, emergency_contact,
          phone_relation_label, medical_alerts_json, whatsapp_opt_out, branch_id,
          archived_at, full_name_normalized
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
      `).run(
        id, actor.practiceId, patientCode, fullName, phoneNormalized, phoneNormalized,
        actor.userId, now, dateOfBirth, gender, address || null, emergencyContact || null,
        phoneRelationLabel, JSON.stringify(medicalAlerts), input && input.whatsappOptOut ? 1 : 0,
        branch.id, fullNameNormalized
      );
      this.db.prepare(`
        INSERT INTO audit_logs(id, practice_id, actor_user_id, action, entity_type, entity_id, details_json, created_at)
        VALUES (?, ?, ?, 'PATIENT_REGISTERED', 'patient', ?, ?, ?)
      `).run(auditId, actor.practiceId, actor.userId, id, JSON.stringify({ patientCode, branchId: branch.id }), now);
      enqueueSyncEventInTransaction(this.db, actor, {
        aggregateType: "PATIENT", aggregateId: id, eventType: "PATIENT_REGISTERED", createdAt: now,
        payload: { patientId: id, patientCode, fullName, phone: phoneNormalized, dateOfBirth, gender,
          address: address || null, emergencyContact: emergencyContact || null, phoneRelationLabel,
          medicalAlerts, whatsappOptOut: Boolean(input && input.whatsappOptOut), branchId: branch.id,
          createdAt: now, updatedBy: actor.userId }
      });
    });
    insert();
    return { id, patientCode, fullName, phone: phoneNormalized, branchId: branch.id, createdAt: now };
  }

  search(input = {}) {
    const actor = this.authService.requireActiveSession();
    const query = String(input.query || "").trim().replace(/\s+/g, " ").slice(0, 120);
    const branchId = String(input.branchId || "").trim();
    const includeArchived = Boolean(input.includeArchived) && ["owner", "admin"].includes(actor.role);
    const limit = Math.max(1, Math.min(500, Number.isInteger(input.limit) ? input.limit : 100));
    const where = ["p.practice_id = ?"];
    const params = [actor.practiceId];
    if (includeArchived) where.push("(p.active = 1 OR p.archived_at IS NOT NULL)");
    else where.push("p.active = 1 AND p.archived_at IS NULL");
    if (branchId) { where.push("p.branch_id = ?"); params.push(branchId); }
    if (query) {
      const pattern = "%" + query + "%";
      const phoneDigits = normalizePhone(query);
      // Accept Indian mobile searches with or without the +91 country prefix.
      const phoneQuery = phoneDigits.length === 12 && phoneDigits.startsWith("91") ? phoneDigits.slice(2) : phoneDigits;
      const phonePattern = "%" + (phoneQuery || query) + "%";
      where.push("(p.full_name LIKE ? OR p.patient_code LIKE ? OR p.phone_normalized LIKE ?)");
      params.push(pattern, pattern, phonePattern);
    }
    params.push(limit);
    return this.db.prepare(`
      SELECT p.id,p.patient_code AS patientCode,p.full_name AS fullName,p.phone,
        p.date_of_birth AS dateOfBirth,p.gender,p.address,
        p.emergency_contact AS emergencyContact,p.phone_relation_label AS phoneRelationLabel,
        p.medical_alerts_json AS medicalAlertsJson,p.whatsapp_opt_out AS whatsappOptOut,
        p.branch_id AS branchId,b.name AS branchName,p.created_at AS createdAt,
        p.archived_at AS archivedAt
      FROM patients p LEFT JOIN branches b ON b.id=p.branch_id
      WHERE ${where.join(" AND ")}
      ORDER BY CASE WHEN p.archived_at IS NULL THEN 0 ELSE 1 END,p.created_at DESC,p.full_name COLLATE NOCASE
      LIMIT ?
    `).all(...params).map(patient => ({
      ...patient,
      medicalAlerts: JSON.parse(patient.medicalAlertsJson || "[]"),
      whatsappOptOut: Boolean(patient.whatsappOptOut),
      archived: Boolean(patient.archivedAt)
    }));
  }

  update(input) {
    const actor = this.authService.requireActiveSession();
    if (!["owner", "admin", "receptionist"].includes(actor.role)) throw new Error("Your local clinic role cannot edit patient demographics.");
    const patientId = String(input && input.patientId || "").trim();
    const fullName = String(input && input.fullName || "").trim().replace(/\s+/g, " ");
    const fullNameNormalized = normalizeName(fullName);
    const phoneNormalized = normalizePhone(input && input.phone);
    const dateOfBirth = validateDateOfBirth(input && input.dateOfBirth);
    const gender = String(input && input.gender || "").trim();
    const address = String(input && input.address || "").trim();
    const emergencyContact = String(input && input.emergencyContact || "").trim();
    const phoneRelationLabel = String(input && input.phoneRelationLabel || "Self").trim() || "Self";
    const medicalAlerts = parseAlerts(input && input.medicalAlerts);
    const branchId = String(input && input.branchId || "").trim();
    if (fullName.length < 2 || fullName.length > 120) throw new Error("Enter a valid patient name.");
    if (phoneNormalized.length < 10 || phoneNormalized.length > 13) throw new Error("Enter a valid 10 to 13 digit phone number.");
    if (!GENDERS.has(gender)) throw new Error("Select a gender.");
    if (address.length > 500 || emergencyContact.length > 120 || phoneRelationLabel.length > 40 || medicalAlerts.some(a => a.length > 120)) throw new Error("Please shorten the patient contact details or medical alerts.");
    const patient = this.db.prepare("SELECT id FROM patients WHERE id=? AND practice_id=? AND active=1 AND archived_at IS NULL").get(patientId, actor.practiceId);
    if (!patient) throw new Error("Patient not found in the active clinic.");
    const branch = this.db.prepare("SELECT id FROM branches WHERE id=? AND practice_id=? AND is_active=1").get(branchId, actor.practiceId);
    if (!branch) throw new Error("Choose an active branch in this clinic.");
    const duplicate = this.db.prepare("SELECT patient_code FROM patients WHERE practice_id=? AND phone_normalized=? AND full_name_normalized=? AND id<>? AND archived_at IS NULL").get(actor.practiceId,phoneNormalized,fullNameNormalized,patientId);
    if (duplicate) throw new Error("Another patient already has this name and phone number ("+duplicate.patient_code+").");
    const now = new Date().toISOString();
    this.db.transaction(() => {
      this.db.prepare(`UPDATE patients SET full_name=?,full_name_normalized=?,phone=?,phone_normalized=?,date_of_birth=?,gender=?,address=?,emergency_contact=?,phone_relation_label=?,medical_alerts_json=?,whatsapp_opt_out=?,branch_id=? WHERE id=? AND practice_id=?`)
        .run(fullName,fullNameNormalized,phoneNormalized,phoneNormalized,dateOfBirth,gender,address||null,emergencyContact||null,phoneRelationLabel,JSON.stringify(medicalAlerts),input.whatsappOptOut?1:0,branchId,patientId,actor.practiceId);
      this.db.prepare("INSERT INTO audit_logs(id,practice_id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,'PATIENT_UPDATED','patient',?,?,?)")
        .run(randomUUID(),actor.practiceId,actor.userId,patientId,JSON.stringify({patientCode:input.patientCode||null,branchId}),now);
      enqueueSyncEventInTransaction(this.db, actor, {
        aggregateType: "PATIENT", aggregateId: patientId, eventType: "PATIENT_UPDATED", createdAt: now,
        payload: { patientId, fullName, phone: phoneNormalized, dateOfBirth, gender, address: address || null,
          emergencyContact: emergencyContact || null, phoneRelationLabel, medicalAlerts,
          whatsappOptOut: Boolean(input.whatsappOptOut), branchId, updatedAt: now, updatedBy: actor.userId }
      });
    }).immediate();
    return this.getById(patientId);
  }

  archive(patientId) {
    const actor = this.authService.requireActiveSession();
    if (!["owner", "admin"].includes(actor.role)) throw new Error("Only the clinic owner or an administrator can archive patient records.");
    const id = String(patientId || "").trim();
    const patient = this.db.prepare("SELECT id,patient_code,full_name FROM patients WHERE id=? AND practice_id=? AND active=1 AND archived_at IS NULL").get(id,actor.practiceId);
    if (!patient) throw new Error("Patient not found or already archived.");
    const activeAppointments = this.db.prepare("SELECT COUNT(*) AS count FROM appointments WHERE practice_id=? AND patient_id=? AND status IN ('scheduled','arrived','in_treatment')").get(actor.practiceId,id).count;
    if (activeAppointments > 0) throw new Error("Reschedule or complete this patient's active appointments before archiving.");
    const now = new Date().toISOString();
    this.db.transaction(() => {
      this.db.prepare("UPDATE patients SET active=0,archived_at=? WHERE id=? AND practice_id=?").run(now,id,actor.practiceId);
      this.db.prepare("INSERT INTO audit_logs(id,practice_id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,'PATIENT_ARCHIVED','patient',?,?,?)")
        .run(randomUUID(),actor.practiceId,actor.userId,id,JSON.stringify({patientCode:patient.patient_code}),now);
      enqueueSyncEventInTransaction(this.db, actor, {
        aggregateType: "PATIENT", aggregateId: id, eventType: "PATIENT_ARCHIVED", createdAt: now,
        payload: { patientId: id, patientCode: patient.patient_code, archivedAt: now, archivedBy: actor.userId }
      });
    }).immediate();
    return {id,archived:true,archivedAt:now};
  }

  list() {
    const actor = this.authService.requireActiveSession();
    return this.db.prepare(`
      SELECT p.id, p.patient_code AS patientCode, p.full_name AS fullName,
             p.phone, p.date_of_birth AS dateOfBirth, p.gender,
             p.address, p.emergency_contact AS emergencyContact,
             p.phone_relation_label AS phoneRelationLabel,
             p.medical_alerts_json AS medicalAlertsJson,
             p.whatsapp_opt_out AS whatsappOptOut,
             p.branch_id AS branchId, b.name AS branchName,
             p.created_at AS createdAt
      FROM patients p
      LEFT JOIN branches b ON b.id = p.branch_id
      WHERE p.practice_id = ? AND p.active = 1 AND p.archived_at IS NULL
      ORDER BY p.created_at DESC, p.full_name COLLATE NOCASE
      LIMIT 100
    `).all(actor.practiceId).map((patient) => ({
      ...patient,
      medicalAlerts: JSON.parse(patient.medicalAlertsJson || "[]"),
      whatsappOptOut: Boolean(patient.whatsappOptOut)
    }));
  }
}

module.exports = { PatientService, normalizePhone, normalizeName, validateDateOfBirth, parseAlerts };
