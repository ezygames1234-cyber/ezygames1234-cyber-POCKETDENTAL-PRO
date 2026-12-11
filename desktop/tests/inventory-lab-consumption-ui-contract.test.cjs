const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),{test}=require("node:test");
const source=fs.readFileSync(path.resolve(__dirname,"../../web/src/app/inventory/desktop-page.tsx"),"utf8");
test("Windows inventory records laboratory material consumption against the selected patient order",()=>{
 assert.match(source,/listLabOrders\(patient\.id\)/);
 assert.match(source,/\["SENT_TO_LAB","IN_PROGRESS","READY"\]/);
 assert.match(source,/consumeLabInventory\(\{patientId,orderId,itemId:selected,quantityMilli:Math\.round\(n\*1000\),notes:labUse\.notes\}\)/);
 assert.match(source,/order\.orderNumber.*patient\.fullName.*order\.workType/);
 assert.match(source,/Laboratory material consumption recorded against the order/);
 assert.match(source,/Combine each item’s quantity for an order before saving/);
});
