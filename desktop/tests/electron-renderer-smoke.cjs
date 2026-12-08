const assert = require("node:assert/strict");
const path = require("node:path");
const { app, BrowserWindow, ipcMain } = require("electron");

app.whenReady().then(async () => {
  let window;
  try {
    ipcMain.handle("pocketdental:get-runtime-info", () => ({
      appName: "POCKETDENTAL PRO",
      appVersion: "0.1.0",
      platform: process.platform,
      mode: "renderer-smoke",
      persistence: "synthetic"
    }));
    ipcMain.handle("pocketdental:get-auth-state", () => ({ hasOwner: false, session: null }));

    window = new BrowserWindow({
      show: false,
      width: 1100,
      height: 760,
      webPreferences: {
        preload: path.join(__dirname, "../src/preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true
      }
    });
    await window.loadFile(path.join(__dirname, "../renderer/index.html"));
    const result = await window.webContents.executeJavaScript(`({
      title: document.title,
      setupForm: Boolean(document.getElementById("setupForm")),
      patientForm: Boolean(document.getElementById("patientForm")),
      backupForm: Boolean(document.getElementById("backupForm")),
      patientDetailPanel: Boolean(document.getElementById("patientDetailPanel")),
      clinicalNoteForm: Boolean(document.getElementById("clinicalNoteForm")),
      appointmentsPanel: Boolean(document.getElementById("appointmentsPanel")),
      appointmentForm: Boolean(document.getElementById("appointmentForm")),
      chartSessionForm: Boolean(document.getElementById("chartSessionForm")),
      surfaceForm: Boolean(document.getElementById("surfaceForm")),
      bridge: typeof window.pocketDental?.getRuntimeInfo,
      nodeRequire: typeof window.require,
      processObject: typeof window.process,
      csp: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || ""
    })`);

    assert.equal(result.title, "POCKETDENTAL PRO — Windows");
    assert.equal(result.setupForm, true);
    assert.equal(result.patientForm, true);
    assert.equal(result.backupForm, true);
    assert.equal(result.patientDetailPanel, true);
    assert.equal(result.clinicalNoteForm, true);
    assert.equal(result.appointmentsPanel, true);
    assert.equal(result.appointmentForm, true);
    assert.equal(result.chartSessionForm, true);
    assert.equal(result.surfaceForm, true);

    const chartInteraction = await window.webContents.executeJavaScript(`(() => {
      const dialog = document.getElementById("toothExplanationDialog");
      dialog.showModal = () => { dialog.dataset.smokeOpened = "true"; };
      const dentition = document.getElementById("chartDentition");
      const fdi = document.getElementById("chartFdiCode");
      dentition.value = "ADULT";
      dentition.dispatchEvent(new Event("change", { bubbles: true }));
      fdi.value = "11";
      window.dispatchEvent(new CustomEvent("pocketdental:chart-items", {
        detail: { items: [], editable: false }
      }));
      document.querySelector('.fdi-tooth').click();
      const readOnlySelectionPreserved = fdi.value === "11";
      const explanationOpened = dialog.dataset.smokeOpened === "true";
      window.dispatchEvent(new CustomEvent("pocketdental:chart-items", {
        detail: { items: [], editable: true }
      }));
      const editableTooth = Array.from(document.querySelectorAll(".fdi-tooth"))
        .find((button) => button.textContent.startsWith("28"));
      editableTooth.click();
      const posteriorSurfaces = Array.from(document.querySelectorAll('#surfaceForm select[name="surfaceCode"] option')).map((option) => option.value);
      const anteriorTooth = Array.from(document.querySelectorAll(".fdi-tooth"))
        .find((button) => button.textContent.startsWith("11"));
      anteriorTooth.click();
      const anteriorSurfaces = Array.from(document.querySelectorAll('#surfaceForm select[name="surfaceCode"] option')).map((option) => option.value);
      return {
        readOnlySelectionPreserved,
        explanationOpened,
        editableSelectionPrefilled: fdi.value === "11",
        posteriorSurfaces,
        anteriorSurfaces
      };
    })()`);
    assert.equal(chartInteraction.readOnlySelectionPreserved, true);
    assert.equal(chartInteraction.explanationOpened, true);
    assert.equal(chartInteraction.editableSelectionPrefilled, true);
    assert.deepEqual(chartInteraction.posteriorSurfaces, ["M", "D", "O", "B", "L", "WHOLE"]);
    assert.deepEqual(chartInteraction.anteriorSurfaces, ["M", "D", "I", "F", "P", "WHOLE"]);

    assert.equal(result.bridge, "function");
    assert.equal(result.nodeRequire, "undefined");
    assert.equal(result.processObject, "undefined");
    assert.match(result.csp, /connect-src 'none'/);
    process.stdout.write("Electron renderer UI smoke test passed on " + process.platform + "\n");
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    if (window && !window.isDestroyed()) window.destroy();
    app.quit();
  }
});
