const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const main = fs.readFileSync(path.join(root, "src/main.cjs"), "utf8");
const preload = fs.readFileSync(path.join(root, "src/preload.cjs"), "utf8");
const html = fs.readFileSync(path.join(root, "renderer/index.html"), "utf8");
const renderer = fs.readFileSync(path.join(root, "renderer/app.js"), "utf8");

test("Electron renderer uses isolated, sandboxed and non-Node web preferences", () => {
  assert.match(main, /contextIsolation:\s*true/);
  assert.match(main, /nodeIntegration:\s*false/);
  assert.match(main, /sandbox:\s*true/);
  assert.match(main, /webSecurity:\s*true/);
});

test("renderer navigation and new windows are denied outside local file origin", () => {
  assert.match(main, /setWindowOpenHandler\(\(\)\s*=>\s*\(\{\s*action:\s*"deny"/);
  assert.match(main, /will-navigate/);
  assert.match(main, /trustedRendererOrigin/);
  assert.match(main, /senderOrigin !== trustedRendererOrigin/);
});

test("preload exposes one explicit runtime method and no raw IPC", () => {
  assert.match(preload, /getRuntimeInfo:\s*\(\)\s*=>\s*ipcRenderer\.invoke\("pocketdental:get-runtime-info"\)/);
  assert.match(preload, /exposeInMainWorld\("pocketDental", api\)/);
  assert.doesNotMatch(preload, /sendSync|\.send\(|exposeInMainWorld\("electron"/);
});

test("renderer CSP blocks network connections and inline script execution", () => {
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /script-src 'self'/);
  assert.doesNotMatch(html, /https?:\/\//);
});

test("renderer calls only the narrow preload bridge", () => {
  assert.match(renderer, /window\.pocketDental\.getRuntimeInfo\(\)/);
  assert.doesNotMatch(renderer, /require\(|ipcRenderer|process\.env|fetch\(/);
});

test("offline CSV report export uses the explicit preload bridge and native save dialog", () => {
  assert.match(preload, /exportLocalDashboardReportCsv:\s*\(input\)\s*=>\s*ipcRenderer\.invoke\("pocketdental:export-local-dashboard-report-csv", input\)/);
  assert.match(main, /pocketdental:export-local-dashboard-report-csv/);
  assert.match(main, /dialog\.showSaveDialog/);
  assert.match(main, /reportService\.toCsv\(report\)/);
});

test("Windows offline sign-in stays local while the PWA keeps email/password authentication", () => {
  const pwaLogin = fs.readFileSync(path.join(root, "..", "web", "src", "app", "login", "page.tsx"), "utf8");
  const windowsAuthSurface = [main, preload, html, renderer].join("\n");
  assert.doesNotMatch(windowsAuthSurface, /signInWithOAuth|GoogleOAuthProvider|google\.accounts|Continue with Google/i);
  assert.match(html, /LOCAL SIGN IN/);
  assert.match(renderer, /window\.pocketDental\.login\(/);
  assert.match(pwaLogin, /supabase\.auth\.signInWithPassword\(/);
  assert.match(pwaLogin, /type="email"/);
});


test("every Electron IPC handler authenticates its renderer before doing work", () => {
  const handlerPattern = /ipcMain\.handle\(\s*[^,]+,\s*(?:async\s*)?\(event(?:,\s*[^)]*)?\)\s*=>\s*\{/g;
  const handlers = [...main.matchAll(handlerPattern)];
  assert.ok(handlers.length >= 40, `Expected the complete IPC surface to be audited; found ${handlers.length} handlers.`);
  for (const handler of handlers) {
    const prefix = main.slice(handler.index + handler[0].length, handler.index + handler[0].length + 180);
    assert.match(prefix, /^\s*assertTrustedRenderer\(event\);/, `IPC handler is missing first-statement renderer authentication: ${handler[0]}`);
  }
});

test("destructive local test-clinic reset is unavailable in packaged installations", () => {
  const handlerStart = main.indexOf('ipcMain.handle("pocketdental:reset-local-clinic"');
  assert.notEqual(handlerStart, -1, "Expected the local test reset IPC handler.");
  const handler = main.slice(handlerStart, main.indexOf('ipcMain.handle(', handlerStart + 1));
  assert.match(handler, /assertTrustedRenderer\(event\);\s*if \(app\.isPackaged\) throw new Error/);
  assert.match(handler, /dialog\.showMessageBox/);
  assert.match(handler, /confirmation\.response !== 1/);
});
