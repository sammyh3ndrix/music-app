import type { AnswerStyle, ExecutionStep, Mode, QueryIntelligence, QueryType, View } from "./queryIntelligence.types";

export const CONFIDENCE_THRESHOLDS = {
  DIRECT_PROFILE_OPEN: 0.88,
  NORMAL_EXECUTION: 0.55,
  DISCOVER_ROUTING: 0.65,
  CLARIFICATION_PROMPT: 0.45,
  SAFE_MIXED_FALLBACK: 0.3,
} as const;

export const QUERY_TYPE_TO_EXECUTION_PLAN: Record<QueryType, ExecutionStep[]> = {
  artist_lookup: ["normalize_query", "classify_query", "resolve_entities", "provider_search", "rerank_results", "render_profile"],
  track_lookup: ["normalize_query", "classify_query", "resolve_entities", "provider_search", "rerank_results", "render_track_results"],
  album_lookup: ["normalize_query", "classify_query", "resolve_entities", "provider_search", "rerank_results", "render_track_results"],
  era_discovery: ["normalize_query", "classify_query", "resolve_entities", "provider_search", "rag_fetch", "rerank_results", "generate_editorial_answer", "render_discover_guide"],
  genre_discovery: ["normalize_query", "classify_query", "resolve_entities", "provider_search", "rag_fetch", "rerank_results", "generate_editorial_answer", "render_discover_guide"],
  mood_discovery: ["normalize_query", "classify_query", "resolve_entities", "provider_search", "rerank_results", "generate_editorial_answer", "render_discover_guide"],
  scene_discovery: ["normalize_query", "classify_query", "resolve_entities", "provider_search", "rag_fetch", "rerank_results", "generate_editorial_answer", "render_discover_guide"],
  recommendation: ["normalize_query", "classify_query", "resolve_entities", "provider_search", "rerank_results", "generate_editorial_answer", "render_mixed_results"],
  comparison: ["normalize_query", "classify_query", "resolve_entities", "provider_search", "rag_fetch", "rerank_results", "generate_editorial_answer", "render_mixed_results"],
  question: ["normalize_query", "classify_query", "resolve_entities", "rag_fetch", "generate_editorial_answer", "render_mixed_results"],
  mixed: ["normalize_query", "classify_query", "resolve_entities", "provider_search", "rerank_results", "render_mixed_results"],
};

export const QUERY_TYPE_TO_UI_TARGET: Record<QueryType, { tab: Mode; view: View; answerStyle: AnswerStyle }> = {
  artist_lookup: { tab: "Profiles", view: "profile", answerStyle: "profile_summary" },
  track_lookup: { tab: "Tracks", view: "track_results", answerStyle: "track_list" },
  album_lookup: { tab: "Tracks", view: "track_results", answerStyle: "track_list" },
  era_discovery: { tab: "Discover", view: "discover_guide", answerStyle: "structured_era_guide" },
  genre_discovery: { tab: "Discover", view: "discover_guide", answerStyle: "structured_genre_guide" },
  mood_discovery: { tab: "Discover", view: "discover_guide", answerStyle: "recommendation_list" },
  scene_discovery: { tab: "Discover", view: "discover_guide", answerStyle: "concise_curator" },
  recommendation: { tab: "Auto", view: "mixed_results", answerStyle: "recommendation_list" },
  comparison: { tab: "Ask", view: "answer_only", answerStyle: "comparison" },
  question: { tab: "Ask", view: "answer_only", answerStyle: "qa" },
  mixed: { tab: "Auto", view: "mixed_results", answerStyle: "mixed_overview" },
};

export function shouldOpenProfileDirectly(qi: QueryIntelligence): boolean {
  return qi.query_type === "artist_lookup" && qi.confidence >= CONFIDENCE_THRESHOLDS.DIRECT_PROFILE_OPEN && !qi.disambiguation.needed;
}

export function isAnswerStyleStructured(style: AnswerStyle): boolean {
  return style === "structured_era_guide" || style === "structured_genre_guide";
}
