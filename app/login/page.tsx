"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { ACCENT } from "@/lib/constants";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  // Already signed in? Skip straight to the dashboard instead of showing the form.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        router.replace("/");
      } else {
        setCheckingSession(false);
      }
    });
  }, [router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error: signInErr } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (signInErr) {
      setError(signInErr.message === "Invalid login credentials" ? "Incorrect email or password." : signInErr.message);
      return;
    }
    router.replace("/");
  }

  if (checkingSession) return null;

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f5f7fa" }}>
      <form
        onSubmit={submit}
        style={{ background: "#fff", borderRadius: 16, boxShadow: "0 24px 64px rgba(16,24,40,0.12)", padding: 32, width: "min(360px, 92vw)", boxSizing: "border-box" }}
      >
        <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>Brethren ATS</div>
        <div style={{ fontSize: 13, color: "#868c98", marginBottom: 22 }}>Sign in to continue</div>

        <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 6 }}>Email</label>
        <input
          type="email"
          required
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={{ width: "100%", fontSize: 14, padding: "9px 11px", border: "1px solid #d7d9de", borderRadius: 8, marginBottom: 16, boxSizing: "border-box" }}
        />

        <label style={{ fontSize: 12, fontWeight: 600, display: "block", marginBottom: 6 }}>Password</label>
        <input
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{ width: "100%", fontSize: 14, padding: "9px 11px", border: "1px solid #d7d9de", borderRadius: 8, marginBottom: 16, boxSizing: "border-box" }}
        />

        {error && <div style={{ fontSize: 12, color: "#b3261e", marginBottom: 14 }}>{error}</div>}

        <button
          type="submit"
          disabled={busy}
          style={{ width: "100%", background: ACCENT, color: "#fff", border: "none", borderRadius: 8, padding: "11px 0", fontWeight: 600, fontSize: 14, cursor: "pointer", opacity: busy ? 0.6 : 1 }}
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>

        <div style={{ fontSize: 11, color: "#a1a6b0", marginTop: 16, textAlign: "center" }}>
          Accounts are created by your administrator in Supabase — there's no self-service sign-up.
        </div>
      </form>
    </div>
  );
}
