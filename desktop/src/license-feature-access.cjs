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


function checkDesktopFeatureAccess(licenseStatus, trialStatus, requiredFeature) {
  if (typeof requiredFeature !== "string" || !FEATURE_ID_PATTERN.test(requiredFeature)) {
    return { allowed: false, reason: "invalid-feature" };
  }
  if (licenseStatus && licenseStatus.status === "valid") {
    return checkLicensedFeature(licenseStatus, requiredFeature);
  }
  if (licenseStatus && licenseStatus.status !== "not-configured" &&
      licenseStatus.status !== "not-activated") {
    return { allowed: false, reason: "license-not-valid" };
  }
  if (trialStatus && trialStatus.status === "trial") {
    return { allowed: true, reason: "trial-active" };
  }
  if (trialStatus && trialStatus.status === "expired") {
    return { allowed: false, reason: "trial-expired" };
  }
  if (trialStatus && trialStatus.status === "clock-rollback") {
    return { allowed: false, reason: "clock-rollback" };
  }
  return { allowed: false, reason: "trial-unavailable" };
}

module.exports = { checkLicensedFeature, checkDesktopFeatureAccess };
