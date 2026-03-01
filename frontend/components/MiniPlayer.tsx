"use client";

import { useState, useEffect, useRef, useCallback } from "react";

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

export default function MiniPlayer() {
  const [state, setState] = useState<MiniPlayerState | null>(null);
  const [mode, setMode] = useState<"audio" | "video">("audio");
  const [visible, setVisible] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // On mount: restore last played
  useEffect(() => {
    const saved = loadState();
    const savedMode = loadMode();
    if (saved) {
      setState(saved);
      setMode(saved.mode || savedMode);
      setVisible(true);
    }

    // Listen for play events from other components
    const handler = (s: MiniPlayerState) => {
      setState(s);
      setMode(s.mode || savedMode);
      setVisible(true);
      setMinimized(false);
    };
    listeners.add(handler);
    return () => { listeners.delete(handler); };
  }, []);

  // Persist mode preference
  const toggleMode = useCallback(() => {
    const next = mode === "audio" ? "video" : "audio";
    setMode(next);
    try { localStorage.setItem(MODE_KEY, next); } catch {}
    if (state) saveState({ ...state, mode: next });
  }, [mode, state]);

  // Close player
  const close = useCallback(() => {
    setVisible(false);
    // Don't clear localStorage — so it reloads on next visit
  }, []);

  if (!visible || !state?.videoId) return null;

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const embedUrl = `https://www.youtube.com/embed/${state.videoId}?enablejsapi=1&controls=1&rel=0&playsinline=1&autoplay=1&origin=${encodeURIComponent(origin)}`;

  const isVideo = mode === "video";

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-[9999] transition-all duration-500 ease-out"
      style={{
        transform: minimized ? "translateY(calc(100% - 48px))" : "translateY(0)",
      }}
    >
      {/* Backdrop blur strip */}
      <div
        className="absolute inset-0 rounded-t-2xl"
        style={{
          background: "rgba(8,6,18,0.97)",
          backdropFilter: "blur(40px)",
          borderTop: "1px solid rgba(168,85,247,0.15)",
          boxShadow: "0 -8px 40px rgba(0,0,0,0.6), 0 -2px 20px rgba(168,85,247,0.08)",
        }}
      />

      <div className="relative">
        {/* Top drag bar / minimize toggle */}
        <div
          className="flex items-center justify-center py-1.5 cursor-pointer group"
          onClick={() => setMinimized(!minimized)}
        >
          <div
            className="w-10 h-1 rounded-full transition-all group-hover:w-14"
            style={{ background: "rgba(255,255,255,0.15)" }}
          />
        </div>

        {/* Minimized preview bar */}
        {minimized && (
          <div className="flex items-center gap-3 px-4 pb-2">
            {state.artwork && (
              <img src={state.artwork} alt="" className="w-8 h-8 rounded-lg" />
            )}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold truncate">{state.title}</p>
              <p className="text-[10px] truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{state.artist}</p>
            </div>
            <div className="flex items-center gap-1">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping" style={{ background: "#ef4444" }} />
                <span className="relative inline-flex rounded-full h-2 w-2" style={{ background: "#ef4444" }} />
              </span>
              <span className="text-[9px] font-bold" style={{ color: "#ef4444" }}>LIVE</span>
            </div>
          </div>
        )}

        {/* Full player */}
        {!minimized && (
          <div className="px-4 pb-4">
            {/* Controls row */}
            <div className="flex items-center justify-between mb-3">
              {/* Track info */}
              <div className="flex items-center gap-3 flex-1 min-w-0">
                {state.artwork && (
                  <img src={state.artwork} alt="" className="w-10 h-10 rounded-lg shadow-lg" />
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{state.title}</p>
                  <p className="text-[11px] truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{state.artist}</p>
                </div>
              </div>

              {/* Mode toggle */}
              <div className="flex items-center gap-1 mx-3">
                <button
                  onClick={toggleMode}
                  className="flex items-center rounded-full p-0.5 transition-all"
                  style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)" }}
                >
                  <span
                    className="px-3 py-1 rounded-full text-[11px] font-bold transition-all"
                    style={{
                      background: !isVideo ? "rgba(168,85,247,0.25)" : "transparent",
                      color: !isVideo ? "#a855f7" : "rgba(255,255,255,0.35)",
                    }}
                  >
                    Audio
                  </span>
                  <span
                    className="px-3 py-1 rounded-full text-[11px] font-bold transition-all"
                    style={{
                      background: isVideo ? "rgba(168,85,247,0.25)" : "transparent",
                      color: isVideo ? "#a855f7" : "rgba(255,255,255,0.35)",
                    }}
                  >
                    Video
                  </span>
                </button>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2">
                <a
                  href={`https://www.youtube.com/watch?v=${state.videoId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all hover:brightness-125"
                  style={{ background: "rgba(255,0,0,0.1)", color: "#ff4444", border: "1px solid rgba(255,0,0,0.15)" }}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814z"/><polygon fill="#fff" points="9.545,15.568 15.818,12 9.545,8.432"/></svg>
                  YouTube
                </a>
                <span
                  className="px-2 py-0.5 rounded text-[8px] font-black tracking-wider"
                  style={{ background: "rgba(34,197,94,0.1)", color: "#22c55e", border: "1px solid rgba(34,197,94,0.15)" }}
                >
                  OFFICIAL
                </span>
                <button
                  onClick={close}
                  className="w-7 h-7 rounded-lg flex items-center justify-center transition-all hover:brightness-150"
                  style={{ background: "rgba(255,255,255,0.05)" }}
                  title="Close player"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* YouTube iframe */}
            <div
              className="relative w-full rounded-xl overflow-hidden transition-all duration-500 ease-out"
              style={{
                maxWidth: "100%",
                height: isVideo ? "0" : "120px",
                paddingBottom: isVideo ? "56.25%" : "0",
                background: "#000",
                border: "1px solid rgba(255,255,255,0.06)",
              }}
            >
              <iframe
                ref={iframeRef}
                src={embedUrl}
                className="absolute inset-0 w-full h-full rounded-xl"
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
                title={`${state.title} - ${state.artist}`}
                style={{ border: "none" }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
