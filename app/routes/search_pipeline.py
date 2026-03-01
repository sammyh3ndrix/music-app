"""
Unified AI Search Pipeline v2
input -> parse -> plan -> fetch -> reconcile -> compose

One path for all modes. Each mode returns a strict contract shape.
"""
from __future__ import annotations
from dataclasses import dataclass, field, asdict
from typing import Optional, Callable
from enum import Enum
from concurrent.futures import ThreadPoolExecutor, as_completed
from collections import Counter
import time
import uuid
import re
import os
import httpx


# ─── Mode Contracts ───────────────────────────────────────────

class SearchIntent(str, Enum):
    ARTIST_DISCOVERY = "artist_discovery"
    TRACK_SEARCH = "track_search"
    TRACK_ANALYSIS = "track_analysis"
    ARTIST_ANALYSIS = "artist_analysis"
    GENRE_COMPARE = "genre_compare"
    ARTIST_COMPARE = "artist_compare"
    PLAYLIST_REQUEST = "playlist_request"
    RECOMMENDATIONS = "recommendations"
    TASTE_PROFILE = "taste_profile"
    GENERAL_QUESTION = "general_question"
    LYRICS_SEARCH = "lyrics_search"
    MOOD_PLAYLIST = "mood_playlist"
    RELEASE_RADAR = "release_radar"
    BPM_MATCH = "bpm_match"
    MUSIC_ROAST = "music_roast"
    SONG_BRIDGE = "song_bridge"
    CONCERT_PREDICT = "concert_predict"
    PLAYLIST_SURGERY = "playlist_surgery"
    SAMPLE_DETECTION = "sample_detection"
    LISTENING_TIMELINE = "listening_timeline"
    MUSIC_QUIZ = "music_quiz"
    TASTE_MATCH = "taste_match"


@dataclass
class ParsedQuery:
    raw_query: str
    corrected_query: str
    intent: SearchIntent
    genre: Optional[str] = None
    sub_genre: Optional[str] = None
    mood: Optional[str] = None
    artist_name: Optional[str] = None
    track_name: Optional[str] = None
    min_followers: Optional[int] = None
    max_followers: Optional[int] = None
    era: Optional[str] = None
    location: Optional[str] = None
    descriptors: list[str] = field(default_factory=list)
    comparison_items: Optional[list[str]] = None
    limit: Optional[int] = None
    context: Optional[dict] = None


@dataclass
class SearchResponse:
    intent: str
    answer: str
    results: list[dict] = field(default_factory=list)
    similar_artists: Optional[list[dict]] = None
    tracks: Optional[list[dict]] = None
    confidence: int = 80
    sources: list[str] = field(default_factory=list)
    request_id: str = ""
    llm_used: bool = False
    corrected_query: Optional[str] = None
    follow_ups: list[str] = field(default_factory=list)
    track: Optional[dict] = None
    sections: Optional[list] = None
    genre_breakdown: Optional[dict] = None
    radar_overview: Optional[dict] = None
    raw_features: Optional[dict] = None
    artist_a: Optional[dict] = None
    artist_b: Optional[dict] = None
    genre_intel: Optional[str] = None
    top_tracks: Optional[list] = None
    top_artists: Optional[list] = None
    recommended_tracks: Optional[list] = None
    metadata: dict = field(default_factory=dict)
    track_name: Optional[str] = None
    artist_name: Optional[str] = None
    mood: Optional[str] = None
    comparison_items: Optional[list] = None
    provider_status: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        d = asdict(self)
        return {k: v for k, v in d.items() if v is not None}


# ─── Reliability: Retry wrapper ──────────────────────────────

def _fetch_with_retry(fn, retries=2, provider_name="unknown"):
    """Call fn with retries. Returns (result, status_dict)."""
    status = {"provider": provider_name, "ok": False, "attempts": 0, "error": None, "latency_ms": 0}
    for attempt in range(retries + 1):
        status["attempts"] = attempt + 1
        t0 = time.time()
        try:
            result = fn()
            status["ok"] = True
            status["latency_ms"] = int((time.time() - t0) * 1000)
            return result, status
        except httpx.TimeoutException:
            status["error"] = "timeout"
            status["latency_ms"] = int((time.time() - t0) * 1000)
        except Exception as e:
            status["error"] = str(e)[:100]
            status["latency_ms"] = int((time.time() - t0) * 1000)
    return None, status


# ─── Pipeline ─────────────────────────────────────────────────

