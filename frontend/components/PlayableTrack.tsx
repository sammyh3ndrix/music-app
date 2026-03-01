"use client";

import { playInMiniPlayer } from "@/components/MiniPlayer";
import { api } from "@/lib/api";

// Call this to play any track from anywhere - searches YouTube and sends to mini player
export async function playTrackGlobal(title: string, artist: string, artwork?: string) {
  try {
    const yt: any = await api.youtubeSearchPreview(`${title} ${artist} official audio`, 1).catch(() => null);
    const first = yt?.items?.[0];
    if (first?.video_id) {
      playInMiniPlayer(first.video_id, title, artist, artwork || first.thumbnail || "");
      return;
    }
  } catch {}
  // Fallback: try with "music video" 
  try {
    const yt2: any = await api.youtubeSearchPreview(`${title} ${artist}`, 1).catch(() => null);
    const first2 = yt2?.items?.[0];
    if (first2?.video_id) {
      playInMiniPlayer(first2.video_id, title, artist, artwork || first2.thumbnail || "");
    }
  } catch {}
}
