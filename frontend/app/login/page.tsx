"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import WebGLBackground from "@/components/WebGLBackground";
import GoogleSignInButton from "@/components/GoogleSignInButton";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";

function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect") || "/dashboard";
  const expired = searchParams.get("expired") === "true";


  useEffect(() => {
    try {
      const raw = localStorage.getItem("login_remember_v1");
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.email) setEmail(String(parsed.email));
      if (parsed?.password) setPassword(String(parsed.password));
      if (typeof parsed?.rememberMe === "boolean") setRememberMe(parsed.rememberMe);
    } catch {}
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (rememberMe) {
        try { localStorage.setItem("login_remember_v1", JSON.stringify({ email, password, rememberMe: true })); } catch {}
      } else {
        try { localStorage.removeItem("login_remember_v1"); } catch {}
      }
      await api.login(email, password);
      router.push(redirect);
    } catch (err: any) {
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <WebGLBackground />
      <div className="relative min-h-screen flex flex-col" style={{ zIndex: 1 }}>
        <nav className="px-10 py-6">
          <Link href="/" className="text-sm font-semibold tracking-wide transition hover:text-white" style={{ color: "var(--text-mid)" }}>
            <span style={{ color: "var(--accent)" }}>●</span>&nbsp;&nbsp;MUSIC PLATFORM
          </Link>
        </nav>
        <div className="flex-1 flex items-center justify-center px-4">
        <div className="glass p-10 w-full max-w-md animate-fade-up">
          <Link href="/" className="text-xs mb-8 block transition hover:text-white" style={{ color: "var(--text-dim)" }}>
            ← Back
          </Link>

          <h1 className="text-3xl font-bold tracking-tight mb-2">Welcome back</h1>
          <p className="text-sm mb-10" style={{ color: "var(--text-dim)" }}>
            Sign in to continue exploring
          </p>

          {expired && !error && (
            <div className="mb-6 p-4 rounded-xl text-sm" style={{ background: "rgba(251,191,36,0.08)", border: "1px solid rgba(251,191,36,0.2)", color: "#fbbf24" }}>
              Session expired — please log in again
            </div>
          )}

          {error && (
            <div className="mb-6 p-4 rounded-xl text-sm" style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.15)", color: "#f87171" }}>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-medium mb-2" style={{ color: "var(--text-dim)" }}>Email</label>
              <input
                autoComplete="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input"
                placeholder="you@email.com"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-2" style={{ color: "var(--text-dim)" }}>Password</label>
              <input
                autoComplete="current-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input"
                placeholder="••••••••"
                required
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-sm select-none" style={{ color: "var(--text-dim)" }}>
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded"
                  style={{ accentColor: "#a855f7" }}
                />
                Remember me
              </label>
              <button
                type="button"
                onClick={() => { try { localStorage.removeItem("login_remember_v1"); } catch {}; setEmail(""); setPassword(""); setRememberMe(false); }}
                className="text-xs font-bold px-2.5 py-1 rounded-md transition-all hover:brightness-110"
                style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.25)", color: "#f87171" }}>
                Forget saved login
              </button>
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full mt-2" style={{ opacity: loading ? 0.5 : 1 }}>
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <div className="flex items-center gap-3 my-6">
            <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.08)" }} />
            <span className="text-[11px] font-medium" style={{ color: "var(--text-dim)" }}>or</span>
            <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.08)" }} />
          </div>

          <GoogleSignInButton
            label="Sign in with Google"
            onSuccess={async (token) => {
              setError("");
              setLoading(true);
              try {
                await api.loginWithGoogle(token);
                router.push(redirect);
              } catch (err: any) {
                setError(err.message || "Google sign-in failed");
              } finally {
                setLoading(false);
              }
            }}
            onError={(msg) => setError(msg)}
          />

          <button
            type="button"
            onClick={() => { api.loginDemo(); localStorage.removeItem("demo_lead_captured"); localStorage.removeItem("demo_tour_done"); localStorage.setItem("demo_login_pending", "1"); window.dispatchEvent(new Event("demo_login")); router.push(redirect); }}
            className="w-full mt-2 py-3 rounded-xl text-sm font-bold tracking-wide transition-all hover:brightness-110"
            style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", color: "var(--text-mid)" }}
          >
            Try Demo (no account needed)
          </button>

          <div className="mt-6 p-4 rounded-xl" style={{ background: "rgba(168,85,247,0.08)", border: "1px solid rgba(168,85,247,0.2)" }}>
            <p className="text-sm font-semibold" style={{ color: "rgba(255,255,255,0.9)" }}>New here?</p>
            <p className="text-xs mt-1" style={{ color: "var(--text-dim)" }}>Create an account to save your vault, sync platforms, and unlock AI music intelligence features.</p>
            <Link href="/register" className="inline-block mt-3 px-3 py-2 rounded-lg text-sm font-bold transition-all hover:brightness-110" style={{ background: "rgba(168,85,247,0.16)", border: "1px solid rgba(168,85,247,0.28)", color: "var(--accent)" }}>
              Create account
            </Link>
          </div>

          <p className="mt-5 text-center text-sm" style={{ color: "var(--text-dim)" }}>
            Don't have an account?{" "}
            <Link href="/register" className="transition hover:text-white" style={{ color: "var(--accent)" }}>
              Create one
            </Link>
          </p>
        </div>
        </div>
        
      </div>
    </>
  );
}

export default function Login() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
