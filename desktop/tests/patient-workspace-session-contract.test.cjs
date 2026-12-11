const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{test}=require("node:test");
const source=fs.readFileSync(path.resolve(__dirname,"../../web/src/app/patients/[id]/desktop-page.tsx"),"utf8");
test("creating a new Windows chart examination keeps the newly created session selected after refresh",()=>{
 assert.match(source,/refresh = useCallback\(async \(preferredSessionId\?: string\)/);
 assert.match(source,/s\.find\(x => x\.id === preferredSessionId\) \|\| s\.find\(x => x\.id === activeSession\)/);
 assert.match(source,/const result = await action\(\); const preferredSessionId = typeof result === "string" \? result : undefined; await refresh\(preferredSessionId\)/);
 assert.match(source,/setComparisonSessionId\(""\);setComparisonItems\(\[\]\);setComparisonImages\(\{previous:\[\],current:\[\]\}\);return s\.id/);
});


test("stale comparison requests cannot overwrite a newer examination selection", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../../web/src/app/patients/[id]/desktop-page.tsx"), "utf8");
  assert.ok(source.includes("const comparisonRequestRef = useRef(0)"));
  assert.ok(source.includes("const requestId = ++comparisonRequestRef.current"));
  assert.ok(source.includes("if (requestId !== comparisonRequestRef.current) return"));
  assert.ok(source.includes("if (requestId === comparisonRequestRef.current) setComparisonBusy(false)"));
  assert.ok(source.includes("comparisonRequestRef.current += 1; setComparisonBusy(false); setActiveSession"));
});


test("late chart loads cannot replace findings after a newer examination selection", () => {
  assert.ok(source.includes("const sessionLoadRequestRef = useRef(0)"));
  assert.ok(source.includes("const requestId = ++sessionLoadRequestRef.current"));
  assert.ok(source.includes("if (requestId === sessionLoadRequestRef.current) setFindings(nextFindings)"));
  assert.ok(source.includes("if(requestId===sessionLoadRequestRef.current)setFindings(nextFindings)"));
});


test("RVG import exposes only supported image types and allows examination and FDI association", () => {
  const section = source.slice(source.indexOf("RVG and dental images"), source.indexOf("Clinical notes"));
  for (const imageType of ["RVG", "OPG", "CBCT", "INTRAORAL_PHOTO", "OTHER"]) assert.ok(section.includes(`value="${imageType}"`), imageType);
  assert.ok(section.includes("chartSessionId:radiographDraft.chartSessionId||undefined"));
  assert.ok(section.includes("fdiCode:radiographDraft.fdiCode||undefined"));
  assert.ok(section.includes('sessions.filter(s=>s.status==="OPEN")'));
  assert.ok(!section.includes("INTRAORAL_RVG"));
});
