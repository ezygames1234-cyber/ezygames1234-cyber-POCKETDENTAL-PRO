const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { randomUUID } = require("node:crypto");
const { pathToFileURL } = require("node:url");
const { resolveWebBundleDirectory, startLocalWebServer } = require("./local-web-server.cjs");
const { getOrCreateDatabaseKey, storeDatabaseKey } = require("./local-key-manager.cjs");
const { getOrCreateInstallationIdentity } = require("./installation-identity.cjs");
const { getTrialStatus } = require("./trial-service.cjs");
const { createLicenseStore } = require("./license-store.cjs");
const { checkDesktopFeatureAccess } = require("./license-feature-access.cjs");
const { resolveClinicDataDirectory } = require("./data-directory.cjs");
const { swapClinicDataDirectory } = require("./clinic-data-swap.cjs");
const { openEncryptedDatabase } = require("./local-database.cjs");
const { runMigrations } = require("./migration-runner.cjs");
const { LocalAuthService } = require("./local-auth-service.cjs");
const { PatientService } = require("./patient-service.cjs");
const { PatientTransferService } = require("./patient-transfer-service.cjs");
const { ClinicalNoteService } = require("./clinical-note-service.cjs");
const { AppointmentService } = require("./appointment-service.cjs");
const { ToothChartService } = require("./tooth-chart-service.cjs");
const { RadiographService } = require("./radiograph-service.cjs");
const { TreatmentPlanService } = require("./treatment-plan-service.cjs");
const { BillingService } = require("./billing-service.cjs");
const { LabOrderService } = require("./lab-order-service.cjs");
const { InventoryService } = require("./inventory-service.cjs");
const { LocalReportService } = require("./local-report-service.cjs");
const { LocalTeamService } = require("./local-team-service.cjs");
const { ClinicSettingsService } = require("./clinic-settings-service.cjs");
const { LocalSyncOutboxService } = require("./local-sync-outbox-service.cjs");
const { createBackup, verifyBackup, restoreBackupToDirectory } = require("./backup-service.cjs");

const APP_ID = "com.svanamsofts.pocketdentalpro";
const LEGACY_RENDERER_URL = pathToFileURL(path.join(__dirname, "../renderer/index.html")).href;
const CHANNELS = Object.freeze({
  getRuntimeInfo: "pocketdental:get-runtime-info"
});

app.setAppUserModelId(APP_ID);
let localDatabase = null;
let databaseKeyBuffer = null;
let installationIdentity = null;
let trialStatus = null;
let licenseStore = null;
let licenseConfigurationError = null;
let databasePath = null;
let userDataPath = null;
let clinicDataPath = null;
let authService = null;
let patientService = null;
let patientTransferService = null;
let clinicalNoteService = null;
let appointmentService = null;
let toothChartService = null;
let radiographService = null;
let treatmentPlanService = null;
let billingService = null;
let labOrderService = null;
let inventoryService = null;
let reportService = null;
let teamService = null;
let clinicSettingsService = null;
let syncOutboxService = null;
let localWebServer = null;
let mainWindow = null;
let trustedRendererOrigin = null;
let activeRendererUrl = LEGACY_RENDERER_URL;
let shutdownStarted = false;
let shutdownComplete = false;

