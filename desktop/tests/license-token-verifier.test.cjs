const test = require("node:test");
const assert = require("node:assert/strict");
const { generateKeyPairSync, sign } = require("node:crypto");
const { verifySignedLicense } = require("../src/license-token-verifier.cjs");

const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const publicPem = publicKey.export({ type: "spki", format: "pem" });
const deviceId = "pd1_" + "a".repeat(64);
const now = Date.parse("2026-12-13T00:00:00.000Z");

function token(overrides = {}, key = privateKey) {
  const claims = {
    version: 1,
    algorithm: "Ed25519",
    appId: "com.svanamsofts.pocketdentalpro",
    licenseId: "license_test_0001",
    deviceId,
    issuedAt: "2026-12-01T00:00:00.000Z",
    expiresAt: "2027-12-01T00:00:00.000Z",
    features: ["desktop.offline", "reports.export"],
    ...overrides
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const signature = sign(null, Buffer.from(payload, "base64url"), key).toString("base64url");
  return payload + "." + signature;
}

test("accepts a valid issuer-signed licence bound to this device", () => {
  const result = verifySignedLicense(token(), publicPem, { deviceId, now });
  assert.equal(result.status, "valid");
  assert.equal(result.licenseId, "license_test_0001");
  assert.deepEqual(result.features, ["desktop.offline", "reports.export"]);
});

test("rejects a modified payload and a signature from another issuer", () => {
  const valid = token();
  const [payload, signature] = valid.split(".");
  const prettyPayload = Buffer.from(JSON.stringify(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")), null, 2)).toString("base64url");
  assert.throws(() => verifySignedLicense(prettyPayload + "." + signature, publicPem, { deviceId, now }), /signature/);
  const other = generateKeyPairSync("ed25519");
  const forged = token({}, other.privateKey);
  assert.throws(() => verifySignedLicense(forged, publicPem, { deviceId, now }), /signature/);
});

test("reports device mismatch, expiry and not-yet-valid states", () => {
  assert.equal(verifySignedLicense(token(), publicPem, { deviceId: "different-device-id-12345", now }).status, "device-mismatch");
  assert.equal(verifySignedLicense(token(), publicPem, { deviceId, now: Date.parse("2028-01-01T00:00:00.000Z") }).status, "expired");
  assert.equal(verifySignedLicense(token({ issuedAt: "2027-01-01T00:00:00.000Z" }), publicPem, { deviceId, now }).status, "not-yet-valid");
});

test("rejects malformed, wrong-app and invalid-claim tokens", () => {
  assert.throws(() => verifySignedLicense("not-a-valid-license-token", publicPem, { deviceId, now }), /format/);
  assert.throws(() => verifySignedLicense(token({ appId: "other.application" }), publicPem, { deviceId, now }), /application/);
  assert.throws(() => verifySignedLicense(token({ features: ["BAD FEATURE"] }), publicPem, { deviceId, now }), /features/);
  assert.throws(() => verifySignedLicense(token({ deviceId: "device-binding-test-123456789" }), publicPem, { deviceId, now }), /device binding/);
  assert.throws(() => verifySignedLicense(token({ expiresAt: "2026-11-30T00:00:00.000Z" }), publicPem, { deviceId, now }), /expiry/);
});

test("fails closed when issuer key is missing or token is oversized", () => {
  assert.throws(() => verifySignedLicense(token(), "", { deviceId, now }), /public key/);
  assert.throws(() => verifySignedLicense("x".repeat(17000), publicPem, { deviceId, now }), /size/);
});
