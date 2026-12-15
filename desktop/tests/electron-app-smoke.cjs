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
const reportCsvPath = path.join(userData, "synthetic-clinic-report.csv");
const backupRoot = path.join(userData, "synthetic-backups");
const clinicData = path.join(userData, "clinic-data");
const syntheticRvgPath = path.join(userData, "synthetic-rvg.png");
fs.writeFileSync(syntheticRvgPath, Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0,0,0,13,0x49,0x48,0x44,0x52,0,0,0,1,0,0,0,1]));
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
let e2eRadiographId = null;
let e2eRadiographSha256 = null;
let e2eTreatmentPlanId = null;
let e2eInvoiceId = null;
let e2eLabOrderId = null;
let e2eInventoryItemId = null;
let e2eTeamMemberId = null;
let e2eAdminMemberId = null;
let e2eBranchId = null;
let backupPath = null;
let cancelNextBackupPicker = false;
let parentedBackupPickerCount = 0;
let cancelNextReportExport = false;
let parentedSaveDialogCount = 0;
let cancelNextRadiographImport = false;
let parentedRadiographPickerCount = 0;
let finalized = false;

// The production IPC handler uses a native confirmation dialog. Accept it in this
// synthetic unattended workflow so the smoke test exercises the real sign/lock path.
let parentedConfirmationCount = 0;
let restoreConfirmationCount = 0;
electron.dialog.showOpenDialog = async (...args) => {
  assert.equal(args.length, 2, "native folder and file pickers must be parented to the active POCKETDENTAL PRO window");
  assert.ok(args[0] instanceof BrowserWindow, "native picker parent must be the active BrowserWindow");
  const title = args[1].title;
  if (title === "Choose a folder for the encrypted clinic backup") {
    parentedBackupPickerCount += 1;
    if (cancelNextBackupPicker) { cancelNextBackupPicker = false; return { canceled: true, filePaths: [] }; }
    return { canceled: false, filePaths: [backupRoot] };
  }
  if (title === "Select the POCKETDENTAL PRO backup folder" || title === "Select the POCKETDENTAL PRO backup to restore") {
    parentedBackupPickerCount += 1;
    assert.ok(backupPath, "a completed synthetic backup must exist before verification or restore");
    return { canceled: false, filePaths: [backupPath] };
  }
  assert.equal(title, "Choose a patient dental image");
  parentedRadiographPickerCount += 1;
  if (cancelNextRadiographImport) { cancelNextRadiographImport = false; return { canceled: true, filePaths: [] }; }
  return { canceled: false, filePaths: [syntheticRvgPath] };
};
electron.dialog.showSaveDialog = async (...args) => {
  assert.equal(args.length, 2, "native save dialogs must be parented to the active POCKETDENTAL PRO window");
  assert.ok(args[0] instanceof BrowserWindow, "report save dialog parent must be the active BrowserWindow");
  assert.equal(args[1].title, "Export offline clinic report as CSV");
  assert.deepEqual(args[1].filters, [{ name: "CSV spreadsheet", extensions: ["csv"] }]);
  parentedSaveDialogCount += 1;
  if (cancelNextReportExport) { cancelNextReportExport = false; return { canceled: true, filePath: undefined }; }
  return { canceled: false, filePath: reportCsvPath };
};
electron.dialog.showMessageBox = async (...args) => {
  assert.equal(args.length, 2, "native confirmation dialogs must be parented to the active POCKETDENTAL PRO window");
  assert.ok(args[0] instanceof BrowserWindow, "native confirmation dialog parent must be the active BrowserWindow");
  parentedConfirmationCount += 1;
  if (args[1].title === "Replace the current clinic workspace?") {
    restoreConfirmationCount += 1;
    assert.deepEqual(args[1].buttons, ["Cancel", "Create safety backup and restore"]);
    assert.equal(args[1].defaultId, 0);
    assert.equal(args[1].cancelId, 0);
    return { response: 0, checkboxChecked: false };
  }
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
        const persistedClinic = db.prepare("SELECT name,address,phone,email,timezone,currency FROM practices LIMIT 1").get();
        assert.equal(persistedClinic.name, "Synthetic E2E Clinic Updated");
        assert.equal(persistedClinic.address, "Synthetic Test Address");
        assert.equal(persistedClinic.phone, "+91 9000000003");
        assert.equal(persistedClinic.email, "e2e@example.invalid");
        assert.equal(persistedClinic.timezone, "Asia/Kolkata");
        assert.equal(persistedClinic.currency, "INR");
        const persistedBranch = db.prepare("SELECT name,is_active FROM branches WHERE id=?").get(e2eBranchId);
        assert.equal(persistedBranch.name, "Synthetic E2E Branch Renamed");
        assert.equal(persistedBranch.is_active, 1);
        const persistedTeamMember = db.prepare("SELECT u.username,u.password_hash_hex,m.role,m.active FROM local_users u JOIN practice_members m ON m.local_user_id=u.id WHERE m.id=?").get(e2eTeamMemberId);
        assert.equal(persistedTeamMember.username, "e2e.dentist");
        assert.equal(persistedTeamMember.role, "accountant");
        assert.equal(persistedTeamMember.active, 1);
        assert.notEqual(persistedTeamMember.password_hash_hex, "Synthetic-E2E-Dentist-New-Password-123");
        assert.equal(db.prepare("SELECT role FROM practice_members WHERE id=?").get(e2eAdminMemberId).role, "admin");
        for (const action of ["CLINIC_SETTINGS_UPDATED","BRANCH_CREATED","BRANCH_RENAMED","BRANCH_DEACTIVATED","BRANCH_REACTIVATED","TEAM_MEMBER_CREATED","TEAM_MEMBER_ROLE_CHANGED","TEAM_MEMBER_DEACTIVATED","TEAM_MEMBER_REACTIVATED","TEAM_MEMBER_PASSWORD_RESET"]) {
          assert.ok(db.prepare("SELECT 1 FROM audit_logs WHERE action=? LIMIT 1").get(action), "missing persisted team/settings audit event " + action);
        }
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
        assert.equal(parentedConfirmationCount, 2, "sign/lock and restore confirmations must be shown as children of the app window");
        assert.equal(restoreConfirmationCount, 1, "restore must present exactly one native confirmation before changing clinic data");
        assert.equal(parentedBackupPickerCount, 4, "cancelled create, successful create, verify and restore pickers must all be parented to the app window");
        assert.equal(fs.readdirSync(backupRoot).filter((name) => !name.endsWith(".partial")).length, 1, "exactly one complete encrypted backup must be published");
        assert.equal(fs.existsSync(path.join(userData, "pre-restore-backups")), false, "cancelling restore must not create a safety backup or begin replacement");

        assert.equal(db.prepare("SELECT status FROM treatment_plans WHERE id=?").get(e2eTreatmentPlanId).status, "ACTIVE");
        assert.equal(db.prepare("SELECT status,total_paise FROM local_invoices WHERE id=?").get(e2eInvoiceId).status, "PAID");
        assert.equal(db.prepare("SELECT COALESCE(SUM(amount_paise),0) AS total FROM local_invoice_payments WHERE invoice_id=?").get(e2eInvoiceId).total, 125000);
        assert.equal(db.prepare("SELECT status FROM local_lab_orders WHERE id=?").get(e2eLabOrderId).status, "SENT_TO_LAB");
        assert.equal(db.prepare("SELECT current_quantity_milli FROM local_inventory_items WHERE id=?").get(e2eInventoryItemId).current_quantity_milli, 4000);
        assert.equal(db.prepare("SELECT count(*) AS count FROM local_inventory_movements WHERE inventory_item_id=? AND movement_type='LAB_CONSUMPTION' AND reference_id=?").get(e2eInventoryItemId, e2eLabOrderId).count, 1);
        for (const action of ["TREATMENT_PLAN_CREATED", "TREATMENT_PLAN_CONSENT_RECORDED", "INVOICE_CREATED", "INVOICE_ISSUED", "INVOICE_PAYMENT_RECEIVED", "LAB_ORDER_CREATED", "LAB_ORDER_STATUS_UPDATED", "INVENTORY_ITEM_CREATED", "INVENTORY_STOCK_IN", "LAB_INVENTORY_CONSUMED"]) {
          assert.ok(db.prepare("SELECT 1 FROM audit_logs WHERE action=? LIMIT 1").get(action), "missing persisted audit event " + action);
        }
        const storedRadiograph = db.prepare("SELECT id, mime_type, byte_size, sha256, ciphertext FROM patient_radiographs WHERE id=?").get(e2eRadiographId);
        assert.ok(storedRadiograph, "renderer-imported radiograph must be persisted in the encrypted database");
        assert.equal(storedRadiograph.mime_type, "image/png");
        assert.equal(storedRadiograph.byte_size, fs.statSync(syntheticRvgPath).size);
        assert.equal(storedRadiograph.sha256, e2eRadiographSha256);
        assert.notDeepEqual(Buffer.from(storedRadiograph.ciphertext), fs.readFileSync(syntheticRvgPath));
        assert.equal(db.prepare("SELECT count(*) AS count FROM audit_logs WHERE action='RADIOGRAPH_UPLOADED' AND entity_id=(SELECT patient_id FROM patient_radiographs WHERE id=?)").get(e2eRadiographId).count, 1);
        assert.equal(parentedRadiographPickerCount, 2, "successful and cancelled radiograph pickers must both be parented to the app window");
        assert.equal(parentedSaveDialogCount, 2, "successful and cancelled report save dialogs must both be parented to the app window");
      } finally {
        db.close();
      }
      process.stdout.write("Electron main-process clinic, patient, clinical-note, appointment, RVG, CSV report, team and branch/settings IPC acceptance passed on " + process.platform + "\n");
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

    // Exercise team and clinic/branch settings through the real preload -> IPC bridge.
    const initialSettings = await window.webContents.executeJavaScript("window.pocketDental.getClinicSettings()");
    assert.equal(initialSettings.name, ownerInput.clinicName);
    assert.equal(initialSettings.timezone, "Asia/Kolkata");
    assert.equal(initialSettings.currency, "INR");
    const updatedSettings = await window.webContents.executeJavaScript(
      "window.pocketDental.updateClinicSettings(" + JSON.stringify({
        name: "Synthetic E2E Clinic Updated", address: "Synthetic Test Address",
        phone: "+91 9000000003", email: "e2e@example.invalid",
        timezone: "Asia/Kolkata", currency: "INR"
      }) + ")"
    );
    assert.equal(updatedSettings.name, "Synthetic E2E Clinic Updated");
    assert.equal(updatedSettings.address, "Synthetic Test Address");
    const createdBranchRows = await window.webContents.executeJavaScript("window.pocketDental.createBranch({name:'Synthetic E2E Branch'})");
    const e2eBranch = createdBranchRows.find((branch) => branch.name === "Synthetic E2E Branch");
    assert.ok(e2eBranch && e2eBranch.active === 1);
    e2eBranchId = e2eBranch.id;
    const renamedBranchRows = await window.webContents.executeJavaScript(
      "window.pocketDental.renameBranch(" + JSON.stringify({ branchId: e2eBranchId, name: "Synthetic E2E Branch Renamed" }) + ")"
    );
    assert.equal(renamedBranchRows.find((branch) => branch.id === e2eBranchId).name, "Synthetic E2E Branch Renamed");
    const deactivatedBranchRows = await window.webContents.executeJavaScript(
      "window.pocketDental.setBranchActive(" + JSON.stringify({ branchId: e2eBranchId, active: false }) + ")"
    );
    assert.equal(deactivatedBranchRows.find((branch) => branch.id === e2eBranchId).active, 0);
    const reactivatedBranchRows = await window.webContents.executeJavaScript(
      "window.pocketDental.setBranchActive(" + JSON.stringify({ branchId: e2eBranchId, active: true }) + ")"
    );
    assert.equal(reactivatedBranchRows.find((branch) => branch.id === e2eBranchId).active, 1);

    const createdTeamMember = await window.webContents.executeJavaScript(
      "window.pocketDental.createTeamMember(" + JSON.stringify({
        username: "e2e.dentist", fullName: "Synthetic E2E Dentist", role: "dentist",
        password: "Synthetic-E2E-Dentist-Password-123"
      }) + ")"
    );
    e2eTeamMemberId = createdTeamMember.memberId;
    assert.equal(createdTeamMember.role, "dentist");
    assert.equal(createdTeamMember.active, 1);
    assert.equal((await window.webContents.executeJavaScript("window.pocketDental.listTeamMembers()")).length, 2);
    assert.equal((await window.webContents.executeJavaScript(
      "window.pocketDental.updateTeamMemberRole(" + JSON.stringify({ memberId: e2eTeamMemberId, role: "accountant" }) + ")"
    )).role, "accountant");
    assert.equal((await window.webContents.executeJavaScript(
      "window.pocketDental.setTeamMemberActive(" + JSON.stringify({ memberId: e2eTeamMemberId, active: false }) + ")"
    )).active, 0);
    assert.equal((await window.webContents.executeJavaScript(
      "window.pocketDental.setTeamMemberActive(" + JSON.stringify({ memberId: e2eTeamMemberId, active: true }) + ")"
    )).active, 1);
    assert.equal((await window.webContents.executeJavaScript(
      "window.pocketDental.resetTeamMemberPassword(" + JSON.stringify({
        memberId: e2eTeamMemberId, password: "Synthetic-E2E-Dentist-New-Password-123"
      }) + ")"
    )).reset, true);
    const createdAdmin = await window.webContents.executeJavaScript(
      "window.pocketDental.createTeamMember(" + JSON.stringify({
        username: "e2e.admin", fullName: "Synthetic E2E Admin", role: "admin",
        password: "Synthetic-E2E-Admin-Password-123"
      }) + ")"
    );
    e2eAdminMemberId = createdAdmin.memberId;
    assert.equal(createdAdmin.role, "admin");
    await window.webContents.executeJavaScript("window.pocketDental.logout()");
    const adminSession = await window.webContents.executeJavaScript(
      "window.pocketDental.login(" + JSON.stringify({ username: "e2e.admin", password: "Synthetic-E2E-Admin-Password-123" }) + ")"
    );
    assert.equal(adminSession.role, "admin");
    await assert.rejects(
      () => window.webContents.executeJavaScript(
        "window.pocketDental.updateTeamMemberRole(" + JSON.stringify({ memberId: e2eAdminMemberId, role: "dentist" }) + ")"
      ), /own role/
    );
    await assert.rejects(
      () => window.webContents.executeJavaScript(
        "window.pocketDental.setTeamMemberActive(" + JSON.stringify({ memberId: e2eAdminMemberId, active: false }) + ")"
      ), /own account/
    );
    await assert.rejects(
      () => window.webContents.executeJavaScript(
        "window.pocketDental.resetTeamMemberPassword(" + JSON.stringify({ memberId: e2eAdminMemberId, password: "Synthetic-E2E-Admin-Reset-123" }) + ")"
      ), /own account/
    );
    await assert.rejects(
      () => window.webContents.executeJavaScript(
        "window.pocketDental.createTeamMember(" + JSON.stringify({
          username: "e2e.secondadmin", fullName: "Synthetic Second Admin", role: "admin",
          password: "Synthetic-E2E-Second-Admin-123"
        }) + ")"
      ), /valid staff name/
    );
    const adminBranchRows = await window.webContents.executeJavaScript("window.pocketDental.createBranch({name:'Synthetic E2E Admin Branch'})");
    assert.ok(adminBranchRows.some((branch) => branch.name === "Synthetic E2E Admin Branch"));
    await assert.rejects(
      () => window.webContents.executeJavaScript(
        "window.pocketDental.updateClinicSettings({name:'Admin Must Not Rename Clinic',timezone:'Asia/Kolkata',currency:'INR'})"
      ), /Only the clinic owner/
    );
    await window.webContents.executeJavaScript("window.pocketDental.logout()");
    const restoredOwnerSession = await window.webContents.executeJavaScript(
      "window.pocketDental.login(" + JSON.stringify({ username: ownerInput.username, password: ownerInput.password }) + ")"
    );
    assert.equal(restoredOwnerSession.role, "owner");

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
    const plan = await window.webContents.executeJavaScript(
      "window.pocketDental.createTreatmentPlan(" + JSON.stringify({
        patientId: patient.id, title: "Synthetic E2E restorative plan", notes: "Synthetic acceptance workflow",
        items: [{ procedureName: "Composite restoration", fdiCode: "36", quantity: 1, unitFeePaise: 125000 }]
      }) + ")"
    );
    e2eTreatmentPlanId = plan.id;
    assert.equal(plan.totalAmountPaise, 125000);
    await window.webContents.executeJavaScript(
      "window.pocketDental.recordTreatmentPlanConsent(" + JSON.stringify({
        patientId: patient.id, planId: plan.id, signerName: "Synthetic E2E Patient",
        signerRelationship: "Patient", consentMethod: "WRITTEN",
        consentStatement: "Synthetic acceptance consent statement only; no real patient consent."
      }) + ")"
    );
    const activePlan = await window.webContents.executeJavaScript(
      "window.pocketDental.updateTreatmentPlanStatus(" + JSON.stringify({ patientId: patient.id, planId: plan.id, status: "ACTIVE" }) + ")"
    );
    assert.equal(activePlan.status, "ACTIVE");
    const invoice = await window.webContents.executeJavaScript(
      "window.pocketDental.createInvoice(" + JSON.stringify({ patientId: patient.id, treatmentPlanId: plan.id, notes: "Synthetic E2E invoice" }) + ")"
    );
    e2eInvoiceId = invoice.id;
    assert.equal(invoice.totalPaise, 125000);
    await window.webContents.executeJavaScript(
      "window.pocketDental.issueInvoice(" + JSON.stringify({ patientId: patient.id, invoiceId: invoice.id }) + ")"
    );
    const paidInvoice = await window.webContents.executeJavaScript(
      "window.pocketDental.recordInvoicePayment(" + JSON.stringify({ patientId: patient.id, invoiceId: invoice.id, amountPaise: 125000, paymentMethod: "UPI", reference: "SYNTHETIC-E2E-UPI" }) + ")"
    );
    assert.equal(paidInvoice.status, "PAID");
    assert.equal(paidInvoice.balancePaise, 0);
    const dueDay = new Date();
    dueDay.setDate(dueDay.getDate() + 30);
    const labDueDate = [dueDay.getFullYear(), String(dueDay.getMonth() + 1).padStart(2, "0"), String(dueDay.getDate()).padStart(2, "0")].join("-");
    const labOrder = await window.webContents.executeJavaScript(
      "window.pocketDental.createLabOrder(" + JSON.stringify({
        patientId: patient.id, treatmentPlanId: plan.id, workTypes: ["Composite restoration", "Shade matching"],
        restorationMaterial: "Composite", shade: "A2", fdiCode: "36", labName: "Synthetic E2E Lab",
        technicianName: "Synthetic Technician", dueDate: labDueDate, feePaise: 0, instructions: "Synthetic E2E only"
      }) + ")"
    );
    e2eLabOrderId = labOrder.id;
    assert.deepEqual(labOrder.workTypes, ["Composite restoration", "Shade matching"]);
    const sentLabOrder = await window.webContents.executeJavaScript(
      "window.pocketDental.updateLabOrderStatus(" + JSON.stringify({ patientId: patient.id, orderId: labOrder.id, status: "SENT_TO_LAB", note: "Synthetic E2E dispatch" }) + ")"
    );
    assert.equal(sentLabOrder.status, "SENT_TO_LAB");
    const inventoryItem = await window.webContents.executeJavaScript(
      "window.pocketDental.createInventoryItem(" + JSON.stringify({ itemName: "=HYPERLINK(synthetic)", category: "Dental material", unit: "PCS", reorderLevelMilli: 5000 }) + ")"
    );
    e2eInventoryItemId = inventoryItem.id;
    await window.webContents.executeJavaScript(
      "window.pocketDental.moveInventoryStock(" + JSON.stringify({ itemId: inventoryItem.id, movementType: "STOCK_IN", quantityMilli: 5000, notes: "Synthetic E2E opening stock" }) + ")"
    );
    const afterConsumption = await window.webContents.executeJavaScript(
      "window.pocketDental.consumeLabInventory(" + JSON.stringify({ patientId: patient.id, orderId: labOrder.id, itemId: inventoryItem.id, quantityMilli: 1000, notes: "Synthetic E2E lab material" }) + ")"
    );
    assert.equal(afterConsumption.currentQuantityMilli, 4000);
    const reportDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    const reportExport = await window.webContents.executeJavaScript("window.pocketDental.exportLocalDashboardReportCsv(" + JSON.stringify({ from: reportDay, to: reportDay }) + ")");
    assert.deepEqual(reportExport, { cancelled: false, fileName: "synthetic-clinic-report.csv", from: reportDay, to: reportDay });
    const reportCsv = fs.readFileSync(reportCsvPath, "utf8");
    assert.ok(reportCsv.startsWith("\uFEFF"), "CSV must include a UTF-8 BOM for spreadsheet compatibility");
    assert.ok(reportCsv.includes("POCKETDENTAL PRO — Offline Clinic Report"));
    assert.ok(reportCsv.includes("Collected in range (INR)"));
    assert.ok(reportCsv.includes("'=HYPERLINK(synthetic)"), "CSV formula-like inventory text must be neutralized");
    const savedReport = fs.readFileSync(reportCsvPath);
    cancelNextReportExport = true;
    const cancelledReportExport = await window.webContents.executeJavaScript("window.pocketDental.exportLocalDashboardReportCsv(" + JSON.stringify({ from: reportDay, to: reportDay }) + ")");
    assert.deepEqual(cancelledReportExport, { cancelled: true });
    assert.deepEqual(fs.readFileSync(reportCsvPath), savedReport, "cancelling a second export must not alter the existing report file");
    const importedRadiograph = await window.webContents.executeJavaScript(
      "window.pocketDental.importRadiograph(" + JSON.stringify({
        patientId: patient.id, imageType: "RVG", label: "Synthetic E2E FDI 36 RVG",
        fdiCode: "36", chartSessionId: followup.id
      }) + ")"
    );
    assert.equal(importedRadiograph.cancelled, false);
    assert.ok(importedRadiograph.id);
    assert.match(importedRadiograph.sha256, /^[a-f0-9]{64}$/);
    assert.equal(importedRadiograph.fdiCode, "36");
    assert.equal(importedRadiograph.chartSessionId, followup.id);
    e2eRadiographId = importedRadiograph.id;
    e2eRadiographSha256 = importedRadiograph.sha256;
    const listedRadiographs = await window.webContents.executeJavaScript(
      "window.pocketDental.listRadiographs(" + JSON.stringify(patient.id) + ")"
    );
    assert.equal(listedRadiographs.length, 1);
    assert.equal(listedRadiographs[0].id, importedRadiograph.id);
    const retrievedRadiograph = await window.webContents.executeJavaScript(
      "window.pocketDental.getRadiograph(" + JSON.stringify({ patientId: patient.id, radiographId: importedRadiograph.id }) + ")"
    );
    assert.equal(listedRadiographs[0].sha256, importedRadiograph.sha256);
    assert.equal(retrievedRadiograph.mimeType, "image/png");
    assert.deepEqual(Buffer.from(retrievedRadiograph.base64, "base64"), fs.readFileSync(syntheticRvgPath));
    cancelNextRadiographImport = true;
    const cancelledRadiograph = await window.webContents.executeJavaScript(
      "window.pocketDental.importRadiograph(" + JSON.stringify({
        patientId: patient.id, imageType: "RVG", label: "Must not be saved"
      }) + ")"
    );
    assert.equal(cancelledRadiograph.cancelled, true);
    assert.equal((await window.webContents.executeJavaScript(
      "window.pocketDental.listRadiographs(" + JSON.stringify(patient.id) + ")"
    )).length, 1, "cancelling the file picker must not create a radiograph record");
    const copiedFindings = await window.webContents.executeJavaScript(
      "window.pocketDental.listSurfaceItems(" + JSON.stringify({ patientId: patient.id, sessionId: followup.id }) + ")"
    );
    assert.equal(copiedFindings.length, 1);

    const backupPassphrase = "Portable-Recovery-Passphrase-2026";
    cancelNextBackupPicker = true;
    const cancelledBackup = await window.webContents.executeJavaScript(
      "window.pocketDental.createBackup(" + JSON.stringify({ passphrase: backupPassphrase }) + ")"
    );
    assert.deepEqual(cancelledBackup, { cancelled: true }, "cancelling the backup destination picker must not create a backup");
    const createdBackup = await window.webContents.executeJavaScript(
      "window.pocketDental.createBackup(" + JSON.stringify({ passphrase: backupPassphrase }) + ")"
    );
    assert.equal(createdBackup.cancelled, false);
    assert.match(createdBackup.folderName, /^POCKETDENTAL_BACKUP_/);
    backupPath = path.join(backupRoot, createdBackup.folderName);
    assert.ok(fs.statSync(path.join(backupPath, "clinic.sqlite")).isFile());
    assert.ok(fs.statSync(path.join(backupPath, "key.recovery.json")).isFile());
    assert.ok(fs.statSync(path.join(backupPath, "manifest.json")).isFile());

    const verifiedBackup = await window.webContents.executeJavaScript(
      "window.pocketDental.verifyBackup(" + JSON.stringify({ passphrase: backupPassphrase }) + ")"
    );
    assert.equal(verifiedBackup.cancelled, false);
    assert.equal(verifiedBackup.integrity, "ok");

    const cancelledRestore = await window.webContents.executeJavaScript(
      "window.pocketDental.restoreBackup(" + JSON.stringify({ passphrase: backupPassphrase }) + ")"
    );
    assert.deepEqual(cancelledRestore, { cancelled: true }, "native restore confirmation cancellation must leave the active clinic in place");
    assert.equal(fs.existsSync(path.join(userData, "pre-restore-backups")), false, "restore cancellation must happen before a safety backup is created");
    const clinicAfterCancelledRestore = await window.webContents.executeJavaScript("window.pocketDental.listPatients()");
    assert.equal(clinicAfterCancelledRestore.length, 1);
    assert.equal(clinicAfterCancelledRestore[0].fullName, "Synthetic E2E Patient");
    flowPassed = true;
    app.quit();
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
    app.quit();
  }
});
