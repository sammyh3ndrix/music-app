"use client";

import { useEffect, useState, useCallback, useRef } from "react";

interface TourStep {
  target: string;
  title: string;
  description: string;
  position: "top" | "bottom" | "left" | "right";
}

const STEPS: TourStep[] = [
  {
    target: "[data-tour='stats']",
    title: "Stats at a glance",
    description: "Tracked artists, tracks, popularity score, and audience reach — all pulled from your connected platforms.",
    position: "bottom",
  },
  {
    target: "[data-tour='time-range']",
    title: "Time range",
    description: "Filter everything by 4 weeks, 6 months, or all time to see how your taste shifts.",
    position: "bottom",
  },
  {
    target: "[data-tour='top-tracks']",
    title: "Top tracks",
    description: "Your most-played tracks. Click any one for a deep audio analysis — BPM, key, energy, mood.",
    position: "top",
  },
  {
    target: "[data-tour='insights']",
    title: "Insights",
    description: "Your genre DNA, listener profile, and music identity breakdown.",
    position: "left",
  },
  {
    target: "[data-tour='tabs']",
    title: "Tabs",
    description: "Switch between the analytics overview and your listening history.",
    position: "bottom",
  },
  {
    target: "[data-tour='profile']",
    title: "Profile",
    description: "Connect Spotify, manage preferences, and set up your discovery settings.",
    position: "bottom",
  },
];

const STORAGE_KEY = "dashboard_tour_completed_v1";

