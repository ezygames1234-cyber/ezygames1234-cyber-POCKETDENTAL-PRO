const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { openEncryptedDatabase } = require("../src/local-database.cjs");

test("encrypted database persists data and rejects an incorrect key", (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-db-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const filename = path.join(folder, "clinic.db");
  const key = randomBytes(32);
  const sentinel = "SYNTHETIC-POCKETDENTAL-ENCRYPTION-CHECK-7f91";

  const db = openEncryptedDatabase(filename, key);
  db.exec("CREATE TABLE synthetic_check (id INTEGER PRIMARY KEY, value TEXT NOT NULL)");
  db.prepare("INSERT INTO synthetic_check(value) VALUES (?)").run(sentinel);
  assert.equal(db.pragma("foreign_keys", { simple: true }), 1);
  assert.equal(db.pragma("journal_mode", { simple: true }).toLowerCase(), "wal");
  db.close();

  const bytes = fs.readFileSync(filename);
  assert.equal(bytes.includes(Buffer.from(sentinel, "utf8")), false, "database file must not expose plaintext fixture");
  const reopened = openEncryptedDatabase(filename, key);
  assert.equal(reopened.prepare("SELECT value FROM synthetic_check WHERE id = 1").get().value, sentinel);
  reopened.close();

  const wrongKey = randomBytes(32);
  assert.throws(() => openEncryptedDatabase(filename, wrongKey));
});

test("database refuses missing or malformed encryption keys", () => {
  assert.throws(() => openEncryptedDatabase(path.join(os.tmpdir(), "not-created.db"), Buffer.alloc(0)), /32 random bytes/);
});