class SearchPipeline:
    def __init__(self, user, db, llm_parse_fn=None, spotify_headers_fn=None,
                 artist_aliases=None, genre_aliases=None, location_tags=None,
                 session_memory=None, deep_analysis_fn=None,
                 similar_artists_fn=None):
        self.user = user
        self.db = db
        self._llm_parse = llm_parse_fn
        self._spotify_headers = spotify_headers_fn
        self._artist_aliases = artist_aliases or {}
        self._genre_aliases = genre_aliases or {}
        self._location_tags = location_tags or {}
        self._memory = session_memory
        self._deep_analysis = deep_analysis_fn
        self._similar_artists = similar_artists_fn

    def run(self, query: str) -> dict:
        t0 = time.time()
        rid = str(uuid.uuid4())[:8]

        parsed = self._parse(query)
        print(f"[PIPELINE] intent={parsed.intent.value} genre={parsed.genre} "
              f"artist={parsed.artist_name} track={parsed.track_name} "
              f"location={parsed.location} max_f={parsed.max_followers}")

        response = self._route(parsed)

        response.request_id = rid
        response.llm_used = True
        if parsed.corrected_query != parsed.raw_query:
            response.corrected_query = parsed.corrected_query
        response.metadata["elapsed_ms"] = int((time.time() - t0) * 1000)
        response.metadata["intent_raw"] = parsed.intent.value

        self._save_memory(parsed, response)
        return response.to_dict()

    # ── Stage 1: Parse ──

    def _parse(self, query: str) -> ParsedQuery:
        q = query
        q_lower = q.lower().strip()

        # Fast alias resolution
        for alias, full_name in self._artist_aliases.items():
            if full_name.lower() in q_lower:
                continue
            pattern = r"\b" + re.escape(alias) + r"\b"
            if re.search(pattern, q_lower):
                q = re.sub(pattern, full_name, q, flags=re.IGNORECASE)
                q_lower = q.lower().strip()
                print(f"[PIPELINE ALIAS] '{alias}' -> '{full_name}'")
                break

        # --- Deterministic feature patterns (before LLM) ---
        raw = q
        ql = q_lower
        if any(w in ql for w in ["lyrics", "lyrics for", "show me lyrics", "words to"]):
            import re as _re
            track_match = _re.search(r"(?:lyrics?(?:\s+(?:for|of|to))?\s+)(.+?)(?:\s+by\s+(.+))?$", ql, _re.I)
            return ParsedQuery(raw_query=query, corrected_query=q,
                intent=SearchIntent.LYRICS_SEARCH,
                track_name=track_match.group(1).strip() if track_match else ql.replace("lyrics","").strip(),
                artist_name=track_match.group(2).strip() if track_match and track_match.group(2) else None)

        if any(w in ql for w in ["mood playlist", "chill playlist", "hype playlist", "give me a", "playlist for", "night playlist", "party playlist", "workout playlist", "sad playlist", "focus playlist", "rage playlist"]) and "playlist" in ql:
            import re as _re
            mood = _re.sub(r"(give me a|make me a|create a|playlist for|playlist)", "", ql).strip()
            return ParsedQuery(raw_query=query, corrected_query=q, intent=SearchIntent.MOOD_PLAYLIST, mood=mood or "chill")

        if any(w in ql for w in ["what dropped", "new releases", "release radar", "just came out", "dropped this week", "new music this week"]):
            return ParsedQuery(raw_query=query, corrected_query=q, intent=SearchIntent.RELEASE_RADAR)

        if any(w in ql for w in ["roast my", "roast me", "judge my taste", "rate my taste", "critique my"]):
            return ParsedQuery(raw_query=query, corrected_query=q, intent=SearchIntent.MUSIC_ROAST)

        if any(w in ql for w in ["how do i get from", "bridge from", "connect", "path from"]) and " to " in ql:
            import re as _re
            parts = _re.split(r"\s+to\s+", _re.sub(r"(how do i get from|bridge from|connect|path from)\s*", "", ql), maxsplit=1)
            return ParsedQuery(raw_query=query, corrected_query=q, intent=SearchIntent.SONG_BRIDGE,
                comparison_items=[p.strip() for p in parts] if len(parts) == 2 else [parts[0].strip(), "classical"])

        if any(w in ql for w in ["quiz me", "music quiz", "trivia", "test my knowledge"]):
            import re as _re
            topic = _re.sub(r"(quiz me|music quiz|trivia|test my knowledge)\s*(on|about)?\s*", "", ql).strip() or "general music"
            return ParsedQuery(raw_query=query, corrected_query=q, intent=SearchIntent.MUSIC_QUIZ, mood=topic)

        if any(w in ql for w in ["taste match", "how similar", "music compatibility", "compare taste", "my taste profile", "taste profile"]):
            return ParsedQuery(raw_query=query, corrected_query=q, intent=SearchIntent.TASTE_MATCH)

        if any(w in ql for w in ["what samples", "sampled in", "sample detection", "what song samples"]):
            import re as _re
            track_match = _re.search(r"(?:samples?(?:\s+(?:in|used in|detection))?\s+)(.+?)(?:\s+by\s+(.+))?$", ql, _re.I)
            return ParsedQuery(raw_query=query, corrected_query=q, intent=SearchIntent.SAMPLE_DETECTION,
                track_name=track_match.group(1).strip() if track_match else ql,
                artist_name=track_match.group(2).strip() if track_match and track_match.group(2) else None)

        if any(w in ql for w in ["listening timeline", "what was i listening", "my listening history", "music timeline"]):
            return ParsedQuery(raw_query=query, corrected_query=q, intent=SearchIntent.LISTENING_TIMELINE)

        if any(w in ql for w in ["mix well with", "bpm match", "same bpm", "same key", "dj mix"]):
            return ParsedQuery(raw_query=query, corrected_query=q, intent=SearchIntent.BPM_MATCH,
                track_name=ql.replace("mix well with","").replace("bpm match","").replace("same bpm as","").replace("same key as","").replace("dj mix","").strip())

        if any(w in ql for w in ["when will", "tour near", "concert prediction"]) and any(w in ql for w in ["tour", "concert", "show"]):
            artist = ql
            for rm in ["when will", "tour near me", "concert prediction", "tour", "concert", "show", "near me", "near", "perform"]:
                artist = artist.replace(rm, "")
            return ParsedQuery(raw_query=query, corrected_query=q, intent=SearchIntent.CONCERT_PREDICT, artist_name=artist.strip())

        # Session context
        context = None
        context_str = None
        if self._memory:
            last = self._memory.get_last(self.user.id)
            if last:
                _refs = ["him", "her", "them", "that", "those", "more like",
                         "this artist", "that artist", "same genre", "same vibe"]
                if any(r in q_lower for r in _refs):
                    context = last
                    parts = []
                    if last.get("artists"):
                        parts.append(f"Previous artists: {', '.join(last['artists'][:5])}")
                    if last.get("genre"):
                        parts.append(f"Previous genre: {last['genre']}")
                    if last.get("location"):
                        parts.append(f"Previous location: {last['location']}")
                    context_str = ". ".join(parts) if parts else None

        # LLM parse
        llm = self._llm_parse(q, context=context_str) if self._llm_parse else None
        parsed = ParsedQuery(raw_query=query, corrected_query=q, intent=SearchIntent.GENERAL_QUESTION)

        if llm:
            _imap = {
                "artist_discovery": SearchIntent.ARTIST_DISCOVERY,
                "track_search": SearchIntent.TRACK_SEARCH,
                "track_analysis": SearchIntent.TRACK_ANALYSIS,
                "artist_analysis": SearchIntent.ARTIST_ANALYSIS,
                "genre_compare": SearchIntent.GENRE_COMPARE,
                "playlist_request": SearchIntent.PLAYLIST_REQUEST,
                "recommendations": SearchIntent.RECOMMENDATIONS,
                "general_question": SearchIntent.GENERAL_QUESTION,
                "ask": SearchIntent.GENERAL_QUESTION,
            }
            parsed.intent = _imap.get(llm.get("intent", ""), SearchIntent.GENERAL_QUESTION)
            parsed.genre = llm.get("sub_genre") or llm.get("genre")
            parsed.mood = llm.get("mood")
            parsed.artist_name = llm.get("artist_name")
            parsed.track_name = llm.get("track_name")
            parsed.min_followers = llm.get("min_followers")
            parsed.max_followers = llm.get("max_followers")
            parsed.era = llm.get("era")
            parsed.location = llm.get("location")
            parsed.descriptors = llm.get("descriptors") or []
            parsed.comparison_items = llm.get("comparison_items")
            parsed.limit = llm.get("limit")
            parsed.context = context

            corrected = llm.get("corrected_query")
            if corrected and corrected.lower().strip() != query.lower().strip():
                parsed.corrected_query = corrected

            # Underground auto-cap
            _ug = ["underground", "underrated", "unknown", "small", "nobody",
                   "obscure", "hidden", "lowkey", "slept", "overlooked",
                   "upcoming", "emerging", "rising", "fresh"]
            if parsed.max_followers is None and parsed.descriptors:
                if any(any(kw in d.lower() for kw in _ug) for d in parsed.descriptors):
                    parsed.max_followers = 100_000

            # "artists like X" with artist_name → similar artists
            if parsed.intent == SearchIntent.RECOMMENDATIONS and parsed.artist_name:
                parsed.intent = SearchIntent.ARTIST_ANALYSIS

        # Deterministic fallback overrides (when LLM is missing or wrong)
        # e.g. "analyze <track> by <artist>"
        m = re.search(r"(?i)^(?:analyze|analysis of|breakdown of|stats for|details for|info about|info on)\s+(.+?)\s+by\s+(.+)$", q.strip())
        if m:
            parsed.intent = SearchIntent.TRACK_ANALYSIS
            parsed.track_name = m.group(1).strip(" '\"?!.")
            parsed.artist_name = m.group(2).strip(" '\"?!.")
            parsed.corrected_query = f"{parsed.track_name} by {parsed.artist_name}"

        # Also catch bare pattern: "<track> by <artist>"
        elif parsed.intent == SearchIntent.GENERAL_QUESTION:
            mb = re.search(r"(?i)^(.+?)\s+by\s+(.+)$", q.strip())
            if mb and len(mb.group(1).split()) <= 8:
                parsed.intent = SearchIntent.TRACK_ANALYSIS
                parsed.track_name = mb.group(1).strip(" '\"?!.")
                parsed.artist_name = mb.group(2).strip(" '\"?!.")

        return parsed

    # ── Stage 2: Route ──

    def _route(self, parsed: ParsedQuery) -> SearchResponse:
        handlers = {
            SearchIntent.ARTIST_DISCOVERY: self._handle_artist_discovery,
            SearchIntent.TRACK_SEARCH: self._handle_track_search,
            SearchIntent.TRACK_ANALYSIS: self._handle_track_analysis,
            SearchIntent.ARTIST_ANALYSIS: self._handle_artist_analysis,
            SearchIntent.GENRE_COMPARE: self._handle_genre_compare,
            SearchIntent.RECOMMENDATIONS: self._handle_artist_discovery,
            SearchIntent.TASTE_PROFILE: self._handle_taste_profile,
            SearchIntent.PLAYLIST_REQUEST: self._handle_general,
            SearchIntent.GENERAL_QUESTION: self._handle_general,
            SearchIntent.LYRICS_SEARCH: self._handle_passthrough,
            SearchIntent.MOOD_PLAYLIST: self._handle_passthrough,
            SearchIntent.RELEASE_RADAR: self._handle_passthrough,
            SearchIntent.BPM_MATCH: self._handle_passthrough,
            SearchIntent.MUSIC_ROAST: self._handle_passthrough,
            SearchIntent.SONG_BRIDGE: self._handle_passthrough,
            SearchIntent.CONCERT_PREDICT: self._handle_passthrough,
            SearchIntent.PLAYLIST_SURGERY: self._handle_passthrough,
            SearchIntent.SAMPLE_DETECTION: self._handle_passthrough,
            SearchIntent.LISTENING_TIMELINE: self._handle_passthrough,
            SearchIntent.MUSIC_QUIZ: self._handle_passthrough,
            SearchIntent.TASTE_MATCH: self._handle_passthrough,
        }
        handler = handlers.get(parsed.intent, self._handle_general)
        try:
            return handler(parsed)
        except Exception as e:
            print(f"[PIPELINE ERROR] {parsed.intent}: {e}")
            import traceback
            traceback.print_exc()
            return SearchResponse(
                intent=parsed.intent.value,
                answer="Something went wrong processing your request.",
                confidence=30,
                provider_status={"error": str(e)[:200]},
            )

    # ── Handlers ──

    def _handle_artist_discovery(self, parsed: ParsedQuery) -> SearchResponse:
        from app.routes.ask_music import _parallel_artist_search
        results, sources = _parallel_artist_search(
            query=parsed.corrected_query, user=self.user, db=self.db,
            max_followers=parsed.max_followers, min_followers=parsed.min_followers,
            genre_hint=parsed.genre or "hip hop", location_hint=parsed.location,
            limit=parsed.limit or 40,
        )

        spotify_top = [r for r in results if r.get("_source") == "spotify"][:5] or results[:3]
        follow_ups = []
        if spotify_top:
            top = spotify_top[0].get("name", "")
            follow_ups.append(f"Tell me about {top}")
            if len(spotify_top) > 1:
                follow_ups.append(f"Compare {top} vs {spotify_top[1].get('name', '')}")
            if parsed.genre:
                follow_ups.append(f"Best {parsed.genre} tracks")
            if not parsed.max_followers:
                follow_ups.append(f"Underground {parsed.genre or 'artists'}")

        gl = (parsed.genre or "Music").title()
        ll = f" from {parsed.location.title()}" if parsed.location else ""
        cl = ""
        if parsed.max_followers:
            cl += f" under {parsed.max_followers:,} followers"
        if parsed.min_followers:
            cl += f" over {parsed.min_followers:,} followers"

        # Also fetch top tracks from discovered artists for richer results
        track_results = []
        _track_words = ["gems", "songs", "tracks", "hits", "bangers", "music", "vibes", "best"]
        if any(tw in parsed.raw_query.lower() for tw in _track_words) and results:
            try:
                headers = self._spotify_headers(self.user, self.db)
                if headers:
                    for artist in results[:6]:
                        aid = artist.get("spotify_id") or artist.get("id")
                        if not aid:
                            continue
                        try:
                            r = httpx.get(f"https://api.spotify.com/v1/artists/{aid}/top-tracks",
                                         headers=headers, params={"market": "US"}, timeout=8)
                            if r.status_code == 200:
                                for t in r.json().get("tracks", [])[:4]:
                                    track_results.append({
                                        "title": t.get("name"),
                                        "name": t.get("name"),
                                        "artist": ", ".join(a["name"] for a in t.get("artists", [])),
                                        "album": t.get("album", {}).get("name"),
                                        "popularity": t.get("popularity", 0),
                                        "spotify_id": t.get("id"),
                                        "image": (t.get("album", {}).get("images") or [{}])[0].get("url"),
                                        "preview_url": t.get("preview_url"),
                                        "genres": [parsed.genre] if parsed.genre else [],
                                        "_source": "spotify",
                                    })
                        except Exception:
                            continue
                    # Dedupe and sort
                    seen_t = set()
                    deduped_t = []
                    for t in track_results:
                        k = f"{(t.get('title') or '').lower()}|{(t.get('artist') or '').lower()}"
                        if k not in seen_t:
                            seen_t.add(k)
                            deduped_t.append(t)
                    track_results = sorted(deduped_t, key=lambda x: x.get("popularity", 0), reverse=True)[:20]
            except Exception:
                pass

        answer = f"Found {len(results)} {gl}{ll} artists{cl}."
        if track_results:
            answer += f" Plus {len(track_results)} top {gl.strip()} tracks."

        return SearchResponse(
            intent="similar_artists", answer=answer,
            results=track_results if track_results else results,
            similar_artists=results,
            confidence=95 if len(results) > 5 else 80 if results else 50,
            sources=sources, follow_ups=follow_ups[:4],
        )

    def _handle_track_search(self, parsed: ParsedQuery) -> SearchResponse:
        all_tracks = []
        sources = []
        provider_status = {}

        def _spotify_tracks():
            headers = self._spotify_headers(self.user, self.db)
            if not headers:
                return []

            # For genre-based searches (no specific artist), find genre artists first
            # then pull their top tracks for authentic genre results
            if parsed.genre and not parsed.artist_name:
                try:
                    from app.routes.ask_music import _parallel_artist_search
                    genre_artists, _ = _parallel_artist_search(
                        query=parsed.corrected_query, user=self.user, db=self.db,
                        genre_hint=parsed.genre, limit=8,
                    )
                    all_tracks = []
                    for artist in genre_artists[:8]:
                        artist_id = artist.get("spotify_id") or artist.get("id")
                        if not artist_id:
                            continue
                        try:
                            r = httpx.get(f"https://api.spotify.com/v1/artists/{artist_id}/top-tracks",
                                         headers=headers, params={"market": "US"}, timeout=8)
                            if r.status_code == 200:
                                for t in r.json().get("tracks", [])[:5]:
                                    all_tracks.append({
                                        "title": t.get("name"),
                                        "artist": ", ".join(a["name"] for a in t.get("artists", [])),
                                        "album": t.get("album", {}).get("name"),
                                        "duration_ms": t.get("duration_ms"),
                                        "popularity": t.get("popularity", 0),
                                        "spotify_id": t.get("id"),
                                        "spotify_url": (t.get("external_urls") or {}).get("spotify"),
                                        "artwork_url": (t.get("album", {}).get("images") or [{}])[0].get("url"),
                                        "image": (t.get("album", {}).get("images") or [{}])[0].get("url"),
                                        "preview_url": t.get("preview_url"),
                                        "genres": [parsed.genre],
                                        "_source": "spotify",
                                        "available_on": ["spotify"],
                                    })
                        except Exception:
                            continue
                    return all_tracks
                except Exception:
                    pass

            q = parsed.corrected_query
            if parsed.mood and parsed.genre:
                q = f"{parsed.mood} {parsed.genre}"
            elif parsed.artist_name:
                q = f"artist:{parsed.artist_name}"
            r = httpx.get("https://api.spotify.com/v1/search", headers=headers,
                         params={"q": q, "type": "track", "limit": 30}, timeout=12)
            if r.status_code != 200:
                return []
            return [{
                "title": t.get("name"),
                "artist": ", ".join(a["name"] for a in t.get("artists", [])),
                "album": t.get("album", {}).get("name"),
                "duration_ms": t.get("duration_ms"),
                "popularity": t.get("popularity", 0),
                "spotify_id": t.get("id"),
                "spotify_url": (t.get("external_urls") or {}).get("spotify"),
                "artwork_url": (t.get("album", {}).get("images") or [{}])[0].get("url"),
                "preview_url": t.get("preview_url"),
                "_source": "spotify",
                "available_on": ["spotify"],
            } for t in r.json().get("tracks", {}).get("items", [])]

        def _deezer_tracks():
            q = parsed.corrected_query
            if parsed.artist_name:
                q = parsed.artist_name
            elif parsed.genre:
                q = f"{parsed.mood + ' ' if parsed.mood else ''}{parsed.genre}"
            r = httpx.get("https://api.deezer.com/search/track", params={"q": q, "limit": 30}, timeout=12)
            if r.status_code != 200:
                return []
            return [{
                "title": t.get("title"),
                "artist": t.get("artist", {}).get("name", ""),
                "album": t.get("album", {}).get("title"),
                "duration_ms": (t.get("duration") or 0) * 1000,
                "popularity": min(int((t.get("rank") or 0) / 10000), 100),
                "deezer_id": str(t.get("id")),
                "artwork_url": t.get("album", {}).get("cover_medium"),
                "preview_url": t.get("preview"),
                "_source": "deezer",
                "available_on": ["deezer"],
            } for t in r.json().get("data", [])]

        with ThreadPoolExecutor(max_workers=2) as executor:
            futs = {
                executor.submit(lambda: _fetch_with_retry(_spotify_tracks, provider_name="Spotify")): "Spotify",
                executor.submit(lambda: _fetch_with_retry(_deezer_tracks, provider_name="Deezer")): "Deezer",
            }
            for fut in as_completed(futs, timeout=15):
                prov = futs[fut]
                try:
                    tracks, status = fut.result()
                    provider_status[prov.lower()] = status
                    if tracks:
                        sources.append(prov)
                        all_tracks.extend(tracks)
                except Exception as e:
                    provider_status[prov.lower()] = {"ok": False, "error": str(e)[:100]}

        # Dedupe
        seen = set()
        deduped = []
        for t in all_tracks:
            key = f"{(t.get('title') or '').lower()}|{(t.get('artist') or '').lower()}"
            if key not in seen:
                seen.add(key)
                deduped.append(t)
            else:
                for ex in deduped:
                    ek = f"{(ex.get('title') or '').lower()}|{(ex.get('artist') or '').lower()}"
                    if ek == key:
                        ex["available_on"] = list(set(ex.get("available_on", []) + t.get("available_on", [])))
                        if t.get("spotify_id") and not ex.get("spotify_id"):
                            ex.update({k: t[k] for k in ["spotify_id", "spotify_url"] if t.get(k)})
                        if t.get("deezer_id") and not ex.get("deezer_id"):
                            ex["deezer_id"] = t["deezer_id"]
                        break

        deduped.sort(key=lambda x: x.get("popularity", 0), reverse=True)
        deduped = deduped[:parsed.limit or 20]

        follow_ups = []
        if deduped:
            top = deduped[0]
            follow_ups = [
                f"Analyze {top.get('title')} by {top.get('artist')}",
                f"{parsed.genre or 'similar'} artists" if parsed.genre else "Similar artists",
            ]

        ml = f"{parsed.mood} " if parsed.mood else ""
        gl = f"{parsed.genre} " if parsed.genre else ""
        al = f" by {parsed.artist_name}" if parsed.artist_name else ""

        # For genre-based track searches, also fetch matching artists
        also_artists = []
        if parsed.genre and not parsed.artist_name:
            try:
                from app.routes.ask_music import _parallel_artist_search
                also_artists, _ = _parallel_artist_search(
                    query=parsed.corrected_query, user=self.user, db=self.db,
                    genre_hint=parsed.genre, limit=12,
                )
            except Exception:
                pass

        answer_parts = [f"Found {len(deduped)} {ml}{gl}tracks{al}."]
        if also_artists:
            answer_parts.append(f" Plus {len(also_artists)} {gl}artists.")

        return SearchResponse(
            intent="tracks", answer="".join(answer_parts),
            results=deduped, tracks=deduped,
            similar_artists=also_artists if also_artists else None,
            confidence=92 if len(deduped) > 5 else 75 if deduped else 40,
            sources=sources, follow_ups=follow_ups[:4], provider_status=provider_status,
        )

    def _handle_track_analysis(self, parsed: ParsedQuery) -> SearchResponse:
        from app.routes.ask_music import _find_track, _spotify_search_and_save, _try_fetch_spotify_features

        song = parsed.track_name or ""
        if parsed.artist_name:
            song = f"{parsed.track_name} by {parsed.artist_name}" if parsed.track_name else parsed.artist_name
        if not song:
            song = parsed.corrected_query or parsed.raw_query or ""
            for pfx in ["analyze", "analysis of", "breakdown of", "stats for", "details for", "info about", "info on"]:
                song = re.sub(r"(?i)^" + pfx + r"\s+", "", song)
            song = song.strip().rstrip("?!.")

        # Robust override from raw text: "<track> by <artist>"
        raw_q = (parsed.raw_query or parsed.corrected_query or "").strip()
        m = re.search(r"(?i)(?:analyze|analysis of|breakdown of|stats for|details for|info about|info on)?\s*(.+?)\s+by\s+(.+)$", raw_q)
        strict_song = None
        if m:
            title = m.group(1).strip(" '\"?!.")
            artist = m.group(2).strip(" '\"?!.")
            if title and artist:
                song = f"{title} by {artist}"
                strict_song = f'track:{title} artist:{artist}'

        # Prefer strict Spotify lookup first to avoid wrong high-popularity matches
        track = None
        if strict_song:
            track = _spotify_search_and_save(strict_song, self.user, self.db)
        track = track or _spotify_search_and_save(song, self.user, self.db) or _find_track(song, self.db)
        if not track:
            return SearchResponse(intent="deep_analysis", answer=f"Couldn't find '{song}'.", confidence=30)

        if not track.features:
            _try_fetch_spotify_features(track, self.user, self.db)

        if self._deep_analysis:
            try:
                analysis = self._deep_analysis(track.id, self.user, self.db)
                return SearchResponse(
                    intent="deep_analysis",
                    answer=f"Full breakdown of '{track.title}' by {track.artist}",
                    track=analysis.get("track"), sections=analysis.get("sections"),
                    radar_overview=analysis.get("radar_overview"), raw_features=analysis.get("raw_features"),
                    confidence=95, sources=["Spotify"],
                    follow_ups=[f"Artists like {track.artist}", f"More by {track.artist}"],
                )
            except Exception:
                pass

        return SearchResponse(
            intent="deep_analysis",
            answer=f"Found '{track.title}' by {track.artist} but full analysis unavailable.",
            track={"id": track.id, "title": track.title, "artist": track.artist},
            confidence=60, sources=["Spotify"],
        )

    def _handle_artist_analysis(self, parsed: ParsedQuery) -> SearchResponse:
        if not parsed.artist_name:
            return self._handle_artist_discovery(parsed)
        if self._similar_artists:
            similar = self._similar_artists(parsed.artist_name, self.user, self.db, limit=30)
            if similar:
                genres = []
                for a in similar[:10]:
                    genres.extend(a.get("genres", []))
                top_g = [g for g, _ in Counter(genres).most_common(5)]
                gstr = ", ".join(top_g) if top_g else "various genres"
                return SearchResponse(
                    intent="similar_artists",
                    answer=f"{parsed.artist_name} usually sits in {gstr}. Here are similar artists.",
                    results=similar, similar_artists=similar, confidence=92, sources=["Spotify"],
                    follow_ups=[f"Analyze {parsed.artist_name}'s top tracks",
                               f"Underground artists like {parsed.artist_name}",
                               f"Compare {parsed.artist_name} to {similar[0].get('name', '')}" if similar else None],
                )
        return self._handle_artist_discovery(parsed)

    def _handle_genre_compare(self, parsed: ParsedQuery) -> SearchResponse:
        items = parsed.comparison_items or []
        if len(items) < 2:
            return SearchResponse(intent="compare",
                answer="Specify two things to compare (e.g. 'drill vs trap').", confidence=40,
                follow_ups=["Compare drill vs trap", "Compare Drake vs Kendrick"])
        return SearchResponse(intent="compare", answer=f"Comparing {items[0]} vs {items[1]}.",
            confidence=70, follow_ups=[f"Tell me about {items[0]}", f"Tell me about {items[1]}"],
            metadata={"compare_a": items[0], "compare_b": items[1]})

    def _handle_taste_profile(self, parsed: ParsedQuery) -> SearchResponse:
        headers = self._spotify_headers(self.user, self.db)
        if not headers:
            return SearchResponse(intent="taste_profile", answer="Connect Spotify to see your profile.", confidence=50)

        top_artists = []
        top_tracks = []
        try:
            r = httpx.get("https://api.spotify.com/v1/me/top/artists",
                         headers=headers, params={"limit": 20, "time_range": "medium_term"}, timeout=12)
            if r.status_code == 200:
                for a in r.json().get("items", []):
                    top_artists.append({
                        "name": a.get("name"), "genres": a.get("genres", []),
                        "popularity": a.get("popularity", 0),
                        "image": (a.get("images") or [{}])[0].get("url"),
                        "spotify_url": (a.get("external_urls") or {}).get("spotify"),
                    })
            r2 = httpx.get("https://api.spotify.com/v1/me/top/tracks",
                          headers=headers, params={"limit": 20, "time_range": "medium_term"}, timeout=12)
            if r2.status_code == 200:
                for t in r2.json().get("items", []):
                    top_tracks.append({
                        "title": t.get("name"),
                        "artist": ", ".join(a["name"] for a in t.get("artists", [])),
                        "popularity": t.get("popularity", 0),
                        "artwork_url": (t.get("album", {}).get("images") or [{}])[0].get("url"),
                    })
        except Exception:
            pass

        all_g = []
        for a in top_artists:
            all_g.extend(a.get("genres", []))
        gc = Counter(all_g).most_common(10)

        return SearchResponse(
            intent="taste_profile", answer="Your music DNA based on recent listening.",
            top_artists=top_artists, top_tracks=top_tracks,
            genre_breakdown={"genres": [{"name": g, "count": c} for g, c in gc]},
            confidence=90 if top_artists else 50, sources=["Spotify"],
            follow_ups=["Show me artists I'd like", f"Underground {gc[0][0]} artists" if gc else "Discover new music"],
        )

    def _handle_passthrough(self, parsed: ParsedQuery) -> SearchResponse:
        """New feature intents ? frontend calls dedicated API endpoints."""
        return SearchResponse(
            intent=parsed.intent.value,
            answer=f"Routing to {parsed.intent.value.replace('_', ' ')}...",
            confidence=95,
            track_name=parsed.track_name,
            artist_name=parsed.artist_name,
            mood=parsed.mood,
            comparison_items=parsed.comparison_items,
        )

    def _handle_general(self, parsed: ParsedQuery) -> SearchResponse:
        """Try to answer general/ask questions using user's Spotify data."""
        print(f"[HANDLE_GENERAL CALLED] query={parsed.corrected_query}")
        # using httpx already imported at module level
        ql = parsed.corrected_query.lower()

        # Detect personal insight questions
        personal_keywords = ["my ", "i ", "do i", "am i", "what's my", "what is my", "show my", "my top", "i vibe", "i listen", "i prefer"]
        is_personal = any(k in ql for k in personal_keywords)

        print(f"[GENERAL] is_personal={is_personal}, has_headers_fn={bool(self._spotify_headers)}")
        if is_personal and self._spotify_headers:
            try:
                headers = self._spotify_headers(self.user, self.db)
                print(f"[GENERAL] headers={bool(headers)}")

                # Fetch top tracks
                top_resp = httpx.get("https://api.spotify.com/v1/me/top/tracks", headers=headers, params={"limit": 50, "time_range": "medium_term"}, timeout=15)
                top_tracks = top_resp.json().get("items", []) if top_resp.status_code == 200 else []
                print(f"[GENERAL] top_tracks status={top_resp.status_code}, count={len(top_tracks)}")

                if top_tracks:
                    print(f"[GENERAL] entering features block, first track keys: {list(top_tracks[0].keys())[:5]}")
                    # Fetch audio features
                    track_ids = [t.get("id","") for t in top_tracks[:50] if t.get("id")]
                    feat_resp = httpx.get("https://api.spotify.com/v1/audio-features", headers=headers, params={"ids": ",".join(track_ids)}, timeout=15)
                    features = feat_resp.json().get("audio_features", []) if feat_resp.status_code == 200 else []
                    features = [f for f in features if f]
                    print(f"[GENERAL] features count={len(features)}")

                    # Audio features may be unavailable (Spotify deprecated for most apps)
                    if features:
                        avg_tempo = sum(f.get("tempo", 0) for f in features) / len(features)
                        avg_energy = sum(f.get("energy", 0) for f in features) / len(features)
                        avg_dance = sum(f.get("danceability", 0) for f in features) / len(features)
                        avg_valence = sum(f.get("valence", 0) for f in features) / len(features)
                        avg_acoustic = sum(f.get("acousticness", 0) for f in features) / len(features)
                    else:
                        avg_tempo = 0
                        avg_energy = 0
                        avg_dance = 0
                        avg_valence = 0
                        avg_acoustic = 0

                        # Top genres from top artists
                        artist_ids = list(set(t["artists"][0]["id"] for t in top_tracks if t.get("artists")))[:20]
                        genres = []
                        if artist_ids:
                            ar = httpx.get("https://api.spotify.com/v1/artists", headers=headers, params={"ids": ",".join(artist_ids[:20])}, timeout=15)
                            if ar.status_code == 200:
                                for a in ar.json().get("artists", []):
                                    genres.extend(a.get("genres", []))

                        from collections import Counter
                        top_genres = [g for g, _ in Counter(genres).most_common(5)]

                        # Top artists
                        top_artist_names = list(dict.fromkeys(t["artists"][0]["name"] for t in top_tracks if t.get("artists")))[:5]

                        # Top tracks
                        top_track_names = [f"{t['name']} by {t['artists'][0]['name']}" for t in top_tracks[:5]]

                        # Build smart answer based on query
                        if "tempo" in ql or "bpm" in ql:
                            if avg_tempo > 0:
                                tempo_desc = "slow and chill" if avg_tempo < 100 else "mid-tempo grooves" if avg_tempo < 125 else "fast and energetic"
                                answer = f"Your average tempo is {avg_tempo:.0f} BPM - you lean toward {tempo_desc}."
                            else:
                                answer = f"Based on your top artists ({', '.join(top_artist_names[:3])}), your taste spans genres that typically range from 80-140 BPM. Your top genres are {', '.join(top_genres[:3]) if top_genres else 'varied'}."
                        elif "energy" in ql:
                            if avg_energy > 0:
                                answer = f"Your average energy level is {avg_energy:.0%}. {'You like high-energy bangers!' if avg_energy > 0.7 else 'You prefer a balanced vibe.' if avg_energy > 0.4 else 'You lean toward mellow, laid-back tracks.'}"
                            else:
                                answer = f"Your top genres ({', '.join(top_genres[:3])}) and artists ({', '.join(top_artist_names[:3])}) suggest {'high-energy taste' if any(g in ' '.join(top_genres) for g in ['rap','trap','edm','rock','punk']) else 'balanced energy levels'}."
                        elif "genre" in ql or "genres" in ql:
                            answer = f"Your top genres are: {', '.join(top_genres[:5]) if top_genres else 'varied mix'}. Based on {len(top_tracks)} of your most-played tracks."
                        elif "top artist" in ql or "most played artist" in ql or "favorite artist" in ql:
                            answer = f"Your most played artists: {', '.join(top_artist_names)}."
                        elif "top track" in ql or "top song" in ql or "most played song" in ql or "most played track" in ql:
                            answer = f"Your top tracks: {'; '.join(top_track_names)}."
                        elif "vibe" in ql or "mood" in ql or "taste" in ql or "personality" in ql or "listening" in ql:
                            if avg_valence > 0:
                                mood = "upbeat and energetic" if avg_valence > 0.6 else "balanced between happy and moody" if avg_valence > 0.35 else "introspective and moody"
                                answer = f"Your listening vibe is {mood}. Avg energy: {avg_energy:.0%}, danceability: {avg_dance:.0%}, tempo: {avg_tempo:.0f} BPM. Top genres: {', '.join(top_genres[:3]) if top_genres else 'varied'}."
                            else:
                                answer = f"Your vibe is defined by {', '.join(top_genres[:3]) if top_genres else 'diverse genres'}. Top artists: {', '.join(top_artist_names[:3])}. Your top tracks: {'; '.join(top_track_names[:3])}."
                        elif "night owl" in ql or "when do i" in ql:
                            answer = f"Based on your taste profile: energy {avg_energy:.0%}, valence {avg_valence:.0%}. {'Your dark, moody picks suggest night-owl tendencies.' if avg_valence < 0.4 and avg_energy < 0.6 else 'Your upbeat picks suggest daytime energy.'}"
                        elif "explicit" in ql:
                            explicit_count = sum(1 for t in top_tracks if t.get("explicit"))
                            answer = f"{explicit_count}/{len(top_tracks)} of your top tracks are explicit ({explicit_count/len(top_tracks)*100:.0f}%). {'You keep it clean!' if explicit_count/len(top_tracks) < 0.3 else 'You like it raw and unfiltered.'}"
                        elif "decade" in ql:
                            from collections import Counter
                            decades = Counter()
                            for t in top_tracks:
                                yr = t.get("album",{}).get("release_date","")[:4]
                                if yr.isdigit():
                                    decades[f"{yr[:3]}0s"] += 1
                            top_decade = decades.most_common(1)[0] if decades else ("unknown", 0)
                            answer = f"Your taste leans toward the {top_decade[0]} ({top_decade[1]}/{len(top_tracks)} tracks). Breakdown: {', '.join(f'{d}: {c}' for d,c in decades.most_common(5))}."
                        else:
                            if avg_tempo > 0:
                                answer = f"Based on your top {len(top_tracks)} tracks: avg tempo {avg_tempo:.0f} BPM, energy {avg_energy:.0%}, danceability {avg_dance:.0%}. Top genres: {', '.join(top_genres[:3]) if top_genres else 'varied'}. Top artists: {', '.join(top_artist_names[:3])}."
                            else:
                                answer = f"Based on your top {len(top_tracks)} tracks. Top genres: {', '.join(top_genres[:3]) if top_genres else 'varied'}. Top artists: {', '.join(top_artist_names[:3])}. Most played: {'; '.join(top_track_names[:3])}."

                        print(f"[GENERAL] RETURNING ANSWER: {answer[:80]}")
                        return SearchResponse(
                            intent="ask",
                            answer=answer,
                            confidence=90,
                            results=[{"name": t["name"], "artist": t["artists"][0]["name"], "id": t["id"],
                                      "image": t.get("album",{}).get("images",[{}])[0].get("url",""),
                                      "spotify_id": t["id"]} for t in top_tracks[:10]],
                            metadata={"avg_tempo": round(avg_tempo), "avg_energy": round(avg_energy, 2),
                                      "avg_danceability": round(avg_dance, 2), "avg_valence": round(avg_valence, 2),
                                      "top_genres": top_genres[:5], "top_artists": top_artist_names[:5]},
                        )
            except Exception as e:
                print(f"[GENERAL HANDLER] ERROR: {type(e).__name__}: {e}")
                import traceback; traceback.print_exc()

        # Fallback
        return SearchResponse(
            intent="general", answer=f"Processed: {parsed.corrected_query}",
            confidence=60, metadata={"_fallback_to_v1": True},
        )

    def _save_memory(self, parsed: ParsedQuery, response: SearchResponse):
        if not self._memory:
            return
        artists = [r.get("name") for r in (response.results or [])[:5] if isinstance(r, dict) and r.get("name")]
        tracks = []
        if response.track and isinstance(response.track, dict):
            tracks.append(f"{response.track.get('title', '')} by {response.track.get('artist', '')}")
        for t in (response.tracks or [])[:5]:
            if isinstance(t, dict):
                tracks.append(f"{t.get('title', '')} by {t.get('artist', '')}")
        entry = {"artists": artists, "tracks": tracks, "intent": response.intent,
                 "genre": parsed.genre, "location": parsed.location, "mood": parsed.mood,
                 "query": parsed.corrected_query[:100]}
        if artists or tracks:
            self._memory.add(self.user.id, entry)