export default function DashboardTour() {
  const [active, setActive] = useState(false);
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [tipPos, setTipPos] = useState({ top: 0, left: 0, arrow: "top" });
  const [visible, setVisible] = useState(false);
  const rafRef = useRef(0);

  useEffect(() => {
    try { if (localStorage.getItem(STORAGE_KEY)) return; } catch {}
    const t = setTimeout(() => setActive(true), 1000);
    return () => clearTimeout(t);
  }, []);

  const measure = useCallback((idx: number) => {
    const el = document.querySelector(STEPS[idx].target);
    if (!el) return;

    const r = el.getBoundingClientRect();
    setRect(r);

    const pos = STEPS[idx].position;
    const tw = 280, gap = 20;
    const tipH = 170; // approx tooltip height

    let top = 0, left = 0, arrow = "top";

    if (pos === "bottom") {
      top = r.bottom + gap;
      left = r.left + r.width / 2 - tw / 2;
      arrow = "top";
    } else if (pos === "top") {
      top = r.top - tipH - gap;
      left = r.left + r.width / 2 - tw / 2;
      arrow = "bottom";
    } else if (pos === "left") {
      top = r.top + r.height / 2 - tipH / 2;
      left = r.left - tw - gap;
      arrow = "right";
    } else {
      top = r.top + r.height / 2 - tipH / 2;
      left = r.right + gap;
      arrow = "left";
    }

    left = Math.max(12, Math.min(left, window.innerWidth - tw - 12));
    top = Math.max(12, Math.min(top, window.innerHeight - tipH - 12));

    setTipPos({ top, left, arrow });
  }, []);

  useEffect(() => {
    if (!active) return;
    setVisible(false);

    const el = document.querySelector(STEPS[step].target);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      const t = setTimeout(() => {
        measure(step);
        setVisible(true);
      }, 350);
      return () => clearTimeout(t);
    }
  }, [active, step, measure]);

  // Keep position synced on scroll/resize
  useEffect(() => {
    if (!active) return;
    const sync = () => { cancelAnimationFrame(rafRef.current); rafRef.current = requestAnimationFrame(() => measure(step)); };
    window.addEventListener("scroll", sync, true);
    window.addEventListener("resize", sync);
    return () => { window.removeEventListener("scroll", sync, true); window.removeEventListener("resize", sync); cancelAnimationFrame(rafRef.current); };
  }, [active, step, measure]);

  const finish = () => { setActive(false); try { localStorage.setItem(STORAGE_KEY, "1"); } catch {} };
  const next = () => { if (step < STEPS.length - 1) setStep(step + 1); else finish(); };
  const prev = () => { if (step > 0) setStep(step - 1); };

  if (!active) return null;

  const pad = 6;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, pointerEvents: "none" }}>
      {/* Dark overlay with cutout */}
      <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "auto" }} onClick={finish}>
        <defs>
          <mask id="tour-mask">
            <rect width="100%" height="100%" fill="white" />
            {rect && (
              <rect
                x={rect.left - pad} y={rect.top - pad}
                width={rect.width + pad * 2} height={rect.height + pad * 2}
                rx="12" fill="black"
                style={{ transition: "all 0.35s cubic-bezier(0.4,0,0.2,1)" }}
              />
            )}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgba(0,0,0,0.55)" mask="url(#tour-mask)" />
      </svg>

      {/* Highlight border */}
      {rect && (
        <div style={{
          position: "absolute",
          top: rect.top - pad, left: rect.left - pad,
          width: rect.width + pad * 2, height: rect.height + pad * 2,
          borderRadius: 12,
          border: "1.5px solid rgba(139,92,246,0.4)",
          boxShadow: "0 0 20px rgba(139,92,246,0.15)",
          pointerEvents: "none",
          transition: "all 0.35s cubic-bezier(0.4,0,0.2,1)",
        }} />
      )}

      {/* Tooltip */}
      <div
        style={{
          position: "absolute",
          top: tipPos.top,
          left: tipPos.left,
          width: 280,
          opacity: visible ? 1 : 0,
          transform: visible
            ? "translateY(0)"
            : tipPos.arrow === "top" ? "translateY(-8px)"
            : tipPos.arrow === "bottom" ? "translateY(8px)"
            : tipPos.arrow === "right" ? "translateX(8px)"
            : "translateX(-8px)",
          transition: "opacity 0.25s ease, transform 0.25s ease",
          pointerEvents: "auto",
        }}
      >
        <div style={{
          background: "rgba(15,17,25,0.92)",
          backdropFilter: "blur(16px)",
          border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: 14,
          padding: "18px 20px",
          boxShadow: "0 12px 40px rgba(0,0,0,0.5)",
        }}>
          {/* Progress bar */}
          <div style={{ display: "flex", alignItems: "center", gap: 3, marginBottom: 14 }}>
            {STEPS.map((_, i) => (
              <div key={i} style={{
                flex: i === step ? 2 : 1,
                height: 2,
                borderRadius: 1,
                background: i <= step ? "rgba(139,92,246,0.7)" : "rgba(255,255,255,0.08)",
                transition: "all 0.3s ease",
              }} />
            ))}
          </div>

          {/* Content */}
          <p style={{
            fontSize: 13, fontWeight: 600, marginBottom: 6,
            color: "#f9fafb", letterSpacing: "-0.01em",
          }}>
            {STEPS[step].title}
          </p>
          <p style={{
            fontSize: 12, lineHeight: 1.55,
            color: "rgba(255,255,255,0.45)", marginBottom: 16,
          }}>
            {STEPS[step].description}
          </p>

          {/* Controls */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <button onClick={finish} style={{
              fontSize: 11, color: "rgba(255,255,255,0.25)",
              background: "none", border: "none", cursor: "pointer",
            }}>
              Skip
            </button>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              {step > 0 && (
                <button onClick={prev} style={{
                  padding: "5px 12px", borderRadius: 8,
                  fontSize: 11, fontWeight: 500,
                  background: "rgba(255,255,255,0.06)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  color: "rgba(255,255,255,0.5)", cursor: "pointer",
                }}>
                  Back
                </button>
              )}
              <button onClick={next} style={{
                padding: "5px 14px", borderRadius: 8,
                fontSize: 11, fontWeight: 600,
                background: "rgba(139,92,246,0.5)",
                border: "1px solid rgba(139,92,246,0.3)",
                color: "#fff", cursor: "pointer",
              }}>
                {step === STEPS.length - 1 ? "Done" : `Next (${step + 1}/${STEPS.length})`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
