const { randomUUID } = require("node:crypto");
const { enqueueSyncEventInTransaction } = require("./local-sync-event-writer.cjs");

const READ_ROLES = new Set(["owner", "admin", "dentist", "assistant"]);
const WRITE_ROLES = new Set(["owner", "admin", "dentist"]);
const ADULT_FDI = new Set(Array.from({ length: 4 }, (_, arch) =>
  Array.from({ length: 8 }, (_, index) => String((arch + 1) * 10 + index + 1))
).flat());
const PRIMARY_FDI = new Set(["51","52","53","54","55","61","62","63","64","65","71","72","73","74","75","81","82","83","84","85"]);
const SURFACES = new Set(["M","D","O","I","B","F","L","P","WHOLE"]);
const FINDINGS = new Set(["CARIES","RESTORATION","FRACTURE","SEALANT","RCT","CROWN","EXTRACTION","IMPLANT","OTHER"]);
const LIFECYCLE = new Set(["BASELINE","PLANNED","COMPLETED"]);

function requireTextFields(input, fields, label) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error(`${label} input must be an object.`);
  }
  for (const field of fields) {
    if (input[field] !== undefined && input[field] !== null && typeof input[field] !== "string") {
      throw new Error(`${field} must be text.`);
    }
  }
}

function indiaToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function validateExaminationDate(value) {
  const date = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Enter a valid examination date.");
  const parsed = new Date(date + "T00:00:00.000Z");
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date || date > indiaToday()) {
    throw new Error("Examination date must be valid and cannot be in the future.");
  }
  return date;
}

function validFdi(dentition, code) {
  return dentition === "ADULT" ? ADULT_FDI.has(String(code)) : dentition === "PRIMARY" && PRIMARY_FDI.has(String(code));
}

function surfaceAppliesToTooth(surface, code) {
  if (surface === "WHOLE" || surface === "M" || surface === "D") return true;
  const anterior = Number(String(code)[1]) <= 3;
  const upperArch = ["1","2","5","6"].includes(String(code)[0]);
  if (surface === "I" || surface === "F") return anterior;
  if (surface === "O" || surface === "B") return !anterior;
  if (surface === "P") return upperArch;
  if (surface === "L") return !upperArch;
  return false;
}

class ToothChartService {
  constructor(db, authService) {
    this.db = db;
    this.authService = authService;
  }

  requirePatient(patientId, allowedRoles = READ_ROLES) {
    const actor = this.authService.requireActiveSession();
    if (!allowedRoles.has(actor.role)) throw new Error("Your clinic role cannot perform this chart action.");
    const patient = this.db.prepare(`
      SELECT id, practice_id
      FROM patients
      WHERE id = ? AND practice_id = ? AND active = 1 AND archived_at IS NULL
      LIMIT 1
    `).get(patientId, actor.practiceId);
    if (!patient) throw new Error("Patient not found in the active clinic.");
    return { actor, patient };
  }

  listToothStates(patientId) {
    const { actor, patient } = this.requirePatient(patientId);
    return this.db.prepare(`
      SELECT s.id, s.dentition_type AS dentitionType, s.fdi_code AS fdiCode,
             s.condition_code AS conditionCode, s.surface_notes AS surfaceNotes,
             s.updated_by AS updatedBy, s.created_at AS createdAt, s.updated_at AS updatedAt,
             u.full_name AS updatedByName
      FROM tooth_states s
      JOIN local_users u ON u.id = s.updated_by
      WHERE s.practice_id = ? AND s.patient_id = ?
      ORDER BY s.dentition_type, s.fdi_code
    `).all(actor.practiceId, patient.id);
  }

