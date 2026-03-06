/**
 * Multi-query retrieval planner.
 * Given a hard classification + query, generates multiple search formulations
 * for provider, RAG, recommendation seeds, and metadata filters.
 */

import type { HardClassification, QueryClass } from "./hardClassifier";

export interface RetrievalPlan {
  provider_queries: string[];
  rag_queries: string[];
  recommendation_seeds: string[];
  metadata_filters: {
    year_start: number | null;
    year_end: number | null;
    genres: string[];
    moods: string[];
  };
  retrieval_targets: RetrievalTarget[];
}

export type RetrievalTarget =
  | "spotify_tracks"
  | "spotify_artists"
  | "spotify_albums"
  | "deezer_tracks"
  | "rag_editorial"
  | "artist_momentum"
  | "bpm_match"
  | "breakout_signals"
  | "discover_for_you"
  | "genre_adjacent"
  | "mood_playlist";

const ERA_RANGES: Record<string, [number, number]> = {
  "early 1990s": [1990, 1993],
  "mid 1990s": [1994, 1996],
  "late 1990s": [1997, 1999],
  "1990s": [1990, 1999],
  "early 2000s": [2000, 2003],
  "mid 2000s": [2004, 2006],
  "late 2000s": [2007, 2009],
  "2000s": [2000, 2009],
  "early 2010s": [2010, 2013],
  "mid 2010s": [2014, 2016],
  "late 2010s": [2017, 2019],
  "2010s": [2010, 2019],
  "early 2020s": [2020, 2023],
  "2020s": [2020, 2029],
};

function eraToRange(label: string | null): [number | null, number | null] {
  if (!label) return [null, null];
  const key = label.toLowerCase().trim();
  const range = ERA_RANGES[key];
  if (range) return range;
  const yearMatch = key.match(/^(\d{4})$/);
  if (yearMatch) {
    const y = parseInt(yearMatch[1]);
    return [y, y];
  }
  return [null, null];
}

function planForClass(cls: QueryClass, q: string, ext: HardClassification["extracted"]): RetrievalPlan {
  const provider: string[] = [];
  const rag: string[] = [];
  const seeds: string[] = [];
  const targets: RetrievalTarget[] = [];
  let yearStart: number | null = null;
  let yearEnd: number | null = null;

  switch (cls) {
    case "plain_artist": {
      const name = ext.artists[0] || q;
      provider.push(`${name} top tracks`, `${name} artist`);
      seeds.push(name);
      targets.push("spotify_artists", "spotify_tracks", "artist_momentum");
      break;
    }

    case "artist_song": {
      const artist = ext.artists[0] || "";
      const track = ext.tracks[0] || "";
      provider.push(`${track} ${artist}`, `${artist} ${track}`);
      targets.push("spotify_tracks", "bpm_match");
      break;
    }

    case "songs_like": {
      const seed = ext.seed_track || q.replace(/^songs?\s+like\s+/i, "").trim();
      provider.push(seed, `songs similar to ${seed}`, `${seed} genre`);
      seeds.push(seed);
      targets.push("spotify_tracks", "bpm_match", "genre_adjacent");
      break;
    }

    case "best_of_year":
    case "era_query": {
      const [ys, ye] = eraToRange(ext.era_label);
      yearStart = ys ?? (ext.years[0] || null);
      yearEnd = ye ?? yearStart;
      const label = ext.era_label || (ext.years[0] ? `${ext.years[0]}` : "");
      provider.push(
        `best songs ${label}`,
        `${label} hits`,
        `${label} pop hits`,
        `${label} hip hop essentials`,
        `${label} r&b classics`
      );
      rag.push(
        `what defined ${label} music`,
        `major trends in ${label} music`,
        `cultural impact of ${label} era music`
      );
      targets.push("spotify_tracks", "rag_editorial", "breakout_signals");
      break;
    }

    case "genre_query": {
      const genre = ext.genres[0] || q;
      provider.push(
        `${genre} essentials`,
        `best ${genre} songs`,
        `${genre} playlist`,
        `new ${genre} tracks`
      );
      rag.push(`what defines ${genre} music`, `history of ${genre}`);
      targets.push("spotify_tracks", "rag_editorial", "genre_adjacent");
      break;
    }

    case "mood_query": {
      const mood = ext.moods.join(" ");
      const genre = ext.genres[0] || "";
      const combined = [mood, genre].filter(Boolean).join(" ");
      provider.push(
        `${combined} playlist`,
        `${combined} songs`,
        `${mood} vibes ${genre}`.trim()
      );
      rag.push(`${combined} music recommendations`);
      targets.push("spotify_tracks", "mood_playlist", "rag_editorial");
      break;
    }

    case "comparison": {
      const [a, b] = ext.comparison_entities || ["", ""];
      provider.push(`${a} top tracks`, `${b} top tracks`);
      rag.push(`compare ${a} vs ${b}`, `${a} and ${b} musical differences`);
      targets.push("spotify_artists", "spotify_tracks", "rag_editorial", "artist_momentum");
      break;
    }

    case "editorial_question": {
      provider.push(q);
      rag.push(q, q.replace(/^(what|why|how|who|when)\s+(is|are|was|were|did|does|do)\s+/i, "").trim());
      targets.push("rag_editorial", "spotify_tracks");
      break;
    }

    case "analyze_track": {
      const track = ext.tracks[0] || "";
      const artist = ext.artists[0] || "";
      provider.push(`${track} ${artist}`.trim());
      targets.push("spotify_tracks", "bpm_match");
      break;
    }

    case "playlist_intent": {
      provider.push(q.replace(/^(make|create|build|generate|give\s+me)\s+(a\s+|me\s+a\s+)?playlist\s*(of|for|with)?\s*/i, "").trim());
      targets.push("spotify_tracks", "mood_playlist");
      break;
    }

    case "profile_intent": {
      targets.push("spotify_artists");
      break;
    }

    default: {
      provider.push(q);
      targets.push("spotify_tracks");
    }
  }

  return {
    provider_queries: provider.filter(Boolean),
    rag_queries: rag.filter(Boolean),
    recommendation_seeds: seeds.filter(Boolean),
    metadata_filters: {
      year_start: yearStart,
      year_end: yearEnd,
      genres: ext.genres,
      moods: ext.moods,
    },
    retrieval_targets: targets,
  };
}

export function buildRetrievalPlan(classification: HardClassification, rawQuery: string): RetrievalPlan {
  return planForClass(classification.query_class, rawQuery, classification.extracted);
}
