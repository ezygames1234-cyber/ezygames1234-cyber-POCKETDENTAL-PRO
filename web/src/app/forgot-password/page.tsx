"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("error") === "link_invalid") {
      setError("That reset link is invalid, expired, or already used. Request a fresh link and open the newest email.");
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setSent(false);

    try {
      const supabase = createClient();
      const { error: requestError } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo:
            window.location.origin + "/auth/callback?next=/reset-password",
        },
      );

      if (requestError) {
        // Show the provider's actionable error so configuration problems can be diagnosed.
        setError(requestError.message);
      } else {
        setSent(true);
      }
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "An unexpected error occurred while requesting password recovery.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <div className="auth-brand">
          <span className="auth-mark">✚</span>
          <div>
            <b>POCKETDENTAL PRO</b>
            <small>ACCOUNT RECOVERY</small>
          </div>
        </div>
        <p className="auth-eyebrow">PASSWORD HELP</p>
        <h1>Reset your password</h1>
        {sent ? (
          <p className="auth-success">
            If the address belongs to an account, a password reset link has
            been sent. Check your inbox.
          </p>
        ) : (
          <>
            <p className="auth-intro">
              Enter your account email. We’ll send a secure recovery link if it
              is registered.
            </p>
            <form onSubmit={submit} className="auth-form">
              <label>
                Email address
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@clinic.com"
                  autoComplete="email"
                />
              </label>
              {error && (
                <p className="auth-error" role="alert">
                  Password recovery error: {error}
                </p>
              )}
              <button className="auth-submit" disabled={busy}>
                {busy ? "Sending…" : "Send recovery link"}
              </button>
            </form>
          </>
        )}
        <div className="auth-links">
          <Link href="/login">Back to sign in</Link>
        </div>
      </section>
    </main>
  );
}
