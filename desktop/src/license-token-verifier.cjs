const { verify } = require("node:crypto");

const APP_ID = "com.svanamsofts.pocketdentalpro";
const MAX_TOKEN_LENGTH = 16 * 1024;
const INSTALLATION_DEVICE_ID_PATTERN = /^pd1_[a-f0-9]{64}$/;

function parseTimestamp(value, field) {
  if (typeof value !== "string") throw new Error("Signed licence " + field + " is invalid.");
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString() !== value) {
    throw new Error("Signed licence " + field + " must be a canonical UTC ISO timestamp.");
  }
  return timestamp;
}

function decodeBase64Url(value, field) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error("Signed licence " + field + " is malformed.");
  }
  const decoded = Buffer.from(value, "base64url");
  if (decoded.toString("base64url") !== value) throw new Error("Signed licence " + field + " is not canonical.");
  return decoded;
}

/**
 * Verify an issuer-signed offline licence.
 * The issuer's Ed25519 private key must remain outside this application.
 * This verifier does not create trials, establish a trusted clock, or prevent
 * rollback of local storage; those require separate platform/operational controls.
 */
function verifySignedLicense(token, publicKey, options = {}) {
  if (typeof token !== "string" || token.length < 20 || token.length > MAX_TOKEN_LENGTH) {
    throw new Error("Signed licence token is missing or exceeds the allowed size.");
  }
  if (typeof publicKey !== "string" || !publicKey.includes("PUBLIC KEY")) {
    throw new Error("A configured issuer public key is required.");
  }
  const parts = token.split(".");
  if (parts.length !== 2) throw new Error("Signed licence token has an invalid format.");
  const payloadBytes = decodeBase64Url(parts[0], "payload");
  const signature = decodeBase64Url(parts[1], "signature");
  if (signature.length !== 64) throw new Error("Signed licence signature has an invalid length.");

  let claims;
  try { claims = JSON.parse(payloadBytes.toString("utf8")); }
  catch { throw new Error("Signed licence payload is not valid JSON."); }
  if (!claims || typeof claims !== "object" || Array.isArray(claims)) {
    throw new Error("Signed licence payload must be an object.");
  }
  if (claims.version !== 1 || claims.algorithm !== "Ed25519" || claims.appId !== APP_ID) {
    throw new Error("Signed licence is for an unsupported version, algorithm or application.");
  }
  if (typeof claims.licenseId !== "string" || !/^[A-Za-z0-9_-]{8,128}$/.test(claims.licenseId)) {
    throw new Error("Signed licence identifier is invalid.");
  }
  if (typeof claims.deviceId !== "string" || !INSTALLATION_DEVICE_ID_PATTERN.test(claims.deviceId)) {
    throw new Error("Signed licence device binding is invalid.");
  }
  if (!Array.isArray(claims.features) || claims.features.length > 64 ||
      claims.features.some(feature => typeof feature !== "string" || !/^[a-z][a-z0-9._-]{0,63}$/.test(feature)) ||
      new Set(claims.features).size !== claims.features.length) {
    throw new Error("Signed licence features are invalid.");
  }
  const issuedAt = parseTimestamp(claims.issuedAt, "issuedAt");
  const expiresAt = parseTimestamp(claims.expiresAt, "expiresAt");
  if (expiresAt <= issuedAt) throw new Error("Signed licence expiry must be after its issue time.");

  let validSignature = false;
  try { validSignature = verify(null, payloadBytes, publicKey, signature); }
  catch { throw new Error("Configured issuer public key could not verify the signed licence."); }
  if (!validSignature) throw new Error("Signed licence signature verification failed.");

  const now = options.now === undefined ? Date.now() : options.now;
  if (!Number.isFinite(now)) throw new TypeError("Licence verification time must be a finite timestamp.");
  const futureSkewMs = options.futureSkewMs === undefined ? 5 * 60 * 1000 : options.futureSkewMs;
  if (issuedAt > now + futureSkewMs) return { status: "not-yet-valid", licenseId: claims.licenseId };
  if (options.deviceId !== claims.deviceId) return { status: "device-mismatch", licenseId: claims.licenseId };
  if (now >= expiresAt) return { status: "expired", licenseId: claims.licenseId, expiresAt: claims.expiresAt };

  return {
    status: "valid",
    licenseId: claims.licenseId,
    deviceId: claims.deviceId,
    issuedAt: claims.issuedAt,
    expiresAt: claims.expiresAt,
    features: [...claims.features]
  };
}

module.exports = { verifySignedLicense };
