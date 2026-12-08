const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { getOrCreateDatabaseKey } = require("./local-key-manager.cjs");
const { openEncryptedDatabase } = require("./local-database.cjs");
const { runMigrations } = require("./migration-runner.cjs");
const { LocalAuthService } = require("./local-auth-service.cjs");
const { PatientService } = require("./patient-service.cjs");
const { createBackup, verifyBackup } = require("./backup-service.cjs");

const APP_ID = "com.svanamsofts.pocketdentalpro";
const RENDERER_URL = pathToFileURL(path.join(__dirname, "../renderer/index.html")).href;
const CHANNELS = Object.freeze({
  getRuntimeInfo: "pocketdental:get-runtime-info"
});

app.setAppUserModelId(APP_ID);
let localDatabase = null;
let databaseKeyBuffer = null;
let databasePath = null;
let authService = null;
let patientService = null;

function assertTrustedRenderer(event) {
  if (!event.senderFrame || event.senderFrame.url !== RENDERER_URL) {
    throw new Error("Untrusted renderer origin.");
  }
}

function registerIpcHandlers() {
  ipcMain.handle(CHANNELS.getRuntimeInfo, (event) => {
    assertTrustedRenderer(event);
    return {
      appName: "POCKETDENTAL PRO",
      appVersion: app.getVersion(),
      platform: process.platform,
      mode: "offline-desktop-poc",
      persistence: "encrypted-sqlite-ready"
    };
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
  ipcMain.handle("pocketdental:list-patients", (event) => {
    assertTrustedRenderer(event);
    return patientService.list();
  });
  ipcMain.handle("pocketdental:register-patient", (event, input) => {
    assertTrustedRenderer(event);
    return patientService.register(input);
  });
  ipcMain.handle("pocketdental:create-backup", async (event, input) => {
    assertTrustedRenderer(event);
    const choice = await dialog.showOpenDialog({
      title: "Choose a folder for the encrypted clinic backup",
      properties: ["openDirectory", "createDirectory"]
    });
    if (choice.canceled || !choice.filePaths[0]) return { cancelled: true };
    const result = createBackup(localDatabase, databasePath, databaseKeyBuffer, choice.filePaths[0], input && input.passphrase, app.getVersion());
    return { cancelled: false, folderName: path.basename(result.backupPath), createdAt: result.createdAt, schemaVersion: result.schemaVersion };
  });
  ipcMain.handle("pocketdental:verify-backup", async (event, input) => {
    assertTrustedRenderer(event);
    const choice = await dialog.showOpenDialog({
      title: "Select the POCKETDENTAL PRO backup folder",
      properties: ["openDirectory"]
    });
    if (choice.canceled || !choice.filePaths[0]) return { cancelled: true };
    return { cancelled: false, ...verifyBackup(choice.filePaths[0], input && input.passphrase) };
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

  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, targetUrl) => {
    if (targetUrl !== RENDERER_URL) event.preventDefault();
  });
  window.once("ready-to-show", () => window.show());
  window.loadFile(path.join(__dirname, "../renderer/index.html"));
  return window;
}

app.whenReady().then(async () => {
  try {
    const userDataPath = app.getPath("userData");
    databaseKeyBuffer = await getOrCreateDatabaseKey(userDataPath);
    databasePath = path.join(userDataPath, "clinic.sqlite");
    localDatabase = openEncryptedDatabase(databasePath, databaseKeyBuffer);
    runMigrations(localDatabase, path.join(__dirname, "../migrations"));
    authService = new LocalAuthService(localDatabase);
    patientService = new PatientService(localDatabase, authService);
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

app.on("before-quit", () => {
  if (localDatabase) {
    localDatabase.close();
    localDatabase = null;
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

