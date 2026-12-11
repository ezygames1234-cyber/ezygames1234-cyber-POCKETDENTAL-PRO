"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const desktopRoot = path.resolve(__dirname, "..");
const packageJson = JSON.parse(fs.readFileSync(path.join(desktopRoot, "package.json"), "utf8"));

test("Windows installer targets the supported x64 NSIS format", () => {
  assert.deepEqual(packageJson.build.win.target, [{ target: "nsis", arch: ["x64"] }]);
  assert.equal(packageJson.build.productName, "POCKETDENTAL PRO");
  assert.equal(packageJson.build.appId, "com.svanamsofts.pocketdentalpro");
});

test("packaged app includes the real standalone web application as an external resource", () => {
  assert.ok(packageJson.build.extraResources.some((resource) =>
    resource.from === "build/web" && resource.to === "web" &&
    Array.isArray(resource.filter) && resource.filter.includes("**/*")
  ));
  const dentalModel = path.resolve(desktopRoot, "../web/public/models/teeth.glb");
  assert.ok(fs.existsSync(dentalModel), "The individual-tooth 3D GLB asset must exist in web/public/models.");
  assert.ok(fs.statSync(dentalModel).size > 1024, "The individual-tooth 3D GLB asset must not be empty or a placeholder.");
  const webBuildSource = fs.readFileSync(path.join(desktopRoot, "scripts", "build-web.cjs"), "utf8");
  assert.match(webBuildSource, /path\\.join\\(webRoot, "public"\\)/, "The standalone build must stage public model assets.");
  assert.ok(packageJson.build.files.includes("src/**/*"));
  assert.ok(packageJson.build.files.includes("migrations/**/*"));
  assert.ok(packageJson.build.files.includes("package.json"));
});

test("web staging explicitly includes the Next.js runtime required by standalone server.js", () => {
  const buildSource = fs.readFileSync(path.join(desktopRoot, "scripts", "build-web.cjs"), "utf8");
  assert.match(buildSource, /node_modules",\s*"next"/);
  assert.match(buildSource, /missing node_modules\/next\/package\.json/);
  for (const packageName of ["react", "react-dom", "scheduler"]) {
    assert.ok(buildSource.includes(`path.join(webRoot, "node_modules", packageName)`));
    assert.ok(buildSource.includes("node_modules/${packageName}/package.json"));
    assert.ok(packageJson.build.extraResources.some((resource) =>
      resource.from === "build/web/node_modules/" + packageName && resource.to === "web/node_modules/" + packageName
    ));
  }
  assert.ok(buildSource.includes('path.join(webRoot, "node_modules", "@next", "env")'));
  assert.ok(buildSource.includes("missing node_modules/@next/env/package.json"));
  assert.ok(packageJson.build.extraResources.some((resource) =>
    resource.from === "build/web/node_modules/@next/env" && resource.to === "web/node_modules/@next/env"
  ));
  assert.ok(buildSource.includes('path.join(webRoot, "node_modules", "styled-jsx")'));
  assert.ok(buildSource.includes("missing node_modules/styled-jsx/package.json"));
  assert.ok(buildSource.includes('path.join(webRoot, "node_modules", "@swc", "helpers")'));
  assert.ok(buildSource.includes("missing node_modules/@swc/helpers/package.json"));
  assert.ok(packageJson.build.extraResources.some((resource) =>
    resource.from === "build/web/node_modules/@swc/helpers" && resource.to === "web/node_modules/@swc/helpers"
  ));
  assert.ok(packageJson.build.extraResources.some((resource) =>
    resource.from === "build/web/node_modules/styled-jsx" && resource.to === "web/node_modules/styled-jsx"
  ));
});

test("native encrypted SQLite dependency is declared for Electron rebuild", () => {
  assert.equal(packageJson.dependencies["better-sqlite3-multiple-ciphers"], "13.2.0");
  assert.equal(packageJson.build.npmRebuild, true);
  assert.equal(packageJson.build.asar, true);
  assert.ok(packageJson.build.asarUnpack.includes("node_modules/better-sqlite3-multiple-ciphers/**"));
});

test("packaged startup refuses to silently fall back when web bundle is missing", () => {
  const mainSource = fs.readFileSync(path.join(desktopRoot, "src", "main.cjs"), "utf8");
  assert.match(mainSource, /if\s*\(app\.isPackaged\)\s*\{[\s\S]*?packaged POCKETDENTAL PRO web application is missing/);
});
