const notice = document.getElementById("notice");
const setupPanel = document.getElementById("setupPanel");
const loginPanel = document.getElementById("loginPanel");
const workspacePanel = document.getElementById("workspacePanel");
const runtime = document.getElementById("runtime");
let activePatientId = null;
let canManageAppointments = false;
let activeChartSessionId = null;
let canEditChart = false;

function showNotice(message, isError = false) {
  notice.textContent = message || "";
  notice.classList.toggle("error", Boolean(isError));
  notice.classList.toggle("visible", Boolean(message));
}

function setVisible(element, visible) {
  element.classList.toggle("hidden", !visible);
}

function readForm(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function addPatientRow(patient) {
  const item = document.createElement("li");
  const details = document.createElement("div");
  const name = document.createElement("strong");
  const meta = document.createElement("span");
  const alerts = document.createElement("span");
  const code = document.createElement("b");
  const open = document.createElement("button");
  name.textContent = patient.fullName;
  meta.textContent = [patient.phone, patient.gender, patient.dateOfBirth, patient.branchName].filter(Boolean).join(" · ");
  alerts.textContent = patient.medicalAlerts && patient.medicalAlerts.length ? "Alerts: " + patient.medicalAlerts.join(", ") : "";
  code.textContent = patient.patientCode;
  open.type = "button";
  open.className = "secondary patient-open-button";
  open.textContent = "Open record";
  open.addEventListener("click", () => openPatient(patient.id));
  details.append(name, meta);
  if (alerts.textContent) details.append(alerts);
  item.append(details, code, open);
  return item;
}

async function loadBranches() {
  const branches = await window.pocketDental.listBranches();
  const select = document.getElementById("branchSelect");
  const previous = select.value;
  select.replaceChildren();
  for (const branch of branches) {
    const option = document.createElement("option");
    option.value = branch.id;
    option.textContent = branch.name;
    select.append(option);
  }
  if (branches.some((branch) => branch.id === previous)) select.value = previous;
}

function addPatientDetail(label, value) {
  const row = document.createElement("div");
  const term = document.createElement("strong");
  const description = document.createElement("span");
  term.textContent = label;
  description.textContent = value || "—";
  row.append(term, description);
  return row;
}

async function loadClinicalNotes(patientId) {
  const notes = await window.pocketDental.listClinicalNotes(patientId);
  const list = document.getElementById("clinicalNotesList");
  list.replaceChildren();
  if (!notes.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "No clinical notes recorded yet.";
    list.append(empty);
    return;
  }
  for (const note of notes) {
    const item = document.createElement("li");
    item.className = "clinical-note";
    const header = document.createElement("div");
    const author = document.createElement("strong");
    const status = document.createElement("span");
    author.textContent = new Date(note.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " · " + note.authorName;
    status.textContent = note.signed ? "Signed" : "Unsigned";
    header.append(author, status);
    item.append(header);
    for (const [label, value] of [
      ["Subjective", note.subjective],
      ["Objective", note.objective],
      ["Assessment", note.assessment],
      ["Plan", note.planText],
      ["Prescription", note.prescriptionSummary]
    ]) {
      if (!value) continue;
      const paragraph = document.createElement("p");
      const strong = document.createElement("b");
      strong.textContent = label + ": ";
      paragraph.append(strong, document.createTextNode(value));
      item.append(paragraph);
    }
    list.append(item);
  }
}

function populateFdiOptions() {
  const dentition = document.getElementById("chartDentition").value;
  const codes = dentition === "ADULT"
    ? ["11","12","13","14","15","16","17","18","21","22","23","24","25","26","27","28","31","32","33","34","35","36","37","38","41","42","43","44","45","46","47","48"]
    : ["51","52","53","54","55","61","62","63","64","65","71","72","73","74","75","81","82","83","84","85"];
  const select = document.getElementById("chartFdiCode");
  const previous = select.value;
  select.replaceChildren();
  for (const code of codes) {
    const option = document.createElement("option");
    option.value = code;
    option.textContent = code;
    select.append(option);
  }
  if (codes.includes(previous)) select.value = previous;
}

async function loadSurfaceItems(patientId, sessionId, sessionStatus) {
  const items = await window.pocketDental.listSurfaceItems({ patientId, sessionId });
  window.dispatchEvent(new CustomEvent("pocketdental:chart-items", { detail: { items, editable: canEditChart && sessionStatus === "OPEN" } }));
  const list = document.getElementById("chartItemsList");
  list.replaceChildren();
  if (!items.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "No tooth-surface findings in this examination.";
    list.append(empty);
    return;
  }
  for (const item of items) {
    const row = document.createElement("li");
    const details = document.createElement("div");
    const heading = document.createElement("strong");
    const meta = document.createElement("span");
    const note = document.createElement("span");
    heading.textContent = item.fdiCode + " · " + item.surfaceCode + " · " + item.findingCode;
    meta.textContent = item.dentitionType + " · " + item.lifecycleState;
    note.textContent = item.notes || "";
    details.append(heading, meta);
    if (note.textContent) details.append(note);
    row.append(details);
    if (canEditChart && sessionStatus === "OPEN") {
      const edit = document.createElement("button");
      edit.type = "button";
      edit.className = "secondary";
      edit.textContent = "Edit";
      edit.addEventListener("click", () => {
        document.getElementById("chartDentition").value = item.dentitionType;
        populateFdiOptions();
        document.getElementById("chartFdiCode").value = item.fdiCode;
        const form = document.getElementById("surfaceForm");
        form.elements.surfaceCode.value = item.surfaceCode;
        form.elements.findingCode.value = item.findingCode;
        form.elements.lifecycleState.value = item.lifecycleState;
        form.elements.notes.value = item.notes;
      });
      row.append(edit);
    }
    list.append(row);
  }
}

async function loadChartSessions(patientId, preferredSessionId) {
  const authState = await window.pocketDental.getAuthState();
  canEditChart = Boolean(authState.session && ["owner", "admin", "dentist"].includes(authState.session.role));
  const sessions = await window.pocketDental.listChartSessions(patientId);
  const sessionSelect = document.getElementById("chartSessionSelect");
  const sourceSelect = document.getElementById("sourceSessionSelect");
  sessionSelect.replaceChildren();
  sourceSelect.replaceChildren();
  const blank = document.createElement("option");
  blank.value = "";
  blank.textContent = "Start a blank chart";
  sourceSelect.append(blank);
  for (const session of sessions) {
    const option = document.createElement("option");
    option.value = session.id;
    option.textContent = session.examinationDate + " · " + session.title + " · " + session.status + " · " + session.findingCount + " findings";
    sessionSelect.append(option);
    const source = document.createElement("option");
    source.value = session.id;
    source.textContent = session.examinationDate + " · " + session.title;
    sourceSelect.append(source);
  }
  if (!document.querySelector('#chartSessionForm input[name="examinationDate"]').value) {
    document.querySelector('#chartSessionForm input[name="examinationDate"]').value = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  }
  setVisible(document.getElementById("chartSessionForm"), canEditChart);
  if (!sessions.length) {
    activeChartSessionId = null;
    document.getElementById("chartSessionStatus").textContent = "No examination selected";
    document.getElementById("chartSessionSelect").disabled = true;
    document.getElementById("signChartSessionButton").disabled = true;
    setVisible(document.getElementById("signChartSessionButton"), false);
    setVisible(document.getElementById("surfaceForm"), false);
    document.getElementById("chartItemsList").replaceChildren();
    window.dispatchEvent(new CustomEvent("pocketdental:chart-items", { detail: { items: [], editable: false } }));
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "Create an examination to begin the FDI chart.";
    document.getElementById("chartItemsList").append(empty);
    return;
  }
  document.getElementById("chartSessionSelect").disabled = false;
  const selected = sessions.find((session) => session.id === preferredSessionId)
    || sessions.find((session) => session.id === activeChartSessionId)
    || sessions[0];
  activeChartSessionId = selected.id;
  sessionSelect.value = selected.id;
  await showChartSession(patientId, selected);
}

async function showChartSession(patientId, session) {
  activeChartSessionId = session.id;
  document.getElementById("chartSessionStatus").textContent = session.status + " · " + session.examinationDate + " · " + session.title;
  const open = session.status === "OPEN";
  setVisible(document.getElementById("signChartSessionButton"), canEditChart && open);
  document.getElementById("signChartSessionButton").disabled = !canEditChart || !open;
  setVisible(document.getElementById("surfaceForm"), canEditChart && open);
  await loadSurfaceItems(patientId, session.id, session.status);
}

async function openPatient(patientId) {
  showNotice("");
  try {
    const patient = await window.pocketDental.getPatient(patientId);
    activePatientId = patient.id;
    document.getElementById("patientDetailName").textContent = patient.fullName;
    document.getElementById("patientDetailMeta").textContent = patient.patientCode + " · " + patient.phone + " · " + patient.branchName;
    const fields = document.getElementById("patientDetailFields");
    fields.replaceChildren(
      addPatientDetail("Date of birth", patient.dateOfBirth),
      addPatientDetail("Gender", patient.gender),
      addPatientDetail("Address", patient.address),
      addPatientDetail("Emergency contact", patient.emergencyContact),
      addPatientDetail("Phone belongs to", patient.phoneRelationLabel),
      addPatientDetail("Medical alerts", patient.medicalAlerts.join(", ")),
      addPatientDetail("WhatsApp reminders", patient.whatsappOptOut ? "Opted out" : "Not opted out")
    );
    await loadChartSessions(patient.id);
    await loadClinicalNotes(patient.id);
    setVisible(document.getElementById("patientBrowseGrid"), false);
    setVisible(document.getElementById("backupPanel"), false);
    setVisible(document.getElementById("patientDetailPanel"), true);
  } catch (error) {
    showNotice(error.message || "Could not open patient record.", true);
  }
}

async function loadPatients() {
  const patients = await window.pocketDental.listPatients();
  const list = document.getElementById("patientList");
  list.replaceChildren();
  for (const patient of patients) list.append(addPatientRow(patient));
  document.getElementById("patientCount").textContent = patients.length + " patient record(s) on this computer";
  if (!patients.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "No patients registered yet.";
    list.append(empty);
  }
}

function newSubmissionKey() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
  return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-" + hex.slice(16, 20) + "-" + hex.slice(20);
}

async function loadAppointmentChoices() {
  const [patients, branches, dentists] = await Promise.all([
    window.pocketDental.listAppointmentPatients(),
    window.pocketDental.listAppointmentBranches(),
    window.pocketDental.listDentists()
  ]);
  const patientSelect = document.getElementById("appointmentPatient");
  const branchSelect = document.getElementById("appointmentBranch");
  const dentistSelect = document.getElementById("appointmentDentist");
  patientSelect.replaceChildren();
  branchSelect.replaceChildren();
  dentistSelect.replaceChildren();
  const patientPlaceholder = document.createElement("option");
  patientPlaceholder.value = "";
  patientPlaceholder.textContent = "Select patient";
  patientPlaceholder.disabled = true;
  patientPlaceholder.selected = true;
  patientSelect.append(patientPlaceholder);
  for (const patient of patients) {
    const option = document.createElement("option");
    option.value = patient.id;
    option.textContent = patient.fullName + " · " + patient.patientCode;
    patientSelect.append(option);
  }
  const branchPlaceholder = document.createElement("option");
  branchPlaceholder.value = "";
  branchPlaceholder.textContent = "Select branch";
  branchPlaceholder.disabled = true;
  branchPlaceholder.selected = true;
  branchSelect.append(branchPlaceholder);
  for (const branch of branches) {
    const option = document.createElement("option");
    option.value = branch.id;
    option.textContent = branch.name;
    branchSelect.append(option);
  }
  const unassigned = document.createElement("option");
  unassigned.value = "";
  unassigned.textContent = "Not assigned";
  dentistSelect.append(unassigned);
  for (const dentist of dentists) {
    const option = document.createElement("option");
    option.value = dentist.userId;
    option.textContent = dentist.fullName;
    dentistSelect.append(option);
  }
}

function appointmentDateLabel(value) {
  return new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
}

async function loadAppointments() {
  const appointments = await window.pocketDental.listAppointments();
  const list = document.getElementById("appointmentList");
  list.replaceChildren();
  document.getElementById("appointmentCount").textContent = appointments.length + " appointment(s) in the recent/upcoming schedule";
  if (!appointments.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "No appointments found for this period.";
    list.append(empty);
    return;
  }
  const statuses = [
    ["scheduled", "Scheduled"], ["arrived", "Arrived"], ["in_treatment", "In treatment"],
    ["completed", "Completed"], ["no_show", "No show"], ["cancelled", "Cancelled"]
  ];
  for (const appointment of appointments) {
    const item = document.createElement("li");
    item.className = "appointment-item";
    const details = document.createElement("div");
    const patient = document.createElement("strong");
    const meta = document.createElement("span");
    const reason = document.createElement("span");
    patient.textContent = appointment.patientName + " · " + appointment.patientCode;
    const duration = Math.round((new Date(appointment.endsAt).getTime() - new Date(appointment.startsAt).getTime()) / 60000);
    meta.textContent = appointmentDateLabel(appointment.startsAt) + " · " + duration + " min · " + appointment.branchName + " · " + (appointment.dentistName || "Unassigned");
    reason.textContent = appointment.reason || "Visit";
    details.append(patient, meta, reason);
    const actions = document.createElement("div");
    actions.className = "appointment-item-actions";
    if (canManageAppointments) {
      const select = document.createElement("select");
      select.setAttribute("aria-label", "Appointment status");
      for (const [value, label] of statuses) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = label;
        select.append(option);
      }
      select.value = appointment.status;
      const save = document.createElement("button");
      save.type = "button";
      save.className = "secondary";
      save.textContent = "Update";
      save.addEventListener("click", async () => {
        try {
          await window.pocketDental.updateAppointmentStatus({ appointmentId: appointment.id, status: select.value });
          showNotice("Appointment status updated.");
          await loadAppointments();
        } catch (error) {
          showNotice(error.message || "Appointment status could not be updated.", true);
        }
      });
      actions.append(select, save);
    } else {
      const status = document.createElement("span");
      status.className = "appointment-readonly-status";
      status.textContent = statuses.find(([value]) => value === appointment.status)?.[1] || appointment.status;
      actions.append(status);
    }
    item.append(details, actions);
    list.append(item);
  }
}

