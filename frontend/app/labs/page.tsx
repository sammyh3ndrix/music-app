"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

/* ── Feature registry with grid sizing ────────────── */
const LABS_FEATURES = [
  { id: "sound-dna", name: "Sound DNA", icon: "🧬", desc: "Visualize your taste genome — genres, energy, moods mapped out.", status: "live", color: "#a855f7", href: "/labs/sound-dna", col: "span 2", row: "span 2" },
  { id: "breakout", name: "Breakout Detector", icon: "📡", desc: "Scan for artists about to blow up before they chart.", status: "live", color: "#f59e0b", href: "/labs/breakout", col: "span 1", row: "span 1" },
  { id: "signal-feed", name: "Signal Feed", icon: "📊", desc: "Live cross-platform movement — tracks gaining momentum everywhere.", status: "live", color: "#3b82f6", href: "/labs/signal-feed", col: "span 1", row: "span 1" },
  { id: "scene-drift", name: "Scene Drift", icon: "🌊", desc: "How your listening is spreading across genres over time.", status: "live", color: "#ec4899", href: "/labs/scene-drift", col: "span 2", row: "span 1" },
  { id: "constellation", name: "Music Constellation", icon: "✨", desc: "See your artists and genres as a connected star map.", status: "beta", color: "#c084fc", href: "/search?q=show+my+music+constellation", col: "span 1", row: "span 2" },
  { id: "bridge-map", name: "Bridge Map", icon: "🌉", desc: "Find artists that connect two different scenes.", status: "live", color: "#8b5cf6", href: "/labs/bridge-map", col: "span 1", row: "span 1" },
  { id: "contrast-engine", name: "Contrast Engine", icon: "⚡", desc: "Surface artist pairs with wildly different styles but overlapping fans.", status: "live", color: "#ef4444", href: "/labs/contrast", col: "span 1", row: "span 1" },
  { id: "emerging-nodes", name: "Emerging Nodes", icon: "🌱", desc: "Early discovery signals — low-popularity artists gaining traction.", status: "live", color: "#06b6d4", href: "/labs/emerging-nodes", col: "span 1", row: "span 1" },
  { id: "opportunity-gaps", name: "Opportunity Gaps", icon: "🎯", desc: "Artists strong on one platform but sleeping on another.", status: "live", color: "#22c55e", href: "/labs/opportunity-gaps", col: "span 1", row: "span 1" },
  { id: "roast", name: "Roast My Taste", icon: "🔥", desc: "Let AI ruthlessly judge your music taste. Can you handle it?", status: "live", color: "#f97316", href: "/search?q=roast+my+music+taste", col: "span 1", row: "span 1" },
  { id: "timeline", name: "My Timeline", icon: "📅", desc: "Your listening phases mapped over time. See how your taste evolved.", status: "beta", color: "#6366f1", href: "/search?q=show+my+listening+timeline", col: "span 2", row: "span 1" },
  { id: "quiz", name: "Music Quiz", icon: "🧠", desc: "Test your knowledge — lyrics, samples, release dates, producers.", status: "live", color: "#8b5cf6", href: "/search?q=music+quiz", col: "span 1", row: "span 1" },
  { id: "sample-finder", name: "Sample Origins", icon: "🔗", desc: "Discover what songs sampled what — trace the musical DNA.", status: "live", color: "#14b8a6", href: "/search?q=find+samples+in+Sicko+Mode", col: "span 2", row: "span 1" },
  { id: "soundscan", name: "SoundScan", icon: "🎙️", desc: "Identify any song playing nearby using your microphone.", status: "coming", color: "#64748b", col: "span 1", row: "span 1" },
];

/* ── Mini preview graphics ────────────────────────── */

function MiniRadar({ color }: { color: string }) {
  const vals = [0.82, 0.45, 0.91, 0.33, 0.60, 0.25, 0.70];
  const n = vals.length, cx = 80, cy = 80, r = 58;
  const pts = vals.map((v, i) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    return `${cx + Math.cos(a) * r * v},${cy + Math.sin(a) * r * v}`;
  }).join(" ");
  return (
    <svg width="160" height="160" viewBox="0 0 160 160" className="opacity-60">
      {[0.33, 0.66, 1].map(lv => (
        <polygon key={lv} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="1"
          points={Array.from({ length: n }, (_, i) => {
            const a = (Math.PI * 2 * i) / n - Math.PI / 2;
            return `${cx + Math.cos(a) * r * lv},${cy + Math.sin(a) * r * lv}`;
          }).join(" ")} />
      ))}
      <polygon fill={`${color}20`} stroke={color} strokeWidth="1.5" points={pts} />
      {vals.map((v, i) => {
        const a = (Math.PI * 2 * i) / n - Math.PI / 2;
        return <circle key={i} cx={cx + Math.cos(a) * r * v} cy={cy + Math.sin(a) * r * v} r="3" fill={color} />;
      })}
    </svg>
  );
}

