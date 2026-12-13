const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");
const { randomUUID } = require("node:crypto");
const electron = require("electron");
const { app, BrowserWindow, safeStorage } = electron;
const { getOrCreateDatabaseKey } = require("../src/local-key-manager.cjs");
const { openEncryptedDatabase } = require("../src/local-database.cjs");

const userData = fs.mkdtempSync(path.join(os.tmpdir(), "pocketdental-app-e2e-"));
const clinicData = path.join(userData, "clinic-data");
const ownerInput = {
  clinicName: "Synthetic E2E Clinic",
  fullName: "Synthetic E2E Owner",
  username: "e2e.owner",
  password: "Synthetic-E2E-Password-123"
};
let mainWindow = null;
let flowPassed = false;
let e2eChartSessionId = null;
let e2eFollowupSessionId = null;
let finalized = false;

// The production IPC handler uses a native confirmation dialog. Accept it in this
// synthetic unattended workflow so the smoke test exercises the real sign/lock path.
let parentedConfirmationCount = 0;
electron.dialog.showMessageBox = async (...args) => {
  assert.equal(args.length, 2, "native confirmation dialogs must be parented to the active POCKETDENTAL PRO window");
  assert.ok(args[0] instanceof BrowserWindow, "native confirmation dialog parent must be the active BrowserWindow");
  parentedConfirmationCount += 1;
  return { response: 1, checkboxChecked: false };
};

app.setPath("userData", userData);
app.on("browser-window-created", (_event, window) => {
  mainWindow = window;
  window.once("ready-to-show", () => setTimeout(() => {
    if (!window.isDestroyed()) window.hide();
  }, 0));
});

app.on("before-quit", (event) => {
  clearTimeout(startupTimeout);
  if (finalized) return;
  event.preventDefault();
  setTimeout(async () => {
    try {
      assert.equal(flowPassed, true, "main-process UI/IPC flow must complete before shutdown");
      const key = await getOrCreateDatabaseKey(clinicData, safeStorage);
      const db = openEncryptedDatabase(path.join(clinicData, "clinic.sqlite"), key);
      try {
        assert.equal(db.prepare("SELECT count(*) AS count FROM practices").get().count, 1);
        assert.equal(db.prepare("SELECT full_name FROM patients LIMIT 1").get().full_name, "Synthetic E2E Patient");
        assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='PATIENT_REGISTERED'").get().count, 1);
        assert.equal(db.prepare("SELECT subjective FROM clinical_notes LIMIT 1").get().subjective, "Synthetic E2E clinical note");
        assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='CLINICAL_NOTE_ADDED'").get().count, 1);
        assert.equal(db.prepare("SELECT status FROM appointments LIMIT 1").get().status, "arrived");
        assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='APPOINTMENT_CREATED'").get().count, 1);
        assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='APPOINTMENT_STATUS_UPDATED'").get().count, 1);
        assert.equal(db.prepare("SELECT status FROM tooth_chart_sessions WHERE id=?").get(e2eChartSessionId).status, "SIGNED");
        assert.equal(db.prepare("SELECT status FROM tooth_chart_sessions WHERE id=?").get(e2eFollowupSessionId).status, "OPEN");
        assert.equal(db.prepare("SELECT count(*) AS count FROM tooth_surface_items WHERE session_id=?").get(e2eFollowupSessionId).count, 1);
        assert.equal(db.prepare("SELECT count(*) AS count FROM tooth_surface_item_events").get().count, 2);
        assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='TOOTH_CHART_SESSION_SIGNED'").get().count, 1);
        assert.equal(parentedConfirmationCount, 1, "the sign-and-lock confirmation must be shown as a child of the app window");
      } finally {
        db.close();
      }
      process.stdout.write("Electron main-process clinic, patient, clinical-note and appointment IPC flow passed on " + process.platform + "\n");
    } catch (error) {
      console.error(error);
      process.exitCode = 1;
    } finally {
      finalized = true;
      for (const window of BrowserWindow.getAllWindows()) window.destroy();
      app.exit(process.exitCode || 0);
    }
  }, 100);
});

require("../src/main.cjs");

const startupTimeout = setTimeout(() => {
  if (!flowPassed && !finalized) {
    console.error("Electron main-process smoke test timed out after 120 seconds; terminating the hung Electron process.");
    process.exit(124);
  }
}, 120000);

function waitForMainWindow() {
  if (mainWindow) return Promise.resolve(mainWindow);
  return new Promise((resolve) => app.once("browser-window-created", (_event, window) => {
    mainWindow = window;
    resolve(window);
  }));
}

