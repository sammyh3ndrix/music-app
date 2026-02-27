"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import WebGLBackground from "@/components/WebGLBackground";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function Register() {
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
      await api.register(email, username, password);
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
