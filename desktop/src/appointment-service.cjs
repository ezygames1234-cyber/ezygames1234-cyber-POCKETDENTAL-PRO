const { randomUUID } = require("node:crypto");
const { enqueueSyncEventInTransaction } = require("./local-sync-event-writer.cjs");

const MANAGE_ROLES = new Set(["owner", "admin", "dentist", "receptionist"]);
const STATUSES = new Set(["scheduled", "arrived", "in_treatment", "completed", "no_show", "cancelled"]);
const DURATIONS = new Set([15, 20, 30, 45, 60, 90]);
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseIndiaLocalDateTime(value) {
  const local = String(value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) throw new Error("Choose a valid appointment date and time.");
  const date = new Date(local + ":00+05:30");
  const roundTrip = Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).format(date).replace(" ", "T");
  if (!roundTrip || roundTrip !== local) throw new Error("Choose a valid appointment date and time.");
  if (date.getTime() < Date.now() - 5 * 60 * 1000) throw new Error("Choose a future appointment time.");
  return date;
}

class AppointmentService {
  constructor(db, authService) {
    this.db = db;
    this.authService = authService;
  }

  requireManager() {
    const actor = this.authService.requireActiveSession();
    if (!MANAGE_ROLES.has(actor.role)) throw new Error("Your clinic role cannot manage appointments.");
    return actor;
  }

  listPatients() {
    const actor = this.requireManager();
    return this.db.prepare(`
      SELECT id, patient_code AS patientCode, full_name AS fullName, phone
      FROM patients
      WHERE practice_id = ? AND active = 1 AND archived_at IS NULL
      ORDER BY full_name COLLATE NOCASE
      LIMIT 500
    `).all(actor.practiceId);
  }

  listBranches() {
    const actor = this.requireManager();
    return this.db.prepare("SELECT id, name FROM branches WHERE practice_id = ? AND is_active = 1 ORDER BY created_at")
      .all(actor.practiceId);
  }

  listDentists() {
    const actor = this.requireManager();
    return this.db.prepare(`
      SELECT u.id AS userId, u.full_name AS fullName
      FROM practice_members m
      JOIN local_users u ON u.id = m.local_user_id
      WHERE m.practice_id = ? AND m.role = 'dentist' AND m.active = 1 AND u.active = 1
      ORDER BY u.full_name COLLATE NOCASE
    `).all(actor.practiceId);
  }

