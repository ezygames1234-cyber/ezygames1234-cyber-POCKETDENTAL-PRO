const fs = require("node:fs");
const path = require("node:path");
const { randomUUID, createHash, randomBytes, createCipheriv, createDecipheriv, hkdfSync } = require("node:crypto");
const { enqueueSyncEventInTransaction } = require("./local-sync-event-writer.cjs");

const READ_ROLES = new Set(["owner", "admin", "dentist", "assistant"]);
const WRITE_ROLES = new Set(["owner", "admin", "dentist", "assistant"]);
const MAX_BYTES = 20 * 1024 * 1024;
const IMAGE_TYPES = new Set(["RVG", "OPG", "CBCT", "INTRAORAL_PHOTO", "OTHER"]);
const ADULT_FDI = new Set(Array.from({length:4},(_,q)=>Array.from({length:8},(_,i)=>String((q+1)*10+i+1))).flat());
const PRIMARY_FDI = new Set(["51","52","53","54","55","61","62","63","64","65","71","72","73","74","75","81","82","83","84","85"]);

function validateRadiographInput(input) {
  if (input === undefined || input === null) return {};
  if (typeof input !== "object" || Array.isArray(input) || Buffer.isBuffer(input)) {
    throw new TypeError("Radiograph details must be a plain object.");
  }
  const prototype = Object.getPrototypeOf(input);
  if (prototype !== Object.prototype && prototype !== null) {
    throw new TypeError("Radiograph details must be a plain object.");
  }
  for (const field of ["filePath", "imageType", "label", "fdiCode", "chartSessionId"]) {
    const value = input[field];
    if (value !== undefined && value !== null && typeof value !== "string") {
      throw new TypeError(`Radiograph ${field} must be text.`);
    }
  }
  return input;
}

function detectImageMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) throw new Error("The selected file is not a supported dental image.");
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]))) return "image/png";
  if (buffer.toString("ascii",0,4) === "RIFF" && buffer.toString("ascii",8,12) === "WEBP") return "image/webp";
  throw new Error("Only genuine JPEG, PNG and WebP images are supported. SVG and other file types are blocked.");
}

class RadiographService {
  constructor(db, authService, databaseKey) {
    if (!Buffer.isBuffer(databaseKey) || databaseKey.length !== 32) throw new TypeError("Radiograph encryption key must be 32 bytes.");
    this.db = db;
    this.authService = authService;
    this.encryptionKey = Buffer.from(hkdfSync("sha256", databaseKey, Buffer.from("POCKETDENTAL-PRO-RADIOGRAPH-VAULT-v1"), Buffer.from("encrypted-clinic-radiographs"), 32));
  }

  requirePatient(patientId, roles = READ_ROLES) {
    const actor = this.authService.requireActiveSession();
    if (!roles.has(actor.role)) throw new Error("Your clinic role cannot access radiographs.");
    const patient = this.db.prepare("SELECT id FROM patients WHERE id = ? AND practice_id = ? AND active = 1 AND archived_at IS NULL LIMIT 1")
      .get(patientId, actor.practiceId);
    if (!patient) throw new Error("Patient not found in the active clinic.");
    return { actor, patient };
  }

  addFromFile(patientId, input) {
    const { actor, patient } = this.requirePatient(patientId, WRITE_ROLES);
    input = validateRadiographInput(input);
    const filePath = input.filePath || "";
    if (!filePath.trim()) throw new Error("Choose a dental image file.");

    let pathStat;
    try {
      pathStat = fs.lstatSync(filePath);
    } catch (error) {
      if (error && error.code === "ENOENT") throw new Error("The selected dental image file no longer exists.");
      throw error;
    }
    if (!pathStat.isFile() || pathStat.isSymbolicLink()) {
      throw new Error("The selected dental image must be a regular file, not a symbolic link or special file.");
    }

    let descriptor;
    try {
      const flags = fs.constants.O_RDONLY |
        (typeof fs.constants.O_NOFOLLOW === "number" ? fs.constants.O_NOFOLLOW : 0);
      descriptor = fs.openSync(filePath, flags);
      const openedStat = fs.fstatSync(descriptor);
      if (!openedStat.isFile() || openedStat.size < 1 || openedStat.size > MAX_BYTES) {
        throw new Error("Dental images must be between 1 byte and 20 MB.");
      }
      // Detect replacement between lstat and open; never accept a different
      // file object than the one the user selected.
      if (pathStat.dev !== openedStat.dev || pathStat.ino !== openedStat.ino) {
        throw new Error("The selected dental image changed while it was being opened. Choose it again.");
      }
      const buffer = fs.readFileSync(descriptor);
      if (buffer.length !== openedStat.size || buffer.length < 1 || buffer.length > MAX_BYTES) {
        throw new Error("The selected dental image changed or exceeded the 20 MB limit while being read.");
      }
      return this.addBuffer(patient.id, input, buffer);
    } finally {
      if (descriptor !== undefined) fs.closeSync(descriptor);
    }
  }

