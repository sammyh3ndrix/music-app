"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import QueuePanelComponent from "./QueuePanel";
import StashPanelComponent from "./StashPanel";

interface MiniPlayerState {
  videoId: string;
  title: string;
  artist: string;
  artwork?: string;
  album?: string;
  albumId?: string;
  spotify_id?: string;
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
const AUTO_KEY = "mp-auto-station";
const AUTO_REFILL_WHEN_BELOW = 70;
const AUTO_REFILL_TARGET_ADD = 60;
const AUTO_POOL_CAP = 120;
const TRACK_LIKES_KEY = "vault_pulse_likes_v1";

function loadState(): MiniPlayerState | null {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch { return null; }
}
function saveState(s: MiniPlayerState) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...s, timestamp: Date.now() })); } catch {}
}
function loadMode(): "audio" | "video" {
  try { return (localStorage.getItem(MODE_KEY) as any) || "audio"; } catch { return "audio"; }
}
function _trackKey(t: any) {
  return String(t?.id || t?.spotify_id || `${t?.title || t?.name || ""}::${t?.artist || ""}`);
}
function _loadLikedTracks(): any[] {
  try {
    const raw = localStorage.getItem(TRACK_LIKES_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}
function _saveLikedTracks(next: any[]) {
  try { localStorage.setItem(TRACK_LIKES_KEY, JSON.stringify(next.slice(0, 500))); } catch {}
  try { window.dispatchEvent(new CustomEvent("vault-likes-updated")); } catch {}
}

// ── QUEUE STATE (module-level, persists across re-renders) ──
let _queue: QueueItem[] = [];
let _history: QueueItem[] = [];
let _queueListeners = new Set<() => void>();
let _autoStationEnabled = false;
let _autoRefillInFlight = false;
let _lastAutoRefillAt = 0;
const AUTO_REFILL_COOLDOWN_MS = 4500;
const SIMILAR_CACHE_TTL_MS = 10 * 60 * 1000;
const _similarPromptCache = new Map<string, { ts: number; tracks: any[] }>();
const _similarPromptInflight = new Map<string, Promise<any[]>>();

function _loadQueue() { try { _queue = JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]"); } catch { _queue = []; } }
function _saveQueue() { try { localStorage.setItem(QUEUE_KEY, JSON.stringify(_queue)); } catch {} _queueListeners.forEach(fn => fn()); }
function _loadAutoStation() { try { _autoStationEnabled = localStorage.getItem(AUTO_KEY) === "1"; } catch { _autoStationEnabled = false; } }
function _saveAutoStation() { try { localStorage.setItem(AUTO_KEY, _autoStationEnabled ? "1" : "0"); } catch {} _queueListeners.forEach(fn => fn()); }

// Initialize queue from storage
if (typeof window !== "undefined") { _loadQueue(); _loadAutoStation(); }

// Exported for child components (QueuePanel, etc.)
export { _queue, _saveQueue, _autoStationEnabled, _saveAutoStation, loadState };
export { AUTO_REFILL_WHEN_BELOW, AUTO_REFILL_TARGET_ADD };
export { _fetchAndQueueSimilar };
export function toggleAutoStationModule() {
  _autoStationEnabled = !_autoStationEnabled;
  _saveAutoStation();
  return _autoStationEnabled;
}

export function getQueue(): QueueItem[] { return [..._queue]; }
export function addToQueue(item: QueueItem) { _queue.push(item); _saveQueue(); }
export function addManyToQueue(items: QueueItem[]) {
  _queue.push(...items);
  if (_queue.length > AUTO_POOL_CAP) {
    // Prefer keeping manual/explicit items, trim oldest auto items first
    const manual = _queue.filter(q => q.source !== "auto");
    const auto = _queue.filter(q => q.source === "auto");
    const keepAuto = Math.max(0, AUTO_POOL_CAP - manual.length);
    _queue = [...manual, ...auto.slice(-keepAuto)];
  }
  _saveQueue();
}
export function removeFromQueue(index: number) { _queue.splice(index, 1); _saveQueue(); }
export function clearQueue() { _queue = []; _saveQueue(); }
export function moveInQueue(from: number, to: number) {
  const [item] = _queue.splice(from, 1);
  _queue.splice(to, 0, item);
  _saveQueue();
}

export function stopMiniPlayerAndClear() {
  try { if (_player && _player.pauseVideo) _player.pauseVideo(); } catch {}
  try { if (_player && _player.stopVideo) _player.stopVideo(); } catch {}
  try { localStorage.removeItem(STORAGE_KEY); } catch {}
  try { localStorage.removeItem(QUEUE_KEY); } catch {}
  try { localStorage.removeItem(AUTO_KEY); } catch {}
  _queue = [];
  _history = [];
  _autoStationEnabled = false;
  _saveQueue();
  _saveAutoStation();
  try { window.dispatchEvent(new CustomEvent("mini-player-force-stop")); } catch {}
}

// ── PLAY + QUEUE INTEGRATION ──
const listeners = new Set<(s: MiniPlayerState) => void>();
let _onTrackEnd: (() => void) | null = null;

export function playInMiniPlayer(videoId: string, title: string, artist: string, artwork?: string, album?: string, spotify_id?: string, albumId?: string) {
  ensureAudioKeepAlive();
  // Push current track to history before switching
  const prev = loadState();
  if (prev?.videoId && prev.videoId !== videoId) {
    _history.push({ videoId: prev.videoId, title: prev.title, artist: prev.artist, artwork: prev.artwork, source: "auto" });
    if (_history.length > 50) _history.shift(); // cap history
  }
  const state: MiniPlayerState = { videoId, title, artist, artwork, album, albumId, spotify_id, mode: loadMode() };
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

async function _fetchSimilarPrompt(prompt: string, token: string): Promise<any[]> {
  const key = prompt.trim().toLowerCase();
  const now = Date.now();
  const hit = _similarPromptCache.get(key);
  if (hit && now - hit.ts < SIMILAR_CACHE_TTL_MS) return hit.tracks;

  const inFlight = _similarPromptInflight.get(key);
  if (inFlight) return inFlight;

  const req = (async () => {
    const res = await fetch(`/api/ask?q=${encodeURIComponent(prompt)}`, {
      headers: { Authorization: `Bearer ${token}` }
    }).catch(() => null as any);
    const data = await res?.json?.().catch?.(() => null);
    const tracks = data?.spotify_results || data?.results || data?.tracks || [];
    _similarPromptCache.set(key, { ts: Date.now(), tracks });
    return tracks;
  })().finally(() => {
    _similarPromptInflight.delete(key);
  });

  _similarPromptInflight.set(key, req);
  return req;
}

async function _fetchAndQueueSimilar(title: string, artist: string, source: QueueItem["source"] = "auto", desiredCount: number = AUTO_REFILL_TARGET_ADD) {
  const startedAt = (typeof performance !== "undefined" ? performance.now() : Date.now());
  try {
    if (_queue.length >= AUTO_POOL_CAP) return;

    // prevent refill spam / duplicate in-flight jobs
    const nowMs = Date.now();
    if (_autoRefillInFlight) return;
    if (nowMs - _lastAutoRefillAt < AUTO_REFILL_COOLDOWN_MS) return;
    _autoRefillInFlight = true;
    _lastAutoRefillAt = nowMs;

    const token = localStorage.getItem("token") || "";
    const prompts = [
      `songs like ${title} by ${artist}`,
      `more songs like ${title} by ${artist}`,
      `${artist} adjacent tracks like ${title}`,
      `${title} ${artist} similar vibe deep cuts`,
    ];

    const spaceLeft = Math.max(0, AUTO_POOL_CAP - _queue.length);
    const target = Math.min(desiredCount, spaceLeft);
    if (target <= 0) return;

    const collected: QueueItem[] = [];
    const seen = new Set<string>();
    const existing = new Set(_queue.map(q => `${(q.title||"").toLowerCase()}::${(q.artist||"").toLowerCase()}`));

    for (const p of prompts) {
      if (collected.length >= target) break;
      const tracks = await _fetchSimilarPrompt(p, token);
      for (const t of tracks) {
        const ti = t.name || t.title || "";
        const ar = t.artists?.map((a: any) => a.name).join(", ") || t.artist || "";
        if (!ti || !ar) continue;
        const key = `${ti.toLowerCase()}::${ar.toLowerCase()}`;
        if (seen.has(key) || existing.has(key)) continue;
        seen.add(key);
        collected.push({
          title: ti,
          artist: ar,
          artwork: t.album?.images?.[0]?.url || t.image || "",
          source: source || "auto",
        });
        if (collected.length >= target) break;
      }
    }

    if (collected.length > 0) addManyToQueue(collected);
    if (typeof window !== "undefined") {
      const dur = (typeof performance !== "undefined" ? performance.now() : Date.now()) - startedAt;
      if (dur > 250) console.debug(`[auto-flow] refill +${collected.length} in ${Math.round(dur)}ms (queue=${_queue.length})`);
    }
  } catch {}
  finally {
    _autoRefillInFlight = false;
  }
}

export async function _searchAndPlay(title: string, artist: string, artwork?: string) {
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

// Keep audio pipeline alive during page transitions by holding an AudioContext open.
// Browsers deprioritize media in iframes when the main thread is blocked;
// a running AudioContext prevents the audio process from being suspended.
let _keepAliveCtx: AudioContext | null = null;
function ensureAudioKeepAlive() {
  if (typeof window === "undefined") return;
  if (_keepAliveCtx) return;
  try {
    _keepAliveCtx = new AudioContext();
    // Create a silent oscillator to keep the context alive
    const osc = _keepAliveCtx.createOscillator();
    const gain = _keepAliveCtx.createGain();
    gain.gain.value = 0; // silent
    osc.connect(gain);
    gain.connect(_keepAliveCtx.destination);
    osc.start();
  } catch {}
}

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
  _playerDiv.style.cssText = "position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;bottom:0;left:0;z-index:-1;will-change:transform;transform:translateZ(0);isolation:isolate;";
  const inner = document.createElement("div");
  inner.id = "mp-yt-player";
  _playerDiv.appendChild(inner);
  document.body.appendChild(_playerDiv);
  return _playerDiv;
}

function showPlayerDiv(show: boolean) {
  if (!_playerDiv) return;
  if (show) {
    _playerDiv.style.cssText = "position:fixed;left:0;right:0;bottom:100px;z-index:10000;background:#000;height:clamp(220px, 40vh, 460px);overflow:hidden;border-top:1px solid rgba(168,85,247,0.15);border-radius:10px 10px 0 0;";
  } else {
    _playerDiv.style.cssText = "position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;bottom:0;left:0;z-index:-1;";
  }
}

function _takeNextQueueItem(): QueueItem | null {
  if (_queue.length === 0) return null;
  const manualIdx = _queue.findIndex(q => q.source !== "auto");
  const idx = manualIdx >= 0 ? manualIdx : 0;
  const [next] = _queue.splice(idx, 1);
  _saveQueue();
  return next || null;
}

async function _playNextInQueue() {
  if (_queue.length === 0) {
    // Queue empty - optionally auto-fetch similar songs based on what just played
    if (!_autoStationEnabled) return;
    const lastState = loadState();
    if (lastState?.title && lastState?.artist) {
      await _fetchAndQueueSimilar(lastState.title, lastState.artist, "auto");
      if (_queue.length > 0) return _playNextInQueue();
    }
    return;
  }
  const next = _takeNextQueueItem();
  if (!next) return;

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

  // Keep auto station feeling endless: refill in the background before queue runs dry
  if (_autoStationEnabled && _queue.length < AUTO_REFILL_WHEN_BELOW) {
    const now = loadState();
    if (now?.title && now?.artist) {
      void _fetchAndQueueSimilar(now.title, now.artist, "auto", AUTO_REFILL_TARGET_ADD);
    }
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

let _lastReportedTime = -1;
let _lastReportedPlaying = false;

let _navTransitioning = false;

// Pause render updates during route transitions to prevent audio stutter
if (typeof window !== "undefined") {
  const _origPushState = history.pushState.bind(history);
  const _origReplaceState = history.replaceState.bind(history);
  const _markTransition = () => {
    _navTransitioning = true;
    setTimeout(() => { _navTransitioning = false; }, 500);
  };
  history.pushState = function(data: any, unused: string, url?: string | URL | null) { _markTransition(); return _origPushState(data, unused, url); };
  history.replaceState = function(data: any, unused: string, url?: string | URL | null) { _markTransition(); return _origReplaceState(data, unused, url); };
  window.addEventListener("popstate", _markTransition);
}

function startTimer() {
  clearInterval(_timer);
  _timer = setInterval(() => {
    if (!_player?.getCurrentTime) return;
    try {
      const t = Math.floor(_player.getCurrentTime?.() || 0);
      const p = _player.getPlayerState?.() === 1;
      // Only trigger re-render if time or play state actually changed
      if (t !== _lastReportedTime || p !== _lastReportedPlaying) {
        _lastReportedTime = t;
        _lastReportedPlaying = p;
        // Skip UI updates during navigation to prevent main thread contention
        if (!_navTransitioning && _onStateUpdate) {
          // Use requestIdleCallback to yield to more important work (like audio)
          if (typeof requestIdleCallback !== "undefined") {
            requestIdleCallback(() => _onStateUpdate?.(), { timeout: 500 });
          } else {
            _onStateUpdate();
          }
        }
        localStorage.setItem("mp-playback-pos", JSON.stringify({ time: t, playing: p, videoId: _currentVideoId }));
      }
    } catch {}
  }, 1000);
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
    @keyframes slideUp { from { transform: translateY(100%); } to { transform: translateY(0); } }
    .animate-slide-up { animation: slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
    @keyframes artistCardIn { from { opacity: 0; transform: translateY(10px) scale(0.96);} to { opacity: 1; transform: translateY(0) scale(1);} }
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
  const [autoStationEnabled, setAutoStationEnabled] = useState(_autoStationEnabled);
  const [renderTick, setRenderTick] = useState(0);
  const renderTickRef = useRef(0);
  const [liked, setLiked] = useState(false);
  const [vol, setVol] = useState(80);
  const [miniMenu, setMiniMenu] = useState(false);
  const [stashOpen, setStashOpen] = useState(false);
  const router = useRouter();

  useEffect(() => { injectCSS(); ensureYTAPI(); }, []);

  // Listen for queue changes
  useEffect(() => {
    const handler = () => { setQueueVersion(v => v + 1); setAutoStationEnabled(_autoStationEnabled); };
    _queueListeners.add(handler);
    return () => { _queueListeners.delete(handler); };
  }, []);

  useEffect(() => {
    setAutoStationEnabled(_autoStationEnabled);
    const saved = loadState();
    if (saved) {
      setState(saved);
      setMode(saved.mode || loadMode());
      setVisible(true);
      if (_currentVideoId !== saved.videoId) {
        loadVideo(saved.videoId, () => setRenderTick(++renderTickRef.current), true);
      } else {
        _onStateUpdate = () => setRenderTick(++renderTickRef.current);
        startTimer();
      }
    }
    const handler = (s: MiniPlayerState) => { setState(s); setMode(s.mode || loadMode()); setVisible(true); setCollapsed(false); loadVideo(s.videoId, () => setRenderTick(++renderTickRef.current)); };
    const forceStop = () => { setState(null); setVisible(false); setCollapsed(false); setShowQueue(false); setMiniMenu(false); };
    listeners.add(handler);
    window.addEventListener("mini-player-force-stop", forceStop as any);
    return () => { listeners.delete(handler); window.removeEventListener("mini-player-force-stop", forceStop as any); };
  }, []);

  useEffect(() => {
    if (!_playerDiv) return;
    if (!collapsed && mode === "video") showPlayerDiv(true);
    else showPlayerDiv(false);
  }, [mode, visible, collapsed]);

  const stateRef = useRef(state);
  stateRef.current = state;

  const syncLiked = useCallback(() => {
    const cur = stateRef.current;
    if (!cur) { setLiked(false); return; }
    const likes = _loadLikedTracks();
    const key = _trackKey({ id: (cur as any).spotify_id || cur.videoId, title: cur.title, artist: cur.artist });
    setLiked(likes.some((x: any) => _trackKey(x) === key));
  }, []);

  useEffect(() => { syncLiked(); }, [state, syncLiked]);

  useEffect(() => {
    window.addEventListener("vault-likes-updated", syncLiked as any);
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === TRACK_LIKES_KEY) syncLiked();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("vault-likes-updated", syncLiked as any);
      window.removeEventListener("storage", onStorage);
    };
  }, [syncLiked]);

  const [showArtistPicker, setShowArtistPicker] = useState(false);
  const [artistImages, setArtistImages] = useState<Record<string, string>>({});

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ps = useMemo(() => getPlayerState(), [renderTick]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const queue = useMemo(() => getQueue(), [renderTick, queueVersion]);

  // syncLiked defined below with useCallback

  const toggleLikeCurrent = () => {
    if (!state) return;
    const payload = {
      id: state.spotify_id || state.videoId,
      spotify_id: state.spotify_id || state.videoId,
      title: state.title,
      name: state.title,
      artist: state.artist,
      artwork: state.artwork || "",
    };
    const likes = _loadLikedTracks();
    const key = _trackKey(payload);
    const exists = likes.some((x: any) => _trackKey(x) === key);
    const next = exists ? likes.filter((x: any) => _trackKey(x) !== key) : [payload, ...likes];
    _saveLikedTracks(next);
    setLiked(!exists);
  };

  // Parse artists from comma/& separated string
  const parseArtists = (artistStr: string): string[] => {
    if (!artistStr) return [];
    return artistStr.split(/,\s*|\s*&\s*|\s*feat\.?\s*|\s*ft\.?\s*/i).map(a => a.trim()).filter(Boolean);
  };

  const handleTitleClick = async () => {
    if (!state) return;
    const primaryArtist = parseArtists(state.artist)[0] || state.artist;
    const openAlbum = (window as any).__openAlbumTracks;

    // If we already have album info, use it directly
    if (state.albumId || state.album) {
      if (typeof openAlbum === "function") {
        openAlbum(state.album || state.title, primaryArtist, state.albumId);
      } else {
        router.push(`/search?albumId=${encodeURIComponent(state.albumId || "")}&albumName=${encodeURIComponent(state.album || "")}&albumArtist=${encodeURIComponent(primaryArtist)}`);
      }
      return;
    }

    // No album stored — look it up via Spotify search using track + artist
    try {
      const spotifyId = state.spotify_id;
      if (spotifyId) {
        // Search for the track on Spotify to get its album
        const sr: any = await api.spotifySearch(`${state.title} ${primaryArtist}`, "track", 1).catch(() => null);
        const track = sr?.tracks?.items?.[0];
        if (track?.album?.id) {
          // Update stored state with album info for future clicks
          const updated = { ...state, album: track.album.name, albumId: track.album.id };
          saveState(updated);
          if (typeof openAlbum === "function") {
            openAlbum(track.album.name, primaryArtist, track.album.id);
          } else {
            router.push(`/search?albumId=${encodeURIComponent(track.album.id)}&albumName=${encodeURIComponent(track.album.name)}&albumArtist=${encodeURIComponent(primaryArtist)}`);
          }
          return;
        }
      }
    } catch {}

    // Final fallback: search query
    router.push(`/search?q=${encodeURIComponent(`album ${state.title} ${primaryArtist}`)}`);
  };

  const handleArtistClick = () => {
    if (!state) return;
    const artists = parseArtists(state.artist);
    if (artists.length <= 1) {
      const name = artists[0] || state.artist;
      if ((window as any).__openArtistProfile) {
        (window as any).__openArtistProfile(undefined, name);
      } else {
        router.push(`/search?q=${encodeURIComponent(`artist profile ${name}`)}`);
      }
    } else {
      setShowArtistPicker(true);
      // Fetch artist images via Next.js proxy (avoids CORS)
      const tk = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      artists.forEach(async (name) => {
        if (artistImages[name]) return;
        try {
          const res = await fetch(`/api/spotify/search?q=${encodeURIComponent(name)}&type=artist&limit=1`, {
            headers: tk ? { Authorization: `Bearer ${tk}` } : {},
          });
          if (!res.ok) return;
          const data = await res.json();
          const items = data?.artists?.items || data?.items || [];
          const img = items?.[0]?.images?.[0]?.url || items?.[0]?.image;
          if (img) setArtistImages(prev => ({ ...prev, [name]: img }));
        } catch (e) {
          console.warn("[MiniPlayer] Failed to fetch artist image for:", name, e);
        }
      });
    }
  };

  const goToArtist = (name: string) => {
    setShowArtistPicker(false);
    if ((window as any).__openArtistProfile) {
      (window as any).__openArtistProfile(undefined, name);
    } else {
      router.push(`/search?q=${encodeURIComponent(`artist profile ${name}`)}`);
    }
  };

  const openCurrentTrackAnalysis = () => {
    if (!state) return;
    // If search page is already mounted, call the analysis function directly (no navigation needed)
    if (typeof (window as any).__openTrackAnalysis === "function") {
      (window as any).__openTrackAnalysis({
        id: state.spotify_id || state.videoId,
        title: state.title,
        artist: state.artist,
        artwork: state.artwork,
      });
      return;
    }
    // Otherwise navigate to search page with analyze params
    const params = new URLSearchParams();
    params.set("analyzeTitle", state.title || "");
    params.set("analyzeArtist", state.artist || "");
    if (state.spotify_id) params.set("analyzeId", state.spotify_id);
    router.push(`/search?${params.toString()}`);
  };

  const togglePlay = () => { if (!_player) return; if (ps.playing) _player.pauseVideo(); else _player.playVideo(); setTimeout(() => setRenderTick(++renderTickRef.current), 100); };
  const seek = (pct: number) => { if (_player && ps.duration) _player.seekTo((pct / 100) * ps.duration, true); };
  const changeVolume = (v: number) => { setVol(v); if (_player) _player.setVolume(v); };
  const skipNext = async () => {
    console.log("[MiniPlayer] Skip next. Queue length:", _queue.length);
    if (_queue.length === 0 && _autoStationEnabled) {
      const cur = loadState();
      if (cur?.title && cur?.artist) {
        console.log("[MiniPlayer] Queue empty, fetching similar to:", cur.title);
        await _fetchAndQueueSimilar(cur.title, cur.artist, "auto");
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

  const handleQueueChange = useCallback(() => setQueueVersion(v => v + 1), []);
  const handleAutoStationChange = useCallback((enabled: boolean) => setAutoStationEnabled(enabled), []);
  const handlePlayQueueTrack = useCallback((item: any) => {
    const realIndex = _queue.findIndex(q => q === item);
    if (realIndex >= 0) { _queue.splice(0, realIndex + 1); _saveQueue(); }
    if (item.videoId) playInMiniPlayer(item.videoId, item.title, item.artist, item.artwork);
    else _searchAndPlay(item.title, item.artist, item.artwork);
  }, []);

  const hasToken = typeof window !== "undefined" && !!localStorage.getItem("token");
  if (!hasToken) return null;
  if (!visible || !state?.videoId) return null;

  const isVideo = mode === "video";

  const openStashPanel = () => { setStashOpen(true); setMiniMenu(false); setShowQueue(false); };

  // ── ARTIST PICKER (stable — not affected by player timer re-renders) ──
  const parsedArtists = state ? parseArtists(state.artist) : [];

  const artistPickerEl = showArtistPicker && state ? (
    <div className="fixed inset-0" style={{ zIndex: 10001 }} onClick={() => setShowArtistPicker(false)}>
      {/* Backdrop */}
      <div className="absolute inset-0" style={{ background: "rgba(0,0,0,0.7)" }} />
      {/* Sheet */}
      <div className="absolute bottom-0 left-0 right-0 animate-slide-up"
        onClick={e => e.stopPropagation()}
        style={{
          background: "linear-gradient(180deg, rgba(22,18,36,0.99) 0%, rgba(12,10,22,1) 100%)",
          borderTop: "2px solid rgba(168,85,247,0.2)",
          borderRadius: "24px 24px 0 0",
          paddingBottom: "28px",
          boxShadow: "0 -12px 50px rgba(0,0,0,0.7)",
        }}>
        {/* Handle */}
        <div style={{ display: "flex", justifyContent: "center", paddingTop: 12, paddingBottom: 4 }}>
          <div style={{ width: 40, height: 4, borderRadius: 2, background: "rgba(255,255,255,0.1)" }} />
        </div>
        {/* Header */}
        <div style={{ textAlign: "center", padding: "8px 24px 20px" }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: "#fff", letterSpacing: "-0.02em" }}>Artists on this track</div>
          <div style={{ fontSize: 12, color: "rgba(255,255,255,0.25)", marginTop: 6 }}>{state.title}</div>
        </div>
        {/* Artist cards  horizontal row */}
        <div style={{
          display: "flex", justifyContent: "center", alignItems: "flex-start",
          gap: parsedArtists.length <= 2 ? 40 : parsedArtists.length <= 4 ? 24 : 16,
          padding: "0 24px 24px", flexWrap: "wrap",
        }}>
          {parsedArtists.map((name, i) => (
            <button key={`${name}-${i}`}
              onClick={() => goToArtist(name)}
              style={{
                display: "flex", flexDirection: "column", alignItems: "center", gap: 0,
                background: "none", border: "none", cursor: "pointer", padding: 10,
                borderRadius: 18, transition: "transform 0.15s, background 0.15s",
                minWidth: 120, maxWidth: 150,
                animation: `artistCardIn 0.38s cubic-bezier(0.16, 1, 0.3, 1) ${i * 0.09}s both`,
              }}
              onMouseEnter={e => { e.currentTarget.style.transform = "scale(1.05)"; e.currentTarget.style.background = "rgba(168,85,247,0.06)"; }}
              onMouseLeave={e => { e.currentTarget.style.transform = "scale(1)"; e.currentTarget.style.background = "none"; }}>
              {/* Artist name above */}
              <div style={{
                fontSize: 16, fontWeight: 700, color: "#fff", marginBottom: 12,
                textAlign: "center", lineHeight: 1.25, maxWidth: 130,
                overflow: "hidden", textOverflow: "ellipsis",
                display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" as any,
              }}>{name}</div>
              {/* Profile pic */}
              {artistImages[name] ? (
                <img src={artistImages[name]} alt={name}
                  style={{
                    width: 120, height: 120, borderRadius: "50%", objectFit: "cover",
                    border: "3px solid rgba(168,85,247,0.25)",
                    boxShadow: "0 6px 24px rgba(0,0,0,0.42), 0 0 0 1px rgba(168,85,247,0.1)",
                  }} />
              ) : (
                <div style={{
                  width: 120, height: 120, borderRadius: "50%",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  background: `linear-gradient(135deg, hsl(${260 + i * 25}, 50%, 25%), hsl(${280 + i * 25}, 60%, 35%))`,
                  border: "3px solid rgba(168,85,247,0.2)",
                  boxShadow: "0 6px 24px rgba(0,0,0,0.42)",
                }}>
                  <span style={{ fontSize: 40, fontWeight: 700, color: "rgba(255,255,255,0.8)" }}>{name.charAt(0).toUpperCase()}</span>
                </div>
              )}
              {/* "View artist profile" below */}
              <div style={{
                fontSize: 13, fontWeight: 600, color: "rgba(168,85,247,0.75)",
                marginTop: 10, textAlign: "center", letterSpacing: "0.01em",
              }}>View artist profile</div>
            </button>
          ))}
        </div>
        {/* Close */}
        <div style={{ padding: "0 20px" }}>
          <button onClick={() => setShowArtistPicker(false)}
            style={{
              width: "100%", padding: "11px", borderRadius: 14, fontSize: 13, fontWeight: 600,
              background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.05)",
              color: "rgba(255,255,255,0.35)", cursor: "pointer", transition: "background 0.15s",
            }}
            onMouseEnter={e => (e.currentTarget.style.background = "rgba(255,255,255,0.06)")}
            onMouseLeave={e => (e.currentTarget.style.background = "rgba(255,255,255,0.03)")}>
            Close
          </button>
        </div>
      </div>
    </div>
  ) : null;

  // ── COLLAPSED ──
  if (collapsed) {
    return (
      <>
        {artistPickerEl}
        {showQueue && <QueuePanelComponent queue={queue} state={{ title: state.title, artist: state.artist, artwork: state.artwork }} playing={ps.playing} autoStationEnabled={autoStationEnabled} onClose={() => setShowQueue(false)} onQueueChange={handleQueueChange} onAutoStationChange={handleAutoStationChange} onPlayTrack={handlePlayQueueTrack} />}
        {stashOpen && <StashPanelComponent track={{ title: state.title, artist: state.artist, artwork: state.artwork, videoId: state.videoId, spotify_id: (state as any).spotify_id }} onClose={() => setStashOpen(false)} />}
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
                <p className="text-[16px] font-semibold truncate hover:underline cursor-pointer"
                  onClick={handleTitleClick} title="View album">{state.title}</p>
                <p className="text-[13px] truncate hover:underline cursor-pointer" style={{ color: "rgba(255,255,255,0.35)" }}
                  onClick={handleArtistClick} title={parseArtists(state?.artist || "").length > 1 ? "View artists" : "View artist profile"}>{state.artist}</p>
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
      {artistPickerEl}
      {showQueue && <QueuePanelComponent queue={queue} state={{ title: state.title, artist: state.artist, artwork: state.artwork }} playing={ps.playing} autoStationEnabled={autoStationEnabled} onClose={() => setShowQueue(false)} onQueueChange={handleQueueChange} onAutoStationChange={handleAutoStationChange} onPlayTrack={handlePlayQueueTrack} />}
      {stashOpen && <StashPanelComponent track={{ title: state.title, artist: state.artist, artwork: state.artwork, videoId: state.videoId, spotify_id: (state as any).spotify_id }} onClose={() => setStashOpen(false)} />}
      <div className="fixed bottom-0 left-0 right-0 z-[9999]">
        <div style={{
          background: "linear-gradient(180deg, rgba(18,14,30,0.99) 0%, rgba(10,8,20,1) 100%)",
          borderTop: "1px solid rgba(168,85,247,0.12)",
          boxShadow: "0 -4px 40px rgba(0,0,0,0.6)",
        }}>
          {isVideo && <div className="w-full" style={{ aspectRatio: "16/9", maxHeight: "42vh", minHeight: "220px", background: "#000" }} />}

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
                  onClick={handleTitleClick} title="View album">
                  {state.title}
                </p>
                <p className="text-[14px] truncate hover:underline cursor-pointer" style={{ color: "rgba(255,255,255,0.4)" }}
                  onClick={handleArtistClick} title={parseArtists(state.artist).length > 1 ? "View artists" : "View artist profile"}>
                  {state.artist}
                </p>
              </div>
              <button onClick={toggleLikeCurrent} className="shrink-0 ml-1 hover:scale-110 active:scale-90 transition-all">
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
              <button onClick={openCurrentTrackAnalysis}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5 transition-all" title="AI Analyze">
                <span style={{ fontSize: "18px" }}>&#129504;</span>
              </button>

              {/* Three dots menu - always visible */}
              <div className="relative">
                <button onClick={() => { setMiniMenu(!miniMenu); if (!miniMenu) setStashOpen(false); }}
                  className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5 transition-all"
                  style={{ color: miniMenu ? "#a855f7" : "rgba(255,255,255,0.5)" }} title="More options">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
                </button>
                {miniMenu && (
                  <>
                  <div className="fixed inset-0 z-[10049]" onClick={() => setMiniMenu(false)} />
                  <div className="absolute bottom-10 right-0 z-[10050] w-64 rounded-xl py-2 shadow-2xl"
                    style={{ background: "rgba(22,20,30,0.98)", border: "1px solid rgba(255,255,255,0.08)", backdropFilter: "blur(24px)", boxShadow: "0 8px 40px rgba(0,0,0,0.6)" }}>
                    <button onClick={() => { setMiniMenu(false); addToQueue({ title: state.title, artist: state.artist, artwork: state.artwork || "", source: "user" }); }}
                      className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                      style={{ color: "rgba(255,255,255,0.85)" }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                      Queue It Up
                    </button>
                    <button onClick={() => { setMiniMenu(false); toggleLikeCurrent(); }}
                      className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                      style={{ color: "rgba(255,255,255,0.85)" }}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill={liked ? "#f472b6" : "none"} stroke="currentColor" strokeWidth="2"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                      {liked ? "Liked ?" : "Drop a Like"}
                    </button>
                    <div className="my-1" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }} />
                    <button onClick={() => { setMiniMenu(false); openCurrentTrackAnalysis(); }}
                      className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                      style={{ color: "rgba(255,255,255,0.85)" }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
                      Deep Dive
                    </button>
                    <button onClick={() => { setMiniMenu(false); router.push(`/search?q=${encodeURIComponent(`songs like ${state.title} by ${state.artist}`)}`); }}
                      className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                      style={{ color: "rgba(255,255,255,0.85)" }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                      Find Similar Vibes
                    </button>
                    <button onClick={() => { openStashPanel(); }}
                      className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                      style={{ color: "rgba(255,255,255,0.85)" }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14"/><rect x="3" y="3" width="18" height="18" rx="2"/></svg>
                      Stash in Playlist
                    </button>
                    <div className="my-1" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }} />
                    <button onClick={() => { setMiniMenu(false); const a = parseArtists(state.artist)[0] || state.artist; if ((window as any).__openArtistProfile) { (window as any).__openArtistProfile(undefined, a); } else { router.push(`/search?q=${encodeURIComponent(`artist profile ${a}`)}`); } }}
                      className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                      style={{ color: "rgba(255,255,255,0.85)" }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                      Meet the Artist
                    </button>
                    <button onClick={() => { setMiniMenu(false); router.push(`/search?q=${encodeURIComponent(`what songs sample ${state.title} by ${state.artist}`)}`); }}
                      className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                      style={{ color: "rgba(255,255,255,0.85)" }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                      Sample Origins
                    </button>
                    <button onClick={() => { setMiniMenu(false); navigator.clipboard?.writeText(`${state.title} by ${state.artist}`); }}
                      className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                      style={{ color: "rgba(255,255,255,0.85)" }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16,6 12,2 8,6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
                      Share
                    </button>
                  </div>
                  </>
                )}
              </div>

              {/* Queue button */}
              <button onClick={() => { setShowQueue(!showQueue); if (!showQueue) { setStashOpen(false); setMiniMenu(false); } }}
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
