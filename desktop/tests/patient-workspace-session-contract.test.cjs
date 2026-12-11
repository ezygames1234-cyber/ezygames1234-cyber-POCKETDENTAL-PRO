const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{test}=require("node:test");
const source=fs.readFileSync(path.resolve(__dirname,"../../web/src/app/patients/[id]/desktop-page.tsx"),"utf8");
test("creating a new Windows chart examination keeps the newly created session selected after refresh",()=>{
 assert.match(source,/refresh = useCallback\(async \(preferredSessionId\?: string\)/);
 assert.match(source,/s\.find\(x => x\.id === preferredSessionId\) \|\| s\.find\(x => x\.id === activeSession\)/);
 assert.match(source,/const result = await action\(\); const preferredSessionId = typeof result === "string" \? result : undefined; await refresh\(preferredSessionId\)/);
 assert.match(source,/setComparisonSessionId\(""\);setComparisonItems\(\[\]\);setComparisonImages\(\{previous:\[\],current:\[\]\}\);return s\.id/);
});
