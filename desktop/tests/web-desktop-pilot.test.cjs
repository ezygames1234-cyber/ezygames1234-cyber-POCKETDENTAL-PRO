const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../../");
const page = fs.readFileSync(path.join(root, "web/src/app/desktop/page.tsx"), "utf8");
const bridgeTypes = fs.readFileSync(path.join(root, "web/src/types/pocketdental-desktop.d.ts"), "utf8");
const preload = fs.readFileSync(path.join(root, "desktop/src/preload.cjs"), "utf8");
const main = fs.readFileSync(path.join(root, "desktop/src/main.cjs"), "utf8");
const radiographService = fs.readFileSync(path.join(root, "desktop/src/radiograph-service.cjs"), "utf8");
const radiographMigration = fs.readFileSync(path.join(root, "desktop/migrations/0006_encrypted_radiograph_vault.sql"), "utf8");
const treatmentPlanService = fs.readFileSync(path.join(root, "desktop/src/treatment-plan-service.cjs"), "utf8");
const treatmentPlanMigration = fs.readFileSync(path.join(root, "desktop/migrations/0008_treatment_plan_lifecycle_guards.sql"), "utf8");
const inventoryService = fs.readFileSync(path.join(root, "desktop/src/inventory-service.cjs"), "utf8");
const inventoryMigration = fs.readFileSync(path.join(root, "desktop/migrations/0011_local_inventory.sql"), "utf8");
const reportService = fs.readFileSync(path.join(root, "desktop/src/local-report-service.cjs"), "utf8");
const teamService = fs.readFileSync(path.join(root, "desktop/src/local-team-service.cjs"), "utf8");
const passwordHashService = fs.readFileSync(path.join(root, "desktop/src/password-hash.cjs"), "utf8");
const teamMigration = fs.readFileSync(path.join(root, "desktop/migrations/0012_local_team_management.sql"), "utf8");
const clinicSettingsService = fs.readFileSync(path.join(root, "desktop/src/clinic-settings-service.cjs"), "utf8");
const clinicSettingsMigration = fs.readFileSync(path.join(root, "desktop/migrations/0013_local_clinic_settings.sql"), "utf8");

test("local sync queue summary is initialized on startup and exposed only through protected IPC", () => {
  assert.equal((main.match(/syncOutboxService = new LocalSyncOutboxService\(localDatabase, authService\)/g) || []).length, 2);
  assert.match(main, /pocketdental:get-sync-summary/);
  assert.match(main, /return syncOutboxService\.summary\(\)/);
  assert.match(preload, /getSyncSummary: \(\) => ipcRenderer\.invoke\("pocketdental:get-sync-summary"\)/);
  assert.ok(bridgeTypes.includes("getSyncSummary(): Promise<{ total: number; byStatus: Record<string, number> }>"));
  assert.match(page, /Offline synchronization queue/);
  assert.match(page, /Cloud sync transport is not connected yet/);
  assert.match(page, /does not start a network transfer or mark events as synchronized/);
});

test("desktop pilot uses only the exposed local IPC bridge for auth and patient operations", () => {
  for (const method of ["getRuntimeInfo", "getAuthState", "bootstrapOwner", "login", "logout", "listPatients", "searchPatients", "updatePatient", "archivePatient", "listBranches", "registerPatient", "getPatient", "listClinicalNotes", "addClinicalNote", "listChartSessions", "listSurfaceItems", "createChartSession", "saveSurfaceItem", "signChartSession", "listRadiographs", "getRadiograph", "importRadiograph", "listTreatmentPlans", "createTreatmentPlan", "updateTreatmentPlanStatus", "listAppointments", "listAppointmentPatients", "listAppointmentBranches", "listDentists", "createAppointment", "updateAppointmentStatus"]) {
    assert.match(preload, new RegExp(method + ":"));
    assert.match(bridgeTypes, new RegExp(method + "\\("));
  }
  assert.match(page, /window\.pocketDental/);
  assert.match(main, /new URL\("\/desktop", localWebServer\.origin\)/);
});

test("desktop pilot is explicitly separate from the Supabase PWA path", () => {
  assert.doesNotMatch(page, /supabase/i);
  assert.match(page, /Windows desktop runtime required/);
  assert.match(page, /normal web\/PWA version is unchanged/);
});

