import { QueryIntelligenceSchema } from "./queryIntelligence.schema";
import { CONFIDENCE_THRESHOLDS, QUERY_TYPE_TO_EXECUTION_PLAN, QUERY_TYPE_TO_UI_TARGET } from "./queryIntelligence.routing";
import type { QueryIntelligence, QueryType } from "./queryIntelligence.types";

const QUERY_TYPES: QueryType[] = [
  "artist_lookup","track_lookup","album_lookup","era_discovery","genre_discovery","mood_discovery","scene_discovery","recommendation","comparison","question","mixed",
];

const clamp01 = (value: unknown): number => {
  const num = typeof value === "number" ? value : Number(value);
  if (Number.isNaN(num)) return 0;
  if (num < 0) return 0;
  if (num > 1) return 1;
  return num;
};

const asStringArray = (value: unknown, max = 10): string[] =>
  Array.isArray(value)
    ? value.filter((v): v is string => typeof v === "string").map((s) => s.trim()).filter(Boolean).slice(0, max)
    : [];

export const SAFE_DEFAULT: QueryIntelligence = {
  schema_version: "v1",
  query: "",
  normalized_query: "",
  query_type: "mixed",
  confidence: 0.5,
  intent: {
    primary: "mixed", secondary: "", is_question: false, is_discovery: false, is_entity_lookup: false,
    is_era_query: false, is_genre_query: false, is_mood_query: false, is_scene_query: false,
    is_profile_intent: false, is_track_intent: false,
  },
  routing: {
    recommended_mode: "Auto",
    should_open_profile_directly: false,
    should_run_provider_search: true,
    should_run_rag: false,
    should_generate_editorial_answer: false,
    should_show_structured_guide: false,
  },
  entities: { artists: [], tracks: [], albums: [], genres: [], subgenres: [], eras: [], years: [], moods: [], scenes: [], platforms: [] },
  search_strategy: { provider_queries: [], rag_queries: [], typeahead_bias: "mixed", result_bias: [], boost_terms: [], exclude_terms: [] },
  filters: { year_start: null, year_end: null, genres: [], subgenres: [], moods: [], energy: "unknown", popularity_band: "unknown", discovery_only: false },
  answer_plan: { answer_style: "mixed_overview", sections: [], follow_up_chips: [] },
  ui_target: { tab: "Auto", view: "mixed_results", card_modules: ["hero_answer", "top_tracks", "follow_up_chips"] },
  ranking_signals: { artist_lookup_score: 0, track_lookup_score: 0, discovery_score: 0, editorial_score: 0 },
  disambiguation: { needed: false, reason: "none", candidates: [] },
  execution_plan: ["normalize_query", "classify_query", "resolve_entities", "provider_search", "rerank_results", "render_mixed_results"],
};

export interface RepairResult {
  value: QueryIntelligence;
  repaired: boolean;
  issues: string[];
}

export function repairQueryIntelligence(raw: unknown, queryInput: string): RepairResult {
  const issues: string[] = [];
  const obj = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const out: QueryIntelligence = JSON.parse(JSON.stringify(SAFE_DEFAULT));

  out.query = String(obj.query ?? queryInput).trim().slice(0, 500) || queryInput;
  out.normalized_query = String(obj.normalized_query ?? out.query).trim().toLowerCase().slice(0, 500);
  out.confidence = clamp01(obj.confidence ?? out.confidence);

  if (typeof obj.query_type === "string" && QUERY_TYPES.includes(obj.query_type as QueryType)) {
    out.query_type = obj.query_type as QueryType;
  } else if (obj.query_type !== undefined) {
    issues.push("invalid query_type -> mixed fallback");
  }

  const entities = (obj.entities ?? {}) as Record<string, unknown>;
  out.entities.artists = asStringArray(entities.artists, 10);
  out.entities.tracks = asStringArray(entities.tracks, 10);
  out.entities.albums = asStringArray(entities.albums, 10);
  out.entities.genres = asStringArray(entities.genres, 10);
  out.entities.subgenres = asStringArray(entities.subgenres, 10);
  out.entities.eras = asStringArray(entities.eras, 10);
  out.entities.years = Array.isArray(entities.years)
    ? entities.years.map(Number).filter((v) => Number.isInteger(v) && v >= 1900 && v <= 2100).slice(0, 10)
    : [];
  out.entities.moods = asStringArray(entities.moods, 10);
  out.entities.scenes = asStringArray(entities.scenes, 10);
  out.entities.platforms = asStringArray(entities.platforms, 10);

  out.ranking_signals.artist_lookup_score = clamp01((obj as any).ranking_signals?.artist_lookup_score);
  out.ranking_signals.track_lookup_score = clamp01((obj as any).ranking_signals?.track_lookup_score);
  out.ranking_signals.discovery_score = clamp01((obj as any).ranking_signals?.discovery_score);
  out.ranking_signals.editorial_score = clamp01((obj as any).ranking_signals?.editorial_score);

  const baseUi = QUERY_TYPE_TO_UI_TARGET[out.query_type];
  out.ui_target.tab = baseUi.tab;
  out.ui_target.view = baseUi.view;
  out.answer_plan.answer_style = baseUi.answerStyle;
  out.execution_plan = [...QUERY_TYPE_TO_EXECUTION_PLAN[out.query_type]];

  if (out.confidence < CONFIDENCE_THRESHOLDS.CLARIFICATION_PROMPT) {
    out.disambiguation.needed = true;
    out.disambiguation.reason = "short_ambiguous_query";
    out.routing.should_open_profile_directly = false;
    out.ui_target.view = "clarification";
    if (!out.execution_plan.includes("maybe_disambiguate")) out.execution_plan.splice(3, 0, "maybe_disambiguate");
  }

  if (out.confidence < CONFIDENCE_THRESHOLDS.SAFE_MIXED_FALLBACK) {
    out.query_type = "mixed";
    out.ui_target = { tab: "Auto", view: "mixed_results", card_modules: ["hero_answer", "top_tracks", "follow_up_chips"] };
    out.answer_plan.answer_style = "mixed_overview";
    out.execution_plan = [...QUERY_TYPE_TO_EXECUTION_PLAN.mixed];
  }

  const parsed = QueryIntelligenceSchema.safeParse(out);
  if (!parsed.success) {
    issues.push(...parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`));
    const safe = { ...SAFE_DEFAULT, query: queryInput, normalized_query: queryInput.toLowerCase() };
    return { value: safe, repaired: true, issues };
  }

  return { value: parsed.data, repaired: issues.length > 0, issues };
}
