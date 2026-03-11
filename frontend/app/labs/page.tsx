"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Nav from "@/components/Nav";

/* ── Feature registry ────────────────────────────── */
const LABS_FEATURES = [
  { id: "sound-dna", name: "Sound DNA", icon: "🧬", desc: "Visualize your taste genome — genres, energy, moods mapped out.", status: "live", color: "#a855f7", href: "/labs/sound-dna", featured: true },
  { id: "breakout", name: "Breakout Detector", icon: "📡", desc: "Scan for artists about to blow up before they chart.", status: "live", color: "#f59e0b", href: "/labs/breakout" },
  { id: "signal-feed", name: "Signal Feed", icon: "📊", desc: "Live cross-platform movement — tracks gaining momentum everywhere.", status: "live", color: "#3b82f6", href: "/labs/signal-feed" },
  { id: "scene-drift", name: "Scene Drift", icon: "🌊", desc: "How your listening is spreading across genres over time.", status: "live", color: "#ec4899", href: "/labs/scene-drift" },
  { id: "constellation", name: "Music Constellation", icon: "✨", desc: "See your artists and genres as a connected star map.", status: "beta", color: "#c084fc", href: "/search?q=show+my+music+constellation" },
  { id: "bridge-map", name: "Bridge Map", icon: "🌉", desc: "Find artists that connect two different scenes.", status: "live", color: "#8b5cf6", href: "/labs/bridge-map" },
  { id: "contrast-engine", name: "Contrast Engine", icon: "⚡", desc: "Surface artist pairs with wildly different styles but overlapping fans.", status: "live", color: "#ef4444", href: "/labs/contrast" },
  { id: "emerging-nodes", name: "Emerging Nodes", icon: "🌱", desc: "Early discovery signals — low-popularity artists gaining traction.", status: "live", color: "#06b6d4", href: "/labs/emerging-nodes" },
  { id: "opportunity-gaps", name: "Opportunity Gaps", icon: "🎯", desc: "Artists strong on one platform but sleeping on another.", status: "live", color: "#22c55e", href: "/labs/opportunity-gaps" },
  { id: "roast", name: "Roast My Taste", icon: "🔥", desc: "Let AI ruthlessly judge your music taste. Can you handle it?", status: "live", color: "#f97316", href: "/search?q=roast+my+music+taste" },
  { id: "timeline", name: "My Timeline", icon: "📅", desc: "Your listening phases mapped over time. See how your taste evolved.", status: "beta", color: "#6366f1", href: "/search?q=show+my+listening+timeline" },
  { id: "quiz", name: "Music Quiz", icon: "🧠", desc: "Test your knowledge — lyrics, samples, release dates, producers.", status: "live", color: "#8b5cf6", href: "/search?q=music+quiz" },
  { id: "sample-finder", name: "Sample Origins", icon: "🔗", desc: "Discover what songs sampled what — trace the musical DNA.", status: "live", color: "#14b8a6", href: "/search?q=find+samples+in+Sicko+Mode" },
  { id: "soundscan", name: "SoundScan", icon: "🎙️", desc: "Identify any song playing nearby using your microphone.", status: "coming", color: "#64748b" },
];

type FilterTab = "all" | "live" | "beta" | "coming";

/* ── Status badge ─────────────────────────────────── */
function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; color: string; label: string }> = {
    live: { bg: "rgba(34,197,94,.12)", color: "#22c55e", label: "Live" },
    beta: { bg: "rgba(168,85,247,.12)", color: "#c084fc", label: "Beta" },
    coming: { bg: "rgba(255,255,255,.05)", color: "var(--text-dim)", label: "Soon" },
  };
  const s = map[status] || map.coming;
  return (
    <span style={{
      fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 20,
      background: s.bg, color: s.color, letterSpacing: ".04em", textTransform: "uppercase",
    }}>
      {s.label}
    </span>
  );
}

/* ── Mini preview graphics ────────────────────────── */

function MiniRadar({ color }: { color: string }) {
  const vals = [0.82, 0.45, 0.91, 0.33, 0.60, 0.25, 0.70];
  const n = vals.length, cx = 60, cy = 60, r = 44;
  const pts = vals.map((v, i) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    return `${cx + Math.cos(a) * r * v},${cy + Math.sin(a) * r * v}`;
  }).join(" ");
  return (
    <svg width="120" height="120" viewBox="0 0 120 120" style={{ opacity: 0.5 }}>
      {[0.33, 0.66, 1].map(lv => (
        <polygon key={lv} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1"
          points={Array.from({ length: n }, (_, i) => {
            const a = (Math.PI * 2 * i) / n - Math.PI / 2;
            return `${cx + Math.cos(a) * r * lv},${cy + Math.sin(a) * r * lv}`;
          }).join(" ")} />
      ))}
      <polygon fill={`${color}18`} stroke={color} strokeWidth="1.5" points={pts} />
      {vals.map((v, i) => {
        const a = (Math.PI * 2 * i) / n - Math.PI / 2;
        return <circle key={i} cx={cx + Math.cos(a) * r * v} cy={cy + Math.sin(a) * r * v} r="2.5" fill={color} />;
      })}
    </svg>
  );
}

