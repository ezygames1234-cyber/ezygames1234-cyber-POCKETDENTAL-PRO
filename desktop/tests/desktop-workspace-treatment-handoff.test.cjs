"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const workspace = fs.readFileSync(
  path.resolve(__dirname, "../../web/src/app/desktop/page.tsx"),
  "utf8"
);

test("planned FDI findings can be deliberately handed to a treatment estimate", () => {
  assert.match(workspace, /Review in treatment estimate/);
  assert.match(workspace, /setPlannedFindingForEstimate\(item\)/);
  assert.match(workspace, /setPlanDraft\(v=>\(\{\.\.\.v,fdiCode:item\.fdiCode\}\)\)/);
  assert.match(workspace, /lifecycleState === "PLANNED"/);
});

test("treatment estimate preserves chart provenance without inventing procedure or fee", () => {
  assert.match(workspace, /Source FDI chart finding: tooth/);
  assert.match(workspace, /Procedure and fee were selected separately by the clinician/);
  assert.match(workspace, /Choose a predefined procedure or enter a custom procedure name/);
  assert.match(workspace, /Enter a valid item fee in rupees/);
  assert.match(workspace, /setPlannedFindingForEstimate\(null\)/);
});

test("FDI handoff is cleared when changing patient or closing the patient record", () => {
  assert.match(workspace, /setSelectedPatientId\(patientId\); setPatientDetail\(detail\); setClinicalNotes\(notes\); setPlannedFindingForEstimate\(null\)/);
  assert.match(workspace, /setSelectedPatientId\(\"\"\); setPatientDetail\(null\); setClinicalNotes\(\[\]\); setChartSessions\(\[\]\); setSurfaceItems\(\[\]\);setPlannedFindingForEstimate\(null\)/);
});