async function showAppointments() {
  showNotice("");
  try {
    const authState = await window.pocketDental.getAuthState();
    canManageAppointments = Boolean(authState.session && ["owner", "admin", "dentist", "receptionist"].includes(authState.session.role));
    setVisible(document.getElementById("appointmentBookingPanel"), canManageAppointments);
    if (canManageAppointments) await loadAppointmentChoices();
    await loadAppointments();
    setVisible(document.getElementById("patientBrowseGrid"), false);
    setVisible(document.getElementById("backupPanel"), false);
    setVisible(document.getElementById("patientDetailPanel"), false);
    setVisible(document.getElementById("appointmentsPanel"), true);
  } catch (error) {
    showNotice(error.message || "Could not load appointments.", true);
  }
}

async function refreshApp() {
  try {
    const info = await window.pocketDental.getRuntimeInfo();
    runtime.textContent = info.appName + " " + info.appVersion + " · " + info.platform + " · encrypted local database";
    const state = await window.pocketDental.getAuthState();
    setVisible(setupPanel, !state.hasOwner);
    setVisible(loginPanel, state.hasOwner && !state.session);
    setVisible(workspacePanel, Boolean(state.session));
    if (state.session) {
      document.getElementById("clinicTitle").textContent = state.session.clinicName;
      document.getElementById("signedInAs").textContent = "Signed in as " + state.session.fullName + " · " + state.session.role;
      await loadBranches();
      await loadPatients();
    } else {
      activePatientId = null;
      activeChartSessionId = null;
      canEditChart = false;
      setVisible(document.getElementById("patientDetailPanel"), false);
      setVisible(document.getElementById("patientBrowseGrid"), true);
      setVisible(document.getElementById("backupPanel"), true);
      setVisible(document.getElementById("appointmentsPanel"), false);
      canManageAppointments = false;
    }
  } catch (error) {
    showNotice(error.message || "Could not load local clinic workspace.", true);
  }
}

