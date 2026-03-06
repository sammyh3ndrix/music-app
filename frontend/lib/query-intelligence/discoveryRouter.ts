/**
 * Discovery intent sub-router.
 * Separates discovery into distinct types that produce different feeds.
 */

import type { HardClassification } from "./hardClassifier";

export type DiscoveryType =
  | "familiar"       // "more like this" — close to what you know
  | "deep"           // "underrated" — low popularity, high quality
  | "adjacent"       // "similar but slightly different" — genre neighbors
  | "scene"          // "what world is this artist in" — cultural context
  | "time"           // "what else was happening in 2014" — temporal exploration
  | "mood"           // "sad late night" — emotional/vibe based
  | "genre_deep"     // "best trap" — genre-focused dive
  | "general";       // catchall

export interface DiscoveryRoute {
  type: DiscoveryType;
  label: string;
  api_targets: string[];  // which APIs to call
  blend_weights: {
    for_you: number;
    genre_adjacent: number;
    breakout: number;
    mood_playlist: number;
    rag_editorial: number;
    explore_artists: number;
  };
}

const UNDERGROUND_WORDS = /\b(underrated|underground|hidden\s*gem|slept\s*on|unknown|obscure|overlooked|undiscovered)\b/i;
const SIMILAR_WORDS = /\b(similar|like|sounds?\s+like|vibes?\s+like|same\s+vibe|more\s+like|adjacent)\b/i;
const SCENE_WORDS = /\b(scene|world|community|movement|wave|camp|circle|crew)\b/i;

export function routeDiscovery(classification: HardClassification, rawQuery: string): DiscoveryRoute {
  const q = rawQuery.toLowerCase();
  const cls = classification.query_class;
  const ext = classification.extracted;

  // Time discovery
  if (cls === "era_query" || cls === "best_of_year" || ext.era_label) {
    return {
      type: "time",
      label: `${ext.era_label || "era"} exploration`,
      api_targets: ["spotify_tracks", "rag_editorial", "breakout_signals"],
      blend_weights: { for_you: 0.1, genre_adjacent: 0.2, breakout: 0.15, mood_playlist: 0.05, rag_editorial: 0.35, explore_artists: 0.15 },
    };
  }

  // Scene discovery
  if (SCENE_WORDS.test(q) || cls === "plain_artist" && SCENE_WORDS.test(q)) {
    return {
      type: "scene",
      label: "scene exploration",
      api_targets: ["spotify_artists", "rag_editorial", "genre_adjacent"],
      blend_weights: { for_you: 0.1, genre_adjacent: 0.3, breakout: 0.1, mood_playlist: 0, rag_editorial: 0.3, explore_artists: 0.2 },
    };
  }

  // Deep discovery (underrated)
  if (UNDERGROUND_WORDS.test(q)) {
    return {
      type: "deep",
      label: "deep cuts",
      api_targets: ["spotify_tracks", "breakout_signals", "genre_adjacent"],
      blend_weights: { for_you: 0.05, genre_adjacent: 0.3, breakout: 0.35, mood_playlist: 0.1, rag_editorial: 0.1, explore_artists: 0.1 },
    };
  }

  // Familiar discovery (more like this)
  if (SIMILAR_WORDS.test(q) || cls === "songs_like") {
    return {
      type: "familiar",
      label: "more like this",
      api_targets: ["spotify_tracks", "bpm_match", "genre_adjacent"],
      blend_weights: { for_you: 0.3, genre_adjacent: 0.35, breakout: 0.1, mood_playlist: 0.1, rag_editorial: 0.05, explore_artists: 0.1 },
    };
  }

  // Mood discovery
  if (cls === "mood_query" || ext.moods.length > 0) {
    return {
      type: "mood",
      label: `${ext.moods[0] || "mood"} vibes`,
      api_targets: ["mood_playlist", "spotify_tracks", "rag_editorial"],
      blend_weights: { for_you: 0.15, genre_adjacent: 0.1, breakout: 0.05, mood_playlist: 0.4, rag_editorial: 0.15, explore_artists: 0.15 },
    };
  }

  // Genre deep dive
  if (cls === "genre_query" || ext.genres.length > 0) {
    return {
      type: "genre_deep",
      label: `${ext.genres[0] || "genre"} deep dive`,
      api_targets: ["spotify_tracks", "rag_editorial", "explore_artists", "breakout_signals"],
      blend_weights: { for_you: 0.1, genre_adjacent: 0.25, breakout: 0.2, mood_playlist: 0.05, rag_editorial: 0.25, explore_artists: 0.15 },
    };
  }

  // General discovery
  return {
    type: "general",
    label: "discovery",
    api_targets: ["discover_for_you", "genre_adjacent", "breakout_signals", "explore_artists"],
    blend_weights: { for_you: 0.25, genre_adjacent: 0.25, breakout: 0.2, mood_playlist: 0.1, rag_editorial: 0.05, explore_artists: 0.15 },
  };
}
