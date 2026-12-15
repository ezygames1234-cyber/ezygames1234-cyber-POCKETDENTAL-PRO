const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("Windows workspace visibly explains protected trial status without claiming full licensing", () => {
  const page = fs.readFileSync(path.join(__dirname, "../../web/src/app/desktop/page.tsx"), "utf8");
  assert.match(page, /aria-label="Trial status"/);
  assert.match(page, /Windows trial active/);
  assert.match(page, /Windows trial expired/);
  assert.match(page, /System clock rollback detected/);
  assert.match(page, /locally stored clinic data is retained/);
  assert.match(page, /90-DAY DEVICE TRIAL/);
});