document.getElementById("setupForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  showNotice("");
  try {
    await window.pocketDental.bootstrapOwner(readForm(event.currentTarget));
    event.currentTarget.reset();
    showNotice("Clinic workspace created successfully.");
    await refreshApp();
  } catch (error) {
    showNotice(error.message || "Clinic setup failed.", true);
  }
});

document.getElementById("chartDentition").addEventListener("change", populateFdiOptions);
document.getElementById("chartSessionSelect").addEventListener("change", async (event) => {
  if (!activePatientId || !event.currentTarget.value) return;
  try {
    const sessions = await window.pocketDental.listChartSessions(activePatientId);
    const selected = sessions.find((session) => session.id === event.currentTarget.value);
    if (selected) await showChartSession(activePatientId, selected);
  } catch (error) {
    showNotice(error.message || "Could not load this examination.", true);
  }
});

document.getElementById("chartSessionForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activePatientId || !canEditChart) return;
  try {
    const result = await window.pocketDental.createChartSession({ patientId: activePatientId, ...readForm(event.currentTarget) });
    event.currentTarget.elements.title.value = "Routine Examination";
    event.currentTarget.elements.copyFromSessionId.value = "";
    showNotice("New open examination created.");
    await loadChartSessions(activePatientId, result.id);
  } catch (error) {
    showNotice(error.message || "Could not create examination.", true);
  }
});

