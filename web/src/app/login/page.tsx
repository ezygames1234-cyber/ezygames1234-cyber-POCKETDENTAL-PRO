"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const errorCode = fragment.get("error_code");
    const authError = fragment.get("error");
    const authType = fragment.get("type");

    if (authType === "recovery" || fragment.has("access_token")) {
      router.replace("/reset-password");
      return;
    }
    if (errorCode === "otp_expired" || authError === "access_denied") {
      router.replace("/forgot-password?error=link_invalid");
      return;
    }

    if (new URLSearchParams(window.location.search).get("password_updated") === "1") {
      setError("Your password has been updated. Please sign in with your new password.");
    }
  }, [router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError(`Sign-in failed: ${signInError.message}`);
        setBusy(false);
        return;
      }

      // Repair invitations for staff who completed the email link but whose
      // Supabase session did not retain the custom invitation metadata.
      const acceptanceResponse = await fetch("/api/team/accept-invitation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const acceptance = await acceptanceResponse.json().catch(() => ({}));
      if (!acceptanceResponse.ok) {
        setError(acceptance.error || "Your clinic invitation could not be completed. Please contact the clinic owner.");
        setBusy(false);
        return;
      }

      router.replace("/");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to connect to the authentication service. Please try again.");
      setBusy(false);
    }
  }

  return <main className="auth-shell"><section className="auth-card">
    <div className="auth-brand"><span className="auth-mark">✚</span><div><b>POCKETDENTAL PRO</b><small>SECURE CLINIC WORKSPACE</small></div></div>
    <p className="auth-eyebrow">WELCOME BACK</p><h1>Sign in to your clinic</h1><p className="auth-intro">Use the email address from your invitation and the password you created during account setup.</p>
    <form onSubmit={submit} className="auth-form">
      <label>Email address<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@clinic.com"/></label>
      <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter your password"/></label>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button className="auth-submit" disabled={busy}>{busy ? "Signing in…" : "Sign in securely"}</button>
    </form>
    <div className="auth-links"><Link href="/forgot-password">Forgot password?</Link></div>
    <p className="auth-foot">Access is invitation-only. New clinic accounts are provisioned securely by the platform administrator.</p>
    <div className="auth-company">A product by <b>SVANAM SOFTS</b></div>
  </section></main>;
}
