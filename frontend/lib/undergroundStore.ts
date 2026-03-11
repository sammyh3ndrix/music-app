import { create } from "zustand";

type DiscoveryMode = "tracks" | "artists" | "albums";
type SortMode = "best" | "underground" | "similar" | "popular";

interface UndergroundState {
  // Mode
  mode: DiscoveryMode;
  setMode: (m: DiscoveryMode) => void;

  // Track mode
  seedTrack: any | null;
  setSeedTrack: (t: any | null) => void;
  trackResults: any | null;
  setTrackResults: (r: any | null) => void;

  // Artist mode
  seedArtist: any | null;
  setSeedArtist: (a: any | null) => void;
  artistResults: any[];
  setArtistResults: (r: any[]) => void;

  // Album mode
  seedAlbum: any | null;
  setSeedAlbum: (a: any | null) => void;
  albumResults: any[];
  setAlbumResults: (r: any[]) => void;
  albumPage: number;
  setAlbumPage: (p: number) => void;

  // Shared
  maxFollowers: number;
  setMaxFollowers: (n: number) => void;
  sortMode: SortMode;
  setSortMode: (s: SortMode) => void;
  showReasons: boolean;
  setShowReasons: (b: boolean) => void;

  // Reset
  resetAll: () => void;
}

const initialState = {
  mode: "tracks" as DiscoveryMode,
  seedTrack: null,
  trackResults: null,
  seedArtist: null,
  artistResults: [],
  seedAlbum: null,
  albumResults: [],
  albumPage: 0,
  maxFollowers: 250000,
  sortMode: "best" as SortMode,
  showReasons: true,
};

export const useUndergroundStore = create<UndergroundState>((set) => ({
  ...initialState,
  setMode: (m) => set({ mode: m }),
  setSeedTrack: (t) => set({ seedTrack: t }),
  setTrackResults: (r) => set({ trackResults: r }),
  setSeedArtist: (a) => set({ seedArtist: a }),
  setArtistResults: (r) => set({ artistResults: r }),
  setSeedAlbum: (a) => set({ seedAlbum: a }),
  setAlbumResults: (r) => set({ albumResults: r }),
  setAlbumPage: (p) => set({ albumPage: p }),
  setMaxFollowers: (n) => set({ maxFollowers: n }),
  setSortMode: (s) => set({ sortMode: s }),
  setShowReasons: (b) => set({ showReasons: b }),
  resetAll: () => set(initialState),
}));
