"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const desktopRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(desktopRoot, "..");
const webRoot = path.join(repoRoot, "web");
const webOutput = path.join(webRoot, ".next", "standalone");
const stagedWeb = path.join(desktopRoot, "build", "web");
const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";

function run(command, args, cwd, env = process.env) {
  const result = spawnSync(command, args, {
    cwd,
    env: { ...env, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: "inherit",
    shell: process.platform === "win32"
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`Command failed (${result.status}): ${command} ${args.join(" ")}`);
  }
}

function copyIfPresent(source, destination) {
  if (fs.existsSync(source)) {
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.cpSync(source, destination, { recursive: true, force: true });
  }
}

if (!fs.existsSync(path.join(webRoot, "package.json"))) {
  throw new Error("Could not find the POCKETDENTAL PRO web application at ./web.");
}

console.log("[desktop-build] Installing web application dependencies...");
run(npmCommand, ["install", "--no-audit", "--no-fund"], webRoot);

console.log("[desktop-build] Building Next.js in standalone desktop mode...");
run(npmCommand, ["run", "build"], webRoot, {
  ...process.env,
  POCKETDENTAL_DESKTOP_BUILD: "1",
  NEXT_TELEMETRY_DISABLED: "1"
});

if (!fs.existsSync(path.join(webOutput, "server.js"))) {
  throw new Error("Next.js standalone server.js was not produced. Check the desktop output setting in web/next.config.ts.");
}

fs.rmSync(stagedWeb, { recursive: true, force: true });
fs.mkdirSync(stagedWeb, { recursive: true });
copyIfPresent(webOutput, stagedWeb);
copyIfPresent(
  path.join(webRoot, ".next", "static"),
  path.join(stagedWeb, ".next", "static")
);
copyIfPresent(path.join(webRoot, "public"), path.join(stagedWeb, "public"));
// Next standalone tracing can leave the server entrypoint externalized while
// omitting the Next package itself. Bundle the exact installed Next runtime
// explicitly so server.js can resolve require("next") after NSIS installation.
copyIfPresent(path.join(webRoot, "node_modules", "next"), path.join(stagedWeb, "node_modules", "next"));
// The explicitly staged Next runtime resolves React from the same node_modules root.
// Standalone tracing can omit these peer/runtime packages, so stage the exact
// versions installed by the web app rather than relying on the build machine.
for (const packageName of ["react", "react-dom", "scheduler"]) {
  copyIfPresent(
    path.join(webRoot, "node_modules", packageName),
    path.join(stagedWeb, "node_modules", packageName)
  );
}
// The Next server imports @next/env from its runtime config loader. This package
// is not guaranteed to be traced into standalone output when Next is copied
// explicitly, so stage it alongside Next for the packaged Windows server.
copyIfPresent(path.join(webRoot, "node_modules", "@next", "env"), path.join(stagedWeb, "node_modules", "@next", "env"));
// Next.js loads styled-jsx as a package-level runtime dependency. Standalone
// tracing may omit it when Next is explicitly copied above, so stage it beside
// Next to keep the packaged server self-contained after installation.
copyIfPresent(path.join(webRoot, "node_modules", "styled-jsx"), path.join(stagedWeb, "node_modules", "styled-jsx"));
// Next server bundles import SWC helper functions at runtime. Include the
// helper package explicitly because standalone tracing may omit this edge.
copyIfPresent(path.join(webRoot, "node_modules", "@swc", "helpers"), path.join(stagedWeb, "node_modules", "@swc", "helpers"));
const nextPackage = path.join(stagedWeb, "node_modules", "next", "package.json");
if (!fs.existsSync(nextPackage)) {
  throw new Error("The staged standalone web runtime is missing node_modules/next/package.json.");
}
console.log(`[desktop-build] Verified bundled Next.js runtime ${JSON.parse(fs.readFileSync(nextPackage, "utf8")).version}.`);
for (const packageName of ["react", "react-dom", "scheduler"]) {
  const packageFile = path.join(stagedWeb, "node_modules", packageName, "package.json");
  if (!fs.existsSync(packageFile)) {
    throw new Error(`The staged standalone web runtime is missing node_modules/${packageName}/package.json.`);
  }
  console.log(`[desktop-build] Verified bundled ${packageName} runtime ${JSON.parse(fs.readFileSync(packageFile, "utf8")).version}.`);
}
const nextEnvPackage = path.join(stagedWeb, "node_modules", "@next", "env", "package.json");
if (!fs.existsSync(nextEnvPackage)) {
  throw new Error("The staged standalone web runtime is missing node_modules/@next/env/package.json.");
}
console.log(`[desktop-build] Verified bundled @next/env runtime ${JSON.parse(fs.readFileSync(nextEnvPackage, "utf8")).version}.`);
const styledJsxPackage = path.join(stagedWeb, "node_modules", "styled-jsx", "package.json");
if (!fs.existsSync(styledJsxPackage)) {
  throw new Error("The staged standalone web runtime is missing node_modules/styled-jsx/package.json.");
}
console.log(`[desktop-build] Verified bundled styled-jsx runtime ${JSON.parse(fs.readFileSync(styledJsxPackage, "utf8")).version}.`);
const swcHelpersPackage = path.join(stagedWeb, "node_modules", "@swc", "helpers", "package.json");
if (!fs.existsSync(swcHelpersPackage)) {
  throw new Error("The staged standalone web runtime is missing node_modules/@swc/helpers/package.json.");
}
console.log(`[desktop-build] Verified bundled @swc/helpers runtime ${JSON.parse(fs.readFileSync(swcHelpersPackage, "utf8")).version}.`);

console.log("[desktop-build] Standalone web runtime staged at desktop/build/web.");
console.log("[desktop-build] This step prepares assets only; Electron runtime integration and offline data parity remain separate release gates.");
