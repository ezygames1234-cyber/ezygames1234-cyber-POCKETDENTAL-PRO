"use client";
import Link from "next/link";
import {useCallback,useEffect,useState} from "react";
type Api=NonNullable<Window["pocketDental"]>;
type Settings=Awaited<ReturnType<Api["getClinicSettings"]>>;
export default function DesktopSettingsPage(){
 const [data,setData]=useState<Settings|null>(null),[role,setRole]=useState("");
 const [draft,setDraft]=useState({name:"",address:"",phone:"",email:"",timezone:"Asia/Kolkata",currency:"INR"}),[branchName,setBranchName]=useState(""),[renames,setRenames]=useState<Record<string,string>>({});
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const canManage=["owner","admin"].includes(role);
 const load=useCallback(async()=>{const api=window.pocketDental;if(!api)throw new Error("The Windows local data service is unavailable.");const auth=await api.getAuthState();if(!auth.session)throw new Error("Sign in to the local clinic.");setRole(auth.session.role);const settings=await api.getClinicSettings();setData(settings);setDraft({name:settings.name,address:settings.address||"",phone:settings.phone||"",email:settings.email||"",timezone:settings.timezone,currency:settings.currency});},[]);
 useEffect(()=>{let alive=true;(async()=>{try{await load();}catch(e){if(alive)setError(e instanceof Error?e.message:"Could not load settings.");}finally{if(alive)setLoading(false);}})();return()=>{alive=false};},[load]);
 async function run(fn:()=>Promise<unknown>,message:string):Promise<boolean>{setBusy(true);setError("");setNotice("");try{await fn();try{await load();}catch(refreshError){setError("Saved successfully, but the screen could not refresh. Reload this page to confirm the latest record.");}setNotice(message);return true;}catch(e){setError(e instanceof Error?e.message:"Settings operation failed.");return false;}finally{setBusy(false);}}
 async function save(e:React.FormEvent<HTMLFormElement>){e.preventDefault();await run(()=>window.pocketDental!.updateClinicSettings(draft),"Clinic profile saved locally.");}
 async function add(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(await run(()=>window.pocketDental!.createBranch({name:branchName}),"Branch added.")){setBranchName("");}}
 return <main className="settings-shell"><header className="settings-top"><div><Link href="/desktop" className="settings-back">← Back to workspace</Link><p className="settings-eyebrow">CLINIC MANAGEMENT · WINDOWS OFFLINE</p><h1>Clinic settings</h1><p className="settings-subtitle">Manage clinic identity, contact details and branch locations on this computer.</p></div><span className="settings-role">{role.replaceAll("_"," ")}</span></header>
 {error&&<div className="patients-error" role="alert">{error}</div>}{notice&&<div className="settings-success" role="status">{notice}</div>}
 {loading?<section className="settings-card"><p className="settings-empty">Loading clinic settings…</p></section>:data&&<><section className="settings-card"><div className="settings-card-heading"><div><h2>Clinic profile</h2><p>Details used in the local workspace and reports.</p></div></div><form className="settings-form" onSubmit={save}>
 <label>Clinic name<input required maxLength={120} value={draft.name} disabled={!canManage} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
 <label>Address<input maxLength={250} value={draft.address} disabled={!canManage} onChange={e=>setDraft({...draft,address:e.target.value})}/></label>
 <label>Phone<input type="tel" maxLength={30} value={draft.phone} disabled={!canManage} onChange={e=>setDraft({...draft,phone:e.target.value})}/></label>
 <label>Email<input type="email" maxLength={254} value={draft.email} disabled={!canManage} onChange={e=>setDraft({...draft,email:e.target.value})}/></label>
 <label>Time zone<input value={draft.timezone} disabled={!canManage} onChange={e=>setDraft({...draft,timezone:e.target.value})}/></label>
 <label>Currency<input value={draft.currency} maxLength={3} disabled={!canManage} onChange={e=>setDraft({...draft,currency:e.target.value.toUpperCase()})}/></label>
 {canManage?<button className="settings-primary" disabled={busy}>Save clinic profile</button>:<p className="settings-readonly">Only owners and administrators can edit clinic settings.</p>}</form></section>
 <section className="settings-card"><div className="settings-card-heading"><div><h2>Branches</h2><p>Manage active and inactive clinic locations.</p></div><span className="branch-count">{data.branches.length} locations</span></div>
 <div className="branch-list">{data.branches.map(b=><article className="branch-item" key={b.id}><div className="branch-mark">⌖</div><div className="branch-detail"><strong>{b.name}</strong><span>Created {new Date(b.createdAt).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})}</span></div><span className={b.active?"branch-active":"branch-inactive"}>{b.active?"Active":"Inactive"}</span>
 {canManage&&<div className="patient-form"><div><label>Branch name</label><input maxLength={100} value={renames[b.id]??b.name} onChange={e=>setRenames(v=>({...v,[b.id]:e.target.value}))}/></div><button type="button" className="patient-submit" disabled={busy||!(renames[b.id]??b.name).trim()} onClick={()=>void run(()=>window.pocketDental!.renameBranch({branchId:b.id,name:renames[b.id]??b.name}),"Branch renamed.")}>Rename</button><button type="button" className="patient-submit" disabled={busy} onClick={()=>void run(()=>window.pocketDental!.setBranchActive({branchId:b.id,active:!Boolean(b.active)}),b.active?"Branch deactivated.":"Branch activated.")}>{b.active?"Deactivate":"Activate"}</button></div>}</article>)}</div>
 {canManage&&<form className="settings-form branch-form" onSubmit={add}><label>New branch name<input required maxLength={100} value={branchName} onChange={e=>setBranchName(e.target.value)} placeholder="e.g. Main branch"/></label><button className="settings-primary" disabled={busy}>Add branch</button></form>}
 </section></>}
 <p className="settings-footnote">Settings are saved in the encrypted local clinic database. Branch and profile changes do not alter the PWA or cloud clinic.</p></main>;
}