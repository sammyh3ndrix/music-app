/**
 * Session-aware query context.
 * Preserves prior search context so follow-up queries are interpreted in context.
 * Stored in sessionStorage (survives page nav, clears on tab close).
 */

const SESSION_KEY = "qi-session-context";
const MAX_HISTORY = 8;

export interface QueryHistoryEntry {
  query: string;
  query_class: string;
  artists: string[];
  genres: string[];
  moods: string[];
  years: number[];
  era_label: string | null;
  timestamp: number;
}

export interface SessionQueryContext {
  history: QueryHistoryEntry[];
  active_artists: string[];
  active_genres: string[];
  active_moods: string[];
  active_years: number[];
  active_era: string | null;
}

function load(): SessionQueryContext {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return empty();
    return JSON.parse(raw);
  } catch {
    return empty();
  }
}

function save(ctx: SessionQueryContext) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(ctx));
  } catch {}
}

function empty(): SessionQueryContext {
  return {
    history: [],
    active_artists: [],
    active_genres: [],
    active_moods: [],
    active_years: [],
    active_era: null,
  };
}

export function getSessionContext(): SessionQueryContext {
  return load();
}

export function pushToSession(entry: Omit<QueryHistoryEntry, "timestamp">): SessionQueryContext {
  const ctx = load();
  const full: QueryHistoryEntry = { ...entry, timestamp: Date.now() };
  ctx.history = [full, ...ctx.history].slice(0, MAX_HISTORY);

  // Update active context from recent entries (weighted toward most recent)
  ctx.active_artists = dedupe(ctx.history.flatMap(h => h.artists).slice(0, 6));
  ctx.active_genres = dedupe(ctx.history.flatMap(h => h.genres).slice(0, 6));
  ctx.active_moods = dedupe(ctx.history.flatMap(h => h.moods).slice(0, 4));
  ctx.active_years = [...new Set(ctx.history.flatMap(h => h.years))].slice(0, 4);
  ctx.active_era = ctx.history.find(h => h.era_label)?.era_label || null;

  save(ctx);
  return ctx;
}

export function isFollowUp(query: string): boolean {
  const q = query.toLowerCase().trim();
  // Short queries with contextual words suggest follow-up
  if (q.length < 30 && /^(what about|how about|more like|similar|the darker|the lighter|something more|and what|but more|less|deeper|harder|softer|from that|same era|that era|in that|from then)\b/i.test(q)) {
    return true;
  }
  // Pronoun references
  if (/\b(that artist|that song|that era|that genre|their|them|those|this)\b/i.test(q) && q.length < 50) {
    return true;
  }
  return false;
}

export function enrichFollowUp(query: string, ctx: SessionQueryContext): string {
  if (!isFollowUp(query) || ctx.history.length === 0) return query;

  const prev = ctx.history[0];
  const parts: string[] = [query];

  // Inject context from prior query
  if (ctx.active_artists.length > 0 && !/[a-z]{3,}/i.test(query.replace(/\b(what|about|how|more|like|the|from|that|era|darker|lighter|something|same|and|but|less|deeper|harder|softer)\b/gi, ""))) {
    // Query is mostly function words — inject entities
    if (ctx.active_era) parts.push(`(context: ${ctx.active_era} era)`);
    if (ctx.active_genres.length) parts.push(`(genres: ${ctx.active_genres.slice(0, 2).join(", ")})`);
    if (ctx.active_moods.length) parts.push(`(mood: ${ctx.active_moods.slice(0, 2).join(", ")})`);
  }

  return parts.join(" ");
}

export function clearSession() {
  try { sessionStorage.removeItem(SESSION_KEY); } catch {}
}

function dedupe(arr: string[]): string[] {
  const seen = new Set<string>();
  return arr.filter(s => {
    const k = s.toLowerCase().trim();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
