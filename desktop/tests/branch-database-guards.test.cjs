const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomBytes, randomUUID } = require("node:crypto");
const { openEncryptedDatabase } = require("../src/local-database.cjs");
const { runMigrations } = require("../src/migration-runner.cjs");
const { LocalAuthService } = require("../src/local-auth-service.cjs");
const { ClinicSettingsService } = require("../src/clinic-settings-service.cjs");

function fixture(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-branch-guards-"));
  const db = openEncryptedDatabase(path.join(folder, "clinic.sqlite"), randomBytes(32));
  t.after(() => { if (db.open) db.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  runMigrations(db, path.join(__dirname, "../migrations"));
  const auth = new LocalAuthService(db);
  const owner = auth.bootstrapOwner({
    clinicName: "Synthetic Branch Guard Clinic",
    fullName: "Synthetic Owner",
    username: "branch.guard.owner",
    password: "Synthetic-Branch-Password-123"
  });
  return { db, auth, owner, service: new ClinicSettingsService(db, auth) };
}

function addMember(db, practiceId, role, active = 1, userActive = 1) {
  const userId = randomUUID();
  const now = new Date().toISOString();
  db.prepare("INSERT INTO local_users(id,username,username_norm,full_name,password_salt_hex,password_hash_hex,active,created_at) VALUES(?,?,?,?,?,?,?,?)")
    .run(userId, "synthetic-" + userId, "synthetic-" + userId, "Synthetic " + role, "a".repeat(32), "b".repeat(128), userActive, now);
  db.prepare("INSERT INTO practice_members(id,practice_id,local_user_id,role,active,created_at) VALUES(?,?,?,?,?,?)")
    .run(randomUUID(), practiceId, userId, role, active, now);
  return userId;
}

function insertBranch(db, practiceId, name, createdBy) {
  db.prepare("INSERT INTO branches(id,practice_id,name,created_at,created_by) VALUES(?,?,?,?,?)")
    .run(randomUUID(), practiceId, name, new Date().toISOString(), createdBy);
}

test("branch creation requires an active owner/admin actor in the same clinic", (t) => {
  const { db, owner } = fixture(t);
  assert.throws(() => insertBranch(db, owner.practiceId, "Missing Actor Branch", null), /active clinic owner or administrator/);
  const dentist = addMember(db, owner.practiceId, "dentist");
  assert.throws(() => insertBranch(db, owner.practiceId, "Dentist Branch", dentist), /active clinic owner or administrator/);
  const inactiveAdmin = addMember(db, owner.practiceId, "admin", 1, 0);
  assert.throws(() => insertBranch(db, owner.practiceId, "Inactive Admin Branch", inactiveAdmin), /active clinic owner or administrator/);
  const inactiveMembershipAdmin = addMember(db, owner.practiceId, "admin", 0, 1);
  assert.throws(() => insertBranch(db, owner.practiceId, "Inactive Membership Branch", inactiveMembershipAdmin), /active clinic owner or administrator/);
  insertBranch(db, owner.practiceId, "Owner Branch", owner.userId);
  const admin = addMember(db, owner.practiceId, "admin");
  insertBranch(db, owner.practiceId, "Admin Branch", admin);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM branches WHERE name IN ('Owner Branch', 'Admin Branch')").get().n, 2);
});

test("branch creation rejects a valid owner from another clinic", (t) => {
  const { db, owner } = fixture(t);
  const otherPractice = randomUUID();
  db.prepare("INSERT INTO practices(id,name,active,created_at) VALUES(?,?,1,?)")
    .run(otherPractice, "Synthetic Other Clinic", new Date().toISOString());
  const otherOwner = addMember(db, otherPractice, "owner");
  assert.throws(() => insertBranch(db, owner.practiceId, "Cross Clinic Branch", otherOwner), /active clinic owner or administrator/);
});

test("branch updates require an active owner/admin and preserve branch identity", (t) => {
  const { db, owner, service } = fixture(t);
  service.createBranch({ name: "Branch To Rename" });
  const branch = service.get().branches.find((item) => item.name === "Branch To Rename");
  assert.throws(() => db.prepare("UPDATE branches SET name=? WHERE id=?").run("Unattributed Rename", branch.id), /active clinic owner or administrator/);
  const dentist = addMember(db, owner.practiceId, "dentist");
  assert.throws(() => db.prepare("UPDATE branches SET name=?,updated_by=? WHERE id=?").run("Dentist Rename", dentist, branch.id), /active clinic owner or administrator/);
  db.prepare("UPDATE local_users SET active=0 WHERE id=?").run(owner.userId);
  assert.throws(() => db.prepare("UPDATE branches SET name=?,updated_by=? WHERE id=?").run("Inactive Owner Rename", owner.userId, branch.id), /active clinic owner or administrator/);
  db.prepare("UPDATE local_users SET active=1 WHERE id=?").run(owner.userId);
  assert.throws(() => db.prepare("UPDATE branches SET practice_id=?,updated_by=? WHERE id=?").run(randomUUID(), owner.userId, branch.id), /active clinic owner or administrator and immutable identity/);
});

test("database prevents deactivating the last active branch or a branch with active patients", (t) => {
  const { db, owner, service } = fixture(t);
  const main = service.get().branches[0];
  assert.throws(() => db.prepare("UPDATE branches SET is_active=0,updated_by=? WHERE id=?").run(owner.userId, main.id), /at least one active branch/);
  service.createBranch({ name: "Patient Branch" });
  const branch = service.get().branches.find((item) => item.name === "Patient Branch");
  db.prepare("INSERT INTO patients(id,practice_id,patient_code,full_name,phone,phone_normalized,active,created_by,created_at,branch_id) VALUES(?,?,?,?,?,?,?,?,?,?)")
    .run(randomUUID(), owner.practiceId, "SYN-BR-001", "Synthetic Patient", "9000000001", "9000000001", 1, owner.userId, new Date().toISOString(), branch.id);
  assert.throws(() => db.prepare("UPDATE branches SET is_active=0,updated_by=? WHERE id=?").run(owner.userId, branch.id), /active patients cannot be deactivated/);
});

test("database prevents deactivating a branch with active appointments", (t) => {
  const { db, owner, service } = fixture(t);
  service.createBranch({ name: "Appointment Branch" });
  const branch = service.get().branches.find((item) => item.name === "Appointment Branch");
  const patientId = randomUUID();
  db.prepare("INSERT INTO patients(id,practice_id,patient_code,full_name,phone,phone_normalized,active,created_by,created_at,branch_id) VALUES(?,?,?,?,?,?,?,?,?,?)")
    .run(patientId, owner.practiceId, "SYN-BR-002", "Synthetic Appointment Patient", "9000000002", "9000000002", 1, owner.userId, new Date().toISOString(), branch.id);
  db.prepare("INSERT INTO appointments(id,practice_id,branch_id,patient_id,starts_at,ends_at,status,created_at) VALUES(?,?,?,?,?,?,?,?)")
    .run(randomUUID(), owner.practiceId, branch.id, patientId, "2026-12-14T10:00:00.000Z", "2026-12-14T10:30:00.000Z", "scheduled", new Date().toISOString());
  assert.throws(() => db.prepare("UPDATE branches SET is_active=0,updated_by=? WHERE id=?").run(owner.userId, branch.id), /active appointments cannot be deactivated/);
});

test("branch names are unique case-insensitively at the database boundary", (t) => {
  const { db, owner, service } = fixture(t);
  service.createBranch({ name: "North Clinic" });
  assert.throws(() => insertBranch(db, owner.practiceId, "north clinic", owner.userId), /UNIQUE constraint failed/);
});
