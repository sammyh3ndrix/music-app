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

// ============================================================
// PERSISTENT PLAYER ENGINE — lives outside React, survives navigation
// ============================================================
let _ytReady = false;
let _player: any = null;
let _playerDiv: HTMLDivElement | null = null;
let _currentVideoId = "";
let _timer: any = null;
let _onStateUpdate: (() => void) | null = null;

function ensureYTAPI() {
  if (typeof window === "undefined") return;
  if ((window as any)._mpYTLoading) return;
  if ((window as any).YT?.Player) { _ytReady = true; return; }
  (window as any)._mpYTLoading = true;
  const tag = document.createElement("script");
  tag.src = "https://www.youtube.com/iframe_api";
  document.head.appendChild(tag);
  (window as any).onYouTubeIframeAPIReady = () => { _ytReady = true; (window as any)._mpYTLoading = false; };
}

function ensurePlayerDiv() {
  if (_playerDiv && document.body.contains(_playerDiv)) return _playerDiv;
  _playerDiv = document.createElement("div");
  _playerDiv.id = "mp-yt-host";
  _playerDiv.style.cssText = "position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;bottom:0;left:0;z-index:-1;";
  const inner = document.createElement("div");
  inner.id = "mp-yt-player";
  _playerDiv.appendChild(inner);
  document.body.appendChild(_playerDiv);
  return _playerDiv;
}

function showPlayerDiv(show: boolean) {
  if (!_playerDiv) return;
  if (show) {
    _playerDiv.style.cssText = "position:relative;width:100%;height:100%;overflow:hidden;z-index:1;";
  } else {
    _playerDiv.style.cssText = "position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;bottom:0;left:0;z-index:-1;";
  }
}

function loadVideo(videoId: string, onState: () => void) {
  _onStateUpdate = onState;
  if (_currentVideoId === videoId && _player) {
    try { _player.playVideo(); } catch {}
    return;
  }
  _currentVideoId = videoId;

  const build = () => {
    if (!_ytReady) { setTimeout(build, 200); return; }
    ensurePlayerDiv();
    // If player exists, just load new video
    if (_player && _player.loadVideoById) {
      try { _player.loadVideoById(videoId); return; } catch {}
    }
    // Rebuild player div
    const host = document.getElementById("mp-yt-host");
    if (host) {
      const old = document.getElementById("mp-yt-player");
      if (old) old.remove();
      const div = document.createElement("div");
      div.id = "mp-yt-player";
      host.appendChild(div);
    }
    _player = new (window as any).YT.Player("mp-yt-player", {
      videoId,
      height: "100%",
      width: "100%",
      playerVars: { autoplay: 1, controls: 0, rel: 0, playsinline: 1, disablekb: 1 },
      events: {
        onReady: () => { _onStateUpdate?.(); startTimer(); },
        onStateChange: () => { _onStateUpdate?.(); },
      },
    });
  };
  build();
}

function startTimer() {
  clearInterval(_timer);
  _timer = setInterval(() => { _onStateUpdate?.(); }, 500);
}

function getPlayerState() {
  if (!_player) return { playing: false, currentTime: 0, duration: 0, volume: 80 };
  try {
    return {
      playing: _player.getPlayerState?.() === 1,
      currentTime: _player.getCurrentTime?.() || 0,
      duration: _player.getDuration?.() || 0,
      volume: _player.getVolume?.() || 80,
    };
  } catch { return { playing: false, currentTime: 0, duration: 0, volume: 80 }; }
}

// Inject CSS
function injectCSS() {
  if (typeof document === "undefined" || document.getElementById("mp-css")) return;
  const s = document.createElement("style");
  s.id = "mp-css";
  s.textContent = `
    @keyframes mpPulse { 0%,100% { opacity: 0.5; } 50% { opacity: 1; } }
    .mp-bar::-webkit-slider-thumb { -webkit-appearance: none; width: 0; height: 0; }
    .mp-bar:hover::-webkit-slider-thumb { width: 12px; height: 12px; border-radius: 50%; background: #a855f7; border: 2px solid rgba(12,10,20,0.9); box-shadow: 0 0 6px rgba(168,85,247,0.5); }
    .mp-bar::-webkit-slider-runnable-track { height: 4px; border-radius: 2px; }
    .mp-bar { -webkit-appearance: none; appearance: none; background: transparent; cursor: pointer; }
    .mp-vol::-webkit-slider-thumb { -webkit-appearance: none; width: 10px; height: 10px; border-radius: 50%; background: #c084fc; cursor: pointer; }
    .mp-vol::-webkit-slider-runnable-track { height: 3px; border-radius: 2px; }
    .mp-vol { -webkit-appearance: none; appearance: none; background: transparent; width: 60px; cursor: pointer; }
  `;
  document.head.appendChild(s);
}

