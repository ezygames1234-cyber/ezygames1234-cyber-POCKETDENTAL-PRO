const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { resolveClinicDataDirectory } = require("../src/data-directory.cjs");

test("data directory recovers previous clinic folder after interrupted restore swap", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-dir-recovery-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const previous = path.join(root, "clinic-data.pre-restore-2026-12-08");
  fs.mkdirSync(previous);
  fs.writeFileSync(path.join(previous, "clinic.sqlite"), "encrypted-fixture");
  const resolved = resolveClinicDataDirectory(root);
  assert.equal(resolved, path.join(root, "clinic-data"));
  assert.equal(fs.readFileSync(path.join(resolved, "clinic.sqlite"), "utf8"), "encrypted-fixture");
});

test("legacy POC database and DPAPI key move together into clinic-data", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-dir-legacy-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "clinic.sqlite"), "encrypted-db");
  fs.writeFileSync(path.join(root, "database-key.v1.json"), "protected-key");
  const resolved = resolveClinicDataDirectory(root);
  assert.equal(fs.readFileSync(path.join(resolved, "clinic.sqlite"), "utf8"), "encrypted-db");
  assert.equal(fs.readFileSync(path.join(resolved, "database-key.v1.json"), "utf8"), "protected-key");
  assert.equal(fs.existsSync(path.join(root, "clinic.sqlite")), false);
});

test("partial legacy storage refuses to create an empty clinic over existing files", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-dir-partial-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "clinic.sqlite"), "encrypted-db");
  assert.throws(() => resolveClinicDataDirectory(root), /incomplete/);
});
