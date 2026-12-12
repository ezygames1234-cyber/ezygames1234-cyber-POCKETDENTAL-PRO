const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const component = fs.readFileSync(path.resolve(__dirname, "../../web/src/app/desktop/desktop-fdi-odontogram.tsx"), "utf8");
const styles = fs.readFileSync(path.resolve(__dirname, "../../web/src/app/globals.css"), "utf8");

test("FDI surface controls are keyboard-operable and expose visible focus", () => {
  assert.match(component, /role="button"/);
  assert.match(component, /tabIndex={disabled\?-1:0}/);
  assert.match(component, /onKeyDown=\{event=>\{if\(!disabled&&\(event\.key==="Enter"\|\|event\.key===" "\)\)/);
  assert.match(component, /aria-label=\{\x60Tooth \$\{code\}, surface \$\{surface\.code\}\x60\}/);
  assert.match(styles, /\.desktop-fdi-surface:focus-visible\{[^}]*drop-shadow/);
});
