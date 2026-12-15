const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../../web/src/app");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

test("desktop transaction forms retain entered data when save actions fail", () => {
  const cases = [
    ["treatment-plans/desktop-page.tsx", "createTreatmentPlan", "setDraft(v=>({...v,title:\"\",notes:\"\",items:"],
    ["laboratory/desktop-page.tsx", "createLabOrder", "setWorkTypes([\"Crown\"])"],
    ["inventory/desktop-page.tsx", "createInventoryItem", "setDraft(v=>({...v,itemName:\"\",reorder:\"0\"}))"],
    ["inventory/desktop-page.tsx", "moveInventoryStock", "setMove(v=>({...v,quantity:\"\",notes:\"\"}))"],
    ["billing/desktop-page.tsx", "createInvoice", "setDraft(v=>({...v,notes:\"\"}))"],
    ["billing/desktop-page.tsx", "recordInvoicePayment", "setPayment({invoiceId:\"\",amount:\"\",method:\"UPI\",reference:\"\"})"],
    ["settings/desktop-page.tsx", "createBranch", "setBranchName(\"\")"],
    ["team/desktop-page.tsx", "createTeamMember", "setDraft({username:\"\",fullName:\"\",role:\"dentist\",password:\"\"})"]
  ];
  for (const [file, action, reset] of cases) {
    const source = read(file);
    const actionAt = source.indexOf(action);
    assert.notEqual(actionAt, -1, action + " action exists");
    const guardAt = source.lastIndexOf("if(await run(", actionAt);
    assert.ok(guardAt >= 0, action + " reset is guarded by successful save");
    const resetAt = source.indexOf(reset, actionAt);
    assert.ok(resetAt > actionAt, action + " reset follows save");
    assert.ok(source.slice(actionAt, resetAt).includes(")){"), action + " reset is inside success branch");
  }
});

test("desktop save helper reports success only after the write resolves", () => {
  for (const file of ["treatment-plans/desktop-page.tsx", "laboratory/desktop-page.tsx", "inventory/desktop-page.tsx", "billing/desktop-page.tsx", "settings/desktop-page.tsx", "team/desktop-page.tsx"]) {
    const source = read(file);
    assert.match(source, /async function run\(fn:\(\)=>Promise<unknown>,message:string\):Promise<boolean>/);
    assert.match(source, /await fn\(\);try\{await load\(\);\}catch\(refreshError\)/);
    assert.match(source, /return true;\}catch\(e\)/);
    assert.match(source, /return false;\}finally\{setBusy\(false\);\}/);
  }
});


test("patient search does not reload on every keystroke and successful registration survives refresh failure", () => {
  const source = read("patients/desktop-page.tsx");
  assert.match(source, /const load = useCallback\(async \(search: string\) =>[\s\S]*?\}, \[\]\);/);
  assert.match(source, /await api\.registerPatient\([\s\S]*?try \{\s*await load\(""\);[\s\S]*?Patient registered successfully\. The patient list could not refresh; use Search to reload\./);
});


test("patient workspace retains clinical note drafts on write failure and distinguishes refresh failure", () => {
  const source = read("patients/[id]/desktop-page.tsx");
  assert.match(source, /async function run\(action: \(\) => Promise<unknown>, message: string\): Promise<boolean>/);
  assert.match(source, /return true;[\s\S]*?catch \(e\) \{[\s\S]*?return false;/);
  assert.match(source, /The record was saved, but this screen could not refresh/);
  assert.match(source, /addClinicalNote\(\{patientId,\.\.\.noteDraft\}\)[\s\S]*?\.then\(saved=>\{if\(saved\)setNoteDraft/);
});


test("native dialog cancellation is a neutral no-op and never reports a successful save", () => {
  const source = read("patients/[id]/desktop-page.tsx");
  const resultAt = source.indexOf("const result = await action();");
  const cancelAt = source.indexOf('if (result && typeof result === "object" && "cancelled" in result && result.cancelled === true) return false;', resultAt);
  const refreshAt = source.indexOf("await refresh(preferredSessionId);", resultAt);
  const noticeAt = source.indexOf("setNotice(message);", resultAt);
  assert.ok(resultAt >= 0, "shared action helper awaits the native operation");
  assert.ok(cancelAt > resultAt, "cancelled native dialog result is recognized");
  assert.ok(refreshAt > cancelAt, "cancellation exits before refreshing the workspace");
  assert.ok(noticeAt > refreshAt, "success notice is reachable only after a non-cancelled result");
});
