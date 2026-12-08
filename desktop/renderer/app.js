const notice = document.getElementById("notice");
const setupPanel = document.getElementById("setupPanel");
const loginPanel = document.getElementById("loginPanel");
const workspacePanel = document.getElementById("workspacePanel");
const runtime = document.getElementById("runtime");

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
  name.textContent = patient.fullName;
  meta.textContent = [patient.phone, patient.gender, patient.dateOfBirth, patient.branchName].filter(Boolean).join(" · ");
  alerts.textContent = patient.medicalAlerts && patient.medicalAlerts.length ? "Alerts: " + patient.medicalAlerts.join(", ") : "";
  code.textContent = patient.patientCode;
  details.append(name, meta);
  if (alerts.textContent) details.append(alerts);
  item.append(details, code);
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
