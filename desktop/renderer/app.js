const notice = document.getElementById("notice");
const setupPanel = document.getElementById("setupPanel");
const loginPanel = document.getElementById("loginPanel");
const workspacePanel = document.getElementById("workspacePanel");
const runtime = document.getElementById("runtime");
let activePatientId = null;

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
      setVisible(document.getElementById("patientDetailPanel"), false);
      setVisible(document.getElementById("patientBrowseGrid"), true);
      setVisible(document.getElementById("backupPanel"), true);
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

refreshApp();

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
