import { repairQueryIntelligence, SAFE_DEFAULT } from "./queryIntelligence.repair";
import type { QueryIntelligence, QueryType } from "./queryIntelligence.types";

const intentToQueryType: Record<string, QueryType> = {
  similar_artists: "recommendation",
  similar: "recommendation",
  underground: "recommendation",
  recommendations: "recommendation",
  discover: "genre_discovery",
  vibe_search: "mood_discovery",
  deep_analysis: "track_lookup",
  quick_info: "track_lookup",
  top_tracks: "recommendation",
  top_artists: "artist_lookup",
  compare_artists: "comparison",
  compare_genres: "comparison",
  compare: "comparison",
  ask: "question",
  search: "mixed",
  time_behavior: "question",
  taste_profile: "question",
  artist_discovery: "artist_lookup",
};

function inferTypeFromLegacyIntent(intent: string): QueryType {
  const key = (intent || "").toLowerCase().trim();
  return intentToQueryType[key] ?? "mixed";
}

function confidenceFromLegacy(payload: Record<string, unknown>): number {
  const c = payload.confidence;
  if (typeof c === "number") {
    return c > 1 ? Math.max(0, Math.min(1, c / 100)) : Math.max(0, Math.min(1, c));
  }
  return 0.62;
}

/**
 * Accepts either:
 * - strict contract object from backend (`query_intelligence`)
 * - legacy /ask response and maps it to safe contract
 */
export function normalizeQueryIntelligenceFromAsk(query: string, askPayload: unknown): QueryIntelligence {
  const raw = (typeof askPayload === "object" && askPayload !== null ? askPayload : {}) as Record<string, unknown>;

  const directContract = raw.query_intelligence ?? raw.contract ?? raw.analysis_contract;
  if (directContract) {
    return repairQueryIntelligence(directContract, query).value;
  }

  const intent = String(raw.intent ?? "mixed").toLowerCase();
  const queryType = inferTypeFromLegacyIntent(intent);
  const seeded: QueryIntelligence = {
    ...SAFE_DEFAULT,
    query,
    normalized_query: query.toLowerCase().trim(),
    query_type: queryType,
    confidence: confidenceFromLegacy(raw),
    intent: {
      ...SAFE_DEFAULT.intent,
      primary: intent || queryType,
      secondary: "legacy_adapter",
      is_question: queryType === "question",
      is_discovery: ["era_discovery", "genre_discovery", "mood_discovery", "scene_discovery", "recommendation"].includes(queryType),
      is_entity_lookup: ["artist_lookup", "track_lookup", "album_lookup"].includes(queryType),
    },
    entities: {
      ...SAFE_DEFAULT.entities,
    },
    search_strategy: {
      ...SAFE_DEFAULT.search_strategy,
      provider_queries: [query],
      rag_queries: queryType === "question" ? [query] : [],
    },
  };

  return repairQueryIntelligence(seeded, query).value;
}
