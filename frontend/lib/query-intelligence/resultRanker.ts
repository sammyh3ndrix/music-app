/**
 * Post-retrieval ranking intelligence.
 * Scores items using a weighted blend based on query intent.
 * Weights are dynamically adjusted based on the query class —
 * mood/genre/era queries downweight exact_entity_match and boost
 * mood_match / genre_match / year_match respectively.
 */

import type { IntentScores } from "./hardClassifier";

export interface RankableItem {
  // Required
  id: string;
  type: "track" | "artist" | "album" | "editorial";

  // Optional scoring signals
  name?: string;
  artist?: string;
  genres?: string[];
  year?: number;
  popularity?: number; // 0–100
  mood_tags?: string[];
  is_exact_entity_match?: boolean;
  is_discovery?: boolean; // e.g. underground / breakout
  freshness_days?: number; // days since release
  bpm?: number;
  energy?: number; // 0–1
}

export interface RankedItem extends RankableItem {
  rank_score: number;
  rank_breakdown: Record<string, number>;
}

interface RankContext {
  intent_scores: IntentScores;
  target_genres: string[];
  target_moods: string[];
  target_years: number[];
  target_artists: string[];
  query_class?: string;
}

const BASE_WEIGHTS = {
  exact_entity_match: 25,
  intent_match: 20,
  genre_match: 15,
  mood_match: 15,
  year_match: 10,
  popularity_fit: 8,
  discovery_bonus: 5,
  freshness: 2,
};

function getWeights(context: RankContext): Record<string, number> {
  const w = { ...BASE_WEIGHTS };
  const s = context.intent_scores;

  // For non-entity queries (mood, genre, era, discovery), entity match
  // is much less important — a track named "Cali Man" shouldn't rank
  // highly for "late night drive tunes" just because of entity_match.
  const isEntityQuery = s.entity_lookup > 0.6;

  if (!isEntityQuery) {
    w.exact_entity_match = 5; // down from 25
    w.intent_match = 15;
  }

  // Mood-heavy queries: boost mood_match
  if (s.recommendation > 0.5 || s.discovery > 0.5) {
    w.mood_match = 25;
    w.genre_match = 22;
  }

  // Discovery queries: boost discovery_bonus and genre
  if (s.discovery > 0.7) {
    w.discovery_bonus = 15;
    w.genre_match = 22;
    w.popularity_fit = 12;
  }

  // Era/year queries: boost year_match
  if (context.target_years.length > 0 && !isEntityQuery) {
    w.year_match = 20;
  }

  return w;
}

function genreOverlap(itemGenres: string[], targetGenres: string[]): number {
  if (!targetGenres.length || !itemGenres.length) return 0.5;
  const normalizedItem = itemGenres.map(g => g.toLowerCase().trim());
  const normalizedTarget = targetGenres.map(g => g.toLowerCase().trim());
  const matches = normalizedItem.filter(g => normalizedTarget.some(t => g.includes(t) || t.includes(g)));
  return matches.length / Math.max(normalizedTarget.length, 1);
}

function moodOverlap(itemMoods: string[], targetMoods: string[]): number {
  if (!targetMoods.length || !itemMoods.length) return 0.5;
  const ni = itemMoods.map(m => m.toLowerCase().trim());
  const nt = targetMoods.map(m => m.toLowerCase().trim());
  const matches = ni.filter(m => nt.some(t => m.includes(t) || t.includes(m)));
  return matches.length / Math.max(nt.length, 1);
}

function yearProximity(itemYear: number | undefined, targetYears: number[]): number {
  if (!itemYear || !targetYears.length) return 0.5;
  const closest = targetYears.reduce((best, y) => Math.min(best, Math.abs(itemYear - y)), Infinity);
  if (closest === 0) return 1;
  if (closest <= 2) return 0.8;
  if (closest <= 5) return 0.5;
  if (closest <= 10) return 0.2;
  return 0;
}

function popularityFit(popularity: number | undefined, intentScores: IntentScores): number {
  if (popularity == null) return 0.5;
  const normed = popularity / 100;
  // Discovery intent penalizes high popularity; entity lookup rewards it
  if (intentScores.discovery > 0.7) {
    return 1 - normed * 0.6; // underground stuff scores higher
  }
  if (intentScores.entity_lookup > 0.7) {
    return normed; // popular = good for lookups
  }
  return 0.3 + normed * 0.4; // moderate preference
}

export function rankResults(items: RankableItem[], context: RankContext): RankedItem[] {
  const weights = getWeights(context);

  const scored = items.map((item): RankedItem => {
    const breakdown: Record<string, number> = {};

    // Exact entity match
    breakdown.exact_entity_match = item.is_exact_entity_match ? 1 : 0;

    // Intent match
    if (item.type === "artist") {
      breakdown.intent_match = context.intent_scores.entity_lookup;
    } else if (item.type === "track") {
      breakdown.intent_match = Math.max(
        context.intent_scores.recommendation,
        context.intent_scores.entity_lookup * 0.7,
        context.intent_scores.discovery * 0.8,
      );
    } else if (item.type === "editorial") {
      breakdown.intent_match = context.intent_scores.editorial;
    } else {
      breakdown.intent_match = 0.3;
    }

    // Genre match
    breakdown.genre_match = genreOverlap(item.genres || [], context.target_genres);

    // Mood match
    breakdown.mood_match = moodOverlap(item.mood_tags || [], context.target_moods);

    // Year match
    breakdown.year_match = yearProximity(item.year, context.target_years);

    // Popularity fit
    breakdown.popularity_fit = popularityFit(item.popularity, context.intent_scores);

    // Discovery bonus
    breakdown.discovery_bonus = item.is_discovery ? 1 : 0;

    // Freshness
    if (item.freshness_days != null) {
      breakdown.freshness = item.freshness_days < 30 ? 1 : item.freshness_days < 180 ? 0.6 : item.freshness_days < 365 ? 0.3 : 0.1;
    } else {
      breakdown.freshness = 0.5;
    }

    // Weighted sum
    const rank_score = Object.entries(weights).reduce((sum, [key, weight]) => {
      return sum + (breakdown[key] ?? 0.5) * weight;
    }, 0);

    return { ...item, rank_score, rank_breakdown: breakdown };
  });

  return scored.sort((a, b) => b.rank_score - a.rank_score);
}