test("Windows clinical records use the protected local search/filter bridge", () => {
  const records = fs.readFileSync(path.join(root, "web/src/app/clinical-records/desktop-page.tsx"), "utf8");
  assert.match(main, /pocketdental:list-recent-clinical-notes/);
  assert.match(preload, /listRecentClinicalNotes:.*pocketdental:list-recent-clinical-notes/);
  assert.match(records, /api\.listRecentClinicalNotes\(filters\)/);
  assert.match(records, /Search patient, ID or note text/);
  assert.match(records, /Signature status/);
  assert.match(records, /up to 200 matching local records/);
  assert.match(records, /This index is read-only/);
});

test("Windows laboratory orders preserve normalized multiple work types", () => {
  const page = fs.readFileSync(path.join(root, "web/src/app/laboratory/desktop-page.tsx"), "utf8");
  const service = fs.readFileSync(path.join(root, "desktop/src/lab-order-service.cjs"), "utf8");
  const migration = fs.readFileSync(path.join(root, "desktop/migrations/0019_normalized_lab_work_types.sql"), "utf8");
  assert.match(page, /workTypes,restorationMaterial/);
  assert.match(page, /within 500 characters/);
  assert.match(service, /local_lab_order_work_types/);
  assert.match(service, /workType\.length>500/);
  assert.match(migration, /local_lab_work_type_no_update/);
  assert.match(migration, /local_lab_work_type_parent_guard/);
});

test("desktop patient detail reads local patient, clinical-note and FDI chart services", () => {
  assert.match(page, /Open local record/);
  assert.match(page, /api\.getPatient\(patientId\)/);
  assert.match(page, /api\.listClinicalNotes\(patientId\)/);
  assert.match(page, /api\.listChartSessions\(patientId\)/);
  assert.match(page, /pocketDental\?\.addClinicalNote/);
  assert.match(page, /FDI chart examinations/);
  assert.match(page, /createLocalExam/);
  assert.match(page, /saveLocalFinding/);
  assert.match(page, /Create FDI examination/);
  assert.match(page, /Save FDI finding/);
  assert.match(page, /ADULT_FDI_OPTIONS/);
  assert.match(page, /PRIMARY_FDI_OPTIONS/);
  assert.match(page, /validSurfaces\(chartDraft\.fdiCode\)/);
  assert.match(page, /Sign & lock/);
  assert.match(page, /Book appointment locally/);
  assert.match(main, /appointmentService\.list\(filters\)/);
  assert.match(preload, /listAppointments: \(filters\)/);
  assert.ok(bridgeTypes.includes("listAppointments(filters?: { from?: string; to?: string; status?: string; branchId?: string; query?: string })"));
  assert.match(page, /Apply filters/);
  assert.match(page, /All statuses/);
  assert.match(page, /Search patient, ID, mobile, dentist or reason/);
  assert.match(page, /setAppointmentPreset\("today"\)/);
  assert.match(page, /setAppointmentPreset\("week"\)/);
  assert.match(page, /setAppointmentPreset\("month"\)/);
  assert.match(page, /setAppointmentPreset\("calendar"\)/);
  assert.match(page, /navigateCalendarMonth\(-1\)/);
  assert.match(page, /navigateCalendarMonth\(1\)/);
  assert.match(page, /selectCalendarDay\(date\)/);
  assert.match(page, /appointmentView==="calendar"/);
  assert.match(page, /Appointment counts reflect the current status/);
  assert.match(page, /weekday:"long",day:"numeric",month:"long",year:"numeric"/);
  assert.match(main, /pocketdental:reschedule-appointment/);
  assert.match(preload, /rescheduleAppointment:/);
  assert.ok(bridgeTypes.includes("rescheduleAppointment("));
  assert.match(page, /Reschedule appointment/);
  assert.match(page, /saveAppointmentReschedule/);
  assert.match(page, /Save reschedule/);
  assert.match(main, /pocketdental:get-appointment-history/);
  assert.match(preload, /getAppointmentHistory:/);
  assert.ok(bridgeTypes.includes("getAppointmentHistory("));
  assert.match(page, /Appointment history/);
  assert.match(page, /toggleAppointmentHistory/);
  assert.match(page, /RVG and dental images/);
  assert.match(page, /importLocalRadiograph/);
  assert.match(page, /AES-256-GCM/);
  assert.match(page, /Treatment plans and estimates/);
  assert.match(page, /createLocalTreatmentPlan/);
  assert.match(page, /Save treatment plan/);
  assert.match(page, /changeTreatmentPlanStatus/);
  assert.match(page, /createLocalAppointment/);
  assert.match(page, /changeAppointmentStatus/);
  assert.match(page, /refreshAppointments\(auth\.session\.role\)/);
  assert.match(page, /refreshAppointments\(next\.role\)/);
  assert.match(page, /Copy forward/);
  assert.match(page, /signChartSession/);
  assert.match(page, /\[session\?\.role\]/);
  assert.match(main, /openEncryptedDatabase\(databasePath, databaseKeyBuffer\)/);
});

