const { contextBridge, ipcRenderer } = require("electron");

const api = Object.freeze({
  getRuntimeInfo: () => ipcRenderer.invoke("pocketdental:get-runtime-info"),
  getAuthState: () => ipcRenderer.invoke("pocketdental:get-auth-state"),
  bootstrapOwner: (input) => ipcRenderer.invoke("pocketdental:bootstrap-owner", input),
  login: (input) => ipcRenderer.invoke("pocketdental:login", input),
  logout: () => ipcRenderer.invoke("pocketdental:logout"),
  listPatients: () => ipcRenderer.invoke("pocketdental:list-patients"),
  registerPatient: (input) => ipcRenderer.invoke("pocketdental:register-patient", input)
});

contextBridge.exposeInMainWorld("pocketDental", api);
