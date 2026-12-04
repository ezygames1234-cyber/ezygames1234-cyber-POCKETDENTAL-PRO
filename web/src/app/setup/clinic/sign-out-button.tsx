"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
export default function SignOutButton(){const [busy,setBusy]=useState(false);const router=useRouter();return <button className="auth-submit" disabled={busy} onClick={async()=>{setBusy(true);await createClient().auth.signOut();router.replace("/login");router.refresh();}}>{busy?"Signing out…":"Sign out"}</button>;}
