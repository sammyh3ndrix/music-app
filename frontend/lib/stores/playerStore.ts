import { create } from "zustand";

export interface Track {
  id: string;
  title: string;
  artist: string;
  artwork?: string;
  preview_url?: string;
}

interface PlayerState {
  currentTrack: Track | null;
  queue: Track[];
  isPlaying: boolean;
  volume: number;

  play: (track: Track) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  addToQueue: (track: Track) => void;
  nextTrack: () => void;
  setVolume: (vol: number) => void;
  clearQueue: () => void;
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  currentTrack: null,
  queue: [],
  isPlaying: false,
  volume: 0.7,

  play: (track) => set({ currentTrack: track, isPlaying: true }),

  pause: () => set({ isPlaying: false }),

  resume: () => set({ isPlaying: true }),

  stop: () => set({ currentTrack: null, isPlaying: false }),

  addToQueue: (track) => set((state) => ({ queue: [...state.queue, track] })),

  nextTrack: () => {
    const { queue } = get();
    if (queue.length > 0) {
      const [next, ...rest] = queue;
      set({ currentTrack: next, queue: rest, isPlaying: true });
    } else {
      set({ currentTrack: null, isPlaying: false });
    }
  },

  setVolume: (vol) => set({ volume: Math.max(0, Math.min(1, vol)) }),

  clearQueue: () => set({ queue: [] }),
}));
