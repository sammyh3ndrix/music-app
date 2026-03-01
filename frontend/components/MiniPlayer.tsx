"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";

interface MiniPlayerState {
  videoId: string;
  title: string;
  artist: string;
  artwork?: string;
  mode: "audio" | "video";
  timestamp?: number;
}

const STORAGE_KEY = "mini-player-state";
const MODE_KEY = "yt-player-mode";

function loadState(): MiniPlayerState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function saveState(state: MiniPlayerState) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, timestamp: Date.now() })); } catch {}
}

function loadMode(): "audio" | "video" {
  try { return (localStorage.getItem(MODE_KEY) as any) || "audio"; } catch { return "audio"; }
}

// Global event system so any page can trigger playback
const listeners = new Set<(s: MiniPlayerState) => void>();
export function playInMiniPlayer(videoId: string, title: string, artist: string, artwork?: string) {
  const state: MiniPlayerState = { videoId, title, artist, artwork, mode: loadMode() };
  saveState(state);
  listeners.forEach(fn => fn(state));
}

// ── Animated gradient keyframes (injected once) ──
const GRADIENT_CSS_ID = "mini-player-gradient-css";
function injectGradientCSS() {
  if (typeof document === "undefined") return;
  if (document.getElementById(GRADIENT_CSS_ID)) return;
  const style = document.createElement("style");
  style.id = GRADIENT_CSS_ID;
  style.textContent = `
    @keyframes borderGlow {
      0%   { border-color: rgba(168,85,247,0.4); box-shadow: 0 0 20px rgba(168,85,247,0.15); }
      33%  { border-color: rgba(59,130,246,0.4); box-shadow: 0 0 20px rgba(59,130,246,0.15); }
      66%  { border-color: rgba(34,197,94,0.4); box-shadow: 0 0 20px rgba(34,197,94,0.15); }
      100% { border-color: rgba(168,85,247,0.4); box-shadow: 0 0 20px rgba(168,85,247,0.15); }
    }
    @keyframes waveBar {
      0%, 100% { height: 30%; }
      50% { height: 90%; }
    }
    .mini-player-glow {
      animation: borderGlow 6s ease-in-out infinite;
    }
  `;
  document.head.appendChild(style);
}

// ── Waveform visualizer ──
function WaveformBars({ playing }: { playing: boolean }) {
  return (
    <div className="flex items-end gap-[2px] h-4 mx-1">
      {[0, 1, 2, 3, 4].map(i => (
        <div
          key={i}
          className="w-[3px] rounded-full"
          style={{
            background: "linear-gradient(to top, #a855f7, #3b82f6)",
            height: playing ? undefined : "30%",
            animation: playing ? `waveBar ${0.4 + i * 0.12}s ease-in-out infinite` : "none",
            animationDelay: `${i * 0.08}s`,
          }}
        />
      ))}
    </div>
  );
}

