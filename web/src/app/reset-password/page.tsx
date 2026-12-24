"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sessionValid, setSessionValid] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    async function verifyRecoverySession() {
      const { data: { user }, error: sessionError } = await supabase.auth.getUser();
      if (!active) return;
      if (sessionError || !user) {
        setError("This password reset link is invalid, expired, or has already been used. Request a new one below.");
        setSessionValid(false);
      } else {
        setSessionValid(true);
      }
      setCheckingSession(false);
    }

    void verifyRecoverySession();
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password.length < 10) {
      setError("Use at least 10 characters for your new password.");
      return;
    }
    if (password !== confirm) {
      setError("The passwords do not match.");
      return;
    }

    setBusy(true);
    const { error: updateError } = await createClient().auth.updateUser({ password });
    if (updateError) {
      setError("Your reset session has expired. Request a new recovery link and open the newest email.");
      setBusy(false);
      return;
    }

    // A recovery is complete. Ask the user to sign in with the new password.
    await createClient().auth.signOut();
    router.replace("/login?password_updated=1");
    router.refresh();
  }

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <div className="auth-brand">
          <span className="auth-mark">✚</span>
          <div><b>POCKETDENTAL PRO</b><small>ACCOUNT RECOVERY</small></div>
        </div>
        <p className="auth-eyebrow">SECURE YOUR ACCOUNT</p>
        <h1>Reset Password</h1>
        <p className="auth-intro">Create a new password for your PocketDental Pro account. Use at least 10 characters.</p>
        {checkingSession ? (
          <p className="auth-intro" role="status">Verifying your secure reset link…</p>
        ) : sessionValid ? (
          <form onSubmit={submit} className="auth-form">
            <label>New password<input type="password" required minLength={10} autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} /></label>
            <label>Confirm new password<input type="password" required minLength={10} autoComplete="new-password" value={confirm} onChange={event => setConfirm(event.target.value)} /></label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button className="auth-submit" disabled={busy}>{busy ? "Updating…" : "Save new password"}</button>
          </form>
        ) : (
          <div className="auth-form">
            {error && <p className="auth-error" role="alert">{error}</p>}
            <Link className="auth-submit" href="/forgot-password">Request a new reset link</Link>
          </div>
        )}
        <div className="auth-links"><Link href="/login">Return to sign in</Link></div>
      </section>
    </main>
  );
}