function assertTrustedRenderer(event) {
  if (!event.senderFrame) throw new Error("Untrusted renderer origin.");
  if (trustedRendererOrigin) {
    let senderOrigin;
    try {
      senderOrigin = new URL(event.senderFrame.url).origin;
    } catch {
      throw new Error("Untrusted renderer origin.");
    }
    if (senderOrigin !== trustedRendererOrigin) throw new Error("Untrusted renderer origin.");
    return;
  }
  if (event.senderFrame.url !== LEGACY_RENDERER_URL) throw new Error("Untrusted renderer origin.");
}
async function requireDesktopFeature(feature) {
  let licenseStatus;
  if (licenseConfigurationError) {
    licenseStatus = { status: "unavailable", message: licenseConfigurationError };
  } else if (licenseStore) {
    try { licenseStatus = await licenseStore.getStatus(); }
    catch (error) {
      throw new Error("Feature access cannot be verified. Clinic data remains available for reading and backup. " +
        (error instanceof Error ? error.message : "Protected licence status is unavailable."));
    }
  } else {
    licenseStatus = { status: "not-configured" };
  }

  // A verified signed licence is authoritative. Do not let a damaged or
  // expired trial record block a device that already has a valid entitlement.
  if (licenseStatus.status === "valid") {
    const licensedDecision = checkDesktopFeatureAccess(licenseStatus, null, feature);
    if (!licensedDecision.allowed) {
      throw new Error("This feature is unavailable (" + licensedDecision.reason + "). Existing clinic data is retained; reading, export and backup remain available.");
    }
    return;
  }
  if (licenseStatus.status !== "not-configured" && licenseStatus.status !== "not-activated") {
    const invalidDecision = checkDesktopFeatureAccess(licenseStatus, null, feature);
    throw new Error("This feature is unavailable (" + invalidDecision.reason + "). Existing clinic data is retained; reading, export and backup remain available.");
  }

  try {
    trialStatus = await getTrialStatus(userDataPath);
  } catch (error) {
    throw new Error("Feature access cannot be verified. Clinic data remains available for reading and backup. " +
      (error instanceof Error ? error.message : "Protected trial status is unavailable."));
  }
  const decision = checkDesktopFeatureAccess(licenseStatus, trialStatus, feature);
  if (!decision.allowed) {
    throw new Error("This feature is unavailable (" + decision.reason + "). Existing clinic data is retained; reading, export and backup remain available.");
  }
}

