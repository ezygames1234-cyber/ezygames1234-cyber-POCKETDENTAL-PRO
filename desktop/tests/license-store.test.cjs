const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { generateKeyPairSync, sign } = require("node:crypto");
const { createLicenseStore } = require("../src/license-store.cjs");
const pair = generateKeyPairSync("ed25519");
const publicPem = pair.publicKey.export({ type: "spki", format: "pem" });
const deviceId = "pd1_" + "b".repeat(64);
const now = Date.parse("2026-12-13T00:00:00.000Z");
function makeToken(overrides = {}, key = pair.privateKey) {
  const claims = { version:1, algorithm:"Ed25519", appId:"com.svanamsofts.pocketdentalpro",
    licenseId:"license_store_001", deviceId, issuedAt:"2026-12-01T00:00:00.000Z",
    expiresAt:"2027-12-01T00:00:00.000Z", features:["desktop.offline"], ...overrides };
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return payload + "." + sign(null, Buffer.from(payload,"base64url"), key).toString("base64url");
}
function storage() {
  return { isAsyncEncryptionAvailable:async()=>true,
    encryptStringAsync:async value=>Buffer.from("os-protected:"+value),
    decryptStringAsync:async value=>{const s=value.toString();if(!s.startsWith("os-protected:"))throw Error("profile");return {result:s.slice(13),shouldReEncrypt:false};} };
}
function fixture(extra={}) {
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),"pocketdental-license-"));
  const store=createLicenseStore(directory,{safeStorage:extra.safeStorage||storage(),publicKey:publicPem,deviceId,now:()=>extra.now===undefined?now:extra.now});
  return {directory,store,cleanup:()=>fs.rmSync(directory,{recursive:true,force:true})};
}
test("starts unactivated and persists only an OS-encrypted signed token",async()=>{
 const f=fixture();try{
  assert.deepEqual(await f.store.getStatus(),{status:"not-activated"});
  assert.equal((await f.store.activate(makeToken())).status,"valid");
  const file=path.join(f.directory,"license-token.v1.json"),raw=fs.readFileSync(file,"utf8");
  assert.equal(JSON.parse(raw).version,1);assert.equal(raw.includes("license_store_001"),false);
  const reopened=createLicenseStore(f.directory,{safeStorage:storage(),publicKey:publicPem,deviceId,now:()=>now});
  assert.equal((await reopened.getStatus()).licenseId,"license_store_001");
 }finally{f.cleanup();}
});
test("rejects wrong-device, expired and forged tokens without writing a licence",async()=>{
 const f=fixture();try{
  await assert.rejects(()=>f.store.activate(makeToken({deviceId:"pd1_"+"c".repeat(64)})),/device-mismatch/);
  await assert.rejects(()=>f.store.activate(makeToken({expiresAt:"2026-12-12T00:00:00.000Z"})),/expired/);
  const other=generateKeyPairSync("ed25519");
  await assert.rejects(()=>f.store.activate(makeToken({},other.privateKey)),/signature/);
  assert.equal((await f.store.getStatus()).status,"not-activated");
 }finally{f.cleanup();}
});
test("re-evaluates expiry on every read and fails closed on damaged protected storage",async()=>{
 const f=fixture();try{
  await f.store.activate(makeToken());
  const expired=createLicenseStore(f.directory,{safeStorage:storage(),publicKey:publicPem,deviceId,now:()=>Date.parse("2028-01-01T00:00:00.000Z")});
  assert.equal((await expired.getStatus()).status,"expired");
  fs.writeFileSync(path.join(f.directory,"license-token.v1.json"),"{broken");
  await assert.rejects(()=>f.store.getStatus(),/damaged/);
 }finally{f.cleanup();}
});
test("fails closed when OS encryption is unavailable or protected data belongs to another profile",async()=>{
 const unavailable=fixture({safeStorage:{isAsyncEncryptionAvailable:async()=>false,encryptStringAsync:async()=>Buffer.from("x"),decryptStringAsync:async()=>({result:"x"})}});
 try{await assert.rejects(()=>unavailable.store.getStatus(),/unavailable/);}finally{unavailable.cleanup();}
 const f=fixture();try{
  await f.store.activate(makeToken());
  const other=createLicenseStore(f.directory,{safeStorage:{...storage(),decryptStringAsync:async()=>{throw Error("profile mismatch");}},publicKey:publicPem,deviceId,now:()=>now});
  await assert.rejects(()=>other.getStatus(),/cannot be unlocked/);
 }finally{f.cleanup();}
});


test("refuses symlinked licence state without reading or replacing the target",async()=>{
 const f=fixture();
 try{
  const target=path.join(f.directory,"external-license-state.json");
  const filename=path.join(f.directory,"license-token.v1.json");
  fs.writeFileSync(target,"external protected content");
  try{fs.symlinkSync(target,filename,"file");}
  catch(error){return;}
  await assert.rejects(()=>f.store.getStatus(),/regular file/);
  await assert.rejects(()=>f.store.activate(makeToken()),/regular file/);
  assert.equal(fs.readFileSync(target,"utf8"),"external protected content");
 }finally{f.cleanup();}
});
