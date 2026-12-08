const { contextBridge, ipcRenderer } = require("electron");

const api = Object.freeze({
  getRuntimeInfo: () => ipcRenderer.invoke("pocketdental:get-runtime-info"),
  getAuthState: () => ipcRenderer.invoke("pocketdental:get-auth-state"),
  bootstrapOwner: (input) => ipcRenderer.invoke("pocketdental:bootstrap-owner", input),
  login: (input) => ipcRenderer.invoke("pocketdental:login", input),
  logout: () => ipcRenderer.invoke("pocketdental:logout"),
  listPatients: () => ipcRenderer.invoke("pocketdental:list-patients"),
  listBranches: () => ipcRenderer.invoke("pocketdental:list-branches"),
  getPatient: (patientId) => ipcRenderer.invoke("pocketdental:get-patient", patientId),
  listClinicalNotes: (patientId) => ipcRenderer.invoke("pocketdental:list-clinical-notes", patientId),
  addClinicalNote: (input) => ipcRenderer.invoke("pocketdental:add-clinical-note", input),
  listAppointments: () => ipcRenderer.invoke("pocketdental:list-appointments"),
  listAppointmentPatients: () => ipcRenderer.invoke("pocketdental:list-appointment-patients"),
  listAppointmentBranches: () => ipcRenderer.invoke("pocketdental:list-appointment-branches"),
  listDentists: () => ipcRenderer.invoke("pocketdental:list-dentists"),
  createAppointment: (input) => ipcRenderer.invoke("pocketdental:create-appointment", input),
  updateAppointmentStatus: (input) => ipcRenderer.invoke("pocketdental:update-appointment-status", input),
  listChartSessions: (patientId) => ipcRenderer.invoke("pocketdental:list-chart-sessions", patientId),
  createChartSession: (input) => ipcRenderer.invoke("pocketdental:create-chart-session", input),
  listSurfaceItems: (input) => ipcRenderer.invoke("pocketdental:list-surface-items", input),
  saveSurfaceItem: (input) => ipcRenderer.invoke("pocketdental:save-surface-item", input),
  signChartSession: (input) => ipcRenderer.invoke("pocketdental:sign-chart-session", input),
  listRadiographs: (patientId) => ipcRenderer.invoke("pocketdental:list-radiographs", patientId),
  getRadiograph: (input) => ipcRenderer.invoke("pocketdental:get-radiograph", input),
  importRadiograph: (input) => ipcRenderer.invoke("pocketdental:import-radiograph", input),
  listTreatmentPlans: (patientId) => ipcRenderer.invoke("pocketdental:list-treatment-plans", patientId),
  createTreatmentPlan: (input) => ipcRenderer.invoke("pocketdental:create-treatment-plan", input),
  updateTreatmentPlanStatus: (input) => ipcRenderer.invoke("pocketdental:update-treatment-plan-status", input),
  registerPatient: (input) => ipcRenderer.invoke("pocketdental:register-patient", input),
  createBackup: (input) => ipcRenderer.invoke("pocketdental:create-backup", input),
  verifyBackup: (input) => ipcRenderer.invoke("pocketdental:verify-backup", input),
  restoreBackup: (input) => ipcRenderer.invoke("pocketdental:restore-backup", input)
});

contextBridge.exposeInMainWorld("pocketDental", api);
