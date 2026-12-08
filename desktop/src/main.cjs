const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { getOrCreateDatabaseKey } = require("./local-key-manager.cjs");
const { openEncryptedDatabase } = require("./local-database.cjs");

const APP_ID = "com.svanamsofts.pocketdentalpro";
const RENDERER_URL = pathToFileURL(path.join(__dirname, "../renderer/index.html")).href;
const CHANNELS = Object.freeze({
  getRuntimeInfo: "pocketdental:get-runtime-info"
});

app.setAppUserModelId(APP_ID);
let localDatabase = null;

function registerIpcHandlers() {
  ipcMain.handle(CHANNELS.getRuntimeInfo, (event) => {
    if (!event.senderFrame || event.senderFrame.url !== RENDERER_URL) {
      throw new Error("Untrusted renderer origin.");
    }
    return {
      appName: "POCKETDENTAL PRO",
      appVersion: app.getVersion(),
      platform: process.platform,
      mode: "offline-desktop-poc",
      persistence: "encrypted-sqlite-ready"
    };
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
    const databaseKey = await getOrCreateDatabaseKey(userDataPath);
    localDatabase = openEncryptedDatabase(path.join(userDataPath, "clinic.sqlite"), databaseKey);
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

