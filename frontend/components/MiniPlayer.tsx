"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import dynamic from "next/dynamic";
const LyricsPanelComponent = dynamic(() => import("./LyricsPanel"), { ssr: false });
import QueuePanelComponent from "./QueuePanel";
import StashPanelComponent from "./StashPanel";
import VinylRecord from "./VinylRecord";

type MiniPlayerMode = "audio" | "video" | "dynamic-eq";

interface MiniPlayerState {
  videoId: string;
  title: string;
  artist: string;
  artwork?: string;
  album?: string;
  albumId?: string;
  spotify_id?: string;
  mode: MiniPlayerMode;
  timestamp?: number;
  directUrl?: string;       // For platform-native audio files (e.g. /uploaded-files/xxx.mp3)
  uploadId?: number;         // Upload ID for play count tracking
  uploaderUsername?: string;  // Username of the uploader for profile links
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
const AUTO_SETTINGS_KEY = "mp-auto-flow-settings-v1";
const HISTORY_KEY = "mp-history";

export type AutoFlowDiscoveryLevel = "chill" | "balanced" | "discovery";
export type AutoFlowRefillSize = "small" | "medium" | "large";
export type AutoFlowSeedMode = "current" | "blend";
export type AutoFlowExplicitFilter = "allow" | "cleanOnly" | "explicitOnly";

export interface AutoFlowSettings {
  discoveryLevel: AutoFlowDiscoveryLevel;
  refillSize: AutoFlowRefillSize;
  skipRemixLive: boolean;
  explicitFilter: AutoFlowExplicitFilter;
  seedMode: AutoFlowSeedMode;
}

export interface AutoFlowStatus {
  state: "idle" | "refilling" | "added" | "nomatches" | "error";
  added: number;
  lastError?: string;
  updatedAt: number;
}

function loadState(): MiniPlayerState | null {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch { return null; }
}
function saveState(s: MiniPlayerState) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...s, timestamp: Date.now() })); } catch {}
}
function loadMode(): MiniPlayerMode {
  try {
    const raw = localStorage.getItem(MODE_KEY);
    return raw === "video" || raw === "dynamic-eq" ? raw : "audio";
  } catch {
    return "audio";
  }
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


const DEFAULT_AUTO_FLOW_SETTINGS: AutoFlowSettings = {
  discoveryLevel: "balanced",
  refillSize: "medium",
  skipRemixLive: true,
  explicitFilter: "allow",
  seedMode: "blend",
};

function _loadAutoFlowSettings(): AutoFlowSettings {
  try {
    const raw = localStorage.getItem(AUTO_SETTINGS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      discoveryLevel: parsed?.discoveryLevel === "chill" || parsed?.discoveryLevel === "discovery" ? parsed.discoveryLevel : "balanced",
      refillSize: parsed?.refillSize === "small" || parsed?.refillSize === "large" ? parsed.refillSize : "medium",
      skipRemixLive: parsed?.skipRemixLive !== false,
      explicitFilter: parsed?.explicitFilter === "cleanOnly" || parsed?.explicitFilter === "explicitOnly" ? parsed.explicitFilter : "allow",
      seedMode: parsed?.seedMode === "current" ? "current" : "blend",
    };
  } catch { return { ...DEFAULT_AUTO_FLOW_SETTINGS }; }
}
function _saveAutoFlowSettings() {
  try { localStorage.setItem(AUTO_SETTINGS_KEY, JSON.stringify(_autoFlowSettings)); } catch {}
  _queueListeners.forEach(fn => fn());
}

// ── QUEUE STATE (module-level, persists across re-renders) ──
let _queue: QueueItem[] = [];
let _history: QueueItem[] = [];
let _queueListeners = new Set<() => void>();
let _autoStationEnabled = false;
let _autoRefillInFlight = false;
let _lastAutoRefillAt = 0;
let _autoFlowSettings: AutoFlowSettings = { ...DEFAULT_AUTO_FLOW_SETTINGS };
let _autoFlowStatus: AutoFlowStatus = { state: "idle", added: 0, updatedAt: Date.now() };
const AUTO_REFILL_COOLDOWN_MS = 4500;
const SIMILAR_CACHE_TTL_MS = 10 * 60 * 1000;
const _similarPromptCache = new Map<string, { ts: number; tracks: any[] }>();
const _similarPromptInflight = new Map<string, Promise<any[]>>();

function _loadQueue() { try { _queue = JSON.parse(localStorage.getItem(QUEUE_KEY) || "[]"); } catch { _queue = []; } }
function _saveQueue() { try { localStorage.setItem(QUEUE_KEY, JSON.stringify(_queue)); } catch {} _queueListeners.forEach(fn => fn()); }
function _loadAutoStation() { try { _autoStationEnabled = localStorage.getItem(AUTO_KEY) === "1"; } catch { _autoStationEnabled = false; } }
function _saveAutoStation() { try { localStorage.setItem(AUTO_KEY, _autoStationEnabled ? "1" : "0"); } catch {} _queueListeners.forEach(fn => fn()); }
function _loadHistory() {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    _history = Array.isArray(raw) ? raw.slice(-10) : [];
  } catch {
    _history = [];
  }
}
function _saveHistory() {
  _history = _history.slice(-10);
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(_history)); } catch {}
}

// Initialize module state from storage
if (typeof window !== "undefined") { _loadQueue(); _loadAutoStation(); _loadHistory(); _autoFlowSettings = _loadAutoFlowSettings(); }

// Exported for child components (QueuePanel, etc.)
export { _queue, _saveQueue, _autoStationEnabled, _saveAutoStation, loadState };
export { AUTO_REFILL_WHEN_BELOW, AUTO_REFILL_TARGET_ADD };
export { _fetchAndQueueSimilar };
export function getAutoFlowSettings(): AutoFlowSettings { return { ..._autoFlowSettings }; }
export function updateAutoFlowSettings(patch: Partial<AutoFlowSettings>) {
  _autoFlowSettings = { ..._autoFlowSettings, ...patch };
  _saveAutoFlowSettings();
  return { ..._autoFlowSettings };
}
export function getAutoFlowStatus(): AutoFlowStatus { return { ..._autoFlowStatus }; }
function _setAutoFlowStatus(next: Partial<AutoFlowStatus>) {
  _autoFlowStatus = { ..._autoFlowStatus, ...next, updatedAt: Date.now() };
  _queueListeners.forEach(fn => fn());
}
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

// ── SHUFFLE / REPEAT ──
type RepeatMode = "off" | "one" | "all";
let _shuffleEnabled = false;
let _repeatMode: RepeatMode = "off";
const SHUFFLE_KEY = "mp-shuffle";
const REPEAT_KEY = "mp-repeat";
try { _shuffleEnabled = localStorage.getItem(SHUFFLE_KEY) === "true"; } catch {}
try { _repeatMode = (localStorage.getItem(REPEAT_KEY) as RepeatMode) || "off"; } catch {}

export function getShuffleEnabled() { return _shuffleEnabled; }
export function getRepeatMode() { return _repeatMode; }
export function toggleShuffle() {
  _shuffleEnabled = !_shuffleEnabled;
  try { localStorage.setItem(SHUFFLE_KEY, String(_shuffleEnabled)); } catch {}
  _queueListeners.forEach(fn => fn());
  return _shuffleEnabled;
}
export function cycleRepeat(): RepeatMode {
  const order: RepeatMode[] = ["off", "all", "one"];
  _repeatMode = order[(order.indexOf(_repeatMode) + 1) % order.length];
  try { localStorage.setItem(REPEAT_KEY, _repeatMode); } catch {}
  _queueListeners.forEach(fn => fn());
  return _repeatMode;
}

// ── PLAY HISTORY (exposed for UI) ──
export function getHistory(): Array<{ videoId?: string; title: string; artist: string; artwork?: string }> {
  return [..._history].reverse(); // most recent first
}

export function stopMiniPlayerAndClear() {
  try { if (_player && _player.pauseVideo) _player.pauseVideo(); } catch {}
  try { if (_player && _player.stopVideo) _player.stopVideo(); } catch {}
  try { localStorage.removeItem(STORAGE_KEY); } catch {}
  try { localStorage.removeItem(QUEUE_KEY); } catch {}
  try { localStorage.removeItem(AUTO_KEY); } catch {}
  try { localStorage.removeItem(HISTORY_KEY); } catch {}
  _queue = [];
  _history = [];
  _saveHistory();
  _autoStationEnabled = false;
  _saveQueue();
  _saveAutoStation();
  try { window.dispatchEvent(new CustomEvent("mini-player-force-stop")); } catch {}
}

// ── PLAY + QUEUE INTEGRATION ──
const listeners = new Set<(s: MiniPlayerState) => void>();
let _onTrackEnd: (() => void) | null = null;

// ── History event logging ──
function _logHistoryEvent(eventType: "play" | "skip" | "save" | "like", info: {
  videoId?: string; title?: string; artist?: string; artwork?: string;
  duration?: number; durationListened?: number;
}) {
  const token = typeof localStorage !== "undefined" ? localStorage.getItem("token") : null;
  if (!token) return;
  fetch("/api/history/events", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      event_type: eventType,
      track_id: info.videoId,
      video_id: info.videoId,
      track_title: info.title,
      artist: info.artist,
      artwork: info.artwork,
      duration_listened: info.durationListened || 0,
      track_duration: info.duration || 0,
    }),
  }).catch(() => {}); // fire-and-forget
}

let _playStartTime = 0;

export function playInMiniPlayer(videoId: string, title: string, artist: string, artwork?: string, album?: string, spotify_id?: string, albumId?: string) {
  ensureAudioKeepAlive();
  // Stop native audio if switching back to YouTube
  if (_nativeAudio) { _nativeAudio.pause(); _nativeAudio.src = ""; }
  _directStreamCountedForUploadId = null;
  // Log previous track's play duration before switching
  const prev = loadState();
  if (prev?.videoId && prev.videoId !== videoId && _playStartTime > 0) {
    const listened = Math.round((Date.now() - _playStartTime) / 1000);
    const wasSkip = listened < 30;
    _logHistoryEvent(wasSkip ? "skip" : "play", {
      videoId: prev.videoId, title: prev.title, artist: prev.artist, artwork: prev.artwork,
      duration: 0, durationListened: listened,
    });
  }
  _playStartTime = Date.now();

  // Push current track to history before switching
  if (prev?.videoId && prev.videoId !== videoId) {
    _history.push({ videoId: prev.videoId, title: prev.title, artist: prev.artist, artwork: prev.artwork, source: "auto" });
    _saveHistory();
  }
  const state: MiniPlayerState = { videoId, title, artist, artwork, album, albumId, spotify_id, mode: loadMode() };
  saveState(state);
  listeners.forEach(fn => fn(state));
}

// ── NATIVE AUDIO PLAYER (for platform uploads) ──
let _nativeAudio: HTMLAudioElement | null = null;
let _nativeOnStateUpdate: (() => void) | null = null;
let _directStreamCountedForUploadId: number | null = null;

