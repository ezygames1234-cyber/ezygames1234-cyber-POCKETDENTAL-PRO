"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomBytes, randomUUID } = require("node:crypto");
const { openEncryptedDatabase } = require("../src/local-database.cjs");
const { runMigrations } = require("../src/migration-runner.cjs");
const { LocalAuthService } = require("../src/local-auth-service.cjs");

function fixture(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-audit-actor-"));
  const db = openEncryptedDatabase(path.join(folder, "clinic.sqlite"), randomBytes(32));
  t.after(() => { if (db.open) db.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  runMigrations(db, path.join(__dirname, "../migrations"));
  const auth = new LocalAuthService(db);
  const owner = auth.bootstrapOwner({ clinicName: "Synthetic Audit Actor Clinic", fullName: "Synthetic Owner", username: "audit.actor.owner", password: "Synthetic-Audit-Actor-Password-123" });
  return { db, owner };
}
function addActor(db, practiceId, { active = 1, membershipActive = 1 } = {}) {
  const id = randomUUID(), now = new Date().toISOString(), username = "audit-" + id;
  db.prepare("INSERT INTO local_users(id,username,username_norm,full_name,password_salt_hex,password_hash_hex,active,created_at) VALUES(?,?,?,?,?,?,?,?)").run(id, username, username, "Synthetic Audit Actor", "a".repeat(32), "b".repeat(128), active, now);
  db.prepare("INSERT INTO practice_members(id,practice_id,local_user_id,role,active,created_at) VALUES(?,?,?,'dentist',?,?)").run(randomUUID(), practiceId, id, membershipActive, now);
  return id;
}
function insertAudit(db, practiceId, actorId) {
  db.prepare("INSERT INTO audit_logs(id,practice_id,actor_user_id,action,entity_type,entity_id,details_json,created_at) VALUES(?,?,?,'SYNTHETIC_AUDIT_TEST','practice',?,'{}',?)").run(randomUUID(), practiceId, actorId, practiceId, new Date().toISOString());
}
test("audit logs accept active same-clinic members regardless of ordinary clinic role", (t) => {
  const { db, owner } = fixture(t);
  const dentist = addActor(db, owner.practiceId);
  insertAudit(db, owner.practiceId, owner.userId);
  insertAudit(db, owner.practiceId, dentist);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action='SYNTHETIC_AUDIT_TEST'").get().n, 2);
});
test("audit logs reject inactive users, inactive memberships and cross-clinic actors", (t) => {
  const { db, owner } = fixture(t);
  const inactiveUser = addActor(db, owner.practiceId, { active: 0 });
  const inactiveMembership = addActor(db, owner.practiceId, { membershipActive: 0 });
  const otherPractice = randomUUID();
  db.prepare("INSERT INTO practices(id,name,active,created_at) VALUES(?,?,1,?)").run(otherPractice, "Synthetic Other Audit Clinic", new Date().toISOString());
  const otherClinicActor = addActor(db, otherPractice);
  assert.throws(() => insertAudit(db, owner.practiceId, inactiveUser), /active member of the same clinic/);
  assert.throws(() => insertAudit(db, owner.practiceId, inactiveMembership), /active member of the same clinic/);
  assert.throws(() => insertAudit(db, owner.practiceId, otherClinicActor), /active member of the same clinic/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action='SYNTHETIC_AUDIT_TEST'").get().n, 0);
});
