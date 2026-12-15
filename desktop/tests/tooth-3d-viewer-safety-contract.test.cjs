const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const viewerPath = path.resolve(__dirname, "../../web/src/app/patients/[id]/tooth-3d-viewer.tsx");
const chartPath = path.resolve(__dirname, "../../web/src/app/patients/[id]/dental-chart.tsx");
const viewer = fs.readFileSync(viewerPath, "utf8");
const chart = fs.readFileSync(chartPath, "utf8");

test("3D viewer explicitly limits its model mapping to permanent FDI positions 1–7", () => {
  assert.match(viewer, /!\/\^\[1-4\]\[1-8\]\$\//);
  assert.match(viewer, /if \(position === 8\) return null/);
  assert.match(viewer, /This licensed educational dataset contains permanent teeth 1–7 only/);
});

test("primary teeth and third molars never receive a misleading 3D anatomy highlight", () => {
  assert.match(viewer, /if \(!structureId\) \{ setStatus\("unsupported"\); return; \}/);
  assert.match(viewer, /This educational model does not include primary teeth or third molars/);
  assert.match(viewer, /Use the 2D FDI chart for this tooth/);
  assert.ok(viewer.indexOf('if (!structureId) { setStatus("unsupported"); return; }') < viewer.indexOf('new GLTFLoader().load'));
});

test("the full 2D FDI chart continues to expose both adult and primary dentition", () => {
  for (const code of ["18","11","21","28","48","41","31","38","55","51","61","65","85","81","71","75"]) {
    assert.ok(chart.includes('"'+code+'"'), "2D chart should retain FDI "+code);
  }
  assert.match(chart, /renderArch\(primaryUpper,"PRIMARY"/);
  assert.match(chart, /renderArch\(primaryLower,"PRIMARY"/);
});
