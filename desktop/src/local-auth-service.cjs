const { randomBytes, randomUUID, scryptSync, timingSafeEqual } = require("node:crypto");

const DUMMY_SALT = Buffer.from("8f5b8f21a72b4f5c9b7d5a1e2c3f4a5b", "hex");
const MAX_FAILURES = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

function normalizeUsername(value) {
  return String(value || "").trim().toLowerCase();
}

function hashPassword(password, salt) {
  return scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
}

function validateIdentity({ username, fullName, clinicName, password }) {
  const normalized = normalizeUsername(username);
  if (!/^[a-z0-9._-]{3,64}$/.test(normalized)) throw new Error("Username must be 3–64 characters: letters, numbers, dot, dash or underscore.");
  if (String(fullName || "").trim().length < 2 || String(fullName).trim().length > 120) throw new Error("Enter the owner's full name.");
  if (String(clinicName || "").trim().length < 2 || String(clinicName).trim().length > 120) throw new Error("Enter the clinic name.");
  if (typeof password !== "string" || password.length < 12 || password.length > 128) throw new Error("Password must be 12–128 characters.");
  return normalized;
}

class LocalAuthService {
  constructor(db) {
    this.db = db;
    this.session = null;
    this.failures = new Map();
  }

  hasOwner() {
    return this.db.prepare("SELECT 1 FROM local_users LIMIT 1").get() !== undefined;
  }

  getAuthState() {
    return { hasOwner: this.hasOwner(), session: this.session ? { ...this.session } : null };
  }

  bootstrapOwner(input) {
    const usernameNorm = validateIdentity(input);
    if (this.hasOwner()) throw new Error("Initial clinic setup has already been completed.");
    const now = new Date().toISOString();
    const practiceId = randomUUID();
    const userId = randomUUID();
    const memberId = randomUUID();
    const branchId = randomUUID();
    const auditId = randomUUID();
    const salt = randomBytes(16);
    const passwordHash = hashPassword(input.password, salt);

    const create = this.db.transaction(() => {
      if (this.hasOwner()) throw new Error("Initial clinic setup has already been completed.");
      this.db.prepare("INSERT INTO practices(id, name, created_at) VALUES (?, ?, ?)")
        .run(practiceId, String(input.clinicName).trim(), now);
      this.db.prepare(`
        INSERT INTO local_users(id, username, username_norm, full_name, password_salt_hex, password_hash_hex, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(userId, String(input.username).trim(), usernameNorm, String(input.fullName).trim(), salt.toString("hex"), passwordHash.toString("hex"), now);
      this.db.prepare("INSERT INTO practice_members(id, practice_id, local_user_id, role, created_at) VALUES (?, ?, ?, 'owner', ?)")
        .run(memberId, practiceId, userId, now);
      this.db.prepare("INSERT INTO branches(id, practice_id, name, created_at) VALUES (?, ?, 'Main Branch', ?)")
        .run(branchId, practiceId, now);
      this.db.prepare(`
        INSERT INTO audit_logs(id, practice_id, actor_user_id, action, entity_type, entity_id, details_json, created_at)
        VALUES (?, ?, ?, 'CLINIC_BOOTSTRAPPED', 'practice', ?, ?, ?)
      `).run(auditId, practiceId, userId, practiceId, JSON.stringify({ ownerUserId: userId, defaultBranchId: branchId }), now);
    });
    create();

    this.session = { userId, practiceId, role: "owner", username: String(input.username).trim(), fullName: String(input.fullName).trim(), clinicName: String(input.clinicName).trim() };
    return { ...this.session };
  }

  login(input) {
    const usernameNorm = normalizeUsername(input && input.username);
    const now = Date.now();
    const attempt = this.failures.get(usernameNorm) || { count: 0, firstAt: now };
    if (now - attempt.firstAt > LOCKOUT_MS) {
      attempt.count = 0;
      attempt.firstAt = now;
    }
    if (attempt.count >= MAX_FAILURES) throw new Error("Too many failed sign-in attempts. Wait 15 minutes and try again.");

    const row = this.db.prepare(`
      SELECT u.id AS user_id, u.username, u.username_norm, u.full_name, u.password_salt_hex, u.password_hash_hex,
             u.active AS user_active, m.practice_id, m.role, m.active AS member_active, p.name AS clinic_name, p.active AS practice_active
      FROM local_users u
      JOIN practice_members m ON m.local_user_id = u.id
      JOIN practices p ON p.id = m.practice_id
      WHERE u.username_norm = ?
      LIMIT 1
    `).get(usernameNorm);

    const password = input && typeof input.password === "string" ? input.password : "";
    const salt = row ? Buffer.from(row.password_salt_hex, "hex") : DUMMY_SALT;
    const expected = row ? Buffer.from(row.password_hash_hex, "hex") : hashPassword("invalid-login-placeholder", DUMMY_SALT);
    const actual = hashPassword(password, salt);
    const validPassword = expected.length === actual.length && timingSafeEqual(expected, actual);
    if (!row || !validPassword || !row.user_active || !row.member_active || !row.practice_active) {
      attempt.count += 1;
      this.failures.set(usernameNorm, attempt);
      throw new Error("Invalid username or password, or this local account is inactive.");
    }

    this.failures.delete(usernameNorm);
    this.session = { userId: row.user_id, practiceId: row.practice_id, role: row.role, username: row.username, fullName: row.full_name, clinicName: row.clinic_name };
    return { ...this.session };
  }

  requireActiveSession() {
    if (!this.session) throw new Error("Sign in to continue.");
    const active = this.db.prepare(`
      SELECT m.role, p.name AS clinic_name
      FROM practice_members m
      JOIN local_users u ON u.id = m.local_user_id
      JOIN practices p ON p.id = m.practice_id
      WHERE m.id IS NOT NULL AND m.practice_id = ? AND m.local_user_id = ?
        AND m.active = 1 AND u.active = 1 AND p.active = 1
      LIMIT 1
    `).get(this.session.practiceId, this.session.userId);
    if (!active) {
      this.session = null;
      throw new Error("Local clinic access is inactive. Sign in again or contact the clinic owner.");
    }
    this.session.role = active.role;
    this.session.clinicName = active.clinic_name;
    return { ...this.session };
  }

  logout() {
    this.session = null;
    return true;
  }
}

module.exports = { LocalAuthService };
