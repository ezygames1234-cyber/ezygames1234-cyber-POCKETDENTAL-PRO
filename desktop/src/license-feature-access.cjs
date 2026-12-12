"use strict";

const FEATURE_ID_PATTERN = /^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/;

function checkLicensedFeature(licenseStatus, requiredFeature) {
  if (typeof requiredFeature !== "string" || !FEATURE_ID_PATTERN.test(requiredFeature)) {
    return { allowed: false, reason: "invalid-feature" };
  }
  if (!licenseStatus || typeof licenseStatus !== "object" || licenseStatus.status !== "valid") {
    return { allowed: false, reason: "license-not-valid" };
  }
  if (!Array.isArray(licenseStatus.features) ||
      licenseStatus.features.some((feature) => typeof feature !== "string")) {
    return { allowed: false, reason: "invalid-entitlements" };
  }
  return licenseStatus.features.includes(requiredFeature)
    ? { allowed: true, reason: "entitled" }
    : { allowed: false, reason: "feature-not-licensed" };
}

module.exports = { checkLicensedFeature };
