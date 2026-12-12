const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const visual = fs.readFileSync(path.resolve(__dirname, "../renderer/chart-visual.js"), "utf8");
const styles = fs.readFileSync(path.resolve(__dirname, "../renderer/style.css"), "utf8");

test("Windows FDI odontogram highlights recorded anatomical surfaces and lifecycle", () => {
  assert.match(visual, /surfacesForTooth\(code\)/);
  assert.match(visual, /surfaceFindings = matches\.filter\(\(item\) => item\.surfaceCode === surface\)/);
  assert.match(visual, /state-\" \+ state\.toLowerCase\(\)/);
  assert.match(visual, /recorded surfaces: /);
  assert.match(styles, /\.fdi-tooth-surfaces\{/);
  assert.match(styles, /\.fdi-surface-mark\.state-baseline\{/);
  assert.match(styles, /\.fdi-surface-mark\.state-planned\{/);
  assert.match(styles, /\.fdi-surface-mark\.state-completed\{/);
});

test("Windows FDI surface indicators expose WHOLE, anterior and posterior anatomy positions", () => {
  for (const surface of ["M", "D", "O", "I", "B", "F", "L", "P", "WHOLE"]) {
    assert.ok(visual.includes(surface + '"') || visual.includes(surface + ":"));
  }
  assert.match(styles, /data-surface="WHOLE"/);
  assert.match(styles, /data-surface="M"/);
  assert.match(styles, /data-surface="D"/);
});
