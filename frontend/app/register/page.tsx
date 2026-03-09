"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import WebGLBackground from "@/components/WebGLBackground";
import GoogleSignInButton from "@/components/GoogleSignInButton";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function Register() {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const dn = displayName.trim() || [firstName.trim(), lastName.trim()].filter(Boolean).join(" ") || undefined;
      await api.register(email, username, password, dn);
      try { sessionStorage.setItem("just_registered", "1"); } catch {}
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <WebGLBackground />
      <div className="relative flex flex-col" style={{ zIndex: 1, minHeight: "100dvh" }}>
        <nav className="px-4 sm:px-10 py-4 sm:py-6">
          <Link href="/" className="text-sm font-semibold tracking-wide transition hover:text-white" style={{ color: "var(--text-mid)" }}>
            <span style={{ color: "var(--accent)" }}>●</span>&nbsp;&nbsp;MUSIC PLATFORM
          </Link>
        </nav>
        <div className="flex-1 flex items-center justify-center px-4" style={{ paddingBottom: 120 }}>
        <div className="glass p-6 sm:p-10 w-full max-w-md animate-fade-up">
          <Link href="/" className="text-xs mb-8 block transition hover:text-white" style={{ color: "var(--text-dim)" }}>
            ← Back
          </Link>
          
          <h1 className="text-3xl font-bold tracking-tight mb-2">Create account</h1>
          <p className="text-sm mb-10" style={{ color: "var(--text-dim)" }}>
            Start exploring music intelligence
          </p>

          {error && (
            <div className="mb-6 p-4 rounded-xl text-sm" style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.15)", color: "#f87171" }}>
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-2" style={{ color: "var(--text-dim)" }}>First Name</label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="input"
                  placeholder="Alex"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-2" style={{ color: "var(--text-dim)" }}>Last Name</label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="input"
                  placeholder="Sukach"
                  required
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-2" style={{ color: "var(--text-dim)" }}>Display Name <span style={{ opacity: 0.5 }}>(optional)</span></label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="input"
                placeholder="How you want to be shown"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-2" style={{ color: "var(--text-dim)" }}>Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input"
                placeholder="you@email.com"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-2" style={{ color: "var(--text-dim)" }}>Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="input"
                placeholder="sammyh3ndrix"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-2" style={{ color: "var(--text-dim)" }}>Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input"
                placeholder="••••••••"
                required
              />
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full mt-2" style={{ opacity: loading ? 0.5 : 1 }}>
              {loading ? "Creating account..." : "Create Account"}
            </button>
          </form>

          <div className="flex items-center gap-3 my-6">
            <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.08)" }} />
            <span className="text-[11px] font-medium" style={{ color: "var(--text-dim)" }}>or</span>
            <div className="flex-1 h-px" style={{ background: "rgba(255,255,255,0.08)" }} />
          </div>

          <GoogleSignInButton
            label="Sign up with Google"
            onSuccess={async (token) => {
              setError("");
              setLoading(true);
              try {
                await api.loginWithGoogle(token);
                try { sessionStorage.setItem("just_registered", "1"); } catch {}
                router.push("/dashboard");
              } catch (err: any) {
                setError(err.message || "Google sign-up failed");
              } finally {
                setLoading(false);
              }
            }}
            onError={(msg) => setError(msg)}
          />

          <p className="mt-8 text-center text-sm" style={{ color: "var(--text-dim)" }}>
            Already have an account?{" "}
            <Link href="/login" className="transition hover:text-white" style={{ color: "var(--accent)" }}>
              Sign in
            </Link>
          </p>
        </div>
        </div>
      </div>
    </>
  );
}
