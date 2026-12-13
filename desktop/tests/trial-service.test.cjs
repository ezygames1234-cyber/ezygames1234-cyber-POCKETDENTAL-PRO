const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { getTrialStatus, TRIAL_DAYS } = require("../src/trial-service.cjs");

function mockStorage() {
  return {
    async isAsyncEncryptionAvailable() { return true; },
    async encryptStringAsync(value) { return Buffer.from("dpapi-mock:" + value, "utf8"); },
    async decryptStringAsync(buffer) {
      const value = buffer.toString("utf8");
      if (!value.startsWith("dpapi-mock:")) throw new Error("profile mismatch");
      return { result: value.slice("dpapi-mock:".length), shouldReEncrypt: false };
    }
  };
}
function tempFolder(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-trial-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  return folder;
}

test("starts a persistent 90-day trial on first launch and preserves its start", async (t) => {
  const folder = tempFolder(t);
  const storage = mockStorage();
  const start = Date.parse("2026-12-13T00:00:00.000Z");
  const first = await getTrialStatus(folder, storage, { now: start });
  const later = await getTrialStatus(folder, storage, { now: start + 10 * 86400000 });
  assert.equal(TRIAL_DAYS, 90);
  assert.equal(first.status, "trial");
  assert.equal(first.daysRemaining, 90);
  assert.equal(later.startedAt, first.startedAt);
  assert.equal(later.daysRemaining, 80);
  const record = fs.readFileSync(path.join(folder, "trial-state.v1.json"), "utf8");
  assert.equal(record.includes(first.startedAt), false);
});

test("reports expiry at the exact 90-day boundary without changing trial start", async (t) => {
  const folder = tempFolder(t);
  const start = Date.parse("2026-12-13T00:00:00.000Z");
  await getTrialStatus(folder, mockStorage(), { now: start });
  const expired = await getTrialStatus(folder, mockStorage(), { now: start + 90 * 86400000 });
  assert.equal(expired.status, "expired");
  assert.equal(expired.daysRemaining, 0);
});

test("detects clock rollback and does not overwrite protected last-seen state", async (t) => {
  const folder = tempFolder(t);
  const start = Date.parse("2026-12-13T00:00:00.000Z");
  const storage = mockStorage();
  await getTrialStatus(folder, storage, { now: start + 5 * 86400000 });
  const before = fs.readFileSync(path.join(folder, "trial-state.v1.json"), "utf8");
  const result = await getTrialStatus(folder, storage, { now: start + 86400000 });
  assert.equal(result.status, "clock-rollback");
  assert.equal(fs.readFileSync(path.join(folder, "trial-state.v1.json"), "utf8"), before);
});

test("fails closed for damaged or unavailable protected state", async (t) => {
  const folder = tempFolder(t);
  const filename = path.join(folder, "trial-state.v1.json");
  fs.writeFileSync(filename, "{bad");
  await assert.rejects(() => getTrialStatus(folder, mockStorage()), /damaged/);
  assert.equal(fs.readFileSync(filename, "utf8"), "{bad");
  const noEncryption = tempFolder(t);
  await assert.rejects(() => getTrialStatus(noEncryption, { async isAsyncEncryptionAvailable() { return false; } }), /cannot be protected/);
});

test("does not unlock or replace trial state under another Windows profile", async (t) => {
  const folder = tempFolder(t);
  await getTrialStatus(folder, mockStorage(), { now: Date.parse("2026-12-13T00:00:00.000Z") });
  const otherProfile = {
    async isAsyncEncryptionAvailable() { return true; },
    async decryptStringAsync() { throw new Error("DPAPI profile mismatch"); }
  };
  await assert.rejects(() => getTrialStatus(folder, otherProfile), /cannot be unlocked/);
});


test("refuses symlinked trial state without reading or replacing the target", async (t) => {
  const folder = tempFolder(t);
  const target = path.join(folder, "external-trial-state.json");
  const filename = path.join(folder, "trial-state.v1.json");
  fs.writeFileSync(target, "external protected content");
  try { fs.symlinkSync(target, filename, "file"); }
  catch (error) { t.skip("This Windows environment does not permit creating symbolic links: " + error.message); return; }
  await assert.rejects(() => getTrialStatus(folder, mockStorage(), { now: Date.parse("2026-12-13T00:00:00.000Z") }), /regular file/);
  assert.equal(fs.readFileSync(target, "utf8"), "external protected content");
});
