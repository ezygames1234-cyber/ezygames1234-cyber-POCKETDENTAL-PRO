const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const styles = fs.readFileSync(path.resolve(__dirname, "../../web/src/app/globals.css"), "utf8");

test("Windows desktop typography has no remote font dependency", () => {
  assert.equal(/fonts\\.googleapis\\.com|fonts\\.gstatic\\.com/i.test(styles), false);
  assert.match(styles, /font-family:system-ui/);
  assert.match(styles, /font:800 13px system-ui,sans-serif/);
});