document.getElementById("surfaceForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activePatientId || !activeChartSessionId || !canEditChart) return;
  try {
    await window.pocketDental.saveSurfaceItem({
      patientId: activePatientId,
      sessionId: activeChartSessionId,
      ...readForm(event.currentTarget)
    });
    showNotice("FDI tooth-surface finding saved with an audit event.");
    await loadChartSessions(activePatientId, activeChartSessionId);
  } catch (error) {
    showNotice(error.message || "Could not save FDI finding.", true);
  }
});

document.getElementById("signChartSessionButton").addEventListener("click", async () => {
  if (!activePatientId || !activeChartSessionId || !canEditChart) return;
  if (!window.confirm("Sign and freeze this examination? Its chart findings will become read-only. Create a new examination for future changes.")) return;
  try {
    await window.pocketDental.signChartSession({ patientId: activePatientId, sessionId: activeChartSessionId });
    showNotice("Examination signed and frozen.");
    await loadChartSessions(activePatientId, activeChartSessionId);
  } catch (error) {
    showNotice(error.message || "Could not sign examination.", true);
  }
});

document.getElementById("showAppointmentsButton").addEventListener("click", showAppointments);
document.getElementById("backToWorkspace").addEventListener("click", () => {
  setVisible(document.getElementById("appointmentsPanel"), false);
  setVisible(document.getElementById("patientBrowseGrid"), true);
  setVisible(document.getElementById("backupPanel"), true);
});