  saveToothState(patientId, input) {
    const { actor, patient } = this.requirePatient(patientId, WRITE_ROLES);
    requireTextFields(input, ["dentitionType", "fdiCode", "conditionCode", "surfaceNotes"], "Whole-tooth chart");
    const dentitionType = (input.dentitionType || "").trim();
    const fdiCode = (input.fdiCode || "").trim();
    const conditionCode = (input.conditionCode || "HEALTHY").trim();
    const surfaceNotes = (input.surfaceNotes || "").trim();
    const conditions = new Set(["HEALTHY","CARIES","RCT","CROWN","FILLING","EXTRACTED","IMPLANT","WATCH"]);
    if (!validFdi(dentitionType, fdiCode) || !conditions.has(conditionCode) || surfaceNotes.length > 1500) {
      throw new Error("Check the whole-tooth FDI code, condition and notes.");
    }
    const id = randomUUID();
    const auditId = randomUUID();
    const now = new Date().toISOString();
    const save = this.db.transaction(() => {
      const existing = this.db.prepare(`
        SELECT id FROM tooth_states
        WHERE practice_id = ? AND patient_id = ? AND dentition_type = ? AND fdi_code = ?
      `).get(actor.practiceId, patient.id, dentitionType, fdiCode);
      if (existing) {
        const updated = this.db.prepare(`
          UPDATE tooth_states SET condition_code = ?, surface_notes = ?, updated_by = ?, updated_at = ?
          WHERE id = ? AND practice_id = ? AND patient_id = ?
        `).run(conditionCode, surfaceNotes, actor.userId, now, existing.id, actor.practiceId, patient.id);
        if (updated.changes !== 1) throw new Error("The whole-tooth condition was not saved.");
      } else {
        const inserted = this.db.prepare(`
          INSERT INTO tooth_states(
            id, practice_id, patient_id, dentition_type, fdi_code, condition_code,
            surface_notes, updated_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(id, actor.practiceId, patient.id, dentitionType, fdiCode,
          conditionCode, surfaceNotes, actor.userId, now, now);
        if (inserted.changes !== 1) throw new Error("The whole-tooth condition was not saved.");
      }
      this.db.prepare(`
        INSERT INTO audit_logs(id, practice_id, actor_user_id, action, entity_type, entity_id, details_json, created_at)
        VALUES (?, ?, ?, 'TOOTH_STATE_SAVED', 'patient', ?, ?, ?)
      `).run(auditId, actor.practiceId, actor.userId, patient.id,
        JSON.stringify({ dentitionType, fdiCode, conditionCode, surfaceNotes }), now);
      enqueueSyncEventInTransaction(this.db, actor, {
        aggregateType: "TOOTH_STATE", aggregateId: patient.id, eventType: "TOOTH_STATE_SAVED", createdAt: now,
        payload: { patientId: patient.id, dentitionType, fdiCode, conditionCode,
          surfaceNotes, updatedBy: actor.userId, updatedAt: now }
      });
    });
    save.immediate();
    const saved = this.db.prepare(`
      SELECT id FROM tooth_states
      WHERE practice_id = ? AND patient_id = ? AND dentition_type = ? AND fdi_code = ?
    `).get(actor.practiceId, patient.id, dentitionType, fdiCode);
    return { id: saved.id, dentitionType, fdiCode, conditionCode, surfaceNotes, updatedAt: now };
  }

  listSessions(patientId) {
    const { actor, patient } = this.requirePatient(patientId);
    return this.db.prepare(`
      SELECT s.id, s.examination_date AS examinationDate, s.title, s.status,
             s.created_at AS createdAt, s.signed_at AS signedAt,
             u.full_name AS createdByName, signer.full_name AS signedByName,
             s.copied_from_session_id AS copiedFromSessionId,
             (SELECT count(*) FROM tooth_surface_items i WHERE i.session_id = s.id) AS findingCount
      FROM tooth_chart_sessions s
      JOIN local_users u ON u.id = s.created_by
      LEFT JOIN local_users signer ON signer.id = s.signed_by
      WHERE s.practice_id = ? AND s.patient_id = ?
      ORDER BY s.examination_date DESC, s.created_at DESC
      LIMIT 100
    `).all(actor.practiceId, patient.id);
  }

  listSurfaceItems(patientId, sessionId) {
    const { actor, patient } = this.requirePatient(patientId);
    const session = this.db.prepare("SELECT id FROM tooth_chart_sessions WHERE id = ? AND practice_id = ? AND patient_id = ?")
      .get(sessionId, actor.practiceId, patient.id);
    if (!session) throw new Error("Examination session not found for this patient.");
    return this.db.prepare(`
      SELECT i.id, i.dentition_type AS dentitionType, i.fdi_code AS fdiCode,
             i.surface_code AS surfaceCode, i.finding_code AS findingCode,
             i.lifecycle_state AS lifecycleState, i.notes,
             i.created_at AS createdAt, i.updated_at AS updatedAt,
             creator.full_name AS createdByName, updater.full_name AS updatedByName
      FROM tooth_surface_items i
      JOIN local_users creator ON creator.id = i.created_by
      JOIN local_users updater ON updater.id = i.updated_by
      WHERE i.practice_id = ? AND i.patient_id = ? AND i.session_id = ?
      ORDER BY i.dentition_type, i.fdi_code, i.surface_code, i.finding_code
    `).all(actor.practiceId, patient.id, session.id);
  }

  listSurfaceItemEvents(patientId, sessionId) {
    const { actor, patient } = this.requirePatient(patientId);
    const session = this.db.prepare("SELECT id FROM tooth_chart_sessions WHERE id = ? AND practice_id = ? AND patient_id = ?")
      .get(sessionId, actor.practiceId, patient.id);
    if (!session) throw new Error("Examination session not found for this patient.");
    return this.db.prepare(`
      SELECT e.id, e.surface_item_id AS surfaceItemId, e.event_type AS eventType,
             e.old_dentition_type AS oldDentitionType, e.new_dentition_type AS newDentitionType,
             e.old_fdi_code AS oldFdiCode, e.new_fdi_code AS newFdiCode,
             e.old_surface_code AS oldSurfaceCode, e.new_surface_code AS newSurfaceCode,
             e.old_finding_code AS oldFindingCode, e.new_finding_code AS newFindingCode,
             e.old_lifecycle_state AS oldLifecycleState, e.new_lifecycle_state AS newLifecycleState,
             e.old_notes AS oldNotes, e.new_notes AS newNotes,
             e.occurred_at AS occurredAt, COALESCE(u.full_name, 'Former user') AS actorName
      FROM tooth_surface_item_events e
      LEFT JOIN local_users u ON u.id = e.actor_user_id
      WHERE e.practice_id = ? AND e.patient_id = ? AND e.session_id = ?
      ORDER BY e.occurred_at DESC, e.rowid DESC
      LIMIT 250
    `).all(actor.practiceId, patient.id, session.id);
  }

  createSession(patientId, input) {
    const { actor, patient } = this.requirePatient(patientId, WRITE_ROLES);
    requireTextFields(input, ["examinationDate", "title", "copyFromSessionId"], "Examination");
    const examinationDate = validateExaminationDate(input.examinationDate);
    const title = (input.title || "Routine Examination").trim() || "Routine Examination";
    const copyFromSessionId = (input.copyFromSessionId || "").trim() || null;
    if (title.length > 160) throw new Error("Examination title must be 160 characters or fewer.");

    if (copyFromSessionId) {
      const source = this.db.prepare("SELECT id FROM tooth_chart_sessions WHERE id = ? AND practice_id = ? AND patient_id = ?")
        .get(copyFromSessionId, actor.practiceId, patient.id);
      if (!source) throw new Error("The selected source examination does not belong to this patient.");
    }

    const sessionId = randomUUID();
    const auditId = randomUUID();
    const now = new Date().toISOString();
    const create = this.db.transaction(() => {
      this.db.prepare(`
        INSERT INTO tooth_chart_sessions(id, practice_id, patient_id, examination_date, title, status, created_by, created_at, copied_from_session_id)
        VALUES (?, ?, ?, ?, ?, 'OPEN', ?, ?, ?)
      `).run(sessionId, actor.practiceId, patient.id, examinationDate, title, actor.userId, now, copyFromSessionId);

      if (copyFromSessionId) {
        const sourceItems = this.db.prepare(`
          SELECT dentition_type, fdi_code, surface_code, finding_code, lifecycle_state, notes
          FROM tooth_surface_items
          WHERE practice_id = ? AND patient_id = ? AND session_id = ?
          ORDER BY dentition_type, fdi_code, surface_code, finding_code
        `).all(actor.practiceId, patient.id, copyFromSessionId);
        const insertItem = this.db.prepare(`
          INSERT INTO tooth_surface_items(
            id, practice_id, patient_id, session_id, dentition_type, fdi_code,
            surface_code, finding_code, lifecycle_state, notes, created_by, updated_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const item of sourceItems) {
          insertItem.run(
            randomUUID(), actor.practiceId, patient.id, sessionId, item.dentition_type,
            item.fdi_code, item.surface_code, item.finding_code, item.lifecycle_state,
            item.notes, actor.userId, actor.userId, now, now
          );
        }
      }

      this.db.prepare(`
        INSERT INTO audit_logs(id, practice_id, actor_user_id, action, entity_type, entity_id, details_json, created_at)
        VALUES (?, ?, ?, 'TOOTH_CHART_SESSION_CREATED', 'patient', ?, ?, ?)
      `).run(auditId, actor.practiceId, actor.userId, patient.id, JSON.stringify({
        sessionId, examinationDate, title, copiedFromSessionId: copyFromSessionId
      }), now);
      const sessionItems = this.db.prepare(`
        SELECT dentition_type AS dentitionType, fdi_code AS fdiCode,
          surface_code AS surfaceCode, finding_code AS findingCode,
          lifecycle_state AS lifecycleState, notes
        FROM tooth_surface_items WHERE practice_id=? AND patient_id=? AND session_id=?
        ORDER BY dentition_type,fdi_code,surface_code,finding_code
      `).all(actor.practiceId, patient.id, sessionId);
      enqueueSyncEventInTransaction(this.db, actor, {
        aggregateType: "TOOTH_CHART", aggregateId: sessionId, eventType: "TOOTH_CHART_SESSION_CREATED", createdAt: now,
        payload: { sessionId, patientId: patient.id, examinationDate, title,
          copiedFromSessionId: copyFromSessionId, status: "OPEN", items: sessionItems, createdAt: now }
      });
    });
    create.immediate();
    return { id: sessionId, examinationDate, title, status: "OPEN", copiedFromSessionId: copyFromSessionId };
  }

  saveSurfaceItem(patientId, input) {
    const { actor, patient } = this.requirePatient(patientId, WRITE_ROLES);
    requireTextFields(input, ["sessionId", "dentitionType", "fdiCode", "surfaceCode", "findingCode", "lifecycleState", "notes"], "Surface chart");
    const sessionId = (input.sessionId || "").trim();
    const dentitionType = (input.dentitionType || "").trim();
    const fdiCode = (input.fdiCode || "").trim();
    const surfaceCode = (input.surfaceCode || "").trim();
    const findingCode = (input.findingCode || "").trim();
    const lifecycleState = (input.lifecycleState || "").trim();
    const notes = (input.notes || "").trim();
    if (!validFdi(dentitionType, fdiCode) || !SURFACES.has(surfaceCode) ||
        !surfaceAppliesToTooth(surfaceCode, fdiCode) || !FINDINGS.has(findingCode) ||
        !LIFECYCLE.has(lifecycleState) || notes.length > 1500) {
      throw new Error("Check the FDI tooth, anatomically valid surface, finding and lifecycle details.");
    }

    const session = this.db.prepare("SELECT id, status FROM tooth_chart_sessions WHERE id = ? AND practice_id = ? AND patient_id = ?")
      .get(sessionId, actor.practiceId, patient.id);
    if (!session || session.status !== "OPEN") throw new Error("Choose an open examination session before editing the chart.");

    const itemId = randomUUID();
    const auditId = randomUUID();
    const now = new Date().toISOString();
    const save = this.db.transaction(() => {
      const currentSession = this.db.prepare(
        "SELECT status FROM tooth_chart_sessions WHERE id = ? AND practice_id = ? AND patient_id = ?"
      ).get(sessionId, actor.practiceId, patient.id);
      if (!currentSession || currentSession.status !== "OPEN") {
        throw new Error("Choose an open examination session before editing the chart.");
      }

      const existing = this.db.prepare(`
        SELECT id, lifecycle_state AS lifecycleState
        FROM tooth_surface_items
        WHERE session_id = ? AND dentition_type = ? AND fdi_code = ? AND surface_code = ? AND finding_code = ?
      `).get(sessionId, dentitionType, fdiCode, surfaceCode, findingCode);

      if (existing) {
        if (existing.lifecycleState === "COMPLETED" && lifecycleState !== "COMPLETED") {
          throw new Error("Completed clinical work cannot be moved backwards; use an authorized correction workflow.");
        }
        if (existing.lifecycleState === "PLANNED" && lifecycleState === "BASELINE") {
          throw new Error("Planned clinical work cannot be reset to baseline.");
        }
        const updated = this.db.prepare(`
          UPDATE tooth_surface_items
          SET lifecycle_state = ?, notes = ?, updated_by = ?, updated_at = ?
          WHERE id = ? AND practice_id = ? AND patient_id = ? AND session_id = ?
        `).run(lifecycleState, notes, actor.userId, now, existing.id, actor.practiceId, patient.id, sessionId);
        if (updated.changes !== 1) {
          throw new Error("The chart finding was not saved; confirm the examination is still open.");
        }
      } else {
        const inserted = this.db.prepare(`
          INSERT INTO tooth_surface_items(
            id, practice_id, patient_id, session_id, dentition_type, fdi_code,
            surface_code, finding_code, lifecycle_state, notes, created_by, updated_by, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          itemId, actor.practiceId, patient.id, sessionId, dentitionType, fdiCode,
          surfaceCode, findingCode, lifecycleState, notes, actor.userId, actor.userId, now, now
        );
        if (inserted.changes !== 1) {
          throw new Error("The chart finding was not saved; confirm the examination is still open.");
        }
      }

      this.db.prepare(`
        INSERT INTO audit_logs(id, practice_id, actor_user_id, action, entity_type, entity_id, details_json, created_at)
        VALUES (?, ?, ?, 'TOOTH_SURFACE_ITEM_SAVED', 'patient', ?, ?, ?)
      `).run(auditId, actor.practiceId, actor.userId, patient.id, JSON.stringify({
        sessionId, dentitionType, fdiCode, surfaceCode, findingCode, lifecycleState
      }), now);
      enqueueSyncEventInTransaction(this.db, actor, {
        aggregateType: "TOOTH_CHART", aggregateId: sessionId, eventType: "TOOTH_SURFACE_ITEM_SAVED", createdAt: now,
        payload: { patientId: patient.id, sessionId, dentitionType, fdiCode, surfaceCode,
          findingCode, lifecycleState, notes, updatedAt: now, updatedBy: actor.userId }
      });
    });
    try {
      save.immediate();
    } catch (error) {
      if (String(error.message).includes("UNIQUE constraint failed")) {
        throw new Error("This chart finding already exists for the selected tooth and surface.");
      }
      throw error;
    }
    const saved = this.db.prepare(`
      SELECT id FROM tooth_surface_items
      WHERE session_id = ? AND dentition_type = ? AND fdi_code = ? AND surface_code = ? AND finding_code = ?
    `).get(sessionId, dentitionType, fdiCode, surfaceCode, findingCode);
    return { id: saved.id, sessionId, lifecycleState };
  }

  signSession(patientId, sessionId) {
    const { actor, patient } = this.requirePatient(patientId, WRITE_ROLES);
    if (typeof sessionId !== "string") throw new Error("Examination session ID must be text.");
    const id = sessionId.trim();
    const session = this.db.prepare("SELECT id, status FROM tooth_chart_sessions WHERE id = ? AND practice_id = ? AND patient_id = ?")
      .get(id, actor.practiceId, patient.id);
    if (!session || session.status !== "OPEN") throw new Error("Only an open examination for this patient can be signed.");

    const auditId = randomUUID();
    const now = new Date().toISOString();
    const sign = this.db.transaction(() => {
      const updated = this.db.prepare("UPDATE tooth_chart_sessions SET status = 'SIGNED', signed_by = ?, signed_at = ? WHERE id = ? AND status = 'OPEN'")
        .run(actor.userId, now, id);
      if (updated.changes !== 1) {
        throw new Error("Only an open examination for this patient can be signed.");
      }
      this.db.prepare(`
        INSERT INTO audit_logs(id, practice_id, actor_user_id, action, entity_type, entity_id, details_json, created_at)
        VALUES (?, ?, ?, 'TOOTH_CHART_SESSION_SIGNED', 'patient', ?, ?, ?)
      `).run(auditId, actor.practiceId, actor.userId, patient.id, JSON.stringify({ sessionId: id }), now);
      enqueueSyncEventInTransaction(this.db, actor, {
        aggregateType: "TOOTH_CHART", aggregateId: id, eventType: "TOOTH_CHART_SESSION_SIGNED", createdAt: now,
        payload: { patientId: patient.id, sessionId: id, status: "SIGNED", signedAt: now, signedBy: actor.userId }
      });
    });
    sign.immediate();
    return { id, status: "SIGNED", signedAt: now };
  }
}

module.exports = { ToothChartService, validateExaminationDate, validFdi, surfaceAppliesToTooth };
