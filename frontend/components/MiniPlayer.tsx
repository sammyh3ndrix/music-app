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
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch { return null; }
}
function saveState(s: MiniPlayerState) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...s, timestamp: Date.now() })); } catch {}
}
function loadMode(): "audio" | "video" {
  try { return (localStorage.getItem(MODE_KEY) as any) || "audio"; } catch { return "audio"; }
}

const listeners = new Set<(s: MiniPlayerState) => void>();
export function playInMiniPlayer(videoId: string, title: string, artist: string, artwork?: string) {
  const state: MiniPlayerState = { videoId, title, artist, artwork, mode: loadMode() };
  saveState(state);
  listeners.forEach(fn => fn(state));
}

// Inject CSS once
function injectCSS() {
  if (typeof document === "undefined" || document.getElementById("mp-css")) return;
  const s = document.createElement("style");
  s.id = "mp-css";
  s.textContent = `
    @keyframes mpGlow { 0%,100% { box-shadow: 0 0 15px rgba(168,85,247,0.12); } 50% { box-shadow: 0 0 25px rgba(168,85,247,0.2); } }
    @keyframes mpPulse { 0%,100% { opacity: 0.6; } 50% { opacity: 1; } }
    .mp-bar::-webkit-slider-thumb { -webkit-appearance: none; width: 12px; height: 12px; border-radius: 50%; background: #a855f7; cursor: pointer; border: 2px solid rgba(12,10,20,0.9); box-shadow: 0 0 6px rgba(168,85,247,0.5); }
    .mp-bar::-webkit-slider-runnable-track { height: 4px; border-radius: 2px; }
    .mp-bar { -webkit-appearance: none; appearance: none; background: transparent; cursor: pointer; }
    .mp-vol::-webkit-slider-thumb { -webkit-appearance: none; width: 10px; height: 10px; border-radius: 50%; background: #c084fc; cursor: pointer; }
    .mp-vol::-webkit-slider-runnable-track { height: 3px; border-radius: 2px; }
    .mp-vol { -webkit-appearance: none; appearance: none; background: transparent; width: 60px; cursor: pointer; }
  `;
  document.head.appendChild(s);
}