  addBuffer(patientId, input, buffer) {
    const { actor, patient } = this.requirePatient(patientId, WRITE_ROLES);
    input = validateRadiographInput(input);
    if (!Buffer.isBuffer(buffer) || buffer.length < 1 || buffer.length > MAX_BYTES) throw new Error("Dental images must be between 1 byte and 20 MB.");
    const mimeType = detectImageMime(buffer);
    const imageType = String(input && input.imageType || "RVG").trim().toUpperCase() || "RVG";
    const label = String(input && input.label || "").trim() || "Dental radiograph";
    const fdiCode = String(input && input.fdiCode || "").trim() || null;
    const chartSessionId = String(input && input.chartSessionId || "").trim() || null;
    if (!IMAGE_TYPES.has(imageType) || label.length > 160) throw new Error("Choose a supported image type and keep the label within 160 characters.");
    if (fdiCode && !ADULT_FDI.has(fdiCode) && !PRIMARY_FDI.has(fdiCode)) throw new Error("Enter a valid adult or primary FDI tooth number.");
    if (chartSessionId) {
      const session = this.db.prepare("SELECT id FROM tooth_chart_sessions WHERE id=? AND practice_id=? AND patient_id=? AND status='OPEN'").get(chartSessionId, actor.practiceId, patient.id);
      if (!session) throw new Error("Choose an open examination belonging to this patient before linking the X-ray.");
    }
    const id = randomUUID();
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.encryptionKey, iv);
    const ciphertext = Buffer.concat([cipher.update(buffer), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const digest = createHash("sha256").update(buffer).digest("hex");
    const now = new Date().toISOString();
    const auditId = randomUUID();
    const insert = this.db.transaction(() => {
      this.db.prepare(`INSERT INTO patient_radiographs(
        id, practice_id, patient_id, fdi_code, image_type, label, mime_type, byte_size,
        iv, auth_tag, ciphertext, sha256, uploaded_by, uploaded_at, tooth_chart_session_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
        id, actor.practiceId, patient.id, fdiCode, imageType, label, mimeType, buffer.length,
        iv, authTag, ciphertext, digest, actor.userId, now, chartSessionId
      );
      this.db.prepare(`INSERT INTO audit_logs(id, practice_id, actor_user_id, action, entity_type, entity_id, details_json, created_at)
        VALUES (?, ?, ?, 'RADIOGRAPH_UPLOADED', 'patient', ?, ?, ?)`).run(
        auditId, actor.practiceId, actor.userId, patient.id,
        JSON.stringify({ radiographId: id, imageType, mimeType, byteSize: buffer.length, fdiCode, chartSessionId }), now
      );
      enqueueSyncEventInTransaction(this.db, actor, {
        aggregateType: "RADIOGRAPH", aggregateId: id, eventType: "RADIOGRAPH_UPLOADED", createdAt: now,
        payload: {
          radiographId: id, patientId: patient.id, imageType, label, mimeType,
          byteSize: buffer.length, fdiCode, chartSessionId, sha256: digest,
          uploadedAt: now, uploadedBy: actor.userId
        }
      });
    });
    insert.immediate();
    return { id, patientId: patient.id, imageType, label, mimeType, byteSize: buffer.length, fdiCode, chartSessionId, sha256: digest, uploadedAt: now };
  }

  list(patientId) {
    const { actor, patient } = this.requirePatient(patientId);
    return this.db.prepare(`SELECT r.id, r.fdi_code AS fdiCode, r.image_type AS imageType,
      r.label, r.mime_type AS mimeType, r.byte_size AS byteSize, r.sha256,
      r.tooth_chart_session_id AS chartSessionId, r.uploaded_at AS uploadedAt, u.full_name AS uploadedBy
      FROM patient_radiographs r JOIN local_users u ON u.id = r.uploaded_by
      WHERE r.practice_id = ? AND r.patient_id = ?
      ORDER BY r.uploaded_at DESC LIMIT 200`).all(actor.practiceId, patient.id);
  }

  get(patientId, radiographId) {
    if (typeof radiographId !== "string" || !radiographId.trim()) {
      throw new TypeError("Radiograph ID must be text.");
    }
    const { actor, patient } = this.requirePatient(patientId);
    const row = this.db.prepare(`SELECT id, fdi_code AS fdiCode, image_type AS imageType,
      label, mime_type AS mimeType, byte_size AS byteSize, iv, auth_tag AS authTag,
      ciphertext, sha256, tooth_chart_session_id AS chartSessionId, uploaded_at AS uploadedAt
      FROM patient_radiographs WHERE id = ? AND practice_id = ? AND patient_id = ?`)
      .get(radiographId, actor.practiceId, patient.id);
    if (!row) throw new Error("Radiograph not found for this patient.");
    try {
      const decipher = createDecipheriv("aes-256-gcm", this.encryptionKey, row.iv);
      decipher.setAuthTag(row.authTag);
      const image = Buffer.concat([decipher.update(row.ciphertext), decipher.final()]);
      if (image.length !== row.byteSize || createHash("sha256").update(image).digest("hex") !== row.sha256) {
        throw new Error("Radiograph integrity check failed.");
      }
      return { id: row.id, fdiCode: row.fdiCode, imageType: row.imageType, label: row.label, mimeType: row.mimeType, byteSize: row.byteSize, chartSessionId: row.chartSessionId, uploadedAt: row.uploadedAt, base64: image.toString("base64") };
    } catch {
      throw new Error("Radiograph decryption or integrity verification failed.");
    }
  }
}

module.exports = { RadiographService, detectImageMime, MAX_BYTES };
