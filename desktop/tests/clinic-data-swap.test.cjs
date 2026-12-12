const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { swapClinicDataDirectory } = require("../src/clinic-data-swap.cjs");

test("restore swaps staging folder atomically and retains previous clinic data", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-swap-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const current = path.join(root, "clinic-data");
  const staging = path.join(root, "clinic-data.restore-staging");
  fs.mkdirSync(current);
  fs.mkdirSync(staging);
  fs.writeFileSync(path.join(current, "clinic.sqlite"), "old-encrypted-database");
  fs.writeFileSync(path.join(staging, "clinic.sqlite"), "new-encrypted-database");

  const previous = swapClinicDataDirectory(current, staging);
  assert.equal(fs.readFileSync(path.join(current, "clinic.sqlite"), "utf8"), "new-encrypted-database");
  assert.equal(fs.readFileSync(path.join(previous, "clinic.sqlite"), "utf8"), "old-encrypted-database");
  assert.equal(fs.existsSync(staging), false);
});

test("missing staging folder refuses restore without touching current clinic data", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-swap-fail-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const current = path.join(root, "clinic-data");
  fs.mkdirSync(current);
  fs.writeFileSync(path.join(current, "clinic.sqlite"), "existing-clinic-data");
  assert.throws(() => swapClinicDataDirectory(current, path.join(root, "missing-staging")), /staging directory is missing/);
  assert.equal(fs.readFileSync(path.join(current, "clinic.sqlite"), "utf8"), "existing-clinic-data");
});
