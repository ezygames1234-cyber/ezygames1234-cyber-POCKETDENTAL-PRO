const { randomUUID } = require("node:crypto");
const { enqueueSyncEventInTransaction } = require("./local-sync-event-writer.cjs");

const NOTE_ROLES = new Set(["owner", "admin", "dentist", "assistant"]);
const NOTE_FIELDS = ["subjective", "objective", "assessment", "planText", "prescriptionSummary"];

class ClinicalNoteService {
  constructor(db, authService) {
    this.db = db;
    this.authService = authService;
  }

  requirePatient(patientId) {
    const actor = this.authService.requireActiveSession();
    if (!NOTE_ROLES.has(actor.role)) throw new Error("Your clinic role cannot access clinical notes.");
    const patient = this.db.prepare(`
      SELECT id, practice_id
      FROM patients
      WHERE id = ? AND practice_id = ? AND active = 1 AND archived_at IS NULL
      LIMIT 1
    `).get(patientId, actor.practiceId);
    if (!patient) throw new Error("Patient not found in the active clinic.");
    return { actor, patient };
  }

  list(patientId) {
    const { actor, patient } = this.requirePatient(patientId);
    return this.db.prepare(`
      SELECT n.id, n.subjective, n.objective, n.assessment, n.plan_text AS planText,
             n.prescription_summary AS prescriptionSummary, n.signed, n.created_at AS createdAt,
             u.full_name AS authorName
      FROM clinical_notes n
      JOIN local_users u ON u.id = n.author_user_id
      WHERE n.practice_id = ? AND n.patient_id = ?
      ORDER BY n.created_at DESC, n.id DESC
      LIMIT 30
    `).all(actor.practiceId, patient.id).map((note) => ({ ...note, signed: Boolean(note.signed) }));
  }

  listRecent(filters = {}) {
    const actor = this.authService.requireActiveSession();
    if (!NOTE_ROLES.has(actor.role)) throw new Error("Your clinic role cannot access clinical notes.");
    if (!filters || typeof filters !== "object" || Array.isArray(filters)) {
      throw new Error("Clinical note filters are invalid.");
    }

    const query = filters.query === undefined ? "" : filters.query;
    const signed = filters.signed === undefined ? "all" : filters.signed;
    if (typeof query !== "string" || query.length > 200) {
      throw new Error("Clinical note search must be 200 characters or fewer.");
    }
    if (!["all", "signed", "unsigned"].includes(signed)) {
      throw new Error("Clinical note signature filter is invalid.");
    }

    const conditions = ["n.practice_id = ?", "p.active = 1", "p.archived_at IS NULL"];
    const parameters = [actor.practiceId];
    if (query.trim()) {
      const search = `%${query.trim().replace(/[!%_]/g, "!$&")}%`;
      conditions.push(`(
        p.full_name COLLATE NOCASE LIKE ? ESCAPE '!' OR
        p.patient_code COLLATE NOCASE LIKE ? ESCAPE '!' OR
        COALESCE(n.subjective, '') COLLATE NOCASE LIKE ? ESCAPE '!' OR
        COALESCE(n.objective, '') COLLATE NOCASE LIKE ? ESCAPE '!' OR
        COALESCE(n.assessment, '') COLLATE NOCASE LIKE ? ESCAPE '!' OR
        COALESCE(n.plan_text, '') COLLATE NOCASE LIKE ? ESCAPE '!' OR
        COALESCE(n.prescription_summary, '') COLLATE NOCASE LIKE ? ESCAPE '!'
      )`);
      parameters.push(...Array(7).fill(search));
    }
    if (signed !== "all") {
      conditions.push("n.signed = ?");
      parameters.push(signed === "signed" ? 1 : 0);
    }

    return this.db.prepare(`
      SELECT n.id, n.patient_id AS patientId, p.full_name AS patientName,
             p.patient_code AS patientCode, n.subjective, n.objective, n.assessment,
             n.plan_text AS planText, n.prescription_summary AS prescriptionSummary,
             n.signed, n.created_at AS createdAt, u.full_name AS authorName
      FROM clinical_notes n
      JOIN patients p ON p.id = n.patient_id AND p.practice_id = n.practice_id
      JOIN local_users u ON u.id = n.author_user_id
      WHERE ${conditions.join(" AND ")}
      ORDER BY n.created_at DESC, n.id DESC
      LIMIT 200
    `).all(...parameters).map((note) => ({ ...note, signed: Boolean(note.signed) }));
  }

  add(patientId, input) {
    const { actor, patient } = this.requirePatient(patientId);
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      throw new Error("Clinical note input must be an object.");
    }
    const values = Object.fromEntries(NOTE_FIELDS.map((field) => {
      const value = input[field];
      if (value !== undefined && value !== null && typeof value !== "string") {
        throw new Error(`Clinical note field ${field} must be text.`);
      }
      return [field, (value || "").trim()];
    }));
    if (!NOTE_FIELDS.some((field) => values[field])) throw new Error("Enter at least one clinical note field.");
    if (NOTE_FIELDS.some((field) => values[field].length > 5000)) {
      throw new Error("Clinical note fields must not exceed 5,000 characters.");
    }

    const id = randomUUID();
    const auditId = randomUUID();
    const now = new Date().toISOString();
    const insert = this.db.transaction(() => {
      this.db.prepare(`
        INSERT INTO clinical_notes(
          id, practice_id, patient_id, author_user_id, subjective, objective,
          assessment, plan_text, prescription_summary, signed, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
      `).run(
        id, actor.practiceId, patient.id, actor.userId,
        values.subjective || null, values.objective || null,
        values.assessment || null, values.planText || null,
        values.prescriptionSummary || null, now
      );
      this.db.prepare(`
        INSERT INTO audit_logs(id, practice_id, actor_user_id, action, entity_type, entity_id, details_json, created_at)
        VALUES (?, ?, ?, 'CLINICAL_NOTE_ADDED', 'patient', ?, ?, ?)
      `).run(auditId, actor.practiceId, actor.userId, patient.id, JSON.stringify({ noteId: id, signed: false }), now);
      enqueueSyncEventInTransaction(this.db, actor, {
        aggregateType: "CLINICAL_NOTE", aggregateId: id, eventType: "CLINICAL_NOTE_ADDED", createdAt: now,
        payload: { noteId: id, patientId: patient.id, ...values, signed: false, createdAt: now, authorUserId: actor.userId }
      });
    });
    insert();
    return { id, patientId: patient.id, signed: false, createdAt: now };
  }
}

module.exports = { ClinicalNoteService };