// ============================================================
// REACT COMPONENT — just UI, player engine is separate
// ============================================================
export default function MiniPlayer() {
  const [state, setState] = useState<MiniPlayerState | null>(null);
  const [mode, setMode] = useState<"audio" | "video">("audio");
  const [visible, setVisible] = useState(false);
  const [, forceUpdate] = useState(0);
  const [liked, setLiked] = useState(false);
  const [vol, setVol] = useState(80);
  const videoContainerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    injectCSS();
    ensureYTAPI();
  }, []);

  // Restore last played on mount
  useEffect(() => {
    const saved = loadState();
    if (saved) {
      setState(saved);
      setMode(saved.mode || loadMode());
      setVisible(true);
      loadVideo(saved.videoId, () => forceUpdate(n => n + 1));
    }
    const handler = (s: MiniPlayerState) => {
      setState(s);
      setMode(s.mode || loadMode());
      setVisible(true);
      loadVideo(s.videoId, () => forceUpdate(n => n + 1));
    };
    listeners.add(handler);
    return () => { listeners.delete(handler); };
  }, []);

  // Move player div into video container when in video mode
  useEffect(() => {
    if (mode === "video" && videoContainerRef.current && _playerDiv) {
      videoContainerRef.current.appendChild(_playerDiv);
      showPlayerDiv(true);
    } else {
      // Move back to body hidden
      if (_playerDiv && _playerDiv.parentElement !== document.body) {
        document.body.appendChild(_playerDiv);
      }
      showPlayerDiv(false);
    }
  }, [mode, visible]);

  const ps = getPlayerState();

  const togglePlay = () => {
    if (!_player) return;
    if (ps.playing) _player.pauseVideo(); else _player.playVideo();
    setTimeout(() => forceUpdate(n => n + 1), 100);
  };

  const seek = (pct: number) => {
    if (!_player || !ps.duration) return;
    _player.seekTo((pct / 100) * ps.duration, true);
  };

  const changeVolume = (v: number) => {
    setVol(v);
    if (_player) _player.setVolume(v);
  };

  const skip = (sec: number) => {
    if (!_player) return;
    _player.seekTo(Math.max(0, Math.min(ps.currentTime + sec, ps.duration)), true);
  };

  const toggleMode = () => {
    const next = mode === "audio" ? "video" : "audio";
    setMode(next);
    try { localStorage.setItem(MODE_KEY, next); } catch {}
    if (state) saveState({ ...state, mode: next });
  };

  const close = () => {
    setVisible(false);
    if (_player) try { _player.pauseVideo(); } catch {}
  };

  const fmt = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, "0")}`;
  const progress = ps.duration ? (ps.currentTime / ps.duration) * 100 : 0;

  if (!visible || !state?.videoId) return null;

  const isVideo = mode === "video";

  return (
    <div className="fixed bottom-0 left-0 right-0 z-[9999]">
      <div className="overflow-hidden" style={{
        background: "linear-gradient(180deg, rgba(18,14,30,0.98) 0%, rgba(10,8,20,0.99) 100%)",
        borderTop: "1px solid rgba(168,85,247,0.15)",
        boxShadow: "0 -4px 30px rgba(0,0,0,0.5)",
      }}>

        {/* Video container - only visible in video mode */}
        {isVideo && (
          <div ref={videoContainerRef} className="w-full" style={{ aspectRatio: "16/9", maxHeight: "40vh", background: "#000" }} />
        )}

        {/* Top accent line */}
        <div className="h-[2px] w-full" style={{
          background: ps.playing
            ? "linear-gradient(90deg, transparent, #a855f7, #3b82f6, #a855f7, transparent)"
            : "linear-gradient(90deg, transparent, rgba(168,85,247,0.3), transparent)",
        }} />

        {/* Controls bar */}
        <div className="flex items-center gap-3 px-4 py-2.5">
          {/* Artwork */}
          {state.artwork ? (
            <img src={state.artwork} alt="" className="w-12 h-12 rounded-lg shadow-lg shrink-0" />
          ) : (
            <div className="w-12 h-12 rounded-lg shrink-0 flex items-center justify-center" style={{ background: "rgba(168,85,247,0.1)" }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
            </div>
          )}

          {/* Track info */}
          <div className="min-w-0 w-[160px] shrink-0">
            <p className="text-[13px] font-bold truncate leading-tight">{state.title}</p>
            <p className="text-[10px] truncate" style={{ color: "rgba(255,255,255,0.35)" }}>{state.artist}</p>
          </div>

          {/* Playback controls */}
          <div className="flex items-center gap-0.5 shrink-0">
            <button onClick={() => skip(-10)} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5 active:scale-90 transition-all">
              <svg width="14" height="14" viewBox="0 0 24 24"><polygon points="11,19 2,12 11,5" fill="rgba(255,255,255,0.5)"/><polygon points="22,19 13,12 22,5" fill="rgba(255,255,255,0.3)"/></svg>
            </button>
            <button onClick={togglePlay}
              className="w-10 h-10 rounded-xl flex items-center justify-center transition-all hover:scale-105 active:scale-95"
              style={{ background: "rgba(168,85,247,0.2)", border: "1px solid rgba(168,85,247,0.3)" }}>
              {ps.playing ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="#c084fc"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="#c084fc"><polygon points="6,3 20,12 6,21"/></svg>
              )}
            </button>
            <button onClick={() => skip(10)} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5 active:scale-90 transition-all">
              <svg width="14" height="14" viewBox="0 0 24 24"><polygon points="13,19 22,12 13,5" fill="rgba(255,255,255,0.5)"/><polygon points="2,19 11,12 2,5" fill="rgba(255,255,255,0.3)"/></svg>
            </button>
          </div>

          {/* Progress bar */}
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span className="text-[9px] font-mono shrink-0 w-[30px]" style={{ color: "rgba(255,255,255,0.3)" }}>{fmt(ps.currentTime)}</span>
            <div className="flex-1 relative h-[12px] flex items-center">
              <div className="w-full h-1 rounded-full" style={{ background: "rgba(255,255,255,0.06)" }}>
                <div className="h-full rounded-full" style={{ width: `${progress}%`, background: "linear-gradient(90deg, #a855f7, #7c3aed)", transition: "width 0.3s linear" }} />
              </div>
              <input type="range" min="0" max="100" value={progress} onChange={(e) => seek(Number(e.target.value))}
                className="mp-bar absolute inset-0 w-full cursor-pointer" style={{ height: "12px" }} />
            </div>
            <span className="text-[9px] font-mono shrink-0 w-[30px] text-right" style={{ color: "rgba(255,255,255,0.3)" }}>{fmt(ps.duration)}</span>
          </div>

          {/* Volume */}
          <div className="flex items-center gap-1 shrink-0">
            <button onClick={() => changeVolume(vol > 0 ? 0 : 80)} className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/5">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2" strokeLinecap="round">
                <polygon points="11,5 6,9 2,9 2,15 6,15 11,19" fill="rgba(255,255,255,0.2)"/>
                {vol > 0 && <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>}
                {vol > 40 && <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>}
              </svg>
            </button>
            <input type="range" min="0" max="100" value={vol} onChange={(e) => changeVolume(Number(e.target.value))}
              className="mp-vol" style={{ background: `linear-gradient(to right, rgba(168,85,247,0.5) ${vol}%, rgba(255,255,255,0.06) ${vol}%)` }} />
          </div>

          {/* Right actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Playing indicator */}
            {ps.playing && (
              <div className="flex items-end gap-[2px] h-3 mr-1">
                {[0,1,2].map(i => (
                  <div key={i} className="w-[2px] rounded-full" style={{
                    background: "#a855f7", height: `${40 + i * 20}%`,
                    animation: `mpPulse ${0.4 + i * 0.15}s ease-in-out infinite`, animationDelay: `${i * 0.1}s`,
                  }} />
                ))}
              </div>
            )}

            {/* Audio | Video */}
            <div className="flex rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)" }}>
              <button onClick={() => isVideo && toggleMode()} className="px-2.5 py-1 text-[9px] font-bold transition-all"
                style={{ background: !isVideo ? "rgba(168,85,247,0.25)" : "transparent", color: !isVideo ? "#c084fc" : "rgba(255,255,255,0.25)" }}>Audio</button>
              <button onClick={() => !isVideo && toggleMode()} className="px-2.5 py-1 text-[9px] font-bold transition-all"
                style={{ background: isVideo ? "rgba(168,85,247,0.25)" : "transparent", color: isVideo ? "#c084fc" : "rgba(255,255,255,0.25)" }}>Video</button>
            </div>

            {/* Like */}
            <button onClick={() => setLiked(!liked)} className="w-7 h-7 rounded-lg flex items-center justify-center hover:scale-110 active:scale-90 transition-all"
              style={{ background: liked ? "rgba(239,68,68,0.1)" : "transparent" }}>
              <span style={{ fontSize: "12px" }}>{liked ? "❤️" : "🤍"}</span>
            </button>

            {/* Analyze */}
            <button onClick={() => router.push(`/search?q=${encodeURIComponent(`analyze ${state.title} by ${state.artist}`)}`)}
              className="w-7 h-7 rounded-lg flex items-center justify-center hover:scale-110 active:scale-90 transition-all"
              style={{ background: "rgba(168,85,247,0.06)" }} title="AI Analyze">
              <span style={{ fontSize: "11px" }}>🧠</span>
            </button>

            {/* Close */}
            <button onClick={close} className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/10 transition-all" title="Close">
              <svg width="10" height="10" viewBox="0 0 10 10" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5">
                <line x1="1" y1="1" x2="9" y2="9"/><line x1="9" y1="1" x2="1" y2="9"/>
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
