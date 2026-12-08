const { randomBytes, randomUUID } = require("node:crypto");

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

function validateDateOfBirth(value) {
  const dob = String(value || "").trim();
  if (!dob) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) throw new Error("Enter a valid date of birth.");
  const parsed = new Date(dob + "T00:00:00.000Z");
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== dob || dob > new Date().toISOString().slice(0, 10)) {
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
    });
    insert();
    return { id, patientCode, fullName, phone: phoneNormalized, branchId: branch.id, createdAt: now };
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

module.exports = { PatientService, normalizePhone, normalizeName, validateDateOfBirth };