  list(filters = {}) {
    const actor = this.authService.requireActiveSession();
    const conditions = ["a.practice_id = ?"];
    const params = [actor.practiceId];
    const from = String(filters && filters.from || "").trim();
    const to = String(filters && filters.to || "").trim();
    const status = String(filters && filters.status || "all").trim();
    const branchId = String(filters && filters.branchId || "").trim();
    const query = String(filters && filters.query || "").trim().slice(0, 100);
    const dateBoundary = (day, addDay = false) => {
      if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(day)) throw new Error("Choose valid appointment filter dates.");
      const [year, month, date] = day.split("-").map(Number);
      const utc = Date.UTC(year, month - 1, date);
      const check = new Date(utc).toISOString().slice(0, 10);
      if (check !== day) throw new Error("Choose valid appointment filter dates.");
      return new Date(utc + (addDay ? 86400000 : 0) - 330 * 60000).toISOString();
    };
    if (from) { conditions.push("a.starts_at >= ?"); params.push(dateBoundary(from)); }
    if (to) { conditions.push("a.starts_at < ?"); params.push(dateBoundary(to, true)); }
    if (from && to && from > to) throw new Error("Appointment filter start date must be on or before the end date.");
    if (status !== "all") {
      if (!STATUSES.has(status)) throw new Error("Choose a valid appointment status filter.");
      conditions.push("a.status = ?"); params.push(status);
    }
    if (branchId) { conditions.push("a.branch_id = ?"); params.push(branchId); }
    if (query) {
      const textMatches = ["instr(lower(p.full_name),lower(?))>0", "instr(lower(p.patient_code),lower(?))>0", "instr(lower(coalesce(u.full_name,'')),lower(?))>0", "instr(lower(coalesce(a.reason,'')),lower(?))>0"];
      params.push(query, query, query, query);
      let phoneDigits = query.replace(/\\D/g, "");
      if (phoneDigits.length === 12 && phoneDigits.startsWith("91")) phoneDigits = phoneDigits.slice(2);
      else if (phoneDigits.length === 11 && phoneDigits.startsWith("0")) phoneDigits = phoneDigits.slice(1);
      if (phoneDigits) { textMatches.push("instr(p.phone,?)>0"); params.push(phoneDigits); }
      conditions.push("(" + textMatches.join(" OR ") + ")");
    }
    return this.db.prepare(`
      SELECT a.id, a.branch_id AS branchId, a.starts_at AS startsAt, a.ends_at AS endsAt,
             a.status, a.reason, a.dentist_user_id AS dentistUserId,
             p.full_name AS patientName, p.phone AS patientPhone,
             p.patient_code AS patientCode, b.name AS branchName,
             u.full_name AS dentistName
      FROM appointments a
      JOIN patients p ON p.id = a.patient_id
      JOIN branches b ON b.id = a.branch_id
      LEFT JOIN local_users u ON u.id = a.dentist_user_id
      WHERE ${conditions.join(" AND ")}
      ORDER BY a.starts_at ASC
      LIMIT 500
    `).all(...params);
  }

  create(input) {
    const actor = this.requireManager();
    const patientId = String(input && input.patientId || "").trim();
    const branchId = String(input && input.branchId || "").trim();
    const dentistId = String(input && input.dentistUserId || "").trim() || null;
    const submissionKey = String(input && input.submissionKey || "").trim();
    const duration = Number(input && input.duration);
    const reason = String(input && input.reason || "").trim();
    if (!UUID_PATTERN.test(submissionKey)) throw new Error("This booking form has expired. Refresh the page and try again.");
    if (!patientId || !branchId) throw new Error("Select a patient and branch.");
    if (!DURATIONS.has(duration)) throw new Error("Choose a valid appointment duration.");
    if (reason.length > 300) throw new Error("Appointment reason must be 300 characters or fewer.");
    const start = parseIndiaLocalDateTime(input && input.startsAt);
    const end = new Date(start.getTime() + duration * 60000);
    const startsAt = start.toISOString();
    const endsAt = end.toISOString();

    const previous = this.db.prepare("SELECT id FROM appointments WHERE practice_id = ? AND submission_key = ?")
      .get(actor.practiceId, submissionKey);
    if (previous) return { id: previous.id, idempotent: true };

    const patient = this.db.prepare("SELECT id FROM patients WHERE id = ? AND practice_id = ? AND active = 1 AND archived_at IS NULL")
      .get(patientId, actor.practiceId);
    const branch = this.db.prepare("SELECT id FROM branches WHERE id = ? AND practice_id = ? AND is_active = 1")
      .get(branchId, actor.practiceId);
    if (!patient || !branch) throw new Error("The selected patient or branch is not active in this clinic.");

    if (dentistId) {
      const dentist = this.db.prepare(`
        SELECT m.local_user_id
        FROM practice_members m JOIN local_users u ON u.id = m.local_user_id
        WHERE m.practice_id = ? AND m.local_user_id = ? AND m.role = 'dentist'
          AND m.active = 1 AND u.active = 1
        LIMIT 1
      `).get(actor.practiceId, dentistId);
      if (!dentist) throw new Error("Choose an active dentist from this clinic.");
    }

    const id = randomUUID();
    const auditId = randomUUID();
    const now = new Date().toISOString();
    const create = this.db.transaction(() => {
      const saved = this.db.prepare("SELECT id FROM appointments WHERE practice_id = ? AND submission_key = ?")
        .get(actor.practiceId, submissionKey);
      if (saved) return { id: saved.id, idempotent: true };

      if (dentistId) {
        const conflict = this.db.prepare(`
          SELECT id FROM appointments
          WHERE practice_id = ? AND dentist_user_id = ?
            AND status NOT IN ('cancelled', 'no_show')
            AND starts_at < ? AND ends_at > ?
          LIMIT 1
        `).get(actor.practiceId, dentistId, endsAt, startsAt);
        if (conflict) throw new Error("This dentist already has an appointment during that time.");
      }

      this.db.prepare(`
        INSERT INTO appointments(
          id, practice_id, branch_id, patient_id, dentist_user_id,
          starts_at, ends_at, status, reason, submission_key, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?, ?)
      `).run(id, actor.practiceId, branchId, patientId, dentistId, startsAt, endsAt, reason || null, submissionKey, now);

      this.db.prepare(`
        INSERT INTO audit_logs(id, practice_id, actor_user_id, action, entity_type, entity_id, details_json, created_at)
        VALUES (?, ?, ?, 'APPOINTMENT_CREATED', 'appointment', ?, ?, ?)
      `).run(auditId, actor.practiceId, actor.userId, id, JSON.stringify({ startsAt, durationMinutes: duration }), now);
      enqueueSyncEventInTransaction(this.db, actor, {
        aggregateType: "APPOINTMENT", aggregateId: id, eventType: "APPOINTMENT_CREATED", createdAt: now,
        payload: { appointmentId: id, branchId, patientId, dentistUserId: dentistId,
          startsAt, endsAt, status: "scheduled", reason: reason || null, createdAt: now }
      });
      return { id, idempotent: false };
    });
    try {
      return create.immediate();
    } catch (error) {
      if (String(error.message).includes("dentist appointment overlaps")) {
        throw new Error("This dentist's schedule was just booked for an overlapping time. Refresh the schedule and choose another time.");
      }
      throw error;
    }
  }

  history(appointmentId) {
    const actor = this.authService.requireActiveSession();
    const id = String(appointmentId || "").trim();
    const appointment = this.db.prepare("SELECT id FROM appointments WHERE id=? AND practice_id=?").get(id, actor.practiceId);
    if (!appointment) throw new Error("Appointment not found in the active clinic.");
    return this.db.prepare(`
      SELECT a.id,a.action,a.details_json AS detailsJson,a.created_at AS createdAt,u.full_name AS actorName
      FROM audit_logs a JOIN local_users u ON u.id=a.actor_user_id
      WHERE a.practice_id=? AND a.entity_type='appointment' AND a.entity_id=?
        AND a.action IN ('APPOINTMENT_CREATED','APPOINTMENT_STATUS_UPDATED','APPOINTMENT_RESCHEDULED')
      ORDER BY a.created_at DESC,a.rowid DESC
      LIMIT 100
    `).all(actor.practiceId,id).map(row=>({...row,details:JSON.parse(row.detailsJson||"{}")}));
  }

  reschedule(input) {
    const actor = this.requireManager();
    const appointmentId = String(input && input.appointmentId || "").trim();
    const branchId = String(input && input.branchId || "").trim();
    const dentistId = String(input && input.dentistUserId || "").trim() || null;
    const duration = Number(input && input.duration);
    const reason = String(input && input.reason || "").trim();
    if (!appointmentId || !branchId || !DURATIONS.has(duration)) throw new Error("Choose a valid appointment, branch and duration.");
    if (reason.length > 300) throw new Error("Appointment reason must be 300 characters or fewer.");
    const start = parseIndiaLocalDateTime(input && input.startsAt);
    const end = new Date(start.getTime() + duration * 60000);
    const startsAt = start.toISOString();
    const endsAt = end.toISOString();
    const appointment = this.db.prepare("SELECT id,status,patient_id AS patientId FROM appointments WHERE id=? AND practice_id=?")
      .get(appointmentId, actor.practiceId);
    if (!appointment) throw new Error("Appointment not found in the active clinic.");
    if (appointment.status !== "scheduled") throw new Error("Only scheduled appointments can be rescheduled. Update the appointment status first if appropriate.");
    const branch = this.db.prepare("SELECT id FROM branches WHERE id=? AND practice_id=? AND is_active=1").get(branchId, actor.practiceId);
    if (!branch) throw new Error("Choose an active branch from this clinic.");
    const patient = this.db.prepare("SELECT id FROM patients WHERE id=? AND practice_id=? AND active=1 AND archived_at IS NULL").get(appointment.patientId, actor.practiceId);
    if (!patient) throw new Error("The appointment patient is no longer active.");
    if (dentistId) {
      const dentist = this.db.prepare("SELECT m.local_user_id FROM practice_members m JOIN local_users u ON u.id=m.local_user_id WHERE m.practice_id=? AND m.local_user_id=? AND m.role='dentist' AND m.active=1 AND u.active=1 LIMIT 1").get(actor.practiceId, dentistId);
      if (!dentist) throw new Error("Choose an active dentist from this clinic.");
    }
    const auditId = randomUUID();
    const now = new Date().toISOString();
    const update = this.db.transaction(() => {
      if (dentistId) {
        const conflict = this.db.prepare("SELECT id FROM appointments WHERE practice_id=? AND dentist_user_id=? AND id<>? AND status NOT IN ('cancelled','no_show') AND starts_at<? AND ends_at>? LIMIT 1")
          .get(actor.practiceId, dentistId, appointmentId, endsAt, startsAt);
        if (conflict) throw new Error("This dentist already has an appointment during that time.");
      }
      const saved = this.db.prepare("UPDATE appointments SET branch_id=?,dentist_user_id=?,starts_at=?,ends_at=?,reason=? WHERE id=? AND practice_id=? AND status='scheduled'")
        .run(branchId, dentistId, startsAt, endsAt, reason || null, appointmentId, actor.practiceId);
      if (!saved.changes) throw new Error("Appointment is no longer scheduled and could not be rescheduled.");
      this.db.prepare("INSERT INTO audit_logs(id,practice_id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,'APPOINTMENT_RESCHEDULED','appointment',?,?,?)")
        .run(auditId, actor.practiceId, actor.userId, appointmentId, JSON.stringify({ branchId, dentistUserId: dentistId, startsAt, endsAt, durationMinutes: duration, reason }), now);
      enqueueSyncEventInTransaction(this.db, actor, {
        aggregateType: "APPOINTMENT", aggregateId: appointmentId, eventType: "APPOINTMENT_RESCHEDULED", createdAt: now,
        payload: { appointmentId, branchId, dentistUserId: dentistId, startsAt, endsAt,
          reason: reason || null, updatedAt: now }
      });
    });
    try { update.immediate(); }
    catch (error) {
      if (String(error.message).includes("dentist appointment overlaps")) throw new Error("This dentist's schedule was just booked for an overlapping time. Refresh and choose another time.");
      throw error;
    }
    return { id: appointmentId, startsAt, endsAt, status: "scheduled" };
  }

  updateStatus(input) {
    const actor = this.requireManager();
    const appointmentId = String(input && input.appointmentId || "").trim();
    const status = String(input && input.status || "").trim();
    if (!appointmentId || !STATUSES.has(status)) throw new Error("Invalid appointment update.");
    const appointment = this.db.prepare("SELECT id, dentist_user_id AS dentistUserId, starts_at AS startsAt, ends_at AS endsAt FROM appointments WHERE id = ? AND practice_id = ?")
      .get(appointmentId, actor.practiceId);
    if (!appointment) throw new Error("Appointment not found in the active clinic.");

    const auditId = randomUUID();
    const now = new Date().toISOString();
    const update = this.db.transaction(() => {
      if (appointment.dentistUserId && !["cancelled", "no_show"].includes(status)) {
        const conflict = this.db.prepare(`
          SELECT id FROM appointments
          WHERE practice_id = ? AND dentist_user_id = ? AND id <> ?
            AND status NOT IN ('cancelled', 'no_show')
            AND starts_at < ? AND ends_at > ?
          LIMIT 1
        `).get(actor.practiceId, appointment.dentistUserId, appointmentId, appointment.endsAt, appointment.startsAt);
        if (conflict) throw new Error("This status change conflicts with another dentist appointment.");
      }
      this.db.prepare("UPDATE appointments SET status = ? WHERE id = ? AND practice_id = ?")
        .run(status, appointmentId, actor.practiceId);
      this.db.prepare(`
        INSERT INTO audit_logs(id, practice_id, actor_user_id, action, entity_type, entity_id, details_json, created_at)
        VALUES (?, ?, ?, 'APPOINTMENT_STATUS_UPDATED', 'appointment', ?, ?, ?)
      `).run(auditId, actor.practiceId, actor.userId, appointmentId, JSON.stringify({ status }), now);
      enqueueSyncEventInTransaction(this.db, actor, {
        aggregateType: "APPOINTMENT", aggregateId: appointmentId, eventType: "APPOINTMENT_STATUS_UPDATED", createdAt: now,
        payload: { appointmentId, status, updatedAt: now }
      });
    });
    try {
      update.immediate();
    } catch (error) {
      if (String(error.message).includes("dentist appointment overlaps")) {
        throw new Error("This status change would create an overlapping dentist booking. Review the schedule first.");
      }
      throw error;
    }
    return { id: appointmentId, status };
  }
}

module.exports = { AppointmentService, parseIndiaLocalDateTime };
