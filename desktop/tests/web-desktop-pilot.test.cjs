const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../../");
const page = fs.readFileSync(path.join(root, "web/src/app/desktop/page.tsx"), "utf8");
const bridgeTypes = fs.readFileSync(path.join(root, "web/src/types/pocketdental-desktop.d.ts"), "utf8");
const preload = fs.readFileSync(path.join(root, "desktop/src/preload.cjs"), "utf8");
const main = fs.readFileSync(path.join(root, "desktop/src/main.cjs"), "utf8");

test("desktop pilot uses only the exposed local IPC bridge for auth and patient operations", () => {
  for (const method of ["getRuntimeInfo", "getAuthState", "bootstrapOwner", "login", "logout", "listPatients", "listBranches", "registerPatient", "getPatient", "listClinicalNotes", "addClinicalNote", "listChartSessions", "listSurfaceItems", "createChartSession", "saveSurfaceItem", "signChartSession", "listRadiographs", "getRadiograph", "importRadiograph", "listAppointments", "listAppointmentPatients", "listAppointmentBranches", "listDentists", "createAppointment", "updateAppointmentStatus"]) {
    assert.match(preload, new RegExp(method + ":"));
    assert.match(bridgeTypes, new RegExp(method + "\\("));
  }
  assert.match(page, /window\.pocketDental/);
  assert.match(main, /new URL\("\/desktop", localWebServer\.origin\)/);
});

test("desktop pilot is explicitly separate from the Supabase PWA path", () => {
  assert.doesNotMatch(page, /supabase/i);
  assert.match(page, /Windows desktop runtime required/);
  assert.match(page, /normal web\/PWA version is unchanged/);
});

test("desktop patient detail reads local patient, clinical-note and FDI chart services", () => {
  assert.match(page, /Open local record/);
  assert.match(page, /api\.getPatient\(patientId\)/);
  assert.match(page, /api\.listClinicalNotes\(patientId\)/);
  assert.match(page, /api\.listChartSessions\(patientId\)/);
  assert.match(page, /api\.addClinicalNote/);
  assert.match(page, /FDI chart examinations/);
  assert.match(page, /createLocalExam/);
  assert.match(page, /saveLocalFinding/);
  assert.match(page, /Create FDI examination/);
  assert.match(page, /Save FDI finding/);
  assert.match(page, /ADULT_FDI_OPTIONS/);
  assert.match(page, /PRIMARY_FDI_OPTIONS/);
  assert.match(page, /validSurfaces\(chartDraft\.fdiCode\)/);
  assert.match(page, /Sign & lock/);
  assert.match(page, /Book appointment locally/);
  assert.match(page, /RVG and dental images/);
  assert.match(page, /importLocalRadiograph/);
  assert.match(page, /AES-256-GCM/);
  assert.match(page, /createLocalAppointment/);
  assert.match(page, /changeAppointmentStatus/);
  assert.match(page, /refreshAppointments\(auth\.session\.role\)/);
  assert.match(page, /refreshAppointments\(next\.role\)/);
  assert.match(page, /Copy forward/);
  assert.match(page, /signChartSession/);
  assert.match(page, /\[session\?\.role\]/);
  assert.match(page, /local encrypted database/);
});