function registerIpcHandlers() {
  ipcMain.handle(CHANNELS.getRuntimeInfo, (event) => {
    assertTrustedRenderer(event);
    return {
      appName: "POCKETDENTAL PRO",
      appVersion: app.getVersion(),
      platform: process.platform,
      mode: localWebServer ? "desktop-web-shell" : "offline-desktop-poc",
      persistence: "encrypted-sqlite-ready",
      deviceId: installationIdentity.deviceId,
      deviceIdentityType: installationIdentity.identityType,
      trialStatus: trialStatus.status,
      trialDays: trialStatus.trialDays,
      trialDaysRemaining: trialStatus.daysRemaining,
      trialStartedAt: trialStatus.startedAt,
      trialExpiresAt: trialStatus.expiresAt
    };
  });

  ipcMain.handle("pocketdental:get-license-status", async (event) => {
    assertTrustedRenderer(event);
    if (licenseConfigurationError) return { status: "unavailable", message: licenseConfigurationError };
    if (!licenseStore) return { status: "not-configured" };
    try { return await licenseStore.getStatus(); }
    catch (error) { return { status: "unavailable", message: error instanceof Error ? error.message : "Protected licence status is unavailable." }; }
  });
  ipcMain.handle("pocketdental:activate-license", async (event, token) => {
    assertTrustedRenderer(event);
    if (licenseConfigurationError) throw new Error("Licence configuration is unavailable: " + licenseConfigurationError);
    if (!licenseStore) throw new Error("Licence activation is not configured. Install the issuer public key first.");
    if (typeof token !== "string" || token.length < 20 || token.length > 16384) throw new Error("Paste a valid signed licence token.");
    return licenseStore.activate(token);
  });
  ipcMain.handle("pocketdental:get-auth-state", (event) => {
    assertTrustedRenderer(event);
    return authService.getAuthState();
  });
  ipcMain.handle("pocketdental:bootstrap-owner", (event, input) => {
    assertTrustedRenderer(event);
    return authService.bootstrapOwner(input);
  });
  ipcMain.handle("pocketdental:login", (event, input) => {
    assertTrustedRenderer(event);
    return authService.login(input);
  });
  ipcMain.handle("pocketdental:logout", (event) => {
    assertTrustedRenderer(event);
    return authService.logout();
  });
  ipcMain.handle("pocketdental:reset-local-clinic", async (event) => {
    assertTrustedRenderer(event);
    if (app.isPackaged) throw new Error("Local test-clinic reset is disabled in packaged clinic installations.");
    if (authService.getAuthState().session) {
      throw new Error("Sign out before resetting the local test clinic.");
    }
    const confirmation = await dialog.showMessageBox(mainWindow, {
      type: "warning",
      title: "Reset local test clinic",
      message: "Permanently delete this Windows test clinic?",
      detail: "This removes the local clinic database, owner login, encryption key, patient records, images and all other local test data. No backup will be created. Cloud/PWA data is not affected.",
      buttons: ["Cancel", "Delete local test data and restart"],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    });
    if (confirmation.response !== 1) return { cancelled: true };
    if (localWebServer) {
      await localWebServer.stop();
      localWebServer = null;
    }
    if (localDatabase) {
      localDatabase.close();
      localDatabase = null;
    }
    if (clinicDataPath && fs.existsSync(clinicDataPath)) {
      fs.rmSync(clinicDataPath, { recursive: true, force: true });
    }
    for (const filename of ["clinic.sqlite", "database-key.v1.json", "clinic.sqlite-wal", "clinic.sqlite-shm"]) {
      const legacyPath = path.join(userDataPath, filename);
      if (fs.existsSync(legacyPath)) fs.rmSync(legacyPath, { force: true });
    }
    app.relaunch();
    app.exit(0);
    return { cancelled: false, restarting: true };
  });
  ipcMain.handle("pocketdental:export-patients", async (event, input) => {
    assertTrustedRenderer(event); patientTransferService.actor();
    const choice = await dialog.showSaveDialog(mainWindow, { title: "Export encrypted POCKETDENTAL patient records", defaultPath: "POCKETDENTAL-Patients.pdp", filters: [{ name: "Encrypted patient export", extensions: ["pdp"] }] });
    if (choice.canceled || !choice.filePath) return { cancelled: true };
    const result = patientTransferService.exportEncrypted(input && input.passphrase);
    fs.writeFileSync(choice.filePath, result.file, { flag: "w", mode: 0o600 });
    patientTransferService.recordExportCompleted(result);
    return { cancelled: false, count: result.count, fileName: path.basename(choice.filePath) };
  });
  ipcMain.handle("pocketdental:import-patients", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("patients"); patientTransferService.actor();
    const choice = await dialog.showOpenDialog(mainWindow, { title: "Import encrypted POCKETDENTAL patient records", properties: ["openFile"], filters: [{ name: "Encrypted patient export", extensions: ["pdp"] }] });
    if (choice.canceled || !choice.filePaths[0]) return { cancelled: true };
    const stats = fs.statSync(choice.filePaths[0]);
    if (stats.size > 25 * 1024 * 1024) throw new Error("The patient import file exceeds the 25 MB limit.");
    const result = patientTransferService.importEncrypted(fs.readFileSync(choice.filePaths[0]), input && input.passphrase);
    return { cancelled: false, ...result };
  });
  ipcMain.handle("pocketdental:search-patients", (event, input) => { assertTrustedRenderer(event); return patientService.search(input || {}); });
  ipcMain.handle("pocketdental:update-patient", async (event, input) => { assertTrustedRenderer(event);
    await requireDesktopFeature("patients"); return patientService.update(input); });
  ipcMain.handle("pocketdental:archive-patient", async (event, patientId) => { assertTrustedRenderer(event);
    await requireDesktopFeature("patients"); return patientService.archive(patientId); });
  ipcMain.handle("pocketdental:list-patients", (event) => {
    assertTrustedRenderer(event);
    return patientService.list();
  });
  ipcMain.handle("pocketdental:list-branches", (event) => {
    assertTrustedRenderer(event);
    return patientService.listBranches();
  });
  ipcMain.handle("pocketdental:get-patient", (event, patientId) => {
    assertTrustedRenderer(event);
    return patientService.getById(patientId);
  });
  ipcMain.handle("pocketdental:list-clinical-notes", (event, patientId) => {
    assertTrustedRenderer(event);
    return clinicalNoteService.list(patientId);
  });
  ipcMain.handle("pocketdental:list-recent-clinical-notes", (event, filters) => {
    assertTrustedRenderer(event);
    return clinicalNoteService.listRecent(filters);
  });
  ipcMain.handle("pocketdental:add-clinical-note", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("clinical.records");
    return clinicalNoteService.add(input && input.patientId, input);
  });
  ipcMain.handle("pocketdental:list-appointments", (event, filters) => {
    assertTrustedRenderer(event);
    return appointmentService.list(filters);
  });
  ipcMain.handle("pocketdental:list-appointment-patients", (event) => {
    assertTrustedRenderer(event);
    return appointmentService.listPatients();
  });
  ipcMain.handle("pocketdental:list-appointment-branches", (event) => {
    assertTrustedRenderer(event);
    return appointmentService.listBranches();
  });
  ipcMain.handle("pocketdental:list-dentists", (event) => {
    assertTrustedRenderer(event);
    return appointmentService.listDentists();
  });
  ipcMain.handle("pocketdental:create-appointment", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("appointments");
    return appointmentService.create(input);
  });
  ipcMain.handle("pocketdental:update-appointment-status", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("appointments");
    return appointmentService.updateStatus(input);
  });
  ipcMain.handle("pocketdental:reschedule-appointment", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("appointments");
    return appointmentService.reschedule(input);
  });
  ipcMain.handle("pocketdental:get-appointment-history", (event, appointmentId) => {
    assertTrustedRenderer(event);
    return appointmentService.history(appointmentId);
  });
  ipcMain.handle("pocketdental:list-tooth-states", (event, patientId) => {
    assertTrustedRenderer(event);
    return toothChartService.listToothStates(patientId);
  });
  ipcMain.handle("pocketdental:save-tooth-state", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("dental.chart");
    return toothChartService.saveToothState(input && input.patientId, input);
  });
  ipcMain.handle("pocketdental:list-chart-sessions", (event, patientId) => {
    assertTrustedRenderer(event);
    return toothChartService.listSessions(patientId);
  });
  ipcMain.handle("pocketdental:create-chart-session", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("dental.chart");
    return toothChartService.createSession(input && input.patientId, input);
  });
  ipcMain.handle("pocketdental:list-surface-items", (event, input) => {
    assertTrustedRenderer(event);
    return toothChartService.listSurfaceItems(input && input.patientId, input && input.sessionId);
  });
  ipcMain.handle("pocketdental:list-surface-item-events", (event, input) => {
    assertTrustedRenderer(event);
    return toothChartService.listSurfaceItemEvents(input && input.patientId, input && input.sessionId);
  });
  ipcMain.handle("pocketdental:save-surface-item", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("dental.chart");
    return toothChartService.saveSurfaceItem(input && input.patientId, input);
  });
  ipcMain.handle("pocketdental:sign-chart-session", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("dental.chart");
    const confirmation = await dialog.showMessageBox(mainWindow, {
      type: "warning",
      title: "Sign and lock examination",
      message: "Sign this dental chart examination?",
      detail: "After signing, this examination becomes read-only. Use Copy forward to make a new examination for later changes.",
      buttons: ["Cancel", "Sign and lock"],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    });
    if (confirmation.response !== 1) return { cancelled: true };
    return { cancelled: false, ...toothChartService.signSession(input && input.patientId, input && input.sessionId) };
  });
  ipcMain.handle("pocketdental:list-radiographs", (event, patientId) => {
    assertTrustedRenderer(event);
    return radiographService.list(patientId);
  });
  ipcMain.handle("pocketdental:get-radiograph", (event, input) => {
    assertTrustedRenderer(event);
    return radiographService.get(input && input.patientId, input && input.radiographId);
  });
  ipcMain.handle("pocketdental:import-radiograph", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("radiographs");
    const choice = await dialog.showOpenDialog(mainWindow, {
      title: "Choose a patient dental image",
      properties: ["openFile"],
      filters: [{ name: "Dental images", extensions: ["jpg", "jpeg", "png", "webp"] }]
    });
    if (choice.canceled || !choice.filePaths[0]) return { cancelled: true };
    return { cancelled: false, ...radiographService.addFromFile(input && input.patientId, { ...input, filePath: choice.filePaths[0] }) };
  });
  ipcMain.handle("pocketdental:list-treatment-plans", (event, patientId) => {
    assertTrustedRenderer(event);
    return treatmentPlanService.list(patientId);
  });
  ipcMain.handle("pocketdental:create-treatment-plan", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("treatment");
    return treatmentPlanService.create(input && input.patientId, input);
  });
  ipcMain.handle("pocketdental:record-treatment-plan-consent", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("treatment");
    return treatmentPlanService.recordConsent(input && input.patientId,input && input.planId,input);
  });
  ipcMain.handle("pocketdental:update-treatment-plan-status", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("treatment");
    return treatmentPlanService.updateStatus(input && input.patientId, input && input.planId, input && input.status);
  });
  ipcMain.handle("pocketdental:list-invoices", (event, patientId) => {
    assertTrustedRenderer(event);
    return billingService.list(patientId);
  });
  ipcMain.handle("pocketdental:create-invoice", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("billing");
    return billingService.create(input && input.patientId, input);
  });
  ipcMain.handle("pocketdental:issue-invoice", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("billing");
    return billingService.issue(input && input.patientId, input && input.invoiceId);
  });
  ipcMain.handle("pocketdental:record-invoice-payment", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("billing");
    return billingService.recordPayment(input && input.patientId, input && input.invoiceId, input);
  });
  ipcMain.handle("pocketdental:list-lab-orders", (event, patientId) => {
    assertTrustedRenderer(event);
    return labOrderService.list(patientId);
  });
  ipcMain.handle("pocketdental:create-lab-order", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("laboratory");
    return labOrderService.create(input && input.patientId, input);
  });
  ipcMain.handle("pocketdental:update-lab-order-status", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("laboratory");
    return labOrderService.updateStatus(input && input.patientId, input && input.orderId, input && input.status, input && input.note);
  });
  ipcMain.handle("pocketdental:list-inventory-items", (event) => { assertTrustedRenderer(event); return inventoryService.list(); });
  ipcMain.handle("pocketdental:create-inventory-item", async (event, input) => { assertTrustedRenderer(event);
    await requireDesktopFeature("inventory"); return inventoryService.create(input); });
  ipcMain.handle("pocketdental:move-inventory-stock", async (event, input) => { assertTrustedRenderer(event);
    await requireDesktopFeature("inventory"); return inventoryService.move(input && input.itemId, input); });
  ipcMain.handle("pocketdental:list-inventory-movements", (event, itemId) => { assertTrustedRenderer(event); return inventoryService.movements(itemId); });
  ipcMain.handle("pocketdental:consume-lab-inventory", async (event, input) => { assertTrustedRenderer(event);
    await requireDesktopFeature("inventory"); return inventoryService.consumeForLabOrder(input && input.patientId, input && input.orderId, input); });
  ipcMain.handle("pocketdental:get-local-dashboard-report", (event, input) => { assertTrustedRenderer(event); return reportService.dashboard(input || {}); });
  ipcMain.handle("pocketdental:export-local-dashboard-report-csv", async (event, input) => {
    assertTrustedRenderer(event);
    const report = reportService.dashboard(input || {});
    const choice = await dialog.showSaveDialog(mainWindow, {
      title: "Export offline clinic report as CSV",
      defaultPath: `POCKETDENTAL-Clinic-Report-${report.from}-to-${report.to}.csv`,
      filters: [{ name: "CSV spreadsheet", extensions: ["csv"] }]
    });
    if (choice.canceled || !choice.filePath) return { cancelled: true };
    fs.writeFileSync(choice.filePath, reportService.toCsv(report), { encoding: "utf8", flag: "w", mode: 0o600 });
    return { cancelled: false, fileName: path.basename(choice.filePath), from: report.from, to: report.to };
  });
  ipcMain.handle("pocketdental:list-team-members", (event) => { assertTrustedRenderer(event); return teamService.list(); });
  ipcMain.handle("pocketdental:get-sync-summary", (event) => { assertTrustedRenderer(event); return syncOutboxService.summary(); });
  ipcMain.handle("pocketdental:get-clinic-settings", (event) => { assertTrustedRenderer(event); return clinicSettingsService.get(); });
  ipcMain.handle("pocketdental:update-clinic-settings", async (event, input) => { assertTrustedRenderer(event);
    await requireDesktopFeature("settings"); return clinicSettingsService.update(input); });
  ipcMain.handle("pocketdental:create-branch", async (event, input) => { assertTrustedRenderer(event);
    await requireDesktopFeature("settings"); return clinicSettingsService.createBranch(input); });
  ipcMain.handle("pocketdental:rename-branch", async (event, input) => { assertTrustedRenderer(event);
    await requireDesktopFeature("settings"); return clinicSettingsService.renameBranch(input); });
  ipcMain.handle("pocketdental:set-branch-active", async (event, input) => { assertTrustedRenderer(event);
    await requireDesktopFeature("settings"); return clinicSettingsService.setBranchActive(input); });
  ipcMain.handle("pocketdental:create-team-member", async (event, input) => { assertTrustedRenderer(event);
    await requireDesktopFeature("team"); return teamService.create(input); });
  ipcMain.handle("pocketdental:update-team-member-role", async (event, input) => { assertTrustedRenderer(event);
    await requireDesktopFeature("team"); return teamService.updateRole(input && input.memberId, input && input.role); });
  ipcMain.handle("pocketdental:set-team-member-active", async (event, input) => { assertTrustedRenderer(event);
    await requireDesktopFeature("team"); return teamService.setActive(input && input.memberId, input && input.active); });
  ipcMain.handle("pocketdental:reset-team-member-password", async (event, input) => { assertTrustedRenderer(event);
    await requireDesktopFeature("team"); return teamService.resetPassword(input && input.memberId, input && input.password); });
  ipcMain.handle("pocketdental:register-patient", async (event, input) => {
    assertTrustedRenderer(event);
    await requireDesktopFeature("patients");
    return patientService.register(input);
  });
  ipcMain.handle("pocketdental:create-backup", async (event, input) => {
    assertTrustedRenderer(event);
    if (!["owner","admin"].includes(authService.requireActiveSession().role)) throw new Error("Only the clinic owner or an administrator can create backups.");
    const choice = await dialog.showOpenDialog(mainWindow, {
      title: "Choose a folder for the encrypted clinic backup",
      properties: ["openDirectory", "createDirectory"]
    });
    if (choice.canceled || !choice.filePaths[0]) return { cancelled: true };
    const result = createBackup(localDatabase, databasePath, databaseKeyBuffer, choice.filePaths[0], input && input.passphrase, app.getVersion());
    return { cancelled: false, folderName: path.basename(result.backupPath), createdAt: result.createdAt, schemaVersion: result.schemaVersion };
  });
  ipcMain.handle("pocketdental:verify-backup", async (event, input) => {
    assertTrustedRenderer(event);
    if (!["owner","admin"].includes(authService.requireActiveSession().role)) throw new Error("Only the clinic owner or an administrator can verify backups.");
    const choice = await dialog.showOpenDialog(mainWindow, {
      title: "Select the POCKETDENTAL PRO backup folder",
      properties: ["openDirectory"]
    });
    if (choice.canceled || !choice.filePaths[0]) return { cancelled: true };
    return { cancelled: false, ...verifyBackup(choice.filePaths[0], input && input.passphrase) };
  });

  ipcMain.handle("pocketdental:restore-backup", async (event, input) => {
    assertTrustedRenderer(event);
    if (authService.requireActiveSession().role !== "owner") throw new Error("Only the clinic owner can restore a clinic backup.");
    const passphrase = input && input.passphrase;
    const choice = await dialog.showOpenDialog(mainWindow, {
      title: "Select the POCKETDENTAL PRO backup to restore",
      properties: ["openDirectory"]
    });
    if (choice.canceled || !choice.filePaths[0]) return { cancelled: true };

    const backupPath = choice.filePaths[0];
    const verified = verifyBackup(backupPath, passphrase);
    const confirmation = await dialog.showMessageBox(mainWindow, {
      type: "warning",
      title: "Replace the current clinic workspace?",
      message: "Restore this backup and restart POCKETDENTAL PRO?",
      detail: "A safety backup of the current clinic will be created first. The current encrypted data folder will also be retained. After restart, sign in with the owner account contained in the selected backup.",
      buttons: ["Cancel", "Create safety backup and restore"],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    });
    if (confirmation.response !== 1) return { cancelled: true };

    const safetyBackup = createBackup(
      localDatabase, databasePath, databaseKeyBuffer,
      path.join(userDataPath, "pre-restore-backups"), passphrase, app.getVersion()
    );
    const stagingDirectory = path.join(userDataPath, "clinic-data.restore-staging-" + randomUUID());
    let previousDirectory = null;

    try {
      const restored = restoreBackupToDirectory(backupPath, passphrase, stagingDirectory);
      await storeDatabaseKey(stagingDirectory, restored.databaseKey);

      localDatabase.close();
      localDatabase = null;
      previousDirectory = swapClinicDataDirectory(clinicDataPath, stagingDirectory);

      app.relaunch();
      app.exit(0);
      return { cancelled: false, restarting: true, safetyBackupName: path.basename(safetyBackup.backupPath), sourceCreatedAt: verified.createdAt };
    } catch (error) {
      const recoveryDirectory = previousDirectory || error.previousDirectory;
      if (!fs.existsSync(clinicDataPath) && recoveryDirectory && fs.existsSync(recoveryDirectory)) {
        try {
          fs.renameSync(recoveryDirectory, clinicDataPath);
        } catch (recoveryError) {
          dialog.showErrorBox("POCKETDENTAL PRO recovery required", "The previous clinic data folder is preserved at:\\n" + recoveryDirectory + "\\nRestart the application to allow automatic recovery. " + recoveryError.message);
          app.quit();
          throw recoveryError;
        }
      }
      if (!localDatabase && fs.existsSync(clinicDataPath)) {
        databaseKeyBuffer = await getOrCreateDatabaseKey(clinicDataPath);
        databasePath = path.join(clinicDataPath, "clinic.sqlite");
        localDatabase = openEncryptedDatabase(databasePath, databaseKeyBuffer);
        runMigrations(localDatabase, path.join(__dirname, "../migrations"));
        authService = new LocalAuthService(localDatabase);
        patientService = new PatientService(localDatabase, authService);
        patientTransferService = new PatientTransferService(localDatabase, authService, patientService);
        clinicalNoteService = new ClinicalNoteService(localDatabase, authService);
        appointmentService = new AppointmentService(localDatabase, authService);
        toothChartService = new ToothChartService(localDatabase, authService);
        radiographService = new RadiographService(localDatabase, authService, databaseKeyBuffer);
        treatmentPlanService = new TreatmentPlanService(localDatabase, authService);
        billingService = new BillingService(localDatabase, authService);
        labOrderService = new LabOrderService(localDatabase, authService);
        inventoryService = new InventoryService(localDatabase, authService);
        reportService = new LocalReportService(localDatabase, authService);
        teamService = new LocalTeamService(localDatabase, authService);
        clinicSettingsService = new ClinicSettingsService(localDatabase, authService);
        syncOutboxService = new LocalSyncOutboxService(localDatabase, authService);
      }
      if (fs.existsSync(stagingDirectory)) fs.rmSync(stagingDirectory, { recursive: true, force: true });
      throw error;
    }
  });
}

function createMainWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 980,
    minHeight: 680,
    show: false,
    backgroundColor: "#F5F7FA",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  });
  mainWindow = window;
  window.once("closed", () => {
    if (mainWindow === window) mainWindow = null;
  });

  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, targetUrl) => {
    let allowed = targetUrl === LEGACY_RENDERER_URL;
    if (trustedRendererOrigin) {
      try {
        allowed = new URL(targetUrl).origin === trustedRendererOrigin;
      } catch {
        allowed = false;
      }
    }
    if (!allowed) event.preventDefault();
  });
  window.once("ready-to-show", () => window.show());
  if (localWebServer) window.loadURL(activeRendererUrl);
  else window.loadFile(path.join(__dirname, "../renderer/index.html"));
  return window;
}

app.whenReady().then(async () => {
  try {
    userDataPath = app.getPath("userData");
    installationIdentity = await getOrCreateInstallationIdentity(userDataPath);
    const configuredIssuerPublicKey = process.env.POCKETDENTAL_LICENSE_PUBLIC_KEY
      ? process.env.POCKETDENTAL_LICENSE_PUBLIC_KEY.replace(/\\n/g, "\n")
      : "";
    if (configuredIssuerPublicKey) {
      try {
        licenseStore = createLicenseStore(userDataPath, {
          publicKey: configuredIssuerPublicKey,
          deviceId: installationIdentity.deviceId
        });
      } catch (error) {
        licenseConfigurationError = error instanceof Error ? error.message : "Issuer public key configuration is invalid.";
      }
    }
    trialStatus = await getTrialStatus(userDataPath);
    clinicDataPath = resolveClinicDataDirectory(userDataPath);
    databaseKeyBuffer = await getOrCreateDatabaseKey(clinicDataPath);
    databasePath = path.join(clinicDataPath, "clinic.sqlite");
    localDatabase = openEncryptedDatabase(databasePath, databaseKeyBuffer);
    runMigrations(localDatabase, path.join(__dirname, "../migrations"));
    authService = new LocalAuthService(localDatabase);
    patientService = new PatientService(localDatabase, authService);
        patientTransferService = new PatientTransferService(localDatabase, authService, patientService);
    clinicalNoteService = new ClinicalNoteService(localDatabase, authService);
    appointmentService = new AppointmentService(localDatabase, authService);
    toothChartService = new ToothChartService(localDatabase, authService);
    radiographService = new RadiographService(localDatabase, authService, databaseKeyBuffer);
    treatmentPlanService = new TreatmentPlanService(localDatabase, authService);
    billingService = new BillingService(localDatabase, authService);
    labOrderService = new LabOrderService(localDatabase, authService);
    inventoryService = new InventoryService(localDatabase, authService);
    reportService = new LocalReportService(localDatabase, authService);
    teamService = new LocalTeamService(localDatabase, authService);
    clinicSettingsService = new ClinicSettingsService(localDatabase, authService);
    syncOutboxService = new LocalSyncOutboxService(localDatabase, authService);
    localDatabase.exec(`
      CREATE TABLE IF NOT EXISTS local_app_metadata (
        metadata_key TEXT PRIMARY KEY,
        metadata_value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);
    localDatabase.prepare(`
      INSERT INTO local_app_metadata(metadata_key, metadata_value, updated_at)
      VALUES ('desktop_poc_schema', '0.1.0', ?)
      ON CONFLICT(metadata_key) DO UPDATE SET
        metadata_value = excluded.metadata_value,
        updated_at = excluded.updated_at
    `).run(new Date().toISOString());

    registerIpcHandlers();
    const webBundleDirectory = resolveWebBundleDirectory({
      isPackaged: app.isPackaged,
      resourcesPath: process.resourcesPath,
      desktopDirectory: path.resolve(__dirname, "..")
    });
    if (fs.existsSync(path.join(webBundleDirectory, "server.js"))) {
      localWebServer = await startLocalWebServer({
        bundleDirectory: webBundleDirectory,
        // The Windows edition is a local-first application and does not use
        // Supabase for authentication or clinic storage. Next.js still loads
        // shared server modules (including the web auth callback) that expect
        // these public settings to exist. Supply deliberately unreachable,
        // non-secret local placeholders so those modules cannot block startup
        // or accidentally connect to a real cloud project.
        env: {
          POCKETDENTAL_DESKTOP_MODE: "1",
          NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:1",
          NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_desktop_local_only",
          NEXT_PUBLIC_SUPABASE_ANON_KEY: ""
        },
        onError: (error) => {
          console.error("POCKETDENTAL PRO local web-server process error:", error);
          if (!shutdownStarted) {
            dialog.showErrorBox("POCKETDENTAL PRO local service error", error.message);
            app.quit();
          }
        }
      });
      trustedRendererOrigin = localWebServer.origin;
      activeRendererUrl = new URL("/desktop", localWebServer.origin).toString();
    } else if (app.isPackaged) {
      throw new Error("The packaged POCKETDENTAL PRO web application is missing. Reinstall a complete desktop build; the application will not fall back to the demonstration screen.");
    }
    createMainWindow();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
  } catch (error) {
    dialog.showErrorBox(
      "POCKETDENTAL PRO could not unlock local storage",
      error instanceof Error ? error.message : "Protected local storage initialization failed."
    );
    app.quit();
  }
});

app.on("before-quit", (event) => {
  if (shutdownComplete) return;
  event.preventDefault();
  if (shutdownStarted) return;
  shutdownStarted = true;

  (async () => {
    try {
      if (localWebServer) {
        await localWebServer.stop();
        localWebServer = null;
      }
    } finally {
      if (localDatabase) {
        localDatabase.close();
        localDatabase = null;
      }
      shutdownComplete = true;
      app.quit();
    }
  })().catch((error) => {
    console.error("POCKETDENTAL PRO shutdown error:", error);
    if (localDatabase) {
      try { localDatabase.close(); } catch (closeError) { console.error(closeError); }
      localDatabase = null;
    }
    shutdownComplete = true;
    app.exit(1);
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

