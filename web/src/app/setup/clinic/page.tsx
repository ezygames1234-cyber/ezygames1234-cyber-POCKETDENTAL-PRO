import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import SignOutButton from "./sign-out-button";

export default async function ClinicSetupPage() {
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user) redirect("/login");
 const {data:memberships}=await supabase.from("practice_members").select("practice_id").eq("user_id",user.id).eq("is_active",true).limit(1);
 if(memberships?.length) redirect("/");
 return <main className="auth-shell"><section className="auth-card"><div className="auth-brand"><span className="auth-mark">✚</span><div><b>POCKETDENTAL PRO</b><small>CLINIC ACCESS</small></div></div><p className="auth-eyebrow">ACCOUNT VERIFIED</p><h1>Clinic access is not assigned yet</h1><p className="auth-intro">Your sign-in is valid, but this account is not currently linked to an active clinic. A platform administrator must provision the clinic and assign your role before workspace access is enabled.</p><div className="setup-details"><b>Signed in as</b><span>{user.email}</span><b>Next step</b><span>Contact your POCKETDENTAL PRO platform administrator. Do not create a second account.</span></div><div className="auth-form"><SignOutButton/><Link className="setup-link" href="https://www.svanamsofts.com">SVANAM SOFTS website</Link></div><div className="auth-company">Patient data remains inaccessible until clinic membership is assigned.</div></section></main>;
}