test("radiograph vault is exposed only through the native file picker and authenticated local service", () => {
  assert.match(main, /pocketdental:import-radiograph/);
  assert.match(main, /dialog\.showOpenDialog/);
  assert.match(main, /radiographService\.addFromFile/);
  assert.match(main, /radiographService\.get/);
  assert.match(radiographService, /aes-256-gcm/);
  assert.match(radiographService, /hkdfSync/);
  assert.match(radiographService, /MAX_BYTES = 20 \* 1024 \* 1024/);
  assert.match(radiographMigration, /patient_radiographs_immutable_update/);
  assert.match(radiographMigration, /patient_radiographs_no_delete/);
});

test("treatment plans use clinic-scoped local service and database lifecycle guards", () => {
  assert.match(main, /pocketdental:create-treatment-plan/);
  assert.match(main, /pocketdental:update-treatment-plan-status/);
  assert.match(treatmentPlanService, /totalAmountPaise/);
  assert.match(treatmentPlanService, /TREATMENT_PLAN_CREATED/);
  assert.match(treatmentPlanMigration, /treatment_plans_status_guard_update/);
  assert.match(treatmentPlanMigration, /treatment_plans_no_delete/);

  assert.match(page, /Local billing and payments/);
  assert.match(page, /createInvoice/);
  assert.match(page, /recordInvoicePayment/);
  assert.match(preload, /pocketdental:list-invoices/);

  assert.match(page, /Laboratory orders/);
  assert.match(page, /createLabOrder/);
  assert.match(page, /updateLabOrderStatus/);
  assert.match(preload, /pocketdental:list-lab-orders/);

  for (const method of ["listInventoryItems", "createInventoryItem", "moveInventoryStock", "listInventoryMovements", "consumeLabInventory"]) {
    assert.match(preload, new RegExp(method + ":"));
    assert.ok(bridgeTypes.includes(method + "("));
  }
  assert.match(main, /pocketdental:list-inventory-items/);
  assert.match(main, /pocketdental:create-inventory-item/);
  assert.match(main, /pocketdental:move-inventory-stock/);
  assert.match(main, /pocketdental:list-inventory-movements/);
  assert.match(main, /pocketdental:consume-lab-inventory/);
  assert.match(page, /Local inventory and stock control/);
  assert.match(page, /consumeLabStock/);
  assert.match(inventoryService, /LAB_CONSUMPTION/);
  assert.match(inventoryMigration, /insufficient inventory stock/);
  assert.match(inventoryMigration, /local_inventory_movement_no_delete/);
  assert.match(inventoryMigration, /local_inventory_lab_consumption_once/);
  assert.match(page, /api.listInventoryItems\(\)/);
  assert.match(page, /setInventoryItems\(inventoryRows\)/);
});

test("offline dashboard reports use clinic-scoped local data and role-restricted IPC", () => {
  assert.match(main, /new LocalReportService\(localDatabase, authService\)/);
  assert.match(main, /pocketdental:get-local-dashboard-report/);
  assert.match(preload, /getLocalDashboardReport:/);
  assert.ok(bridgeTypes.includes("getLocalDashboardReport("));
  assert.match(page, /Offline clinic dashboard and reports/);
  assert.match(page, /Apply date range/);
  assert.match(page, /Daily collections/);
  assert.match(reportService, /REPORT_ROLES/);
  assert.match(reportService, /WHERE practice_id=\?/);
  assert.match(reportService, /outstandingPaise/);
  assert.match(reportService, /lowStockItems/);
});

test("local team management is protected by owner/admin roles and immutable owner membership", () => {
  assert.ok(main.includes("new LocalTeamService(localDatabase, authService)"));
  for (const channel of ["list-team-members","create-team-member","update-team-member-role","set-team-member-active","reset-team-member-password"]) assert.match(main, new RegExp("pocketdental:" + channel));
  for (const method of ["listTeamMembers","createTeamMember","updateTeamMemberRole","setTeamMemberActive","resetTeamMemberPassword"]) {
    assert.ok(preload.includes(method + ":"));
    assert.ok(bridgeTypes.includes(method + "("));
  }
  assert.match(page, /Local team management/);
  assert.match(page, /createLocalTeamMember/);
  assert.match(page, /resetLocalTeamPassword/);
  assert.match(teamService, /createPasswordHash/);
  assert.match(teamService, /password-hash\\.cjs/);
  assert.match(passwordHashService, /scryptSync/);
  assert.match(passwordHashService, /N: 32768/);
  assert.match(teamService, /Only the clinic owner or an administrator/);
  assert.match(teamMigration, /practice_members_owner_role_immutable/);
  assert.match(teamMigration, /practice_members_owner_no_delete/);
});