function MiniBars({ color }: { color: string }) {
  const heights = [0.9, 0.65, 0.55, 0.42, 0.38, 0.28, 0.22, 0.18];
  return (
    <div className="flex items-end gap-1 h-16 opacity-50">
      {heights.map((h, i) => (
        <div key={i} className="w-2.5 rounded-sm" style={{ height: `${h * 100}%`, background: `linear-gradient(180deg, ${color}, ${color}30)` }} />
      ))}
    </div>
  );
}

function MiniWave({ color }: { color: string }) {
  return (
    <svg width="180" height="50" viewBox="0 0 180 50" className="opacity-50 w-full">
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
    <svg width="130" height="85" viewBox="0 0 130 85" className="opacity-50">
      {edges.map(([a,b], i) => (
        <line key={i} x1={nodes[a].x} y1={nodes[a].y} x2={nodes[b].x} y2={nodes[b].y} stroke={`${color}35`} strokeWidth="1" />
      ))}
      {nodes.map((nd, i) => (
        <circle key={i} cx={nd.x} cy={nd.y} r={i < 3 ? 4.5 : 3} fill={color} opacity={0.8 - i * 0.05} />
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
};

/* ── Status badge ─────────────────────────────────── */
function StatusBadge({ status }: { status: string }) {
  const cls: Record<string, string> = {
    live: "bg-green-500/15 text-green-500",
    beta: "bg-purple-500/15 text-purple-400",
    coming: "bg-white/5 text-white/40",
  };
  const labels: Record<string, string> = { live: "Live", beta: "Beta", coming: "Coming Soon" };
  return (
    <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${cls[status] || cls.coming}`}>
      {labels[status] || "Coming Soon"}
    </span>
  );
}

/* ── Grid span helpers ────────────────────────────── */
const COL_CLASS: Record<string, string> = {
  "span 1": "col-span-1",
  "span 2": "col-span-2",
};
const ROW_CLASS: Record<string, string> = {
  "span 1": "row-span-1",
  "span 2": "row-span-2",
};

/* ── Main Page ────────────────────────────────────── */
export default function LabsPage() {
  const [toast, setToast] = useState<string | null>(null);
  const router = useRouter();

  const handleClick = (f: typeof LABS_FEATURES[0]) => {
    if (f.href) {
      router.push(f.href);
    } else {
      setToast(`${f.name} is coming soon — we're still cooking this one.`);
      setTimeout(() => setToast(null), 3000);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#030108] via-[#07031a] via-60% to-[#110b2e]">
      <div className="w-full px-4 sm:px-6 lg:px-8 pt-10 pb-16">

        {/* Header */}
        <div className="mb-10 text-center">
          {/* Shimmer "Music Intelligence" */}
          <span className="labs-shimmer inline-block text-base sm:text-lg font-black tracking-[0.14em] uppercase mb-3">
            Music Intelligence
          </span>

          {/* Shimmer "Labs" */}
          <h1 className="labs-shimmer-title text-[clamp(36px,5vw,56px)] font-black tracking-tighter leading-none mb-4">
            Labs
          </h1>

          {/* Back to search — glass pill, centered */}
          <button
            onClick={() => router.push("/search")}
            className="inline-flex items-center gap-2.5 px-6 py-3 rounded-full text-sm font-bold text-white/80 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] hover:border-white/[0.2] backdrop-blur-xl shadow-lg shadow-black/20 hover:shadow-xl hover:shadow-purple-500/10 transition-all duration-300 group mb-6"
          >
            <svg className="w-4.5 h-4.5 transition-transform duration-300 group-hover:-translate-x-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            Back to Search
          </button>

          <p className="text-base sm:text-lg text-white/45 max-w-xl mx-auto leading-relaxed text-center">
            Experimental features powered by AI. Analyze your taste, discover patterns, and find music before anyone else.
          </p>
        </div>

        {/* Full-width bento grid — gap-4 for more breathing room */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 auto-rows-[180px] gap-4 lg:gap-5">
          {LABS_FEATURES.map((f, idx) => {
            const isComing = f.status === "coming";
            const isBig = f.row === "span 2" || f.col === "span 2";
            const preview = PREVIEW_MAP[f.id];

            return (
              <div
                key={f.id}
                onClick={() => handleClick(f)}
                className={`
                  group relative rounded-2xl overflow-hidden transition-all duration-300 ease-out
                  ${isComing ? "opacity-40 cursor-default" : "cursor-pointer hover:-translate-y-1 hover:shadow-xl hover:shadow-black/30"}
                  ${COL_CLASS[f.col] || "col-span-1"} ${ROW_CLASS[f.row] || "row-span-1"}
                  max-sm:!col-span-1 max-sm:!row-span-1
                  labs-card-glow
                `}
                style={{
                  "--accent": f.color,
                  "--delay": `${idx * 0.3}s`,
                } as React.CSSProperties}
              >
                {/* Background */}
                <div className="absolute inset-0 bg-white/[0.025] transition-all duration-300 group-hover:bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]" />

                {/* Animated border glow */}
                <div className="absolute inset-0 rounded-2xl border border-white/[0.07] transition-colors duration-300 pointer-events-none labs-border-pulse" />

                {/* Accent glow top-right */}
                <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
                  style={{ background: `radial-gradient(circle, ${f.color}15 0%, transparent 70%)` }} />

                {/* Bottom accent line */}
                <div className="absolute bottom-0 left-0 right-0 h-[2px] opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                  style={{ background: `linear-gradient(90deg, transparent, ${f.color}, transparent)` }} />

                {/* Content */}
                <div className="relative h-full flex flex-col p-5 sm:p-6">
                  <div className="flex justify-between items-start mb-3">
                    <span className={isBig ? "text-3xl" : "text-2xl"}>{f.icon}</span>
                    <StatusBadge status={f.status} />
                  </div>

                  <h3 className={`font-extrabold tracking-tight mb-1 ${isBig ? "text-xl" : "text-base"}`}>{f.name}</h3>
                  <p className={`leading-relaxed text-white/45 ${isBig ? "text-sm" : "text-xs"} mb-auto`}>{f.desc}</p>

                  {preview && isBig && (
                    <div className="flex justify-center items-center mt-3 flex-1 min-h-0">
                      {preview(f.color)}
                    </div>
                  )}

                  {!isComing && (
                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-[11px] font-bold tracking-wide transition-all duration-300 text-white/0 group-hover:text-white/60">
                        Explore →
                      </span>
                      <div className="w-6 h-6 rounded-full flex items-center justify-center bg-white/0 group-hover:bg-white/[0.08] transition-all duration-300">
                        <svg className="w-3 h-3 text-white/0 group-hover:text-white/50 transition-all duration-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                        </svg>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Toast */}
        {toast && (
          <div className="fixed bottom-8 left-1/2 -translate-x-1/2 px-7 py-3.5 rounded-xl text-sm font-bold text-white bg-purple-500/90 backdrop-blur-lg shadow-[0_12px_40px_rgba(0,0,0,0.5)] z-50 animate-[fadeInUp_0.3s_ease]">
            {toast}
          </div>
        )}

        {/* Footer */}
        <p className="mt-10 text-center text-[13px] text-white/25 tracking-wide">
          More experiments shipping soon. Got an idea? Hit us up.
        </p>
      </div>

      {/* Animations */}
      <style>{`
        /* ── Shimmer gradient for "Music Intelligence" ── */
        .labs-shimmer {
          background: linear-gradient(
            120deg,
            #a855f7 0%,
            #ec4899 25%,
            #3b82f6 50%,
            #a855f7 75%,
            #ec4899 100%
          );
          background-size: 250% 100%;
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
          animation: shimmer 4s ease-in-out infinite;
        }

        /* ── Shimmer gradient for "Labs" ── */
        .labs-shimmer-title {
          background: linear-gradient(
            120deg,
            #ffffff 0%,
            #c084fc 20%,
            #ffffff 40%,
            #a855f7 60%,
            #ffffff 80%,
            #c084fc 100%
          );
          background-size: 300% 100%;
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
          animation: shimmer 5s ease-in-out infinite;
        }

        @keyframes shimmer {
          0%   { background-position: 100% 50%; }
          50%  { background-position: 0% 50%; }
          100% { background-position: 100% 50%; }
        }

        /* ── Subtle border pulse on cards ── */
        .labs-border-pulse {
          animation: borderPulse 3s ease-in-out infinite;
          animation-delay: var(--delay, 0s);
        }

        @keyframes borderPulse {
          0%, 100% { border-color: rgba(255, 255, 255, 0.06); }
          50%      { border-color: rgba(255, 255, 255, 0.13); }
        }

        /* ── Hover overrides the pulse with accent color ── */
        .group:hover .labs-border-pulse {
          animation: none;
          border-color: color-mix(in srgb, var(--accent) 35%, transparent);
        }

        @keyframes fadeInUp {
          from { opacity: 0; transform: translateX(-50%) translateY(12px); }
          to   { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
      `}</style>
    </div>
  );
}
