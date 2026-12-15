"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { checkLicensedFeature, checkDesktopFeatureAccess } = require("../src/license-feature-access.cjs");

test("allows only an exact feature in a verified valid licence", () => {
  assert.deepEqual(
    checkLicensedFeature({ status: "valid", features: ["clinical.records", "billing"] }, "billing"),
    { allowed: true, reason: "entitled" }
  );
  assert.equal(checkLicensedFeature({ status: "valid", features: ["billing"] }, "billing.export").allowed, false);
});

test("fails closed for absent, invalid, expired, mismatched, or malformed licence states", () => {
  for (const status of [null, undefined, {}, { status: "expired", features: ["billing"] },
    { status: "device-mismatch", features: ["billing"] }, { status: "valid", features: "billing" },
    { status: "valid", features: ["billing", 7] }]) {
    assert.equal(checkLicensedFeature(status, "billing").allowed, false);
  }
});

test("rejects malformed feature identifiers", () => {
  for (const feature of ["", "Billing", "../billing", "billing admin", null, 7]) {
    assert.equal(checkLicensedFeature({ status: "valid", features: ["billing"] }, feature).allowed, false);
  }
});

test("allows feature writes during an active trial when no licence is configured or activated", () => {
  for (const license of [{ status: "not-configured" }, { status: "not-activated" }]) {
    assert.deepEqual(checkDesktopFeatureAccess(license, { status: "trial" }, "billing"), {
      allowed: true, reason: "trial-active"
    });
  }
});

test("requires exact signed licence entitlements after trial expiry", () => {
  assert.deepEqual(checkDesktopFeatureAccess(
    { status: "valid", features: ["billing"] }, { status: "expired" }, "billing"
  ), { allowed: true, reason: "entitled" });
  assert.deepEqual(checkDesktopFeatureAccess(
    { status: "valid", features: ["billing"] }, { status: "expired" }, "inventory"
  ), { allowed: false, reason: "feature-not-licensed" });
});

test("denies writes after expiry, on clock rollback, or when licence verification is unavailable", () => {
  for (const trial of [{ status: "expired" }, { status: "clock-rollback" }, null]) {
    assert.equal(checkDesktopFeatureAccess({ status: "not-activated" }, trial, "billing").allowed, false);
  }
  assert.deepEqual(checkDesktopFeatureAccess(
    { status: "unavailable" }, { status: "trial" }, "billing"
  ), { allowed: false, reason: "license-not-valid" });
  assert.deepEqual(checkDesktopFeatureAccess(
    { status: "expired" }, { status: "trial" }, "billing"
  ), { allowed: false, reason: "license-not-valid" });
});

test("keeps malformed licence entitlements fail-closed even during an active trial", () => {
  assert.deepEqual(checkDesktopFeatureAccess(
    { status: "valid", features: "billing" }, { status: "trial" }, "billing"
  ), { allowed: false, reason: "invalid-entitlements" });
});