export default function MiniPlayer() {
  const [state, setState] = useState<MiniPlayerState | null>(null);
  const [mode, setMode] = useState<"audio" | "video">("audio");
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [liked, setLiked] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const router = useRouter();

  useEffect(() => { injectGradientCSS(); }, []);

  // On mount: restore last played
  useEffect(() => {
    const saved = loadState();
    const savedMode = loadMode();
    if (saved) {
      setState(saved);
      setMode(saved.mode || savedMode);
      setVisible(true);
    }
    const handler = (s: MiniPlayerState) => {
      setState(s);
      setMode(s.mode || savedMode);
      setVisible(true);
      setExpanded(false);
    };
    listeners.add(handler);
    return () => { listeners.delete(handler); };
  }, []);

  const toggleMode = useCallback(() => {
    const next = mode === "audio" ? "video" : "audio";
    setMode(next);
    try { localStorage.setItem(MODE_KEY, next); } catch {}
    if (state) saveState({ ...state, mode: next });
  }, [mode, state]);

  const close = useCallback(() => {
    setVisible(false);
  }, []);

  const analyzeTrack = useCallback(() => {
    if (!state) return;
    const q = `analyze ${state.title} by ${state.artist}`;
    router.push(`/search?q=${encodeURIComponent(q)}`);
  }, [state, router]);

  if (!visible || !state?.videoId) return null;

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const embedUrl = `https://www.youtube.com/embed/${state.videoId}?enablejsapi=1&controls=1&rel=0&playsinline=1&autoplay=1&origin=${encodeURIComponent(origin)}`;
  const isVideo = mode === "video";

  return (
    <div
      className="fixed z-[9999] transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)]"
      style={expanded ? {
        bottom: "16px", right: "16px", left: "16px",
        maxWidth: "560px",
        marginLeft: "auto",
      } : {
        bottom: "16px", right: "16px",
        width: "420px",
        maxWidth: "calc(100vw - 32px)",
      }}
    >
      <div
        className="rounded-2xl overflow-hidden mini-player-glow transition-all duration-500"
        style={{
          background: "rgba(12,10,20,0.98)",
          backdropFilter: "blur(40px)",
          border: "1.5px solid rgba(168,85,247,0.3)",
        }}
      >
        {/* ── TOP BAR: YouTube + Audio|Video ── */}
        <div className="flex items-center justify-between px-3 py-2"
          style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          {/* YouTube branding */}
          <div className="flex items-center gap-1.5">
            <svg width="20" height="14" viewBox="0 0 159 110" fill="none">
              <path d="M154 17.5c-1.82-6.73-7.07-12-13.8-13.8C128.4 0 79.5 0 79.5 0S30.6 0 18.8 3.7C12.07 5.5 6.82 10.77 5 17.5 1.3 29.4 1.3 55 1.3 55s0 25.6 3.7 37.5c1.82 6.73 7.07 12 13.8 13.8C30.6 110 79.5 110 79.5 110s48.9 0 60.7-3.7c6.73-1.82 12-7.07 13.8-13.8 3.7-11.9 3.7-37.5 3.7-37.5s0-25.6-3.7-37.5z" fill="#FF0000"/>
              <path d="M64 78.8V31.2L105 55 64 78.8z" fill="#fff"/>
            </svg>
            <span className="text-[11px] font-bold" style={{ color: "rgba(255,255,255,0.5)" }}>YouTube</span>
            <WaveformBars playing={true} />
          </div>

          {/* Mode toggle + Close */}
          <div className="flex items-center gap-2">
            <button onClick={toggleMode}
              className="flex items-center rounded-full overflow-hidden"
              style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)" }}>
              <span className="px-2.5 py-1 text-[10px] font-bold transition-all"
                style={{
                  background: !isVideo ? "rgba(168,85,247,0.3)" : "transparent",
                  color: !isVideo ? "#c084fc" : "rgba(255,255,255,0.3)",
                }}>Audio</span>
              <span className="px-2.5 py-1 text-[10px] font-bold transition-all"
                style={{
                  background: isVideo ? "rgba(168,85,247,0.3)" : "transparent",
                  color: isVideo ? "#c084fc" : "rgba(255,255,255,0.3)",
                }}>Video</span>
            </button>
            {/* Expand/Collapse */}
            <button onClick={() => setExpanded(!expanded)}
              className="w-6 h-6 rounded-lg flex items-center justify-center transition-all hover:bg-white/10"
              title={expanded ? "Collapse" : "Expand"}>
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5">
                {expanded ? (
                  <><line x1="8" y1="4" x2="4" y2="8"/><polyline points="4,4 4,8 8,8"/></>
                ) : (
                  <><line x1="4" y1="8" x2="8" y2="4"/><polyline points="8,8 8,4 4,4"/></>
                )}
              </svg>
            </button>
            <button onClick={close}
              className="w-6 h-6 rounded-lg flex items-center justify-center transition-all hover:bg-white/10"
              title="Close">
              <svg width="10" height="10" viewBox="0 0 10 10" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5">
                <line x1="1" y1="1" x2="9" y2="9"/><line x1="9" y1="1" x2="1" y2="9"/>
              </svg>
            </button>
          </div>
        </div>

        {/* ── VIDEO/AUDIO EMBED ── */}
        <div className="relative w-full transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] overflow-hidden"
          style={{
            height: expanded && isVideo ? "0" : expanded ? "160px" : isVideo ? "0" : "80px",
            paddingBottom: expanded && isVideo ? "56.25%" : !expanded && isVideo ? "42%" : "0",
            background: "#000",
          }}>
          <iframe
            ref={iframeRef}
            src={embedUrl}
            className="absolute inset-0 w-full h-full"
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            title={`${state.title} - ${state.artist}`}
            style={{ border: "none" }}
          />
        </div>

        {/* ── TRACK INFO + CONTROLS ── */}
        <div className="px-3 py-2.5">
          {/* Song info row */}
          <div className="flex items-center gap-2.5 mb-2">
            {state.artwork && (
              <img src={state.artwork} alt="" className="w-9 h-9 rounded-lg shadow-lg shrink-0" />
            )}
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-bold truncate leading-tight">{state.title}</p>
              <p className="text-[11px] truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{state.artist}</p>
            </div>
          </div>

          {/* ── ACTION BUTTONS ── */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Like */}
            <button onClick={() => setLiked(!liked)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold transition-all hover:scale-[1.04] active:scale-95"
              style={{
                background: liked ? "rgba(239,68,68,0.15)" : "rgba(255,255,255,0.04)",
                border: `1px solid ${liked ? "rgba(239,68,68,0.25)" : "rgba(255,255,255,0.06)"}`,
                color: liked ? "#f87171" : "rgba(255,255,255,0.45)",
              }}>
              {liked ? "❤️" : "🤍"} {liked ? "Liked" : "Like"}
            </button>

            {/* Analyze */}
            <button onClick={analyzeTrack}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold transition-all hover:scale-[1.04] active:scale-95"
              style={{ background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.2)", color: "#c084fc" }}>
              🧠 Analyze
            </button>

            {/* Official Source badge */}
            <span className="px-2 py-1 rounded-md text-[8px] font-black tracking-widest"
              style={{ background: "rgba(34,197,94,0.1)", color: "#4ade80", border: "1px solid rgba(34,197,94,0.15)" }}>
              ✓ OFFICIAL
            </span>

            {/* Spacer */}
            <div className="flex-1" />

            {/* Open on YouTube */}
            <a href={`https://www.youtube.com/watch?v=${state.videoId}`}
              target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold transition-all hover:scale-[1.04] active:scale-95"
              style={{ background: "rgba(255,0,0,0.08)", border: "1px solid rgba(255,0,0,0.12)", color: "rgba(255,255,255,0.5)" }}>
              Open on YouTube
              <svg width="8" height="8" viewBox="0 0 8 8" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M1 7L7 1M7 1H2M7 1v5"/>
              </svg>
            </a>
          </div>

          {/* ── EXPANDED: Extra info ── */}
          {expanded && (
            <div className="mt-3 pt-2.5 flex items-center gap-3" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
              <div className="flex items-center gap-1.5">
                <div className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: "#ef4444" }} />
                <span className="text-[10px] font-bold" style={{ color: "rgba(255,255,255,0.3)" }}>Playing from YouTube</span>
              </div>
              <div className="flex-1" />
              <span className="text-[9px]" style={{ color: "rgba(255,255,255,0.2)" }}>Views count as official</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
