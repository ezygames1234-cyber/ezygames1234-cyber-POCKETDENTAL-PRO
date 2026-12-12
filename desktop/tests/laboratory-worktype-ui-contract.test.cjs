const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{test}=require("node:test");
const source=fs.readFileSync(path.resolve(__dirname,"../../web/src/app/laboratory/desktop-page.tsx"),"utf8");
test("Windows laboratory form supports multiple suggested and custom work types within service limits",()=>{
 assert.match(source,/const \[workTypes,setWorkTypes\]=useState<string\[]>\(\["Crown"\]\)/);
 assert.match(source,/aria-label="Add laboratory work type"/);
 assert.match(source,/aria-label="Custom laboratory work type"/);
 assert.match(source,/workTypes,restorationMaterial/);
 assert.match(source,/join\(", "\)\.length>500/);
 assert.match(source,/maxLength=\{500\}/);
 assert.match(source,/aria-label=\{"Remove "\+item\}/);
});