export default function MiniPlayer() {
  const [state, setState] = useState<MiniPlayerState | null>(null);
  const [mode, setMode] = useState<"audio" | "video">("audio");
  const [visible, setVisible] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(80);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [liked, setLiked] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playerRef = useRef<any>(null);
  const timerRef = useRef<any>(null);
  const router = useRouter();

  useEffect(() => { injectCSS(); }, []);

  // Load YT IFrame API
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!(window as any).YT) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(tag);
    }
  }, []);

  useEffect(() => {
    const saved = loadState();
    if (saved) { setState(saved); setMode(saved.mode || loadMode()); setVisible(true); }
    const handler = (s: MiniPlayerState) => {
      setState(s); setMode(s.mode || loadMode()); setVisible(true); setPlaying(true);
      setProgress(0); setCurrentTime(0); setDuration(0);
      // Destroy old player, rebuild
      if (playerRef.current) { try { playerRef.current.destroy(); } catch {} playerRef.current = null; }
    };
    listeners.add(handler);
    return () => { listeners.delete(handler); clearInterval(timerRef.current); };
  }, []);

  // Build YT player when state changes
  useEffect(() => {
    if (!state?.videoId || typeof window === "undefined") return;
    const init = () => {
      if (!(window as any).YT?.Player) { setTimeout(init, 300); return; }
      if (playerRef.current) { try { playerRef.current.destroy(); } catch {} }
      playerRef.current = new (window as any).YT.Player("mp-yt-player", {
        videoId: state.videoId,
        height: "100%",
        width: "100%",
        playerVars: { autoplay: 1, controls: 0, rel: 0, playsinline: 1, modestbranding: 1 },
        events: {
          onReady: (e: any) => {
            e.target.setVolume(volume);
            setDuration(e.target.getDuration() || 0);
            setPlaying(true);
            // Poll progress
            clearInterval(timerRef.current);
            timerRef.current = setInterval(() => {
              if (playerRef.current?.getCurrentTime) {
                const ct = playerRef.current.getCurrentTime();
                const dur = playerRef.current.getDuration() || 1;
                setCurrentTime(ct);
                setDuration(dur);
                setProgress((ct / dur) * 100);
              }
            }, 500);
          },
          onStateChange: (e: any) => {
            setPlaying(e.data === 1);
            if (e.data === 0) { setProgress(100); clearInterval(timerRef.current); }
          },
        },
      });
    };
    init();
    return () => clearInterval(timerRef.current);
  }, [state?.videoId]);

  const togglePlay = () => {
    if (!playerRef.current) return;
    if (playing) playerRef.current.pauseVideo(); else playerRef.current.playVideo();
  };

  const seek = (pct: number) => {
    if (!playerRef.current || !duration) return;
    playerRef.current.seekTo((pct / 100) * duration, true);
  };

  const changeVolume = (v: number) => {
    setVolume(v);
    if (playerRef.current) playerRef.current.setVolume(v);
  };

  const skip = (sec: number) => {
    if (!playerRef.current) return;
    const t = Math.max(0, Math.min(playerRef.current.getCurrentTime() + sec, duration));
    playerRef.current.seekTo(t, true);
  };

  const toggleMode = () => {
    const next = mode === "audio" ? "video" : "audio";
    setMode(next);
    try { localStorage.setItem(MODE_KEY, next); } catch {}
    if (state) saveState({ ...state, mode: next });
  };

  const close = () => {
    setVisible(false);
    if (playerRef.current) { try { playerRef.current.pauseVideo(); } catch {} }
    clearInterval(timerRef.current);
  };

  const fmt = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  if (!visible || !state?.videoId) return null;

  const isVideo = mode === "video";

  return (
    <div className="fixed bottom-0 left-0 right-0 z-[9999]" style={{ animation: "mpGlow 4s ease-in-out infinite" }}>
      <div className="rounded-t-2xl overflow-hidden" style={{
        background: "linear-gradient(180deg, rgba(18,14,30,0.98) 0%, rgba(10,8,20,0.99) 100%)",
        border: "1px solid rgba(168,85,247,0.15)",
        borderBottom: "none",
      }}>

        {/* Top row: skip-fwd icon + Audio|Video toggle + close */}
        <div className="flex items-center justify-between px-4 pt-2.5 pb-1">
          <div className="flex items-center gap-2">
            {/* Animated playing indicator */}
            {playing && (
              <div className="flex items-end gap-[2px] h-3">
                {[0,1,2].map(i => (
                  <div key={i} className="w-[2.5px] rounded-full" style={{
                    background: "#a855f7",
                    animation: `mpPulse ${0.4 + i * 0.15}s ease-in-out infinite`,
                    animationDelay: `${i * 0.1}s`,
                    height: `${40 + i * 20}%`,
                  }} />
                ))}
              </div>
            )}
            <span className="text-[10px] font-bold tracking-widest" style={{ color: "rgba(168,85,247,0.6)" }}>
              {playing ? "NOW PLAYING" : "PAUSED"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Audio | Video toggle */}
            <div className="flex rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
              <button onClick={() => { if (isVideo) toggleMode(); }}
                className="px-3 py-1 text-[10px] font-bold transition-all"
                style={{ background: !isVideo ? "rgba(168,85,247,0.25)" : "transparent", color: !isVideo ? "#c084fc" : "rgba(255,255,255,0.3)" }}>
                Audio
              </button>
              <button onClick={() => { if (!isVideo) toggleMode(); }}
                className="px-3 py-1 text-[10px] font-bold transition-all"
                style={{ background: isVideo ? "rgba(168,85,247,0.25)" : "transparent", color: isVideo ? "#c084fc" : "rgba(255,255,255,0.3)" }}>
                Video
              </button>
            </div>

            {/* Like */}
            <button onClick={() => setLiked(!liked)}
              className="w-7 h-7 rounded-lg flex items-center justify-center transition-all hover:scale-110 active:scale-90"
              style={{ background: liked ? "rgba(239,68,68,0.12)" : "rgba(255,255,255,0.04)" }}>
              <span style={{ fontSize: "13px" }}>{liked ? "❤️" : "🤍"}</span>
            </button>

            {/* Analyze */}
            <button onClick={() => router.push(`/search?q=${encodeURIComponent(`analyze ${state.title} by ${state.artist}`)}`)}
              className="w-7 h-7 rounded-lg flex items-center justify-center transition-all hover:scale-110 active:scale-90"
              style={{ background: "rgba(168,85,247,0.08)" }}
              title="AI Analyze">
              <span style={{ fontSize: "12px" }}>🧠</span>
            </button>

            {/* Close */}
            <button onClick={close}
              className="w-7 h-7 rounded-lg flex items-center justify-center transition-all hover:bg-white/10"
              title="Close">
              <svg width="10" height="10" viewBox="0 0 10 10" stroke="rgba(255,255,255,0.3)" strokeWidth="1.5">
                <line x1="1" y1="1" x2="9" y2="9"/><line x1="9" y1="1" x2="1" y2="9"/>
              </svg>
            </button>
          </div>
        </div>

        {/* YouTube player - hidden in audio, visible in video */}
        <div className="transition-all duration-500 ease-out overflow-hidden" style={{
          height: isVideo ? "0" : "1px",
          paddingBottom: isVideo ? "56.25%" : "0",
          opacity: isVideo ? 1 : 0,
          position: isVideo ? "relative" : "absolute",
          pointerEvents: isVideo ? "auto" : "none",
        }}>
          <div id="mp-yt-player" className="absolute inset-0 w-full h-full" />
        </div>
        {/* Hidden player for audio mode - needs to exist in DOM */}
        {!isVideo && (
          <div style={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", opacity: 0, pointerEvents: "none" }}>
            <div id="mp-yt-player" />
          </div>
        )}

        {/* Main player bar */}
        <div className="px-4 py-3">
          <div className="flex items-center gap-3">
            {/* Artwork */}
            {state.artwork ? (
              <img src={state.artwork} alt="" className="w-11 h-11 rounded-lg shadow-lg shrink-0" />
            ) : (
              <div className="w-11 h-11 rounded-lg shrink-0 flex items-center justify-center" style={{ background: "rgba(168,85,247,0.1)" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
              </div>
            )}

            {/* Track info + controls + progress */}
            <div className="flex-1 min-w-0">
              {/* Title + artist */}
              <div className="flex items-center justify-between mb-1.5">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-bold truncate leading-tight">{state.title}</p>
                  <p className="text-[10px] truncate" style={{ color: "rgba(255,255,255,0.35)" }}>{state.artist}</p>
                </div>
              </div>

              {/* Progress bar + time */}
              <div className="flex items-center gap-2">
                <span className="text-[9px] font-mono shrink-0" style={{ color: "rgba(255,255,255,0.3)", width: "32px" }}>{fmt(currentTime)}</span>
                <div className="flex-1 relative">
                  <div className="w-full h-1 rounded-full" style={{ background: "rgba(255,255,255,0.06)" }}>
                    <div className="h-full rounded-full transition-all duration-300" style={{
                      width: `${progress}%`,
                      background: "linear-gradient(90deg, #a855f7, #7c3aed)",
                    }} />
                  </div>
                  <input type="range" min="0" max="100" value={progress}
                    onChange={(e) => seek(Number(e.target.value))}
                    className="mp-bar absolute inset-0 w-full opacity-0 hover:opacity-100 cursor-pointer"
                    style={{ height: "12px", marginTop: "-4px" }} />
                </div>
                <span className="text-[9px] font-mono shrink-0" style={{ color: "rgba(255,255,255,0.3)", width: "32px", textAlign: "right" }}>{fmt(duration)}</span>
              </div>
            </div>

            {/* Playback controls */}
            <div className="flex items-center gap-1 shrink-0 ml-2">
              {/* Skip back */}
              <button onClick={() => skip(-10)}
                className="w-8 h-8 rounded-lg flex items-center justify-center transition-all hover:bg-white/5 active:scale-90">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="11,19 2,12 11,5" fill="rgba(255,255,255,0.5)"/><polygon points="22,19 13,12 22,5" fill="rgba(255,255,255,0.3)"/>
                </svg>
              </button>

              {/* Play/Pause */}
              <button onClick={togglePlay}
                className="w-10 h-10 rounded-xl flex items-center justify-center transition-all hover:scale-105 active:scale-95"
                style={{ background: "rgba(168,85,247,0.2)", border: "1px solid rgba(168,85,247,0.3)" }}>
                {playing ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="#c084fc"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="#c084fc"><polygon points="6,3 20,12 6,21"/></svg>
                )}
              </button>

              {/* Skip forward */}
              <button onClick={() => skip(10)}
                className="w-8 h-8 rounded-lg flex items-center justify-center transition-all hover:bg-white/5 active:scale-90">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polygon points="13,19 22,12 13,5" fill="rgba(255,255,255,0.5)"/><polygon points="2,19 11,12 2,5" fill="rgba(255,255,255,0.3)"/>
                </svg>
              </button>

              {/* Volume */}
              <div className="flex items-center gap-1 ml-1">
                <button onClick={() => changeVolume(volume > 0 ? 0 : 80)}
                  className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/5">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="11,5 6,9 2,9 2,15 6,15 11,19" fill="rgba(255,255,255,0.25)"/>
                    {volume > 0 && <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>}
                    {volume > 40 && <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>}
                  </svg>
                </button>
                <input type="range" min="0" max="100" value={volume}
                  onChange={(e) => changeVolume(Number(e.target.value))}
                  className="mp-vol"
                  style={{ background: `linear-gradient(to right, rgba(168,85,247,0.5) ${volume}%, rgba(255,255,255,0.06) ${volume}%)` }} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
