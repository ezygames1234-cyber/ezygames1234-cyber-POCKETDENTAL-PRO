const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{test}=require("node:test");
const source=fs.readFileSync(path.resolve(__dirname,"../../web/src/app/inventory/desktop-page.tsx"),"utf8");
test("Windows inventory offers common dental consumable suggestions and still permits custom items",()=>{
 for(const item of ["Composite resin","Glass ionomer cement (GIC)","Local anaesthetic cartridges","Endodontic files","Zirconia blocks","Sterilization pouches"]) assert.ok(source.includes(item),item);
 assert.match(source,/list="desktop-inventory-item-suggestions"/);
 assert.match(source,/ITEM_SUGGESTIONS\.map/);
 assert.match(source,/custom clinic stock items are supported/);
});
