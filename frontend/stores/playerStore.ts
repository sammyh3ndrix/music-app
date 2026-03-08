"use client";

import { create } from "zustand";

// ── TYPES ──
export interface QueueItem {
  videoId?: string;
  title: string;
  artist: string;
  artwork?: string;
  source?: "album" | "similar" | "user" | "auto";
}

interface PlaybackState {
  videoId: string;
  title: string;
  artist: string;
  artwork: string;
  album: string;
  spotify_id: string;
  mode: "audio" | "video" | "dynamic-eq";
  playing: boolean;
  currentTime: number;
  duration: number;
  volume: number;
}

interface LikesState {
  likedTracks: any[];
  likedAlbums: any[];
}

interface PlayerStore {
  // Playback
  playback: PlaybackState;
  setPlayback: (partial: Partial<PlaybackState>) => void;

  // Queue
  queue: QueueItem[];
  autoStationEnabled: boolean;
  setQueue: (q: QueueItem[]) => void;
  addToQueue: (item: QueueItem) => void;
  removeFromQueue: (index: number) => void;
  clearQueue: () => void;
  moveInQueue: (from: number, to: number) => void;
  toggleAutoStation: () => void;
  syncQueueFromModule: () => void;

  // Likes
  likes: LikesState;
  syncLikes: () => void;
  toggleLikeTrack: (track: any) => void;
  isLikedTrack: (track: any) => boolean;

  // Panels
  showQueue: boolean;
  stashOpen: boolean;
  miniMenu: boolean;
  setShowQueue: (v: boolean) => void;
  setStashOpen: (v: boolean) => void;
  setMiniMenu: (v: boolean) => void;
}

// ── STORAGE HELPERS ──
const TRACK_LIKES_KEY = "vault_pulse_likes_v1";
const ALBUM_LIKES_KEY = "vault_album_likes_v1";

function _trackKey(t: any) {
  return String(t?.id || t?.spotify_id || `${t?.title || t?.name || ""}::${t?.artist || ""}`);
}

function loadLikedTracks(): any[] {
  try { const raw = localStorage.getItem(TRACK_LIKES_KEY); return raw ? JSON.parse(raw) : []; } catch { return []; }
}

function saveLikedTracks(tracks: any[]) {
  try { localStorage.setItem(TRACK_LIKES_KEY, JSON.stringify(tracks.slice(0, 500))); } catch {}
  try { window.dispatchEvent(new CustomEvent("vault-likes-updated")); } catch {}
}

function loadLikedAlbums(): any[] {
  try { const raw = localStorage.getItem(ALBUM_LIKES_KEY); return raw ? JSON.parse(raw) : []; } catch { return []; }
}

// ── STORE ──
export const usePlayerStore = create<PlayerStore>((set, get) => ({
  playback: {
    videoId: "", title: "", artist: "", artwork: "", album: "", spotify_id: "",
    mode: "audio", playing: false, currentTime: 0, duration: 0, volume: 80,
  },
  setPlayback: (partial) => set((s) => ({ playback: { ...s.playback, ...partial } })),

  queue: [],
  autoStationEnabled: false,
  setQueue: (q) => set({ queue: q }),
  addToQueue: (item) => set((s) => ({ queue: [...s.queue, item] })),
  removeFromQueue: (index) => set((s) => ({ queue: s.queue.filter((_, i) => i !== index) })),
  clearQueue: () => set({ queue: [] }),
  moveInQueue: (from, to) => set((s) => {
    const q = [...s.queue];
    const [item] = q.splice(from, 1);
    q.splice(to, 0, item);
    return { queue: q };
  }),
  toggleAutoStation: () => set((s) => ({ autoStationEnabled: !s.autoStationEnabled })),
  syncQueueFromModule: () => {
    // Called by MiniPlayer to push module-level queue into store for UI reads
  },

  likes: { likedTracks: [], likedAlbums: [] },
  syncLikes: () => set({ likes: { likedTracks: loadLikedTracks(), likedAlbums: loadLikedAlbums() } }),
  toggleLikeTrack: (track) => {
    const likes = loadLikedTracks();
    const key = _trackKey(track);
    const exists = likes.some((x: any) => _trackKey(x) === key);
    const next = exists ? likes.filter((x: any) => _trackKey(x) !== key) : [track, ...likes];
    saveLikedTracks(next);
    set({ likes: { ...get().likes, likedTracks: next } });
  },
  isLikedTrack: (track) => {
    const key = _trackKey(track);
    return loadLikedTracks().some((x: any) => _trackKey(x) === key);
  },

  showQueue: false,
  stashOpen: false,
  miniMenu: false,
  setShowQueue: (v) => set({ showQueue: v, ...(v ? { stashOpen: false, miniMenu: false } : {}) }),
  setStashOpen: (v) => set({ stashOpen: v, ...(v ? { showQueue: false, miniMenu: false } : {}) }),
  setMiniMenu: (v) => set({ miniMenu: v, ...(v ? { stashOpen: false } : {}) }),
}));

// ── SELECTOR HOOKS ──
export const usePlayback = () => usePlayerStore((s) => s.playback);
export const useQueue = () => usePlayerStore((s) => s.queue);
export const useLikes = () => usePlayerStore((s) => s.likes);
export const usePanels = () => usePlayerStore((s) => ({
  showQueue: s.showQueue,
  stashOpen: s.stashOpen,
  miniMenu: s.miniMenu,
  setShowQueue: s.setShowQueue,
  setStashOpen: s.setStashOpen,
  setMiniMenu: s.setMiniMenu,
}));
