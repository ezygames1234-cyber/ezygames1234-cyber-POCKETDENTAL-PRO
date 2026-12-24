"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { setInitialPassword } from "./actions";

export default function SetPasswordPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await setInitialPassword(new FormData(event.currentTarget));
      if (result?.error) {
        setError(result.error);
        setBusy(false);
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("Account setup could not be completed. Please try again.");
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <div className="auth-brand">
          <span className="auth-mark">✚</span>
          <div><b>POCKETDENTAL PRO</b><small>FIRST-TIME ACCOUNT SETUP</small></div>
        </div>
        <p className="auth-eyebrow">WELCOME TO YOUR CLINIC</p>
        <h1>Create New Password</h1>
        <p className="auth-intro">This is your one-time account setup. Create and confirm your own password before using the clinic workspace. Use at least 10 characters.</p>
        <form onSubmit={submit} className="auth-form">
          <label>New password<input name="password" type="password" required minLength={10} autoComplete="new-password" /></label>
          <label>Confirm new password<input name="confirm_password" type="password" required minLength={10} autoComplete="new-password" /></label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="auth-submit" disabled={busy}>{busy ? "Saving…" : "Create password"}</button>
        </form>
      </section>
    </main>
  );
}
