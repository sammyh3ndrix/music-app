import { create } from "zustand";

export interface SpotifyTrack {
  spotify_id: string;
  title: string;
  artist: string;
  artwork?: string;
  spotify_url?: string;
}

interface SpotifyPlayerState {
  track: SpotifyTrack | null;
  visible: boolean;
  play: (track: SpotifyTrack) => void;
  close: () => void;
}

export const useSpotifyPlayerStore = create<SpotifyPlayerState>((set) => ({
  track: null,
  visible: false,
  play: (track) => set({ track, visible: true }),
  close: () => set({ visible: false, track: null }),
}));
