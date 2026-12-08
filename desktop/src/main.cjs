const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const APP_ID = "com.svanamsofts.pocketdentalpro";
const RENDERER_URL = pathToFileURL(path.join(__dirname, "../renderer/index.html")).href;
const CHANNELS = Object.freeze({
  getRuntimeInfo: "pocketdental:get-runtime-info"
});

app.setAppUserModelId(APP_ID);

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
      persistence: "not-connected-yet"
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

app.whenReady().then(() => {
  registerIpcHandlers();
  createMainWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

