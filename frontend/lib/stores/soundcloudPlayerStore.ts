import { create } from "zustand";

export interface SCTrack {
  id: number | string;
  title: string;
  artist: string;
  artwork?: string;
  permalink_url: string;
  duration_ms?: number;
}

interface SCPlayerState {
  track: SCTrack | null;
  visible: boolean;
  play: (track: SCTrack) => void;
  close: () => void;
}

export const useSCPlayerStore = create<SCPlayerState>((set) => ({
  track: null,
  visible: false,
  play: (track) => set({ track, visible: true }),
  close: () => set({ visible: false, track: null }),
}));