document.getElementById("refreshAppointments").addEventListener("click", async () => {
  try {
    if (canManageAppointments) await loadAppointmentChoices();
    await loadAppointments();
    showNotice("Appointment schedule refreshed.");
  } catch (error) {
    showNotice(error.message || "Could not refresh appointments.", true);
  }
});

document.getElementById("appointmentForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  showNotice("");
  try {
    const result = await window.pocketDental.createAppointment(readForm(event.currentTarget));
    event.currentTarget.reset();
    document.getElementById("appointmentSubmissionKey").value = newSubmissionKey();
    showNotice(result.idempotent ? "This appointment was already saved." : "Appointment scheduled successfully.");
    await loadAppointments();
  } catch (error) {
    showNotice(error.message || "Appointment could not be saved.", true);
  }
});

document.getElementById("appointmentSubmissionKey").value = newSubmissionKey();
populateFdiOptions();
refreshApp();
document.getElementById("loginForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  showNotice("");
  try {
    await window.pocketDental.login(readForm(event.currentTarget));
    event.currentTarget.reset();
    showNotice("Signed in successfully.");
    await refreshApp();
  } catch (error) {
    showNotice(error.message || "Sign in failed.", true);
  }
});

document.getElementById("logoutButton").addEventListener("click", async () => {
  await window.pocketDental.logout();
  showNotice("You have signed out.");
  await refreshApp();
});

