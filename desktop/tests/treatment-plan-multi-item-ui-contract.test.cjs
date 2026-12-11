const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{test}=require("node:test");
const source=fs.readFileSync(path.resolve(__dirname,"../../web/src/app/treatment-plans/desktop-page.tsx"),"utf8");
test("Windows treatment plan form supports multiple predefined and custom procedures",()=>{
 assert.match(source,/items:\[\{procedureName:"Consultation",custom:false/);
 assert.match(source,/function addItem\(\)/);
 assert.match(source,/draft\.items\.map\(\(item,index\)/);
 assert.match(source,/PROCEDURE_SUGGESTIONS\.filter/);
 assert.match(source,/value="Custom procedure"/);
 assert.match(source,/items\.map\(item=>\(\{procedureName:item\.procedureName\.trim\(\)/);
 assert.match(source,/items\.length>=50/);
 assert.match(source,/Estimated total: <b>\\{money\\(draftTotal\\(draft\\.items\\)\\)\\}<\\/b>/);
 assert.match(source,/gridTemplateColumns:"repeat\\(auto-fit,minmax\\(130px,1fr\\)\\)"/);
});
