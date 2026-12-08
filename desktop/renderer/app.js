async function showRuntimeInfo() {
  const output = document.getElementById("runtime");
  try {
    const info = await window.pocketDental.getRuntimeInfo();
    output.textContent = info.appName + " " + info.appVersion + " · " + info.platform + " · " + info.mode;
  } catch {
    output.textContent = "Desktop bridge unavailable";
  }
}
showRuntimeInfo();
