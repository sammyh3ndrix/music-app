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

export interface QueueItem {
  videoId?: string;
  title: string;
  artist: string;
  artwork?: string;
  source?: "album" | "similar" | "user" | "auto";
}

const STORAGE_KEY = "mini-player-state";
const MODE_KEY = "yt-player-mode";
const QUEUE_KEY = "mp-queue";

function loadState(): MiniPlayerState | null {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch { return null; }
}
function saveState(s: MiniPlayerState) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...s, timestamp: Date.now() })); } catch {}
}
function loadMode(): "audio" | "video" {
  try { return (localStorage.getItem(MODE_KEY) as any) || "audio"; } catch { return "audio"; }
}

// ── QUEUE STATE (module-level, persists across re-renders) ──
let _queue: QueueItem[] = [];
let _history: QueueItem[] = [];
let _queueListeners = new Set<() => void>();

function _loadQueue() { try { _queue = JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]"); } catch { _queue = []; } }
function _saveQueue() { try { localStorage.setItem(QUEUE_KEY, JSON.stringify(_queue)); } catch {} _queueListeners.forEach(fn => fn()); }

// Initialize queue from storage
if (typeof window !== "undefined") _loadQueue();

export function getQueue(): QueueItem[] { return [..._queue]; }
export function addToQueue(item: QueueItem) { _queue.push(item); _saveQueue(); }
export function addManyToQueue(items: QueueItem[]) { _queue.push(...items); _saveQueue(); }
export function removeFromQueue(index: number) { _queue.splice(index, 1); _saveQueue(); }
export function clearQueue() { _queue = []; _saveQueue(); }
export function moveInQueue(from: number, to: number) {
  const [item] = _queue.splice(from, 1);
  _queue.splice(to, 0, item);
  _saveQueue();
}

// ── PLAY + QUEUE INTEGRATION ──
const listeners = new Set<(s: MiniPlayerState) => void>();
let _onTrackEnd: (() => void) | null = null;

export function playInMiniPlayer(videoId: string, title: string, artist: string, artwork?: string) {
  // Push current track to history before switching
  const prev = loadState();
  if (prev?.videoId && prev.videoId !== videoId) {
    _history.push({ videoId: prev.videoId, title: prev.title, artist: prev.artist, artwork: prev.artwork, source: "auto" });
    if (_history.length > 50) _history.shift(); // cap history
  }
  const state: MiniPlayerState = { videoId, title, artist, artwork, mode: loadMode() };
  saveState(state);
  listeners.forEach(fn => fn(state));
}

// Play a track and queue similar songs after it
export function playTrackAndQueueSimilar(videoId: string, title: string, artist: string, artwork?: string) {
  playInMiniPlayer(videoId, title, artist, artwork);
  // Fetch similar and add to queue (async, fire-and-forget)
  _fetchAndQueueSimilar(title, artist);
}

// Play album: queue all tracks in order, play the first one
export function playAlbumAndQueue(tracks: QueueItem[], albumName?: string, albumArtist?: string) {
  if (tracks.length === 0) return;
  const first = tracks[0];
  // Clear existing queue, add album tracks (skip first since we play it)
  clearQueue();
  tracks.slice(1).forEach(t => addToQueue({ ...t, source: "album" }));
  // After album ends, queue similar (we mark the end with a special item)
  if (albumName && albumArtist) {
    addToQueue({ title: `__FETCH_SIMILAR__${albumName}`, artist: albumArtist, source: "auto" });
  }
  if (first.videoId) {
    playInMiniPlayer(first.videoId, first.title, first.artist, first.artwork);
  } else {
    // Need to search YouTube for the first track
    _searchAndPlay(first.title, first.artist, first.artwork);
  }
}

async function _fetchAndQueueSimilar(title: string, artist: string) {
  try {
    const token = localStorage.getItem("token") || "";
    const res = await fetch(`/api/ask?q=${encodeURIComponent(`songs like ${title} by ${artist}`)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json();
    const tracks = data?.spotify_results || data?.results || data?.tracks || [];
    const items: QueueItem[] = tracks.slice(0, 10).map((t: any) => ({
      title: t.name || t.title || "",
      artist: t.artists?.map((a: any) => a.name).join(", ") || t.artist || "",
      artwork: t.album?.images?.[0]?.url || t.image || "",
      source: "similar" as const,
    }));
    if (items.length > 0) addManyToQueue(items);
  } catch {}
}

async function _searchAndPlay(title: string, artist: string, artwork?: string) {
  const queries = [
    `${title} ${artist}`,
    `${title} ${artist} official audio`,
    `${title} ${artist} official music video`,
    `${title} ${artist} lyrics`,
  ];
  for (const q of queries) {
    try {
      const token = localStorage.getItem("token") || "";
      const res = await fetch(`/api/youtube/search_preview?q=${encodeURIComponent(q)}&limit=1`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      const vid = data?.items?.[0]?.video_id;
      if (vid) {
        playInMiniPlayer(vid, title, artist, artwork || data?.items?.[0]?.thumbnail);
        return;
      }
    } catch {}
  }
}

// ── PERSISTENT PLAYER ENGINE (outside React) ──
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
    _playerDiv.style.cssText = "position:fixed;left:0;right:0;bottom:100px;z-index:9998;background:#000;aspect-ratio:16/9;max-height:40vh;overflow:hidden;border-top:1px solid rgba(168,85,247,0.15);";
  } else {
    _playerDiv.style.cssText = "position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;bottom:0;left:0;z-index:-1;";
  }
}

async function _playNextInQueue() {
  if (_queue.length === 0) {
    // Queue empty - auto-fetch similar songs based on what just played
    const lastState = loadState();
    if (lastState?.title && lastState?.artist) {
      await _fetchAndQueueSimilar(lastState.title, lastState.artist);
      if (_queue.length > 0) return _playNextInQueue();
    }
    return;
  }
  const next = _queue.shift()!;
  _saveQueue();
  
  // Check for special "fetch similar" marker
  if (next.title.startsWith("__FETCH_SIMILAR__")) {
    const albumName = next.title.replace("__FETCH_SIMILAR__", "");
    await _fetchAndQueueSimilar(albumName, next.artist);
    // Now play the next actual track
    return _playNextInQueue();
  }
  
  if (next.videoId) {
    playInMiniPlayer(next.videoId, next.title, next.artist, next.artwork);
  } else {
    await _searchAndPlay(next.title, next.artist, next.artwork);
  }
}

function loadVideo(videoId: string, onState: () => void, restore = false) {
  _onStateUpdate = onState;
  if (_currentVideoId === videoId && _player) {
    if (!restore) { try { _player.playVideo(); } catch {} }
    return;
  }
  _currentVideoId = videoId;
  const build = () => {
    if (!_ytReady) { setTimeout(build, 200); return; }
    ensurePlayerDiv();
    if (_player && _player.loadVideoById) { try { _player.loadVideoById(videoId); return; } catch {} }
    const host = document.getElementById("mp-yt-host");
    if (host) { const old = document.getElementById("mp-yt-player"); if (old) old.remove(); const d = document.createElement("div"); d.id = "mp-yt-player"; host.appendChild(d); }
    _player = new (window as any).YT.Player("mp-yt-player", {
      videoId, height: "100%", width: "100%",
      playerVars: { autoplay: 1, controls: 0, rel: 0, playsinline: 1, disablekb: 1 },
      events: {
        onReady: (e: any) => {
          try {
            const pos = JSON.parse(localStorage.getItem("mp-playback-pos") || "{}");
            if (pos.videoId === videoId && pos.time > 2) {
              e.target.seekTo(pos.time, true);
              if (!pos.playing) { setTimeout(() => { try { e.target.pauseVideo(); } catch {} }, 300); }
            }
          } catch {}
          _onStateUpdate?.();
          startTimer();
        },
        onStateChange: (e: any) => {
          _onStateUpdate?.();
          // YT.PlayerState.ENDED === 0
          if (e.data === 0) {
            _playNextInQueue();
          }
        },
      },
    });
  };
  build();
}

function startTimer() {
  clearInterval(_timer);
  _timer = setInterval(() => {
    _onStateUpdate?.();
    if (_player?.getCurrentTime) {
      try {
        const pos = { time: _player.getCurrentTime(), playing: _player.getPlayerState?.() === 1, videoId: _currentVideoId };
        localStorage.setItem("mp-playback-pos", JSON.stringify(pos));
      } catch {}
    }
  }, 500);
}

function getPlayerState() {
  if (!_player) return { playing: false, currentTime: 0, duration: 0, volume: 80 };
  try {
    return { playing: _player.getPlayerState?.() === 1, currentTime: _player.getCurrentTime?.() || 0, duration: _player.getDuration?.() || 0, volume: _player.getVolume?.() || 80 };
  } catch { return { playing: false, currentTime: 0, duration: 0, volume: 80 }; }
}

function injectCSS() {
  if (typeof document === "undefined" || document.getElementById("mp-css")) return;
  const s = document.createElement("style");
  s.id = "mp-css";
  s.textContent = `
    @keyframes mpPulse { 0%,100% { opacity:0.5 } 50% { opacity:1 } }
    .mp-bar::-webkit-slider-thumb { -webkit-appearance:none; width:0; height:0; }
    .mp-bar:hover::-webkit-slider-thumb { width:12px; height:12px; border-radius:50%; background:#a855f7; border:2px solid #0a0814; box-shadow:0 0 8px rgba(168,85,247,0.6); }
    .mp-bar { -webkit-appearance:none; appearance:none; background:transparent; cursor:pointer; }
    .mp-vol::-webkit-slider-thumb { -webkit-appearance:none; width:10px; height:10px; border-radius:50%; background:#c084fc; cursor:pointer; }
    .mp-vol { -webkit-appearance:none; appearance:none; background:transparent; width:90px; cursor:pointer; }
    .queue-slide-enter { transform: translateX(100%); }
    .queue-slide-active { transform: translateX(0); transition: transform 300ms ease-out; }
  `;
  document.head.appendChild(s);
}

// ── REACT COMPONENT ──
export default function MiniPlayer() {
  const [state, setState] = useState<MiniPlayerState | null>(null);
  const [mode, setMode] = useState<"audio" | "video">("audio");
  const [visible, setVisible] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [showQueue, setShowQueue] = useState(false);
  const [queueVersion, setQueueVersion] = useState(0);
  const [, forceUpdate] = useState(0);
  const [liked, setLiked] = useState(false);
  const [vol, setVol] = useState(80);
  const router = useRouter();

  useEffect(() => { injectCSS(); ensureYTAPI(); }, []);

  // Listen for queue changes
  useEffect(() => {
    const handler = () => setQueueVersion(v => v + 1);
    _queueListeners.add(handler);
    return () => { _queueListeners.delete(handler); };
  }, []);

  useEffect(() => {
    const saved = loadState();
    if (saved) {
      setState(saved);
      setMode(saved.mode || loadMode());
      setVisible(true);
      if (_currentVideoId !== saved.videoId) {
        loadVideo(saved.videoId, () => forceUpdate(n => n + 1), true);
      } else {
        _onStateUpdate = () => forceUpdate(n => n + 1);
        startTimer();
      }
    }
    const handler = (s: MiniPlayerState) => { setState(s); setMode(s.mode || loadMode()); setVisible(true); setCollapsed(false); loadVideo(s.videoId, () => forceUpdate(n => n + 1)); };
    listeners.add(handler);
    return () => { listeners.delete(handler); };
  }, []);

  useEffect(() => {
    if (!_playerDiv) return;
    if (!collapsed && mode === "video") showPlayerDiv(true);
    else showPlayerDiv(false);
  }, [mode, visible, collapsed]);

  const ps = getPlayerState();
  const queue = getQueue();

  const togglePlay = () => { if (!_player) return; if (ps.playing) _player.pauseVideo(); else _player.playVideo(); setTimeout(() => forceUpdate(n => n + 1), 100); };
  const seek = (pct: number) => { if (_player && ps.duration) _player.seekTo((pct / 100) * ps.duration, true); };
  const changeVolume = (v: number) => { setVol(v); if (_player) _player.setVolume(v); };
  const skipNext = async () => {
    console.log("[MiniPlayer] Skip next. Queue length:", _queue.length);
    if (_queue.length === 0) {
      const cur = loadState();
      if (cur?.title && cur?.artist) {
        console.log("[MiniPlayer] Queue empty, fetching similar to:", cur.title);
        await _fetchAndQueueSimilar(cur.title, cur.artist);
        console.log("[MiniPlayer] After fetch, queue length:", _queue.length);
      }
    }
    await _playNextInQueue();
  };
  const skipPrev = () => {
    if (ps.currentTime > 3) { if (_player) _player.seekTo(0, true); return; }
    if (_history.length > 0) {
      const prev = _history.pop()!;
      // Push current track to front of queue so we can skip forward again
      const cur = loadState();
      if (cur?.videoId) _queue.unshift({ videoId: cur.videoId, title: cur.title, artist: cur.artist, artwork: cur.artwork, source: "auto" });
      _saveQueue();
      if (prev.videoId) playInMiniPlayer(prev.videoId, prev.title, prev.artist, prev.artwork);
      else _searchAndPlay(prev.title, prev.artist, prev.artwork);
    } else { if (_player) _player.seekTo(0, true); }
  };
  const toggleMode = () => { const n = mode === "audio" ? "video" : "audio"; setMode(n); try { localStorage.setItem(MODE_KEY, n); } catch {} if (state) saveState({ ...state, mode: n }); };
  const close = () => { setVisible(false); if (_player) try { _player.pauseVideo(); } catch {} };
  const fmt = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, "0")}`;
  const progress = ps.duration ? (ps.currentTime / ps.duration) * 100 : 0;

  const hasToken = typeof window !== "undefined" && !!localStorage.getItem("token");
  if (!hasToken) return null;
  if (!visible || !state?.videoId) return null;

  const isVideo = mode === "video";

  // ── QUEUE PANEL ──
  const QueuePanel = () => (
    <div className="fixed right-0 top-0 bottom-[100px] z-[9998] w-[360px] flex flex-col"
      style={{ background: "rgba(12,10,22,0.98)", borderLeft: "1px solid rgba(168,85,247,0.1)", backdropFilter: "blur(20px)", boxShadow: "-4px 0 30px rgba(0,0,0,0.5)" }}>
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        <h3 className="text-lg font-bold">Queue</h3>
        <div className="flex items-center gap-2">
          {queue.length > 0 && (
            <button onClick={() => { clearQueue(); setQueueVersion(v => v + 1); }}
              className="text-xs font-bold px-3 py-1.5 rounded-lg transition-all hover:bg-white/5"
              style={{ color: "rgba(255,255,255,0.4)" }}>Clear</button>
          )}
          <button onClick={() => setShowQueue(false)} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5">
            <svg width="14" height="14" viewBox="0 0 10 10" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5"><line x1="1" y1="1" x2="9" y2="9"/><line x1="9" y1="1" x2="1" y2="9"/></svg>
          </button>
        </div>
      </div>

      {/* Now Playing */}
      <div className="px-5 py-3" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        <p className="text-[10px] font-bold tracking-widest mb-2" style={{ color: "rgba(168,85,247,0.6)" }}>NOW PLAYING</p>
        <div className="flex items-center gap-3">
          {state.artwork ? <img src={state.artwork} alt="" className="w-12 h-12 rounded-lg" /> :
            <div className="w-12 h-12 rounded-lg flex items-center justify-center" style={{ background: "rgba(168,85,247,0.1)" }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="#a855f7"><polygon points="7,3 21,12 7,21"/></svg>
            </div>}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold truncate">{state.title}</p>
            <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{state.artist}</p>
          </div>
          {ps.playing && (
            <div className="flex items-end gap-[2px] h-4">
              {[0,1,2].map(i => (
                <div key={i} className="w-[2px] rounded-full" style={{ background: "#a855f7", height: `${40+i*20}%`, animation: `mpPulse ${0.4+i*0.15}s ease-in-out infinite` }} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Queue list */}
      <div className="flex-1 overflow-y-auto px-3 py-2" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(168,85,247,0.3) transparent" }}>
        {queue.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-6">
            <div className="w-16 h-16 rounded-full flex items-center justify-center mb-4" style={{ background: "rgba(168,85,247,0.08)" }}>
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="rgba(168,85,247,0.4)" strokeWidth="1.5"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
            </div>
            <p className="text-sm font-bold mb-1" style={{ color: "rgba(255,255,255,0.5)" }}>Your queue is empty</p>
            <p className="text-xs" style={{ color: "rgba(255,255,255,0.25)" }}>Play a song and we'll queue up similar tracks, or add songs manually</p>
          </div>
        ) : (
          <>
            <p className="text-[10px] font-bold tracking-widest px-2 mb-2 mt-1" style={{ color: "rgba(255,255,255,0.3)" }}>NEXT UP &middot; {queue.length} {queue.length === 1 ? "track" : "tracks"}</p>
            {queue.filter(q => !q.title.startsWith("__FETCH")).map((item, i) => (
              <div key={`${item.title}-${i}`}
                draggable
                onDragStart={(e) => { e.dataTransfer.setData("text/plain", String(i)); e.dataTransfer.effectAllowed = "move"; (e.target as HTMLElement).style.opacity = "0.4"; }}
                onDragEnd={(e) => { (e.target as HTMLElement).style.opacity = "1"; }}
                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; (e.currentTarget as HTMLElement).style.borderTop = "2px solid #a855f7"; }}
                onDragLeave={(e) => { (e.currentTarget as HTMLElement).style.borderTop = "none"; }}
                onDrop={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).style.borderTop = "none"; const from = parseInt(e.dataTransfer.getData("text/plain")); if (!isNaN(from) && from !== i) { moveInQueue(from, i); setQueueVersion(v => v + 1); } }}
                className="flex items-center gap-3 px-2 py-2 rounded-lg group cursor-grab active:cursor-grabbing transition-all hover:bg-white/[0.04]"
                onClick={() => {
                  // Play this track, remove it and everything before it from queue
                  const realIndex = _queue.findIndex(q => q === item);
                  if (realIndex >= 0) {
                    _queue.splice(0, realIndex + 1);
                    _saveQueue();
                  }
                  if (item.videoId) playInMiniPlayer(item.videoId, item.title, item.artist, item.artwork);
                  else _searchAndPlay(item.title, item.artist, item.artwork);
                }}>
                <div className="flex items-center gap-1 shrink-0">
                  <svg className="opacity-0 group-hover:opacity-100 transition-all cursor-grab" width="10" height="10" viewBox="0 0 10 16" fill="rgba(255,255,255,0.25)"><circle cx="3" cy="2" r="1.2"/><circle cx="7" cy="2" r="1.2"/><circle cx="3" cy="6" r="1.2"/><circle cx="7" cy="6" r="1.2"/><circle cx="3" cy="10" r="1.2"/><circle cx="7" cy="10" r="1.2"/></svg>
                  <span className="text-xs font-mono w-5 text-right" style={{ color: "rgba(255,255,255,0.25)" }}>{i + 1}</span>
                </div>
                {item.artwork ? <img src={item.artwork} alt="" className="w-10 h-10 rounded-lg shrink-0" /> :
                  <div className="w-10 h-10 rounded-lg shrink-0 flex items-center justify-center" style={{ background: "rgba(255,255,255,0.04)" }}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="rgba(255,255,255,0.2)"><polygon points="7,3 21,12 7,21"/></svg>
                  </div>}
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-semibold truncate">{item.title}</p>
                  <p className="text-[11px] truncate" style={{ color: "rgba(255,255,255,0.35)" }}>{item.artist}</p>
                </div>
                {item.source && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0" style={{
                    background: item.source === "album" ? "rgba(59,130,246,0.1)" : item.source === "similar" ? "rgba(34,197,94,0.1)" : "rgba(168,85,247,0.1)",
                    color: item.source === "album" ? "#60a5fa" : item.source === "similar" ? "#22c55e" : "#a855f7",
                  }}>{item.source === "album" ? "Album" : item.source === "similar" ? "Similar" : "Added"}</span>
                )}
                <button onClick={(e) => { e.stopPropagation(); removeFromQueue(i); setQueueVersion(v => v + 1); }}
                  className="w-6 h-6 rounded flex items-center justify-center opacity-0 group-hover:opacity-100 hover:bg-white/10 transition-all shrink-0">
                  <svg width="10" height="10" viewBox="0 0 10 10" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5"><line x1="1" y1="1" x2="9" y2="9"/><line x1="9" y1="1" x2="1" y2="9"/></svg>
                </button>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );

  // ── COLLAPSED ──
  if (collapsed) {
    return (
      <>
        {showQueue && <QueuePanel />}
        <div className="fixed bottom-0 left-0 right-0 z-[9999]">
          <div style={{ background: "rgba(10,8,20,0.99)", borderTop: "1px solid rgba(168,85,247,0.1)" }}>
            <div className="h-[3px] w-full" style={{ background: "rgba(255,255,255,0.04)" }}>
              <div style={{ width: `${progress}%`, height: "100%", background: "#a855f7", transition: "width 0.3s linear" }} />
            </div>
            <div className="flex items-center gap-4 px-5 h-[80px]">
              {state.artwork ? <img src={state.artwork} alt="" className="w-14 h-14 rounded-lg" /> :
                <div className="w-14 h-14 rounded-lg flex items-center justify-center" style={{ background: "rgba(168,85,247,0.1)" }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
                </div>}
              <div className="flex-1 min-w-0">
                <p className="text-[16px] font-semibold truncate">{state.title}</p>
                <p className="text-[13px] truncate" style={{ color: "rgba(255,255,255,0.35)" }}>{state.artist}</p>
              </div>
              <button onClick={skipPrev} className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 active:scale-90 transition-all">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="rgba(255,255,255,0.6)"><polygon points="11,19 2,12 11,5"/><polygon points="22,19 13,12 22,5"/></svg>
              </button>
              <button onClick={togglePlay} className="w-12 h-12 rounded-full flex items-center justify-center hover:scale-105 active:scale-95 transition-all"
                style={{ background: "rgba(255,255,255,0.1)" }}>
                {ps.playing ? <svg width="14" height="14" viewBox="0 0 24 24" fill="white"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
                  : <svg width="14" height="14" viewBox="0 0 24 24" fill="white"><polygon points="7,3 21,12 7,21"/></svg>}
              </button>
              <button onClick={skipNext} className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 active:scale-90 transition-all">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="rgba(255,255,255,0.6)"><polygon points="13,19 22,12 13,5"/><polygon points="2,19 11,12 2,5"/></svg>
              </button>
              {/* Queue button */}
              <button onClick={() => setShowQueue(!showQueue)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5 transition-all relative"
                style={{ color: showQueue ? "#a855f7" : "rgba(255,255,255,0.35)" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
                {queue.length > 0 && <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center" style={{ background: "#a855f7", color: "white" }}>{queue.length > 9 ? "9+" : queue.length}</span>}
              </button>
              <button onClick={() => setCollapsed(false)} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5 transition-all">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2.5" strokeLinecap="round"><polyline points="6,15 12,9 18,15"/></svg>
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  // ── EXPANDED ──
  return (
    <>
      {showQueue && <QueuePanel />}
      <div className="fixed bottom-0 left-0 right-0 z-[9999]">
        <div style={{
          background: "linear-gradient(180deg, rgba(18,14,30,0.99) 0%, rgba(10,8,20,1) 100%)",
          borderTop: "1px solid rgba(168,85,247,0.12)",
          boxShadow: "0 -4px 40px rgba(0,0,0,0.6)",
        }}>
          {isVideo && <div className="w-full" style={{ aspectRatio: "16/9", maxHeight: "40vh", background: "#000" }} />}

          {/* Progress bar */}
          <div className="relative group" style={{ height: "4px" }}>
            <div className="absolute inset-0" style={{ background: "rgba(255,255,255,0.06)" }}>
              <div style={{ width: `${progress}%`, height: "100%", background: "linear-gradient(90deg, #a855f7, #7c3aed)", transition: "width 0.3s linear" }} />
            </div>
            <input type="range" min="0" max="100" value={progress} onChange={(e) => seek(Number(e.target.value))}
              className="mp-bar absolute inset-0 w-full opacity-0 group-hover:opacity-100" style={{ height: "12px", marginTop: "-4px", cursor: "pointer" }} />
          </div>

          {/* Main bar */}
          <div className="flex items-center h-[100px] px-6">
            {/* LEFT: Track info */}
            <div className="flex items-center gap-3 w-[30%] min-w-0">
              {state.artwork ? <img src={state.artwork} alt="" className="w-[72px] h-[72px] rounded-lg shadow-lg shrink-0" /> :
                <div className="w-[72px] h-[72px] rounded-lg shrink-0 flex items-center justify-center" style={{ background: "rgba(168,85,247,0.08)" }}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
                </div>}
              <div className="min-w-0">
                <p className="text-[18px] font-bold truncate leading-tight hover:underline cursor-pointer"
                  onClick={() => router.push(`/search?q=${encodeURIComponent(`${state.artist} albums`)}`)}>
                  {state.title}
                </p>
                <p className="text-[14px] truncate hover:underline cursor-pointer" style={{ color: "rgba(255,255,255,0.4)" }}
                  onClick={() => { if ((window as any).__openArtistProfile) { (window as any).__openArtistProfile(undefined, state.artist); } else { router.push(`/search?q=${encodeURIComponent(`artist profile ${state.artist}`)}`); } }}>
                  {state.artist}
                </p>
              </div>
              <button onClick={() => setLiked(!liked)} className="shrink-0 ml-1 hover:scale-110 active:scale-90 transition-all">
                {liked ? <svg width="22" height="22" viewBox="0 0 24 24" fill="#a855f7"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                  : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>}
              </button>
            </div>

            {/* CENTER: Controls */}
            <div className="flex-1 flex flex-col items-center justify-center gap-1">
              <div className="flex items-center gap-2">
                <button className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/5 transition-all">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" strokeLinecap="round"><polyline points="16,3 21,3 21,8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21,16 21,21 16,21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>
                </button>
                <button onClick={skipPrev} className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/5 active:scale-90 transition-all">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="rgba(255,255,255,0.7)"><polygon points="11,19 2,12 11,5"/><polygon points="22,19 13,12 22,5"/></svg>
                </button>
                <button onClick={togglePlay} className="w-12 h-12 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95" style={{ background: "white" }}>
                  {ps.playing ? <svg width="20" height="20" viewBox="0 0 24 24" fill="#0a0814"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
                    : <svg width="20" height="20" viewBox="0 0 24 24" fill="#0a0814"><polygon points="7,3 21,12 7,21"/></svg>}
                </button>
                <button onClick={skipNext} className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/5 active:scale-90 transition-all">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="rgba(255,255,255,0.7)"><polygon points="13,19 22,12 13,5"/><polygon points="2,19 11,12 2,5"/></svg>
                </button>
                <button className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/5 transition-all">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" strokeLinecap="round"><polyline points="17,1 21,5 17,9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7,23 3,19 7,15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
                </button>
              </div>
              <div className="flex items-center gap-2 w-full max-w-[500px]">
                <span className="text-[13px] font-mono w-[42px] text-right" style={{ color: "rgba(255,255,255,0.4)" }}>{fmt(ps.currentTime)}</span>
                <div className="flex-1 relative h-[14px] flex items-center group">
                  <div className="w-full h-1.5 rounded-full group-hover:h-2 transition-all" style={{ background: "rgba(255,255,255,0.1)" }}>
                    <div className="h-full rounded-full" style={{ width: `${progress}%`, background: ps.playing ? "#a855f7" : "rgba(255,255,255,0.5)", transition: "width 0.3s linear" }} />
                  </div>
                  <input type="range" min="0" max="100" value={progress} onChange={(e) => seek(Number(e.target.value))}
                    className="mp-bar absolute inset-0 w-full cursor-pointer" style={{ height: "14px" }} />
                </div>
                <span className="text-[13px] font-mono w-[42px]" style={{ color: "rgba(255,255,255,0.4)" }}>{fmt(ps.duration)}</span>
              </div>
            </div>

            {/* RIGHT: Volume + extras */}
            <div className="flex items-center justify-end gap-1.5 w-[30%]">
              {ps.playing && (
                <div className="flex items-end gap-[3px] h-5 mr-2">
                  {[0,1,2].map(i => (
                    <div key={i} className="w-[3px] rounded-full" style={{ background: "#a855f7", height: `${40+i*20}%`, animation: `mpPulse ${0.4+i*0.15}s ease-in-out infinite`, animationDelay: `${i*0.1}s` }} />
                  ))}
                </div>
              )}
              <button onClick={() => router.push(`/search?q=${encodeURIComponent(`analyze ${state.title} by ${state.artist}`)}`)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5 transition-all" title="AI Analyze">
                <span style={{ fontSize: "18px" }}>&#129504;</span>
              </button>

              {/* Queue button */}
              <button onClick={() => setShowQueue(!showQueue)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5 transition-all relative"
                style={{ color: showQueue ? "#a855f7" : "rgba(255,255,255,0.35)" }}
                title={`Queue (${queue.length})`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
                {queue.length > 0 && <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center" style={{ background: "#a855f7", color: "white" }}>{queue.length > 9 ? "9+" : queue.length}</span>}
              </button>

              <div className="flex rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)" }}>
                <button onClick={() => isVideo && toggleMode()} className="px-2.5 py-1 text-[11px] font-bold transition-all"
                  style={{ background: !isVideo ? "rgba(168,85,247,0.25)" : "transparent", color: !isVideo ? "#c084fc" : "rgba(255,255,255,0.2)" }}>Audio</button>
                <button onClick={() => !isVideo && toggleMode()} className="px-2.5 py-1 text-[11px] font-bold transition-all"
                  style={{ background: isVideo ? "rgba(168,85,247,0.25)" : "transparent", color: isVideo ? "#c084fc" : "rgba(255,255,255,0.2)" }}>Video</button>
              </div>

              <div className="flex items-center gap-1">
                <button onClick={() => changeVolume(vol > 0 ? 0 : 80)} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" strokeLinecap="round">
                    <polygon points="11,5 6,9 2,9 2,15 6,15 11,19" fill="rgba(255,255,255,0.2)"/>
                    {vol > 0 && <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>}
                    {vol > 40 && <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>}
                  </svg>
                </button>
                <input type="range" min="0" max="100" value={vol} onChange={(e) => changeVolume(Number(e.target.value))}
                  className="mp-vol" style={{ background: `linear-gradient(to right, rgba(168,85,247,0.5) ${vol}%, rgba(255,255,255,0.08) ${vol}%)` }} />
              </div>

              <button onClick={() => setCollapsed(true)} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5 transition-all" title="Collapse">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2.5" strokeLinecap="round"><polyline points="6,9 12,15 18,9"/></svg>
              </button>
              <button onClick={close} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5 transition-all" title="Close">
                <svg width="10" height="10" viewBox="0 0 10 10" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5"><line x1="1" y1="1" x2="9" y2="9"/><line x1="9" y1="1" x2="1" y2="9"/></svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
