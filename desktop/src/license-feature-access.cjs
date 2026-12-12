/**
 * Small, fail-closed entitlement primitive for Windows offline feature gates.
 * It intentionally contains no product policy: callers must name the exact
 * signed feature entitlement they require. This does not itself wire gates.
 */
function checkLicensedFeature(licenseStatus, requiredFeature) {
  if (typeof requiredFeature !== "string" || !/^[a-z][a-z0-9._-]{0,63}$/.test(requiredFeature)) {
    throw new TypeError("A valid required licence feature identifier is required.");
  }
  if (!licenseStatus || licenseStatus.status !== "valid" || !Array.isArray(licenseStatus.features)) {
    return Object.freeze({ allowed: false, reason: "license-not-valid" });
  }
  if (!licenseStatus.features.every(feature => typeof feature === "string")) {
    return Object.freeze({ allowed: false, reason: "license-claims-invalid" });
  }
  if (!licenseStatus.features.includes(requiredFeature)) {
    return Object.freeze({ allowed: false, reason: "feature-not-licensed" });
  }
  return Object.freeze({ allowed: true, reason: "licensed" });
}

module.exports = { checkLicensedFeature };
