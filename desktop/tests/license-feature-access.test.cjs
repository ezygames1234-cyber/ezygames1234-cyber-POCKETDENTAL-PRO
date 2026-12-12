const test = require("node:test");
const assert = require("node:assert/strict");
const { checkLicensedFeature } = require("../src/license-feature-access.cjs");

test("allows only a feature explicitly present in a valid signed licence status", () => {
  assert.deepEqual(checkLicensedFeature({ status:"valid", features:["desktop.offline","reports.export"] }, "reports.export"),
    { allowed:true, reason:"licensed" });
  assert.deepEqual(checkLicensedFeature({ status:"valid", features:["desktop.offline"] }, "reports.export"),
    { allowed:false, reason:"feature-not-licensed" });
});

test("fails closed for absent, expired, mismatched and malformed licence states", () => {
  for (const state of [null, undefined, {status:"not-activated"}, {status:"expired",features:["reports.export"]},
    {status:"device-mismatch",features:["reports.export"]}, {status:"valid",features:"reports.export"},
    {status:"valid",features:[null]}]) {
    const result=checkLicensedFeature(state,"reports.export");
    assert.equal(result.allowed,false);
  }
});

test("rejects invalid feature identifiers rather than silently normalizing them", () => {
  for (const value of ["", "Reports.Export", "../reports", null, 12]) {
    assert.throws(() => checkLicensedFeature({status:"valid",features:["reports.export"]},value), /feature identifier/);
  }
});