test("encrypted backup controls are role-guarded and available in the local workspace", () => {
  assert.match(main, /Only the clinic owner or an administrator can create backups/);
  assert.match(main, /Only the clinic owner can restore a clinic backup/);
  assert.match(page, /Encrypted backup and recovery/);
  assert.match(page, /createEncryptedBackup/);
  assert.match(page, /verifyEncryptedBackup/);
  assert.match(page, /restoreEncryptedBackup/);
  assert.ok(bridgeTypes.includes("createBackup("));
  assert.ok(bridgeTypes.includes("verifyBackup("));
  assert.ok(bridgeTypes.includes("restoreBackup("));
});

test("patient register supports local search, edit and archive with retained history", () => {
  for (const channel of ["search-patients","update-patient","archive-patient"]) assert.match(main,new RegExp("pocketdental:"+channel));
  for (const method of ["searchPatients","updatePatient","archivePatient"]) {
    assert.ok(preload.includes(method+":"));
    assert.ok(bridgeTypes.includes(method+"("));
  }
  assert.match(page,/Search name, patient ID or mobile/);
  assert.match(page,/savePatientEdits/);
  assert.match(page,/archiveLocalPatient/);
  assert.match(page,/Include archived/);
  assert.match(page,/Clinical, billing and audit history will be retained/);
});

test("patient transfer uses encrypted files, native dialogs and owner/admin permissions", () => {
  for (const method of ["exportPatients","importPatients"]) {
    assert.ok(preload.includes(method+":"));
    assert.ok(bridgeTypes.includes(method+"("));
  }
  assert.match(main,/dialog\.showSaveDialog/);
  assert.match(main,/dialog\.showOpenDialog/);
  assert.match(main,/patientTransferService\.exportEncrypted/);
  assert.match(main,/patientTransferService\.importEncrypted/);
  assert.match(page,/Encrypted patient import and export/);
  assert.match(page,/AES-256-GCM encrypted file/);
  assert.match(page,/Export encrypted patients/);
  assert.match(page,/Import encrypted patients/);
});

test("clinic profile and branch management use the protected local service and retention-safe schema", () => {
  for (const method of ["getClinicSettings", "updateClinicSettings", "createBranch", "renameBranch", "setBranchActive"]) {
    assert.ok(preload.includes(method + ":"));
    assert.ok(bridgeTypes.includes(method + "("));
  }
  for (const channel of ["get-clinic-settings", "update-clinic-settings", "create-branch", "rename-branch", "set-branch-active"]) {
    assert.match(main, new RegExp("pocketdental:" + channel));
  }
  assert.match(page, /Clinic settings and branches/);
  assert.match(page, /Branch management/);
  assert.match(page, /saveClinicSettings/);
  assert.match(page, /addLocalBranch/);
  assert.match(page, /toggleLocalBranch/);
  assert.match(clinicSettingsService, /Only the clinic owner can change clinic identity/);
  assert.match(clinicSettingsService, /Only the clinic owner or an administrator/);
  assert.match(clinicSettingsService, /at least one active branch/);
  assert.match(clinicSettingsService, /active patients/);
  assert.match(clinicSettingsService, /active appointments/);
  assert.match(clinicSettingsMigration, /branches_no_delete/);
});


test("clinic settings service is initialized exactly once on normal and recovery startup", () => {
  const initializations = main.match(/clinicSettingsService = new ClinicSettingsService\(localDatabase, authService\)/g) || [];
  assert.equal(initializations.length, 2);
  assert.match(main, /teamService = new LocalTeamService\(localDatabase, authService\);\s+clinicSettingsService = new ClinicSettingsService\(localDatabase, authService\);\s+syncOutboxService = new LocalSyncOutboxService\(localDatabase, authService\);\s+localDatabase\.exec/);
  assert.match(main, /teamService = new LocalTeamService\(localDatabase, authService\);\s+clinicSettingsService = new ClinicSettingsService\(localDatabase, authService\);\s+syncOutboxService = new LocalSyncOutboxService\(localDatabase, authService\);\s+\}/);
});