app.whenReady().then(async () => {
  try {
    const window = await waitForMainWindow();
    // The BrowserWindow can finish loading before app.whenReady() resolves.
    // Only subscribe when navigation is still in progress; otherwise waiting
    // for did-finish-load would hang forever because that event already fired.
    if (window.webContents.isLoading()) {
      await once(window.webContents, "did-finish-load");
    }
    const runtime = await window.webContents.executeJavaScript("window.pocketDental.getRuntimeInfo()");
    assert.equal(runtime.appName, "POCKETDENTAL PRO");
    assert.equal(runtime.persistence, "encrypted-sqlite-ready");

    const owner = await window.webContents.executeJavaScript(
      "window.pocketDental.bootstrapOwner(" + JSON.stringify(ownerInput) + ")"
    );
    assert.equal(owner.role, "owner");

    const patient = await window.webContents.executeJavaScript(
      "window.pocketDental.registerPatient({fullName:'Synthetic E2E Patient',phone:'9000000003',gender:'Female'})"
    );
    assert.match(patient.patientCode, /^PD-[A-F0-9]{8}$/);

    const patients = await window.webContents.executeJavaScript("window.pocketDental.listPatients()");
    assert.equal(patients.length, 1);
    assert.equal(patients[0].fullName, "Synthetic E2E Patient");
    await window.webContents.executeJavaScript(
      "window.pocketDental.addClinicalNote({patientId:" + JSON.stringify(patient.id) + ",subjective:'Synthetic E2E clinical note',assessment:'Synthetic assessment'})"
    );
    const notes = await window.webContents.executeJavaScript("window.pocketDental.listClinicalNotes(" + JSON.stringify(patient.id) + ")");
    assert.equal(notes.length, 1);
    assert.equal(notes[0].signed, false);
    const branches = await window.webContents.executeJavaScript("window.pocketDental.listAppointmentBranches()");
    // Use a deterministic local clinic time two days ahead so this
    // acceptance test never expires as the calendar moves forward.
    const appointmentDay = new Date();
    appointmentDay.setDate(appointmentDay.getDate() + 2);
    const appointmentDate = [
      appointmentDay.getFullYear(),
      String(appointmentDay.getMonth() + 1).padStart(2, "0"),
      String(appointmentDay.getDate()).padStart(2, "0")
    ].join("-");
    const appointmentInput = {
      patientId: patient.id,
      branchId: branches[0].id,
      startsAt: appointmentDate + "T10:00",
      duration: 30,
      reason: "Synthetic E2E appointment",
      submissionKey: randomUUID()
    };
    const appointment = await window.webContents.executeJavaScript(
      "window.pocketDental.createAppointment(" + JSON.stringify(appointmentInput) + ")"
    );
    assert.ok(appointment.id);
    const duplicateAppointment = await window.webContents.executeJavaScript(
      "window.pocketDental.createAppointment(" + JSON.stringify(appointmentInput) + ")"
    );
    assert.equal(duplicateAppointment.id, appointment.id);
    assert.equal(duplicateAppointment.idempotent, true);
    await window.webContents.executeJavaScript(
      "window.pocketDental.updateAppointmentStatus({appointmentId:" + JSON.stringify(appointment.id) + ",status:'arrived'})"
    );
    const appointmentList = await window.webContents.executeJavaScript("window.pocketDental.listAppointments()");
    assert.equal(appointmentList.length, 1);
    assert.equal(appointmentList[0].status, "arrived");
    const examinationDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
    }).format(new Date());
    const chartSession = await window.webContents.executeJavaScript(
      "window.pocketDental.createChartSession(" + JSON.stringify({
        patientId: patient.id, examinationDate, title: "Synthetic E2E Examination"
      }) + ")"
    );
    e2eChartSessionId = chartSession.id;
    const surface = await window.webContents.executeJavaScript(
      "window.pocketDental.saveSurfaceItem(" + JSON.stringify({
        patientId: patient.id, sessionId: chartSession.id, dentitionType: "ADULT",
        fdiCode: "36", surfaceCode: "O", findingCode: "CARIES",
        lifecycleState: "PLANNED", notes: "Synthetic E2E tooth finding"
      }) + ")"
    );
    assert.ok(surface.id);
    const surfaceItems = await window.webContents.executeJavaScript(
      "window.pocketDental.listSurfaceItems(" + JSON.stringify({ patientId: patient.id, sessionId: chartSession.id }) + ")"
    );
    assert.equal(surfaceItems.length, 1);
    await window.webContents.executeJavaScript(
      "window.pocketDental.signChartSession(" + JSON.stringify({ patientId: patient.id, sessionId: chartSession.id }) + ")"
    );
    const followup = await window.webContents.executeJavaScript(
      "window.pocketDental.createChartSession(" + JSON.stringify({
        patientId: patient.id, examinationDate, title: "Synthetic E2E Follow-up", copyFromSessionId: chartSession.id
      }) + ")"
    );
    e2eFollowupSessionId = followup.id;
    const copiedFindings = await window.webContents.executeJavaScript(
      "window.pocketDental.listSurfaceItems(" + JSON.stringify({ patientId: patient.id, sessionId: followup.id }) + ")"
    );
    assert.equal(copiedFindings.length, 1);
    flowPassed = true;
    app.quit();
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
    app.quit();
  }
});