document.getElementById("patientForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  showNotice("");
  try {
    const patient = await window.pocketDental.registerPatient(readForm(event.currentTarget));
    event.currentTarget.reset();
    showNotice("Patient saved: " + patient.patientCode);
    await loadPatients();
  } catch (error) {
    showNotice(error.message || "Patient registration failed.", true);
  }
});

document.getElementById("backToPatients").addEventListener("click", () => {
  activePatientId = null;
  activeChartSessionId = null;
  setVisible(document.getElementById("patientDetailPanel"), false);
  setVisible(document.getElementById("patientBrowseGrid"), true);
  setVisible(document.getElementById("backupPanel"), true);
});

document.getElementById("clinicalNoteForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activePatientId) return;
  showNotice("");
  try {
    await window.pocketDental.addClinicalNote({ patientId: activePatientId, ...readForm(event.currentTarget) });
    event.currentTarget.reset();
    showNotice("Clinical note saved as an unsigned entry. Existing notes were not changed.");
    await loadClinicalNotes(activePatientId);
  } catch (error) {
    showNotice(error.message || "Clinical note could not be saved.", true);
  }
});

document.getElementById("refreshPatients").addEventListener("click", async () => {
  try {
    await loadPatients();
    showNotice("Patient list refreshed.");
  } catch (error) {
    showNotice(error.message || "Could not refresh patients.", true);
  }
});

document.getElementById("backupForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  showNotice("");
  const passphrase = readForm(event.currentTarget).passphrase;
  try {
    const result = await window.pocketDental.createBackup({ passphrase });
    if (result.cancelled) return;
    event.currentTarget.reset();
    showNotice("Encrypted backup created: " + result.folderName + ". Keep the recovery passphrase safe and separate from the backup.");
  } catch (error) {
    showNotice(error.message || "Backup creation failed.", true);
  }
});

document.getElementById("verifyBackupButton").addEventListener("click", async () => {
  showNotice("");
  const passphrase = document.querySelector('#backupForm input[name="passphrase"]').value;
  try {
    const result = await window.pocketDental.verifyBackup({ passphrase });
    if (result.cancelled) return;
    document.querySelector('#backupForm input[name="passphrase"]').value = "";
    showNotice("Backup verified. Database integrity: " + result.integrity + " · Schema: " + result.schemaVersion + " · Created: " + result.createdAt);
  } catch (error) {
    showNotice(error.message || "Backup verification failed.", true);
  }
});

document.getElementById("restoreBackupButton").addEventListener("click", async () => {
  showNotice("");
  const passphraseInput = document.querySelector('#backupForm input[name="passphrase"]');
  const passphrase = passphraseInput.value;
  try {
    const result = await window.pocketDental.restoreBackup({ passphrase });
    if (result.cancelled) return;
    passphraseInput.value = "";
    showNotice("Backup restored. POCKETDENTAL PRO is restarting. Sign in with the owner account from the restored backup.");
  } catch (error) {
    showNotice(error.message || "Backup restore failed. The current clinic data has been preserved.", true);
  }
});
