const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const source = fs.readFileSync(path.resolve(__dirname, "../../web/src/app/appointments/desktop-page.tsx"), "utf8");

test("appointment filters apply as a batch instead of querying on each keystroke", () => {
  assert.match(source, /const \[filterDraft,setFilterDraft\]=useState\(filter\)/);
  assert.match(source, /value=\{filterDraft\.query\} onChange=\{e=>setFilterDraft\(/);
  assert.match(source, /value=\{filterDraft\.from\} onChange=\{e=>setFilterDraft\(/);
  assert.match(source, /onClick=\{\(\)=>\{setFilter\(filterDraft\);\}\}>Apply filters/);
  assert.doesNotMatch(source, /onChange=\{e=>setFilter\(\{\.\.\.filter,/);
});

test("appointment create and status actions distinguish saved writes from refresh failures", () => {
  assert.match(source, /async function act\([\s\S]*?\):Promise<boolean>/);
  assert.match(source, /await fn\(\);[\s\S]*?try\{await load\(\);setNotice\(message\);\}[\s\S]*?return true;/);
  assert.match(source, /The change was saved, but the schedule could not refresh/);
  assert.match(source, /if\(saved\)setDraft\(current=>\(\{\.\.\.current,startsAt:localDateTime\(\),reason:""\}\)\)/);
});
