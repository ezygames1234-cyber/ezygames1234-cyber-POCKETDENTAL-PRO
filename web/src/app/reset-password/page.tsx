"use client";

import { FormEvent,useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
 const router=useRouter(); const [password,setPassword]=useState(""); const [confirm,setConfirm]=useState(""); const [busy,setBusy]=useState(false); const [error,setError]=useState("");
 async function submit(event:FormEvent<HTMLFormElement>) {
  event.preventDefault(); setError("");
  if(password.length<10){setError("Use at least 10 characters for your new password.");return;}
  if(password!==confirm){setError("The passwords do not match.");return;}
  setBusy(true); const {error:updateError}=await createClient().auth.updateUser({password});
  if(updateError){setError("The reset session is invalid or expired. Request a new recovery link.");setBusy(false);return;}
  router.replace("/"); router.refresh();
 }
 return <main className="auth-shell"><section className="auth-card"><div className="auth-brand"><span className="auth-mark">✚</span><div><b>POCKETDENTAL PRO</b><small>ACCOUNT RECOVERY</small></div></div><p className="auth-eyebrow">SECURE YOUR ACCOUNT</p><h1>Choose a new password</h1><p className="auth-intro">Use at least 10 characters. Do not reuse a password from another service.</p>
 <form onSubmit={submit} className="auth-form"><label>New password<input type="password" required minLength={10} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm password<input type="password" required minLength={10} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label>{error&&<p className="auth-error" role="alert">{error}</p>}<button className="auth-submit" disabled={busy}>{busy?"Updating…":"Update password"}</button></form><div className="auth-links"><Link href="/login">Return to sign in</Link></div></section></main>;
}
