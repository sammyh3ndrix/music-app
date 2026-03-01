"use client";

import { playInMiniPlayer } from "@/components/MiniPlayer";
import { api } from "@/lib/api";

// Call this to play any track from anywhere - searches YouTube and sends to mini player
export async function playTrackGlobal(title: string, artist: string, artwork?: string) {
  const queries = [
    `${title} ${artist}`,
    `${title} ${artist} official audio`,
    `${title} ${artist} official music video`,
    `${title} ${artist} lyrics`,
  ];
  for (const q of queries) {
    try {
      const yt: any = await api.youtubeSearchPreview(q, 1).catch(() => null);
      const first = yt?.items?.[0];
      if (first?.video_id) {
        playInMiniPlayer(first.video_id, title, artist, artwork || first.thumbnail || "");
        return;
      }
    } catch {}
  }
}
