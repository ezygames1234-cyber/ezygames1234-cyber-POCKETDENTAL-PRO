const { randomBytes, randomUUID } = require("node:crypto");

function normalizePhone(value) {
  return String(value || "").replace(/\D/g, "");
}

class PatientService {
  constructor(db, authService) {
    this.db = db;
    this.authService = authService;
  }

  register(input) {
    const actor = this.authService.requireActiveSession();
    const fullName = String(input && input.fullName || "").trim().replace(/\s+/g, " ");
    const phone = String(input && input.phone || "").trim();
    const phoneNormalized = normalizePhone(phone);
    if (fullName.length < 2 || fullName.length > 120) throw new Error("Patient name must be 2–120 characters.");
    if (phoneNormalized.length < 10 || phoneNormalized.length > 15) throw new Error("Enter a valid phone number with 10–15 digits.");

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
        INSERT INTO patients(id, practice_id, patient_code, full_name, phone, phone_normalized, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, actor.practiceId, patientCode, fullName, phone, phoneNormalized, actor.userId, now);
      this.db.prepare(`
        INSERT INTO audit_logs(id, practice_id, actor_user_id, action, entity_type, entity_id, details_json, created_at)
        VALUES (?, ?, ?, 'PATIENT_REGISTERED', 'patient', ?, ?, ?)
      `).run(auditId, actor.practiceId, actor.userId, id, JSON.stringify({ patientCode }), now);
    });
    insert();
    return { id, patientCode, fullName, phone, createdAt: now };
  }

  list() {
    const actor = this.authService.requireActiveSession();
    return this.db.prepare(`
      SELECT id, patient_code AS patientCode, full_name AS fullName, phone, created_at AS createdAt
      FROM patients
      WHERE practice_id = ? AND active = 1
      ORDER BY created_at DESC, full_name COLLATE NOCASE
      LIMIT 500
    `).all(actor.practiceId);
  }
}

module.exports = { PatientService };
