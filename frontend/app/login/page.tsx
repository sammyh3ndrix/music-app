"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import WebGLBackground from "@/components/WebGLBackground";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";

function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect") || "/dashboard";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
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
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="mt-8 text-center text-sm" style={{ color: "var(--text-dim)" }}>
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