function MiniBars({ color }: { color: string }) {
  const heights = [0.9, 0.65, 0.55, 0.42, 0.38, 0.28, 0.22, 0.18];
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 48, opacity: 0.45 }}>
      {heights.map((h, i) => (
        <div key={i} style={{ width: 6, borderRadius: 2, height: `${h * 100}%`, background: `linear-gradient(180deg, ${color}, ${color}30)` }} />
      ))}
    </div>
  );
}

function MiniWave({ color }: { color: string }) {
  return (
    <svg width="140" height="40" viewBox="0 0 180 50" style={{ opacity: 0.4, width: "100%" }}>
      <path d="M0,40 C30,38 50,25 80,22 C110,19 130,12 155,8 C170,5 178,3 180,2" fill="none" stroke={color} strokeWidth="2" />
      <path d="M0,40 C30,38 50,25 80,22 C110,19 130,12 155,8 C170,5 178,3 180,2 L180,50 L0,50 Z" fill={`${color}10`} />
    </svg>
  );
}

function MiniNodes({ color }: { color: string }) {
  const nodes = [
    { x: 25, y: 18 }, { x: 65, y: 12 }, { x: 105, y: 22 },
    { x: 18, y: 48 }, { x: 55, y: 45 }, { x: 95, y: 52 },
    { x: 45, y: 72 }, { x: 85, y: 75 },
  ];
  const edges = [[0,1],[1,2],[0,3],[1,4],[2,5],[3,4],[4,5],[3,6],[5,7],[6,7],[4,6]];
  return (
    <svg width="120" height="85" viewBox="0 0 130 85" style={{ opacity: 0.45 }}>
      {edges.map(([a,b], i) => (
        <line key={i} x1={nodes[a].x} y1={nodes[a].y} x2={nodes[b].x} y2={nodes[b].y} stroke={`${color}35`} strokeWidth="1" />
      ))}
      {nodes.map((nd, i) => (
        <circle key={i} cx={nd.x} cy={nd.y} r={i < 3 ? 4 : 2.5} fill={color} opacity={0.8 - i * 0.05} />
      ))}
    </svg>
  );
}

const PREVIEW_MAP: Record<string, (color: string) => React.ReactNode> = {
  "sound-dna": (c) => <MiniRadar color={c} />,
  "breakout": (c) => <MiniBars color={c} />,
  "scene-drift": (c) => <MiniWave color={c} />,
  "constellation": (c) => <MiniNodes color={c} />,
  "timeline": (c) => <MiniWave color={c} />,
  "emerging-nodes": (c) => <MiniBars color={c} />,
  "sample-finder": (c) => <MiniNodes color={c} />,
};

