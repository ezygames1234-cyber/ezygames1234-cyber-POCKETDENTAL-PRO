const { createHash, randomUUID, timingSafeEqual } = require("node:crypto");
const { createPasswordHash, hashPassword, CURRENT_PASSWORD_HASH_VERSION } = require("./password-hash.cjs");

const MAX_FAILURES = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000;

function normalizeUsername(value) {
  return String(value || "").trim().toLowerCase();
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
  }

  hasOwner() {
    return this.db.prepare("SELECT 1 FROM local_users LIMIT 1").get() !== undefined;
  }

  getAuthState() {
    let activeSession = null;
    if (this.session) {
      try { activeSession = this.requireActiveSession(); } catch { activeSession = null; }
    }
    if (activeSession) delete activeSession.lastActivityAt;
    return { hasOwner: this.hasOwner(), session: activeSession };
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
    const supportsPasswordHashVersion = this.db.pragma("table_info(local_users)").some((column) => column.name === "password_hash_version");
    const credentials = createPasswordHash(input.password, supportsPasswordHashVersion ? CURRENT_PASSWORD_HASH_VERSION : 1);

    const create = this.db.transaction(() => {
      if (this.hasOwner()) throw new Error("Initial clinic setup has already been completed.");
      this.db.prepare("INSERT INTO practices(id, name, created_at) VALUES (?, ?, ?)")
        .run(practiceId, String(input.clinicName).trim(), now);
      if (supportsPasswordHashVersion) {
        this.db.prepare("INSERT INTO local_users(id, username, username_norm, full_name, password_salt_hex, password_hash_hex, password_hash_version, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
          .run(userId, String(input.username).trim(), usernameNorm, String(input.fullName).trim(), credentials.salt, credentials.hash, credentials.version, now);
      } else {
        // Historical schema snapshots predate the version column; store a profile-1 hash until migration 0031 applies.
        this.db.prepare("INSERT INTO local_users(id, username, username_norm, full_name, password_salt_hex, password_hash_hex, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
          .run(userId, String(input.username).trim(), usernameNorm, String(input.fullName).trim(), credentials.salt, credentials.hash, now);
      }
      this.db.prepare("INSERT INTO practice_members(id, practice_id, local_user_id, role, created_at) VALUES (?, ?, ?, 'owner', ?)")
        .run(memberId, practiceId, userId, now);
      const branchColumns = this.db.pragma("table_info(branches)");
      if (branchColumns.some((column) => column.name === "created_by")) {
        this.db.prepare("INSERT INTO branches(id, practice_id, name, created_at, created_by) VALUES (?, ?, 'Main Branch', ?, ?)")
          .run(branchId, practiceId, now, userId);
      } else {
        // Keep historical migration fixtures and pre-0028 schema snapshots bootstrappable.
        // Normal application startup applies every migration before owner bootstrap.
        this.db.prepare("INSERT INTO branches(id, practice_id, name, created_at) VALUES (?, ?, 'Main Branch', ?)")
          .run(branchId, practiceId, now);
      }
      this.db.prepare(`
        INSERT INTO audit_logs(id, practice_id, actor_user_id, action, entity_type, entity_id, details_json, created_at)
        VALUES (?, ?, ?, 'CLINIC_BOOTSTRAPPED', 'practice', ?, ?, ?)
      `).run(auditId, practiceId, userId, practiceId, JSON.stringify({ ownerUserId: userId, defaultBranchId: branchId }), now);
    });
    create();

    this.session = { userId, practiceId, role: "owner", username: String(input.username).trim(), fullName: String(input.fullName).trim(), clinicName: String(input.clinicName).trim(), lastActivityAt: Date.now() };
    return { ...this.session };
  }

  login(input) {
    const suppliedUsername = input && typeof input.username === "string" ? input.username : "";
    if (suppliedUsername.length > 256) throw new Error("Invalid username or password, or this local account is inactive.");
    const usernameNorm = normalizeUsername(suppliedUsername);
    if (!/^[a-z0-9._-]{3,64}$/.test(usernameNorm)) {
      throw new Error("Invalid username or password, or this local account is inactive.");
    }
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    // Store a one-way username key rather than duplicating the login name in
    // the security table. Lockout state survives application restarts.
    const usernameKey = createHash("sha256").update(usernameNorm).digest("hex");
    const storedAttempt = this.db.prepare(
      "SELECT failure_count, first_failure_at, locked_until FROM local_login_attempts WHERE username_key = ?"
    ).get(usernameKey);
    let attempt = { count: 0, firstAt: now };
    if (storedAttempt) {
      const firstAt = Date.parse(storedAttempt.first_failure_at);
      const lockedUntil = storedAttempt.locked_until ? Date.parse(storedAttempt.locked_until) : 0;
      if (Number.isFinite(lockedUntil) && lockedUntil > now) {
        throw new Error("Too many failed sign-in attempts. Wait 15 minutes and try again.");
      }
      if (Number.isFinite(firstAt) && now - firstAt <= LOCKOUT_MS) {
        attempt = { count: storedAttempt.failure_count, firstAt };
      } else {
        this.db.prepare("DELETE FROM local_login_attempts WHERE username_key = ?").run(usernameKey);
      }
    }

    const supportsPasswordHashVersion = this.db.pragma("table_info(local_users)").some((column) => column.name === "password_hash_version");
    const passwordHashVersionField = supportsPasswordHashVersion ? "u.password_hash_version" : "1 AS password_hash_version";
    const row = this.db.prepare(`
      SELECT u.id AS user_id, u.username, u.username_norm, u.full_name, u.password_salt_hex, u.password_hash_hex, ${passwordHashVersionField},
             u.active AS user_active, m.practice_id, m.role, m.active AS member_active, p.name AS clinic_name, p.active AS practice_active
      FROM local_users u
      JOIN practice_members m ON m.local_user_id = u.id
      JOIN practices p ON p.id = m.practice_id
      WHERE u.username_norm = ?
      LIMIT 1
    `).get(usernameNorm);

    // Match the bootstrap password limit before invoking synchronous scrypt.
    // Oversized IPC input is treated as a failed credential, not hashed unboundedly.
    const suppliedPassword = input && typeof input.password === "string" ? input.password : "";
    const password = suppliedPassword.length <= 128 ? suppliedPassword : "";
    const passwordHashVersion = row ? Number(row.password_hash_version) : CURRENT_PASSWORD_HASH_VERSION;
    const salt = row ? Buffer.from(row.password_salt_hex, "hex") : Buffer.from("8f5b8f21a72b4f5c9b7d5a1e2c3f4a5b", "hex");
    const expected = row ? Buffer.from(row.password_hash_hex, "hex") : hashPassword("invalid-login-placeholder", salt, CURRENT_PASSWORD_HASH_VERSION);
    const actual = hashPassword(password, salt, passwordHashVersion);
    const validPassword = expected.length === actual.length && timingSafeEqual(expected, actual);
    if (!row || !validPassword || !row.user_active || !row.member_active || !row.practice_active) {
      const count = attempt.count + 1;
      const firstFailureAt = new Date(attempt.firstAt).toISOString();
      const lockedUntil = count >= MAX_FAILURES ? new Date(now + LOCKOUT_MS).toISOString() : null;
      this.db.prepare(`
        INSERT INTO local_login_attempts(username_key, failure_count, first_failure_at, locked_until, updated_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(username_key) DO UPDATE SET
          failure_count = excluded.failure_count,
          first_failure_at = excluded.first_failure_at,
          locked_until = excluded.locked_until,
          updated_at = excluded.updated_at
      `).run(usernameKey, count, firstFailureAt, lockedUntil, nowIso);
      throw new Error("Invalid username or password, or this local account is inactive.");
    }

    if (passwordHashVersion < CURRENT_PASSWORD_HASH_VERSION) {
      const upgraded = createPasswordHash(password);
      const upgrade = this.db.transaction(() => {
        const changed = this.db.prepare("UPDATE local_users SET password_salt_hex=?, password_hash_hex=?, password_hash_version=? WHERE id=? AND password_hash_version=?")
          .run(upgraded.salt, upgraded.hash, upgraded.version, row.user_id, passwordHashVersion);
        if (changed.changes !== 1) throw new Error("Local account credentials changed during sign-in. Please retry.");
        this.db.prepare("INSERT INTO audit_logs(id, practice_id, actor_user_id, action, entity_type, entity_id, details_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
          .run(randomUUID(), row.practice_id, row.user_id, "LOCAL_PASSWORD_HASH_UPGRADED", "local_user", row.user_id, JSON.stringify({ fromVersion: passwordHashVersion, toVersion: upgraded.version }), nowIso);
      });
      upgrade.immediate();
    }

    this.db.prepare("DELETE FROM local_login_attempts WHERE username_key = ?").run(usernameKey);
    this.session = { userId: row.user_id, practiceId: row.practice_id, role: row.role, username: row.username, fullName: row.full_name, clinicName: row.clinic_name, lastActivityAt: Date.now() };
    return { ...this.session };
  }

  requireActiveSession() {
    if (!this.session) throw new Error("Sign in to continue.");
    if (!Number.isFinite(this.session.lastActivityAt) || Date.now() - this.session.lastActivityAt > SESSION_IDLE_TIMEOUT_MS) {
      this.session = null;
      throw new Error("Your local session expired after 30 minutes of inactivity. Sign in again.");
    }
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
    this.session.lastActivityAt = Date.now();
    return { ...this.session };
  }

  logout() {
    this.session = null;
    return true;
  }
}

module.exports = { LocalAuthService };
