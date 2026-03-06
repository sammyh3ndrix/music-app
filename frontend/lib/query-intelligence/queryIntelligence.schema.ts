import { z } from "zod";
import {
  AnswerStyleValues,
  CardModuleValues,
  DisambiguationReasonValues,
  EnergyValues,
  EntityTypeValues,
  ExecutionStepValues,
  ModeValues,
  PopularityBandValues,
  QueryTypeValues,
  ResultBiasValues,
  TypeaheadBiasValues,
  ViewValues,
} from "./queryIntelligence.types";

const zText = (max = 500) => z.string().trim().min(1).max(max);
const zArr = (max = 10) => z.array(z.string().trim().min(1)).max(max);
const zScore = z.number().min(0).max(1);

export const QueryIntelligenceSchema = z.object({
  schema_version: z.literal("v1"),
  query: zText(500),
  normalized_query: zText(500),
  query_type: z.enum(QueryTypeValues),
  confidence: zScore,
  intent: z.object({
    primary: z.string().max(50),
    secondary: z.string().max(50),
    is_question: z.boolean(),
    is_discovery: z.boolean(),
    is_entity_lookup: z.boolean(),
    is_era_query: z.boolean(),
    is_genre_query: z.boolean(),
    is_mood_query: z.boolean(),
    is_scene_query: z.boolean(),
    is_profile_intent: z.boolean(),
    is_track_intent: z.boolean(),
  }).strict(),
  routing: z.object({
    recommended_mode: z.enum(ModeValues),
    should_open_profile_directly: z.boolean(),
    should_run_provider_search: z.boolean(),
    should_run_rag: z.boolean(),
    should_generate_editorial_answer: z.boolean(),
    should_show_structured_guide: z.boolean(),
  }).strict(),
  entities: z.object({
    artists: zArr(10), tracks: zArr(10), albums: zArr(10), genres: zArr(10), subgenres: zArr(10), eras: zArr(10),
    years: z.array(z.number().int().min(1900).max(2100)).max(10),
    moods: zArr(10), scenes: zArr(10), platforms: zArr(10),
  }).strict(),
  search_strategy: z.object({
    provider_queries: zArr(12),
    rag_queries: zArr(12),
    typeahead_bias: z.enum(TypeaheadBiasValues),
    result_bias: z.array(z.enum(ResultBiasValues)).max(8),
    boost_terms: zArr(20),
    exclude_terms: zArr(20),
  }).strict(),
  filters: z.object({
    year_start: z.number().int().min(1900).max(2100).nullable(),
    year_end: z.number().int().min(1900).max(2100).nullable(),
    genres: zArr(10),
    subgenres: zArr(10),
    moods: zArr(10),
    energy: z.enum(EnergyValues),
    popularity_band: z.enum(PopularityBandValues),
    discovery_only: z.boolean(),
  }).strict(),
  answer_plan: z.object({
    answer_style: z.enum(AnswerStyleValues),
    sections: zArr(12),
    follow_up_chips: zArr(10),
  }).strict(),
  ui_target: z.object({
    tab: z.enum(ModeValues),
    view: z.enum(ViewValues),
    card_modules: z.array(z.enum(CardModuleValues)).max(10),
  }).strict(),
  ranking_signals: z.object({
    artist_lookup_score: zScore,
    track_lookup_score: zScore,
    discovery_score: zScore,
    editorial_score: zScore,
  }).strict(),
  disambiguation: z.object({
    needed: z.boolean(),
    reason: z.enum(DisambiguationReasonValues),
    candidates: z.array(z.object({
      label: zText(200),
      entity_type: z.enum(EntityTypeValues),
      confidence: zScore,
    }).strict()).max(8),
  }).strict(),
  execution_plan: z.array(z.enum(ExecutionStepValues)).min(3).max(12),
}).strict();

export type QueryIntelligenceParsed = z.infer<typeof QueryIntelligenceSchema>;
