const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const styles = fs.readFileSync(path.resolve(__dirname, "../../web/src/app/globals.css"), "utf8");

test("Windows desktop typography has no remote font dependency", () => {
  assert.equal(styles.includes("fonts.googleapis.com"), false);
  assert.equal(styles.includes("fonts.gstatic.com"), false);
  assert.equal(styles.includes("DM Sans"), false);
  assert.equal(styles.includes("Manrope"), false);
  assert.match(styles, /font-family:system-ui/);
  assert.match(styles, /font:800 13px system-ui,sans-serif/);
});