/* ── Main Page ────────────────────────────────────── */
export default function LabsPage() {
  const [toast, setToast] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterTab>("all");
  const router = useRouter();

  const handleClick = (f: (typeof LABS_FEATURES)[0]) => {
    if (f.href) {
      router.push(f.href);
    } else {
      setToast(`${f.name} is coming soon — we're still cooking this one.`);
      setTimeout(() => setToast(null), 3000);
    }
  };

  const filtered = filter === "all" ? LABS_FEATURES : LABS_FEATURES.filter((f) => f.status === filter);

  /* Shared pill style */
  const pill = (active: boolean) => ({
    background: active ? "rgba(139,92,246,.18)" : "transparent",
    color: active ? "var(--accent-primary)" : "var(--text-secondary)",
  });

  return (
    <div style={{ minHeight: "100dvh", background: "var(--bg-primary)" }}>
      <Nav />

      <main style={{ maxWidth: 880, margin: "0 auto", padding: "24px 16px 120px" }}>

        {/* ─── Header ─── */}
        <h1 style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em", marginBottom: 4 }}>
          Labs
        </h1>
        <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 24, lineHeight: 1.4 }}>
          Experimental features powered by AI — analyze your taste, discover patterns, find music first
        </p>

        {/* ─── Filter tabs ─── */}
        <div style={{
          display: "inline-flex", borderRadius: 10, padding: 3,
          background: "var(--bg-surface)", marginBottom: 28,
        }}>
          {([
            { value: "all", label: "All" },
            { value: "live", label: "Live" },
            { value: "beta", label: "Beta" },
            { value: "coming", label: "Coming Soon" },
          ] as { value: FilterTab; label: string }[]).map((t) => (
            <button key={t.value} onClick={() => setFilter(t.value)} style={{
              padding: "6px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600,
              border: "none", cursor: "pointer", transition: "all .15s",
              background: filter === t.value ? "var(--bg-elevated)" : "transparent",
              color: filter === t.value ? "var(--text-primary)" : "var(--text-secondary)",
              boxShadow: filter === t.value ? "0 1px 4px rgba(0,0,0,.25)" : "none",
            }}>
              {t.label}
            </button>
          ))}
        </div>

        {/* ─── Featured card (Sound DNA) ─── */}
        {filter === "all" && (() => {
          const feat = LABS_FEATURES.find((f) => f.featured);
          if (!feat) return null;
          return (
            <div
              onClick={() => handleClick(feat)}
              style={{
                position: "relative", borderRadius: 14, padding: 24,
                background: "var(--bg-surface)", border: "1px solid var(--card-border)",
                cursor: "pointer", marginBottom: 20, overflow: "hidden",
                transition: "all .2s",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = `${feat.color}40`;
                e.currentTarget.style.transform = "translateY(-2px)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = "var(--card-border)";
                e.currentTarget.style.transform = "translateY(0)";
              }}
            >
              {/* Accent glow */}
              <div style={{
                position: "absolute", top: -60, right: -60, width: 200, height: 200,
                borderRadius: "50%", background: `radial-gradient(circle, ${feat.color}12 0%, transparent 70%)`,
                pointerEvents: "none",
              }} />

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                    <span style={{ fontSize: 28 }}>{feat.icon}</span>
                    <StatusBadge status={feat.status} />
                  </div>
                  <h2 style={{ fontSize: 20, fontWeight: 700, letterSpacing: "-0.01em", marginBottom: 6 }}>{feat.name}</h2>
                  <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.5, maxWidth: 380 }}>{feat.desc}</p>
                  <button style={{
                    marginTop: 14, padding: "8px 20px", borderRadius: 20, fontSize: 12, fontWeight: 600,
                    border: "none", cursor: "pointer",
                    background: `linear-gradient(135deg, ${feat.color}, ${feat.color}aa)`,
                    color: "#fff", transition: "all .15s",
                  }}>
                    Explore →
                  </button>
                </div>
                <div style={{ flexShrink: 0 }}>
                  {PREVIEW_MAP[feat.id]?.(feat.color)}
                </div>
              </div>
            </div>
          );
        })()}

        {/* ─── Cards grid ─── */}
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
          gap: 14,
        }}>
          {filtered.filter((f) => !f.featured || filter !== "all").map((f) => {
            const isComing = f.status === "coming";
            const preview = PREVIEW_MAP[f.id];

            return (
              <div
                key={f.id}
                onClick={() => !isComing && handleClick(f)}
                style={{
                  position: "relative", borderRadius: 14, padding: "18px 18px",
                  background: "var(--bg-surface)", border: "1px solid var(--card-border)",
                  cursor: isComing ? "default" : "pointer",
                  opacity: isComing ? 0.45 : 1,
                  transition: "all .2s",
                  display: "flex", flexDirection: "column", minHeight: 160,
                  overflow: "hidden",
                }}
                onMouseEnter={(e) => {
                  if (!isComing) {
                    e.currentTarget.style.borderColor = `${f.color}40`;
                    e.currentTarget.style.transform = "translateY(-2px)";
                  }
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = "var(--card-border)";
                  e.currentTarget.style.transform = "translateY(0)";
                }}
              >
                {/* Accent line at top */}
                <div style={{
                  position: "absolute", top: 0, left: 0, right: 0, height: 2,
                  background: `linear-gradient(90deg, ${f.color}60, transparent)`,
                }} />

                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                  <span style={{ fontSize: 22 }}>{f.icon}</span>
                  <StatusBadge status={f.status} />
                </div>

                <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 4, letterSpacing: "-0.01em" }}>{f.name}</h3>
                <p style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.5, marginBottom: "auto" }}>{f.desc}</p>

                {preview && (
                  <div style={{ display: "flex", justifyContent: "center", marginTop: 12 }}>
                    {preview(f.color)}
                  </div>
                )}

                {!isComing && (
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 14 }}>
                    <span style={{ fontSize: 11, fontWeight: 600, color: f.color }}>Explore →</span>
                    <div style={{
                      width: 24, height: 24, borderRadius: "50%",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      background: `${f.color}14`,
                    }}>
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke={f.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M9 5l7 7-7 7" />
                      </svg>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* ─── Empty state ─── */}
        {filtered.length === 0 && (
          <div style={{ padding: "60px 0", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
            <div style={{
              width: 48, height: 48, borderRadius: "50%", marginBottom: 16,
              background: "rgba(139,92,246,.08)", color: "var(--accent-primary)",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </div>
            <p style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>No experiments here yet</p>
            <p style={{ fontSize: 13, color: "var(--text-secondary)", maxWidth: 260, lineHeight: 1.4 }}>Try a different category or check back soon.</p>
          </div>
        )}

        {/* ─── Footer ─── */}
        <p style={{ marginTop: 36, textAlign: "center", fontSize: 12, color: "var(--text-dim)" }}>
          More experiments shipping soon. Got an idea? Hit us up.
        </p>
      </main>

      {/* ─── Toast ─── */}
      {toast && (
        <div style={{
          position: "fixed", bottom: 100, left: "50%", transform: "translateX(-50%)",
          padding: "10px 20px", borderRadius: 12, fontSize: 13, fontWeight: 600,
          color: "#fff", background: "rgba(139,92,246,.9)", backdropFilter: "blur(12px)",
          boxShadow: "0 8px 32px rgba(0,0,0,.4)", zIndex: 50,
        }}>
          {toast}
        </div>
      )}
    </div>
  );
}