function _maybeCountDirectStream() {
  try {
    const s = loadState();
    if (!s?.uploadId || !_nativeAudio) return;
    if (_directStreamCountedForUploadId === s.uploadId) return;

    const listened = _nativeAudio.currentTime || 0;
    const duration = (_nativeAudio.duration && Number.isFinite(_nativeAudio.duration))
      ? _nativeAudio.duration
      : (s as any)?.duration_sec || 0;

    const qualifies = listened >= 30 || (duration > 0 && duration < 60 && listened >= duration * 0.5);
    if (!qualifies) return;

    const token = typeof localStorage !== "undefined" ? localStorage.getItem("token") : "";
    fetch(`/api/uploads/${s.uploadId}/play`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token || ""}`,
      },
      body: JSON.stringify({ listened_seconds: listened, duration_sec: duration || null }),
    }).catch(() => {});

    _directStreamCountedForUploadId = s.uploadId;
  } catch {}
}

function _ensureNativeAudio(): HTMLAudioElement {
  if (!_nativeAudio) {
    _nativeAudio = new Audio();
    _nativeAudio.addEventListener("ended", () => {
      if (_repeatMode === "one") {
        _nativeAudio!.currentTime = 0;
        _nativeAudio!.play().catch(() => {});
      } else {
        _playNextInQueue();
      }
    });
    _nativeAudio.addEventListener("timeupdate", () => { _nativeOnStateUpdate?.(); _maybeCountDirectStream(); });
    _nativeAudio.addEventListener("playing", () => _nativeOnStateUpdate?.());
    _nativeAudio.addEventListener("pause", () => _nativeOnStateUpdate?.());
  }
  return _nativeAudio;
}

function _isDirectMode(): boolean {
  const s = loadState();
  return !!s?.directUrl;
}

function getNativePlayerState() {
  const a = _nativeAudio;
  if (!a) return { playing: false, currentTime: 0, duration: 0, volume: 80 };
  return {
    playing: !a.paused && !a.ended,
    currentTime: a.currentTime || 0,
    duration: a.duration || 0,
    volume: Math.round(a.volume * 100),
  };
}

/** Play a platform-native audio file directly (no YouTube) */
export function playDirectAudio(url: string, title: string, artist: string, artwork?: string, uploadId?: number, uploaderUsername?: string) {
  ensureAudioKeepAlive();
  // Log previous track
  const prev = loadState();
  if (prev?.videoId && _playStartTime > 0) {
    const listened = Math.round((Date.now() - _playStartTime) / 1000);
    _logHistoryEvent(listened < 30 ? "skip" : "play", {
      videoId: prev.videoId, title: prev.title, artist: prev.artist, artwork: prev.artwork,
      duration: 0, durationListened: listened,
    });
  }
  _playStartTime = Date.now();

  // Push current track to history
  if (prev && (prev.videoId || prev.directUrl)) {
    _history.push({ videoId: prev.videoId || "", title: prev.title, artist: prev.artist, artwork: prev.artwork, source: "auto" });
    _saveHistory();
  }

  // Stop YouTube player if it was playing
  if (_player) try { _player.pauseVideo(); } catch {}

  // Start native audio
  const audio = _ensureNativeAudio();
  audio.src = url;
  audio.play().catch(() => {});

  // Reset stream counting state for this direct upload
  _directStreamCountedForUploadId = null;

  const state: MiniPlayerState = {
    videoId: "",
    title, artist, artwork,
    mode: loadMode(),
    directUrl: url,
    uploadId,
    uploaderUsername,
  };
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

function _normalizeTrackKey(title: string, artist: string) {
  return `${(title || "").trim().toLowerCase()}::${(artist || "").trim().toLowerCase()}`;
}
function _refillPlan(queueLen: number, size: AutoFlowRefillSize) {
  if (size === "small") {
    if (queueLen < 6) return { desired: 30, mode: "hard" as const };
    if (queueLen < 20) return { desired: 18, mode: "soft" as const };
    return { desired: 0, mode: "none" as const };
  }
  if (size === "large") {
    if (queueLen < 20) return { desired: 85, mode: "hard" as const };
    if (queueLen < 70) return { desired: 55, mode: "soft" as const };
    return { desired: 0, mode: "none" as const };
  }
  if (queueLen < 12) return { desired: 55, mode: "hard" as const };
  if (queueLen < 45) return { desired: 35, mode: "soft" as const };
  return { desired: 0, mode: "none" as const };
}
function _buildAutoFlowPrompts(seedTitle: string, seedArtist: string) {
  const base = [
    `songs like ${seedTitle} by ${seedArtist}`,
    `more songs like ${seedTitle} by ${seedArtist}`,
  ];
  if (_autoFlowSettings.discoveryLevel !== "chill") base.push(`${seedArtist} adjacent tracks like ${seedTitle}`);
  if (_autoFlowSettings.discoveryLevel === "discovery") {
    base.push(`${seedTitle} ${seedArtist} similar vibe deep cuts`);
    base.push(`unexpected songs blending with ${seedArtist} and ${seedTitle}`);
  }
  return base;
}
function _scoreCandidate(args: {
  title: string; artist: string; explicit?: boolean | null;
  seedArtist: string; existing: Set<string>; recentHistory: Set<string>; recentArtists: string[];
}) {
  const key = _normalizeTrackKey(args.title, args.artist);
  if (!args.title || !args.artist) return -999;
  if (args.existing.has(key) || args.recentHistory.has(key)) return -999;
  if (_autoFlowSettings.skipRemixLive && /\b(remix|live|acoustic|karaoke|instrumental|sped up|slowed)\b/i.test(args.title)) return -999;
  if (_autoFlowSettings.explicitFilter === "cleanOnly" && args.explicit === true) return -999;
  if (_autoFlowSettings.explicitFilter === "explicitOnly" && args.explicit === false) return -999;

  let score = 100;
  const artistLower = args.artist.toLowerCase();
  const seedLower = args.seedArtist.toLowerCase();
  if (artistLower.includes(seedLower) || seedLower.includes(artistLower)) score += 8;
  const artistFreq = args.recentArtists.filter(a => a === artistLower).length;
  score -= artistFreq * 12;
  if (_autoFlowSettings.discoveryLevel === "discovery") score += 6;
  if (_autoFlowSettings.discoveryLevel === "chill" && artistFreq > 0) score += 5;
  return score;
}

async function _fetchAndQueueSimilar(title: string, artist: string, source: QueueItem["source"] = "auto", desiredCount?: number) {
  const startedAt = (typeof performance !== "undefined" ? performance.now() : Date.now());
  try {
    if (_queue.length >= AUTO_POOL_CAP) return;

    const nowMs = Date.now();
    if (_autoRefillInFlight) return;
    if (nowMs - _lastAutoRefillAt < AUTO_REFILL_COOLDOWN_MS) return;
    _autoRefillInFlight = true;
    _lastAutoRefillAt = nowMs;
    _setAutoFlowStatus({ state: "refilling", added: 0, lastError: "" });

    const token = localStorage.getItem("token") || "";
    const seeds = _autoFlowSettings.seedMode === "blend"
      ? [{ title, artist }, ..._history.slice(-5).reverse().map(h => ({ title: h.title, artist: h.artist }))]
      : [{ title, artist }];

    const plan = _refillPlan(_queue.length, _autoFlowSettings.refillSize);
    const spaceLeft = Math.max(0, AUTO_POOL_CAP - _queue.length);
    const target = Math.min(desiredCount ?? plan.desired, spaceLeft);
    if (target <= 0) {
      _setAutoFlowStatus({ state: "idle", added: 0 });
      return;
    }

    const existing = new Set(_queue.map(q => _normalizeTrackKey(q.title || "", q.artist || "")));
    const recentHistory = new Set(_history.slice(-80).map(h => _normalizeTrackKey(h.title || "", h.artist || "")));
    const recentArtists = _history.slice(-20).map(h => (h.artist || "").toLowerCase());

    const prompts = seeds.flatMap(seed => _buildAutoFlowPrompts(seed.title, seed.artist));
    const settled = await Promise.allSettled(prompts.map(p => _fetchSimilarPrompt(p, token)));

    const candidates: Array<{ item: QueueItem; score: number; key: string }> = [];
    const seen = new Set<string>();
    let fulfilled = 0;

    settled.forEach((res, idx) => {
      if (res.status !== "fulfilled") return;
      fulfilled += 1;
      const prompt = prompts[idx] || "";
      const promptSeed = seeds.find(se => prompt.toLowerCase().includes((se.title || "").toLowerCase())) || { title, artist };
      for (const t of res.value || []) {
        const ti = t.name || t.title || "";
        const ar = t.artists?.map((a: any) => a.name).join(", ") || t.artist || "";
        const key = _normalizeTrackKey(ti, ar);
        if (seen.has(key)) continue;
        seen.add(key);
        const score = _scoreCandidate({
          title: ti,
          artist: ar,
          explicit: typeof t.explicit === "boolean" ? t.explicit : null,
          seedArtist: promptSeed.artist,
          existing,
          recentHistory,
          recentArtists,
        });
        if (score <= -999) continue;
        candidates.push({
          key,
          score,
          item: {
            title: ti,
            artist: ar,
            artwork: t.album?.images?.[0]?.url || t.image || "",
            source: source || "auto",
          }
        });
      }
    });

    if (fulfilled === 0) {
      _setAutoFlowStatus({ state: "error", added: 0, lastError: "No sources responded" });
      return;
    }

    candidates.sort((a, b) => b.score - a.score);
    const collected = candidates.slice(0, target).map(c => c.item);

    if (collected.length > 0) {
      addManyToQueue(collected);
      _setAutoFlowStatus({ state: "added", added: collected.length, lastError: "" });
    } else {
      _setAutoFlowStatus({ state: "nomatches", added: 0, lastError: "" });
    }

    if (typeof window !== "undefined") {
      const dur = (typeof performance !== "undefined" ? performance.now() : Date.now()) - startedAt;
      if (dur > 250) console.debug(`[auto-flow] refill +${collected.length} in ${Math.round(dur)}ms (queue=${_queue.length})`);
    }
  } catch (err: any) {
    _setAutoFlowStatus({ state: "error", added: 0, lastError: err?.message || "Refill failed" });
  }
  finally {
    _autoRefillInFlight = false;
    setTimeout(() => {
      if (_autoFlowStatus.state === "refilling") _setAutoFlowStatus({ state: "idle", added: 0, lastError: "" });
    }, 300);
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
  let idx: number;
  if (_shuffleEnabled) {
    // Shuffle: pick a random track (prefer manual over auto)
    const manualIndices = _queue.map((q, i) => q.source !== "auto" ? i : -1).filter(i => i >= 0);
    if (manualIndices.length > 0) {
      idx = manualIndices[Math.floor(Math.random() * manualIndices.length)];
    } else {
      idx = Math.floor(Math.random() * _queue.length);
    }
  } else {
    const manualIdx = _queue.findIndex(q => q.source !== "auto");
    idx = manualIdx >= 0 ? manualIdx : 0;
  }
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

  // Keep auto station feeling endless: two-stage refill strategy
  if (_autoStationEnabled) {
    const plan = _refillPlan(_queue.length, _autoFlowSettings.refillSize);
    if (plan.desired > 0) {
      const now = loadState();
      if (now?.title && now?.artist) {
        void _fetchAndQueueSimilar(now.title, now.artist, "auto", plan.desired);
      }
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
    if (_player && _player.loadVideoById) {
      if (restore) {
        try { _player.cueVideoById(videoId); } catch { try { _player.loadVideoById(videoId); } catch {} }
      } else {
        try { _player.loadVideoById(videoId); return; } catch {}
      }
      return;
    }
    const host = document.getElementById("mp-yt-host");
    if (host) { const old = document.getElementById("mp-yt-player"); if (old) old.remove(); const d = document.createElement("div"); d.id = "mp-yt-player"; host.appendChild(d); }
    _player = new (window as any).YT.Player("mp-yt-player", {
      videoId, height: "100%", width: "100%",
      playerVars: { autoplay: restore ? 0 : 1, controls: 0, rel: 0, playsinline: 1, disablekb: 1 },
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
            if (_repeatMode === "one") {
              // Repeat current track
              try { _player?.seekTo(0, true); _player?.playVideo(); } catch {}
            } else if (_repeatMode === "all" && _queue.length === 0) {
              // Re-queue from history to loop
              const cur = loadState();
              if (_history.length > 0) {
                _history.forEach(h => _queue.push({ videoId: h.videoId, title: h.title, artist: h.artist, artwork: h.artwork, source: "auto" }));
                _saveQueue();
              }
              _playNextInQueue();
            } else {
              _playNextInQueue();
            }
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
  if (_isDirectMode()) return getNativePlayerState();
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
    @keyframes npAmbientShift { 0% { transform: translate(0,0) scale(1); } 33% { transform: translate(30px,-20px) scale(1.1); } 66% { transform: translate(-20px,30px) scale(0.95); } 100% { transform: translate(0,0) scale(1); } }
    @keyframes npAmbientShift2 { 0% { transform: translate(0,0) scale(1.05); } 50% { transform: translate(-40px,20px) scale(0.9); } 100% { transform: translate(0,0) scale(1.05); } }
    @keyframes npAmbientShift3 { 0% { transform: translate(10px,10px) scale(0.95); } 50% { transform: translate(25px,-25px) scale(1.1); } 100% { transform: translate(10px,10px) scale(0.95); } }
    @keyframes npDustFloat { 0% { transform: translateY(0) translateX(0); opacity: 0; } 10% { opacity: var(--dust-opacity, 0.2); } 90% { opacity: var(--dust-opacity, 0.2); } 100% { transform: translateY(calc(-100vh - 20px)) translateX(var(--dust-drift, 20px)); opacity: 0; } }
    @keyframes npHeartBurst { 0% { transform: scale(0); opacity: 1; } 30% { transform: scale(1.3); opacity: 1; } 60% { transform: scale(1); opacity: 1; } 100% { transform: scale(0); opacity: 0; } }
    @keyframes npGlowPulse { 0%, 100% { transform: scale(1); opacity: 0.5; } 50% { transform: scale(1.08); opacity: 0.8; } }
    @keyframes npCrossfadePulse { 0%, 100% { opacity: 0.7; } 50% { opacity: 1; } }
    @keyframes npFadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
  `;
  document.head.appendChild(s);
}

const DYNAMIC_EQ_BAR_COUNT = 28;
const DYNAMIC_EQ_IDLE_FPS = 5;
const DYNAMIC_EQ_ACTIVE_FPS = 30;

function _captureReadOnlyStream(el: HTMLMediaElement): MediaStream | null {
  try {
    const anyEl = el as any;
    if (typeof anyEl.captureStream === "function") return anyEl.captureStream();
    if (typeof anyEl.mozCaptureStream === "function") return anyEl.mozCaptureStream();
  } catch {}
  return null;
}

function _isEqContainerVisible(el: HTMLElement | null) {
  if (!el || !document.body.contains(el)) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return false;
  return rect.bottom >= 0 && rect.top <= window.innerHeight;
}

function _applyEqBars(bars: Array<HTMLElement | null>, heights: Float32Array, paused: boolean) {
  const len = Math.min(bars.length, heights.length);
  for (let i = 0; i < len; i++) {
    const node = bars[i];
    if (!node) continue;

    const target = Math.max(7, Math.min(96, heights[i]));
    const prev = Number(node.dataset.eqPrev || target);
    const smooth = Number(node.dataset.eqSmooth || (paused ? "0.22" : "0.34"));
    const next = prev + (target - prev) * smooth;
    node.dataset.eqPrev = `${next}`;

    const depth = Number(node.dataset.eqDepth || "0");
    const depthDim = Math.max(0, Math.min(0.18, depth * 0.08));
    const opacity = paused ? 0.38 - depthDim : 0.95 - depthDim;

    node.style.height = `${next}%`;
    node.style.opacity = `${Math.max(0.24, opacity)}`;
    node.style.transform = `translateY(${depth * 1.6}px)`;
  }
}

// ── INLINE STASH LIST (for full-screen mode) ──
function FullScreenStashList({ track, onClose }: { track: { title: string; artist: string; artwork?: string; videoId?: string; spotify_id?: string }; onClose: () => void }) {
  const [playlists, setPlaylists] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try { const pls = await api.localPlaylists().catch(() => []); setPlaylists(Array.isArray(pls) ? pls : []); } catch {}
      setLoading(false);
    })();
  }, []);

  const stashTo = async (plId: number, plName: string) => {
    try {
      await api.saveFromResults({ source: "mini-player", playlist_id: plId, tracks: [{ spotify_id: track.spotify_id || track.videoId || "", title: track.title, artist: track.artist, artwork: track.artwork || "" }] });
      setToast(`Added to ${plName}`);
      setTimeout(() => setToast(null), 2000);
      try { window.dispatchEvent(new CustomEvent("playlist-updated", { detail: { playlistId: plId } })); } catch {}
    } catch { setToast("Failed to add"); setTimeout(() => setToast(null), 2000); }
  };

  return (
    <>
      {toast && <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[10005] px-5 py-2.5 rounded-xl text-sm font-bold" style={{ background: "rgba(34,197,94,0.2)", border: "1px solid rgba(34,197,94,0.3)", color: "#22c55e" }}>{toast}</div>}
      <div className="flex-1 overflow-y-auto px-3 py-3 pretty-scroll">
        <p className="text-[11px] font-bold tracking-widest px-2 mb-3" style={{ color: "rgba(255,255,255,0.35)" }}>YOUR PLAYLISTS</p>
        {loading ? <div className="text-center py-8 text-white/50">Loading…</div> : playlists.length === 0 ? <div className="text-center py-8 text-white/50">No playlists yet.</div> : (
          <div className="space-y-1">
            {playlists.map((pl: any) => (
              <div key={pl.id} className="flex items-center gap-3 px-3 py-3 rounded-xl cursor-pointer transition-all hover:bg-white/[0.06]" style={{ border: "1px solid rgba(255,255,255,0.06)" }} onClick={() => stashTo(pl.id, pl.name)}>
                <div className="w-10 h-10 rounded-lg shrink-0 flex items-center justify-center" style={{ background: "rgba(168,85,247,0.08)" }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(168,85,247,0.5)" strokeWidth="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold truncate">{pl.name}</p>
                  <p className="text-[12px]" style={{ color: "rgba(255,255,255,0.4)" }}>{pl.track_count || 0} tracks</p>
                </div>
                <div className="w-9 h-9 rounded-full flex items-center justify-center opacity-60 hover:opacity-100 transition-all" style={{ background: "rgba(168,85,247,0.15)", border: "1px solid rgba(168,85,247,0.3)" }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#c084fc" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

// ── REACT COMPONENT ──
export default function MiniPlayer() {
  const [state, setState] = useState<MiniPlayerState | null>(null);
  const [mode, setMode] = useState<MiniPlayerMode>("audio");
  const [visible, setVisible] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [showQueue, setShowQueue] = useState(false);
  const [queueVersion, setQueueVersion] = useState(0);
  const [autoStationEnabled, setAutoStationEnabled] = useState(_autoStationEnabled);
  const [renderTick, setRenderTick] = useState(0);
  const renderTickRef = useRef(0);
  const wasPlayingBeforeScrubRef = useRef(false);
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
      if (saved.directUrl) {
        // Restore native audio (don't auto-play on page load)
        _nativeOnStateUpdate = () => setRenderTick(++renderTickRef.current);
      } else if (_currentVideoId !== saved.videoId) {
        loadVideo(saved.videoId, () => setRenderTick(++renderTickRef.current), true);
      } else {
        _onStateUpdate = () => setRenderTick(++renderTickRef.current);
        startTimer();
      }
    }
    const handler = (s: MiniPlayerState) => {
      setState(s); setMode(s.mode || loadMode()); setVisible(true); setCollapsed(false);
      if (s.directUrl) {
        // Direct audio mode — set up native audio state updates
        _nativeOnStateUpdate = () => setRenderTick(++renderTickRef.current);
      } else {
        loadVideo(s.videoId, () => setRenderTick(++renderTickRef.current));
      }
    };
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

  const [shuffleOn, setShuffleOn] = useState(_shuffleEnabled);
  const [repeat, setRepeat] = useState<RepeatMode>(_repeatMode);
  const [showHistory, setShowHistory] = useState(false);
  const [showLyrics, setShowLyrics] = useState(false);
  const [nowPlayingFull, setNowPlayingFull] = useState(false);
  // ── KEYBOARD SHORTCUTS ──
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      // Don't hijack when typing in inputs
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || (e.target as HTMLElement)?.isContentEditable) return;
      if (!visible || !state) return;

      switch (e.code) {
        case "Space":
          e.preventDefault();
          togglePlay();
          break;
        case "ArrowRight":
          if (e.shiftKey) { skipNext(); } // Shift+→ = next track
          else if (_isDirectMode() && _nativeAudio && ps.duration) { _nativeAudio.currentTime = Math.min(ps.currentTime + 10, ps.duration); }
          else { if (_player && ps.duration) _player.seekTo(Math.min(ps.currentTime + 10, ps.duration), true); } // → = +10s
          break;
        case "ArrowLeft":
          if (e.shiftKey) { skipPrev(); } // Shift+← = prev track
          else if (_isDirectMode() && _nativeAudio) { _nativeAudio.currentTime = Math.max(ps.currentTime - 10, 0); }
          else { if (_player) _player.seekTo(Math.max(ps.currentTime - 10, 0), true); } // ← = -10s
          break;
        case "KeyN":
          e.preventDefault();
          skipNext();
          break;
        case "KeyP":
          e.preventDefault();
          skipPrev();
          break;
        case "KeyM":
          e.preventDefault();
          changeVolume(vol > 0 ? 0 : 80);
          break;
        case "KeyS":
          if (!e.ctrlKey && !e.metaKey) { e.preventDefault(); setShuffleOn(toggleShuffle()); }
          break;
        case "KeyR":
          if (!e.ctrlKey && !e.metaKey) { e.preventDefault(); setRepeat(cycleRepeat()); }
          break;
        case "KeyL":
          if (!e.ctrlKey && !e.metaKey) { e.preventDefault(); toggleLikeCurrent(); }
          break;
        case "Escape":
          setShowQueue(false); setMiniMenu(false); setStashOpen(false); setShowHistory(false); setShowArtistPicker(false); setShowShortcuts(false);
          break;
        case "ArrowUp":
          if (e.shiftKey) { e.preventDefault(); changeVolume(Math.min(vol + 10, 100)); }
          break;
        case "ArrowDown":
          if (e.shiftKey) { e.preventDefault(); changeVolume(Math.max(vol - 10, 0)); }
          break;
      }
      // '?' key for shortcut overlay (Shift+/ or Shift+?)
      if ((e.key === "?" || (e.shiftKey && e.code === "Slash")) && nowPlayingFull) {
        e.preventDefault();
        setShowShortcuts(prev => !prev);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });

  const [showArtistPicker, setShowArtistPicker] = useState(false);
  const [artistImages, setArtistImages] = useState<Record<string, string>>({});

  // ── TASK 1: Extract dominant colors from album art ──
  const [dominantColors, setDominantColors] = useState<string[]>([]);
  const lastArtworkRef = useRef<string>("");
  useEffect(() => {
    const artUrl = state?.artwork;
    if (!artUrl || artUrl === lastArtworkRef.current) return;
    lastArtworkRef.current = artUrl;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 64;
        canvas.height = 64;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 64, 64);
        const data = ctx.getImageData(0, 0, 64, 64).data;
        // Sample regions: top-left, center, bottom-right
        const regions = [
          { x: 8, y: 8 }, { x: 32, y: 32 }, { x: 52, y: 52 }
        ];
        const colors = regions.map(({ x, y }) => {
          let r = 0, g = 0, b = 0, count = 0;
          for (let dy = -4; dy <= 4; dy++) {
            for (let dx = -4; dx <= 4; dx++) {
              const px = Math.max(0, Math.min(63, x + dx));
              const py = Math.max(0, Math.min(63, y + dy));
              const idx = (py * 64 + px) * 4;
              r += data[idx]; g += data[idx + 1]; b += data[idx + 2];
              count++;
            }
          }
          return `${Math.round(r / count)}, ${Math.round(g / count)}, ${Math.round(b / count)}`;
        });
        setDominantColors(colors);
      } catch { setDominantColors([]); }
    };
    img.onerror = () => setDominantColors([]);
    img.src = artUrl;
  }, [state?.artwork]);

  // ── TASK 6: Double-tap to like (state only, handler defined after toggleLikeCurrent) ──
  const [showHeartBurst, setShowHeartBurst] = useState(false);
  const lastTapRef = useRef(0);

  // ── TASK 7: Swipe down to dismiss state ──
  const [swipeDownY, setSwipeDownY] = useState(0);
  const swipeDownStartRef = useRef<{ y: number; time: number } | null>(null);

  // ── TASK 5: Swipe left/right to skip state ──
  const [swipeX, setSwipeX] = useState(0);
  const swipeStartRef = useRef<{ x: number; y: number; time: number; isVinyl: boolean } | null>(null);

  // ── TASK 10: Share toast ──
  const [shareToast, setShareToast] = useState(false);

  // ── TASK 13: Keyboard shortcut overlay ──
  const [showShortcuts, setShowShortcuts] = useState(false);

  const dynamicEqMainBarsRef = useRef<Array<HTMLDivElement | null>>([]);
  const dynamicEqFullBarsRef = useRef<Array<HTMLDivElement | null>>([]);
  const dynamicEqMainWrapRef = useRef<HTMLDivElement | null>(null);
  const dynamicEqFullWrapRef = useRef<HTMLDivElement | null>(null);
  const dynamicEqLoopRef = useRef<{
    raf: number;
    lastTs: number;
    phase: number;
    ctx: AudioContext | null;
    analyser: AnalyserNode | null;
    streamSource: MediaStreamAudioSourceNode | null;
    stream: MediaStream | null;
    bins: any;
    heights: Float32Array;
    mediaEl: HTMLMediaElement | null;
  }>({
    raf: 0,
    lastTs: 0,
    phase: 0,
    ctx: null,
    analyser: null,
    streamSource: null,
    stream: null,
    bins: null,
    heights: new Float32Array(DYNAMIC_EQ_BAR_COUNT),
    mediaEl: null,
  });

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ps = useMemo(() => getPlayerState(), [renderTick]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const queue = useMemo(() => getQueue(), [renderTick, queueVersion]);

  useEffect(() => {
    const loop = dynamicEqLoopRef.current;
    const cleanAudioTap = () => {
      try { loop.streamSource?.disconnect(); } catch {}
      try { loop.analyser?.disconnect(); } catch {}
      try { loop.stream?.getTracks?.().forEach(t => t.stop()); } catch {}
      try { loop.ctx?.close?.(); } catch {}
      loop.streamSource = null;
      loop.analyser = null;
      loop.bins = null;
      loop.stream = null;
      loop.ctx = null;
      loop.mediaEl = null;
    };

    const ensureAnalyser = () => {
      if (loop.analyser) return true;
      try {
        // For native/direct audio, use _nativeAudio directly with createMediaElementSource
        const isDirect = _isDirectMode() && _nativeAudio;
        const mediaEl = isDirect ? _nativeAudio : document.querySelector("audio, video") as HTMLMediaElement | null;
        if (!mediaEl) return false;

        const Ctor = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext | undefined;
        if (!Ctor) return false;
        loop.ctx = new Ctor();
        loop.mediaEl = mediaEl;

        if (isDirect) {
          // For HTML5 Audio we own, use createMediaElementSource (more reliable)
          const source = loop.ctx.createMediaElementSource(mediaEl);
          loop.analyser = loop.ctx.createAnalyser();
          loop.analyser.fftSize = 256;
          loop.analyser.smoothingTimeConstant = 0.72;
          source.connect(loop.analyser);
          loop.analyser.connect(loop.ctx.destination); // must reconnect to output
          loop.bins = new Uint8Array(loop.analyser.frequencyBinCount);
          if (loop.ctx.state === "suspended") void loop.ctx.resume().catch(() => {});
          return true;
        }

        const stream = _captureReadOnlyStream(mediaEl);
        if (!stream || !stream.getAudioTracks().length) return false;

        loop.stream = stream;
        loop.streamSource = loop.ctx.createMediaStreamSource(stream);
        loop.analyser = loop.ctx.createAnalyser();
        loop.analyser.fftSize = 256;
        loop.analyser.smoothingTimeConstant = 0.72;
        loop.streamSource.connect(loop.analyser);
        loop.bins = new Uint8Array(loop.analyser.frequencyBinCount);
        if (loop.ctx.state === "suspended") void loop.ctx.resume().catch(() => {});
        return true;
      } catch {
        cleanAudioTap();
        return false;
      }
    };

    const tick = (ts: number) => {
      loop.raf = requestAnimationFrame(tick);
      const activeMode = mode === "dynamic-eq";
      const hasVisibleEq = _isEqContainerVisible(dynamicEqMainWrapRef.current) || _isEqContainerVisible(dynamicEqFullWrapRef.current);
      const shouldRun = activeMode && visible && !collapsed && hasVisibleEq;
      const paused = !ps.playing;
      const hidden = document.hidden;
      const targetFps = shouldRun && !paused && !hidden ? DYNAMIC_EQ_ACTIVE_FPS : DYNAMIC_EQ_IDLE_FPS;
      const minDelta = 1000 / targetFps;
      if (ts - loop.lastTs < minDelta) return;
      loop.lastTs = ts;

      const heights = loop.heights;
      const usingAnalyser = ensureAnalyser();
      if (usingAnalyser && loop.analyser && loop.bins && !paused && !hidden) {
        (loop.analyser as any).getByteFrequencyData(loop.bins);
        const bins = loop.bins;
        const len = bins.length;
        const lowEnd = Math.max(1, Math.floor(len * 0.2));
        const midEnd = Math.max(lowEnd + 1, Math.floor(len * 0.58));

        let low = 0, mid = 0, high = 0;
        for (let i = 0; i < lowEnd; i++) low += bins[i];
        for (let i = lowEnd; i < midEnd; i++) mid += bins[i];
        for (let i = midEnd; i < len; i++) high += bins[i];

        const lowNorm = (low / lowEnd) / 255;
        const midNorm = (mid / Math.max(1, midEnd - lowEnd)) / 255;
        const highNorm = (high / Math.max(1, len - midEnd)) / 255;

        loop.phase += 0.05;
        for (let i = 0; i < DYNAMIC_EQ_BAR_COUNT; i++) {
          const norm = i / DYNAMIC_EQ_BAR_COUNT;
          const isLow = norm < 0.33;
          const isMid = norm >= 0.33 && norm < 0.7;
          const band = isLow ? lowNorm : (isMid ? midNorm : highNorm);
          const travel = 0.65 + 0.35 * Math.sin(loop.phase + i * 0.32);
          const detail = 0.85 + 0.15 * Math.sin(loop.phase * 1.9 + i * 0.67);
          const base = isLow ? 17 : (isMid ? 13 : 10);
          const range = isLow ? 72 : (isMid ? 60 : 48);
          heights[i] = base + band * range * travel * detail;
        }
      } else {
        loop.phase += paused || hidden ? 0.02 : 0.065;
        const baseBoost = paused || hidden ? 0.26 : 1;
        for (let i = 0; i < DYNAMIC_EQ_BAR_COUNT; i++) {
          const lane = i / Math.max(1, DYNAMIC_EQ_BAR_COUNT - 1);
          const norm = i / DYNAMIC_EQ_BAR_COUNT;
          const isLow = norm < 0.33;
          const isMid = norm >= 0.33 && norm < 0.7;
          const bass = Math.sin(loop.phase * 0.92 + i * 0.22) * 0.5 + 0.5;
          const mid = Math.sin(loop.phase * 1.7 + i * 0.64) * 0.5 + 0.5;
          const high = Math.sin(loop.phase * 3.4 + i * 1.2) * 0.5 + 0.5;
          const bandSignal = isLow ? bass : (isMid ? mid : high);
          const groupEnvelope = isLow ? 0.95 : (isMid ? 0.8 : 0.64);
          const travel = 0.62 + 0.38 * Math.sin(lane * Math.PI * 1.45 + loop.phase * 0.55);
          const base = isLow ? 18 : (isMid ? 14 : 10);
          const dynamicRange = isLow ? 68 : (isMid ? 56 : 44);
          heights[i] = base + bandSignal * groupEnvelope * travel * dynamicRange * baseBoost;
        }
      }

      _applyEqBars(dynamicEqMainBarsRef.current, heights, paused || hidden);
      _applyEqBars(dynamicEqFullBarsRef.current, heights, paused || hidden);
    };

    loop.raf = requestAnimationFrame(tick);
    const onVisibility = () => {
      if (!document.hidden) loop.lastTs = 0;
      if (loop.ctx && loop.ctx.state === "suspended") void loop.ctx.resume().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(loop.raf);
      document.removeEventListener("visibilitychange", onVisibility);
      cleanAudioTap();
    };
  }, [mode, visible, collapsed, ps.playing]);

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

  // ── TASK 6: Double-tap handler (must be after toggleLikeCurrent) ──
  const handleVinylDoubleTap = useCallback(() => {
    const now = Date.now();
    if (now - lastTapRef.current < 350) {
      toggleLikeCurrent();
      setShowHeartBurst(true);
      setTimeout(() => setShowHeartBurst(false), 850);
      lastTapRef.current = 0;
    } else {
      lastTapRef.current = now;
    }
  }, [toggleLikeCurrent]);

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

  const togglePlay = () => {
    if (_isDirectMode() && _nativeAudio) {
      if (ps.playing) _nativeAudio.pause(); else _nativeAudio.play().catch(() => {});
      setTimeout(() => setRenderTick(++renderTickRef.current), 100);
      return;
    }
    if (!_player) return; if (ps.playing) _player.pauseVideo(); else _player.playVideo(); setTimeout(() => setRenderTick(++renderTickRef.current), 100);
  };
  const seek = (pct: number) => {
    if (_isDirectMode() && _nativeAudio && ps.duration) { _nativeAudio.currentTime = (pct / 100) * ps.duration; return; }
    if (_player && ps.duration) _player.seekTo((pct / 100) * ps.duration, true);
  };
  const changeVolume = (v: number) => {
    setVol(v);
    if (_isDirectMode() && _nativeAudio) { _nativeAudio.volume = v / 100; return; }
    if (_player) _player.setVolume(v);
  };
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
    if (ps.currentTime > 3) {
      if (_isDirectMode() && _nativeAudio) { _nativeAudio.currentTime = 0; return; }
      if (_player) _player.seekTo(0, true); return;
    }
    if (_history.length > 0) {
      const prev = _history.pop()!;
      _saveHistory();
      // Push current track to front of queue so we can skip forward again
      const cur = loadState();
      if (cur?.videoId) _queue.unshift({ videoId: cur.videoId, title: cur.title, artist: cur.artist, artwork: cur.artwork, source: "auto" });
      _saveQueue();
      if (prev.videoId) playInMiniPlayer(prev.videoId, prev.title, prev.artist, prev.artwork);
      else _searchAndPlay(prev.title, prev.artist, prev.artwork);
    } else {
      if (_isDirectMode() && _nativeAudio) { _nativeAudio.currentTime = 0; return; }
      if (_player) _player.seekTo(0, true);
    }
  };
  const setPlayerMode = (next: MiniPlayerMode) => {
    setMode(next);
    try { localStorage.setItem(MODE_KEY, next); } catch {}
    if (state) saveState({ ...state, mode: next });
  };
  const close = () => {
    setVisible(false);
    if (_isDirectMode() && _nativeAudio) { _nativeAudio.pause(); _nativeAudio.src = ""; }
    if (_player) try { _player.pauseVideo(); } catch {};
  };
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
  if (!visible || !(state?.videoId || state?.directUrl)) return null;

  const isVideo = mode === "video";
  const isDynamicEq = mode === "dynamic-eq";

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
        <div className="fixed left-0 right-0 z-[9999]" style={{ bottom: "env(safe-area-inset-bottom, 0px)" }}>
          <div style={{ background: "rgba(10,8,20,0.99)", borderTop: "1px solid rgba(168,85,247,0.1)", paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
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

  // ── NOW PLAYING FULL VIEW ──
  if (nowPlayingFull) {
    const history = getHistory();
    const isFullVideo = mode === "video";
    const isFullDynamicEq = mode === "dynamic-eq";
    const nextInQueue = queue.length > 0 ? queue[0] : null;
    const timeRemaining = ps.duration > 0 ? ps.duration - ps.currentTime : Infinity;
    const showCrossfade = timeRemaining <= 15 && timeRemaining > 0 && nextInQueue !== null;

    // Swipe handlers for the full-screen container
    const handleFullPointerDown = (e: React.PointerEvent) => {
      // Ignore if on vinyl record (check class)
      const target = e.target as HTMLElement;
      const isVinyl = !!target.closest(".vinyl-record-container");
      swipeStartRef.current = { x: e.clientX, y: e.clientY, time: Date.now(), isVinyl };
      swipeDownStartRef.current = { y: e.clientY, time: Date.now() };
    };
    const handleFullPointerMove = (e: React.PointerEvent) => {
      if (!swipeStartRef.current) return;
      if (swipeStartRef.current.isVinyl) return;
      const dx = e.clientX - swipeStartRef.current.x;
      const dy = e.clientY - (swipeDownStartRef.current?.y || swipeStartRef.current.y);
      // Horizontal swipe
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10) {
        setSwipeX(dx);
        setSwipeDownY(0);
      }
      // Vertical swipe down
      if (dy > 10 && Math.abs(dy) > Math.abs(dx)) {
        setSwipeDownY(Math.max(0, dy));
        setSwipeX(0);
      }
    };
    const handleFullPointerUp = () => {
      const start = swipeStartRef.current;
      if (start && !start.isVinyl) {
        const elapsed = Date.now() - start.time;
        const velocity = swipeDownY / Math.max(elapsed, 1) * 1000;
        // Swipe down to dismiss
        if (swipeDownY > 100 || (swipeDownY > 40 && velocity > 600)) {
          setNowPlayingFull(false);
        }
        // Horizontal swipe to skip
        if (swipeX > 80) skipPrev();
        if (swipeX < -80) skipNext();
      }
      setSwipeX(0);
      setSwipeDownY(0);
      swipeStartRef.current = null;
      swipeDownStartRef.current = null;
    };

    return (
      <>
        {artistPickerEl}
        {/* TASK 13: Keyboard shortcut overlay */}
        {showShortcuts && (
          <div className="fixed inset-0 z-[10006] flex items-center justify-center" onClick={() => setShowShortcuts(false)}>
            <div className="absolute inset-0" style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(8px)" }} />
            <div className="relative z-10 rounded-2xl p-8 max-w-md w-full" style={{ background: "rgba(20,16,36,0.95)", border: "1px solid rgba(168,85,247,0.2)", boxShadow: "0 20px 60px rgba(0,0,0,0.5)" }} onClick={e => e.stopPropagation()}>
              <h2 className="text-xl font-bold mb-6 text-center">Keyboard Shortcuts</h2>
              <div className="grid grid-cols-2 gap-3">
                {[
                  ["Space", "Play / Pause"],
                  ["\u2190 \u2192", "Seek \u00b110s"],
                  ["N / P", "Next / Prev"],
                  ["S", "Shuffle"],
                  ["R", "Repeat"],
                  ["M", "Mute"],
                  ["L", "Like"],
                  ["?", "This help"],
                ].map(([key, desc]) => (
                  <div key={key} className="flex items-center gap-3">
                    <kbd className="px-2.5 py-1.5 rounded-lg text-sm font-mono font-bold shrink-0" style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)", color: "#c084fc", minWidth: 40, textAlign: "center" }}>{key}</kbd>
                    <span className="text-sm" style={{ color: "rgba(255,255,255,0.6)" }}>{desc}</span>
                  </div>
                ))}
              </div>
              <p className="text-center mt-6 text-xs" style={{ color: "rgba(255,255,255,0.2)" }}>Press ? or Esc to close</p>
            </div>
          </div>
        )}
        <div
          className="fixed inset-0 z-[10002] flex flex-col"
          style={{
            background: "linear-gradient(180deg, rgba(12,8,24,1) 0%, rgba(6,4,14,1) 100%)",
            transform: swipeDownY > 0 ? `translateY(${swipeDownY}px)` : swipeX !== 0 ? `translateX(${swipeX * 0.3}px)` : undefined,
            opacity: swipeDownY > 0 ? Math.max(0.3, 1 - swipeDownY / 400) : swipeX !== 0 ? Math.max(0.7, 1 - Math.abs(swipeX) / 500) : 1,
            transition: (swipeDownY === 0 && swipeX === 0) ? "transform 0.3s ease, opacity 0.3s ease" : "none",
          }}
          onPointerDown={handleFullPointerDown}
          onPointerMove={handleFullPointerMove}
          onPointerUp={handleFullPointerUp}
          onPointerCancel={handleFullPointerUp}
        >
          {/* TASK 12: Background video mode — blurred artwork backdrop */}
          {isFullVideo && state.artwork && (
            <div className="absolute inset-0 z-0 overflow-hidden">
              <img src={state.artwork} alt="" className="w-full h-full object-cover" style={{ filter: "blur(60px) brightness(0.3)", transform: "scale(1.3)" }} />
              <div className="absolute inset-0" style={{ background: "rgba(6,4,14,0.5)" }} />
            </div>
          )}

          {/* TASK 1: Ambient color gradient blobs */}
          {dominantColors.length >= 3 && !isFullVideo && (
            <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
              <div className="absolute rounded-full" style={{ width: "60vw", height: "60vw", top: "-10%", left: "-15%", background: `radial-gradient(circle, rgba(${dominantColors[0]}, 0.25) 0%, transparent 70%)`, animation: "npAmbientShift 12s ease-in-out infinite", filter: "blur(40px)" }} />
              <div className="absolute rounded-full" style={{ width: "50vw", height: "50vw", bottom: "-5%", right: "-10%", background: `radial-gradient(circle, rgba(${dominantColors[1]}, 0.2) 0%, transparent 70%)`, animation: "npAmbientShift2 15s ease-in-out infinite", filter: "blur(50px)" }} />
              <div className="absolute rounded-full" style={{ width: "40vw", height: "40vw", top: "30%", right: "20%", background: `radial-gradient(circle, rgba(${dominantColors[2]}, 0.15) 0%, transparent 70%)`, animation: "npAmbientShift3 18s ease-in-out infinite", filter: "blur(45px)" }} />
            </div>
          )}

          {/* TASK 2: Dust particles + warm light source */}
          <div className="absolute inset-0 z-[1] overflow-hidden pointer-events-none">
            {/* Warm light glow from upper-left */}
            <div className="absolute" style={{ top: "-5%", left: "-5%", width: "40%", height: "40%", background: "radial-gradient(circle, rgba(255,220,150,0.06) 0%, transparent 70%)", filter: "blur(30px)" }} />
            {/* Dust particles */}
            {Array.from({ length: 40 }, (_, i) => {
              const size = 1 + (i % 3);
              const left = (i * 2.5 + (i * 17) % 100) % 100;
              const delay = (i * 0.7) % 15;
              const dur = 15 + (i % 8) * 3;
              const drift = -20 + (i * 7) % 40;
              const opacity = 0.1 + (i % 4) * 0.08;
              return (
                <div key={`dust-${i}`} className="absolute rounded-full" style={{
                  width: size, height: size,
                  left: `${left}%`, bottom: `-${size + 5}px`,
                  background: i % 3 === 0 ? "rgba(255,220,150,0.7)" : "rgba(255,255,255,0.6)",
                  animation: `npDustFloat ${dur}s linear ${delay}s infinite`,
                  ["--dust-opacity" as string]: opacity,
                  ["--dust-drift" as string]: `${drift}px`,
                }} />
              );
            })}
          </div>

          {/* TASK 3: Waveform visualizer (behind controls) */}
          <div className="absolute bottom-0 left-0 right-0 z-[1] flex items-end justify-center gap-[2px] pointer-events-none" style={{ height: 80, padding: "0 10%", opacity: 0.3 }}>
            {Array.from({ length: 40 }, (_, i) => {
              const center = 20;
              const dist = Math.abs(i - center) / center;
              const t = (typeof performance !== "undefined" ? performance.now() : Date.now()) * 0.0016;
              const baseH = ps.playing ? (1 - dist * 0.7) * 50 + Math.sin(i * 0.8 + t) * 12 + Math.sin(i * 1.3 + t * 1.7) * 8 : 4;
              return (
                <div key={`bar-${i}`} className="flex-1 rounded-t-sm" style={{
                  height: Math.max(3, baseH),
                  background: `linear-gradient(to top, rgba(168,85,247,0.6), rgba(124,58,237,0.3))`,
                  transition: ps.playing ? "height 0.15s ease" : "height 0.5s ease",
                }} />
              );
            })}
          </div>
          {/* Stash Panel overlay — renders above full screen */}
          {stashOpen && (
            <div className="fixed inset-0 z-[10003]">
              <div className="absolute inset-0" style={{ background: "rgba(0,0,0,0.5)" }} onClick={() => setStashOpen(false)} />
              <div className="fixed right-0 top-0 bottom-0 z-[10004] w-[380px] flex flex-col" style={{ background: "rgba(12,10,22,0.99)", borderLeft: "1px solid rgba(168,85,247,0.15)", backdropFilter: "blur(24px)", boxShadow: "-8px 0 40px rgba(0,0,0,0.6)" }}>
                <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                  <h3 className="text-xl font-bold">Stash in Playlist</h3>
                  <button onClick={() => setStashOpen(false)} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5">
                    <svg width="14" height="14" viewBox="0 0 10 10" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5"><line x1="1" y1="1" x2="9" y2="9"/><line x1="9" y1="1" x2="1" y2="9"/></svg>
                  </button>
                </div>
                <div className="px-5 py-3" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                  <p className="text-[11px] font-bold tracking-widest mb-2" style={{ color: "rgba(168,85,247,0.75)" }}>ADDING TRACK</p>
                  <div className="flex items-center gap-3">
                    {state.artwork ? <img src={state.artwork} alt="" className="w-12 h-12 rounded-lg" /> : <div className="w-12 h-12 rounded-lg flex items-center justify-center" style={{ background: "rgba(168,85,247,0.1)" }}>♪</div>}
                    <div className="min-w-0 flex-1">
                      <p className="text-[16px] font-bold truncate">{state.title}</p>
                      <p className="text-[13px] truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{state.artist}</p>
                    </div>
                  </div>
                </div>
                <FullScreenStashList track={{ title: state.title, artist: state.artist, artwork: state.artwork, videoId: state.videoId, spotify_id: (state as any).spotify_id }} onClose={() => setStashOpen(false)} />
              </div>
            </div>
          )}
          {/* Top bar */}
          <div className="flex items-center justify-between px-8 pt-5 pb-2">
            <button onClick={() => setNowPlayingFull(false)} className="flex items-center gap-2 text-base font-bold hover:text-white transition-all" style={{ color: "rgba(255,255,255,0.5)" }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="6,9 12,15 18,9"/></svg>
              Now Playing
            </button>
          </div>
          {/* Navigation tabs — centered, prominent */}
          <div className="flex items-center justify-center gap-2 px-8 pb-4">
            <div className="flex items-center gap-1 p-1.5 rounded-2xl" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)" }}>
              {([
                { id: "player", label: "Player", icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polygon points="10,8 16,12 10,16" fill="currentColor" stroke="none"/></svg>, active: !showQueue && !showHistory && !showLyrics, onClick: () => { setShowQueue(false); setShowHistory(false); setShowLyrics(false); } },
                { id: "lyrics", label: "Lyrics", icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>, active: showLyrics, onClick: () => { setShowLyrics(!showLyrics); setShowQueue(false); setShowHistory(false); } },
                { id: "queue", label: `Queue${queue.length > 0 ? ` (${queue.length})` : ""}`, icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>, active: showQueue, onClick: () => { setShowQueue(!showQueue); setShowHistory(false); setShowLyrics(false); } },
                { id: "history", label: "History", icon: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg>, active: showHistory, onClick: () => { setShowHistory(!showHistory); setShowQueue(false); setShowLyrics(false); } },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  onClick={tab.onClick}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-[15px] font-bold transition-all hover:scale-[1.02] active:scale-95"
                  style={{
                    background: tab.active
                      ? "linear-gradient(135deg, rgba(168,85,247,0.3), rgba(139,92,246,0.2))"
                      : "transparent",
                    color: tab.active ? "#c084fc" : "rgba(255,255,255,0.4)",
                    border: tab.active ? "1px solid rgba(168,85,247,0.3)" : "1px solid transparent",
                    boxShadow: tab.active ? "0 0 20px rgba(168,85,247,0.15)" : "none",
                  }}
                >
                  <span style={{ opacity: tab.active ? 1 : 0.5 }}>{tab.icon}</span>
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* TASK 8: Lyrics overlay (behind controls, over background) */}
          {showLyrics && (
            <div className="absolute inset-0 z-[2] flex items-center justify-center pointer-events-none">
              <div className="absolute inset-0" style={{ background: "rgba(0,0,0,0.3)" }} />
              <div className="relative text-center px-12 max-w-2xl" style={{ fontSize: "clamp(20px, 3vw, 36px)", fontWeight: 700, lineHeight: 1.6, color: "rgba(255,255,255,0.3)" }}>
                <LyricsPanelComponent title={state.title} artist={state.artist} currentTime={ps.currentTime} duration={ps.duration} playing={ps.playing} onClose={() => setShowLyrics(false)} inline />
              </div>
            </div>
          )}

          {/* Main content */}
          <div className="np-full-content flex-1 flex items-center justify-center px-12 gap-16 overflow-hidden relative z-[3]">
            {/* TASK 4: Album art glow pulse + TASK 6: Double-tap + Vinyl Record */}
            <div className="shrink-0 relative" onClick={handleVinylDoubleTap}>
              {/* Glow pulse behind vinyl */}
              <div className="absolute inset-0 rounded-full pointer-events-none" style={{
                background: dominantColors.length > 0
                  ? `radial-gradient(circle, rgba(${dominantColors[0]}, ${ps.playing ? 0.35 : 0.1}) 0%, transparent 70%)`
                  : `radial-gradient(circle, rgba(168,85,247,${ps.playing ? 0.2 : 0.05}) 0%, transparent 70%)`,
                transform: "scale(1.3)",
                animation: ps.playing ? "npGlowPulse 3s ease-in-out infinite" : "none",
                transition: "opacity 0.5s ease",
                filter: "blur(20px)",
              }} />
              <VinylRecord
                artwork={state.artwork}
                playing={ps.playing}
                progress={progress}
                duration={ps.duration || 0}
                onSeek={(pct) => seek(pct)}
                onScrubStart={() => { wasPlayingBeforeScrubRef.current = ps.playing; if (ps.playing && _player) try { _player.pauseVideo(); } catch {} }}
                onScrubEnd={() => { if (wasPlayingBeforeScrubRef.current && _player) try { _player.playVideo(); } catch {} }}
                onClick={() => setNowPlayingFull(false)}
                size="min(420px, 38vw)"
              />
              {/* TASK 6: Heart burst animation */}
              {showHeartBurst && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                  <svg width="80" height="80" viewBox="0 0 24 24" fill="#a855f7" style={{ animation: "npHeartBurst 0.8s ease-out forwards" }}>
                    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                  </svg>
                </div>
              )}
            </div>

            {/* Right side */}
            <div className="np-full-right flex-1 max-w-[560px] min-w-0">
              {showLyrics ? (
                <LyricsPanelComponent title={state.title} artist={state.artist} currentTime={ps.currentTime} duration={ps.duration} playing={ps.playing} onClose={() => setShowLyrics(false)} inline />
              ) : showQueue ? (
                <div className="overflow-y-auto pretty-scroll" style={{ maxHeight: "65vh" }}>
                  <div className="text-base font-bold mb-4" style={{ color: "rgba(255,255,255,0.5)" }}>UP NEXT</div>
                  {queue.length === 0 ? <div className="text-base" style={{ color: "rgba(255,255,255,0.25)" }}>Queue is empty — play something!</div> : queue.map((q, i) => (
                    <div key={`q-${i}`} className="flex items-center gap-4 py-3 px-3 rounded-xl hover:bg-white/[0.04] cursor-pointer transition-all" onClick={() => handlePlayQueueTrack(q)}>
                      <span className="text-sm font-mono w-6 text-center" style={{ color: "rgba(255,255,255,0.25)" }}>{i + 1}</span>
                      {q.artwork ? <img src={q.artwork} alt="" className="w-12 h-12 rounded-lg object-cover" /> : <div className="w-12 h-12 rounded-lg" style={{ background: "rgba(168,85,247,0.1)" }} />}
                      <div className="min-w-0 flex-1"><div className="text-[16px] font-bold truncate">{q.title}</div><div className="text-[14px] truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{q.artist}</div></div>
                      <button onClick={(e) => { e.stopPropagation(); removeFromQueue(i); setQueueVersion(v => v + 1); }} className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10" style={{ color: "rgba(255,255,255,0.25)" }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                      </button>
                    </div>
                  ))}
                </div>
              ) : showHistory ? (
                <div className="overflow-y-auto pretty-scroll" style={{ maxHeight: "65vh" }}>
                  {/* TASK 16: Replay Session button */}
                  {history.length > 0 && (
                    <button
                      className="w-full mb-4 px-4 py-3 rounded-xl text-sm font-bold transition-all hover:scale-[1.01]"
                      style={{ background: "rgba(168,85,247,0.12)", border: "1px solid rgba(168,85,247,0.25)", color: "#c084fc" }}
                      onClick={() => {
                        if (confirm(`Add ${history.length} tracks to queue?`)) {
                          history.forEach(h => addToQueue({ videoId: h.videoId, title: h.title, artist: h.artist, artwork: h.artwork, source: "user" }));
                        }
                      }}
                    >
                      Replay today&apos;s {history.length} tracks
                    </button>
                  )}
                  <div className="text-base font-bold mb-4" style={{ color: "rgba(255,255,255,0.5)" }}>RECENTLY PLAYED</div>
                  {history.length === 0 ? <div className="text-base" style={{ color: "rgba(255,255,255,0.25)" }}>No history yet — start playing!</div> : history.map((h, i) => {
                    const titleCount = history.filter(x => x.title === h.title && x.artist === h.artist).length;
                    return (
                    <div key={`h-${i}`} className="flex items-center gap-4 py-3 px-3 rounded-xl hover:bg-white/[0.04] cursor-pointer transition-all group" onClick={() => { if (h.videoId) playInMiniPlayer(h.videoId, h.title, h.artist, h.artwork); }}>
                      {h.artwork ? <img src={h.artwork} alt="" className="w-10 h-10 rounded-lg object-cover" /> : <div className="w-10 h-10 rounded-lg" style={{ background: "rgba(168,85,247,0.1)" }} />}
                      <div className="min-w-0 flex-1">
                        <div className="text-[16px] font-bold truncate">{h.title}</div>
                        <div className="flex items-center gap-2">
                          <span className="text-[14px] truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{h.artist}</span>
                          {titleCount > 1 && <span className="text-[11px] px-1.5 py-0.5 rounded-full font-bold shrink-0" style={{ background: "rgba(168,85,247,0.15)", color: "#c084fc" }}>{titleCount}x</span>}
                        </div>
                      </div>
                      <button onClick={(e) => { e.stopPropagation(); addToQueue({ videoId: h.videoId, title: h.title, artist: h.artist, artwork: h.artwork, source: "user" }); }} className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/10 opacity-0 group-hover:opacity-100 transition-all shrink-0" title="Add to queue">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                      </button>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="rgba(255,255,255,0.2)" className="shrink-0"><polygon points="7,3 21,12 7,21"/></svg>
                    </div>
                  );})}
                </div>
              ) : (
                <>
                  {isFullDynamicEq && (
                    <div
                      className="mb-6 p-4 rounded-2xl relative overflow-hidden"
                      style={{
                        background: "linear-gradient(180deg, rgba(88,28,135,0.16), rgba(20,10,36,0.72))",
                        border: "1px solid rgba(168,85,247,0.22)",
                        boxShadow: "inset 0 0 40px rgba(168,85,247,0.1), 0 12px 30px rgba(0,0,0,0.25)",
                      }}
                    >
                      {state.artwork && (
                        <>
                          <img
                            src={state.artwork}
                            alt=""
                            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                            style={{ opacity: 0.22, filter: "blur(6px) saturate(1.15)", transform: "scale(1.08)", mixBlendMode: "screen" }}
                          />
                          <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(180deg, rgba(7,4,14,0.15), rgba(7,4,14,0.78) 58%, rgba(7,4,14,0.92))" }} />
                          <div className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(120% 90% at 50% 100%, rgba(168,85,247,0.28), transparent 62%)" }} />
                        </>
                      )}
                      <div ref={dynamicEqFullWrapRef} className="relative z-[2] flex items-end gap-1 h-[120px] [mask-image:linear-gradient(to_top,black_85%,transparent)]">
                        {Array.from({ length: DYNAMIC_EQ_BAR_COUNT }, (_, i) => {
                          const zone = i / DYNAMIC_EQ_BAR_COUNT;
                          const fill = zone < 0.33
                            ? "linear-gradient(to top, rgba(124,58,237,0.9), rgba(236,72,153,0.78))"
                            : zone < 0.7
                              ? "linear-gradient(to top, rgba(139,92,246,0.88), rgba(56,189,248,0.78))"
                              : "linear-gradient(to top, rgba(59,130,246,0.86), rgba(125,211,252,0.76))";
                          const depth = zone < 0.33 ? 0 : zone < 0.7 ? 1 : 2;
                          return (
                            <div
                              key={`deq-full-${i}`}
                              data-eq-smooth="0.2"
                              data-eq-depth={depth}
                              ref={(el) => { dynamicEqFullBarsRef.current[i] = el; }}
                              className="relative flex-1 rounded-t-md overflow-visible"
                              style={{
                                height: "14%",
                                background: fill,
                                mixBlendMode: "screen",
                                filter: depth === 2 ? "blur(0.35px)" : "none",
                                boxShadow: depth === 0 ? "0 0 18px rgba(168,85,247,0.35)" : "0 0 10px rgba(99,102,241,0.22)",
                                transition: "height 180ms cubic-bezier(0.22,1,0.36,1), opacity 220ms ease, transform 220ms ease",
                              }}>
                              <div className="absolute -top-1 left-1/2 -translate-x-1/2 rounded-full" style={{ width: "68%", height: "2px", background: "rgba(255,255,255,0.74)", opacity: 0.65 }} />
                            </div>
                          );
                        })}
                      </div>
                      <div className="mt-3 text-[12px] font-semibold relative z-[2]" style={{ color: "rgba(196,181,253,0.92)", textShadow: "0 1px 0 rgba(0,0,0,0.5)" }}>
                        Visualizer only — does not alter audio output.
                      </div>
                    </div>
                  )}
                  {/* Track info — LARGE */}
                  <div className="mb-10">
                    <h1 className="font-black leading-tight hover:underline cursor-pointer" style={{ fontSize: "clamp(28px, 3.5vw, 48px)", letterSpacing: "-0.02em" }} onClick={handleTitleClick}>{state.title}</h1>
                    <p className="mt-3 hover:underline cursor-pointer" style={{ fontSize: "clamp(18px, 2vw, 26px)", color: "rgba(255,255,255,0.5)", fontWeight: 600 }} onClick={handleArtistClick}>{state.artist}</p>
                    {state.album && <p className="mt-1" style={{ fontSize: "16px", color: "rgba(255,255,255,0.25)" }}>{state.album}</p>}
                  </div>

                  {/* Progress bar — THICK */}
                  <div className="mb-8">
                    <div className="relative h-[6px] rounded-full group cursor-pointer" style={{ background: "rgba(255,255,255,0.08)" }}>
                      <div className="h-full rounded-full" style={{ width: `${progress}%`, background: "linear-gradient(90deg, #a855f7, #7c3aed)", transition: "width 0.3s linear" }} />
                      <input type="range" min="0" max="100" value={progress} onChange={(e) => seek(Number(e.target.value))} className="mp-bar absolute inset-0 w-full" style={{ height: "18px", marginTop: "-6px", cursor: "pointer" }} />
                    </div>
                    <div className="flex justify-between mt-2">
                      <span className="text-sm font-mono" style={{ color: "rgba(255,255,255,0.4)" }}>{fmt(ps.currentTime)}</span>
                      <span className="text-sm font-mono" style={{ color: "rgba(255,255,255,0.4)" }}>{fmt(ps.duration)}</span>
                    </div>
                  </div>

                  {/* Main Controls — LARGE */}
                  <div className="np-full-controls flex items-center justify-center gap-6 mb-8">
                    <button onClick={() => setShuffleOn(toggleShuffle())} className="w-12 h-12 rounded-full flex items-center justify-center hover:bg-white/5 relative transition-all" title="Shuffle (S)">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={shuffleOn ? "#a855f7" : "rgba(255,255,255,0.35)"} strokeWidth="2" strokeLinecap="round"><polyline points="16,3 21,3 21,8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21,16 21,21 16,21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>
                      {shuffleOn && <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full" style={{ background: "#a855f7" }} />}
                    </button>
                    <button onClick={skipPrev} className="w-14 h-14 rounded-full flex items-center justify-center hover:bg-white/5 active:scale-90 transition-all">
                      <svg width="30" height="30" viewBox="0 0 24 24" fill="rgba(255,255,255,0.8)"><polygon points="11,19 2,12 11,5"/><polygon points="22,19 13,12 22,5"/></svg>
                    </button>
                    <button onClick={togglePlay} className="w-[72px] h-[72px] rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95" style={{ background: "white" }}>
                      {ps.playing ? <svg width="30" height="30" viewBox="0 0 24 24" fill="#0a0814"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
                        : <svg width="30" height="30" viewBox="0 0 24 24" fill="#0a0814"><polygon points="8,4 21,12 8,20"/></svg>}
                    </button>
                    <button onClick={skipNext} className="w-14 h-14 rounded-full flex items-center justify-center hover:bg-white/5 active:scale-90 transition-all">
                      <svg width="30" height="30" viewBox="0 0 24 24" fill="rgba(255,255,255,0.8)"><polygon points="13,19 22,12 13,5"/><polygon points="2,19 11,12 2,5"/></svg>
                    </button>
                    <button onClick={() => setRepeat(cycleRepeat())} className="w-12 h-12 rounded-full flex items-center justify-center hover:bg-white/5 relative transition-all" title="Repeat (R)">
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={repeat !== "off" ? "#a855f7" : "rgba(255,255,255,0.35)"} strokeWidth="2" strokeLinecap="round"><polyline points="17,1 21,5 17,9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7,23 3,19 7,15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
                      {repeat === "one" && <span className="absolute text-[10px] font-black" style={{ color: "#a855f7" }}>1</span>}
                      {repeat !== "off" && <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full" style={{ background: "#a855f7" }} />}
                    </button>
                  </div>

                  {/* Secondary controls row — Volume, Like, Analyze, Stash, Audio/Video, Menu */}
                  <div className="flex items-center justify-between">
                    {/* Volume */}
                    <div className="flex items-center gap-2">
                      <button onClick={() => changeVolume(vol > 0 ? 0 : 80)} className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/5">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" strokeLinecap="round">
                          <polygon points="11,5 6,9 2,9 2,15 6,15 11,19" fill="rgba(255,255,255,0.2)"/>
                          {vol > 0 && <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>}
                          {vol > 40 && <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>}
                        </svg>
                      </button>
                      <input type="range" min="0" max="100" value={vol} onChange={(e) => changeVolume(Number(e.target.value))} className="mp-vol" style={{ width: "110px", background: `linear-gradient(to right, rgba(168,85,247,0.5) ${vol}%, rgba(255,255,255,0.08) ${vol}%)` }} />
                      <span className="text-xs font-mono w-8" style={{ color: "rgba(255,255,255,0.25)" }}>{vol}%</span>
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-2">
                      {/* Like */}
                      <button onClick={toggleLikeCurrent} className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-white/5 hover:scale-110 active:scale-90 transition-all" title={liked ? "Unlike" : "Like"}>
                        {liked ? <svg width="24" height="24" viewBox="0 0 24 24" fill="#a855f7"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                          : <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>}
                      </button>

                      {/* Add to Queue */}
                      <button onClick={() => addToQueue({ title: state.title, artist: state.artist, artwork: state.artwork || "", source: "user" })} className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-white/5 transition-all" title="Add to Queue">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                      </button>

                      {/* Stash in Playlist */}
                      <button onClick={() => { setStashOpen(true); }} className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-white/5 transition-all" title="Stash in Playlist">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14"/><rect x="3" y="3" width="18" height="18" rx="2"/></svg>
                      </button>

                      {/* AI Analyze */}
                      <button onClick={() => { setNowPlayingFull(false); openCurrentTrackAnalysis(); }} className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-white/5 transition-all" title="AI Analyze">
                        <span style={{ fontSize: "22px" }}>🧠</span>
                      </button>

                      {/* Mode toggle */}
                      <div className="flex items-center gap-1.5 p-1 rounded-2xl ml-2" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
                        <button onClick={() => setPlayerMode("audio")} className="px-4 py-1.5 text-[12px] font-bold rounded-xl transition-all min-w-[66px]"
                          style={{ background: !isFullVideo && !isFullDynamicEq ? "rgba(168,85,247,0.25)" : "transparent", color: !isFullVideo && !isFullDynamicEq ? "#c084fc" : "rgba(255,255,255,0.42)" }}>Audio</button>
                        {!state?.directUrl && <button onClick={() => { setPlayerMode("video"); setNowPlayingFull(false); }} className="px-4 py-1.5 text-[12px] font-bold rounded-xl transition-all min-w-[66px]"
                          style={{ background: isFullVideo ? "rgba(168,85,247,0.25)" : "transparent", color: isFullVideo ? "#c084fc" : "rgba(255,255,255,0.42)" }}>Video</button>}
                        <button onClick={() => setPlayerMode("dynamic-eq")} className="px-4 py-1.5 text-[12px] font-bold rounded-xl transition-all min-w-[98px]"
                          style={{ background: isFullDynamicEq ? "rgba(168,85,247,0.25)" : "transparent", color: isFullDynamicEq ? "#c084fc" : "rgba(255,255,255,0.42)" }}>Dynamic EQ</button>
                      </div>
                      {isFullDynamicEq && (
                        <div className="text-[11px] font-semibold ml-2" style={{ color: "rgba(196,181,253,0.85)" }}>
                          Visualizer only — does not alter audio output.
                        </div>
                      )}

                      {/* Meet the Artist */}
                      <button onClick={() => { setNowPlayingFull(false); handleArtistClick(); }} className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-white/5 transition-all" title="Meet the Artist">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                      </button>

                      {/* TASK 10: Share button */}
                      <button onClick={async () => {
                        const shareText = `\uD83C\uDFB5 Listening to ${state.title} by ${state.artist}`;
                        if (navigator.share) {
                          try { await navigator.share({ title: state.title, text: shareText }); } catch {}
                        } else {
                          await navigator.clipboard?.writeText(shareText);
                          setShareToast(true);
                          setTimeout(() => setShareToast(false), 2000);
                        }
                      }} className="w-11 h-11 rounded-full flex items-center justify-center hover:bg-white/5 transition-all" title="Share">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2" strokeLinecap="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16,6 12,2 8,6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
                      </button>
                    </div>
                  </div>

                  {/* TASK 11: Crossfade indicator */}
                  {showCrossfade && nextInQueue && (
                    <div className="mt-4 flex items-center gap-2 px-3 py-2 rounded-full w-fit" style={{ background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.15)", animation: "npCrossfadePulse 2s ease-in-out infinite, npFadeIn 0.5s ease" }}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="2.5" strokeLinecap="round"><polygon points="13,19 22,12 13,5"/><polygon points="2,19 11,12 2,5"/></svg>
                      <span className="text-xs font-semibold" style={{ color: "rgba(168,85,247,0.8)" }}>Up next: {nextInQueue.title}</span>
                    </div>
                  )}

                  {/* Keyboard hints */}
                  <div className="mt-8 flex flex-wrap gap-x-4 gap-y-1 text-[11px]" style={{ color: "rgba(255,255,255,0.12)" }}>
                    <span>Space: play/pause</span>
                    <span>←→: seek 10s</span>
                    <span>N/P: next/prev</span>
                    <span>S: shuffle</span>
                    <span>R: repeat</span>
                    <span>M: mute</span>
                    <span>L: like</span>
                    <span>?: shortcuts</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* TASK 9: Up Next peek at bottom */}
          {nextInQueue && (
            <div
              className="absolute bottom-0 left-0 right-0 z-[4] flex items-center justify-center pb-4 cursor-pointer group"
              onClick={skipNext}
              style={{ animation: "npFadeIn 0.5s ease" }}
            >
              <div className="flex items-center gap-3 px-5 py-3 rounded-2xl transition-all group-hover:translate-y-[-4px]" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)", backdropFilter: "blur(12px)" }}>
                {nextInQueue.artwork ? <img src={nextInQueue.artwork} alt="" className="w-10 h-10 rounded-lg object-cover" /> : <div className="w-10 h-10 rounded-lg" style={{ background: "rgba(168,85,247,0.1)" }} />}
                <div className="min-w-0">
                  <p className="text-[11px] font-bold tracking-wider" style={{ color: "rgba(255,255,255,0.3)" }}>UP NEXT</p>
                  <p className="text-sm font-semibold truncate max-w-[200px]">{nextInQueue.title}</p>
                  <p className="text-xs truncate max-w-[200px]" style={{ color: "rgba(255,255,255,0.4)" }}>{nextInQueue.artist}</p>
                </div>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="2.5" strokeLinecap="round" className="ml-2"><polyline points="9,6 15,12 9,18"/></svg>
              </div>
            </div>
          )}

          {/* TASK 10: Share toast */}
          {shareToast && (
            <div className="fixed top-6 left-1/2 -translate-x-1/2 z-[10005] px-5 py-2.5 rounded-xl text-sm font-bold" style={{ background: "rgba(34,197,94,0.2)", border: "1px solid rgba(34,197,94,0.3)", color: "#22c55e", animation: "npFadeIn 0.3s ease" }}>
              Copied!
            </div>
          )}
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
      {showLyrics && state && <LyricsPanelComponent title={state.title} artist={state.artist} currentTime={ps.currentTime} duration={ps.duration} playing={ps.playing} onClose={() => setShowLyrics(false)} />}
      {showHistory && (
        <div className="fixed right-4 z-[10001] rounded-2xl overflow-hidden shadow-2xl" style={{ bottom: "120px", width: "360px", maxHeight: "420px", background: "rgba(16,14,28,0.98)", border: "1px solid rgba(168,85,247,0.15)", backdropFilter: "blur(24px)" }}>
          <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
            <div className="flex items-center gap-2">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg>
              <span className="text-[15px] font-bold">Recently Played</span>
            </div>
            <button onClick={() => setShowHistory(false)} className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/5">
              <svg width="12" height="12" viewBox="0 0 10 10" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5"><line x1="1" y1="1" x2="9" y2="9"/><line x1="9" y1="1" x2="1" y2="9"/></svg>
            </button>
          </div>
          <div className="overflow-y-auto pretty-scroll" style={{ maxHeight: "360px" }}>
            {getHistory().length === 0 ? (
              <div className="px-5 py-8 text-center text-sm" style={{ color: "rgba(255,255,255,0.3)" }}>No history yet. Start playing!</div>
            ) : getHistory().map((h, i) => (
              <div key={`${h.videoId || h.title}-${i}`}
                className="flex items-center gap-3 px-5 py-3 hover:bg-white/[0.04] cursor-pointer transition-all"
                onClick={() => { setShowHistory(false); if (h.videoId) playInMiniPlayer(h.videoId, h.title, h.artist, h.artwork); else _searchAndPlay(h.title, h.artist, h.artwork); }}>
                {h.artwork ? <img src={h.artwork} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" /> :
                  <div className="w-10 h-10 rounded-lg shrink-0 flex items-center justify-center" style={{ background: "rgba(168,85,247,0.1)" }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
                  </div>}
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-semibold truncate">{h.title}</div>
                  <div className="text-[12px] truncate" style={{ color: "rgba(255,255,255,0.35)" }}>{h.artist}</div>
                </div>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="rgba(255,255,255,0.2)"><polygon points="7,3 21,12 7,21"/></svg>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="fixed left-0 right-0 z-[9999]" style={{ bottom: "env(safe-area-inset-bottom, 0px)" }}>
        <div style={{
          background: "linear-gradient(180deg, rgba(18,14,30,0.99) 0%, rgba(10,8,20,1) 100%)",
          borderTop: "1px solid rgba(168,85,247,0.12)",
          boxShadow: "0 -4px 40px rgba(0,0,0,0.6)",
          paddingBottom: "env(safe-area-inset-bottom, 0px)",
        }}>
          {isVideo && <div className="w-full" style={{ aspectRatio: "16/9", maxHeight: "42vh", minHeight: "220px", background: "#000" }} />}
          {isDynamicEq && (
            <div className="w-full flex flex-col justify-end" style={{ aspectRatio: "16/9", maxHeight: "42vh", minHeight: "220px", background: "linear-gradient(180deg, rgba(12,9,24,0.95), rgba(8,6,18,1))", borderBottom: "1px solid rgba(168,85,247,0.12)" }}>
              <div ref={dynamicEqMainWrapRef} className="flex-1 flex items-end justify-center gap-1 px-8 pb-5 pt-6">
                {Array.from({ length: DYNAMIC_EQ_BAR_COUNT }, (_, i) => {
                  const zone = i / DYNAMIC_EQ_BAR_COUNT;
                  const fill = zone < 0.33
                    ? "linear-gradient(to top, rgba(124,58,237,0.98), rgba(244,114,182,0.82))"
                    : zone < 0.7
                      ? "linear-gradient(to top, rgba(168,85,247,0.96), rgba(56,189,248,0.8))"
                      : "linear-gradient(to top, rgba(59,130,246,0.9), rgba(125,211,252,0.82))";
                  return (
                    <div
                      key={`deq-main-${i}`}
                      ref={(el) => { dynamicEqMainBarsRef.current[i] = el; }}
                      className="relative"
                      style={{ width: "100%", maxWidth: "12px", height: "14%", borderRadius: "999px", background: fill, opacity: ps.playing ? 0.97 : 0.4, boxShadow: "0 0 16px rgba(124,58,237,0.32)", transition: "height 100ms linear, opacity 180ms ease" }}>
                      <div className="absolute -top-[3px] left-1/2 -translate-x-1/2 rounded-full" style={{ width: "72%", height: "2px", background: "rgba(255,255,255,0.85)", opacity: 0.75 }} />
                    </div>
                  );
                })}
              </div>
              <div className="px-6 pb-4 text-center text-[12px] font-semibold" style={{ color: "rgba(196,181,253,0.9)" }}>
                Visualizer only — does not alter audio output.
              </div>
            </div>
          )}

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
              {state.artwork ? <img src={state.artwork} alt="" className="w-[72px] h-[72px] rounded-lg shadow-lg shrink-0 cursor-pointer hover:brightness-110 transition-all" onClick={() => setNowPlayingFull(true)} title="Open Now Playing" /> :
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
                <button onClick={() => setShuffleOn(toggleShuffle())} className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/5 transition-all" title={`Shuffle ${shuffleOn ? "on" : "off"} (S)`}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={shuffleOn ? "#a855f7" : "rgba(255,255,255,0.35)"} strokeWidth="2" strokeLinecap="round"><polyline points="16,3 21,3 21,8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21,16 21,21 16,21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>
                  {shuffleOn && <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full" style={{ background: "#a855f7" }} />}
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
                <button onClick={() => setRepeat(cycleRepeat())} className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/5 transition-all relative" title={`Repeat: ${repeat} (R)`}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={repeat !== "off" ? "#a855f7" : "rgba(255,255,255,0.35)"} strokeWidth="2" strokeLinecap="round"><polyline points="17,1 21,5 17,9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7,23 3,19 7,15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
                  {repeat === "one" && <span className="absolute text-[8px] font-black" style={{ color: "#a855f7", top: "50%", left: "50%", transform: "translate(-50%, -50%)" }}>1</span>}
                  {repeat !== "off" && <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full" style={{ background: "#a855f7" }} />}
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

              {/* Lyrics button */}
              <button onClick={() => { setShowLyrics(!showLyrics); if (!showLyrics) { setShowQueue(false); setShowHistory(false); setStashOpen(false); setMiniMenu(false); } }}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5 transition-all"
                style={{ color: showLyrics ? "#a855f7" : "rgba(255,255,255,0.35)" }}
                title="Lyrics">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
              </button>

              {/* History button */}
              <button onClick={() => { setShowHistory(!showHistory); if (!showHistory) { setShowQueue(false); setShowLyrics(false); setStashOpen(false); setMiniMenu(false); } }}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5 transition-all"
                style={{ color: showHistory ? "#a855f7" : "rgba(255,255,255,0.35)" }}
                title="Recently Played">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg>
              </button>

              {/* Queue button */}
              <button onClick={() => { setShowQueue(!showQueue); if (!showQueue) { setStashOpen(false); setMiniMenu(false); setShowHistory(false); } }}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5 transition-all relative"
                style={{ color: showQueue ? "#a855f7" : "rgba(255,255,255,0.35)" }}
                title={`Queue (${queue.length})`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
                {queue.length > 0 && <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center" style={{ background: "#a855f7", color: "white" }}>{queue.length > 9 ? "9+" : queue.length}</span>}
              </button>

              <div className="flex items-center gap-1 p-1 rounded-2xl" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)" }}>
                <button onClick={() => setPlayerMode("audio")} className="px-3 py-1.5 text-[11px] font-bold rounded-xl transition-all min-w-[58px]"
                  style={{ background: !isVideo && !isDynamicEq ? "rgba(168,85,247,0.25)" : "transparent", color: !isVideo && !isDynamicEq ? "#c084fc" : "rgba(255,255,255,0.4)" }}>Audio</button>
                {!state?.directUrl && <button onClick={() => setPlayerMode("video")} className="px-3 py-1.5 text-[11px] font-bold rounded-xl transition-all min-w-[58px]"
                  style={{ background: isVideo ? "rgba(168,85,247,0.25)" : "transparent", color: isVideo ? "#c084fc" : "rgba(255,255,255,0.4)" }}>Video</button>}
                <button onClick={() => setPlayerMode("dynamic-eq")} className="px-3 py-1.5 text-[11px] font-bold rounded-xl transition-all min-w-[86px]"
                  style={{ background: isDynamicEq ? "rgba(168,85,247,0.25)" : "transparent", color: isDynamicEq ? "#c084fc" : "rgba(255,255,255,0.4)" }}>Dynamic EQ</button>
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
