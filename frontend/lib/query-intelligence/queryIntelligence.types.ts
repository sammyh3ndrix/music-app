export const SCHEMA_VERSION = "v1" as const;

export const QueryTypeValues = [
  "artist_lookup",
  "track_lookup",
  "album_lookup",
  "era_discovery",
  "genre_discovery",
  "mood_discovery",
  "scene_discovery",
  "recommendation",
  "comparison",
  "question",
  "mixed",
] as const;
export type QueryType = (typeof QueryTypeValues)[number];

export const ModeValues = ["Auto", "Ask", "Tracks", "Artists", "Discover", "Profiles", "Playlists"] as const;
export type Mode = (typeof ModeValues)[number];

export const TypeaheadBiasValues = ["track", "artist", "discovery", "mixed"] as const;
export type TypeaheadBias = (typeof TypeaheadBiasValues)[number];

export const ResultBiasValues = ["artist", "track", "album", "era", "genre", "mood", "editorial", "playlist"] as const;
export type ResultBias = (typeof ResultBiasValues)[number];

export const EnergyValues = ["unknown", "low", "medium", "high"] as const;
export type Energy = (typeof EnergyValues)[number];

export const PopularityBandValues = ["unknown", "niche", "mid", "mainstream"] as const;
export type PopularityBand = (typeof PopularityBandValues)[number];

export const AnswerStyleValues = [
  "concise_curator",
  "structured_era_guide",
  "structured_genre_guide",
  "qa",
  "recommendation_list",
  "comparison",
  "profile_summary",
  "track_list",
  "mixed_overview",
] as const;
export type AnswerStyle = (typeof AnswerStyleValues)[number];

export const ViewValues = ["profile", "track_results", "discover_guide", "mixed_results", "answer_only", "clarification"] as const;
export type View = (typeof ViewValues)[number];

export const CardModuleValues = [
  "hero_answer",
  "profile_header",
  "top_tracks",
  "top_albums",
  "related_artists",
  "era_sections",
  "genre_sections",
  "rag_insight",
  "comparison_table",
  "follow_up_chips",
  "clarification_choices",
] as const;
export type CardModule = (typeof CardModuleValues)[number];

export const DisambiguationReasonValues = [
  "none",
  "homonym",
  "multi_entity_conflict",
  "broad_query",
  "partial_entity",
  "short_ambiguous_query",
] as const;
export type DisambiguationReason = (typeof DisambiguationReasonValues)[number];

export const EntityTypeValues = ["artist", "track", "album", "genre", "era", "year", "mood", "scene"] as const;
export type EntityType = (typeof EntityTypeValues)[number];

export const ExecutionStepValues = [
  "normalize_query",
  "classify_query",
  "resolve_entities",
  "maybe_disambiguate",
  "provider_search",
  "rag_fetch",
  "rerank_results",
  "generate_editorial_answer",
  "render_profile",
  "render_track_results",
  "render_discover_guide",
  "render_mixed_results",
] as const;
export type ExecutionStep = (typeof ExecutionStepValues)[number];

export interface DisambiguationCandidate {
  label: string;
  entity_type: EntityType;
  confidence: number;
}

export interface QueryIntelligence {
  schema_version: "v1";
  query: string;
  normalized_query: string;
  query_type: QueryType;
  confidence: number;
  intent: {
    primary: string;
    secondary: string;
    is_question: boolean;
    is_discovery: boolean;
    is_entity_lookup: boolean;
    is_era_query: boolean;
    is_genre_query: boolean;
    is_mood_query: boolean;
    is_scene_query: boolean;
    is_profile_intent: boolean;
    is_track_intent: boolean;
  };
  routing: {
    recommended_mode: Mode;
    should_open_profile_directly: boolean;
    should_run_provider_search: boolean;
    should_run_rag: boolean;
    should_generate_editorial_answer: boolean;
    should_show_structured_guide: boolean;
  };
  entities: {
    artists: string[];
    tracks: string[];
    albums: string[];
    genres: string[];
    subgenres: string[];
    eras: string[];
    years: number[];
    moods: string[];
    scenes: string[];
    platforms: string[];
  };
  search_strategy: {
    provider_queries: string[];
    rag_queries: string[];
    typeahead_bias: TypeaheadBias;
    result_bias: ResultBias[];
    boost_terms: string[];
    exclude_terms: string[];
  };
  filters: {
    year_start: number | null;
    year_end: number | null;
    genres: string[];
    subgenres: string[];
    moods: string[];
    energy: Energy;
    popularity_band: PopularityBand;
    discovery_only: boolean;
  };
  answer_plan: {
    answer_style: AnswerStyle;
    sections: string[];
    follow_up_chips: string[];
  };
  ui_target: {
    tab: Mode;
    view: View;
    card_modules: CardModule[];
  };
  ranking_signals: {
    artist_lookup_score: number;
    track_lookup_score: number;
    discovery_score: number;
    editorial_score: number;
  };
  disambiguation: {
    needed: boolean;
    reason: DisambiguationReason;
    candidates: DisambiguationCandidate[];
  };
  execution_plan: ExecutionStep[];
}
