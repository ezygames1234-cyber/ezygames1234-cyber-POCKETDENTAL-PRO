#!/usr/bin/env node
/**
 * Static, read-only inventory for the Windows offline parity audit.
 * This is a keyword inventory, not a SQL parser or proof of behavioral parity.
 * It never connects to Supabase and never reads environment-variable values.
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const migrationDir = path.join(root, "web", "supabase", "migrations");
const sourceDirs = [path.join(root, "web", "src"), path.join(root, "web", "app")];
const outputDir = path.join(root, "audit-output");
fs.mkdirSync(outputDir, { recursive: true });

function walk(dir, accept) {
  if (!fs.existsSync(dir)) return [];
  const found = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...walk(full, accept));
    else if (accept(full)) found.push(full);
  }
  return found.sort();
}
function rel(file) { return path.relative(root, file).split(path.sep).join("/"); }
function unique(values) { return [...new Set(values)].sort(); }
function matches(source, regex, group = 1) {
  return [...source.matchAll(regex)].map((m) => (m[group] ?? m[0]).trim()).filter(Boolean);
}

const migrations = walk(migrationDir, (p) => p.endsWith(".sql"));
const numbered = migrations.map((p) => path.basename(p).match(/^(\d{4})_/)?.[1]).filter(Boolean);
const maxMigration = numbered.length ? Math.max(...numbered.map(Number)) : 0;
const expected = Array.from({ length: maxMigration }, (_, i) => String(i + 1).padStart(4, "0"));
const missing = expected.filter((n) => !numbered.includes(n));
const duplicate = numbered.filter((n, i) => numbered.indexOf(n) !== i);
const baselineMigrationCount = 38;

const sqlPatterns = {
  tables: /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?["\x60]?([a-zA-Z_][\w]*)/ig,
  alterTables: /alter\s+table\s+(?:if\s+exists\s+)?(?:public\.)?["\x60]?([a-zA-Z_][\w]*)/ig,
  functions: /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?["\x60]?([a-zA-Z_][\w]*)/ig,
  triggers: /create\s+(?:constraint\s+)?trigger\s+["\x60]?([a-zA-Z_][\w]*)/ig,
  policies: /create\s+policy\s+["\x60]?([^"\x60\n]+)["\x60]?/ig,
  indexes: /create\s+(?:unique\s+)?index\s+(?:if\s+not\s+exists\s+)?["\x60]?([a-zA-Z_][\w]*)/ig,
  constraints: /add\s+constraint\s+["\x60]?([a-zA-Z_][\w]*)/ig,
  grants: /(?:grant|revoke)\s+[^;]+?\s+(?:on\s+(?:table|function|sequence|schema)\s+)?(?:public\.)?([a-zA-Z_][\w]*)/ig,
  extensions: /create\s+extension\s+(?:if\s+not\s+exists\s+)?["\x60]?([a-zA-Z_][\w]*)/ig,
  rpcCalls: /(?:rpc\s*\(\s*["']|function\s+public\.)["']?([a-zA-Z_][\w]*)/ig,
  storageBuckets: /bucket_id\s*=\s*["']([^"']+)["']/ig
};
const aggregate = Object.fromEntries(Object.keys(sqlPatterns).map((k) => [k, new Set()]));
const migrationDetails = [];
for (const file of migrations) {
  const sql = fs.readFileSync(file, "utf8");
  const objects = {};
  for (const [key, regex] of Object.entries(sqlPatterns)) {
    objects[key] = matches(sql, regex);
    for (const value of objects[key]) aggregate[key].add(value);
  }
  migrationDetails.push({ file: rel(file), bytes: Buffer.byteLength(sql), ...objects });
}

const sourceFiles = sourceDirs.flatMap((dir) => walk(dir, (p) => /\.(tsx?|jsx?)$/.test(p)));
const sourceSignals = [];
const signalRules = [
  ["supabase-import", /from\s+["']@supabase\/(?:ssr|supabase-js)["']/g],
  ["supabase-client-factory", /createServerClient|createBrowserClient|createClient\s*\(/g],
  ["auth-api", /\.auth\.(?:getUser|getSession|signInWithPassword|signOut|resetPasswordForEmail|admin)/g],
  ["database-api", /\.from\s*\(/g],
  ["rpc-api", /\.rpc\s*\(/g],
  ["storage-api", /\.storage\./g],
  ["supabase-env-reference", /process\.env\.[A-Z0-9_]*(?:SUPABASE|SERVICE_ROLE)[A-Z0-9_]*/g]
];
for (const file of sourceFiles) {
  const source = fs.readFileSync(file, "utf8");
  const signals = {};
  for (const [name, regex] of signalRules) {
    const count = [...source.matchAll(regex)].length;
    if (count) signals[name] = count;
  }
  const storageBuckets = unique(matches(source, /\.storage\.from\s*\(\s*["']([^"']+)["']/g));
  const fromTargets = unique(matches(source, /\.from\s*\(\s*["']([^"']+)["']/g)).filter((target) => !storageBuckets.includes(target));
  const rpcTargets = unique(matches(source, /\.rpc\s*\(\s*["']([^"']+)["']/g));
  const exportedActions = unique(matches(source, /export\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g));
  if (Object.keys(signals).length) {
    sourceSignals.push({
      file: rel(file), signals, fromTargets, rpcTargets, storageBuckets, exportedActions
    });
  }
}

const report = {
  generatedAt: new Date().toISOString(),
  scope: "Static repository scan only; no network, Supabase, database or patient data access.",
  migrationCount: migrations.length,
  expectedMigrationCount: maxMigration,\n  baselineMigrationCount,
  migrationSequenceMissing: missing,
  migrationSequenceDuplicates: unique(duplicate),
  migrationObjects: Object.fromEntries(Object.entries(aggregate).map(([k, v]) => [k, [...v].sort()])),
  migrations: migrationDetails,
  sourceFileCount: sourceFiles.length,
  sourceFilesWithSupabaseSignals: sourceSignals
};
fs.writeFileSync(path.join(outputDir, "offline-dependency-audit.json"), JSON.stringify(report, null, 2) + "\n");

const tick = String.fromCharCode(96);
const md = [
  "# Automated offline dependency inventory",
  "",
  "Generated: " + report.generatedAt,
  "",
  "> Static keyword scan only. Review full SQL and call sites before treating any behavior as mapped. No database connection or patient data access occurs.",
  "",
  "- Migration files found: **" + migrations.length + "** (baseline: " + baselineMigrationCount + "; contiguous through " + String(maxMigration).padStart(4, "0") + ")",
  "- Missing sequence numbers: " + (missing.length ? missing.join(", ") : "none"),
  "- Duplicate sequence numbers: " + (duplicate.length ? unique(duplicate).join(", ") : "none"),
  "- Web source files scanned: **" + sourceFiles.length + "**",
  "- Files with Supabase-related signals: **" + sourceSignals.length + "**",
  "",
  "## SQL object keyword inventory",
  ...Object.entries(aggregate).map(([k, v]) => "### " + k + "\n\n" + ([...v].length ? [...v].sort().map((x) => "- " + tick + x + tick).join("\n") : "- None detected")),
  "",
  "## Migration-by-migration index",
  ...migrationDetails.map((m) => "### " + path.basename(m.file) + "\n\n- Tables: " + (m.tables.join(", ") || "—") + "\n- Functions: " + (m.functions.join(", ") || "—") + "\n- Triggers: " + (m.triggers.join(", ") || "—") + "\n- Policies: " + (m.policies.join(", ") || "—")),
  "",
  "## Supabase call-site index",
  ...sourceSignals.map((s) => "- " + tick + s.file + tick + ": " + Object.entries(s.signals).map(([k, v]) => k + "=" + v).join("; ") + "\\n  - from targets: " + (s.fromTargets.join(", ") || "—") + "\\n  - RPCs: " + (s.rpcTargets.join(", ") || "—") + "\\n  - storage buckets: " + (s.storageBuckets.join(", ") || "—") + "\\n  - exported actions: " + (s.exportedActions.join(", ") || "—")),
  ""
].join("\n");
fs.writeFileSync(path.join(outputDir, "offline-dependency-audit.md"), md);
console.log("Scanned " + migrations.length + " migrations and " + sourceFiles.length + " web source files; " + sourceSignals.length + " files contain Supabase-related signals.");
if (migrations.length < baselineMigrationCount || missing.length || duplicate.length || numbered.length !== migrations.length) {
  console.error("Migration sequence validation failed.");
  process.exitCode = 1;
}
