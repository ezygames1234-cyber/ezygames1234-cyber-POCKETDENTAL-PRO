const { contextBridge, ipcRenderer } = require("electron");

const api = Object.freeze({
  getRuntimeInfo: () => ipcRenderer.invoke("pocketdental:get-runtime-info")
});

contextBridge.exposeInMainWorld("pocketDental", api);
