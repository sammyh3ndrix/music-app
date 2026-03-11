"use client";

import { useState, useEffect } from "react";
import { api } from "@/lib/api";

export default function DemoLeadModal() {
  const [show, setShow] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [consentUpdates, setConsentUpdates] = useState(true);
  const [consentMarketing, setConsentMarketing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Poll for demo login — catches every case regardless of mount timing
  useEffect(() => {
    const check = () => {
      if (typeof window === "undefined") return;
      const pending = localStorage.getItem("demo_login_pending");
      if (pending) {
        localStorage.removeItem("demo_login_pending");
        setSubmitted(false);
        setName("");
        setEmail("");
        setPhone("");
        setShow(true);
      }
    };
    check();
    const poll = setInterval(check, 300);
    // Also check on first mount for returning demo users
    if (api.isDemoMode() && !localStorage.getItem("demo_lead_captured")) {
      setShow(true);
    }
    return () => clearInterval(poll);
  }, []);

  if (!show) return null;

  const canSubmit = name.trim() && email.trim() && email.includes("@") && consentUpdates;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setLoading(true);
    try {
      await api.captureDemoLead(email.trim().toLowerCase(), consentUpdates, consentMarketing, phone.trim());
      // TODO: send name too once backend supports it
    } catch {}
    localStorage.setItem("demo_lead_captured", "1");
    setSubmitted(true);
    setTimeout(() => {
      setShow(false);
      localStorage.setItem("demo_walkthrough_pending", "1");
      window.dispatchEvent(new Event("demo_walkthrough_start"));
    }, 1800);
    setLoading(false);
  };

  const handleSkip = () => {
    localStorage.setItem("demo_lead_captured", "skipped");
    setShow(false);
    localStorage.setItem("demo_walkthrough_pending", "1");
    window.dispatchEvent(new Event("demo_walkthrough_start"));
  };

  return (
    <div
      style={{
        position: "fixed", inset: 0, zIndex: 200,
        background: "rgba(0,0,0,.7)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)",
        display: "flex", alignItems: "center", justifyContent: "center",
        padding: 16, animation: "fadeIn .3s ease",
      }}
      onClick={handleSkip}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%", maxWidth: 420, borderRadius: 20,
          background: "linear-gradient(165deg, rgba(17,24,39,.98) 0%, rgba(11,15,25,.99) 100%)",
          border: "1px solid rgba(139,92,246,.25)",
          boxShadow: "0 0 60px rgba(139,92,246,.12), 0 24px 48px rgba(0,0,0,.4)",
          overflow: "hidden",
          animation: "slideUp .4s cubic-bezier(.16,1,.3,1)",
        }}
      >
        {/* Header accent bar */}
        <div style={{
          height: 3,
          background: "linear-gradient(90deg, #8b5cf6 0%, #ec4899 50%, #f59e0b 100%)",
        }} />

        {submitted ? (
          /* ── Success state ── */
          <div style={{ padding: "48px 32px", textAlign: "center" }}>
            <div style={{
              width: 64, height: 64, borderRadius: "50%", margin: "0 auto 16px",
              background: "rgba(16,185,129,.15)", border: "2px solid rgba(16,185,129,.3)",
              display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28,
            }}>
              ✓
            </div>
            <h3 style={{ fontSize: 20, fontWeight: 700, color: "#f9fafb", marginBottom: 6 }}>
              You're on the list!
            </h3>
            <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>
              We'll keep you posted on launch updates and new features.
            </p>
          </div>
        ) : (
          /* ── Form ── */
          <div style={{ padding: "28px 28px 24px" }}>
            {/* Icon + Title */}
            <div style={{ textAlign: "center", marginBottom: 20 }}>
              <div style={{
                width: 52, height: 52, borderRadius: 14, margin: "0 auto 14px",
                background: "linear-gradient(135deg, rgba(139,92,246,.2), rgba(236,72,153,.15))",
                border: "1px solid rgba(139,92,246,.2)",
                display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24,
              }}>
                🎵
              </div>
              <h3 style={{ fontSize: 19, fontWeight: 700, color: "#f9fafb", marginBottom: 4 }}>
                Welcome to the Demo
              </h3>
              <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.5 }}>
                Drop your info to get early access and launch updates.<br />
                <span style={{ fontSize: 11, color: "var(--text-dim)" }}>You can skip this and explore freely.</span>
              </p>
            </div>

            {/* Fields */}
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                style={{
                  width: "100%", padding: "11px 14px", borderRadius: 10, fontSize: 13,
                  background: "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.10)",
                  color: "#f9fafb", outline: "none", transition: "border .15s",
                }}
                onFocus={(e) => e.currentTarget.style.borderColor = "rgba(139,92,246,.4)"}
                onBlur={(e) => e.currentTarget.style.borderColor = "rgba(255,255,255,.10)"}
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                style={{
                  width: "100%", padding: "11px 14px", borderRadius: 10, fontSize: 13,
                  background: "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.10)",
                  color: "#f9fafb", outline: "none", transition: "border .15s",
                }}
                onFocus={(e) => e.currentTarget.style.borderColor = "rgba(139,92,246,.4)"}
                onBlur={(e) => e.currentTarget.style.borderColor = "rgba(255,255,255,.10)"}
              />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone number (optional)"
                style={{
                  width: "100%", padding: "11px 14px", borderRadius: 10, fontSize: 13,
                  background: "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.10)",
                  color: "#f9fafb", outline: "none", transition: "border .15s",
                }}
                onFocus={(e) => e.currentTarget.style.borderColor = "rgba(139,92,246,.4)"}
                onBlur={(e) => e.currentTarget.style.borderColor = "rgba(255,255,255,.10)"}
              />
            </div>

            {/* Consent checkboxes */}
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 20 }}>
              <label style={{ display: "flex", alignItems: "flex-start", gap: 8, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={consentUpdates}
                  onChange={(e) => setConsentUpdates(e.target.checked)}
                  style={{ marginTop: 2, accentColor: "#8b5cf6", width: 15, height: 15, flexShrink: 0 }}
                />
                <span style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.4 }}>
                  Send me product updates and launch announcements
                </span>
              </label>
              <label style={{ display: "flex", alignItems: "flex-start", gap: 8, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={consentMarketing}
                  onChange={(e) => setConsentMarketing(e.target.checked)}
                  style={{ marginTop: 2, accentColor: "#8b5cf6", width: 15, height: 15, flexShrink: 0 }}
                />
                <span style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.4 }}>
                  I'm interested in early beta access and exclusive features
                </span>
              </label>
            </div>

            {/* Buttons */}
            <div style={{ display: "flex", gap: 10 }}>
              <button
                onClick={handleSkip}
                style={{
                  flex: 1, padding: "11px 0", borderRadius: 10, fontSize: 13, fontWeight: 600,
                  background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.10)",
                  color: "var(--text-secondary)", cursor: "pointer", transition: "all .15s",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,.1)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,.06)"; }}
              >
                Skip for now
              </button>
              <button
                onClick={handleSubmit}
                disabled={!canSubmit || loading}
                style={{
                  flex: 1.5, padding: "11px 0", borderRadius: 10, fontSize: 13, fontWeight: 700,
                  background: canSubmit ? "linear-gradient(135deg, #8b5cf6, #7c3aed)" : "rgba(139,92,246,.2)",
                  border: "none", color: canSubmit ? "#fff" : "rgba(255,255,255,.4)",
                  cursor: canSubmit ? "pointer" : "default", transition: "all .2s",
                  boxShadow: canSubmit ? "0 4px 20px rgba(139,92,246,.3)" : "none",
                }}
              >
                {loading ? "Saving..." : "Get Early Access"}
              </button>
            </div>

            {/* Privacy note */}
            <p style={{ fontSize: 10, color: "var(--text-dim)", textAlign: "center", marginTop: 12, lineHeight: 1.4 }}>
              We respect your privacy. No spam, unsubscribe anytime.
            </p>
          </div>
        )}
      </div>

      <style>{`
        @keyframes fadeIn { from { opacity: 0 } to { opacity: 1 } }
        @keyframes slideUp { from { opacity: 0; transform: translateY(20px) scale(.97) } to { opacity: 1; transform: translateY(0) scale(1) } }
      `}</style>
    </div>
  );
}
