"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { checkLicensedFeature } = require("../src/license-feature-access.cjs");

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
