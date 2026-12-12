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

test("multiple interrupted-restore folders are preserved for explicit recovery", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-dir-ambiguous-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const first = path.join(root, "clinic-data.pre-restore-2026-12-08-a");
  const second = path.join(root, "clinic-data.pre-restore-2026-12-09-b");
  fs.mkdirSync(first);
  fs.mkdirSync(second);
  fs.writeFileSync(path.join(first, "clinic.sqlite"), "older");
  fs.writeFileSync(path.join(second, "clinic.sqlite"), "newer");
  assert.throws(() => resolveClinicDataDirectory(root), /Multiple previous clinic data folders/);
  assert.equal(fs.readFileSync(path.join(first, "clinic.sqlite"), "utf8"), "older");
  assert.equal(fs.readFileSync(path.join(second, "clinic.sqlite"), "utf8"), "newer");
  assert.equal(fs.existsSync(path.join(root, "clinic-data")), false);
});

test("symlinked current clinic directory is rejected without following it", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-dir-current-link-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const target = path.join(root, "target");
  fs.mkdirSync(target);
  fs.writeFileSync(path.join(target, "clinic.sqlite"), "keep");
  try { fs.symlinkSync(target, path.join(root, "clinic-data"), "junction"); }
  catch (error) { t.skip("This Windows environment does not permit directory symbolic links: " + error.message); return; }
  assert.throws(() => resolveClinicDataDirectory(root), /real directory/);
  assert.equal(fs.readFileSync(path.join(target, "clinic.sqlite"), "utf8"), "keep");
});

test("symlinked recovery folder is rejected without following or moving its target", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-dir-recovery-link-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const target = path.join(root, "target");
  fs.mkdirSync(target);
  fs.writeFileSync(path.join(target, "clinic.sqlite"), "keep");
  try { fs.symlinkSync(target, path.join(root, "clinic-data.pre-restore-link"), "junction"); }
  catch (error) { t.skip("This Windows environment does not permit directory symbolic links: " + error.message); return; }
  assert.throws(() => resolveClinicDataDirectory(root), /real directory/);
  assert.equal(fs.readFileSync(path.join(target, "clinic.sqlite"), "utf8"), "keep");
});

test("symlinked legacy database is rejected without moving its target", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-dir-legacy-link-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const target = path.join(root, "database-target");
  fs.writeFileSync(target, "keep");
  fs.writeFileSync(path.join(root, "database-key.v1.json"), "protected-key");
  try { fs.symlinkSync(target, path.join(root, "clinic.sqlite")); }
  catch (error) { t.skip("This Windows environment does not permit file symbolic links: " + error.message); return; }
  assert.throws(() => resolveClinicDataDirectory(root), /regular file/);
  assert.equal(fs.readFileSync(target, "utf8"), "keep");
  assert.equal(fs.existsSync(path.join(root, "database-key.v1.json")), true);
});
