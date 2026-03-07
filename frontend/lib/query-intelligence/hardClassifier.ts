/**
 * Hard classifier — deterministic rules for common music query patterns.
 * Runs BEFORE LLM. If a pattern matches with high confidence, locks the primary route.
 * LLM enriches after, but cannot override the primary class.
 */

export interface HardClassification {
  query_class: QueryClass;
  confidence: number; // 0–1
  extracted: {
    artists: string[];
    tracks: string[];
    years: number[];
    era_label: string | null;
    genres: string[];
    moods: string[];
    comparison_entities: [string, string] | null;
    seed_track: string | null;
    seed_artist: string | null;
  };
  intent_scores: IntentScores;
}

export interface IntentScores {
  entity_lookup: number;
  recommendation: number;
  discovery: number;
  editorial: number;
  action: number;
  comparison: number;
}

export type QueryClass =
  | "plain_artist"
  | "artist_song"
  | "songs_like"
  | "best_of_year"
  | "era_query"
  | "genre_query"
  | "mood_query"
  | "comparison"
  | "editorial_question"
  | "playlist_intent"
  | "profile_intent"
  | "analyze_track"
  | "mixed";

// ── Pattern definitions ──

const COMPARISON_RE = /^(.+?)\s+(?:vs\.?|versus|compared?\s+to)\s+(.+?)$/i;
const COMPARISON_ALT_RE = /^(?:difference\s+between|compare)\s+(.+?)\s+(?:and|&)\s+(.+?)$/i;
const COMPARISON_WHO_RE = /^(.+?)\s+or\s+(.+?)\s+(?:who\s+is\s+better|which\s+is\s+better|who\s*'?s?\s+better)$/i;
const SONGS_LIKE_RE = /^(?:songs?|tracks?|music)\s+(?:like|similar\s+to|that\s+sound\s+like)\s+(.+)$/i;
const BEST_OF_YEAR_RE = /^(?:best|top|greatest|biggest)\s+(?:songs?|tracks?|music|hits?|albums?)?\s*(?:of|from|in)\s+(\d{4})$/i;
const ERA_RE = /(?:(?:early|mid|late)\s+)?(\d{4})s?\s+(?:music|songs?|tracks?|hits?|era|sound|rap|hip\s*hop|pop|rock|r&b|rnb|electronic|jazz|soul)/i;
const YEAR_MUSIC_RE = /^(?:music|songs?|tracks?|hits?)\s+(?:from|of|in)\s+(\d{4})$/i;
const GENRE_RE = /^(?:best|top|good|great|new|classic|essential|underground)?\s*(trap|hip\s*hop|rap|r&b|rnb|pop|rock|jazz|soul|funk|house|techno|edm|electronic|metal|punk|indie|alternative|country|reggae|latin|afrobeats|drill|rage|plugg|hyperpop|shoegaze|grunge|lo-?fi|ambient|classical|blues|gospel|disco|new\s*wave|synthwave|post-punk|emo|screamo|phonk|jersey\s*club)\s*(?:music|songs?|tracks?|essentials?|playlist|vibes?)?$/i;
const MOOD_RE = /^(?:give\s+me\s+)?(?:some\s+)?(sad|happy|chill|dark|moody|angry|hype|energetic|melancholic|dreamy|nostalgic|aggressive|romantic|peaceful|upbeat|mellow|intense|ethereal|gloomy|euphoric|bittersweet|late\s*night|early\s*morning|rainy\s*day|workout|study|focus|party|driving|road\s*trip)(?:\s+(?:music|songs?|tracks?|vibes?|playlist|r&b|rap|hip\s*hop|pop|rock|beats?))+$/i;
const MOOD_COMPOUND_RE = /^(sad|dark|moody|chill|dreamy|late\s*night|mellow|intense|ethereal|nostalgic|aggressive)\s+(late\s*night|morning|evening)?\s*(r&b|rnb|rap|hip\s*hop|pop|rock|jazz|soul|trap|lo-?fi|ambient|electronic|indie)/i;
const PLAYLIST_RE = /^(?:make|create|build|generate|give\s+me)\s+(?:a\s+|me\s+a\s+)?(?:playlist|mix|queue)/i;
const PROFILE_RE = /^(?:show|find|look\s*up|search)\s+(?:profile|user|account)\s+/i;
const ANALYZE_RE = /^\s*analy[sz]e\s+/i;
const QUESTION_RE = /^(?:what|why|how|who|when|where|tell\s+me|explain|describe|define)\s/i;
const ARTIST_SONG_RE = /^(.+?)\s+[-–—]\s+(.+)$|^(.+?)\s+by\s+(.+)$/i;

const KNOWN_SHORT_ARTISTS = new Set([
  "drake", "future", "eminem", "rihanna", "beyonce", "adele", "weeknd", "the weeknd",
  "kanye", "ye", "travis scott", "playboi carti", "ken carson", "sza", "doja cat",
  "tyler the creator", "frank ocean", "childish gambino", "j cole", "kendrick",
  "kendrick lamar", "post malone", "bad bunny", "billie eilish", "olivia rodrigo",
  "lil uzi vert", "lil baby", "gunna", "young thug", "21 savage", "metro boomin",
  "jack harlow", "ice spice", "central cee", "don toliver", "baby keem",
  "yeat", "destroy lonely", "lancey foux", "bladee", "ecco2k",
]);

function extractYears(q: string): number[] {
  const matches = q.match(/\b(19[5-9]\d|20[0-2]\d)\b/g);
  return matches ? [...new Set(matches.map(Number))] : [];
}

function looksLikePlainArtist(q: string): boolean {
  const clean = q.toLowerCase().trim();
  if (KNOWN_SHORT_ARTISTS.has(clean)) return true;
  const words = clean.split(/\s+/);
  if (words.length > 4) return false;
  if (/\b(analyze|compare|songs?|like|similar|best|top|find|show|music|from|playlist|vs|versus)\b/i.test(clean)) return false;
  if (/^[a-z0-9 .,'&$!-]{2,40}$/i.test(clean) && words.length <= 4) return true;
  return false;
}

export function hardClassify(rawQuery: string): HardClassification {
  const q = rawQuery.trim();
  const qLower = q.toLowerCase();

  const scores: IntentScores = {
    entity_lookup: 0,
    recommendation: 0,
    discovery: 0,
    editorial: 0,
    action: 0,
    comparison: 0,
  };

  const extracted: HardClassification["extracted"] = {
    artists: [],
    tracks: [],
    years: extractYears(q),
    era_label: null,
    genres: [],
    moods: [],
    comparison_entities: null,
    seed_track: null,
    seed_artist: null,
  };

  // ── Comparison ──
  const compMatch = COMPARISON_RE.exec(q) || COMPARISON_ALT_RE.exec(q) || COMPARISON_WHO_RE.exec(q);
  if (compMatch) {
    extracted.comparison_entities = [compMatch[1].trim(), compMatch[2].trim()];
    scores.comparison = 0.95;
    scores.editorial = 0.6;
    scores.entity_lookup = 0.7;
    return { query_class: "comparison", confidence: 0.95, extracted, intent_scores: scores };
  }

  // ── Analyze ──
  if (ANALYZE_RE.test(q)) {
    const rest = q.replace(ANALYZE_RE, "").trim();
    const songMatch = ARTIST_SONG_RE.exec(rest);
    if (songMatch) {
      extracted.tracks = [songMatch[1] || songMatch[3]].filter(Boolean).map(s => s.trim());
      extracted.artists = [songMatch[2] || songMatch[4]].filter(Boolean).map(s => s.trim());
    }
    scores.entity_lookup = 0.85;
    scores.editorial = 0.5;
    return { query_class: "analyze_track", confidence: 0.9, extracted, intent_scores: scores };
  }

  // ── Songs like X ──
  const songsLikeMatch = SONGS_LIKE_RE.exec(q);
  if (songsLikeMatch) {
    extracted.seed_track = songsLikeMatch[1].trim();
    scores.recommendation = 0.95;
    scores.entity_lookup = 0.5;
    scores.discovery = 0.6;
    return { query_class: "songs_like", confidence: 0.92, extracted, intent_scores: scores };
  }

  // ── Best of year ──
  const bestYearMatch = BEST_OF_YEAR_RE.exec(q);
  if (bestYearMatch) {
    extracted.years = [parseInt(bestYearMatch[1])];
    extracted.era_label = bestYearMatch[1];
    scores.discovery = 0.9;
    scores.editorial = 0.7;
    return { query_class: "best_of_year", confidence: 0.93, extracted, intent_scores: scores };
  }

  // ── Year + music (music from 2014) ──
  const yearMusicMatch = YEAR_MUSIC_RE.exec(q);
  if (yearMusicMatch) {
    extracted.years = [parseInt(yearMusicMatch[1])];
    extracted.era_label = yearMusicMatch[1];
    scores.discovery = 0.9;
    scores.editorial = 0.65;
    return { query_class: "era_query", confidence: 0.92, extracted, intent_scores: scores };
  }

  // ── Era query (early 2000s music) ──
  const eraMatch = ERA_RE.exec(q);
  if (eraMatch) {
    const decade = parseInt(eraMatch[1]);
    extracted.era_label = qLower.includes("early") ? `early ${decade}s` : qLower.includes("late") ? `late ${decade}s` : qLower.includes("mid") ? `mid ${decade}s` : `${decade}s`;
    extracted.years = [decade];
    scores.discovery = 0.9;
    scores.editorial = 0.7;
    return { query_class: "era_query", confidence: 0.9, extracted, intent_scores: scores };
  }

  // ── Playlist intent ──
  if (PLAYLIST_RE.test(q)) {
    scores.action = 0.9;
    scores.recommendation = 0.6;
    return { query_class: "playlist_intent", confidence: 0.88, extracted, intent_scores: scores };
  }

  // ── Profile intent ──
  if (PROFILE_RE.test(q)) {
    scores.entity_lookup = 0.8;
    return { query_class: "profile_intent", confidence: 0.85, extracted, intent_scores: scores };
  }

  // ── Mood compound (sad late night r&b) ──
  const moodCompound = MOOD_COMPOUND_RE.exec(q);
  if (moodCompound) {
    extracted.moods = [moodCompound[1].trim()];
    if (moodCompound[2]) extracted.moods.push(moodCompound[2].trim());
    extracted.genres = moodCompound[3] ? [moodCompound[3].trim()] : [];
    scores.discovery = 0.85;
    scores.recommendation = 0.7;
    scores.editorial = 0.4;
    return { query_class: "mood_query", confidence: 0.88, extracted, intent_scores: scores };
  }

  // ── Pure mood ──
  const moodMatch = MOOD_RE.exec(q);
  if (moodMatch) {
    extracted.moods = [moodMatch[1].trim()];
    scores.discovery = 0.85;
    scores.recommendation = 0.7;
    return { query_class: "mood_query", confidence: 0.87, extracted, intent_scores: scores };
  }

  // ── Pure genre ──
  const genreMatch = GENRE_RE.exec(q);
  if (genreMatch) {
    extracted.genres = [genreMatch[1].trim()];
    scores.discovery = 0.85;
    scores.recommendation = 0.6;
    scores.editorial = 0.4;
    return { query_class: "genre_query", confidence: 0.87, extracted, intent_scores: scores };
  }

  // ── Editorial question ──
  if (QUESTION_RE.test(q) && q.length > 15) {
    scores.editorial = 0.9;
    scores.discovery = 0.4;
    return { query_class: "editorial_question", confidence: 0.82, extracted, intent_scores: scores };
  }

  // ── Artist - Song ──
  const artistSongMatch = ARTIST_SONG_RE.exec(q);
  if (artistSongMatch) {
    const a = (artistSongMatch[1] || artistSongMatch[4] || "").trim();
    const t = (artistSongMatch[2] || artistSongMatch[3] || "").trim();
    extracted.artists = a ? [a] : [];
    extracted.tracks = t ? [t] : [];
    scores.entity_lookup = 0.9;
    return { query_class: "artist_song", confidence: 0.88, extracted, intent_scores: scores };
  }

  // ── Plain artist name ──
  if (looksLikePlainArtist(q)) {
    extracted.artists = [q.trim()];
    scores.entity_lookup = 0.85;
    scores.recommendation = 0.3;
    return { query_class: "plain_artist", confidence: 0.75, extracted, intent_scores: scores };
  }

  // ── Fallback: mixed ──
  scores.entity_lookup = 0.3;
  scores.discovery = 0.3;
  scores.recommendation = 0.2;
  scores.editorial = 0.2;
  return { query_class: "mixed", confidence: 0.4, extracted, intent_scores: scores };
}
