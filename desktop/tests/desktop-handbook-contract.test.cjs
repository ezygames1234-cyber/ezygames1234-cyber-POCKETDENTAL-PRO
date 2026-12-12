const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{test}=require("node:test");
const page=fs.readFileSync(path.resolve(__dirname,"../../web/src/app/desktop/handbook/page.tsx"),"utf8");
const help=fs.readFileSync(path.resolve(__dirname,"../../web/src/app/desktop/desktop-help.tsx"),"utf8");
test("offline handbook covers core clinic modules and is linked from contextual Windows help",()=>{
 for(const heading of ["Clinic setup and branches","Patient registration","Appointments and reception","Clinical notes, dental chart and RVG","Treatment plans and sittings","Billing and payments","Laboratory management","Inventory and suppliers","Team, roles and access","Reports and daily close"]) assert.ok(page.includes(heading),heading);
 assert.match(help,/href="\/desktop\/handbook"/);
 assert.match(help,/Open offline product handbook/);
 assert.match(help,/if \(!runtime\?\.getRuntimeInfo\)/);
 assert.match(help,/setEnabled\(true\)/);
 assert.match(help,/CLINIC WORKSPACE GUIDE/);
 assert.match(page,/Unsigned notes remain unsigned/);
 assert.match(page,/An invoice is not a payment receipt/);
});
