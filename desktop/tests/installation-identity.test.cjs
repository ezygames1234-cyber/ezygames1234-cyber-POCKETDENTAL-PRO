const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { getOrCreateInstallationIdentity } = require("../src/installation-identity.cjs");

function mockStorage() {
  return {
    async isAsyncEncryptionAvailable() { return true; },
    async encryptStringAsync(value) { return Buffer.from("dpapi-mock:" + value, "utf8"); },
    async decryptStringAsync(buffer) {
      const value = buffer.toString("utf8");
      if (!value.startsWith("dpapi-mock:")) throw new Error("invalid protected payload");
      return { result: value.slice("dpapi-mock:".length), shouldReEncrypt: false };
    }
  };
}

test("installation identity is generated once and remains stable", async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-identity-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const storage = mockStorage();
  const first = await getOrCreateInstallationIdentity(folder, storage);
  const second = await getOrCreateInstallationIdentity(folder, storage);
  assert.match(first.deviceId, /^pd1_[a-f0-9]{64}$/);
  assert.equal(first.identityType, "installation");
  assert.deepEqual(second, first);
  const record = JSON.parse(fs.readFileSync(path.join(folder, "installation-identity.v1.json"), "utf8"));
  assert.equal(record.encryptedSecretBase64.includes(first.deviceId), false);
  assert.equal(record.encryptedSecretBase64.includes("dpapi-mock:"), false);
});

test("missing OS-backed encryption fails closed without writing identity", async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-identity-no-os-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  await assert.rejects(
    () => getOrCreateInstallationIdentity(folder, { async isAsyncEncryptionAvailable() { return false; } }),
    /cannot be protected/
  );
  assert.equal(fs.existsSync(path.join(folder, "installation-identity.v1.json")), false);
});

test("damaged identity is not silently replaced", async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-identity-damaged-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const filename = path.join(folder, "installation-identity.v1.json");
  fs.writeFileSync(filename, "{not-json");
  await assert.rejects(() => getOrCreateInstallationIdentity(folder, mockStorage()), /damaged/);
  assert.equal(fs.readFileSync(filename, "utf8"), "{not-json");
});

test("identity cannot be decrypted under a different OS profile", async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-identity-profile-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  await getOrCreateInstallationIdentity(folder, mockStorage());
  const otherProfile = {
    async isAsyncEncryptionAvailable() { return true; },
    async decryptStringAsync() { throw new Error("DPAPI profile mismatch"); }
  };
  await assert.rejects(() => getOrCreateInstallationIdentity(folder, otherProfile), /cannot be unlocked/);
});
