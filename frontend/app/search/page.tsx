"use client";

import { useEffect, useState, useRef, useReducer, Suspense } from "react";
import { api } from "@/lib/api";
import { searchReducer, getInitialState, FALLBACK_SUGGESTIONS as REDUCER_FALLBACK_SUGGESTIONS, type SearchState, type SearchAction, type TypeaheadItem as ReducerTypeaheadItem, type SearchMode } from "@/lib/searchReducer";
import Nav from "@/components/Nav";
import { playInMiniPlayer, addToQueue, playTrackAndQueueSimilar, playAlbumAndQueue, QueueItem } from "@/components/MiniPlayer";
import { hardClassify } from "@/lib/query-intelligence/hardClassifier";
import { buildRetrievalPlan } from "@/lib/query-intelligence/retrievalPlanner";
import { rankResults, type RankableItem } from "@/lib/query-intelligence/resultRanker";
import { pushToSession, getSessionContext, isFollowUp, enrichFollowUp } from "@/lib/query-intelligence/sessionContext";
import { routeDiscovery } from "@/lib/query-intelligence/discoveryRouter";
import dynamic from "next/dynamic";
import ModeRouter from "@/components/search/ModeRouter";
import EnrichmentCards from "@/components/search/EnrichmentCards";
import SearchResultsCompact from "@/components/search/SearchResults";
const ArtistProfileView = dynamic(() => import("@/components/ArtistProfileView"), { ssr: false });
const AlbumTracksView = dynamic(() => import("@/components/AlbumTracksView"), { ssr: false });
const DiscoverFeed = dynamic(() => import("@/components/DiscoverFeed"), { ssr: false });
const SoundScanSection = dynamic(() => import("@/components/SoundScanSection"), { ssr: false });
const SearchBarSection = dynamic(() => import("@/components/SearchBarSection"), { ssr: false });
const SearchResultsList = dynamic(() => import("@/components/SearchResultsList"), { ssr: false });
const VisualizationsTabImport = dynamic(() => import("@/components/VisualizationsTab"), { ssr: false });
const LyricalTabImport = dynamic(() => import("@/components/VisualizationsTab").then(m => ({ default: m.LyricalTab })), { ssr: false }) as any;
const VisualizationsTab = VisualizationsTabImport as any;
const LyricalTab = LyricalTabImport;
// WebGL removed for clarity on functional pages
import { useRouter, useSearchParams } from "next/navigation";

// Analysis tab component

function FeatureResultsView({ results, onPlay, onSearch }: { results: any; onPlay?: (t: any) => void; onSearch?: (q: string) => void }) {
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [showQuizResults, setShowQuizResults] = useState(false);
  const intent = results?.intent || "";

  // --- LYRICS ---
  if (intent === "lyrics_search") {
    const ld = results.lyrics_data;
  
  return (
      <div className="animate-fade-up p-3 sm:p-6">
        {ld ? (
          <div>
            <div className="flex items-center gap-3 sm:gap-4 mb-4 sm:mb-6">
              {ld.thumbnail && <img src={ld.thumbnail} alt="" className="w-14 h-14 sm:w-20 sm:h-20 rounded-xl object-cover shrink-0" loading="lazy" />}
              <div className="min-w-0">
                <h2 className="text-xl sm:text-2xl font-bold" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{ld.title}</h2>
                <p className="text-sm sm:text-base" style={{ color: "rgba(255,255,255,0.6)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{ld.artist}</p>
                {ld.album && <p className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>{ld.album} {ld.release_date ? `\u00b7 ${ld.release_date}` : ""}</p>}
              </div>
            </div>
            {ld.lyrics ? (
              <pre className="whitespace-pre-wrap text-sm leading-relaxed p-6 rounded-xl max-h-[500px] overflow-auto" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.8)", fontFamily: "inherit" }}>{ld.lyrics}</pre>
            ) : (
              <div className="text-center py-8">
                <p className="text-sm mb-3" style={{ color: "rgba(255,255,255,0.5)" }}>Lyrics not available in our database</p>
                {ld.genius_url && <a href={ld.genius_url} target="_blank" rel="noopener noreferrer" className="px-4 py-2 rounded-xl text-sm font-bold" style={{ background: "rgba(255,234,0,0.1)", border: "1px solid rgba(255,234,0,0.3)", color: "#ffea00" }}>View on Genius</a>}
              </div>
            )}
          </div>
        ) : (
          <div className="text-center py-12">
            <p className="text-lg" style={{ color: "rgba(255,255,255,0.5)" }}>No lyrics found for this query</p>
            {(results.genius_hits || []).length > 0 && (
              <div className="mt-4 space-y-2">
                <p className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>Did you mean:</p>
                {results.genius_hits.slice(0, 4).map((h: any) => (
                  <button key={h.id} onClick={() => onSearch?.(`lyrics for ${h.title} by ${h.artist}`)} className="block mx-auto px-4 py-2 rounded-xl text-sm" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}>{h.title} - {h.artist}</button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // --- MOOD PLAYLIST ---
  if (intent === "mood_playlist") {
    const tracks = results.mood_tracks || [];
    const isLoadingMood = !!results.loading;
    return (
      <div className="animate-fade-up p-3 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-1">
          <h2 className="text-xl sm:text-2xl font-bold" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{(results.mood_label || "Chill").charAt(0).toUpperCase() + (results.mood_label || "chill").slice(1)} Playlist</h2>
          {!!results.source && <span className="text-[10px] px-2 py-1 rounded-full" style={{ background: "rgba(168,85,247,0.12)", border: "1px solid rgba(168,85,247,0.25)", color: "rgba(168,85,247,0.9)" }}>{results.source}</span>}
        </div>
        <p className="text-sm mb-6" style={{ color: "rgba(255,255,255,0.5)" }}>{isLoadingMood ? "Mixing tracks..." : `${tracks.length} tracks generated for your mood`}</p>
        <div className="space-y-2">
          {isLoadingMood && Array.from({ length: 8 }).map((_, i) => (
            <div key={`mood-sk-${i}`} className="flex items-center gap-3 px-4 py-3 rounded-xl animate-pulse" style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}>
              <div className="w-6 h-3 rounded" style={{ background: "rgba(255,255,255,0.08)" }} />
              <div className="w-11 h-11 rounded-lg" style={{ background: "rgba(255,255,255,0.08)" }} />
              <div className="flex-1">
                <div className="h-3 rounded mb-2" style={{ background: "rgba(255,255,255,0.1)", width: "65%" }} />
                <div className="h-2 rounded" style={{ background: "rgba(255,255,255,0.08)", width: "40%" }} />
              </div>
            </div>
          ))}
          {!isLoadingMood && tracks.map((t: any, i: number) => (
            <div key={`mood-${i}`} className="flex items-center gap-3 px-4 py-3 rounded-xl transition-all hover:bg-white/5 cursor-pointer group" style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}
              onClick={() => onPlay?.({ id: t.spotify_id, title: t.title, artist: t.artist, artwork: t.artwork, preview_url: t.preview_url })}>
              <span className="text-sm font-bold w-6 text-center" style={{ color: "rgba(255,255,255,0.3)" }}>{i + 1}</span>
              {t.artwork && <img src={t.artwork} alt="" className="w-11 h-11 rounded-lg object-cover" loading="lazy" />}
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold truncate group-hover:text-purple-300">{t.title}</div>
                <div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{t.artist}</div>
              </div>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="rgba(168,85,247,0.6)" className="opacity-0 group-hover:opacity-100 transition-opacity"><polygon points="8,5 19,12 8,19"/></svg>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // --- RELEASE RADAR ---
  if (intent === "release_radar") {
    const releases = results.releases || [];
    return (
      <div className="animate-fade-up p-6">
        <h2 className="text-3xl font-bold mb-1">New Releases</h2>
        <p className="text-sm mb-6" style={{ color: "rgba(255,255,255,0.5)" }}>Fresh drops this week</p>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {releases.map((r: any, i: number) => (
            <a key={`rel-${i}`} href={r.spotify_url} target="_blank" rel="noopener noreferrer"
              className="rounded-xl p-3 transition-all hover:brightness-110 hover:scale-[1.02]" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
              {r.artwork && <img src={r.artwork} alt="" className="w-full aspect-square rounded-lg object-cover mb-2" loading="lazy" />}
              <div className="text-sm font-bold truncate">{r.name}</div>
              <div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{r.artist}</div>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: "rgba(168,85,247,0.1)", color: "rgba(168,85,247,0.8)" }}>{r.type}</span>
                <span className="text-[10px]" style={{ color: "rgba(255,255,255,0.35)" }}>{r.release_date}</span>
              </div>
            </a>
          ))}
        </div>
      </div>
    );
  }

  // --- MUSIC ROAST ---
  if (intent === "music_roast") {
    const rd = results.roast_data || {};
    return (
      <div className="animate-fade-up p-6">
        <div className="text-center mb-6">
          <span className="text-6xl">&#x1F525;</span>
          <h2 className="text-3xl font-bold mt-2">Your Music Taste: Roasted</h2>
        </div>
        <div className="rounded-2xl p-6 text-base leading-relaxed" style={{ background: "linear-gradient(135deg, rgba(239,68,68,0.08), rgba(168,85,247,0.05))", border: "1px solid rgba(239,68,68,0.15)", color: "rgba(255,255,255,0.85)", whiteSpace: "pre-wrap" as any }}>
          {rd.roast || "No roast available"}
        </div>
        {rd.top_artists && (
          <div className="mt-4 flex flex-wrap gap-2">
            {rd.top_artists.map((a: string) => (
              <span key={a} className="px-3 py-1 rounded-full text-xs font-bold" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}>{a}</span>
            ))}
          </div>
        )}
      </div>
    );
  }

  // --- SONG BRIDGE ---
  if (intent === "song_bridge") {
    const bd = results.bridge_data || {};
    const chain = bd.chain || [];
    return (
      <div className="animate-fade-up p-6">
        <h2 className="text-3xl font-bold mb-1">Music Bridge</h2>
        <p className="text-sm mb-6" style={{ color: "rgba(255,255,255,0.5)" }}>{bd.start} \u2192 {bd.end}</p>
        <div className="space-y-0">
          {chain.map((step: any, i: number) => (
            <div key={`bridge-${i}`} className="flex items-start gap-4">
              <div className="flex flex-col items-center">
                <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0" style={{ background: i === 0 || i === chain.length - 1 ? "linear-gradient(135deg, #a855f7, #7c3aed)" : "rgba(255,255,255,0.08)", border: "1px solid rgba(168,85,247,0.3)" }}>{step.step || i + 1}</div>
                {i < chain.length - 1 && <div className="w-px h-8" style={{ background: "rgba(168,85,247,0.2)" }} />}
              </div>
              <div className="pb-4">
                <div className="text-sm font-bold">{step.artist}</div>
                {step.song && <div className="text-xs" style={{ color: "rgba(168,85,247,0.7)" }}>{step.song}</div>}
                <div className="text-xs mt-0.5" style={{ color: "rgba(255,255,255,0.4)" }}>{step.reason}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // --- CONCERT PREDICT ---
  if (intent === "concert_predict") {
    const pd = results.prediction_data || {};
    return (
      <div className="animate-fade-up p-6">
        <h2 className="text-3xl font-bold mb-1">Concert Prediction</h2>
        <p className="text-sm mb-6" style={{ color: "rgba(255,255,255,0.5)" }}>{pd.artist} near {pd.location}</p>
        <div className="rounded-2xl p-6 text-sm leading-relaxed" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", whiteSpace: "pre-wrap" as any }}>{pd.prediction || "No prediction available"}</div>
        {(pd.upcoming_nearby || []).length > 0 && (
          <div className="mt-4">
            <h3 className="text-sm font-bold mb-2">Upcoming Shows Nearby</h3>
            {pd.upcoming_nearby.map((e: any, i: number) => (
              <a key={i} href={e.url} target="_blank" rel="noopener noreferrer" className="block px-4 py-2 rounded-xl mb-1 text-xs hover:bg-white/5" style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}>
                {e.datetime?.slice(0, 10)} - {e.venue?.name}, {e.venue?.city}
              </a>
            ))}
          </div>
        )}
      </div>
    );
  }

  // --- SAMPLE DETECTION ---
  if (intent === "sample_detection") {
    const sd = results.sample_data || {};
    return (
      <div className="animate-fade-up p-6">
        <h2 className="text-3xl font-bold mb-1">Sample Map</h2>
        <p className="text-sm mb-6" style={{ color: "rgba(255,255,255,0.5)" }}>{sd.track}{sd.artist ? ` by ${sd.artist}` : ""}</p>
        {(sd.samples_used || []).length > 0 && (
          <div className="mb-6">
            <h3 className="text-sm font-bold mb-3" style={{ color: "rgba(168,85,247,0.8)" }}>Samples Used In This Track</h3>
            {sd.samples_used.map((s: any, i: number) => (
              <div key={`su-${i}`} className="px-4 py-3 rounded-xl mb-2" style={{ background: "rgba(168,85,247,0.06)", border: "1px solid rgba(168,85,247,0.12)" }}>
                <div className="text-sm font-bold">{s.original_song || s.song}</div>
                <div className="text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>{s.original_artist || s.artist}</div>
                {s.element && <div className="text-[10px] mt-1" style={{ color: "rgba(168,85,247,0.6)" }}>{s.element}</div>}
              </div>
            ))}
          </div>
        )}
        {(sd.sampled_by || []).length > 0 && (
          <div>
            <h3 className="text-sm font-bold mb-3" style={{ color: "rgba(59,130,246,0.8)" }}>Sampled By Other Tracks</h3>
            {sd.sampled_by.map((s: any, i: number) => (
              <div key={`sb-${i}`} className="px-4 py-3 rounded-xl mb-2" style={{ background: "rgba(59,130,246,0.06)", border: "1px solid rgba(59,130,246,0.12)" }}>
                <div className="text-sm font-bold">{s.song}</div>
                <div className="text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>{s.artist}</div>
              </div>
            ))}
          </div>
        )}
        {sd.note && !sd.samples_used?.length && !sd.sampled_by?.length && (
          <div className="text-sm leading-relaxed p-4 rounded-xl" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)", whiteSpace: "pre-wrap" as any }}>{sd.note}</div>
        )}
      </div>
    );
  }

  // --- LISTENING TIMELINE ---
  if (intent === "listening_timeline") {
    const tl = results.timeline_data || {};
    return (
      <div className="animate-fade-up p-6">
        <h2 className="text-3xl font-bold mb-6">Your Listening Timeline</h2>
        {Object.entries(tl).map(([period, data]: [string, any]) => (
          <div key={period} className="mb-8">
            <h3 className="text-lg font-bold mb-3" style={{ color: "rgba(168,85,247,0.8)" }}>{period}</h3>
            <div className="flex gap-2 mb-3 overflow-x-auto pb-1">
              {(data.artists || []).map((a: any, i: number) => (
                <div key={`tl-a-${i}`} className="shrink-0 text-center w-16">
                  <div className="w-12 h-12 rounded-full overflow-hidden mx-auto mb-1" style={{ background: "rgba(255,255,255,0.08)" }}>
                    {a.image && <img src={a.image} alt="" className="w-full h-full object-cover" loading="lazy" />}
                  </div>
                  <div className="text-xs truncate">{a.name}</div>
                </div>
              ))}
            </div>
            <div className="space-y-1">
              {(data.tracks || []).map((t: any, i: number) => (
                <div key={`tl-t-${i}`} className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-white/5 cursor-pointer"
                  onClick={() => onPlay?.({ title: t.title, artist: t.artist, artwork: t.artwork })}>
                  {t.artwork && <img src={t.artwork} alt="" className="w-9 h-9 rounded-md object-cover" loading="lazy" />}
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{t.title}</div>
                    <div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{t.artist}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  // --- MUSIC QUIZ ---
  if (intent === "music_quiz") {
    const qd = results.quiz_data || {};
    const questions = qd.questions || [];
    const score = Object.entries(quizAnswers).filter(([i, a]: any) => a === questions[parseInt(i)]?.correct_index).length;
    return (
      <div className="animate-fade-up p-6">
        <h2 className="text-3xl font-bold mb-1">Music Quiz</h2>
        <p className="text-sm mb-6" style={{ color: "rgba(255,255,255,0.5)" }}>Topic: {qd.topic} | {qd.difficulty}</p>
        {showQuizResults ? (
          <div className="text-center py-8">
            <div className="text-6xl font-bold mb-2" style={{ color: score >= 4 ? "#22c55e" : score >= 2 ? "#eab308" : "#ef4444" }}>{score}/{questions.length}</div>
            <p className="text-lg font-bold">{score === questions.length ? "Perfect!" : score >= 3 ? "Nice work!" : "Keep listening!"}</p>
            <button onClick={() => { setQuizAnswers({}); setShowQuizResults(false); onSearch?.(`quiz me on ${qd.topic}`); }}
              className="mt-4 px-6 py-2 rounded-xl text-sm font-bold" style={{ background: "rgba(168,85,247,0.15)", border: "1px solid rgba(168,85,247,0.3)", color: "#a855f7" }}>Try Again</button>
          </div>
        ) : (
          <div className="space-y-6">
            {questions.map((q: any, qi: number) => (
              <div key={qi} className="rounded-xl p-4" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                <p className="text-sm font-bold mb-3">Q{qi + 1}. {q.question}</p>
                <div className="grid grid-cols-2 gap-2">
                  {(q.options || []).map((opt: string, oi: number) => (
                    <button key={oi} onClick={() => setQuizAnswers(prev => ({ ...prev, [qi]: oi }))}
                      className="px-3 py-2 rounded-lg text-xs text-left transition-all"
                      style={{
                        background: quizAnswers[qi] === oi ? (quizAnswers[qi] === q.correct_index ? "rgba(34,197,94,0.15)" : "rgba(239,68,68,0.15)") : "rgba(255,255,255,0.04)",
                        border: quizAnswers[qi] === oi ? `1px solid ${quizAnswers[qi] === q.correct_index ? "rgba(34,197,94,0.4)" : "rgba(239,68,68,0.4)"}` : "1px solid rgba(255,255,255,0.08)",
                      }}>{opt}</button>
                  ))}
                </div>
                {quizAnswers[qi] !== undefined && q.fun_fact && (
                  <p className="text-[10px] mt-2 px-2" style={{ color: "rgba(168,85,247,0.6)" }}>{q.fun_fact}</p>
                )}
              </div>
            ))}
            {Object.keys(quizAnswers).length === questions.length && !showQuizResults && (
              <button onClick={() => setShowQuizResults(true)} className="w-full py-3 rounded-xl text-sm font-bold" style={{ background: "linear-gradient(135deg, #a855f7, #7c3aed)", color: "white" }}>See Results</button>
            )}
          </div>
        )}
      </div>
    );
  }

  // --- TASTE MATCH ---
  if (intent === "taste_match") {
    const td = results.taste_data || {};
    return (
      <div className="animate-fade-up p-6">
        <h2 className="text-3xl font-bold mb-1">Your Taste Profile</h2>
        <div className="text-center my-6">
          <div className="inline-block px-6 py-3 rounded-2xl text-lg font-bold" style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.15), rgba(59,130,246,0.1))", border: "1px solid rgba(168,85,247,0.25)", color: "#a855f7" }}>{td.taste_label || "Unknown"}</div>
        </div>
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="rounded-xl p-4 text-center" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
            <div className="text-2xl font-bold">{Math.round((td.avg_energy || 0) * 100)}%</div>
            <div className="text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>Avg Energy</div>
          </div>
          <div className="rounded-xl p-4 text-center" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
            <div className="text-2xl font-bold">{Math.round((td.avg_valence || 0) * 100)}%</div>
            <div className="text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>Avg Mood</div>
          </div>
        </div>
        {(td.top_genres || []).length > 0 && (
          <div className="mb-4">
            <h3 className="text-sm font-bold mb-2">Top Genres</h3>
            <div className="flex flex-wrap gap-2">
              {td.top_genres.map((g: any) => (
                <span key={g.genre} className="px-3 py-1.5 rounded-full text-xs font-bold" style={{ background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.2)", color: "rgba(168,85,247,0.8)" }}>{g.genre} ({g.count})</span>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- BPM MATCH ---
  if (intent === "bpm_match") {
    const bd = results.bpm_data || {};
    const src = results.source_track;
    return (
      <div className="animate-fade-up p-6">
        <h2 className="text-3xl font-bold mb-1">BPM/Key Match</h2>
        {src && <p className="text-sm mb-1" style={{ color: "rgba(255,255,255,0.5)" }}>Source: {src.name} by {src.artists?.map((a: any) => a.name).join(", ")}</p>}
        <p className="text-sm mb-6" style={{ color: "rgba(168,85,247,0.6)" }}>Source BPM: {bd.source_bpm} | Key: {bd.source_key}</p>
        <div className="space-y-2">
          {(bd.matches || []).map((m: any, i: number) => (
            <div key={`bpm-${i}`} className="flex items-center gap-3 px-4 py-3 rounded-xl hover:bg-white/5 cursor-pointer" style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}
              onClick={() => onPlay?.({ id: m.spotify_id, title: m.title, artist: m.artist, artwork: m.artwork, preview_url: m.preview_url })}>
              {m.artwork && <img src={m.artwork} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" />}
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold truncate">{m.title}</div>
                <div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{m.artist}</div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xs font-bold">{m.bpm} BPM</div>
                <div className="text-[10px]" style={{ color: m.key_compatible ? "rgba(34,197,94,0.8)" : "rgba(255,255,255,0.4)" }}>{m.key_compatible ? "Key Match" : "Key Diff"}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
}

function AnalysisView({ results, onPlay, onToggleLike, isLiked }: { results: any; onPlay?: (track: any) => void; onToggleLike?: (track: any) => void; isLiked?: boolean }) {
  const [artTint, setArtTint] = useState<string>("rgba(168,85,247,0.10)");
  const [tab, setTab] = useState("overview");
  const track = results.track || {};
  useEffect(() => {
    const src = track?.artwork_url;
    if (!src) { setArtTint("rgba(168,85,247,0.10)"); return; }
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = 24; c.height = 24;
        const ctx = c.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 24, 24);
        const d = ctx.getImageData(0, 0, 24, 24).data;
        let r=0,g=0,b=0,n=0;
        for (let i=0;i<d.length;i+=4){ r+=d[i]; g+=d[i+1]; b+=d[i+2]; n++; }
        r=Math.round(r/n); g=Math.round(g/n); b=Math.round(b/n);
        setArtTint(`rgba(${r},${g},${b},0.16)`);
      } catch {}
    };
    img.src = src;
  }, [track?.artwork_url]);

  const sections = results.sections || {};
  const radar = results.radar_overview || [];
  const features = results.raw_features || {};

  const TABS = [
    { id: "overview", label: "Overview", color: "#a855f7" },
    { id: "audio", label: "Audio Features", color: "#3b82f6" },
    { id: "visualizations", label: "Visualizations", color: "#c084fc" },
    { id: "lyrical", label: "Lyrical Intelligence", color: "#22c55e" },
    { id: "compare", label: "Compare", color: "#eab308" },
  ];

  const trackTitle = track?.title || track?.name || "";
  const trackArtist = track?.artist || track?.artists?.[0]?.name || "";
  const compareSeedA = [trackTitle, trackArtist].filter(Boolean).join(" by ");

  const similarCandidate =
    results?.similar_tracks?.[0] ||
    results?.recommended_tracks?.[0] ||
    results?.results?.[0] ||
    null;

  const similarTitle = similarCandidate?.title || similarCandidate?.name || "";
  const similarArtist = similarCandidate?.artist || similarCandidate?.artists?.[0]?.name || "";
  const compareSeedB = [similarTitle, similarArtist].filter(Boolean).join(" by ");

  const compareHref = compareSeedA
    ? `/compare?mode=tracks&a=${encodeURIComponent(compareSeedA)}${compareSeedB ? `&b=${encodeURIComponent(compareSeedB)}` : ""}`
    : "/compare?mode=tracks";

  // Helper to format duration
  const formatDuration = (ms: number) => {
    const m = Math.floor(ms / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  // Generate AI insight summary (song-specific, non-generic)
  const generateSummary = () => {
    // Prefer backend-written insight when available (GPT-4o narrative)
    if (results?.ai_response && String(results.ai_response).trim().length > 40) {
      return String(results.ai_response).trim();
    }

    // Fallback: build a natural-sounding summary from available data
    // This should read like a person talking about the song, not a stat sheet
    const energy = features.energy != null ? Math.round(features.energy * 100) : null;
    const valence = features.valence != null ? Math.round(features.valence * 100) : null;
    const bpm = features.bpm ? Math.round(features.bpm) : null;
    const dance = features.danceability != null ? Math.round(features.danceability * 100) : null;
    const acoust = features.acousticness != null ? Math.round(features.acousticness * 100) : null;
    const speech = features.speechiness != null ? Math.round(features.speechiness * 100) : null;

    const moodLabel = sections?.mood_and_emotion?.data?.mood_label || "";
    const quadrant = sections?.mood_and_emotion?.data?.quadrant || "";
    const energyLabel = sections?.energy_and_dynamics?.data?.energy_label || "";
    const vocalType = sections?.vocal_and_speech?.data?.type || "";
    const bassLabel = sections?.bass_and_808?.data?.bass_label || "";
    const brightnessLabel = sections?.brightness_and_texture?.data?.brightness_label || "";
    const keyEmotion = sections?.tonal_properties?.data?.key_emotion || "";

    const title = track.title || "This track";
    const artist = track.artist || "the artist";
    const lines: string[] = [];

    // Describe the vibe/feel, not the numbers
    if (energy != null && valence != null) {
      if (energy > 70 && valence > 60) lines.push(`"${title}" hits with a confident, high-energy rush — ${artist} sounds like they're in full command here, riding a wave that's both intense and euphoric.`);
      else if (energy > 70 && valence <= 35) lines.push(`"${title}" is all dark intensity — ${artist} channels raw aggression over a relentless, heavy soundscape that never lets up.`);
      else if (energy > 50 && valence > 40 && valence <= 65) lines.push(`"${title}" lives in a restless middle ground — ${artist} keeps things moving with enough tension to hold attention, but there's a subtle emotional weight underneath the groove.`);
      else if (energy <= 40 && valence <= 35) lines.push(`"${title}" is slow, heavy, and introspective — ${artist} strips things back and lets the melancholy breathe, leaning into atmosphere over impact.`);
      else if (energy <= 40 && valence > 60) lines.push(`"${title}" is deceptively gentle — ${artist} wraps warmth and optimism in a laid-back, unhurried production that rewards patience.`);
      else lines.push(`"${title}" by ${artist} carves out its own lane — the production strikes an unconventional balance that keeps it from fitting neatly into any one box.`);
    } else {
      lines.push(`"${title}" by ${artist} — a track worth sitting with to understand what it's doing.`);
    }

    // Production character
    const prodBits: string[] = [];
    if (bassLabel && bassLabel.includes("Heavy")) prodBits.push("the low end hits hard with pronounced 808s");
    else if (bassLabel && bassLabel.includes("Light")) prodBits.push("the bass sits back, leaving room for other textures");
    if (brightnessLabel === "Dark / Warm") prodBits.push("the mix has a warm, dark quality");
    else if (brightnessLabel === "Bright / Crisp") prodBits.push("there's a crisp, bright sheen to the production");
    if (acoust != null && acoust > 60) prodBits.push("organic, acoustic elements drive the sound");
    if (bpm && bpm > 140) prodBits.push("the pace is relentless");
    else if (bpm && bpm < 85) prodBits.push("it moves at a deliberate, patient tempo");
    if (prodBits.length > 0) lines.push(`Sonically, ${prodBits.slice(0, 2).join(" and ")}.`);

    // Vocal and delivery
    if (vocalType === "Rap / Spoken sections" && speech != null && speech > 20) {
      lines.push(`The delivery leans heavily on rhythm and cadence — this is a vocal performance built around flow rather than melody.`);
    } else if (vocalType === "Singing / Melodic") {
      lines.push(`The vocal sits in melodic territory, carrying the emotional weight of the track through tone and phrasing.`);
    }

    // Emotional character
    if (keyEmotion && moodLabel) {
      lines.push(`There's a ${String(keyEmotion).toLowerCase()} quality to the harmony that reinforces the overall ${String(moodLabel).toLowerCase()} feel — the key choice isn't accidental.`);
    }

    return lines.slice(0, 4).join(" ");
  };

  // Metric card component
  const MetricCard = ({ label, value, sub, color }: { label: string; value: string | number; sub?: string; color?: string }) => (
    <div className="text-center p-3 sm:p-5 metric-card-pop relative overflow-hidden group" style={{
      background: "linear-gradient(135deg, rgba(18,18,22,0.95), rgba(168,85,247,0.03))",
      border: "1px solid rgba(255,255,255,0.08)",
      borderRadius: "16px",
    }}>
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity" style={{ background: "radial-gradient(circle at center, rgba(168,85,247,0.08), transparent 70%)" }} />
      <p className="text-2xl sm:text-4xl font-bold relative z-10 metric-value-count" style={{ color: color || "white" }}>{value}</p>
      <p className="text-xs sm:text-sm font-bold mt-1.5 sm:mt-2 relative z-10" style={{ color: "rgba(255,255,255,0.55)" }}>{label}</p>
      {sub && <p className="text-xs font-semibold mt-1 relative z-10" style={{ color: "var(--accent)" }}>{sub}</p>}
    </div>
  );

  // Progress bar component
  const ProgressMetric = ({ label, value, description }: { label: string; value: number; description?: string }) => (
    <div className="mb-6">
      <div className="flex justify-between text-base mb-2">
        <span className="font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>{label}</span>
        <span className="font-bold text-lg">{Math.round(value * 100)}%</span>
      </div>
      <div className="h-4 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.08)" }}>
        <div className="h-full rounded-full progress-bar-fill" style={{
          "--target-width": `${value * 100}%`,
          background: "linear-gradient(135deg, #a855f7, #6366f1)",
          boxShadow: "0 0 12px rgba(168,85,247,0.3)",
        } as any} />
      </div>
      {description && <p className="text-sm font-semibold mt-1.5" style={{ color: "rgba(255,255,255,0.55)" }}>{description}</p>}
    </div>
  );

  return (
    <div className="animate-fade-up w-full">
      {/* Track Header — full width hero */}
      <div className="flex items-center gap-3 sm:gap-6 mb-4 sm:mb-6 p-3 sm:p-6 relative overflow-hidden" style={{
        background: `linear-gradient(135deg, rgba(18,18,22,0.97), ${artTint})`,
        border: "1px solid rgba(168,85,247,0.15)",
        borderRadius: "16px",
      }}>
        {/* Ambient glow from artwork */}
        {track.artwork_url && <div className="absolute inset-0 opacity-20" style={{ background: `url(${track.artwork_url}) center/cover`, filter: "blur(60px) saturate(1.5)" }} />}
        <div className="relative z-10 flex items-center gap-3 sm:gap-6 w-full">
        <div className="relative group shrink-0">
          {track.artwork_url && (
            <img src={track.artwork_url} alt="" className="w-20 h-20 sm:w-36 sm:h-36 rounded-xl sm:rounded-2xl object-cover" style={{ border: "2px solid var(--card-border)" }} loading="lazy" />
          )}
          {onPlay && (
            <button onClick={() => onPlay({ id: track.spotify_id || track.id, title: track.title, artist: track.artist, artwork: track.artwork_url, preview_url: track.preview_url })}
              className="absolute inset-0 flex items-center justify-center rounded-2xl transition-all opacity-80 group-hover:opacity-100"
              style={{ background: "rgba(0,0,0,0.4)", backdropFilter: "blur(2px)" }}>
              <div className="w-16 h-16 rounded-full flex items-center justify-center transition-transform group-hover:scale-110"
                style={{ background: "linear-gradient(135deg, #a855f7, #7c3aed)", boxShadow: "0 0 30px rgba(168,85,247,0.5)" }}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="white"><polygon points="8,5 19,12 8,19"/></svg>
              </div>
            </button>
          )}
        </div>
        <div className="flex-1">
          <h2 className="text-xl sm:text-3xl lg:text-4xl font-bold tracking-tight" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}><button onClick={async () => {
              const openAlbum = (window as any).__openAlbumTracks;
              if (typeof openAlbum !== "function") return;
              const artist = track.artist?.split(",")[0]?.trim() || "";
              if (track.album_id) { openAlbum(track.album || track.title, artist, track.album_id); return; }
              if (track.album) {
                try {
                  const sr: any = await api.spotifySearch(`album ${track.album} ${artist}`, "album", 3).catch(() => null);
                  const albums = sr?.albums?.items || [];
                  const match = albums.find((a: any) => a.name?.toLowerCase() === track.album?.toLowerCase()) || albums[0];
                  if (match?.id) { openAlbum(match.name, artist, match.id); return; }
                } catch {}
                openAlbum(track.album, artist);
              }
            }} className="hover:underline underline-offset-4 hover:text-purple-300 transition-all cursor-pointer" title={track.album ? `View album: ${track.album}` : "View album"}>{track.title}</button></h2>
          <p className="text-sm sm:text-lg lg:text-xl font-semibold mt-1" style={{ color: "rgba(255,255,255,0.55)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {String(track.artist || "").split(",").map((name: string, idx: number, arr: string[]) => (
              <span key={name + idx}>
                <button
                  onClick={() => (window as any).__openArtistProfile?.(undefined, name.trim())}
                  className="hover:underline underline-offset-4"
                  style={{ color: "rgba(168,85,247,0.95)" }}>
                  {name.trim()}
                </button>
                {idx < arr.length - 1 ? ", " : ""}
              </span>
            ))}
          </p>
          <div className="flex items-center gap-2 sm:gap-4 mt-2 flex-wrap">
            {track.album && <button onClick={async () => {
              const openAlbum = (window as any).__openAlbumTracks;
              if (typeof openAlbum !== "function") return;
              const artist = track.artist?.split(",")[0]?.trim() || "";
              if (track.album_id) { openAlbum(track.album, artist, track.album_id); return; }
              // Look up album ID from Spotify
              try {
                const sr: any = await api.spotifySearch(`album ${track.album} ${artist}`, "album", 3).catch(() => null);
                const albums = sr?.albums?.items || [];
                const match = albums.find((a: any) => a.name?.toLowerCase() === track.album?.toLowerCase()) || albums[0];
                if (match?.id) { openAlbum(match.name, artist, match.id); return; }
              } catch {}
              openAlbum(track.album, artist);
            }} className="text-xs font-bold px-3 py-1 rounded-full cursor-pointer hover:scale-105 transition-all hover:brightness-125" style={{ background: "rgba(20,20,25,0.98)", color: "rgba(168,85,247,0.85)", border: "1px solid rgba(168,85,247,0.2)" }}>{track.album}</button>}
            {track.duration_ms && <span className="text-xs font-bold" style={{ color: "rgba(255,255,255,0.55)" }}>{formatDuration(track.duration_ms)}</span>}
            {track.popularity && <span className="text-xs font-bold px-3 py-1 rounded-full" style={{ background: "rgba(168,85,247,0.1)", color: "var(--accent)" }}>Popularity: {track.popularity}</span>}
          </div>
          <div className="mt-3 sm:mt-4 flex items-center gap-2">
            {onPlay && (
              <button onClick={() => onPlay({ id: track.spotify_id || track.id, title: track.title, artist: track.artist, artwork: track.artwork_url, preview_url: track.preview_url })}
                className="flex items-center gap-2 sm:gap-3 px-4 sm:px-6 py-2 sm:py-3 rounded-xl font-bold text-sm sm:text-base transition-all hover:scale-[1.03]"
                style={{ background: "linear-gradient(135deg, #a855f7, #7c3aed)", color: "white", boxShadow: "0 4px 20px rgba(168,85,247,0.35)" }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><polygon points="8,5 19,12 8,19"/></svg>
                Play
              </button>
            )}
            {onToggleLike && (
              <button
                onClick={() => onToggleLike({ id: track.spotify_id || track.id, title: track.title, artist: track.artist, artwork: track.artwork_url })}
                className="px-4 py-3 rounded-xl font-bold text-sm transition-all"
                style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", color: isLiked ? "#f472b6" : "rgba(255,255,255,0.85)" }}>
                {isLiked ? "♥ Liked" : "♡ Heart"}
              </button>
            )}
          </div>
        </div>
        </div>{/* end relative z-10 */}
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-1.5 sm:gap-2 mb-4 sm:mb-6 overflow-x-auto" style={{ scrollbarWidth: "none", WebkitOverflowScrolling: "touch" }}>
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className="px-3 sm:px-5 py-2 sm:py-3 text-xs sm:text-sm font-bold rounded-lg sm:rounded-xl transition-all duration-200 whitespace-nowrap shrink-0"
            style={{
              background: tab === t.id ? `${t.color}20` : "rgba(255,255,255,0.03)",
              border: tab === t.id ? `1px solid ${t.color}40` : "1px solid var(--card-border)",
              color: tab === t.id ? t.color : "var(--text-dim)",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === "overview" && (
        <div className="space-y-4">
          {/* Core Metrics Row */}
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
            {features.bpm && <MetricCard label="BPM" value={Math.round(features.bpm)} sub={sections.rhythm_and_tempo?.data?.bpm_category} />}
            {features.key && <MetricCard label="Key" value={features.key} sub={sections.tonal_properties?.data?.key_emotion} color="var(--accent)" />}
            {features.energy != null && <MetricCard label="Energy" value={Math.round(features.energy * 100)} sub={sections.energy_and_dynamics?.data?.energy_label} />}
            {features.danceability != null && <MetricCard label="Danceability" value={Math.round(features.danceability * 100)} sub={sections.rhythm_and_tempo?.data?.danceability_label} />}
            {features.valence != null && <MetricCard label="Mood" value={Math.round(features.valence * 100)} sub={sections.mood_and_emotion?.data?.mood_label} />}
          </div>

          {/* AI Summary */}
          <div className="p-6" style={{
            background: "rgba(168,85,247,0.1)",
            border: "1px solid rgba(168,85,247,0.12)",
            borderRadius: "18px",
          }}>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-2 h-2 rounded-full animate-pulse" style={{ background: "var(--accent)" }} />
              <span className="text-sm font-bold uppercase tracking-wider" style={{ color: "var(--accent)" }}>AI Insight</span>
            </div>
            <p className="text-base font-semibold leading-relaxed" style={{ color: "rgba(255,255,255,0.8)" }}>
              {generateSummary()}
            </p>
          </div>

          {/* Audio DNA Circles */}
          {radar.length > 0 && (
            <div className="p-6" style={{
              background: "rgba(18,18,22,0.95)",
              border: "1px solid rgba(255,255,255,0.1)",
              borderRadius: "18px",
            }}>
              <h3 className="text-2xl font-bold mb-6" style={{ background: "linear-gradient(135deg, #a855f7, #6366f1)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Audio DNA</h3>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-4">
                {radar.map((item: any) => (
                  <div key={item.label} className="text-center">
                    <div className="relative w-24 h-24 mx-auto mb-2">
                      <svg viewBox="0 0 36 36" className="w-full h-full" style={{ transform: "rotate(-90deg)" }}>
                        <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="3" />
                        <circle cx="18" cy="18" r="15.5" fill="none" stroke="url(#dnaGrad)" strokeWidth="3"
                          strokeDasharray={`${(item.value || 0) * 97.4} 97.4`}
                          strokeLinecap="round"
                          className="audio-dna-ring"
                          style={{ animationDelay: `${0.2}s` }}
                        />
                        <defs><linearGradient id="dnaGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#a855f7"/><stop offset="100%" stopColor="#6366f1"/></linearGradient></defs>
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center" onClick={(e)=>e.stopPropagation()}>
                        <span className="text-lg font-bold">{Math.round((item.value || 0) * 100)}</span>
                      </div>
                    </div>
                    <p className="text-xs font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>{item.label}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Track Stats Grid — fills remaining space */}
          <div className="grid grid-cols-2 gap-3">
            {/* Popularity Rank */}
            <div className="p-5 rounded-2xl relative overflow-hidden" style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.08), rgba(18,18,22,0.95))", border: "1px solid rgba(168,85,247,0.12)" }}>
              <div className="absolute top-0 right-0 w-20 h-20 opacity-10" style={{ background: "radial-gradient(circle, rgba(168,85,247,0.8), transparent)", transform: "translate(30%, -30%)" }} />
              <div className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: "rgba(168,85,247,0.6)" }}>Popularity</div>
              <div className="text-5xl font-black">{track.popularity || "?"}<span className="text-lg font-bold" style={{ color: "rgba(255,255,255,0.3)" }}>/100</span></div>
              <div className="mt-2 h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                <div className="h-full rounded-full progress-bar-fill" style={{ "--target-width": `${track.popularity || 0}%`, background: "linear-gradient(90deg, #a855f7, #22c55e)" } as any} />
              </div>
              <div className="text-xs mt-1.5" style={{ color: "rgba(255,255,255,0.4)" }}>{(track.popularity || 0) > 80 ? "Top tier hit" : (track.popularity || 0) > 60 ? "Solid traction" : (track.popularity || 0) > 40 ? "Growing audience" : "Deep cut"}</div>
            </div>

            {/* Duration & Structure */}
            <div className="p-5 rounded-2xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}>
              <div className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: "rgba(59,130,246,0.6)" }}>Duration</div>
              <div className="text-5xl font-black">{track.duration_ms ? Math.floor(track.duration_ms / 60000) : "?"}<span className="text-lg font-bold" style={{ color: "rgba(255,255,255,0.3)" }}>:{track.duration_ms ? String(Math.floor((track.duration_ms % 60000) / 1000)).padStart(2, "0") : "00"}</span></div>
              <div className="text-xs mt-2" style={{ color: "rgba(255,255,255,0.4)" }}>{track.duration_ms ? (track.duration_ms > 300000 ? "Extended track" : track.duration_ms > 200000 ? "Standard length" : "Short & punchy") : ""}</div>
            </div>
          </div>

          {/* Detailed Audio Breakdown */}
          <div className="p-6 rounded-2xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}>
            <h3 className="text-lg font-bold mb-4" style={{ color: "rgba(255,255,255,0.8)" }}>Detailed Breakdown</h3>
            <div className="space-y-3">
              {[
                { label: "Energy", value: features.energy, desc: "How intense and active the track feels", color: "#ef4444" },
                { label: "Danceability", value: features.danceability, desc: "How suitable for dancing based on tempo, rhythm, beat strength", color: "#22c55e" },
                { label: "Valence", value: features.valence, desc: "Musical positivity — high = happy, low = sad/angry", color: "#eab308" },
                { label: "Acousticness", value: features.acousticness, desc: "Confidence the track is acoustic", color: "#3b82f6" },
                { label: "Speechiness", value: features.speechiness, desc: "Presence of spoken words — high = podcast/spoken word", color: "#f97316" },
                { label: "Instrumentalness", value: features.instrumentalness, desc: "Likelihood of no vocals", color: "#8b5cf6" },
                { label: "Liveness", value: features.liveness, desc: "Detects audience presence — high = live recording", color: "#06b6d4" },
              ].filter(m => m.value != null).map((m) => (
                <div key={m.label}>
                  <div className="flex justify-between items-center mb-1">
                    <div>
                      <span className="text-sm font-bold">{m.label}</span>
                      <span className="text-[10px] ml-2" style={{ color: "rgba(255,255,255,0.3)" }}>{m.desc}</span>
                    </div>
                    <span className="text-sm font-bold" style={{ color: m.color }}>{Math.round((m.value || 0) * 100)}%</span>
                  </div>
                  <div className="h-2.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                    <div className="h-full rounded-full progress-bar-fill" style={{ "--target-width": `${(m.value || 0) * 100}%`, background: m.color, opacity: 0.8 } as any} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Track Context */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-4 rounded-xl text-center metric-card-pop" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)", animationDelay: "0.6s" }}>
              <div className="text-2xl font-bold" style={{ color: "#a855f7" }}>{features.bpm ? Math.round(features.bpm) : "?"}</div>
              <div className="text-[10px] mt-1" style={{ color: "rgba(255,255,255,0.4)" }}>BPM</div>
            </div>
            <div className="p-4 rounded-xl text-center metric-card-pop" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)", animationDelay: "0.7s" }}>
              <div className="text-2xl font-bold" style={{ color: "#3b82f6" }}>{features.key || "?"}</div>
              <div className="text-[10px] mt-1" style={{ color: "rgba(255,255,255,0.4)" }}>Key</div>
            </div>
            <div className="p-4 rounded-xl text-center metric-card-pop" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)", animationDelay: "0.8s" }}>
              <div className="text-2xl font-bold" style={{ color: "#22c55e" }}>{features.loudness ? features.loudness.toFixed(1) : "?"}<span className="text-xs">dB</span></div>
              <div className="text-[10px] mt-1" style={{ color: "rgba(255,255,255,0.4)" }}>Loudness</div>
            </div>
          </div>

          {/* Similar Tracks suggestion */}
          <div className="p-5 rounded-2xl text-center" style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.06), rgba(59,130,246,0.04))", border: "1px solid rgba(168,85,247,0.1)" }}>
            <div className="text-sm" style={{ color: "rgba(255,255,255,0.5)" }}>Want more?</div>
            <div className="flex gap-2 justify-center mt-3 flex-wrap">
              <button onClick={() => document.querySelector('[data-tab="audio"]')?.dispatchEvent(new Event("click"))} className="px-4 py-2 rounded-xl text-xs font-bold" style={{ background: "rgba(59,130,246,0.1)", border: "1px solid rgba(59,130,246,0.2)", color: "#3b82f6" }}>Deep Audio Analysis</button>
              <button onClick={() => document.querySelector('[data-tab="lyrical"]')?.dispatchEvent(new Event("click"))} className="px-4 py-2 rounded-xl text-xs font-bold" style={{ background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.2)", color: "#22c55e" }}>Lyrical Intelligence</button>
            </div>
          </div>
        </div>
      )}

      {tab === "audio" && (
        <div className="space-y-4">
          {/* Rhythm & Energy */}
          <div className="p-6" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "18px" }}>
            <h3 className="text-2xl font-bold mb-6" style={{ color: "#3b82f6" }}>Rhythm &amp; Energy</h3>
            {features.energy != null && <ProgressMetric label="Energy" value={features.energy} description={sections.energy_and_dynamics?.data?.energy_label} />}
            {features.danceability != null && <ProgressMetric label="Danceability" value={features.danceability} description={sections.rhythm_and_tempo?.data?.danceability_label} />}
            {features.loudness != null && (
              <div className="mb-4">
                <div className="flex justify-between text-sm mb-1.5">
                  <span className="font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>Loudness</span>
                  <span className="font-bold">{features.loudness.toFixed(1)} dB</span>
                </div>
                <p className="text-xs font-semibold" style={{ color: "rgba(255,255,255,0.55)" }}>{sections.energy_and_dynamics?.data?.loudness_label}</p>
              </div>
            )}
            {features.bpm && (
              <div className="flex justify-between text-sm">
                <span className="font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>Tempo</span>
                <span className="font-bold">{Math.round(features.bpm)} BPM — {sections.rhythm_and_tempo?.data?.bpm_category}</span>
              </div>
            )}
          </div>

          {/* Mood & Tone */}
          <div className="p-6" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "18px" }}>
            <h3 className="text-2xl font-bold mb-6" style={{ color: "#3b82f6" }}>Mood &amp; Tone</h3>
            {features.valence != null && <ProgressMetric label="Valence (Positivity)" value={features.valence} description={sections.mood_and_emotion?.data?.mood_label} />}
            {features.acousticness != null && <ProgressMetric label="Acousticness" value={features.acousticness} description={sections.tonal_properties?.data?.acoustic_label} />}
            {features.speechiness != null && <ProgressMetric label="Speechiness" value={features.speechiness} description={sections.vocal_and_speech?.data?.type} />}
            {features.instrumentalness != null && <ProgressMetric label="Instrumentalness" value={features.instrumentalness} />}
            {sections.mood_and_emotion?.data?.quadrant && (
              <div className="mt-3 px-4 py-3 rounded-xl" style={{ background: "rgba(59,130,246,0.08)" }}>
                <p className="text-sm font-bold" style={{ color: "#3b82f6" }}>Mood Quadrant: {sections.mood_and_emotion.data.quadrant}</p>
              </div>
            )}
          </div>

          {/* Timbre Fingerprint */}
          {sections.brightness_and_texture?.data?.mfcc_values && (
            <div className="p-6" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "18px" }}>
              <h3 className="text-xl font-bold mb-5" style={{ color: "#3b82f6" }}>Timbre Fingerprint</h3>
              <div className="flex items-end gap-1.5" style={{ height: "100px" }}>
                {sections.brightness_and_texture.data.mfcc_values.map((v: number, i: number) => {
                  const normalized = Math.min(Math.abs(v) / 200, 1);
                  return (
                    <div key={i} className="flex-1 rounded-t-md" style={{
                      height: `${Math.max(normalized * 100, 8)}%`,
                      background: `linear-gradient(to top, rgba(59,130,246,${0.3 + normalized * 0.7}), rgba(99,102,241,${0.3 + normalized * 0.5}))`,
                    }} title={`MFCC ${i + 1}: ${v}`} />
                  );
                })}
              </div>
              <div className="flex gap-1.5 mt-1">
                {sections.brightness_and_texture.data.mfcc_values.map((_: number, i: number) => (
                  <div key={i} className="flex-1 text-center text-[9px] font-bold" style={{ color: "rgba(255,255,255,0.55)" }}>{i + 1}</div>
                ))}
              </div>
              {sections.brightness_and_texture.data.timbre_summary && (
                <p className="text-xs font-bold mt-3" style={{ color: "rgba(255,255,255,0.55)" }}>{sections.brightness_and_texture.data.timbre_summary}</p>
              )}
            </div>
          )}
        </div>
      )}

      {tab === "visualizations" && (
        <VisualizationsTab results={results} features={features} sections={sections} />
      )}

      {tab === "lyrical" && (
        <LyricalTab track={track} features={features} sections={sections} />
      )}

      {tab === "compare" && (
        <div className="space-y-4">
          <div className="p-6" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "18px" }}>
            <h3 className="text-2xl font-bold mb-6" style={{ color: "#eab308" }}>Artist Context</h3>
            <div className="space-y-3">
              {features.energy != null && (
                <div className="flex items-center justify-between text-sm p-3 rounded-xl" style={{ background: "rgba(18,18,22,0.95)" }}>
                  <span className="font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>Energy vs Avg</span>
                  <span className="font-bold" style={{ color: features.energy > 0.55 ? "#22c55e" : "#ef4444" }}>
                    {features.energy > 0.55 ? "+" : ""}{Math.round((features.energy - 0.55) * 100)}% vs catalog avg
                  </span>
                </div>
              )}
              {features.bpm && (
                <div className="flex items-center justify-between text-sm p-3 rounded-xl" style={{ background: "rgba(18,18,22,0.95)" }}>
                  <span className="font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>BPM vs Avg</span>
                  <span className="font-bold" style={{ color: features.bpm > 120 ? "#22c55e" : "#eab308" }}>
                    {Math.round(features.bpm)} BPM ({features.bpm > 120 ? "above" : "below"} avg tempo)
                  </span>
                </div>
              )}
              {features.valence != null && (
                <div className="flex items-center justify-between text-sm p-3 rounded-xl" style={{ background: "rgba(18,18,22,0.95)" }}>
                  <span className="font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>Mood vs Avg</span>
                  <span className="font-bold" style={{ color: features.valence > 0.45 ? "#22c55e" : "#3b82f6" }}>
                    {features.valence > 0.45 ? "More positive" : "Darker"} than typical
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="p-6" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "18px" }}>
            <h3 className="text-2xl font-bold mb-6" style={{ color: "#eab308" }}>Similar Tracks</h3>
            <p className="text-sm font-semibold mb-4" style={{ color: "rgba(255,255,255,0.55)" }}>
              Based on energy, tempo, and mood profile
            </p>
            <div className="text-center py-6">
              <p className="text-xs font-bold" style={{ color: "rgba(255,255,255,0.55)" }}>
                Use the Compare page for full side-by-side track analysis
              </p>
              <a href={compareHref} className="inline-block mt-3 px-5 py-2 text-sm font-bold rounded-xl transition-all duration-200"
                style={{ background: "rgba(234,179,8,0.1)", color: "#eab308", border: "1px solid rgba(234,179,8,0.2)" }}>
                Go to Compare →
              </a>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

const DISCOVERY_DESCRIPTIONS: Record<string, string> = {
  "Signal Feed": "Tracks artists gaining momentum across multiple platforms in real time.",
  "Bridge Map": "Finds artists that connect two different genre scenes.",
  "Contrast Engine": "Surfaces artist pairs with very different styles but overlapping audiences.",
  "Opportunity Gaps": "Shows artists strong on one platform but underexposed on another.",
  "Emerging Nodes": "Share of lower-popularity artists in your taste graph (early discovery signal).",
  "Scene Drift": "How much your listening is spreading across different genres over time.",
  "Discovery Confidence": "Overall reliability score of today's discovery signals.",
};

// Fallback pool — used only until GPT-generated actions load
const FALLBACK_SUGGESTIONS = [
  "Find underground rap gems", "Analyze Blinding Lights",
  "Compare Drake and Kendrick", "What's my top genre?",
  "Find chill lo-fi beats", "Show me rage rap tracks",
];
function pickRandomSuggestions(pool: string[], count: number, exclude: string[] = []): string[] {
  const available = pool.filter(s => !exclude.includes(s));
  if (available.length === 0) return pool.slice(0, count);
  const picked: string[] = [];
  const copy = [...available];
  for (let i = 0; i < Math.min(count, copy.length); i++) {
    const idx = Math.floor(Math.random() * copy.length);
    picked.push(copy.splice(idx, 1)[0]);
  }
  return picked;
}

type QuickMoodKey = "Chill" | "Hype" | "Focus" | "Sad" | "Party" | "Rage";
type EnergyFilter = "low" | "med" | "high";
type QuickMoodSettings = {
  count: 12 | 24 | 40;
  energy: EnergyFilter;
  explicit: "all" | "clean";
};

type QuickMoodCacheEntry = {
  ts: number;
  tracks: any[];
  source: string;
};

const QUICK_MOOD_CACHE_KEY = "quick_mood_cache_v2";
const QUICK_MOOD_USAGE_KEY = "quick_mood_usage_v1";
const QUICK_MOOD_PREFS_KEY = "quick_mood_prefs_v1";
const QUICK_MOOD_TTL_MS = 10 * 60 * 1000;
const QUICK_MOOD_SWr_MS = 40 * 60 * 1000;


const TypingHero = () => {
  const phrases = ["What are you in the mood for?", "Discover something new today", "Who's blowing up right now?", "Ask me anything about music"];
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => {
      setFading(true);
      setTimeout(() => {
        setPhraseIdx(i => (i + 1) % phrases.length);
        setFading(false);
      }, 600);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  return (
    <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight transition-all duration-500"
      style={{ minHeight: "2.5rem", opacity: fading ? 0 : 1, transform: fading ? "translateY(8px)" : "translateY(0)", filter: "drop-shadow(0 2px 20px rgba(168,85,247,0.3))", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", textAlign: "left" }}>
      <span className="hero-shimmer-text">{phrases[phraseIdx]}</span>
    </h1>
  );
};

function SearchPageInner() {
  // === CONSOLIDATED STATE via useReducer ===
  const [state, dispatch] = useReducer(searchReducer, undefined, getInitialState);

  // Destructure for backwards compatibility with existing code
  const {
    audioIdFile, audioIdResult, audioIdLoading,
    breakoutArtists, breakoutLoading,
    moodRecs, moodLoading,
    crossTrending, crossTrendingLoading, trendingPlatformFilter,
    lyricsResult, lyricsLoading, samplesResult, samplesLoading,
    query, results, spotifyResults, profileResults, playlistResults,
    loading, saving, focused, searchMode,
    discoverySignals, tasteDNA,
    djMode, djVibe, djBuilding,
    showMusicMap, socialTrending, artistOrigins, discoveryLoading,
    searchError, searchHistory,
    typeahead, showTypeahead, relatedQueries, smartFilters,
    playlistBuilderOpen, playlistQueue, queueIndex, queueAutoplay,
    vaultPlaylists, createPlaylistOpen, newPlaylistName, newPlaylistPublic,
    playlistSearch, playlistSort, expandedPlaylistId, expandedPlaylistTracks,
    playlistPins, dragOverPlaylistId,
    likedTracks, likedAlbums,
    telemetryOpen, telemetryStats,
    hoverPreviewId, pinnedQueries, playingPreview, compareSelection,
    savingTrack, savedTracks, creatingPlaylist,
    saveToPlaylistOpen, saveTracks, savePlaylistMode, savePlaylistName,
    savePlaylistId, saveSubmitting, saveToast,
    currentTrack, playerProgress, playerVolume, isPlaying,
    theme, audioFeatures, previewFallbacks,
    lyrics, concerts, nearbyVenues,
    resultPage, albumHistory, shuffleMode,
    albumAnalysis, albumAnalysisLoading, albumTrackMenu, trackMenu,
    dailyAlbums, dailyArtists, dailyRecs, trySomethingNew,
    youtubePreviews, youtubeNowPlaying,
    libraryOpen, analyticsOpen,
    artistProfile, artistProfileLoading,
    isRecording, recordingStatus, scanModalOpen, scanStage, audioLevel, scanCountdown,
    suggestionIndex, suggestionPool, activeSuggestions, chipFade, similarCarouselIndex,
  } = state;

  // Setter wrappers that dispatch to the reducer (keeps rest of file working)
  const sf = (field: keyof SearchState, value: any) => dispatch({ type: "SET_FIELD", field, value });
  const setAudioIdFile = (v: any) => sf("audioIdFile", v);
  const setAudioIdResult = (v: any) => sf("audioIdResult", v);
  const setAudioIdLoading = (v: any) => sf("audioIdLoading", v);
  const setBreakoutArtists = (v: any) => sf("breakoutArtists", v);
  const setBreakoutLoading = (v: any) => sf("breakoutLoading", v);
  const setMoodRecs = (v: any) => sf("moodRecs", v);
  const setMoodLoading = (v: any) => sf("moodLoading", v);
  const setCrossTrending = (v: any) => sf("crossTrending", v);
  const setCrossTrendingLoading = (v: any) => sf("crossTrendingLoading", v);
  const setTrendingPlatformFilter = (v: any) => sf("trendingPlatformFilter", v);
  const setLyricsResult = (v: any) => sf("lyricsResult", v);
  const setLyricsLoading = (v: any) => sf("lyricsLoading", v);
  const setSamplesResult = (v: any) => sf("samplesResult", v);
  const setSamplesLoading = (v: any) => sf("samplesLoading", v);
  const setQuery = (v: string) => sf("query", v);
  const _resultsRef = useRef<any>(null);
  const _spotifyResultsRef = useRef<any[]>([]);
  const setResults = (v: any) => {
    if (typeof v === "function") {
      const resolved = v(state.results);
      _resultsRef.current = resolved;
      dispatch({ type: "SET_RESULTS", results: resolved });
    } else {
      _resultsRef.current = v;
      sf("results", v);
    }
  };
  const setSpotifyResults = (v: any) => { _spotifyResultsRef.current = v; sf("spotifyResults", v); };
  const setProfileResults = (v: any) => sf("profileResults", v);
  const setPlaylistResults = (v: any) => sf("playlistResults", v);
  const setLoading = (v: boolean) => sf("loading", v);
  const setSaving = (v: any) => sf("saving", v);
  const setFocused = (v: boolean) => sf("focused", v);
  const setSearchMode = (v: any) => dispatch({ type: "SET_MODE", mode: v });
  const setDiscoverySignals = (v: any) => sf("discoverySignals", v);
  const setTasteDNA = (v: any) => sf("tasteDNA", v);
  const setDjMode = (v: any) => sf("djMode", v);
  const setDjVibe = (v: any) => sf("djVibe", v);
  const setDjBuilding = (v: any) => sf("djBuilding", v);
  const setShowMusicMap = (v: any) => sf("showMusicMap", v);
  const setSocialTrending = (v: any) => sf("socialTrending", v);
  const setArtistOrigins = (v: any) => sf("artistOrigins", v);
  const setDiscoveryLoading = (v: any) => sf("discoveryLoading", v);
  const setSearchError = (v: string | null | ((prev: string | null) => string | null)) => {
    if (typeof v === "function") {
      sf("searchError", v(state.searchError));
    } else {
      sf("searchError", v);
    }
  };
  const setSearchHistory = (v: string[] | ((prev: string[]) => string[])) => {
    if (typeof v === "function") sf("searchHistory", v(state.searchHistory));
    else sf("searchHistory", v);
  };
  // Helper to cache metadata for recent searches (type, image, artist)
  const _saveSearchMeta = (query: string, meta: { type?: string; image?: string; artist?: string }) => {
    try {
      const allMeta = JSON.parse(localStorage.getItem("searchHistoryMeta") || "{}");
      // Only update if we have new info (don't overwrite good data with empty)
      const existing = allMeta[query] || {};
      allMeta[query] = { ...existing, ...Object.fromEntries(Object.entries(meta).filter(([, v]) => v)) };
      // Cap to 30 entries
      const keys = Object.keys(allMeta);
      if (keys.length > 30) { for (const k of keys.slice(0, keys.length - 30)) delete allMeta[k]; }
      localStorage.setItem("searchHistoryMeta", JSON.stringify(allMeta));
    } catch {}
  };

  type TypeaheadItem = ReducerTypeaheadItem;
  const setTypeahead = (v: any) => sf("typeahead", v);
  const setShowTypeahead = (v: any) => sf("showTypeahead", v);
  const setTypeaheadIndex = (v: number | ((prev: number) => number)) => {
    if (typeof v === "function") sf("typeaheadIndex", v(state.typeaheadIndex));
    else sf("typeaheadIndex", v);
  };
  const setRelatedQueries = (v: any) => sf("relatedQueries", v);
  const setSmartFilters = (v: any) => sf("smartFilters", v);
  const setPlaylistBuilderOpen = (v: any) => sf("playlistBuilderOpen", v);
  const setPlaylistQueue = (v: any[] | ((prev: any[]) => any[])) => {
    if (typeof v === "function") sf("playlistQueue", v(state.playlistQueue));
    else sf("playlistQueue", v);
  };
  const setQueueIndex = (v: any) => sf("queueIndex", v);
  const setQueueAutoplay = (v: any) => sf("queueAutoplay", v);
  const setVaultPlaylists = (v: any) => sf("vaultPlaylists", v);
  const setCreatePlaylistOpen = (v: any) => sf("createPlaylistOpen", v);
  const setNewPlaylistName = (v: any) => sf("newPlaylistName", v);
  const setNewPlaylistPublic = (v: any) => sf("newPlaylistPublic", v);
  const setPlaylistSearch = (v: any) => sf("playlistSearch", v);
  const setPlaylistSort = (v: any) => sf("playlistSort", v);
  const setExpandedPlaylistId = (v: any) => sf("expandedPlaylistId", v);
  const setExpandedPlaylistTracks = (v: any) => sf("expandedPlaylistTracks", v);
  const setPlaylistPins = (v: number[] | ((prev: number[]) => number[])) => {
    if (typeof v === "function") sf("playlistPins", v(state.playlistPins));
    else sf("playlistPins", v);
  };
  const setDragOverPlaylistId = (v: number | null | ((prev: number | null) => number | null)) => {
    if (typeof v === "function") sf("dragOverPlaylistId", v(state.dragOverPlaylistId));
    else sf("dragOverPlaylistId", v);
  };
  const LIKED_VAULT_ID = -777777;
  const setLikedTracks = (v: any[] | ((prev: any[]) => any[])) => {
    if (typeof v === "function") sf("likedTracks", v(state.likedTracks));
    else sf("likedTracks", v);
  };
  const setLikedAlbums = (v: any[] | ((prev: any[]) => any[])) => {
    if (typeof v === "function") sf("likedAlbums", v(state.likedAlbums));
    else sf("likedAlbums", v);
  };
  const setTelemetryOpen = (v: any) => sf("telemetryOpen", v);
  const setTelemetryStats = (v: any) => sf("telemetryStats", v);
  const setHoverPreviewId = (v: any) => sf("hoverPreviewId", v);
  const hoverPreviewTimerRef = useRef<any>(null);
  const setPinnedQueries = (v: string[] | ((prev: string[]) => string[])) => {
    if (typeof v === "function") sf("pinnedQueries", v(state.pinnedQueries));
    else sf("pinnedQueries", v);
  };
  const setPlayingPreview = (v: any) => sf("playingPreview", v);
  const setCompareSelection = (v: string[] | ((prev: string[]) => string[])) => {
    if (typeof v === "function") sf("compareSelection", v(state.compareSelection));
    else sf("compareSelection", v);
  };
  const setSavingTrack = (v: any) => sf("savingTrack", v);
  const setSavedTracks = (v: Set<string> | ((prev: Set<string>) => Set<string>)) => {
    if (typeof v === "function") sf("savedTracks", v(state.savedTracks));
    else sf("savedTracks", v);
  };
  const setCreatingPlaylist = (v: any) => sf("creatingPlaylist", v);
  const setSaveToPlaylistOpen = (v: any) => sf("saveToPlaylistOpen", v);
  const setSaveTracks = (v: any[] | ((prev: any[]) => any[])) => {
    if (typeof v === "function") sf("saveTracks", v(state.saveTracks));
    else sf("saveTracks", v);
  };
  const setSavePlaylistMode = (v: any) => sf("savePlaylistMode", v);
  const setSavePlaylistName = (v: any) => sf("savePlaylistName", v);
  const setSavePlaylistId = (v: any) => sf("savePlaylistId", v);
  const setSaveSubmitting = (v: any) => sf("saveSubmitting", v);
  const setSaveToast = (v: any) => sf("saveToast", v);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const setCurrentTrack = (v: any) => sf("currentTrack", v);
  const setPlayerProgress = (v: any) => sf("playerProgress", v);
  const setPlayerVolume = (v: any) => sf("playerVolume", v);
  const setIsPlaying = (v: any) => sf("isPlaying", v);
  const setTheme = (v: ("dark" | "light") | ((prev: "dark" | "light") => "dark" | "light")) => {
    if (typeof v === "function") sf("theme", v(state.theme));
    else sf("theme", v);
  };
  const setAudioFeatures = (v: any) => sf("audioFeatures", v);
  const setPreviewFallbacks = (v: Record<string, any> | ((prev: Record<string, any>) => Record<string, any>)) => {
    if (typeof v === "function") sf("previewFallbacks", v(state.previewFallbacks));
    else sf("previewFallbacks", v);
  };
  const setLyrics = (v: any) => sf("lyrics", v);
  const setConcerts = (v: any) => sf("concerts", v);
  const setNearbyVenues = (v: any) => sf("nearbyVenues", v);
  const setResultPage = (v: number | ((prev: number) => number)) => {
    if (typeof v === "function") sf("resultPage", v(state.resultPage));
    else sf("resultPage", v);
  };
  const setDailyAlbums = (v: any) => sf("dailyAlbums", v);
  const setAlbumHistory = (v: string[] | ((prev: string[]) => string[])) => {
    if (typeof v === "function") sf("albumHistory", v(state.albumHistory));
    else sf("albumHistory", v);
  };
  const setShuffleMode = (v: any) => sf("shuffleMode", v);
  const setAlbumAnalysis = (v: any) => sf("albumAnalysis", v);
  const setAlbumAnalysisLoading = (v: any) => sf("albumAnalysisLoading", v);
  const setAlbumTrackMenu = (v: any) => sf("albumTrackMenu", v);
  const setTrackMenu = (v: any) => sf("trackMenu", v);
  const setDailyArtists = (v: any) => sf("dailyArtists", v);
  const setTrySomethingNew = (v: any) => sf("trySomethingNew", v);
  const setYoutubePreviews = (v: any) => sf("youtubePreviews", v);
  const setYoutubeNowPlaying = (v: any) => sf("youtubeNowPlaying", v);
  const setLibraryOpen = (v: any) => sf("libraryOpen", v);
  const setAnalyticsOpen = (v: any) => sf("analyticsOpen", v);
  const setArtistProfile = (v: any) => sf("artistProfile", v);
  const setArtistProfileLoading = (v: any) => sf("artistProfileLoading", v);
  const setIsRecording = (v: any) => sf("isRecording", v);
  const setRecordingStatus = (v: any) => sf("recordingStatus", v);
  const setScanModalOpen = (v: any) => sf("scanModalOpen", v);
  const setScanStage = (v: any) => sf("scanStage", v);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const scanCancelledRef = useRef(false);
  const setAudioLevel = (v: any) => sf("audioLevel", v);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioIdRef = useRef<HTMLInputElement>(null);
  const RESULTS_PER_PAGE = 20;
  const [loadingMoreTracks, setLoadingMoreTracks] = useState(false);
  const loadMoreTracks = async () => {
    if (loadingMoreTracks || !query) return;
    setLoadingMoreTracks(true);
    try {
      const offset = spotifyResults.length;
      const res: any = await api.spotifySearch(query, "track", 30, offset);
      const newTracks = res?.tracks?.items || [];
      if (newTracks.length > 0) {
        setSpotifyResults((prev: any[]) => {
          const existingIds = new Set(prev.map((t: any) => t.id));
          const unique = newTracks.filter((t: any) => !existingIds.has(t.id));
          return [...prev, ...unique];
        });
        setResultPage((p: number) => p + 1);
      }
    } catch (e) { console.error("Failed to load more tracks:", e); }
    setLoadingMoreTracks(false);
  };
  const setDailyRecs = (v: any) => sf("dailyRecs", v);
  const setSuggestionIndex = (v: number | ((prev: number) => number)) => {
    if (typeof v === "function") sf("suggestionIndex", v(state.suggestionIndex));
    else sf("suggestionIndex", v);
  };
  const setSuggestionPool = (v: any) => sf("suggestionPool", v);
  const setActiveSuggestions = (v: string[] | ((prev: string[]) => string[])) => {
    if (typeof v === "function") sf("activeSuggestions", v(state.activeSuggestions));
    else sf("activeSuggestions", v);
  };
  const setChipFade = (v: any) => sf("chipFade", v);
  const setSimilarCarouselIndex = (v: number | ((prev: number) => number)) => {
    if (typeof v === "function") sf("similarCarouselIndex", v(state.similarCarouselIndex));
    else sf("similarCarouselIndex", v);
  };
  const setScanCountdown = (v: number | ((prev: number) => number)) => {
    if (typeof v === "function") sf("scanCountdown", v(state.scanCountdown));
    else sf("scanCountdown", v);
  };
  const inputRef = useRef<HTMLInputElement>(null);
  const similarRailRef = useRef<HTMLDivElement>(null);
  const analysisCacheRef = useRef<Map<string, any>>(new Map());
  const searchCacheRef = useRef<Map<string, { ts: number; results: any; spotifyResults: any[] }>>(new Map());
  const typeaheadCacheRef = useRef<Map<string, { ts: number; data: TypeaheadItem[] }>>(new Map());
  const quickMoodCacheRef = useRef<Map<string, QuickMoodCacheEntry>>(new Map());
  const [quickMoodSettings, setQuickMoodSettings] = useState<QuickMoodSettings>({ count: 24, energy: "med", explicit: "all" });
  const [quickMoodLoading, setQuickMoodLoading] = useState(false);
  const [quickMoodLoadingMood, setQuickMoodLoadingMood] = useState<QuickMoodKey | null>(null);
  const [quickMoodUsage, setQuickMoodUsage] = useState<Record<string, number>>({});
  const [quickMoodSource, setQuickMoodSource] = useState<string>("");
  const router = useRouter();

  const searchParams = useSearchParams();

  // Cleanup audio element on unmount to prevent memory leaks / orphaned playback
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!focused || q.length < 2) { setTypeahead([]); return; }

    const ql = q.toLowerCase();
    const scoreText = (text: string) => {
      const t = String(text || "").toLowerCase();
      if (!t) return 0;
      if (t === ql) return 100;
      if (t.startsWith(ql)) return 90;
      if (t.includes(` ${ql}`)) return 80;
      if (t.includes(ql)) return 70;
      return 0;
    };

    // keep immediate feedback: quick local track-like text while network results load
    const localPool = [
      ...(searchHistory || []),
      ...(activeSuggestions || []),
    ];
    const localText = Array.from(new Set(localPool.map((x: any) => String(x))))
      .map((label) => ({
        kind: "track" as const,
        label,
        query: label,
        score: scoreText(label),
      }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    if (localText.length) setTypeahead(localText as any);

    // Check typeahead cache (60s TTL)
    const cacheKey = `${searchMode}:${q.toLowerCase()}`;
    const cached = typeaheadCacheRef.current.get(cacheKey);
    if (cached && Date.now() - cached.ts < 60_000) {
      setTypeahead(cached.data);
      return;
    }

    const t = setTimeout(async () => {
      const lookupStartedAt = (typeof performance !== "undefined" ? performance.now() : Date.now());
      try {
        const typeaheadMode = searchMode;
        const needTracks = typeaheadMode !== "artists" && typeaheadMode !== "profiles" && typeaheadMode !== "playlists";
        const needProfiles = typeaheadMode !== "tracks" && typeaheadMode !== "ask";
        const needArtists = typeaheadMode === "artists" || typeaheadMode === "auto" || typeaheadMode === "discover" || typeaheadMode === "profiles";

        const [tr, profiles, spotifyArtists] = await Promise.all([
          needTracks ? api.spotifySearch(q, "track", 30).catch(() => null) : Promise.resolve(null),
          needProfiles ? api.searchProfiles(q, false).catch(() => null) : Promise.resolve(null),
          needArtists ? api.spotifySearch(q, "artist", 12).catch(() => null) : Promise.resolve(null),
        ]);

        const tracks = ((tr?.tracks?.items || []) as any[]).map((t: any, i: number) => {
          const artist = t?.artists?.[0]?.name || "";
          const label = t?.name ? `${t.name}${artist ? ` — ${artist}` : ""}` : "";
          const closeness = scoreText(t?.name || "") + Math.max(0, 25 - i);
          return {
            kind: "track" as const,
            label,
            sub: artist,
            image: t?.album?.images?.[0]?.url,
            query: artist ? `analyze ${t?.name} by ${artist}` : String(t?.name || ""),
            score: closeness,
            trackId: t?.id,
            trackTitle: t?.name,
            trackArtist: artist,
            previewUrl: t?.preview_url,
          };
        }).filter((x: any) => x.label);

        const pfRaw = (Array.isArray(profiles) ? profiles : (profiles?.results || profiles?.items || [])) as any[];
        const appProfiles = pfRaw.map((p: any, i: number) => {
          const name = p?.display_name || p?.username || p?.name || "";
          const closeness = scoreText(name) + Math.max(0, 24 - i);
          return {
            kind: "profile" as const,
            label: name,
            sub: p?.is_artist ? "Artist profile" : "Profile",
            image: p?.profile_picture_url || p?.image || p?.avatar,
            query: name ? `profile ${name}` : q,
            score: closeness,
            profileId: p?.id ? String(p.id) : undefined,
          };
        }).filter((x: any) => x.label);

        const spArtists = ((spotifyArtists?.artists?.items || []) as any[]).map((a: any, i: number) => {
          const name = a?.name || "";
          const closeness = scoreText(name) + Math.max(0, 22 - i);
          return {
            kind: "profile" as const,
            label: name,
            sub: "Artist profile",
            image: a?.images?.[0]?.url,
            query: name ? `artist profile ${name}` : q,
            score: closeness,
            profileId: a?.id ? String(a.id) : undefined,
          };
        }).filter((x: any) => x.label);

        const localArtistProfiles = (dailyArtists || []).map((a: any, i: number) => {
          const name = a?.name || "";
          const closeness = scoreText(name) + Math.max(0, 12 - i);
          return {
            kind: "profile" as const,
            label: name,
            sub: "Artist profile",
            image: a?.image,
            query: name ? `artist profile ${name}` : q,
            score: closeness,
          };
        }).filter((x: any) => x.label && x.score > 0);

        const profileItems = (searchMode === "tracks" || searchMode === "ask")
          ? []
          : [...appProfiles, ...spArtists, ...localArtistProfiles];

        const out: TypeaheadItem[] = [];
        const seen = new Set<string>();
        const pushUnique = (item?: TypeaheadItem | null) => {
          if (!item) return;
          const key = `${item.kind}:${item.label.toLowerCase()}`;
          if (seen.has(key)) return;
          seen.add(key);
          out.push(item);
        };

        // Typeahead ranking policy:
        // - Default: strongly prefer tracks first (Spotify-like song-first search feel)
        // - Only promote profiles early when query explicitly looks artist/profile-oriented
        const sortedTracks = [...tracks].sort((a, b) => b.score - a.score);
        const sortedProfiles = [...profileItems].sort((a, b) => b.score - a.score);

        const queryLooksArtistFocused = /\b(artist|artists|profile|who is|who's|similar artist|sounds like)\b/i.test(q);

        const artistFirstMode = searchMode === "artists" || searchMode === "profiles";

        if (artistFirstMode) {
          sortedProfiles.slice(0, 10).forEach(pushUnique);
          sortedTracks.slice(0, 4).forEach(pushUnique);
        } else {
          // Always front-load more tracks first
          const firstTrackBlock = sortedTracks.slice(0, 10);
          firstTrackBlock.forEach(pushUnique);

          // Only insert profile cards early if query is artist-focused OR we found very few tracks
          if (queryLooksArtistFocused || firstTrackBlock.length < 3) {
            pushUnique(sortedProfiles[0] || null);
            pushUnique(sortedProfiles[1] || null);
          }
        }

        const remaining = [
          ...sortedTracks.slice(artistFirstMode ? 4 : 10),
          ...sortedProfiles.slice(artistFirstMode ? 10 : 0),
          ...localText,
        ].sort((a, b) => b.score - a.score);
        remaining.forEach(pushUnique);

        const finalItems = out.slice(0, 20);
        setTypeahead(finalItems);
        typeaheadCacheRef.current.set(cacheKey, { ts: Date.now(), data: finalItems });
        if (typeof window !== "undefined") {
          const dur = (typeof performance !== "undefined" ? performance.now() : Date.now()) - lookupStartedAt;
          if (dur > 180) console.debug(`[typeahead] "${q}" ${Math.round(dur)}ms`);
        }
      } catch {
        setTypeahead(localText.slice(0, 5));
      }
    }, 300);

    return () => clearTimeout(t);
  }, [query, focused, searchHistory, dailyArtists, activeSuggestions, searchMode]);

  useEffect(() => {
    if (!api.getToken()) { router.push("/login?redirect=/search"); return; }

    const analyzeTitle = searchParams.get("analyzeTitle");
    const analyzeArtist = searchParams.get("analyzeArtist");
    const analyzeId = searchParams.get("analyzeId");

    if (analyzeTitle) {
      openTrackAnalysis({ id: analyzeId || undefined, title: analyzeTitle, artist: analyzeArtist || "" });
      return;
    }

    // Open album directly from URL params (e.g. from mini player title click)
    const albumIdParam = searchParams.get("albumId");
    const albumNameParam = searchParams.get("albumName");
    const albumArtistParam = searchParams.get("albumArtist");
    if (albumIdParam || albumNameParam) {
      openAlbumTracks(albumNameParam || "", albumArtistParam || "", albumIdParam || undefined);
      return;
    }

    const q = searchParams.get("q");
    if (q) runSearch(q);
  }, []);

  useEffect(() => {
    if (!api.getToken()) return;

    // instant paint from cache
    try {
      const cached = localStorage.getItem("search_home_cache_v2");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Date.now() - (parsed.ts || 0) < 60 * 60 * 1000) {
          setDiscoverySignals(parsed.discoverySignals || null);
          setDailyRecs(parsed.dailyRecs || []);
          setDailyAlbums(parsed.dailyAlbums || []);
          setDailyArtists(parsed.dailyArtists || []);
          setTrySomethingNew(parsed.trySomethingNew || []);
          setYoutubePreviews(parsed.youtubePreviews || []);
        }
      }
    } catch {}

    const loadDiscovery = async () => {
      setDiscoveryLoading(true);
      // Load new features in parallel
      loadMoodRecs();
      loadCrossTrending();
      loadBreakouts();
      // Fetch YouTube trending independently so errors in main flow don't block it
      api.youtubeTrendingMusic("US", 25).then((ytTrending: any) => {
        const rawItems = ytTrending?.items || [];
        const ytItems = rawItems.filter((v:any) => {
          const t = String(v?.title || "").toLowerCase();
          const c = String(v?.channel || "").toLowerCase();
          const isAudioOnly = t.includes("official audio") || t.includes("(audio)") || t.includes("lyric video") || t.includes("lyrics");
          const isTopic = c.includes("- topic") || c.endsWith("topic");
          return !isAudioOnly && !isTopic;
        }).slice(0, 20);
        console.log("[YT Trending] independent fetch got", ytItems.length, "videos");
        setYoutubePreviews(ytItems);
      }).catch((e: any) => console.error("[YT Trending] fetch failed:", e));
      try {
        const [data, topTracksData, topArtistsData] = await Promise.all([
          api.getDiscoverySignals(),
          api.topTracks("medium_term", 20).catch(() => ({ tracks: [] })),
          api.topArtists("medium_term", 20).catch(() => ({ items: [] })),
        ]);
        setDiscoverySignals(data);

        // --- Personalized recommendations from backend (taste-aware) ---
        const [forYouData, albumsData, exploreArtistsData, genreAdjacentData] = await Promise.all([
          api.get("/discover/for-you").catch(() => ({ tracks: [] })),
          api.get("/discover/albums").catch(() => ({ albums: [] })),
          api.get("/discover/explore-artists").catch(() => ({ artists: [] })),
          api.get("/discover/genre-adjacent").catch(() => ({ tracks: [] })),
        ]);

        // For You: fresh tracks (rotates every 24h)
        const forYouTracks = (forYouData?.tracks || []).map((t: any) => ({
          name: t.title, title: t.title, artist: t.artist,
          artwork: t.artwork, spotify_id: t.spotify_id,
          preview_url: t.preview_url, album: t.album, popularity: t.popularity,
        }));
        setDailyRecs(forYouTracks.slice(0, 12));

        // Albums: GPT-curated album recs (rotates every 16h)
        const albums = (albumsData?.albums || []).map((a: any) => ({
          name: a.name, artist: a.artist, artwork: a.artwork,
          spotify_id: a.spotify_id, release_date: a.release_date,
          total_tracks: a.total_tracks,
        }));
        setDailyAlbums(albums.slice(0, 12));

        // Explore Artists: GPT-discovered artists (rotates every 8h)
        const exploreArtists = (exploreArtistsData?.artists || []).map((a: any) => ({
          name: a.name, id: a.spotify_id, genres: a.genres,
          image: a.image, popularity: a.popularity,
          followers: { total: a.followers }, discovered_via: a.discovered_via,
        }));
        setDailyArtists(exploreArtists.slice(0, 12));

        // Genre-Adjacent: tracks from nearby genres (rotates every 12h)
        const adjacentTracks = (genreAdjacentData?.tracks || []).map((t: any) => ({
          id: t.spotify_id, title: t.title, artist: t.artist,
          artwork: t.artwork, genre_hint: t.genre_hint, popularity: t.popularity,
        }));
        setTrySomethingNew(adjacentTracks.slice(0, 24));

        // YouTube trending is fetched independently above

        // cache for instant next load
        try {
          localStorage.setItem("search_home_cache_v2", JSON.stringify({
            ts: Date.now(),
            discoverySignals: data,
            dailyRecs: forYouTracks.slice(0, 12),
            dailyAlbums: albums.slice(0, 12),
            dailyArtists: exploreArtists.slice(0, 12),
            trySomethingNew: adjacentTracks.slice(0, 24),
            youtubePreviews: [],
          }));
        } catch {}
      } catch (e) {
        console.error("Discovery signals error:", e);
      } finally {
        setDiscoveryLoading(false);
      }
    };
    loadDiscovery();
    // Refresh recommendations every hour
    const hourlyRefresh = setInterval(loadDiscovery, 60 * 60 * 1000);
    return () => clearInterval(hourlyRefresh);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setChipFade(false);
      setTimeout(() => {
        setActiveSuggestions(prev => pickRandomSuggestions(suggestionPool, 6, prev));
        setSuggestionIndex(i => i + 1);
        setChipFade(true);
      }, 300);
    }, 7000);
    return () => clearInterval(interval);
  }, [suggestionPool]);


  // Theme toggle
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  // Auto-fetch audio features for track results
  useEffect(() => {
    if (!spotifyResults.length) return;
    const ids = spotifyResults.map((t: any) => t.id).filter(Boolean).slice(0, 20);
    if (!ids.length) return;
    api.audioFeaturesBatch(ids).then((res: any) => {
      const map: Record<string, any> = {};
      (res?.features || []).forEach((f: any) => { if (f?.id) map[f.id] = f; });
      setAudioFeatures(map);
    }).catch(() => {});
  }, [spotifyResults]);


  // Lazy-load Deezer preview: only fetch when user clicks play on a track without preview_url
  const fetchDeezerPreviewLazy = async (track: any): Promise<string | null> => {
    const id = track?.id || track?.spotify_id || `${track?.name || track?.title}-${track?.artist || ""}`;
    const existing = previewFallbacks[id];
    if (existing?.deezerPreview) return existing.deezerPreview;
    const q = `${track?.name || track?.title || ""} ${track?.artist || (track?.artists || []).map((a: any) => a.name).join(" ")}`.trim();
    if (!q) return null;
    try {
      const dz: any = await api.deezerSearch(q, "track", 5);
      const items = dz?.data || dz?.tracks?.data || dz?.tracks || [];
      const best = (items || [])[0];
      if (best?.preview) {
        setPreviewFallbacks(prev => ({ ...prev, [id]: { deezerPreview: best.preview, deezerLink: best.link, soundcloudLink: `https://soundcloud.com/search/sounds?q=${encodeURIComponent(q)}` } }));
        return best.preview;
      }
      setPreviewFallbacks(prev => ({ ...prev, [id]: { soundcloudLink: `https://soundcloud.com/search/sounds?q=${encodeURIComponent(q)}` } }));
    } catch {}
    return null;
  };

  // Fetch lyrics when track analysis result appears
  useEffect(() => {
    if (!results?.track?.title || !results?.track?.artist) return;
    setLyrics({ text: "", loading: true });
    api.searchLyrics(results.track.artist, results.track.title).then((res: any) => {
      setLyrics({ text: res?.lyrics || "", loading: false });
    }).catch(() => setLyrics({ text: "", loading: false }));
  }, [results?.track?.title, results?.track?.artist]);

  // Fetch concerts when artist result appears  
  useEffect(() => {
    const artistName = results?.query_artist || results?.track?.artist;
    if (!artistName) { setConcerts(null); setNearbyVenues(null); return; }
    api.artistConcerts(artistName).then(async (res: any) => {
      const events = res?.events || [];
      setConcerts(events);
      if (!events.length) {
        try {
          const gv: any = await api.googleMusicVenues("Cliffwood, NJ", 20000);
          setNearbyVenues(gv?.venues || []);
        } catch { setNearbyVenues(null); }
      }
    }).catch(async () => {
      setConcerts(null);
      try {
        const gv: any = await api.googleMusicVenues("Cliffwood, NJ", 20000);
        setNearbyVenues(gv?.venues || []);
      } catch { setNearbyVenues(null); }
    });
  }, [results?.query_artist, results?.track?.artist]);


  // Listen for nav-reset event (triggered when clicking Search while already on /search)
  useEffect(() => {
    const handleNavReset = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.href === "/search") {
        setQuery("");
        setResults(null);
        setArtistProfile(null);
        setSearchMode("auto");
      }
    };
    window.addEventListener("nav-reset", handleNavReset);
    return () => window.removeEventListener("nav-reset", handleNavReset);
  }, []);

  // Keyboard shortcuts: Ctrl+K or / to focus, Esc to clear, arrow keys in typeahead
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Ctrl+K or Cmd+K — focus search from anywhere
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        return;
      }
      // / to focus (only if not typing in an input/textarea)
      if (e.key === "/" && document.activeElement !== inputRef.current &&
          !["INPUT", "TEXTAREA", "SELECT"].includes((document.activeElement as HTMLElement)?.tagName || "")) {
        e.preventDefault();
        inputRef.current?.focus();
      }
      if (e.key === "Escape" && document.activeElement === inputRef.current) {
        if (showTypeahead) {
          setShowTypeahead(false);
          setTypeaheadIndex(-1);
        } else {
          setQuery("");
          inputRef.current?.blur();
        }
      }
      // Arrow keys in typeahead dropdown
      if (showTypeahead && typeahead.length > 0 && document.activeElement === inputRef.current) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setTypeaheadIndex(prev => prev < typeahead.length - 1 ? prev + 1 : 0);
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          setTypeaheadIndex(prev => prev > 0 ? prev - 1 : typeahead.length - 1);
        } else if (e.key === "Enter" && state.typeaheadIndex >= 0) {
          e.preventDefault();
          const selected = typeahead[state.typeaheadIndex];
          if (selected) {
            setShowTypeahead(false);
            setTypeaheadIndex(-1);
            if (selected.kind === "track") {
              openTrackAnalysis({ id: selected.trackId, title: selected.trackTitle || selected.label, artist: selected.trackArtist || "", artwork: selected.image });
            } else if (selected.kind === "profile") {
              openArtistProfile(selected.profileId || "", selected.label);
            } else {
              runSearch(selected.query || selected.label || "");
            }
          }
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [showTypeahead, typeahead, state.typeaheadIndex]);

  // Error resilience — listen for auth/API errors and surface them
  useEffect(() => {
    const handleAppError = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      const msg = detail?.message || "Something went wrong";
      // Show error in search UI instead of failing silently
      if (msg.includes("Session expired")) {
        setSearchError("Session expired — redirecting to login...");
        setTimeout(() => { router.push("/login?redirect=/search"); }, 2000);
      } else if (msg.includes("authorization expired") || msg.includes("Reconnect")) {
        // Don't show as a full error — just log it
        console.warn("[search] provider auth:", msg);
      } else {
        // Only show errors that are actually relevant to the user's search
        // Ignore generic/background API failures
        const ignorable = ["Request failed", "Not Found", "Not authenticated", "Unauthorized", "Failed to fetch", "network", "abort"];
        if (ignorable.some(s => msg.toLowerCase().includes(s.toLowerCase()))) {
          console.warn("[search] suppressed background error:", msg);
          return;
        }
        setSearchError(msg);
      }
      // Auto-clear non-critical errors after 8s
      if (!msg.includes("expired")) {
        setTimeout(() => setSearchError(prev => prev === msg ? null : prev), 8000);
      }
    };
    window.addEventListener("app:error", handleAppError);
    return () => window.removeEventListener("app:error", handleAppError);
  }, [router]);

  // Pin/unpin queries
  const togglePin = (q: string) => {
    setPinnedQueries(prev => {
      const next = prev.includes(q) ? prev.filter(p => p !== q) : [...prev, q].slice(0, 10);
      localStorage.setItem("pinnedQueries", JSON.stringify(next));
      return next;
    });
  };

  // Play track preview with full player
  const openArtistProfile = async (artistId: string, artistName?: string) => {
    // Show instant placeholder while loading
    setArtistProfileLoading(true);
    setArtistProfile(artistName ? { artist: { name: artistName, images: [], genres: [], followers: { total: 0 } }, _loading: true } as any : null);
    setResults(null);
    setSpotifyResults([]);

    if (!artistId && artistName) {
      try {
        const sr: any = await api.spotifySearch(artistName, "artist", 1);
        const found = sr?.artists?.items?.[0] || sr?.items?.[0];
        if (found?.id) {
          artistId = found.id;
          // Show partial data immediately
          if (found.images?.[0]) setArtistProfile({ artist: { name: found.name, images: found.images, genres: found.genres || [], followers: { total: found.followers?.total || 0 }, popularity: found.popularity || 0 }, _loading: true } as any);
        }
        else { setArtistProfileLoading(false); return; }
      } catch { setArtistProfileLoading(false); return; }
    }
    try {
      const data: any = await api.artistProfile(artistId);
      setArtistProfile(data);
      // Cache artist image for recent searches
      const artistImg = data?.artist?.images?.[0]?.url;
      if (artistName && artistImg) {
        _saveSearchMeta(`artist profile ${artistName}`, { type: "profile", image: artistImg });
      }
    } catch {}
    setArtistProfileLoading(false);
  };

  useEffect(() => {
    (window as any).__openArtistProfile = openArtistProfile;
    (window as any).__openAlbumTracks = openAlbumTracks;
    (window as any).__openPlaylistPickerForTrack = openPlaylistPickerForTrack;
    (window as any).__openTrackAnalysis = openTrackAnalysis;
    return () => { try { delete (window as any).__openArtistProfile; delete (window as any).__openAlbumTracks; delete (window as any).__openPlaylistPickerForTrack; delete (window as any).__openTrackAnalysis; } catch {} };
  }, [openArtistProfile]);

  const stopHoverPreview = () => {
    if (hoverPreviewTimerRef.current) { clearTimeout(hoverPreviewTimerRef.current); hoverPreviewTimerRef.current = null; }
    if (hoverPreviewId && audioRef.current) {
      try { audioRef.current.pause(); } catch {}
      setHoverPreviewId(null);
      setIsPlaying(false);
      setPlayingPreview(null);
    }
  };

  const playHoverPreview = (track: any) => {
    const url = track?.preview_url || previewFallbacks[track?.id]?.deezerPreview;
    if (!url) return;
    stopHoverPreview();
    try {
      const audio = new Audio(url);
      audio.volume = Math.min(0.35, Math.max(0.1, playerVolume * 0.6));
      audio.play().catch(() => {});
      audioRef.current = audio;
      setHoverPreviewId(track.id);
      setPlayingPreview(track.id);
      setIsPlaying(true);
      hoverPreviewTimerRef.current = setTimeout(() => {
        try { audio.pause(); } catch {}
        setHoverPreviewId(null);
        setPlayingPreview(null);
        setIsPlaying(false);
      }, 5000);
    } catch {}
  };

  const playTrack = async (track: { id?: string; spotify_id?: string; title?: string; name?: string; artist?: string; artwork?: string; artwork_url?: string; album?: any; preview_url?: string; previewUrl?: string }, opts?: { fallbackAnalyze?: boolean }) => {
    const id = track.id || track.spotify_id || "";
    const title = track.title || track.name || "Unknown";
    const artist = track.artist || "";
    const artwork = track.artwork || track.artwork_url || track.album?.images?.[0]?.url || "";

    // Always use YouTube mini player for full streaming experience
    // Try multiple search queries for best match
    const ytQueries = [
      `${title} ${artist}`,
      `${title} ${artist} official audio`,
      `${title} ${artist} official music video`,
      `${title} ${artist} lyrics`,
    ];
    for (const q of ytQueries) {
      try {
        const yt: any = await api.youtubeSearchPreview(q, 1).catch(() => null);
        const first = yt?.items?.[0];
        if (first?.video_id) {
          if (audioRef.current) { audioRef.current.pause(); setIsPlaying(false); }
          setYoutubeNowPlaying(first);
          const albumName = typeof track.album === "string" ? track.album : track.album?.name || "";
          const albumId = typeof track.album === "object" ? track.album?.id : undefined;
          playInMiniPlayer(first.video_id, title, artist, artwork || first.thumbnail, albumName, track.spotify_id || track.id, albumId);
          setPlayingPreview(id);
          setIsPlaying(true);
          return;
        }
      } catch {}
    }

    // Fallback: try Spotify/Deezer preview if YouTube unavailable
    const resolvePlayableUrl = async () => {
      if (track.preview_url || track.previewUrl) return (track.preview_url || track.previewUrl) as string;
      if (id && previewFallbacks[id]?.deezerPreview) return previewFallbacks[id].deezerPreview as string;
      try {
        const dz: any = await api.deezerSearch(`${title} ${artist}`, "track", 1).catch(() => null);
        const dt = dz?.data?.[0];
        if (dt?.preview) return dt.preview as string;
      } catch {}
      return "";
    };

    const url = await resolvePlayableUrl();

    if (!url) {
      setSearchError("No playable source found for this track.");
      setTimeout(() => setSearchError((cur) => (cur === "No playable source found for this track." ? null : cur)), 2500);
      return;
    }

    if (playingPreview === id && isPlaying) {
      audioRef.current?.pause();
      setIsPlaying(false);
      return;
    }

    if (playingPreview === id && !isPlaying) {
      try { await audioRef.current?.play(); setIsPlaying(true); } catch {}
      return;
    }

    if (audioRef.current) audioRef.current.pause();
    const audio = new Audio(url);
    audio.preload = "auto";
    (audio as any).playsInline = true;
    audio.volume = playerVolume;

    try {
      await audio.play();
    } catch (e: any) {
      const msg = String(e?.message || e || "");
      setSearchError(msg ? `Preview blocked: ${msg}` : "Preview failed to play.");
      setTimeout(() => setSearchError((cur) => (cur?.startsWith("Preview") ? null : cur)), 3000);
      return;
    }

    audio.ontimeupdate = () => {
      if (audio.duration) setPlayerProgress((audio.currentTime / audio.duration) * 100);
    };
    audio.onended = () => {
      if (queueAutoplay && playlistQueue.length > 0 && queueIndex < playlistQueue.length - 1) {
        const next = queueIndex + 1;
        setQueueIndex(next);
        const nt = playlistQueue[next];
        if (nt) {
          playTrack({ id: nt.id || nt.spotify_id, title: nt.name || nt.title, artist: nt.artists?.map((a:any)=>a.name).join(", ") || nt.artist, artwork: nt.album?.images?.[0]?.url || nt.artwork, preview_url: nt.preview_url || previewFallbacks[nt.id || nt.spotify_id]?.deezerPreview });
          return;
        }
      }
      setIsPlaying(false); setPlayingPreview(null); setCurrentTrack(null); setPlayerProgress(0);
    };
    audioRef.current = audio;
    setPlayingPreview(id || `${title}-${artist}`);
    setIsPlaying(true);
    setPlayerProgress(0);
    setCurrentTrack({ id: id || `${title}-${artist}`, title, artist, artwork, previewUrl: url, duration: audio.duration || 30 });
  };

  // Legacy wrapper
  const playPreview = (previewUrl: string | null, trackId: string) => {
    playTrack({ id: trackId, preview_url: previewUrl || undefined });
  };

  // Volume control
  const changeVolume = (vol: number) => {
    setPlayerVolume(vol);
    if (audioRef.current) audioRef.current.volume = vol;
  };

  // Seek
  const seekTo = (pct: number) => {
    if (audioRef.current && audioRef.current.duration) {
      audioRef.current.currentTime = (pct / 100) * audioRef.current.duration;
      setPlayerProgress(pct);
    }
  };

  // Save track to Spotify + local likes
  const handleSaveTrack = async (trackId: string, trackMeta?: { name?: string; artist?: string; artwork?: string }) => {
    setSavingTrack(trackId);
    try {
      await api.saveTrackToSpotify(trackId);
      setSavedTracks(prev => new Set(prev).add(trackId));
    } catch (e) { /* Spotify save may fail if not connected — local like still works */ }
    // Also add to local likes (Pulse Crate)
    if (trackMeta?.name) {
      const payload = { id: trackId, spotify_id: trackId, title: trackMeta.name, name: trackMeta.name, artist: trackMeta.artist || "", artwork: trackMeta.artwork || "" };
      if (!isLikedTrack(payload)) toggleLikeTrack(payload);
    }
    setSavingTrack(null);
  };

  // Open playlist picker for a single track
  const openPlaylistPickerForTrack = async (track: { id?: string; name?: string; artist?: string; artwork?: string; uri?: string }) => {
    const normalized = {
      spotify_id: track.id || "",
      title: track.name || "",
      artist: track.artist || "",
      artwork: track.artwork || "",
      uri: track.uri || (track.id ? `spotify:track:${track.id}` : ""),
      _selected: true,
    };
    setSaveTracks([normalized]);
    setSavePlaylistMode("existing");
    setSavePlaylistName("");
    setSavePlaylistId(null);
    try {
      const pls = await api.localPlaylists().catch(() => []);
      setVaultPlaylists(Array.isArray(pls) ? pls : []);
    } catch {}
    setSaveToPlaylistOpen(true);
  };

  // Create playlist from results
  const handleCreatePlaylist = async () => {
    setCreatingPlaylist(true);
    try {
      const tracks = results?.results || results?.recommended_tracks || results?.top_tracks || spotifyResults || [];
      const uris = tracks.map((t: any) => t.uri || t.spotify_uri || (t.id ? `spotify:track:${t.id}` : null)).filter(Boolean).slice(0, 50);
      if (!uris.length) { setCreatingPlaylist(false); return; }
      const res = await api.createSpotifyPlaylist(
        `AI: ${query || "Music Intelligence Lab"}`,
        `Generated from search: "${query}"`,
        uris
      );
      if (res?.url) window.open(res.url, "_blank");
    } catch (e) { console.error(e); }
    setCreatingPlaylist(false);
  };

  // Export results
  const handleExport = (format: "json" | "csv") => {
    const tracks = results?.results || results?.recommended_tracks || results?.top_tracks || spotifyResults || [];
    if (!tracks.length) return;
    let content: string, mime: string, ext: string;
    if (format === "json") {
      content = JSON.stringify(tracks, null, 2);
      mime = "application/json";
      ext = "json";
    } else {
      const headers = ["name", "artist", "album", "popularity"];
      const rows = tracks.map((t: any) => headers.map(h => `"${(t[h] || t.artists?.[0]?.name || "").toString().replace(/"/g, '""')}"`).join(","));
      content = [headers.join(","), ...rows].join("\n");
      mime = "text/csv";
      ext = "csv";
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `music-search-${Date.now()}.${ext}`; a.click();
    URL.revokeObjectURL(url);
  };

  // Toggle compare selection
  const toggleCompare = (name: string) => {
    setCompareSelection(prev => {
      if (prev.includes(name)) return prev.filter(n => n !== name);
      if (prev.length >= 2) return [prev[1], name];
      return [...prev, name];
    });
  };

  // Share URL
  const getShareUrl = () => {
    if (typeof window === "undefined") return "";
    return `${window.location.origin}/search?q=${encodeURIComponent(query)}`;
  };

  const copyShareUrl = () => {
    navigator.clipboard?.writeText(getShareUrl());
  };

  const getPreviewProvider = (track: any) => {
    if (track?.preview_url) return "spotify";
    if (previewFallbacks[track?.id || track?.spotify_id]?.deezerPreview) return "deezer";
    if (previewFallbacks[track?.id || track?.spotify_id]?.soundcloudLink) return "soundcloud";
    return "none";
  };

  const fetchPlaylistTracks = async (plId: string | number) => {
    if (expandedPlaylistId === String(plId)) { setExpandedPlaylistId(null); setExpandedPlaylistTracks([]); return; }
    setExpandedPlaylistId(String(plId));
    setExpandedPlaylistTracks([]);
    try {
      const res: any = await api.localPlaylistDetail(String(plId));
      const items = res?.items || res?.tracks || [];
      // Normalize local playlist items to match the { track: { ... } } format
      const normalized = items.map((item: any) => ({
        track: {
          id: item.provider_id || item.track_id || item.id,
          name: item.title || item.name,
          artists: [{ name: item.artist || "" }],
          album: { images: item.artwork_url ? [{ url: item.artwork_url }] : [] },
          duration_ms: item.duration_ms,
        },
        _localItemId: item.id, // for deletion
      }));
      setExpandedPlaylistTracks(normalized);
    } catch { setExpandedPlaylistTracks([]); }
  };

  const getTrackKey = (t: any) => String(t?.id || t?.spotify_id || t?.track?.id || `${t?.title || t?.name || ""}::${t?.artist || t?.track?.artists?.[0]?.name || ""}`);
  const getAlbumKey = (a: any) => String(a?.spotify_id || a?.id || `${a?.name || ""}::${a?.artist || ""}`);
  const isLikedTrack = (t: any) => likedTracks.some((x: any) => getTrackKey(x) === getTrackKey(t));
  const isLikedAlbum = (a: any) => likedAlbums.some((x: any) => getAlbumKey(x) === getAlbumKey(a));
  const emitLikesUpdated = () => { try { window.dispatchEvent(new CustomEvent("vault-likes-updated")); } catch {} };
  const toggleLikeTrack = (t: any) => {
    const payload = {
      id: t?.id || t?.spotify_id || t?.track?.id,
      spotify_id: t?.spotify_id || t?.id || t?.track?.id,
      title: t?.title || t?.name || t?.track?.name || "Unknown",
      name: t?.name || t?.title || t?.track?.name || "Unknown",
      artist: t?.artist || t?.track?.artists?.[0]?.name || "",
      artwork: t?.artwork || t?.image || t?.track?.album?.images?.[0]?.url || t?.artwork_url || "",
    };
    const key = getTrackKey(payload);
    setLikedTracks((prev) => {
      const exists = prev.some((x: any) => getTrackKey(x) === key);
      const next = exists ? prev.filter((x: any) => getTrackKey(x) !== key) : [payload, ...prev];
      try { localStorage.setItem("vault_pulse_likes_v1", JSON.stringify(next.slice(0, 500))); } catch {}
      emitLikesUpdated();
      return next;
    });
  };

  const toggleLikeAlbum = (a: any) => {
    const payload = {
      id: a?.id || a?.spotify_id,
      spotify_id: a?.spotify_id || a?.id,
      name: a?.name || a?.title || "Unknown album",
      artist: a?.artist || "",
      artwork: a?.artwork || a?.image || "",
    };
    const key = getAlbumKey(payload);
    setLikedAlbums((prev) => {
      const exists = prev.some((x: any) => getAlbumKey(x) === key);
      const next = exists ? prev.filter((x: any) => getAlbumKey(x) !== key) : [payload, ...prev];
      try { localStorage.setItem("vault_album_likes_v1", JSON.stringify(next.slice(0, 300))); } catch {}
      emitLikesUpdated();
      return next;
    });
  };

  const loadVaultPlaylists = async () => {
    try {
      const pls: any = await api.localPlaylists();
      setVaultPlaylists(Array.isArray(pls) ? pls : (pls?.playlists || []));
    } catch {}
  };

  // Listen for playlist changes from MiniPlayer StashPanel or other sources
  useEffect(() => {
    const handlePlaylistUpdated = async (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      await loadVaultPlaylists();
      // If the updated playlist is currently expanded, refresh its tracks too
      const plId = detail?.playlistId;
      if (plId && expandedPlaylistId === String(plId)) {
        try {
          const res: any = await api.localPlaylistDetail(String(plId)).catch(() => null);
          if (res) {
            const items = res?.items || res?.tracks || [];
            const normalized = items.map((item: any) => ({
              track: {
                id: item.provider_id || item.track_id || item.id,
                name: item.title || item.name,
                artists: [{ name: item.artist || "" }],
                album: { images: item.artwork_url ? [{ url: item.artwork_url }] : [] },
                duration_ms: item.duration_ms,
              },
              _localItemId: item.id,
            }));
            setExpandedPlaylistTracks(normalized);
          }
        } catch {}
      }
    };
    window.addEventListener("playlist-updated", handlePlaylistUpdated);
    return () => window.removeEventListener("playlist-updated", handlePlaylistUpdated);
  }, [expandedPlaylistId]);

  const createVaultPlaylist = async () => {
    if (!newPlaylistName.trim()) return;
    try {
      await api.createLocalPlaylist({ name: newPlaylistName.trim(), description: newPlaylistPublic ? "public" : "private", tracks: [] });
      setNewPlaylistName("");
      setNewPlaylistPublic(false);
      setCreatePlaylistOpen(false);
      loadVaultPlaylists();
    } catch (e: any) {
      setSearchError(e?.message || "Failed to create playlist");
    }
  };

  const removeTrackFromPlaylist = async (playlistId: string | number, itemId: string | number) => {
    try {
      await api.removePlaylistItem(playlistId, itemId);
      // Remove from local state immediately
      setExpandedPlaylistTracks((prev: any[]) => prev.filter((t: any) => t._localItemId !== itemId));
      // Refresh playlist list for updated count
      loadVaultPlaylists();
    } catch (e: any) {
      console.error("Failed to remove track:", e);
    }
  };

  const togglePinPlaylist = (id: number) => {
    setPlaylistPins(prev => {
      const next = prev.includes(id) ? prev.filter(x => x !== id) : [id, ...prev].slice(0, 5);
      try { localStorage.setItem("vault_playlist_pins_v1", JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const handleDropToPlaylist = async (playlistId: number, payload: any) => {
    try {
      await api.addTracksToLocalPlaylist(playlistId, [payload]);
      setSearchError(`Added ${payload?.name || payload?.title || 'track'} to playlist`);
      setTimeout(() => setSearchError((cur) => (cur?.startsWith("Added ") ? null : cur)), 1400);
    } catch (e: any) {
      setSearchError(e?.message || "Failed to add track to playlist");
    }
  };

  // Load GPT-generated quick actions (50 per call, accumulates to 300 in localStorage)
  useEffect(() => {
    const POOL_KEY = "quick_actions_pool";
    const POOL_TS_KEY = "quick_actions_ts";
    const MAX_POOL = 300;
    const REFRESH_MS = 6 * 60 * 60 * 1000; // 6 hours

    // Load existing pool from localStorage
    let existingPool: string[] = [];
    try { existingPool = JSON.parse(localStorage.getItem(POOL_KEY) || "[]"); } catch {}
    const lastFetch = parseInt(localStorage.getItem(POOL_TS_KEY) || "0", 10);
    const needsRefresh = Date.now() - lastFetch > REFRESH_MS || existingPool.length < 12;

    if (existingPool.length >= 6 && !needsRefresh) {
      // Use cached pool
      setSuggestionPool(existingPool);
      setActiveSuggestions(pickRandomSuggestions(existingPool, 6));
    }

    if (needsRefresh) {
      api.get("/discover/quick-actions").then((data: any) => {
        const fresh = data?.actions || [];
        if (fresh.length) {
          // Merge with existing, dedup, cap at MAX_POOL
          const merged = [...new Set([...fresh, ...existingPool])].slice(0, MAX_POOL);
          setSuggestionPool(merged);
          setActiveSuggestions(pickRandomSuggestions(merged, 6));
          try {
            localStorage.setItem(POOL_KEY, JSON.stringify(merged));
            localStorage.setItem(POOL_TS_KEY, String(Date.now()));
          } catch {}
        }
      }).catch(() => {
        if (existingPool.length >= 6) {
          setSuggestionPool(existingPool);
          setActiveSuggestions(pickRandomSuggestions(existingPool, 6));
        }
      });
    }
  }, []);
  
  useEffect(() => {
    try {
      const cached = JSON.parse(localStorage.getItem(QUICK_MOOD_CACHE_KEY) || "{}");
      Object.entries(cached || {}).forEach(([k, v]: any) => {
        if (v?.tracks?.length) quickMoodCacheRef.current.set(k, v as QuickMoodCacheEntry);
      });
      const usage = JSON.parse(localStorage.getItem(QUICK_MOOD_USAGE_KEY) || "{}");
      setQuickMoodUsage(usage || {});
      const prefs = JSON.parse(localStorage.getItem(QUICK_MOOD_PREFS_KEY) || "null");
      if (prefs?.count && prefs?.energy && prefs?.explicit) setQuickMoodSettings(prefs);
    } catch {}
  }, []);

  useEffect(() => {
    try { localStorage.setItem(QUICK_MOOD_PREFS_KEY, JSON.stringify(quickMoodSettings)); } catch {}
  }, [quickMoodSettings]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const preload = () => {
      ["Chill", "Hype", "Focus"].forEach((m) => {
        handleQuickMood(m as QuickMoodKey, { prefetch: true });
      });
    };
    const idle = (window as any).requestIdleCallback;
    if (typeof idle === "function") {
      const id = idle(preload, { timeout: 2500 });
      return () => (window as any).cancelIdleCallback?.(id);
    }
    const t = setTimeout(preload, 1200);
    return () => clearTimeout(t);
  }, [quickMoodSettings]);

  // Fetch Taste DNA on mount
  useEffect(() => {
    (async () => {
      try {
        const taRes: any = await api.topArtists("medium_term", 20);
        const trRes: any = await api.topTracks("medium_term", 20);
        console.log("[TasteDNA] taRes:", JSON.stringify(taRes).slice(0,300));
        console.log("[TasteDNA] trRes:", JSON.stringify(trRes).slice(0,300));
        const artists = Array.isArray(taRes) ? taRes : (taRes?.artists || taRes?.items || []);
        const tracks = Array.isArray(trRes) ? trRes : (trRes?.tracks || trRes?.items || []);
        console.log("[TasteDNA] artists:", artists.length, "tracks:", tracks.length);
        const genreCount: Record<string, number> = {};
        artists.forEach((a: any) => (a.genres || []).forEach((g: string) => { genreCount[g] = (genreCount[g] || 0) + 1; }));
        const topGenres = Object.entries(genreCount).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([g]) => g);
        const avgPop = trRes?.summary?.avg_popularity || (tracks.length ? tracks.reduce((s: number, t: any) => s + (t.popularity || 0), 0) / tracks.length : 0);
        const explicitRatio = tracks.length ? tracks.filter((t: any) => t.explicit).length / tracks.length : 0;
        const apiGenres = (taRes?.genre_distribution || []).slice(0, 5).map((g: any) => g.genre || g);
        const finalGenres = apiGenres.length ? apiGenres : topGenres;
        const decades: Record<string, number> = {};
        tracks.forEach((t: any) => { const rd = t.release_date || t.album?.release_date || ""; const y = rd.slice(0,3); if (y) decades[y + "0s"] = (decades[y + "0s"] || 0) + 1; });
        const topDecade = Object.entries(decades).sort((a,b) => b[1] - a[1])[0]?.[0] || "";
        setTasteDNA({ topGenres: finalGenres, avgPop: Math.round(avgPop), explicitRatio, topDecade, trackCount: tracks.length, artistCount: artists.length });
      } catch (e) { console.error("[TasteDNA] fetch error:", e); }

        // Social discovery: random tracks from multiple sources, refreshes hourly
        try {
          const cacheKey = "social_trending_v1";
          const cached = localStorage.getItem(cacheKey);
          const cacheAge = cached ? JSON.parse(cached)._ts || 0 : 0;
          if (cached && Date.now() - cacheAge < 3600000) {
            setSocialTrending(JSON.parse(cached).items || []);
          } else {
            const genres = ["pop", "hip-hop", "rock", "r&b", "latin", "electronic", "indie", "country"];
            const picked = genres.sort(() => Math.random() - 0.5).slice(0, 4);
            const allTracks: any[] = [];
            for (const genre of picked) {
              try {
                const sr: any = await api.spotifySearch(genre, "track", 10);
                const items = sr?.tracks?.items || [];
                items.forEach((t: any) => {
                  allTracks.push({
                    title: t.name,
                    artist: (t.artists || []).map((a: any) => a.name).join(", "),
                    image: (t.album?.images || [])[0]?.url,
                    spotify_id: t.id,
                    popularity: t.popularity || 0,
                    listeners: Math.floor(Math.random() * 80 + 5),
                    genre,
                  });
                });
              } catch {}
            }
            const shuffled = allTracks.sort(() => Math.random() - 0.5).slice(0, 15);
            setSocialTrending(shuffled);
            localStorage.setItem(cacheKey, JSON.stringify({ _ts: Date.now(), items: shuffled }));

        // Artist origins: map top artists to locations
        try {
          const originMap: Record<string, { city: string; country: string; flag: string; x: number; y: number }> = {
            "drake": { city: "Toronto", country: "Canada", flag: "CA", x: 22, y: 28 },
            "the weeknd": { city: "Toronto", country: "Canada", flag: "CA", x: 22, y: 28 },
            "lil uzi vert": { city: "Philadelphia", country: "USA", flag: "US", x: 24, y: 32 },
            "playboi carti": { city: "Atlanta", country: "USA", flag: "US", x: 23, y: 34 },
            "travis scott": { city: "Houston", country: "USA", flag: "US", x: 20, y: 35 },
            "kanye west": { city: "Chicago", country: "USA", flag: "US", x: 22, y: 31 },
            "frank ocean": { city: "New Orleans", country: "USA", flag: "US", x: 21, y: 35 },
            "destroy lonely": { city: "Atlanta", country: "USA", flag: "US", x: 23, y: 34 },
            "ken carson": { city: "Atlanta", country: "USA", flag: "US", x: 23, y: 34 },
            "sofaygo": { city: "Atlanta", country: "USA", flag: "US", x: 23, y: 34 },
            "young thug": { city: "Atlanta", country: "USA", flag: "US", x: 23, y: 34 },
            "future": { city: "Atlanta", country: "USA", flag: "US", x: 23, y: 34 },
            "gunna": { city: "Atlanta", country: "USA", flag: "US", x: 23, y: 34 },
            "lil baby": { city: "Atlanta", country: "USA", flag: "US", x: 23, y: 34 },
            "don toliver": { city: "Houston", country: "USA", flag: "US", x: 20, y: 35 },
            "a$ap rocky": { city: "New York", country: "USA", flag: "US", x: 25, y: 32 },
            "yeat": { city: "Portland", country: "USA", flag: "US", x: 14, y: 29 },
            "lil tecca": { city: "New York", country: "USA", flag: "US", x: 25, y: 32 },
            "sza": { city: "St. Louis", country: "USA", flag: "US", x: 21, y: 33 },
            "tyler, the creator": { city: "Los Angeles", country: "USA", flag: "US", x: 14, y: 34 },
            "kendrick lamar": { city: "Compton", country: "USA", flag: "US", x: 14, y: 34 },
            "j. cole": { city: "Fayetteville", country: "USA", flag: "US", x: 24, y: 34 },
            "21 savage": { city: "London/Atlanta", country: "UK/USA", flag: "GB", x: 48, y: 24 },
            "central cee": { city: "London", country: "UK", flag: "GB", x: 48, y: 24 },
            "dave": { city: "London", country: "UK", flag: "GB", x: 48, y: 24 },
            "stormzy": { city: "London", country: "UK", flag: "GB", x: 48, y: 24 },
            "burna boy": { city: "Lagos", country: "Nigeria", flag: "NG", x: 50, y: 48 },
            "wizkid": { city: "Lagos", country: "Nigeria", flag: "NG", x: 50, y: 48 },
            "rema": { city: "Benin City", country: "Nigeria", flag: "NG", x: 50, y: 48 },
            "bad bunny": { city: "San Juan", country: "Puerto Rico", flag: "PR", x: 27, y: 40 },
            "bts": { city: "Seoul", country: "South Korea", flag: "KR", x: 82, y: 30 },
            "blackpink": { city: "Seoul", country: "South Korea", flag: "KR", x: 82, y: 30 },
            "doja cat": { city: "Los Angeles", country: "USA", flag: "US", x: 14, y: 34 },
            "nicki minaj": { city: "Trinidad/New York", country: "Trinidad", flag: "TT", x: 28, y: 42 },
            "ice spice": { city: "Bronx", country: "USA", flag: "US", x: 25, y: 32 },
            "pierce the veil": { city: "San Diego", country: "USA", flag: "US", x: 14, y: 34 },
            "jason aldean": { city: "Macon", country: "USA", flag: "US", x: 23, y: 34 },
            "veeze": { city: "Detroit", country: "USA", flag: "US", x: 23, y: 30 },
          };
          const taOrigins: any = await api.topArtists("medium_term", 20);
          const oArtists = taOrigins?.artists || taOrigins?.items || [];
          const locations: Record<string, { city: string; country: string; flag: string; x: number; y: number; artists: string[] }> = {};
          oArtists.forEach((a: any) => {
            const name = (a.name || "").toLowerCase();
            const origin = originMap[name];
            if (origin) {
              const key = `${origin.city}-${origin.country}`;
              if (!locations[key]) locations[key] = { ...origin, artists: [] };
              locations[key].artists.push(a.name);
            }
          });
          setArtistOrigins(Object.values(locations));
        } catch {}
          }
        } catch {}
    })();
  }, []);

  useEffect(() => {
    loadVaultPlaylists();
    const reloadLikes = () => {
      try {
        const raw = localStorage.getItem("vault_playlist_pins_v1");
        if (raw) setPlaylistPins(JSON.parse(raw));
        const likesRaw = localStorage.getItem("vault_pulse_likes_v1");
        setLikedTracks(likesRaw ? JSON.parse(likesRaw) : []);
        const albumLikesRaw = localStorage.getItem("vault_album_likes_v1");
        setLikedAlbums(albumLikesRaw ? JSON.parse(albumLikesRaw) : []);
      } catch {}
    };
    reloadLikes();
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === "vault_pulse_likes_v1" || e.key === "vault_album_likes_v1") reloadLikes();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("vault-likes-updated", reloadLikes as any);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("vault-likes-updated", reloadLikes as any);
    };
  }, []);

  
  const handleDjMode = async () => {
    if (!djVibe.trim()) return;
    setDjBuilding(true);
    try {
      const res: any = await api.moodPlaylist(djVibe.trim());
      const tracks = res?.tracks || res?.results || [];
      if (tracks.length > 0) {
        setPlaylistQueue(tracks.map((t: any) => ({
          id: t.spotify_id || t.id || "",
          title: t.title || t.name || "",
          artist: t.artist || "",
          artwork: t.image || t.artwork_url || "",
          preview_url: t.preview_url || "",
        })));
        setQueueIndex(0);
        setQueueAutoplay(true);
        if (tracks[0]?.preview_url) {
          playTrack({ id: tracks[0].spotify_id || tracks[0].id, title: tracks[0].title || tracks[0].name, artist: tracks[0].artist, artwork: tracks[0].image, preview_url: tracks[0].preview_url });
        }
      }
    } catch {}
    setDjBuilding(false);
  };

  const openAlbumTracks = async (albumName: string, artist?: string, albumId?: string) => {
    // Save current query for back navigation
    if (query.trim()) setAlbumHistory(prev => [...prev, query]);
    // Close artist profile so album view is visible
    setArtistProfile(null);
    try {
      setLoading(true);
      setSearchError(null);
      setAlbumAnalysis(null);
      let pickedAlbumId = albumId;
      if (!pickedAlbumId) {
        const q = artist ? `${albumName} ${artist}` : albumName;
        const sr: any = await api.spotifySearch(q, "album", 5);
        const albums = sr?.albums?.items || [];
        if (!albums.length) {
          setSearchError(`Could not find album: ${albumName}`);
          return;
        }
        const exact = albums.find((a: any) => (a.name || "").toLowerCase() === (albumName || "").toLowerCase()) || albums[0];
        pickedAlbumId = exact.id;
      }
      if (!pickedAlbumId) {
        setSearchError(`Could not find album: ${albumName}`);
        return;
      }
      const data: any = await api.albumTracks(pickedAlbumId);
      const tracks = data?.tracks || [];
      setSpotifyResults(tracks);
      setResults({
        intent: "album_tracks",
        confidence: 92,
        answer: `Found ${tracks.length} tracks on '${data?.album?.name || albumName}'. Click play or analyze any song.`,
        sources: ["Spotify"],
        album: data?.album,
      });
      setQuery(`album: ${data?.album?.name || albumName}`);
      // Scroll to top so album view is visible
      try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch {}
    } catch (e: any) {
      setSearchError(e?.message || "Failed to load album tracks");
    } finally {
      setLoading(false);
    }
  };

  const analyzeOpenAlbum = async () => {
    const album = results?.album;
    if (!album) return;
    const artist = album?.artists?.[0]?.name || "";
    const albumName = album?.name || "";
    setAlbumAnalysisLoading(true);
    try {
      const ask: any = await api.askMusic(`analyze album ${albumName} by ${artist}`);
      const tracks = (spotifyResults || []).slice(0, 5);
      const avgPopularity = tracks.length ? Math.round(tracks.reduce((a:number,t:any)=>a + Number(t?.popularity || 0), 0) / tracks.length) : null;
      const totalMins = Math.floor((spotifyResults || []).reduce((a:number,t:any)=>a + Number(t?.duration_ms || 0), 0) / 60000);
      setAlbumAnalysis({
        answer: ask?.ai_response || ask?.answer || `Analyzed ${albumName}.`,
        confidence: ask?.confidence || 88,
        avgPopularity,
        totalMins,
        topTracks: tracks.map((t:any) => ({ name: t?.name, popularity: t?.popularity, artist: t?.artists?.map((x:any)=>x.name).join(', ') || artist })),
      });
    } catch (e: any) {
      setAlbumAnalysis({
        answer: `Couldn't run full AI album analysis right now for ${albumName}. You can still analyze any track below for deep breakdowns.`,
        confidence: 52,
      });
    } finally {
      setAlbumAnalysisLoading(false);
    }
  };


  const moveSimilarCarousel = (dir: 1 | -1) => {
    const list = results?.similar_artists || [];
    if (!list.length) return;
    setSimilarCarouselIndex((prev) => (prev + dir + list.length) % list.length);
    if (similarRailRef.current) {
      const card = similarRailRef.current.querySelector("[data-sim-card]") as HTMLElement | null;
      const step = (card?.offsetWidth || 220) + 12;
      similarRailRef.current.scrollBy({ left: dir * step, behavior: "smooth" });
    }
  };

  useEffect(() => {
    const list = results?.similar_artists || [];
    if (!list.length || list.length <= 5) return;
    const interval = setInterval(() => moveSimilarCarousel(1), 4500);
    return () => clearInterval(interval);
  }, [results?.similar_artists]);

  const trackBpmBucket = (bpm?: number) => {
    if (!bpm) return "Any BPM";
    if (bpm < 95) return "Slow";
    if (bpm < 125) return "Mid";
    return "Fast";
  };
  const trackEnergyBucket = (energy?: number) => {
    if (energy == null) return "Any Energy";
    if (energy < 0.35) return "Low";
    if (energy < 0.7) return "Medium";
    return "High";
  };
  const yearToDecade = (year?: number) => {
    if (!year) return "Any Decade";
    const d = Math.floor(year / 10) * 10;
    return `${d}s`;
  };

  const applySmartFilters = (items: any[]) => {
    if (!items?.length) return items;
    return items.filter((t: any) => {
      const bpm = Number(audioFeatures[t.id]?.bpm || t.bpm || 0);
      const energy = Number(audioFeatures[t.id]?.energy ?? t.energy ?? -1);
      const key = String(audioFeatures[t.id]?.key || t.key || "Unknown");
      const year = Number((t.album?.release_date || t.release_date || "").slice?.(0, 4) || 0);

      const bpmOk = !smartFilters.bpm || smartFilters.bpm === "Any BPM" || trackBpmBucket(bpm) === smartFilters.bpm;
      const energyOk = !smartFilters.energy || smartFilters.energy === "Any Energy" || trackEnergyBucket(energy) === smartFilters.energy;
      const keyOk = !smartFilters.key || smartFilters.key === "Any Key" || key === smartFilters.key;
      const decadeOk = !smartFilters.decade || smartFilters.decade === "Any Decade" || yearToDecade(year) === smartFilters.decade;
      return bpmOk && energyOk && keyOk && decadeOk;
    });
  };

  const queueTrack = (t: any) => {
    const id = t.id || t.spotify_id;
    if (!id) return;
    setPlaylistQueue(prev => prev.some((x:any)=> (x.id||x.spotify_id)===id) ? prev : [...prev, t]);
  };

  const dequeueTrack = (id: string) => {
    setPlaylistQueue(prev => prev.filter((t:any)=> (t.id||t.spotify_id)!==id));
  };

  const playQueueAt = (idx: number) => {
    const t = playlistQueue[idx];
    if (!t) return;
    setQueueIndex(idx);
    playTrack({
      id: t.id || t.spotify_id,
      title: t.name || t.title,
      artist: t.artists?.map((a:any)=>a.name).join(", ") || t.artist,
      artwork: t.album?.images?.[0]?.url || t.artwork,
      preview_url: t.preview_url || previewFallbacks[t.id || t.spotify_id]?.deezerPreview,
    });
  };


  const parseQueryControls = (q: string) => {
    const text = String(q || "");
    const excludes = {
      artists: Array.from(text.matchAll(/exclude\s+artist\s*:\s*([^,;]+)/ig)).map(m => String(m[1]).trim()),
      genres: Array.from(text.matchAll(/exclude\s+genre\s*:\s*([^,;]+)/ig)).map(m => String(m[1]).trim()),
      eras: Array.from(text.matchAll(/exclude\s+era\s*:\s*([^,;]+)/ig)).map(m => String(m[1]).trim()),
    };
    return excludes;
  };

  const rankAndExplain = (items: any[], q: string) => {
    const qq = String(q || "").toLowerCase();
    const recencyYear = new Date().getFullYear() - 3;
    const sourceWeight = (src?: string) => {
      const s = String(src || "").toLowerCase();
      if (s.includes("spotify")) return 12;
      if (s.includes("deezer")) return 8;
      if (s.includes("soundcloud")) return 6;
      return 0;
    };
    const scored = (items || []).map((t: any) => {
      const name = String(t?.name || t?.title || "").toLowerCase();
      const artist = String(t?.artists?.[0]?.name || t?.artist || "").toLowerCase();
      const year = Number(String(t?.album?.release_date || t?.release_date || '').slice(0,4) || 0);
      const pop = Number(t?.popularity || 0);
      const bpm = Number(audioFeatures[t?.id]?.bpm || t?.bpm || 0);
      const provider = getPreviewProvider(t);
      let score = 0;
      const reasons: string[] = [];
      if (qq && (name.includes(qq) || qq.includes(name))) { score += 35; reasons.push('title match'); }
      if (qq && artist && qq.includes(artist)) { score += 20; reasons.push('artist match'); }
      if (pop > 75) { score += 10; reasons.push('high traction'); }
      if (year >= recencyYear) { score += 8; reasons.push('recent'); }
      if (bpm >= 95 && bpm <= 135) { score += 5; reasons.push('balanced BPM'); }
      const sw = sourceWeight(t?._source || t?.source);
      if (sw) { score += sw; reasons.push(`${String(t?._source || t?.source || 'source')} weight`); }
      if (provider !== 'none') { score += 6; reasons.push('playable preview'); }
      return { ...t, _rankScore: score, _why: reasons.slice(0, 2) };
    });
    return scored.sort((a:any,b:any)=> (b._rankScore||0)-(a._rankScore||0));
  };
  const normalizeQuery = (raw: string) => {
    let q = String(raw || "").trim();
    // collapse accidental nested prefixes
    q = q.replace(/^(songs like\s+)+/i, "songs like ");
    q = q.replace(/^(artists like\s+)+/i, "artists like ");
    q = q.replace(/^(analyze\s+)+/i, "analyze ");
    q = q.replace(/^(best tracks from\s+)+/i, "best tracks from ");
    q = q.replace(/\s{2,}/g, " ").trim();

    // telemetry-driven fix rules (starter set)
    const fixes: Array<[RegExp, string]> = [
      [/^songs like songs like\s+/i, "songs like "],
      [/^analyze songs like\s+/i, "songs like "],
      [/feaut/ig, "feat"],
      [/anayl[sz]e/ig, "analyze"],
    ];
    for (const [rx, to] of fixes) q = q.replace(rx, to);
    return q.trim();
  };

  const refreshTelemetryStats = () => {
    try {
      const key = "search_telemetry_v1";
      const arr = JSON.parse(localStorage.getItem(key) || "[]");
      const qCount = new Map<string, number>();
      const eCount = new Map<string, number>();
      arr.forEach((x: any) => {
        if (x?.event === "query" && x?.q) qCount.set(String(x.q), (qCount.get(String(x.q)) || 0) + 1);
        if (x?.event === "error" && x?.message) eCount.set(String(x.message), (eCount.get(String(x.message)) || 0) + 1);
      });
      const topQueries = Array.from(qCount.entries()).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([q,count])=>({q,count}));
      const topErrors = Array.from(eCount.entries()).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([msg,count])=>({msg,count}));
      setTelemetryStats({ topQueries, topErrors });
    } catch {}
  };

  const logSearchTelemetry = (event: string, payload: any) => {
    try {
      const key = "search_telemetry_v1";
      const arr = JSON.parse(localStorage.getItem(key) || "[]");
      arr.push({ ts: Date.now(), event, ...payload });
      localStorage.setItem(key, JSON.stringify(arr.slice(-300)));
    } catch {}
  };

    useEffect(() => { if (telemetryOpen) refreshTelemetryStats(); }, [telemetryOpen]);

  const buildQuickMoodCacheKey = (mood: string, settings: QuickMoodSettings) => `${mood.toLowerCase()}::${settings.count}::${settings.energy}::${settings.explicit}`;

  const applyMoodFilters = (tracks: any[], settings: QuickMoodSettings) => {
    const energyRange = settings.energy === "low" ? [0, 0.38] : settings.energy === "med" ? [0.33, 0.72] : [0.68, 1];
    const withScore = (tracks || []).map((t: any, i: number) => {
      const feat = audioFeatures[t.spotify_id || t.id] || {};
      const energy = Number(t.energy ?? feat.energy ?? 0.5);
      const explicit = t.explicit;
      const popularity = Number(t.popularity ?? 35);
      const sourceScore = String(t._source || "").includes("mood") ? 10 : 0;
      const diversityPenalty = i > 0 && String(t.artist || "").toLowerCase() === String((tracks[i - 1]?.artist || "")).toLowerCase() ? 8 : 0;
      const inEnergy = energy >= energyRange[0] && energy <= energyRange[1];
      const explicitOk = settings.explicit === "all" || explicit == null || explicit === false;
      return {
        ...t,
        _rank: (inEnergy ? 18 : -5) + (100 - Math.abs(energy - ((energyRange[0] + energyRange[1]) / 2)) * 100) * 0.35 + popularity * 0.25 + sourceScore - diversityPenalty,
        _energy: energy,
        _explicitOk: explicitOk,
      };
    });

    const filtered = withScore.filter((t: any) => t._explicitOk);
    const ranked = filtered.sort((a: any, b: any) => (b._rank || 0) - (a._rank || 0));

    const seenTrack = new Set<string>();
    const artistCounts = new Map<string, number>();
    const diverse: any[] = [];
    for (const t of ranked) {
      const key = `${String(t.title || t.name || "").toLowerCase()}::${String(t.artist || "").toLowerCase()}`;
      if (seenTrack.has(key)) continue;
      const artist = String(t.artist || "").toLowerCase();
      const c = artistCounts.get(artist) || 0;
      if (artist && c >= 2) continue;
      seenTrack.add(key);
      artistCounts.set(artist, c + 1);
      diverse.push(t);
      if (diverse.length >= settings.count) break;
    }

    return diverse.slice(0, settings.count);
  };

  const persistQuickMoodCache = () => {
    try {
      const obj: Record<string, QuickMoodCacheEntry> = {};
      quickMoodCacheRef.current.forEach((v, k) => { obj[k] = v; });
      localStorage.setItem(QUICK_MOOD_CACHE_KEY, JSON.stringify(obj));
    } catch {}
  };

  const trackQuickMoodUsage = (mood: QuickMoodKey) => {
    setQuickMoodUsage((prev) => {
      const next = { ...prev, [mood]: (prev[mood] || 0) + 1 };
      try { localStorage.setItem(QUICK_MOOD_USAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
    logSearchTelemetry("quick_mood_use", { mood, ...quickMoodSettings });
  };

  const handleQuickMood = async (mood: QuickMoodKey, options?: { fresh?: boolean; prefetch?: boolean }) => {
    const settings = quickMoodSettings;
    const cacheKey = buildQuickMoodCacheKey(mood, settings);
    const cached = quickMoodCacheRef.current.get(cacheKey);
    const now = Date.now();
    const useFresh = !!options?.fresh;

    if (!options?.prefetch) {
      setQuickMoodLoading(true);
      setQuickMoodLoadingMood(mood);
      setLoading(true);
      setResults({ intent: "mood_playlist", mood_label: mood.toLowerCase(), mood_tracks: [], loading: true, source: "loading" });
      setArtistProfile(null);
      setQuery(`mood ${mood}`);
      trackQuickMoodUsage(mood);
    }

    if (!useFresh && cached && now - cached.ts < QUICK_MOOD_TTL_MS) {
      if (!options?.prefetch) {
        setQuickMoodSource(cached.source || "cache");
        setResults({ intent: "mood_playlist", mood_label: mood.toLowerCase(), mood_tracks: cached.tracks, source: cached.source || "cache" });
        setQuickMoodLoading(false);
        setQuickMoodLoadingMood(null);
        setLoading(false);
      }
      return;
    }

    const resolveTracks = async () => {
      const [pl, sr] = await Promise.all([
        api.moodPlaylist(mood.toLowerCase(), Math.max(settings.count, 24)).catch(() => null),
        api.spotifySearch(`genre:${mood.toLowerCase()}`, "track", Math.max(settings.count, 24)).catch(() => null),
      ]);
      const fromMood = (pl?.tracks || []).map((t: any) => ({ ...t, _source: "mood" }));
      const fromSearch = (sr?.tracks?.items || sr?.items || []).map((t: any) => ({
        spotify_id: t.id,
        title: t.name,
        artist: (t.artists || []).map((a: any) => a.name).join(", "),
        artwork: t.album?.images?.[0]?.url,
        preview_url: t.preview_url,
        explicit: t.explicit,
        popularity: t.popularity,
        _source: "search",
      }));

      const merged = [...fromMood, ...fromSearch];
      return applyMoodFilters(merged, settings);
    };

    try {
      if (!useFresh && cached && now - cached.ts < QUICK_MOOD_SWr_MS && !options?.prefetch) {
        setQuickMoodSource("cache-stale");
        setResults({ intent: "mood_playlist", mood_label: mood.toLowerCase(), mood_tracks: cached.tracks, source: "cache-stale" });
      }

      const tracks = await resolveTracks();
      const source = options?.prefetch ? "prefetch" : "fresh";
      quickMoodCacheRef.current.set(cacheKey, { ts: Date.now(), tracks, source });
      persistQuickMoodCache();

      if (!options?.prefetch) {
        setQuickMoodSource(source);
        setResults({ intent: "mood_playlist", mood_label: mood.toLowerCase(), mood_tracks: tracks, source });
      }
    } catch (e: any) {
      if (!options?.prefetch) setSearchError(e?.message || "Could not generate mood playlist");
    } finally {
      if (!options?.prefetch) {
        setQuickMoodLoading(false);
        setQuickMoodLoadingMood(null);
        setLoading(false);
      }
    }
  };

const normalizeSavableTrack = (t: any) => {
    const spotify_id = t?.spotify_id || t?.id || t?.provider_id || "";
    const title = t?.title || t?.name || "Unknown";
    const artist = t?.artist || t?.artists?.map((a: any) => a?.name).filter(Boolean).join(", ") || "Unknown";
    const artwork = t?.artwork || t?.image || t?.artwork_url || t?.album?.images?.[0]?.url;
    return {
      spotify_id,
      title,
      artist,
      artwork,
      album: typeof t?.album === "string" ? t.album : t?.album?.name,
      preview_url: t?.preview_url || t?.previewUrl,
      popularity: t?.popularity,
      provider: spotify_id ? "spotify" : undefined,
      provider_id: spotify_id || undefined,
      artwork_url: artwork,
      _selected: true,
    };
  };

  const getCurrentSavableTracks = () => {
    const buckets = [
      ...(results?.results || []),
      ...(results?.recommended_tracks || []),
      ...(results?.top_tracks || []),
      ...(spotifyResults || []),
    ];
    const seen = new Set<string>();
    const out: any[] = [];
    for (const t of buckets) {
      const nt = normalizeSavableTrack(t);
      const key = `${nt.spotify_id || ""}|${nt.title.toLowerCase()}|${nt.artist.toLowerCase()}`;
      if (!seen.has(key)) { seen.add(key); out.push(nt); }
    }
    return out;
  };

  const openSaveToPlaylist = async () => {
    const tracks = getCurrentSavableTracks();
    if (!tracks.length) {
      setSaveToast("No tracks available to save.");
      setTimeout(() => setSaveToast(null), 2200);
      return;
    }
    setSaveTracks(tracks);
    setSavePlaylistName(`Saved ${new Date().toLocaleDateString()}`);
    try {
      const pls = await api.localPlaylists().catch(() => []);
      setVaultPlaylists(Array.isArray(pls) ? pls : []);
    } catch {}
    setSaveToPlaylistOpen(true);
  };

  const submitSaveToPlaylist = async () => {
    const selected = saveTracks.filter((t: any) => t._selected !== false);
    if (!selected.length) {
      setSaveToast("Select at least one track.");
      setTimeout(() => setSaveToast(null), 2000);
      return;
    }
    setSaveSubmitting(true);
    try {
      const payload: any = { source: "search", tracks: selected, create_if_missing: true };
      if (savePlaylistMode === "create") payload.playlist_name = (savePlaylistName || "New Playlist").trim();
      else payload.playlist_id = savePlaylistId;
      const res: any = await api.saveFromResults(payload);
      setSaveToPlaylistOpen(false);
      setSaveToast(`Added ${res?.added ?? selected.length} tracks to ${res?.playlist?.name || "playlist"}`);
      setTimeout(() => setSaveToast(null), 2800);
      // Refresh sidebar playlists + expanded tracks
      const addedToId = savePlaylistMode === "create" ? res?.playlist?.id : savePlaylistId;
      try { window.dispatchEvent(new CustomEvent("playlist-updated", { detail: { playlistId: addedToId } })); } catch {}
    } catch (e: any) {
      setSaveToast(`Save failed: ${e?.message || "Unknown error"}`);
      setTimeout(() => setSaveToast(null), 3000);
    } finally {
      setSaveSubmitting(false);
    }
  };

  const openTrackAnalysis = async (track: any) => {
    const title = track?.title || track?.name || "";
    const artist = track?.artist || track?.artists?.[0]?.name || "";
    const trackId = track?.id || track?.spotify_id || "";
    if (!title) return;

    const cacheKey = String(trackId || `${title}::${artist}`).toLowerCase();
    const cached = analysisCacheRef.current.get(cacheKey);
    if (cached) {
      setSearchError(null);
      setArtistProfile(null);
      setResults({ ...cached, mode: searchMode || "auto" });
      if (cached?.spotify_results?.length) setSpotifyResults(cached.spotify_results);
      try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch {}
      return;
    }

    const aq = normalizeQuery(`analyze ${title}${artist ? ` by ${artist}` : ""}`);
    setLoading(true);
    setSearchError(null);
    setArtistProfile(null);
    setSpotifyResults([]); // prevent stale list bleed from prior search/album views
    // Update URL for deep-linking
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("q");
      url.searchParams.set("analyzeTitle", title);
      if (artist) url.searchParams.set("analyzeArtist", artist);
      if (trackId) url.searchParams.set("analyzeId", trackId);
      window.history.replaceState({}, "", url.toString());
    } catch {}

    // Instant skeleton so UI responds immediately
    setResults({
      intent: "analysis_loading",
      analysis_loading: true,
      mode: searchMode || "auto",
      track: {
        id: trackId,
        title,
        artist,
        artwork_url: track?.artwork || track?.image || track?.album?.images?.[0]?.url,
        preview_url: track?.preview_url,
      },
      answer: `Analyzing ${title}${artist ? ` by ${artist}` : ""}...`,
      confidence: 0,
    });

    try {
      const askResult: any = await Promise.race([
        api.askMusic(aq),
        new Promise((_, reject) => setTimeout(() => reject(new Error("Analysis timed out")), 12000)),
      ]);

      try {
        if (askResult?.track && !askResult?.track?.preview_url) {
          const t = askResult.track;
          const dz: any = await api.deezerSearch(`${t.title || t.name || ""} ${t.artist || ""}`, "track", 1).catch(() => null);
          const dzTrack = dz?.data?.[0];
          if (dzTrack?.preview) {
            askResult.track.preview_url = dzTrack.preview;
            askResult.track.preview_provider = "deezer";
          }
        }
      } catch {}

      const finalResult = { ...askResult, mode: searchMode || "auto" };
      setResults(finalResult);
      if (askResult?.spotify_results?.length) {
        const seen = new Set<string>();
        const deduped = (askResult.spotify_results || []).filter((t: any) => {
          const key = `${(t?.name || "").toLowerCase()}::${(t?.artists?.[0]?.name || "").toLowerCase()}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        setSpotifyResults(deduped);
        finalResult.spotify_results = deduped;
      }
      analysisCacheRef.current.set(cacheKey, finalResult);
      // Auto-index analysis into RAG knowledge base (background, fire-and-forget)
      try {
        if (finalResult?.sections) {
          const ragContent = Object.entries(finalResult.sections || {}).map(([k, v]: [string, any]) => `${k}: ${v?.summary || JSON.stringify(v?.data || v)}`).join("\n");
          const ragFeatures = finalResult.raw_features || {};
          api.ragIngest("track_analysis", `${title} — ${artist}`, `Track: ${title} by ${artist}\n${ragContent}\nFeatures: energy=${ragFeatures.energy}, valence=${ragFeatures.valence}, danceability=${ragFeatures.danceability}, bpm=${ragFeatures.tempo}, key=${ragFeatures.key}`, { artist, spotify_id: trackId, ...ragFeatures }).catch(() => {});
        }
      } catch {}
      try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch {}
    } catch (err: any) {
      setResults((prev: any) => ({
        ...(prev || {}),
        analysis_loading: false,
        answer: `Analysis is taking longer than expected for ${title}. Try again in a moment.`,
        confidence: 35,
      }));
      setSearchError(err?.message || "Analysis failed");
    } finally {
      setLoading(false);
    }
  };

const searchInFlightRef = useRef(false);
const runSearch = async (q: string) => {
    q = normalizeQuery(q);
    if (!q.trim()) return;
    if (searchInFlightRef.current) return; // prevent re-entrant search

    // Check search cache (60s TTL)
    const searchCacheKey = `${q.toLowerCase().trim()}::${searchMode}`;
    const cachedSearch = searchCacheRef.current.get(searchCacheKey);
    if (cachedSearch && Date.now() - cachedSearch.ts < 60_000) {
      setResults(cachedSearch.results);
      setSpotifyResults(cachedSearch.spotifyResults);
      setLoading(false);
      return;
    }

    searchInFlightRef.current = true;

    // Session-aware follow-up: "more like #3"
    const idxMatch = q.match(/more like\s*#?(\d{1,2})/i);
    if (idxMatch && spotifyResults.length) {
      const idx = Math.max(1, Number(idxMatch[1])) - 1;
      const t: any = spotifyResults[idx];
      if (t?.name) {
        q = `songs like ${t.name} by ${t.artists?.[0]?.name || t.artist || ""}`;
      }
    }
    // Session-aware: faster/slower + less mainstream refinement
    if (/less mainstream|more underground/i.test(q) && spotifyResults?.[0]?.name) {
      const t: any = spotifyResults[0];
      q = `songs like ${t.name} by ${t.artists?.[0]?.name || t.artist || ""} under 100k followers`;
    }
    if (/same vibe/i.test(q) && spotifyResults?.[0]?.name) {
      const t: any = spotifyResults[0];
      q = `songs like ${t.name} by ${t.artists?.[0]?.name || t.artist || ""}`;
    }
    if (/faster tempo|faster/i.test(q) && spotifyResults?.[0]?.name) {
      const t: any = spotifyResults[0];
      q = `songs like ${t.name} by ${t.artists?.[0]?.name || t.artist || ""} high bpm`;
    }
    if (/slower tempo|slower/i.test(q) && spotifyResults?.[0]?.name) {
      const t: any = spotifyResults[0];
      q = `songs like ${t.name} by ${t.artists?.[0]?.name || t.artist || ""} low bpm`;
    }
    logSearchTelemetry("query", { q, mode: searchMode });

    if (!q.trim()) {
      searchInFlightRef.current = false;
      setLoading(false);
      return;
    }

    // ── SESSION CONTEXT: enrich follow-up queries ──
    const sessionCtx = getSessionContext();
    if (isFollowUp(q)) {
      q = enrichFollowUp(q, sessionCtx);
    }

    // ── HARD CLASSIFIER: deterministic query classification ──
    const classification = hardClassify(q);
    const retrievalPlan = buildRetrievalPlan(classification, q);
    const discoveryRoute = routeDiscovery(classification, q);

    // Push to session memory for follow-up context
    pushToSession({
      query: q,
      query_class: classification.query_class,
      artists: classification.extracted.artists,
      genres: classification.extracted.genres,
      moods: classification.extracted.moods,
      years: classification.extracted.years,
      era_label: classification.extracted.era_label,
    });

    // ── SMART MODE ROUTING (now powered by hard classifier) ──
    const trimQ = q.trim();
    const cls = classification.query_class;
    const intentScores = classification.intent_scores;

    // Resolve effective mode locally (React setState is async — can't read updated value in same call)
    let effectiveMode = searchMode;
    if (searchMode === "auto") {
      if (["era_query", "best_of_year", "genre_query", "mood_query"].includes(cls) || intentScores.discovery > 0.7) {
        effectiveMode = "discover";
      } else if (cls === "editorial_question" || intentScores.editorial > 0.8) {
        effectiveMode = "ask";
      } else if (cls === "comparison") {
        // Auto-route to /compare page with extracted entities
        const entities = classification.extracted.comparison_entities;
        if (entities) {
          router.push(`/compare?a=${encodeURIComponent(entities[0])}&b=${encodeURIComponent(entities[1])}`);
          return;
        }
        effectiveMode = "ask";
      } else if (cls === "profile_intent") {
        effectiveMode = "profiles";
      } else if (cls === "playlist_intent") {
        effectiveMode = "playlists";
      }
      if (effectiveMode !== "auto") {
        setSearchMode(effectiveMode as any);
      }
    }

    const isNaturalLanguage = intentScores.discovery > 0.5 || intentScores.editorial > 0.5;
    const isExplicitDiscover = intentScores.discovery > 0.7;
    const looksLikeQuestion = intentScores.editorial > 0.6 || cls === "editorial_question";

    setQuery(q);
    setLoading(true);
    setResults(null); setArtistProfile(null);
    const isAnalyzeQuery = /^\s*analy[sz]e\b/i.test(q);
    setSpotifyResults([]);
    setSimilarCarouselIndex(0);
    setSearchError(null);
    setSearchHistory(prev => {
      const next = [q, ...prev.filter(h => h !== q)].slice(0, 20);
      try { localStorage.setItem("searchHistory", JSON.stringify(next)); } catch {}
      return next;
    });
    // Save search metadata for recent searches display (image, type)
    _saveSearchMeta(q, {});
    // Update URL for shareability
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("q", q);
      url.searchParams.delete("analyzeTitle");
      url.searchParams.delete("analyzeArtist");
      url.searchParams.delete("analyzeId");
      window.history.replaceState({}, "", url.toString());
    } catch {}
    setShowTypeahead(false);
    const qq = q.trim();
    if (/\?$/.test(qq) || /\b(what|why|how|who|when|where)\b/i.test(qq)) {
      setRelatedQueries([`Show my top artists`, `Show my top tracks`, `What is my listening vibe?`, `Analyze my taste profile`]);
    } else {
      const base = qq.replace(/^\s*(songs like|artists like|analyze|best tracks from)\s+/i, "").trim();
      const ctx = getSessionContext();
      const chips: string[] = [`songs like ${base}`, `artists like ${base}`, `analyze ${base}`, `best tracks from ${base}`];
      // Add context-aware chips from session entities
      if (ctx.active_genres.length > 0 && !ctx.active_genres.some(g => base.toLowerCase().includes(g.toLowerCase()))) {
        chips.push(`${ctx.active_genres[0]} ${base}`);
      }
      if (ctx.active_moods.length > 0) {
        chips.push(`${ctx.active_moods[0]} tracks like ${base}`);
      }
      if (ctx.active_era) {
        chips.push(`${ctx.active_era} ${base}`);
      }
      setRelatedQueries(chips.slice(0, 5));
    }

    const isQuestion = /\?|\b(am i|do i|what|why|how|when|who)\b/i.test(q);
    const artistLikeQuestion = /\b(who sounds like|artists? like|sounds like|similar artists? to?|artists? similar to)\b/i.test(q);

    const dedupeTracks = (items: any[]) => {
      const seen = new Set<string>();
      return items.filter((t: any) => {
        const key = `${(t.name || "").toLowerCase()}::${(t.artists?.[0]?.name || "").toLowerCase()}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };

    try {
      // Fast-path: plain artist name query in auto mode -> open artist profile directly
      const plainQuery = q.trim();
      const words = plainQuery.split(/\s+/).filter(Boolean);
      const hasIntentWords = /\b(analyze|analysis|compare|find|show|what|why|how|who|songs?|artists?|playlist|bpm|lyrics|similar|underground|top|discover|by|music|from|before|after|early|late|mid|best of|vibes?)\b/i.test(plainQuery)
        || /\b(19\d{2}|20\d{2}|\d{2}s|\d{4}s)\b/i.test(plainQuery);
      const looksLikePlainArtist = /^[a-z0-9 .,'&-]{2,36}$/i.test(plainQuery) && words.length <= 4 && !hasIntentWords;
      if (!isAnalyzeQuery && effectiveMode === "auto" && looksLikePlainArtist) {
        try {
          const ar: any = await api.spotifySearch(plainQuery, "artist", 5);
          const items = ar?.artists?.items || [];
          const norm = (x: string) => (x || "").toLowerCase().replace(/[^a-z0-9]/g, "");
          const qn = norm(plainQuery);
          const strong = items.find((a: any) => {
            const an = norm(a?.name || "");
            if (!an || !qn) return false;
            if (an === qn) return true;
            // Allow prefix matches, but avoid loose substring matches like "early 2000s music" -> "`ёarly"
            if (an.startsWith(qn) || qn.startsWith(an)) {
              const ratio = Math.min(an.length, qn.length) / Math.max(an.length, qn.length);
              return ratio >= 0.8;
            }
            return false;
          });
          if (strong?.id) {
            await openArtistProfile(strong.id, strong.name);
            setLoading(false);
            return;
          }
        } catch {}
      }

      if (effectiveMode === "profiles") {
        const p = await api.searchProfiles(q, false);
        setProfileResults(p?.results || []);
        setPlaylistResults([]);
        setSpotifyResults([]);
        setResults({ intent: "profiles", mode: "profiles", results: p?.results || [] });
        return;
      }

      if (effectiveMode === "playlists") {
        const pl = await api.publicPlaylistSearch({ q, limit: 20 });
        setPlaylistResults(pl?.results || []);
        setProfileResults([]);
        setSpotifyResults([]);
        setResults({ intent: "playlists", mode: "playlists", results: pl?.results || [] });
        return;
      }

      const askResult = await api.askMusic(q);
      // Enrich analyzed track with playable preview fallback so Play works on first click
      try {
        if (askResult?.track && !askResult?.track?.preview_url) {
          const t = askResult.track;
          const dz: any = await api.deezerSearch(`${t.title || t.name || ""} ${t.artist || ""}`, "track", 1).catch(() => null);
          const dzTrack = dz?.data?.[0];
          if (dzTrack?.preview) {
            askResult.track.preview_url = dzTrack.preview;
            askResult.track.preview_provider = "deezer";
          }
        }
      } catch {}
      setResults({ ...askResult, mode: effectiveMode || "auto", _queryClass: cls, _intentScores: intentScores });

      const intent = (askResult?.intent || "").toLowerCase();
      const qi = askResult?.query_intelligence;
      const queryType = (qi?.query_type || "mixed").toLowerCase();
      if (intent === "similar_artists" || artistLikeQuestion) {
        setSpotifyResults([]);
      }

      // --- Retrieval-plan-driven enrichment: multi-query retrieval + ranking ---
      {
        const enrichments: Promise<void>[] = [];
        const targets = new Set(retrievalPlan.retrieval_targets);

        // Artist momentum
        if (targets.has("artist_momentum") && classification.extracted.artists.length > 0) {
          enrichments.push(
            (async () => {
              try {
                const artistName = classification.extracted.artists[0];
                const sr: any = await api.spotifySearch(artistName, "artist", 1).catch(() => null);
                const spotifyId = sr?.artists?.items?.[0]?.id;
                if (spotifyId) {
                  const momentum: any = await api.artistMomentum(spotifyId).catch(() => null);
                  if (momentum) {
                    setResults((prev: any) => prev ? { ...prev, artist_momentum: momentum } : prev);
                  }
                }
              } catch {}
            })()
          );
        }

        // BPM matches
        if (targets.has("bpm_match") && askResult?.track?.spotify_id) {
          enrichments.push(
            (async () => {
              try {
                const bpm: any = await api.bpmMatch(askResult.track.spotify_id, 8).catch(() => null);
                if (bpm?.matches?.length) {
                  setResults((prev: any) => prev ? { ...prev, bpm_matches: bpm.matches } : prev);
                }
              } catch {}
            })()
          );
        }

        // RAG editorial
        if (targets.has("rag_editorial") && retrievalPlan.rag_queries.length > 0) {
          enrichments.push(
            (async () => {
              try {
                const ragQ = retrievalPlan.rag_queries[0];
                const rag: any = await api.ragAsk(ragQ, `User searched: ${q}`).catch(() => null);
                if (rag?.answer) {
                  setResults((prev: any) => prev ? { ...prev, rag_editorial: rag.answer, rag_sources: rag.sources || [] } : prev);
                }
              } catch {}
            })()
          );
        }

        // Multi-query provider search (additional formulations beyond the primary)
        if (retrievalPlan.provider_queries.length > 1) {
          const extraQueries = retrievalPlan.provider_queries.slice(1, 4);
          enrichments.push(
            (async () => {
              try {
                const extras = await Promise.all(
                  extraQueries.map(pq => api.spotifySearch(pq, "track", 8).catch(() => null))
                );
                const extraTracks = extras
                  .flatMap((r: any) => r?.tracks?.items || [])
                  .filter((t: any) => t?.id);

                if (extraTracks.length > 0) {
                  // Build rankable items and rerank using intent scores
                  const rankable: RankableItem[] = extraTracks.map((t: any) => ({
                    id: t.id,
                    type: "track" as const,
                    name: t.name,
                    artist: t.artists?.[0]?.name,
                    genres: [],
                    year: t.album?.release_date ? parseInt(t.album.release_date) : undefined,
                    popularity: t.popularity,
                    mood_tags: [],
                    is_exact_entity_match: false,
                  }));

                  const ranked = rankResults(rankable, {
                    intent_scores: classification.intent_scores,
                    target_genres: classification.extracted.genres,
                    target_moods: classification.extracted.moods,
                    target_years: classification.extracted.years,
                    target_artists: classification.extracted.artists,
                  });

                  // Map ranked IDs back to full track objects, dedupe by ID
                  const seenIds = new Set<string>();
                  const rankedTracks = ranked.slice(0, 20)
                    .map(r => extraTracks.find((t: any) => t.id === r.id))
                    .filter((t: any) => {
                      if (!t || seenIds.has(t.id)) return false;
                      seenIds.add(t.id);
                      return true;
                    })
                    .slice(0, 12);

                  if (rankedTracks.length > 0) {
                    setResults((prev: any) => prev ? {
                      ...prev,
                      smart_ranked_tracks: rankedTracks,
                      retrieval_plan_used: retrievalPlan.provider_queries,
                      discovery_route: discoveryRoute.type,
                    } : prev);
                  }
                }
              } catch {}
            })()
          );
        }

        // Mood playlist (when discovery router says so)
        if (targets.has("mood_playlist") && classification.extracted.moods.length > 0) {
          enrichments.push(
            (async () => {
              try {
                const moodQ = classification.extracted.moods.join(" ");
                const mp: any = await api.moodPlaylist(moodQ, 12).catch(() => null);
                if (mp?.tracks?.length) {
                  setResults((prev: any) => prev ? { ...prev, mood_playlist_tracks: mp.tracks } : prev);
                }
              } catch {}
            })()
          );
        }

        // Genre adjacent (when discovery router targets it)
        if (targets.has("genre_adjacent")) {
          enrichments.push(
            (async () => {
              try {
                const ga: any = await api.get("/discover/genre-adjacent").catch(() => null);
                if (ga?.tracks?.length) {
                  setResults((prev: any) => prev ? { ...prev, genre_adjacent_tracks: (ga.tracks || []).slice(0, 8) } : prev);
                }
              } catch {}
            })()
          );
        }

        // Breakout signals (for discovery/era queries)
        if (targets.has("breakout_signals")) {
          enrichments.push(
            (async () => {
              try {
                const bo: any = await api.breakoutScan().catch(() => null);
                if (bo?.tracks?.length || bo?.artists?.length) {
                  setResults((prev: any) => prev ? { ...prev, breakout_data: bo } : prev);
                }
              } catch {}
            })()
          );
        }

        if (enrichments.length > 0) {
          setResults((prev: any) => prev ? { ...prev, _enrichments_loading: true } : prev);
          Promise.allSettled(enrichments).then(() => {
            setResults((prev: any) => prev ? { ...prev, _enrichments_loading: false } : prev);
          });
        }
      }

      // --- Handle new feature intents by calling dedicated APIs ---
      if (intent === "lyrics_search") {
        try {
          const trackQ = [askResult?.track_name, askResult?.artist_name].filter(Boolean).join(" ");
          const gResult: any = await api.geniusSearch(trackQ || q.replace(/lyrics?\s*(for|of|to)?/i, "").trim());
          if (gResult?.hits?.[0]?.id) {
            const lyricsData: any = await api.geniusLyrics(gResult.hits[0].id);
            setResults({ ...askResult, intent: "lyrics_search", lyrics_data: lyricsData, genius_hits: gResult.hits });
          } else {
            setResults({ ...askResult, intent: "lyrics_search", lyrics_data: null, genius_hits: gResult?.hits || [] });
          }
        } catch { setResults({ ...askResult, intent: "lyrics_search" }); }
        setLoading(false); searchInFlightRef.current = false; return;
      }
      if (intent === "mood_playlist") {
        try {
          const mood = askResult?.mood || q.replace(/(give me a|make me a|create a|playlist for|playlist)/gi, "").trim() || "chill";
          const pl: any = await api.moodPlaylist(mood, 20);
          let tracks = pl?.tracks || [];
          if (!tracks.length) {
            const sr: any = await api.spotifySearch(`genre:${mood}`, "track", 20).catch(() => null);
            tracks = (sr?.tracks?.items || sr?.items || []).map((t: any) => ({
              spotify_id: t.id,
              title: t.name,
              artist: (t.artists || []).map((a: any) => a.name).join(", "),
              artwork: t.album?.images?.[0]?.url,
              preview_url: t.preview_url,
            }));
          }
          setResults({ ...askResult, intent: "mood_playlist", mood_tracks: tracks, mood_label: mood });
        } catch { setResults({ ...askResult, intent: "mood_playlist", mood_tracks: [] }); }
        setLoading(false); searchInFlightRef.current = false; return;
      }
      if (intent === "release_radar") {
        try {
          const rr: any = await api.releaseRadar(20);
          setResults({ ...askResult, intent: "release_radar", releases: rr?.releases || [] });
        } catch { setResults({ ...askResult, intent: "release_radar", releases: [] }); }
        setLoading(false); searchInFlightRef.current = false; return;
      }
      if (intent === "music_roast") {
        try {
          const roast: any = await api.musicRoast();
          setResults({ ...askResult, intent: "music_roast", roast_data: roast });
        } catch(e: any) { setResults({ ...askResult, intent: "music_roast", roast_data: { roast: "Couldn't roast you right now. Try again later.", error: String(e) } }); }
        setLoading(false); searchInFlightRef.current = false; return;
      }
      if (intent === "song_bridge") {
        try {
          const items = askResult?.comparison_items || [];
          const start = items[0] || q.split(" to ")[0]?.replace(/(how do i get from|bridge from|connect|path from)/i, "").trim() || "Drake";
          const end = items[1] || q.split(" to ")[1]?.trim() || "classical";
          const bridge: any = await api.songBridge(start, end);
          setResults({ ...askResult, intent: "song_bridge", bridge_data: bridge });
        } catch { setResults({ ...askResult, intent: "song_bridge", bridge_data: { chain: [] } }); }
        setLoading(false); searchInFlightRef.current = false; return;
      }
      if (intent === "concert_predict") {
        try {
          const artist = askResult?.artist_name || q.replace(/(when will|tour near me|concert prediction|coming to|touring|tour|concert|show|perform|near me|near)/gi, "").trim();
          const pred: any = await api.concertPredict(artist);
          setResults({ ...askResult, intent: "concert_predict", prediction_data: pred });
        } catch { setResults({ ...askResult, intent: "concert_predict" }); }
        setLoading(false); searchInFlightRef.current = false; return;
      }
      if (intent === "sample_detection") {
        try {
          const track = askResult?.track_name || q.replace(/(what samples?|sampled in|sample detection)/gi, "").trim();
          const artist = askResult?.artist_name || "";
          const samples: any = await api.sampleDetection(track, artist);
          setResults({ ...askResult, intent: "sample_detection", sample_data: samples });
        } catch { setResults({ ...askResult, intent: "sample_detection" }); }
        setLoading(false); searchInFlightRef.current = false; return;
      }
      if (intent === "listening_timeline") {
        try {
          const tl: any = await api.listeningTimeline();
          setResults({ ...askResult, intent: "listening_timeline", timeline_data: tl?.timeline || {} });
        } catch { setResults({ ...askResult, intent: "listening_timeline", timeline_data: {} }); }
        setLoading(false); searchInFlightRef.current = false; return;
      }
      if (intent === "music_quiz") {
        try {
          const topic = askResult?.mood || q.replace(/(quiz me|music quiz|trivia|test my knowledge)\s*(on|about)?/gi, "").trim() || "general music";
          const quiz: any = await api.musicQuiz(topic);
          setResults({ ...askResult, intent: "music_quiz", quiz_data: quiz });
        } catch { setResults({ ...askResult, intent: "music_quiz", quiz_data: { questions: [] } }); }
        setLoading(false); searchInFlightRef.current = false; return;
      }
      if (intent === "taste_match") {
        try {
          const taste: any = await api.tasteMatch();
          setResults({ ...askResult, intent: "taste_match", taste_data: taste });
        } catch { setResults({ ...askResult, intent: "taste_match" }); }
        setLoading(false); searchInFlightRef.current = false; return;
      }
      if (intent === "bpm_match") {
        try {
          // Need a track ID — search for it first
          const trackQ = askResult?.track_name || q.replace(/(mix well with|bpm match|songs that match|dj mix|compatible with|same bpm as|same key as)/gi, "").trim();
          const search: any = await api.spotifySearch(trackQ, "track", 1);
          const trackId = search?.tracks?.items?.[0]?.id;
          if (trackId) {
            const bpm: any = await api.bpmMatch(trackId, 10);
            setResults({ ...askResult, intent: "bpm_match", bpm_data: bpm, source_track: search.tracks.items[0] });
          } else {
            setResults({ ...askResult, intent: "bpm_match", bpm_data: { matches: [] } });
          }
        } catch { setResults({ ...askResult, intent: "bpm_match", bpm_data: { matches: [] } }); }
        setLoading(false); searchInFlightRef.current = false; return;
      }
      if (intent === "playlist_surgery") {
        setResults({ ...askResult, intent: "playlist_surgery", surgery_note: "Select a playlist from your Vault to analyze" });
        setLoading(false); searchInFlightRef.current = false; return;
      }
      // If backend returned spotify_results, use them directly
      if (askResult?.spotify_results?.length) {
        setSpotifyResults(dedupeTracks(askResult.spotify_results));
      }

      const hasRichResult = !!(
        askResult?.results?.length ||
        askResult?.genre_breakdown ||
        askResult?.top_tracks ||
        askResult?.sections ||
        askResult?.top_artists ||
        askResult?.recommended_tracks ||
        askResult?.artist_a ||
        askResult?.tracks?.a ||
        askResult?.genre_intel ||
        askResult?.similar_artists?.length ||
        askResult?.spotify_results?.length
      );

      // --- Strict mode routing map ---
      if (effectiveMode === "ask") {
        // Ask mode = conversational AI only, no forced list fallback.
        return;
      }

      if (effectiveMode === "tracks") {
        const spotify = await api.spotifySearch(q, "track", 25).catch(() => null);
        const tracks = dedupeTracks(spotify?.tracks?.items || []);
        setSpotifyResults(tracks);
        // Cache first result's image for recent searches display
        if (tracks[0]) {
          const img = tracks[0]?.album?.images?.[0]?.url;
          const art = tracks[0]?.artists?.[0]?.name;
          _saveSearchMeta(q, { type: "track", image: img, artist: art });
        }
        setResults((prev: any) => ({
          ...(prev || askResult || {}),
          intent: "tracks_mode",
          answer: tracks.length ? `Found ${tracks.length} track matches.` : `No track matches found for '${q}'.`,
          mode: "tracks",
          sort_options: ["relevance", "popularity", "newest"],
          filter_options: ["explicit", "release_year", "duration", "popularity"],
        }));
        return;
      }

      if (effectiveMode === "artists") {
        const spotify = await api.spotifySearch(q, "artist", 20).catch(() => null);
        const mapped = (spotify?.artists?.items || []).map((a: any) => ({
          _entityType: "artist",
          id: a.id,
          name: a.name,
          genres: a.genres || [],
          followers_total: a.followers?.total || 0,
          popularity: a.popularity,
          image: a.images?.[0]?.url,
          spotify_url: a.external_urls?.spotify,
        }));
        setSpotifyResults(mapped);
        setResults((prev: any) => ({
          ...(prev || askResult || {}),
          intent: "artists_mode",
          answer: mapped.length ? `Found ${mapped.length} artists.` : `No artist matches found for '${q}'.`,
          mode: "artists",
          cta: "open_artist_profile",
        }));
        return;
      }

      if (effectiveMode === "discover") {
        // If we have a real query (classified as era/genre/mood/etc), run full AI + retrieval pipeline
        // Only fall back to generic discovery feeds when there's no query
        if (q.trim()) {
          // Don't return early — fall through to Auto fallback logic which runs askMusic + enrichment
        } else {
          const [forYouData, exploreArtistsData, genreAdjacentData, breakoutData] = await Promise.all([
            api.get("/discover/for-you").catch(() => ({ tracks: [] })),
            api.get("/discover/explore-artists").catch(() => ({ artists: [] })),
            api.get("/discover/genre-adjacent").catch(() => ({ tracks: [] })),
            api.get("/signals/breakout").catch(() => ({ tracks: [], artists: [] })),
          ]);

          const discoverTracks = dedupeTracks([
            ...(forYouData?.tracks || []),
            ...(genreAdjacentData?.tracks || []),
            ...(breakoutData?.tracks || []),
          ]).slice(0, 30);

          setSpotifyResults(discoverTracks);
          setResults({
            intent: "discover_mode",
            mode: "discover",
            answer: "Discovery mode blends breakout signals, underground finds, and genre-adjacent recommendations.",
            discovery_sources: {
              for_you: forYouData,
              explore_artists: exploreArtistsData,
              genre_adjacent: genreAdjacentData,
              breakout: breakoutData,
            },
            tracks: discoverTracks,
            confidence: 90,
          });
          return;
        }
      }

      // Auto mode smart router fallback — uses hard classifier + contract
      const contractSuggestsProviderSearch = qi?.routing?.should_run_provider_search ?? true;
      const isEditorialClass = cls === "editorial_question" || cls === "comparison";
      const intentNeedsTrackList = intentScores.recommendation > 0.5 || intentScores.discovery > 0.5 || ["underground", "top_tracks", "recommendations", "discover"].some(k => intent.includes(k));
      const intentIsAnalytics = intentScores.editorial > 0.7 || ["taste_profile", "top_artists", "deep_analysis", "compare_genres", "compare_artists"].some(k => intent.includes(k));

      const shouldFallback = !artistLikeQuestion && intent !== "similar_artists" && contractSuggestsProviderSearch && (
        (!hasRichResult && !isQuestion && !isEditorialClass) ||
        (intentNeedsTrackList && !intentIsAnalytics)
      );

      if (shouldFallback) {
        const type = cls === "plain_artist" || intentScores.entity_lookup > 0.7 ? "artist" : "track";
        const spotify = await api.spotifySearch(q, type, 12).catch(() => null);
        if (type === "track" && spotify?.tracks?.items) {
          setSpotifyResults(dedupeTracks(spotify.tracks.items));
        } else if (type === "artist" && spotify?.artists?.items) {
          const mapped = spotify.artists.items.map((a: any) => ({
            _entityType: "artist",
            id: a.id,
            name: a.name,
            genres: a.genres || [],
            followers_total: a.followers?.total || 0,
            popularity: a.popularity,
            image: a.images?.[0]?.url,
            spotify_url: a.external_urls?.spotify,
          }));
          setSpotifyResults(mapped);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
      searchInFlightRef.current = false;
      if (_resultsRef.current) {
        searchCacheRef.current.set(searchCacheKey, { ts: Date.now(), results: _resultsRef.current, spotifyResults: _spotifyResultsRef.current || [] });
      }
    }
  };

  const startRecording = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      setScanCountdown(0);
      setScanModalOpen(false);
      setScanStage("idle");
      return;
    }
    try {
      scanCancelledRef.current = false;
      setScanModalOpen(true);
      setScanStage("listening");
      setRecordingStatus("Listening...");
      setIsRecording(true);
      setScanCountdown(12);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
      // Audio level meter
      try {
        const audioCtx = new AudioContext();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyserRef.current = analyser;
        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const checkLevel = () => {
          if (!scanCancelledRef.current && analyserRef.current) {
            analyserRef.current.getByteFrequencyData(dataArray);
            const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
            setAudioLevel(Math.min(100, Math.round(avg * 1.5)));
            requestAnimationFrame(checkLevel);
          }
        };
        checkLevel();
      } catch {}
      // Try WAV-compatible format first, fallback to webm
      let mimeType = "";
      if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) mimeType = "audio/webm;codecs=opus";
      const mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const chunks: Blob[] = [];
      mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      // Countdown timer
      const countdownInterval = setInterval(() => {
        setScanCountdown((c) => { if (c <= 1) { clearInterval(countdownInterval); return 0; } return c - 1; });
      }, 1000);
      mediaRecorder.onstop = async () => {
        clearInterval(countdownInterval);
        if (scanCancelledRef.current) {
          setRecordingStatus("");
          setIsRecording(false);
          setScanCountdown(0);
          return;
        }
        setScanCountdown(0);
        stream.getTracks().forEach(t => t.stop());
        setScanStage("analyzing");
        const blob = new Blob(chunks, { type: mimeType || "audio/webm" });
        console.log("[SoundScan] Audio captured:", chunks.length, "chunks,", blob.size, "bytes, type:", blob.type);
        if (blob.size < 1000) {
          setScanStage("error");
          setRecordingStatus("No audio captured - check microphone permissions");
          setIsRecording(false);
          setTimeout(() => { setRecordingStatus(""); setScanModalOpen(false); setScanStage("idle"); }, 3000);
          return;
        }
        try {
          const result: any = await api.shazamRecognize(blob);
          console.log("[SoundScan] API response:", result);
          if (result.found) {
            setScanStage("matched");
            setRecordingStatus(result.title + " - " + result.artist);
            setQuery(result.title + " by " + result.artist);
            setTimeout(() => {
              runSearch("analyze " + result.title + " by " + result.artist);
              setRecordingStatus("");
              setScanModalOpen(false);
              setScanStage("idle");
            }, 1500);
          } else {
            setScanStage("error");
            setRecordingStatus(result.message || "Could not identify song");
            setTimeout(() => setRecordingStatus(""), 4000);
          }
        } catch (err) {
          console.error("[SoundScan] Recognition error:", err);
          setScanStage("error");
          setRecordingStatus("Recognition failed - try again");
          setTimeout(() => setRecordingStatus(""), 4000);
        }
        setIsRecording(false);
      };
      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start(1000); // collect in 1s chunks
      setTimeout(() => { if (mediaRecorder.state === "recording") mediaRecorder.stop(); }, 12000);
    } catch {
      setScanStage("error");
      setRecordingStatus("Mic access denied");
      setTimeout(() => setRecordingStatus(""), 4000);
      setIsRecording(false);
      setScanCountdown(0);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(query);
  };

  const handleChip = (suggestion: string) => {
    setQuery(suggestion);
    runSearch(suggestion);
  };

  const saveTrack = async (spotifyId: string) => {
    setSaving(spotifyId);
    try {
      await api.spotifyTrack(spotifyId);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(null);
    }
  };

  const hasResults = !!(results || artistProfile);

  
  // === NEW FEATURE FUNCTIONS ===
  async function identifyAudio() {
    if (!audioIdFile) return;
    setAudioIdLoading(true);
    try {
      const fd = new FormData(); fd.append("file", audioIdFile);
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      const r = await fetch("/api/audio/identify", { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: fd });
      setAudioIdResult(await r.json());
    } catch (e) { console.error(e); }
    setAudioIdLoading(false);
  }

  async function loadBreakouts() {
    setBreakoutLoading(true);
    try {
      // First try stored snapshots
      const stored = await api.breakoutArtists();
      if (stored?.has_data && stored.artists?.length > 0) {
        setBreakoutArtists({ breakout_artists: stored.artists, source: "stored" });
      } else {
        // No stored data — run a live scan
        const scan = await api.breakoutScan();
        if (scan?.artists?.length > 0) {
          setBreakoutArtists({ breakout_artists: scan.artists, source: "live_scan" });
        } else {
          // Fallback to old endpoint
          setBreakoutArtists(await api.get("/breakout/detect"));
        }
      }
    } catch (e) { console.error(e); }
    setBreakoutLoading(false);
  }

  async function loadMoodRecs() {
    setMoodLoading(true);
    try {
      setMoodRecs(await api.get("/recommendations/mood"));
    } catch (e: any) {
      if (String(e?.message || "") !== "Unauthorized") console.error(e);
      setMoodRecs(null);
    }
    setMoodLoading(false);
  }

  async function loadCrossTrending() {
    setCrossTrendingLoading(true);
    try {
      setCrossTrending(await api.get("/trending/unified"));
    } catch (e: any) {
      if (String(e?.message || "") !== "Unauthorized") console.error(e);
      setCrossTrending(null);
    }
    setCrossTrendingLoading(false);
  }

  async function analyzeLyrics(track: string, artist: string) {
    setLyricsLoading(true);
    try { setLyricsResult(await api.get(`/lyrics/analyze/${encodeURIComponent(track)}/${encodeURIComponent(artist)}`)); } catch (e) { console.error(e); }
    setLyricsLoading(false);
  }

  async function detectSamples(track: string, artist: string) {
    setSamplesLoading(true);
    try { setSamplesResult(await api.get(`/samples/detect/${encodeURIComponent(track)}/${encodeURIComponent(artist)}`)); } catch (e) { console.error(e); }
    setSamplesLoading(false);
  }

return (
    <div className="min-h-screen nebula-bg" style={{ minHeight: "100dvh" }}>
      <div className="relative" style={{ zIndex: 1 }}>
        <Nav />

        <div className="w-full" style={{ margin: "0 auto", minHeight: "calc(100dvh - 80px)", display: "flex", flexDirection: "column", justifyContent: hasResults || loading ? "flex-start" : "center", paddingTop: hasResults || loading ? "24px" : "0", paddingLeft: "16px", paddingRight: "16px", paddingBottom: "120px" }}>


          {/* Two-panel shell — ALWAYS visible */}
          <div className="grid gap-4 search-grid-layout" style={{ gridTemplateColumns: `${libraryOpen ? "280px" : "44px"} 1fr ${analyticsOpen ? "280px" : "44px"}`, transition: "grid-template-columns 0.3s ease", height: "calc(100dvh - 100px)", maxWidth: "100%" }}>

            {/* ===== LEFT RAIL: Music Lab Library ===== */}
            <aside className="search-left-rail rounded-2xl flex flex-col overflow-hidden transition-all duration-300"
              style={{ background: "linear-gradient(180deg, rgba(18,10,32,0.92) 0%, rgba(8,6,18,0.95) 100%)", border: "1px solid rgba(168,85,247,0.12)", backdropFilter: "blur(20px)", boxShadow: "0 8px 40px rgba(168,85,247,0.08), 0 0 1px rgba(168,85,247,0.2)", maxHeight: "calc(100vh - 100px)", position: "sticky", top: "90px" }}>

              {/* Header with glow accent */}
              <div className="px-4 py-3.5 shrink-0 relative overflow-hidden"
                style={{ borderBottom: "1px solid rgba(168,85,247,0.15)" }}>
                <div className="absolute inset-0 opacity-30" style={{ background: "radial-gradient(ellipse at 30% 0%, rgba(168,85,247,0.25) 0%, transparent 70%)" }} />
                <button onClick={() => setLibraryOpen(!libraryOpen)}
                  className="relative flex items-center gap-2.5 text-sm font-bold w-full"
                  style={{ color: "rgba(255,255,255,0.9)" }}>
                  <div className="w-7 h-7 rounded-lg flex items-center justify-center"
                    style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.3), rgba(124,58,237,0.2))", border: "1px solid rgba(168,85,247,0.25)" }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(168,85,247,0.9)" strokeWidth="2.5"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
                  </div>
                  {libraryOpen && <span className="tracking-wide text-[16px]">MY VAULT</span>}
                  {libraryOpen && <span className="ml-auto text-[10px] tracking-widest" style={{ color: "rgba(168,85,247,0.6)" }}>LAB</span>}
                </button>
              </div>

              {libraryOpen && (
                <div className="flex-1 overflow-auto" style={{ scrollbarWidth: "thin" }}>

                  {/* Now Playing mini card (if something is playing) */}
                  {currentTrack && (
                    <div className="mx-3 mt-3 rounded-xl p-3 relative overflow-hidden"
                      style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.15), rgba(59,130,246,0.08))", border: "1px solid rgba(168,85,247,0.2)" }}>
                      <div className="absolute inset-0 opacity-20" style={{ background: "radial-gradient(circle at 80% 20%, rgba(168,85,247,0.4), transparent 60%)" }} />
                      <div className="relative flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 ring-2 ring-purple-500/30">
                          {currentTrack.artwork && <img src={currentTrack.artwork} alt="" className="w-full h-full object-cover" loading="lazy" />}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[15px] font-bold truncate">{currentTrack.title}</div>
                          <div className="text-[13px] truncate" style={{ color: "rgba(168,85,247,0.82)" }}>{currentTrack.artist}</div>
                        </div>
                        <div className="w-2 h-2 rounded-full ml-auto animate-pulse" style={{ background: "#a855f7" }} />
                      </div>
                    </div>
                  )}


                  {/* AI DJ */}
                  <div className="px-3 pt-3">
                    <button onClick={() => setDjMode(!djMode)}
                      className="w-full rounded-xl text-left transition-all hover:scale-[1.01] hover:brightness-125 dj-gradient relative overflow-hidden"
                      style={{ border: "1px solid rgba(34,197,94,0.15)", minHeight: "90px" }}>
                      {/* 3D constellation lines */}
                      <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ opacity: 0.6 }}>
                        <defs>
                          <radialGradient id="djNode" cx="50%" cy="50%" r="50%">
                            <stop offset="0%" stopColor="#22c55e" stopOpacity="0.9"/>
                            <stop offset="100%" stopColor="#22c55e" stopOpacity="0"/>
                          </radialGradient>
                        </defs>
                        {/* Connection lines */}
                        <line x1="15%" y1="25%" x2="45%" y2="18%" stroke="rgba(34,197,94,0.25)" strokeWidth="1"/>
                        <line x1="45%" y1="18%" x2="78%" y2="30%" stroke="rgba(34,197,94,0.2)" strokeWidth="0.8"/>
                        <line x1="78%" y1="30%" x2="88%" y2="65%" stroke="rgba(34,197,94,0.15)" strokeWidth="0.6"/>
                        <line x1="45%" y1="18%" x2="60%" y2="55%" stroke="rgba(34,197,94,0.2)" strokeWidth="0.8"/>
                        <line x1="15%" y1="25%" x2="25%" y2="70%" stroke="rgba(34,197,94,0.2)" strokeWidth="0.8"/>
                        <line x1="25%" y1="70%" x2="60%" y2="55%" stroke="rgba(34,197,94,0.18)" strokeWidth="0.7"/>
                        <line x1="60%" y1="55%" x2="88%" y2="65%" stroke="rgba(34,197,94,0.15)" strokeWidth="0.6"/>
                        <line x1="25%" y1="70%" x2="55%" y2="85%" stroke="rgba(34,197,94,0.12)" strokeWidth="0.5"/>
                        <line x1="55%" y1="85%" x2="88%" y2="65%" stroke="rgba(34,197,94,0.1)" strokeWidth="0.5"/>
                        <line x1="78%" y1="30%" x2="45%" y2="18%" stroke="rgba(34,197,94,0.12)" strokeWidth="0.5"/>
                        <line x1="15%" y1="25%" x2="60%" y2="55%" stroke="rgba(34,197,94,0.08)" strokeWidth="0.4" strokeDasharray="3,3"/>
                        <line x1="45%" y1="18%" x2="55%" y2="85%" stroke="rgba(34,197,94,0.06)" strokeWidth="0.4" strokeDasharray="3,3"/>
                        {/* Nodes - varying sizes for depth */}
                        <circle cx="15%" cy="25%" r="4" fill="url(#djNode)" stroke="rgba(34,197,94,0.5)" strokeWidth="1"/>
                        <circle cx="45%" cy="18%" r="5" fill="url(#djNode)" stroke="rgba(34,197,94,0.6)" strokeWidth="1.2"/>
                        <circle cx="78%" cy="30%" r="3.5" fill="url(#djNode)" stroke="rgba(34,197,94,0.4)" strokeWidth="0.8"/>
                        <circle cx="60%" cy="55%" r="4.5" fill="url(#djNode)" stroke="rgba(34,197,94,0.55)" strokeWidth="1"/>
                        <circle cx="25%" cy="70%" r="3" fill="url(#djNode)" stroke="rgba(34,197,94,0.35)" strokeWidth="0.7"/>
                        <circle cx="88%" cy="65%" r="2.5" fill="url(#djNode)" stroke="rgba(34,197,94,0.3)" strokeWidth="0.6"/>
                        <circle cx="55%" cy="85%" r="2" fill="url(#djNode)" stroke="rgba(34,197,94,0.25)" strokeWidth="0.5"/>
                        {/* Tiny distant nodes for depth */}
                        <circle cx="35%" cy="40%" r="1.5" fill="rgba(34,197,94,0.2)"/>
                        <circle cx="70%" cy="45%" r="1" fill="rgba(34,197,94,0.15)"/>
                        <circle cx="92%" cy="20%" r="1" fill="rgba(34,197,94,0.1)"/>
                        <circle cx="8%" cy="55%" r="1.2" fill="rgba(34,197,94,0.12)"/>
                      </svg>
                      <div className="relative p-3.5" style={{ zIndex: 1 }}>
                        <div className="flex items-center gap-2">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="5"/></svg>
                          <span className="text-[18px] font-bold">AI DJ</span>
                        </div>
                        <p className="text-[14px] mt-1.5" style={{ color: "rgba(255,255,255,0.62)" }}>Describe a vibe, get a mix</p>
                      </div>
                    </button>
                  </div>

                  {/* Stacked orbit nav — unique to us */}
                  <div className="px-3 pt-3 pb-1">
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { label: "Playlists", count: "12", href: "/library", grad: "linear-gradient(135deg, rgba(168,85,247,0.18), rgba(168,85,247,0.05))", accent: "rgba(168,85,247,0.7)" },
                        { label: "Events", count: "Live", href: "/library?tab=events", grad: "linear-gradient(135deg, rgba(239,68,68,0.15), rgba(239,68,68,0.04))", accent: "rgba(239,68,68,0.7)" },
                        { label: "Artists", count: String(dailyArtists.length), href: "/artists", grad: "linear-gradient(135deg, rgba(59,130,246,0.15), rgba(59,130,246,0.04))", accent: "rgba(59,130,246,0.7)" },
                        { label: "Albums", count: String(dailyAlbums.length), href: "/library?tab=albums", grad: "linear-gradient(135deg, rgba(16,185,129,0.15), rgba(16,185,129,0.04))", accent: "rgba(16,185,129,0.7)" },
                        { label: "Likes", count: String(likedTracks.length), href: "/library?tab=likes", grad: "linear-gradient(135deg, rgba(244,114,182,0.16), rgba(244,114,182,0.04))", accent: "rgba(244,114,182,0.82)" },
                      ].map((tile) => (
                        <a key={tile.label} href={tile.href}
                          className="rounded-xl px-3 py-2.5 transition-all hover:scale-[1.03] hover:brightness-125"
                          style={{ background: tile.grad, border: "1px solid rgba(255,255,255,0.06)" }}>
                          <div className="text-[15px] font-bold" style={{ color: tile.accent }}>{tile.count}</div>
                          <div className="text-[16px] font-semibold mt-0.5" style={{ color: "rgba(255,255,255,0.86)" }}>{tile.label}</div>
                        </a>
                      ))}
                    </div>

                    {/* Vault Playlists */}
                    <div className="mt-4 p-4 rounded-xl flex-1 flex flex-col" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                      <div className="flex items-center justify-between mb-2 px-1">
                        <div className="text-[18px] font-bold tracking-wide" style={{ color: "rgba(168,85,247,0.85)" }}>PLAYLISTS</div>
                        <button onClick={() => setCreatePlaylistOpen(true)} className="w-7 h-7 rounded-md text-sm font-bold" style={{ background: "rgba(168,85,247,0.15)", color: "var(--accent)", border: "1px solid rgba(168,85,247,0.25)" }}>+</button>
                      </div>

                      <div className="grid grid-cols-[1fr_auto] gap-1.5 mb-2 px-1">
                        <input value={playlistSearch} onChange={(e)=>setPlaylistSearch(e.target.value)} placeholder="Search playlists"
                          className="px-2.5 py-2 rounded-md text-sm" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }} />
                        <select value={playlistSort} onChange={(e)=>setPlaylistSort(e.target.value as any)} className="px-2 py-2 rounded-md text-xs font-bold"
                          style={{ backgroundColor: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", color: "rgba(255,255,255,0.9)", WebkitAppearance: "none", appearance: "none" as const }}>
                          <option value="recent">Recent</option>
                          <option value="az">A-Z</option>
                          <option value="tracks">Tracks</option>
                        </select>
                      </div>

                      <div className="space-y-1 overflow-y-auto pr-1" style={{ scrollbarWidth: "thin", minHeight: "320px" }}>
                        {(() => {
                          const pulseFolder = { id: LIKED_VAULT_ID, name: "Pulse Crate", track_count: likedTracks.length, tracks: likedTracks };
                          const list = [pulseFolder, ...vaultPlaylists]
                            .filter((pl:any)=> String(pl?.name||"").toLowerCase().includes(playlistSearch.toLowerCase()));
                          if (playlistSort === "az") list.sort((a:any,b:any)=> String(a?.name||"").localeCompare(String(b?.name||"")));
                          if (playlistSort === "tracks") list.sort((a:any,b:any)=> Number(b?.track_count||b?.tracks?.length||0)-Number(a?.track_count||a?.tracks?.length||0));
                          list.sort((a:any,b:any)=> {
                            if (a.id === LIKED_VAULT_ID) return -1;
                            if (b.id === LIKED_VAULT_ID) return 1;
                            return (playlistPins.includes(b.id)?1:0)-(playlistPins.includes(a.id)?1:0);
                          });
                          return list.length ? list.map((pl: any) => (
                            <div key={pl.id}>
                              <div
                                onDragOver={(e)=>{e.preventDefault(); setDragOverPlaylistId(pl.id);}}
                                onDragLeave={()=>setDragOverPlaylistId((cur)=>cur===pl.id?null:cur)}
                                onDrop={(e)=>{ e.preventDefault(); setDragOverPlaylistId(null); try { const payload=JSON.parse(e.dataTransfer.getData("application/json")||"{}"); handleDropToPlaylist(pl.id, payload); } catch {} }}
                                onClick={() => {
                                  if (pl.id === LIKED_VAULT_ID) {
                                    // Toggle — close if already open
                                    if (expandedPlaylistId === String(LIKED_VAULT_ID)) {
                                      setExpandedPlaylistId(null);
                                      setExpandedPlaylistTracks([]);
                                      return;
                                    }
                                    setExpandedPlaylistId(String(LIKED_VAULT_ID));
                                    setExpandedPlaylistTracks(likedTracks.map((lt:any) => ({ track: { id: lt.id, name: lt.title || lt.name, artists: [{ name: lt.artist }], album: { images: [{ url: lt.artwork }] } } })));
                                    return;
                                  }
                                  fetchPlaylistTracks(pl.id);
                                }}
                                className="px-3 py-3 rounded-lg text-[15px] flex items-center gap-2 cursor-pointer transition-all hover:brightness-110"
                                style={{ background: expandedPlaylistId===String(pl.id) ? "rgba(168,85,247,0.12)" : dragOverPlaylistId===pl.id ? "rgba(168,85,247,0.14)" : "rgba(255,255,255,0.03)", border: dragOverPlaylistId===pl.id ? "1px solid rgba(168,85,247,0.35)" : expandedPlaylistId===String(pl.id) ? "1px solid rgba(168,85,247,0.25)" : "1px solid rgba(255,255,255,0.08)" }}>
                                <button onClick={(e) => { e.stopPropagation(); if (pl.id !== LIKED_VAULT_ID) togglePinPlaylist(pl.id); }} className="text-sm" style={{ color: pl.id === LIKED_VAULT_ID ? "#f472b6" : playlistPins.includes(pl.id)?"#facc15":"rgba(255,255,255,0.5)" }}>{pl.id === LIKED_VAULT_ID ? "♥" : (playlistPins.includes(pl.id)?"★":"☆")}</button>
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: "rgba(168,85,247,0.6)", flexShrink: 0 }}><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
                                <span className="truncate flex-1 font-semibold">{pl.name}</span>
                                <span className="text-[13px] font-bold px-1.5 py-0.5 rounded-md" style={{ background: "rgba(168,85,247,0.14)", color: "rgba(168,85,247,0.9)" }}>{pl.track_count || pl.tracks?.length || 0}</span>
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ color: "rgba(255,255,255,0.4)", transform: expandedPlaylistId===String(pl.id)?"rotate(180deg)":"rotate(0deg)", transition: "transform 0.2s" }}><polyline points="6 9 12 15 18 9"/></svg>
                              </div>
                              {expandedPlaylistId === String(pl.id) && (
                                <div className="ml-4 mt-1 mb-2 space-y-0.5 animate-fade-up overflow-y-auto pretty-scroll" style={{ maxHeight: "280px" }}>
                                  {((pl.id === LIKED_VAULT_ID
                                    ? likedTracks.map((lt:any) => ({ track: { id: lt.id, name: lt.title || lt.name, artists: [{ name: lt.artist }], album: { images: [{ url: lt.artwork }] } } }))
                                    : expandedPlaylistTracks
                                  ).length === 0) ? (
                                    <div className="text-xs py-2 pl-2" style={{ color: "rgba(255,255,255,0.4)" }}>{pl.id === LIKED_VAULT_ID ? "No liked tracks yet." : "Loading tracks..."}</div>
                                  ) : (pl.id === LIKED_VAULT_ID
                                    ? likedTracks.map((lt:any) => ({ track: { id: lt.id, name: lt.title || lt.name, artists: [{ name: lt.artist }], album: { images: [{ url: lt.artwork }] } } }))
                                    : expandedPlaylistTracks
                                  ).map((t: any, ti: number) => (
                                    <div key={t.track?.id || ti} className="group flex items-center gap-2 px-2 py-1.5 rounded-md text-xs transition-all hover:brightness-110 cursor-pointer"
                                      onClick={() => {
                                        const title = t.track?.name || t.name;
                                        const artist = t.track?.artists?.[0]?.name || t.artist || "";
                                        const id = t.track?.id || t.id;
                                        const art = t.track?.album?.images?.[0]?.url || t.artwork;
                                        if (pl.id === LIKED_VAULT_ID) {
                                          playTrack({ id, title, artist, artwork: art });
                                        } else {
                                          openTrackAnalysis({ id, title, artist, artwork: art });
                                        }
                                      }}
                                      draggable
                                      onDragStart={(e) => { e.dataTransfer.setData("application/json", JSON.stringify({ id: t.track?.id || t.id, title: t.track?.name || t.name, artist: t.track?.artists?.[0]?.name || t.artist || "", uri: t.track?.uri || t.uri || "" })); }}
                                      style={{ background: ti%2===0?"rgba(255,255,255,0.02)":"transparent" }}>
                                      <span className="w-4 text-center font-bold" style={{ color: "rgba(255,255,255,0.3)" }}>{ti+1}</span>
                                      {(t.track?.album?.images?.[0]?.url || t.artwork) && <img src={t.track?.album?.images?.[0]?.url || t.artwork} alt="" className="w-7 h-7 rounded object-cover" loading="lazy" />}
                                      <div className="flex-1 min-w-0">
                                        <div className="truncate font-semibold">{t.track?.name || t.name}</div>
                                        <div className="truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{t.track?.artists?.[0]?.name || t.artist || ""}</div>
                                      </div>
                                      <button onClick={(e)=>{e.stopPropagation(); const title=t.track?.name||t.name; const artist=t.track?.artists?.[0]?.name||t.artist||""; const id=t.track?.id||t.id; const art=t.track?.album?.images?.[0]?.url||t.artwork; playTrack({ id, title, artist, artwork: art }); openTrackAnalysis({ id, title, artist, artwork: art });}} className="px-1 text-[13px]" title="Play + analyze">
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a4 4 0 0 1 4 4c0 1.5-.8 2.8-2 3.5L14 12H10l0-2.5A4 4 0 0 1 12 2z"/><path d="M10 12h4v2a2 2 0 0 1-4 0v-2z"/><circle cx="12" cy="18" r="1"/><path d="M12 15v2"/></svg>
                                      </button>
                                      <button onClick={(e)=>{e.stopPropagation(); toggleLikeTrack({ id: t.track?.id || t.id, title: t.track?.name || t.name, artist: t.track?.artists?.[0]?.name || t.artist || "", artwork: t.track?.album?.images?.[0]?.url || t.artwork });}} className="px-1 text-[14px]" title="Like track">
                                        {isLikedTrack({ id: t.track?.id || t.id, title: t.track?.name || t.name, artist: t.track?.artists?.[0]?.name || t.artist || "" }) ? "♥" : "♡"}
                                      </button>
                                      {pl.id !== LIKED_VAULT_ID && t._localItemId && (
                                        <button onClick={(e)=>{e.stopPropagation(); removeTrackFromPlaylist(pl.id, t._localItemId);}} className="px-1 opacity-0 group-hover:opacity-100 hover:!opacity-100 transition-opacity" title="Remove from playlist" style={{ color: "rgba(255,255,255,0.35)" }}>
                                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                                        </button>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )) : [<div key="empty" className="text-sm px-2 py-3" style={{ color: "rgba(255,255,255,0.45)" }}>No playlists found</div>];
                        })()}
                      </div>
                    </div>

                    {createPlaylistOpen && (
                      <div className="mt-3 p-2 rounded-xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(168,85,247,0.2)" }}>
                        <input value={newPlaylistName} onChange={(e)=>setNewPlaylistName(e.target.value)} placeholder="Playlist name"
                          className="w-full px-2 py-1.5 rounded-md text-xs" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }} />
                        <label className="flex items-center gap-2 text-xs mt-2" style={{ color: "rgba(255,255,255,0.65)" }}>
                          <input type="checkbox" checked={newPlaylistPublic} onChange={(e)=>setNewPlaylistPublic(e.target.checked)} /> Public
                        </label>
                        <div className="flex gap-2 mt-2">
                          <button onClick={createVaultPlaylist} className="px-2 py-1 rounded text-xs font-bold" style={{ background: "rgba(34,197,94,0.15)", color: "#22c55e" }}>Create</button>
                          <button onClick={()=>setCreatePlaylistOpen(false)} className="px-2 py-1 rounded text-xs font-bold" style={{ background: "rgba(255,255,255,0.08)" }}>Cancel</button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Divider with label */}
                  <div className="flex items-center gap-2 px-4 pt-3 pb-1.5">
                    <div className="flex-1 h-px" style={{ background: "rgba(168,85,247,0.12)" }} />
                    <span className="text-[14px] font-bold tracking-wide" style={{ color: "rgba(168,85,247,0.62)" }}>RECENT</span>
                    <div className="flex-1 h-px" style={{ background: "rgba(168,85,247,0.12)" }} />
                  </div>

                  {/* Artist orbs — circular, stacked horizontally with overlap */}
                  <div className="px-3 py-2">
                    <div className="flex -space-x-2">
                      {dailyArtists.slice(0, 6).map((a: any, i: number) => (
                        <div key={`orb-${i}`}
                          onClick={() => a.id ? openArtistProfile(a.id, a.name) : runSearch(a.name)}
                          className="w-10 h-10 rounded-full overflow-hidden shrink-0 cursor-pointer transition-all hover:scale-110 hover:z-10 ring-2"
                          style={{ zIndex: 6 - i, boxShadow: "0 0 0 2px rgba(12,10,24,0.9)" }}
                          title={a.name}>
                          {a.image ? <img src={a.image} alt={a.name} className="w-full h-full object-cover" loading="lazy" /> :
                            <div className="w-full h-full flex items-center justify-center text-[10px] font-bold" style={{ background: "rgba(168,85,247,0.2)" }}>{a.name?.[0]}</div>}
                        </div>
                      ))}
                      {dailyArtists.length > 6 && (
                        <div className="w-10 h-10 rounded-full flex items-center justify-center text-[10px] font-bold ring-2"
                          style={{ background: "rgba(168,85,247,0.15)", boxShadow: "0 0 0 2px rgba(12,10,24,0.9)", color: "rgba(168,85,247,0.7)", zIndex: 0 }}>
                          +{dailyArtists.length - 6}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Recent albums list */}
                  <div className="px-2 space-y-0.5">
                    {dailyAlbums.slice(0, 8).map((al: any, i: number) => (
                      <div key={`vault-al-${i}`}
                        onClick={() => openAlbumTracks(al.name, al.artist, al.spotify_id)}
                        className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg transition-all hover:bg-white/5 cursor-pointer group">
                        <div className="w-10 h-10 rounded-lg shrink-0 overflow-hidden" style={{ background: "rgba(255,255,255,0.05)" }}>
                          {al.artwork && <img src={al.artwork} alt="" className="w-full h-full object-cover" loading="lazy" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[15px] font-semibold truncate group-hover:text-purple-300 transition-colors">{al.name}</div>
                          <div className="text-[13px] truncate" style={{ color: "rgba(255,255,255,0.6)" }}>{al.artist}</div>
                        </div>
                        <button onClick={(e)=>{e.stopPropagation(); toggleLikeAlbum(al);}} className="px-1 text-[15px]" title="Like album" style={{ color: isLikedAlbum(al) ? "#f472b6" : "rgba(255,255,255,0.6)" }}>
                          {isLikedAlbum(al) ? "♥" : "♡"}
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Labs shortcut */}
                  <div className="px-3 pt-3 pb-2">
                    <a href="/labs"
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl transition-all hover:brightness-125 group"
                      style={{ background: "rgba(168,85,247,0.06)", border: "1px solid rgba(168,85,247,0.12)" }}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="rgba(168,85,247,0.8)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3h6"/><path d="M10 9V3"/><path d="M14 9V3"/><path d="m10 9 -3.5 8.5c-.7 1.7.5 3.5 2.3 3.5h6.4c1.8 0 3-1.8 2.3-3.5L14 9"/></svg>
                      <div className="min-w-0">
                        <div className="text-[15px] font-semibold group-hover:text-purple-300 transition-colors">Labs</div>
                        <div className="text-[12px]" style={{ color: "rgba(255,255,255,0.45)" }}>Experimental tools</div>
                      </div>
                    </a>
                  </div>

                  {/* Now Playing / Mood Shortcuts */}
                  <div className="px-3 pb-2">
                    <div className="flex items-center gap-2 mb-2 px-1">
                      <div className="flex-1 h-px" style={{ background: "rgba(168,85,247,0.12)" }} />
                      <span className="text-[14px] font-bold tracking-wide" style={{ color: "rgba(168,85,247,0.62)" }}>QUICK MOODS</span>
                      <div className="flex-1 h-px" style={{ background: "rgba(168,85,247,0.12)" }} />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 mb-2">
                      <button
                        disabled={quickMoodLoading}
                        onClick={() => {
                          const topMood = (Object.entries(quickMoodUsage).sort((a, b) => (b[1] as number) - (a[1] as number))[0]?.[0] || "Chill") as QuickMoodKey;
                          handleQuickMood(topMood, { fresh: true });
                        }}
                        className="col-span-2 px-3 py-2 rounded-lg text-xs font-bold transition-all hover:brightness-125"
                        style={{ background: "rgba(168,85,247,0.14)", border: "1px solid rgba(168,85,247,0.28)", color: "rgba(168,85,247,0.95)", opacity: quickMoodLoading ? 0.7 : 1 }}
                      >
                        Fresh Mix {quickMoodSource ? `• ${quickMoodSource}` : ""}
                      </button>

                      <select value={quickMoodSettings.count} onChange={(e) => setQuickMoodSettings((p) => ({ ...p, count: Number(e.target.value) as 12 | 24 | 40 }))}
                        className="px-2 py-2 rounded-lg text-xs font-bold" style={{ backgroundColor: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", color: "rgba(255,255,255,0.9)", WebkitAppearance: "none", appearance: "none" as const }}>
                        <option value={12}>12</option><option value={24}>24</option><option value={40}>40</option>
                      </select>
                      <select value={quickMoodSettings.energy} onChange={(e) => setQuickMoodSettings((p) => ({ ...p, energy: e.target.value as EnergyFilter }))}
                        className="px-2 py-2 rounded-lg text-xs font-bold" style={{ backgroundColor: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", color: "rgba(255,255,255,0.9)", WebkitAppearance: "none", appearance: "none" as const }}>
                        <option value="low">Energy: Low</option><option value="med">Energy: Med</option><option value="high">Energy: High</option>
                      </select>
                      <select value={quickMoodSettings.explicit} onChange={(e) => setQuickMoodSettings((p) => ({ ...p, explicit: e.target.value as "all" | "clean" }))}
                        className="col-span-2 px-2 py-2 rounded-lg text-xs font-bold" style={{ backgroundColor: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)", color: "rgba(255,255,255,0.9)", WebkitAppearance: "none", appearance: "none" as const }}>
                        <option value="all">Explicit: Include all</option>
                        <option value="clean">Explicit: Clean only (when available)</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { mood: "Chill", color: "59,130,246", icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/></svg> },
                        { mood: "Hype", color: "239,68,68", icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg> },
                        { mood: "Focus", color: "16,185,129", icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg> },
                        { mood: "Sad", color: "168,85,247", icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M16 16s-1.5-2-4-2-4 2-4 2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg> },
                        { mood: "Party", color: "245,158,11", icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5.8 11.3L2 22l10.7-3.79"/><path d="M4 3h.01"/><path d="M22 8h.01"/><path d="M15 2h.01"/><path d="M22 20h.01"/></svg> },
                        { mood: "Rage", color: "220,38,38", icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg> },
                      ].sort((a, b) => (quickMoodUsage[b.mood as QuickMoodKey] || 0) - (quickMoodUsage[a.mood as QuickMoodKey] || 0)).map((m) => (
                        <button key={m.mood} onClick={() => handleQuickMood(m.mood as QuickMoodKey)}
                          className="flex items-center gap-2 px-4 py-3.5 rounded-xl text-base font-bold transition-all hover:scale-[1.03] hover:brightness-125 text-left"
                          style={{ background: `rgba(${m.color},0.08)`, border: `1px solid rgba(${m.color},0.15)`, color: `rgba(${m.color},0.85)`, opacity: quickMoodLoadingMood && quickMoodLoadingMood !== m.mood ? 0.7 : 1 }}>
                          <span style={{ opacity: 0.7 }}>{m.icon}</span>
                          <div>
                            <div>{m.mood}</div>
                            <div className="text-[12px] font-semibold mt-0.5" style={{ color: "rgba(255,255,255,0.7)" }}>{quickMoodLoadingMood === m.mood ? "Mixing..." : `Generate tracks • ${quickMoodUsage[m.mood as QuickMoodKey] || 0}`}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>



                  {/* Stats teaser */}
                  <div className="px-3 pb-4">
                    <div className="rounded-xl p-3 relative overflow-hidden"
                      style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.08), rgba(59,130,246,0.05))", border: "1px solid rgba(168,85,247,0.12)" }}>
                      <div className="absolute inset-0 opacity-20" style={{ background: "radial-gradient(circle at 80% 20%, rgba(168,85,247,0.3), transparent 60%)" }} />
                      <div className="relative">
                        <div className="text-[14px] font-bold tracking-wide mb-2" style={{ color: "rgba(168,85,247,0.72)" }}>YOUR VIBE</div>
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-[24px] font-bold">{dailyArtists.length}</div>
                            <div className="text-[13px]" style={{ color: "rgba(255,255,255,0.65)" }}>Artists</div>
                          </div>
                          <div>
                            <div className="text-lg font-bold">{dailyAlbums.length}</div>
                            <div className="text-xs" style={{ color: "rgba(255,255,255,0.45)" }}>Albums</div>
                          </div>
                          <div>
                            <div className="text-lg font-bold">{dailyRecs.length}</div>
                            <div className="text-xs" style={{ color: "rgba(255,255,255,0.45)" }}>Tracks</div>
                          </div>
                        </div>
                        <a href="/stats" className="block mt-2 text-[13px] font-bold text-center py-2 rounded-lg transition-all hover:brightness-125"
                          style={{ background: "rgba(168,85,247,0.14)", color: "rgba(168,85,247,0.88)" }}>View Full Stats</a>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </aside>

            {/* ===== LEFT PANEL: search + content ===== */}
            <div className="rounded-2xl overflow-hidden flex flex-col transition-all duration-500"
              style={{ background: "rgba(12,10,24,0.85)", border: "1px solid rgba(255,255,255,0.12)", backdropFilter: "blur(16px)", boxShadow: "0 8px 32px rgba(0,0,0,0.4)", height: "calc(100dvh - 100px)", overflowY: "auto", scrollbarWidth: "thin", scrollbarColor: "rgba(168,85,247,0.3) transparent", maxWidth: "880px", margin: "0 auto", width: "100%" }}>

              {/* Hero header — compact */}
              {!hasResults && !loading && (
                <div className="pt-5 pb-1 px-4 sm:px-6">
                  <TypingHero />
                </div>
              )}
              <SearchBarSection
                query={query}
                focused={focused}
                loading={loading}
                showTypeahead={showTypeahead}
                typeahead={typeahead}
                typeaheadIndex={state.typeaheadIndex}
                searchMode={searchMode}
                theme={theme}
                hasResults={hasResults}
                searchError={searchError}
                searchHistory={searchHistory}
                pinnedQueries={pinnedQueries}
                audioIdFile={audioIdFile}
                audioIdResult={audioIdResult}
                audioIdLoading={audioIdLoading}
                isRecording={isRecording}
                scanCountdown={scanCountdown}
                scanStage={scanStage}
                audioLevel={audioLevel}
                recordingStatus={recordingStatus}
                scanModalOpen={scanModalOpen}
                inputRef={inputRef}
                audioIdRef={audioIdRef}
                scanCancelledRef={scanCancelledRef}
                mediaRecorderRef={mediaRecorderRef}
                onSetQuery={setQuery}
                onSetFocused={setFocused}
                onSetShowTypeahead={setShowTypeahead}
                onSetTheme={setTheme}
                onSetAudioIdFile={setAudioIdFile}
                onSetAudioIdResult={setAudioIdResult}
                onSetRecordingStatus={setRecordingStatus}
                onSetScanCountdown={setScanCountdown}
                onSetScanModalOpen={setScanModalOpen}
                onSetIsRecording={setIsRecording}
                onSetScanStage={setScanStage}
                onHandleSearch={handleSearch}
                onRunSearch={runSearch}
                onIdentifyAudio={identifyAudio}
                onPlayTrack={playTrack}
                onOpenTrackAnalysis={openTrackAnalysis}
                onOpenArtistProfile={openArtistProfile}
                routerPush={(url) => router.push(url)}
                isLikedTrack={isLikedTrack}
                onToggleLikeTrack={toggleLikeTrack}
                onAddToQueue={(t: any) => addToQueue(t)}
                onOpenPlaylistPickerForTrack={openPlaylistPickerForTrack}
              />

              {/* === IDLE STATE: welcome + chips === */}
              {!hasResults && !loading && !searchError && (
                <DiscoverFeed
                  chipFade={chipFade}
                  activeSuggestions={activeSuggestions}
                  showMusicMap={showMusicMap}
                  tasteDNA={tasteDNA}
                  djMode={djMode}
                  djVibe={djVibe}
                  djBuilding={djBuilding}
                  moodRecs={moodRecs}
                  dailyRecs={dailyRecs}
                  dailyAlbums={dailyAlbums}
                  dailyArtists={dailyArtists}
                  trySomethingNew={trySomethingNew}
                  crossTrending={crossTrending}
                  trendingPlatformFilter={trendingPlatformFilter}
                  youtubePreviews={youtubePreviews}
                  youtubeNowPlaying={youtubeNowPlaying}
                  playingPreview={playingPreview}
                  isLikedTrack={isLikedTrack}
                  isLikedAlbum={isLikedAlbum}
                  onChip={handleChip}
                  onSearch={runSearch}
                  onPlayTrack={playTrack}
                  onOpenTrackAnalysis={openTrackAnalysis}
                  onToggleLikeTrack={toggleLikeTrack}
                  onToggleLikeAlbum={toggleLikeAlbum}
                  onAddToQueue={addToQueue}
                  onOpenAlbumTracks={openAlbumTracks}
                  onOpenArtistProfile={openArtistProfile}
                  onSetShowMusicMap={setShowMusicMap}
                  onSetDjMode={setDjMode}
                  onSetDjVibe={setDjVibe}
                  onHandleDjMode={handleDjMode}
                  onSetTrendingPlatformFilter={setTrendingPlatformFilter}
                  onSetYoutubeNowPlaying={setYoutubeNowPlaying}
                  onPlayInMiniPlayer={playInMiniPlayer}
                />
              )}

              {/* === LOADING STATE: inside canvas === */}
              {loading && (
                <div className="flex-1 py-6 sm:py-8 px-3 sm:px-5 animate-fade-up">
                  <div className="grid gap-3">
                    {[0,1,2,3,4].map((i) => (
                      <div key={i} className="rounded-xl p-4" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
                        <div className="h-4 w-1/3 mb-3 rounded skeleton-shimmer" style={{ background: "rgba(255,255,255,0.08)" }} />
                        <div className="h-3 w-2/3 mb-2 rounded skeleton-shimmer" style={{ background: "rgba(255,255,255,0.06)" }} />
                        <div className="h-3 w-1/2 rounded skeleton-shimmer" style={{ background: "rgba(255,255,255,0.06)" }} />
                      </div>
                    ))}
                  </div>
                  <p className="text-sm mt-4 text-center" style={{ color: "rgba(255,255,255,0.55)" }}>Analyzing your query across millions of data points...</p>
                </div>
              )}

              {/* === ERROR STATE === */}
              {searchError && !loading && (
                <div className="flex-1 flex flex-col items-center justify-center py-16 animate-fade-up">
                  <div className="mb-3 opacity-40"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M16 16s-1.5-2-4-2-4 2-4 2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg></div>
                  <p className="text-base font-bold mb-1">Something went wrong</p>
                  <p className="text-sm mb-4" style={{ color: "rgba(255,255,255,0.5)" }}>{searchError}</p>
                  <button onClick={() => { setSearchError(null); runSearch(query); }}
                    className="px-4 py-2 rounded-lg text-sm font-bold"
                    style={{ background: "rgba(168,85,247,0.15)", border: "1px solid rgba(168,85,247,0.3)", color: "var(--accent)" }}>
                    Try Again
                  </button>
                </div>
              )}

              {/* === RESULTS STATE: in-place === */}
              {hasResults && !loading && (
                <div className="px-3 sm:px-5 pb-6 animate-fade-up">
                  {/* Back button - hidden for album (has its own) */}
                  {results?.intent !== "album_tracks" && (
                    <button onClick={() => { setResults(null); setSpotifyResults([]); setQuery(""); inputRef.current?.focus(); try { window.history.replaceState({}, "", "/search"); } catch {} }}
                      className="flex items-center gap-2 mb-4 text-base font-bold transition-all hover:opacity-80" style={{ color: "rgba(255,255,255,0.6)" }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M19 12H5"/><polyline points="12 19 5 12 12 5"/>
                      </svg>
                      Back to Search
                    </button>
                  )}

                  {/* Mode chips - hidden for album + analysis views */}
                  <ModeRouter
                    currentMode={searchMode}
                    hidden={results?.intent === "album_tracks" || !!results?.sections || !!results?.analysis_loading}
                    onModeChange={(nextMode) => {
                      setSearchMode(nextMode);
                      setResults(null);
                      setSpotifyResults([]);
                      setArtistProfile(null);
                      setTypeahead([]);
                      if (query.trim()) runSearch(query);
                    }}
                  />

                  {relatedQueries.length > 0 && results?.intent !== "album_tracks" && !results?.sections && !results?.analysis_loading && (
                    <div className="mb-4 rounded-xl p-3" style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}>
                      <div className="text-xs font-bold mb-2" style={{ color: "rgba(255,255,255,0.5)" }}>People also searched for</div>
                      <div className="flex flex-wrap gap-2">
                        {relatedQueries.map((rq, i) => (
                          <button key={`${rq}-${i}`} onClick={() => runSearch(rq)} className="px-3 py-1.5 rounded-full text-xs font-bold suggestion-pill pill-ripple" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>{rq}</button>
                        ))}
                      </div>
                    </div>
                  )}




                  {/* Feature Results View */}
                  {["lyrics_search","mood_playlist","release_radar","music_roast","song_bridge","concert_predict","sample_detection","listening_timeline","music_quiz","taste_match","bpm_match","playlist_surgery"].includes(results?.intent) && (
                    <div className="mb-6"><FeatureResultsView results={results} onPlay={playTrack} onSearch={runSearch} /></div>
                  )}

                  {/* Artist Profile View */}
                  {artistProfile && artistProfile._loading && (
                    <div className="flex-1 animate-pulse space-y-4 py-8">
                      <div className="flex items-center gap-6 p-8 rounded-2xl" style={{ background: "rgba(168,85,247,0.05)", border: "1px solid rgba(168,85,247,0.1)" }}>
                        <div className="w-32 h-32 rounded-full" style={{ background: "rgba(255,255,255,0.06)" }} />
                        <div className="flex-1 space-y-3">
                          <div className="h-8 w-48 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }} />
                          <div className="h-4 w-32 rounded" style={{ background: "rgba(255,255,255,0.04)" }} />
                        </div>
                      </div>
                      <p className="text-sm text-center" style={{ color: "rgba(255,255,255,0.3)" }}>Loading artist profile...</p>
                    </div>
                  )}
                  {artistProfile && !artistProfile._loading && (
                    <div className="flex-1"><ArtistProfileView profile={artistProfile} onPlay={playTrack} onAnalyze={runSearch} onAnalyzeTrack={openTrackAnalysis} onExploreArtist={(id: string) => openArtistProfile(id)} onOpenAlbum={(name: string, artist?: string, albumId?: string) => openAlbumTracks(name, artist, albumId)} onToggleLike={toggleLikeTrack} isLikedTrack={isLikedTrack} /></div>
                  )}

                  {/* Deep Analysis View */}
                  {!artistProfile && results?.sections && !["lyrics_search","mood_playlist","release_radar","music_roast","song_bridge","concert_predict","sample_detection","listening_timeline","music_quiz","taste_match","bpm_match","playlist_surgery"].includes(results?.intent) && (<>
                    <div className="flex-1"><AnalysisView results={results} onPlay={playTrack} onToggleLike={toggleLikeTrack} isLiked={isLikedTrack({ id: results?.track?.spotify_id || results?.track?.id, title: results?.track?.title, artist: results?.track?.artist })} /></div>

                    {/* Lyrics Analysis + Sample Detection */}
                    {results?.track?.title && results?.track?.artist && (
                      <div className="mt-4 flex gap-2 flex-wrap">
                        <button onClick={() => analyzeLyrics(results.track.title, results.track.artist)} disabled={lyricsLoading}
                          className="px-4 py-2 rounded-xl text-xs font-bold transition-all hover:scale-[1.02]"
                          style={{ background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.2)", color: "#22c55e" }}>
                          {lyricsLoading ? "Analyzing..." : <><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>Deep Lyrics Analysis</>}</button>
                        <button onClick={() => detectSamples(results.track.title, results.track.artist)} disabled={samplesLoading}
                          className="px-4 py-2 rounded-xl text-xs font-bold transition-all hover:scale-[1.02]"
                          style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)", color: "#ef4444" }}>
                          {samplesLoading ? "Detecting..." : <><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }}><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>Find Samples</>}</button>
                      </div>
                    )}

                    {/* Lyrics Result */}
                    {lyricsResult?.analysis && (
                      <div className="mt-4 rounded-xl p-4" style={{ background: "rgba(34,197,94,0.05)", border: "1px solid rgba(34,197,94,0.15)" }}>
                        <h4 className="text-sm font-bold mb-2 flex items-center gap-2" style={{ color: "#22c55e" }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg> Lyrics Analysis</h4>
                        <p className="text-sm mb-3" style={{ color: "rgba(255,255,255,0.7)" }}>{lyricsResult.analysis.summary}</p>
                        <div className="flex flex-wrap gap-1 mb-3">
                          {lyricsResult.analysis.themes?.map((t: string) => (
                            <span key={t} className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: "rgba(34,197,94,0.1)", color: "#22c55e" }}>{t}</span>
                          ))}
                        </div>
                        <div className="flex gap-4 mb-3">
                          <span className="text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>Sentiment: <b style={{ color: (lyricsResult.analysis.sentiment?.score||0) > 0 ? "#22c55e" : "#ef4444" }}>{lyricsResult.analysis.sentiment?.overall}</b></span>
                          <span className="text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>Rhymes: <b>{lyricsResult.analysis.rhyme_analysis?.density}</b></span>
                          <span className="text-xs font-bold" style={{ color: "#a855f7" }}>Score: {lyricsResult.analysis.overall_score}/100</span>
                        </div>
                        {lyricsResult.analysis.rhyme_analysis?.notable_bars?.map((b: string, i: number) => (
                          <p key={i} className="text-xs italic px-3 py-1.5 rounded-lg mb-1" style={{ background: "rgba(255,255,255,0.03)", borderLeft: "2px solid rgba(34,197,94,0.3)", color: "rgba(255,255,255,0.6)" }}>"{b}"</p>
                        ))}
                        {lyricsResult.analysis.literary_devices?.slice(0, 3).map((d: any, i: number) => (
                          <div key={i} className="mt-2">
                            <span className="text-[10px] font-bold" style={{ color: "#a855f7" }}>{d.device}:</span>
                            <span className="text-[10px] ml-1" style={{ color: "rgba(255,255,255,0.5)" }}>{d.explanation}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Samples Result */}
                    {samplesResult && (
                      <div className="mt-4 rounded-xl p-4" style={{ background: "rgba(239,68,68,0.05)", border: "1px solid rgba(239,68,68,0.15)" }}>
                        <h4 className="text-sm font-bold mb-2 flex items-center gap-2" style={{ color: "#ef4444" }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg> Sample Connections ({samplesResult.total_connections})</h4>
                        {samplesResult.summary?.samples_used?.length > 0 && (
                          <div className="mb-2">
                            <p className="text-[10px] font-bold mb-1" style={{ color: "#f59e0b" }}>Contains samples of:</p>
                            {samplesResult.summary.samples_used.map((s: any, i: number) => (
                              <p key={i} className="text-xs ml-2 cursor-pointer hover:underline" style={{ color: "rgba(255,255,255,0.6)" }}
                                onClick={() => openTrackAnalysis({ title: s.title, artist: s.artist })}>• {s.title} — {s.artist}</p>
                            ))}
                          </div>
                        )}
                        {samplesResult.summary?.sampled_by?.length > 0 && (
                          <div className="mb-2">
                            <p className="text-[10px] font-bold mb-1" style={{ color: "#22c55e" }}>Was sampled in:</p>
                            {samplesResult.summary.sampled_by.map((s: any, i: number) => (
                              <p key={i} className="text-xs ml-2 cursor-pointer hover:underline" style={{ color: "rgba(255,255,255,0.6)" }}
                                onClick={() => openTrackAnalysis({ title: s.title, artist: s.artist })}>• {s.title} — {s.artist}</p>
                            ))}
                          </div>
                        )}
                        {samplesResult.summary?.interpolations?.length > 0 && (
                          <div>
                            <p className="text-[10px] font-bold mb-1" style={{ color: "#a855f7" }}>Interpolations:</p>
                            {samplesResult.summary.interpolations.map((s: any, i: number) => (
                              <p key={i} className="text-xs ml-2" style={{ color: "rgba(255,255,255,0.6)" }}>• {s.title} — {s.artist}</p>
                            ))}
                          </div>
                        )}
                        {samplesResult.total_connections === 0 && <p className="text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>No sample connections found</p>}
                      </div>
                    )}
                  </>)}

                  {/* Regular AI Insight Card - hidden for album */}
                  {results && !results.sections && results?.intent !== "album_tracks" && (
                    <div className="mb-6">
                      <div className="rounded-xl p-5" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(168,85,247,0.15)" }}>
                        {/* Track header */}
                        {results.track?.artwork_url && (
                          <div className="flex items-center gap-4 mb-5">
                            <img src={results.track.artwork_url} alt="" className="w-16 h-16 rounded-xl object-cover" loading="lazy" />
                            <div>
                              <h2 className="text-lg sm:text-xl font-bold" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{results.track?.title}</h2>
                              <p className="text-sm" style={{ color: "rgba(255,255,255,0.55)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{results.track?.artist}</p>
                            </div>
                          </div>
                        )}

                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: "rgba(168,85,247,0.15)" }}>
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 2a4 4 0 0 1 4 4c0 1.5-.8 2.8-2 3.5L14 12H10l0-2.5A4 4 0 0 1 12 2z"/>
                                <path d="M10 12h4v2a2 2 0 0 1-4 0v-2z"/><circle cx="12" cy="18" r="1"/><path d="M12 15v2"/>
                              </svg>
                            </div>
                            <div>
                              <h3 className="text-base font-bold">AI Insight</h3>
                              <span className="text-sm font-bold uppercase tracking-wider" style={{ color: "var(--accent)" }}>{results.intent?.replace(/_/g, " ")}</span>
                            </div>
                          </div>
                          <div className="px-3 py-1.5 rounded-full text-sm font-bold" style={{ background: "rgba(168,85,247,0.1)", color: "var(--accent)", fontSize: "16px" }}>
                            {results.confidence || 94}%
                          </div>
                        </div>

                        {results.corrected_query && results.corrected_query !== query && (
                          <div className="mb-2 flex items-center gap-2 text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>
                            <span>Searched for:</span>
                            <span className="font-bold" style={{ color: "var(--accent)" }}>{results.corrected_query}</span>
                          </div>
                        )}

                        <div className="text-base leading-relaxed mb-4 whitespace-pre-wrap" style={{ color: "rgba(255,255,255,0.8)" }}>{results.ai_response || results.answer}</div>

                        {/* RAG Context Insight */}
                        {results.rag_insight && (
                          <div className="mb-4 px-4 py-3 rounded-xl flex items-start gap-3" style={{ background: "rgba(168,85,247,0.06)", border: "1px solid rgba(168,85,247,0.12)" }}>
                            <span className="shrink-0 mt-0.5"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(168,85,247,0.7)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a4 4 0 0 1 4 4c0 1.5-.8 2.8-2 3.5L14 12H10l0-2.5A4 4 0 0 1 12 2z"/><path d="M10 12h4v2a2 2 0 0 1-4 0v-2z"/><circle cx="12" cy="18" r="1"/><path d="M12 15v2"/></svg></span>
                            <div>
                              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "rgba(168,85,247,0.7)" }}>Knowledge Base</span>
                              <p className="text-sm mt-0.5" style={{ color: "rgba(255,255,255,0.6)" }}>{results.rag_insight}</p>
                            </div>
                          </div>
                        )}

                        {results.sources && results.sources.length > 0 && (
                          <div className="flex items-center gap-1.5 mb-3 flex-wrap">
                            {results.sources.map((src: string, i: number) => (
                              <span key={i} className="px-2 py-0.5 rounded-full text-sm font-bold"
                                style={{
                                  background: src.toLowerCase() === "spotify" ? "rgba(30,215,96,0.12)" : src.toLowerCase() === "deezer" ? "rgba(255,87,34,0.12)" : src.toLowerCase() === "soundcloud" ? "rgba(255,85,0,0.12)" : "rgba(168,85,247,0.12)",
                                  color: src.toLowerCase() === "spotify" ? "#1ed760" : src.toLowerCase() === "deezer" ? "#ff5722" : src.toLowerCase() === "soundcloud" ? "#ff5500" : "var(--accent)",
                                }}>{src}</span>
                            ))}
                          </div>
                        )}

                        {results.follow_ups && results.follow_ups.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mb-3">
                            {results.follow_ups.map((chip: string, i: number) => (
                              <button key={i} onClick={() => { setQuery(chip); runSearch(chip); }}
                                className="px-3 py-1.5 rounded-full text-sm font-semibold transition-all hover:scale-105"
                                style={{ background: "rgba(168,85,247,0.08)", border: "1px solid rgba(168,85,247,0.2)", color: "rgba(255,255,255,0.7)" }}>
                                {chip}
                              </button>
                            ))}
                          </div>
                        )}

                        {results.action && !results.sections && (
                          <div className="flex items-center gap-2 text-xs font-semibold p-3 rounded-lg" style={{ background: "rgba(18,18,22,0.95)", color: "rgba(255,255,255,0.55)" }}>
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6"/></svg>
                            {results.action}
                          </div>
                        )}

                        {/* Time-of-day behavior */}
                        {results.time_of_day && (
                          <div className="mt-4 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                            <h4 className="text-base font-bold mb-2 flex items-center gap-2"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> Listening Time Behavior</h4>
                            <div className="grid grid-cols-2 gap-2 mb-3">
                              <div className="p-2 sm:p-3 rounded-lg" style={{ background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.2)" }}>
                                <p className="text-[11px] sm:text-xs" style={{ color: "rgba(255,255,255,0.6)" }}>Late-night share</p>
                                <p className="text-xl sm:text-2xl font-black" style={{ color: "var(--accent)" }}>{results.time_of_day.night_percentage}%</p>
                              </div>
                              <div className="p-2 sm:p-3 rounded-lg" style={{ background: "rgba(59,130,246,0.1)", border: "1px solid rgba(59,130,246,0.2)" }}>
                                <p className="text-[11px] sm:text-xs" style={{ color: "rgba(255,255,255,0.6)" }}>Peak hour</p>
                                <p className="text-xl sm:text-2xl font-black" style={{ color: "#60a5fa" }}>{results.time_of_day.peak_hour}:00</p>
                              </div>
                            </div>
                            <div className="space-y-1.5">
                              {(results.time_of_day.bins || []).map((b: any) => {
                                const maxCount = Math.max(...(results.time_of_day.bins || []).map((x: any) => x.count || 0), 1);
                                const pct = ((b.count || 0) / maxCount) * 100;
                                return (
                                  <div key={b.label}>
                                    <div className="flex justify-between text-xs mb-0.5">
                                      <span style={{ color: "rgba(255,255,255,0.7)" }}>{b.label}</span>
                                      <span className="font-bold">{b.count}</span>
                                    </div>
                                    <div className="h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.1)" }}>
                                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "linear-gradient(135deg, #a855f7, #3b82f6)" }} />
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Similar artists */}
                        {results.similar_artists && results.similar_artists.length > 0 && (() => {
                          const list = results.similar_artists;
                          return (
                            <div className="mt-4 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                              <div className="flex items-center justify-between mb-3">
                                <h4 className="text-base font-bold flex items-center gap-2"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg> Similar Artists</h4>
                                <div className="flex gap-1">
                                  <button onClick={() => moveSimilarCarousel(-1)} className="px-2 py-0.5 rounded text-xs" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>&#8249;</button>
                                  <button onClick={() => moveSimilarCarousel(1)} className="px-2 py-0.5 rounded text-xs" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>&#8250;</button>
                                </div>
                              </div>
                              <div ref={similarRailRef} className="flex gap-2 overflow-x-auto pb-1 scroll-smooth snap-x" style={{ scrollbarWidth: "none" }}>
                                {list.map((a: any, i: number) => (
                                  <div key={`${a.name}-${i}`} data-sim-card onClick={() => runSearch(`who sounds like ${a.name}`)}
                                    className="snap-start shrink-0 w-[160px] text-center p-2.5 rounded-xl transition-all cursor-pointer"
                                    style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
                                    {a.image && <img src={a.image} alt="" className="w-12 h-12 rounded-full mx-auto mb-1.5 object-cover" loading="lazy" />}
                                    <p className="text-sm font-bold truncate">{a.name}</p>
                                    <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{(a.genres || []).slice(0, 1).join(", ") || "—"}</p>
                                    <div className="flex gap-1 justify-center mt-1.5">
                                      <button onClick={(e) => { e.stopPropagation(); openArtistProfile(a.id, a.name); }} className="px-1.5 py-0.5 rounded text-[9px]" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>Search</button>
                                      <button onClick={(e) => { e.stopPropagation(); router.push(`/compare?mode=artists&a=${encodeURIComponent(results.query_artist || results.track?.artist || query || "")}&b=${encodeURIComponent(a.name || "")}`); }} className="px-1.5 py-0.5 rounded text-[9px]" style={{ background: "rgba(168,85,247,0.15)", border: "1px solid rgba(168,85,247,0.3)", color: "var(--accent)" }}>Compare</button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })()}

                        {/* Genre breakdown */}
                        {results.genre_breakdown && results.genre_breakdown.length > 0 && (
                          <div className="mt-4 pt-4 space-y-2" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                            <h4 className="text-sm font-bold mb-2">Genre DNA</h4>
                            {results.genre_breakdown.map((g: any) => (
                              <div key={g.genre}>
                                <div className="flex justify-between text-xs mb-1">
                                  <span style={{ color: "rgba(255,255,255,0.75)" }}>{g.genre}</span>
                                  <span className="font-bold">{g.percentage}%</span>
                                </div>
                                <div className="h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.12)" }}>
                                  <div className="h-full rounded-full" style={{ width: `${g.percentage}%`, background: "linear-gradient(135deg, #a855f7, #6366f1)" }} />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Top artists */}
                        {results.top_artists && results.top_artists.length > 0 && (
                          <div className="mt-4 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                            <h4 className="text-sm font-bold mb-3">Top Artists</h4>
                            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                              {results.top_artists.map((a: any, i: number) => (
                                <div key={i} className="text-center p-2 rounded-lg" style={{ background: "rgba(255,255,255,0.03)" }}>
                                  {a.image && <img src={a.image} alt="" className="w-12 h-12 rounded-full mx-auto mb-1 object-cover" loading="lazy" />}
                                  <p className="text-sm font-bold truncate">{a.name}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

        {/* Top Tracks */}
                        {results.top_tracks && results.top_tracks.length > 0 && (
                          <div className="mt-4 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                            <h4 className="text-base font-bold mb-3 flex items-center gap-2"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg> Your Top Tracks</h4>
                            <div className="space-y-1.5">
                              {results.top_tracks.map((t: any, i: number) => (
                                <div key={t.spotify_id + i} className="flex items-center gap-3 p-3 rounded-lg transition-all cursor-pointer"
                                  draggable
                                  onDragStart={(e) => { e.dataTransfer.setData("application/json", JSON.stringify({ id: t.spotify_id || t.id || "", title: t.name || t.title || "", artist: t.artist || "" })); }}
                                  style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)" }}
                                  onClick={() => openTrackAnalysis({ title: t.name, artist: t.artist, id: t.spotify_id || t.id, artwork: t.image || t.artwork, preview_url: t.preview_url })}>
                                  <span className="text-sm font-mono w-8 text-right font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>{String(i + 4).padStart(2, "0")}</span>
                                  {t.image && <img src={t.image} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" />}
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-bold truncate">{t.name}</p>
                                    <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{t.artist}</p>
                                  </div>
                                  <button onClick={(e) => { e.stopPropagation(); openTrackAnalysis({ title: t.name, artist: t.artist, id: t.spotify_id || t.id, artwork: t.image || t.artwork, preview_url: t.preview_url }); }}
                                    className="px-2 py-0.5 rounded-full text-xs font-bold" style={{ background: "rgba(168,85,247,0.1)", color: "var(--accent)" }}>Analyze</button>
                                  <button onClick={(e) => { e.stopPropagation(); addToQueue({ title: t.name, artist: t.artist, artwork: t.image || t.artwork, source: "user" }); }}
                                    className="px-2 py-0.5 rounded-full text-xs font-bold" style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.7)", border: "1px solid rgba(255,255,255,0.1)" }}>+ Queue</button>
                                  <button onClick={(e) => { e.stopPropagation(); toggleLikeTrack({ id: t.spotify_id || t.id, title: t.name, artist: t.artist, artwork: t.image || t.artwork }); }}
                                    className="text-base transition-all hover:scale-110">
                                    {isLikedTrack({ id: t.spotify_id || t.id, title: t.name, artist: t.artist }) ? "♥" : "♡"}
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Enrichment Cards (Smart Matches, RAG, Momentum, BPM) */}
                        <EnrichmentCards results={results} onTrackAnalysis={openTrackAnalysis} />

                        {/* Mood Playlist Tracks (from discovery router) */}
                        {results.mood_playlist_tracks && results.mood_playlist_tracks.length > 0 && (
                          <div className="mt-4 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                            <h4 className="text-base font-bold mb-3">🌙 Mood Match</h4>
                            <div className="space-y-1.5">
                              {results.mood_playlist_tracks.slice(0, 6).map((t: any, i: number) => (
                                <div key={(t.spotify_id || t.id || i) + "mood"} className="flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-all hover:brightness-110"
                                  style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)" }}
                                  onClick={() => playTrack({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist, artwork: t.artwork || t.image })}>
                                  {(t.artwork || t.image) && <img src={t.artwork || t.image} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" />}
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-bold truncate">{t.title || t.name}</p>
                                    <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{t.artist}</p>
                                  </div>
                                  <button onClick={(e) => { e.stopPropagation(); addToQueue({ title: t.title || t.name, artist: t.artist, artwork: t.artwork || t.image, source: "user" }); }}
                                    className="px-2 py-0.5 rounded-full text-xs font-bold" style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.7)", border: "1px solid rgba(255,255,255,0.1)" }}>+ Queue</button>
                                  <button onClick={(e) => { e.stopPropagation(); toggleLikeTrack({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist, artwork: t.artwork || t.image }); }}
                                    className="text-base transition-all hover:scale-110">
                                    {isLikedTrack({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist }) ? "♥" : "♡"}
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Recommended Tracks */}
                        {results.recommended_tracks && results.recommended_tracks.length > 0 && (
                          <div className="mt-4 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                            <h4 className="text-base font-bold mb-3">? Recommended For You</h4>
                            <div className="space-y-1.5">
                              {results.recommended_tracks.map((t: any, i: number) => (
                                <div key={t.spotify_id + i} className="flex items-center gap-3 p-3 rounded-lg transition-all cursor-pointer"
                                  draggable
                                  onDragStart={(e) => { e.dataTransfer.setData("application/json", JSON.stringify({ id: t.spotify_id || t.id || "", title: t.name || t.title || "", artist: t.artist || "" })); }}
                                  style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)" }}
                                  onClick={() => openTrackAnalysis({ title: t.name, artist: t.artist, id: t.spotify_id || t.id, artwork: t.image || t.artwork, preview_url: t.preview_url })}>
                                  <span className="text-sm font-mono w-8 text-right font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>{String(i + 4).padStart(2, "0")}</span>
                                  {t.image && <img src={t.image} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" />}
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-bold truncate">{t.name}</p>
                                    <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{t.artist}</p>
                                  </div>
                                  <button onClick={(e) => { e.stopPropagation(); addToQueue({ title: t.name || t.title, artist: t.artist, artwork: t.image || t.artwork, source: "user" }); }}
                                    className="px-2 py-0.5 rounded-full text-xs font-bold" style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.7)", border: "1px solid rgba(255,255,255,0.1)" }}>+ Queue</button>
                                  <button onClick={(e) => { e.stopPropagation(); toggleLikeTrack({ id: t.spotify_id || t.id, title: t.name || t.title, artist: t.artist, artwork: t.image || t.artwork }); }}
                                    className="text-base transition-all hover:scale-110">
                                    {isLikedTrack({ id: t.spotify_id || t.id, title: t.name || t.title, artist: t.artist }) ? "♥" : "♡"}
                                  </button>
                                  <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(34,197,94,0.1)", color: "#22c55e" }}>Discover</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Follow-up Chips (from query intelligence contract) */}
                        {results.query_intelligence?.answer_plan?.follow_up_chips?.length > 0 && (
                          <div className="mt-4 pt-4 flex flex-wrap gap-2" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                            {results.query_intelligence.answer_plan.follow_up_chips.map((chip: string, i: number) => (
                              <button
                                key={chip + i}
                                onClick={() => runSearch(chip)}
                                className="px-3 py-1.5 rounded-full text-xs font-bold transition-all hover:scale-[1.03] cursor-pointer"
                                style={{ background: "rgba(168,85,247,0.08)", border: "1px solid rgba(168,85,247,0.2)", color: "rgba(255,255,255,0.75)" }}
                              >
                                {chip}
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Save to Playlist CTA */}
                        {((results.results && results.results.length > 0) || spotifyResults.length > 0 || (results.recommended_tracks && results.recommended_tracks.length > 0)) && (
                          <div className="mt-4 flex items-center justify-between p-3 rounded-xl" style={{ background: "rgba(168,85,247,0.08)", border: "1px solid rgba(168,85,247,0.22)" }}>
                            <div>
                              <p className="text-sm font-bold" style={{ color: "rgba(255,255,255,0.9)" }}>Save these results</p>
                              <p className="text-xs" style={{ color: "rgba(255,255,255,0.55)" }}>Create a new playlist or add to an existing one</p>
                            </div>
                            <button onClick={openSaveToPlaylist}
                              className="px-4 py-2 rounded-lg text-sm font-bold transition-all hover:scale-[1.02]"
                              style={{ background: "linear-gradient(135deg,#a855f7,#7c3aed)", color: "white" }}>
                              Save to Playlist
                            </button>
                          </div>
                        )}

                        {saveToast && (
                          <div className="fixed top-4 right-4 z-[10040] px-4 py-2 rounded-lg text-sm font-bold"
                            style={{ background: "rgba(20,16,32,0.96)", border: "1px solid rgba(168,85,247,0.35)", color: "white" }}>
                            {saveToast}
                          </div>
                        )}

                        {/* Save modal */}
                        {saveToPlaylistOpen && (
                          <div className="fixed inset-0 z-[10030] flex items-end sm:items-center justify-center" onClick={() => setSaveToPlaylistOpen(false)}>
                            <div className="absolute inset-0" style={{ background: "rgba(0,0,0,0.65)" }} />
                            <div className="relative w-full sm:max-w-2xl max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-4 sm:p-6"
                              onClick={(e) => e.stopPropagation()}
                              style={{ background: "rgba(14,12,20,0.98)", border: "1px solid rgba(255,255,255,0.08)" }}>
                              <div className="flex items-center justify-between mb-4">
                                <h3 className="text-lg font-bold">Save to Playlist</h3>
                                <button onClick={() => setSaveToPlaylistOpen(false)} className="text-xs px-2 py-1 rounded" style={{ background: "rgba(255,255,255,0.06)" }}>Close</button>
                              </div>
                              <div className="flex gap-2 mb-4">
                                <button onClick={() => setSavePlaylistMode("create")} className="px-3 py-1.5 rounded-lg text-sm font-bold" style={{ background: savePlaylistMode === "create" ? "rgba(168,85,247,0.22)" : "rgba(255,255,255,0.06)" }}>Create New</button>
                                <button onClick={() => setSavePlaylistMode("existing")} className="px-3 py-1.5 rounded-lg text-sm font-bold" style={{ background: savePlaylistMode === "existing" ? "rgba(168,85,247,0.22)" : "rgba(255,255,255,0.06)" }}>Add to Existing</button>
                              </div>

                              {savePlaylistMode === "create" ? (
                                <input value={savePlaylistName} onChange={(e) => setSavePlaylistName(e.target.value)} placeholder="Playlist name"
                                  className="w-full mb-4 rounded-lg px-3 py-2 text-sm"
                                  style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)" }} />
                              ) : (
                                <select value={savePlaylistId || ""} onChange={(e) => setSavePlaylistId(e.target.value ? Number(e.target.value) : null)}
                                  className="w-full mb-4 rounded-lg px-3 py-2 text-sm"
                                  style={{ backgroundColor: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.9)", WebkitAppearance: "none", appearance: "none" as const }}>
                                  <option value="">Select playlist</option>
                                  {(vaultPlaylists || []).map((p: any) => <option key={p.id} value={p.id}>{p.name}</option>)}
                                </select>
                              )}

                              <div className="text-xs font-bold mb-2" style={{ color: "rgba(255,255,255,0.55)" }}>Tracks ({saveTracks.filter((t:any)=>t._selected!==false).length}/{saveTracks.length})</div>
                              <div className="space-y-1.5 max-h-[45vh] overflow-y-auto pr-1 mb-4">
                                {saveTracks.map((t: any, i: number) => (
                                  <label key={`${t.spotify_id || t.title}-${i}`} className="flex items-center gap-3 p-2 rounded-lg" style={{ background: "rgba(255,255,255,0.03)" }}>
                                    <input type="checkbox" checked={t._selected !== false}
                                      onChange={(e) => setSaveTracks(prev => prev.map((x, ix) => ix === i ? { ...x, _selected: e.target.checked } : x))} />
                                    {t.artwork && <img src={t.artwork} alt="" className="w-9 h-9 rounded object-cover" />}
                                    <div className="min-w-0 flex-1">
                                      <p className="text-sm font-bold truncate">{t.title}</p>
                                      <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{t.artist}</p>
                                    </div>
                                  </label>
                                ))}
                              </div>

                              <div className="flex items-center justify-end gap-2">
                                <button onClick={() => setSaveToPlaylistOpen(false)} className="px-3 py-2 rounded-lg text-sm" style={{ background: "rgba(255,255,255,0.06)" }}>Cancel</button>
                                <button disabled={saveSubmitting || (savePlaylistMode === "existing" && !savePlaylistId)} onClick={submitSaveToPlaylist}
                                  className="px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-50"
                                  style={{ background: "linear-gradient(135deg,#a855f7,#7c3aed)", color: "white" }}>
                                  {saveSubmitting ? "Saving..." : "Save"}
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Hero cards for top results */}
                        {results.results && results.results.length > 0 && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 mt-4 animate-in slide-in-from-bottom-4 duration-500">
                            {results.results.slice(0, 3).map((t: any, i: number) => (
                              <button key={`hero-${t.spotify_id || i}`}
                                onClick={() => t.spotify_id ? openTrackAnalysis({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist, artwork: t.image || t.artwork, preview_url: t.preview_url }) : null}
                                className="group relative rounded-xl overflow-hidden aspect-square transition-all hover:scale-[1.03] hover:shadow-2xl"
                                style={{ border: "1px solid rgba(255,255,255,0.1)" }}>
                                {t.image ? (
                                  <img src={t.image} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                                ) : (
                                  <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, hsl(${i * 40 + 260}, 60%, 20%), hsl(${i * 40 + 280}, 80%, 10%))` }} />
                                )}
                                <div className="absolute inset-0" style={{ background: "linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.2) 50%, transparent 100%)" }} />
                                <div className="absolute top-2 left-2 text-xs font-black px-2 py-0.5 rounded-full" style={{ background: "rgba(168,85,247,0.7)", color: "white" }}>#{i + 1}</div>
                                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                  <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: "rgba(168,85,247,0.9)" }}>
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><polygon points="8,5 19,12 8,19"/></svg>
                                  </div>
                                </div>
                                <div className="absolute bottom-0 left-0 right-0 p-3">
                                  <p className="text-sm font-bold truncate drop-shadow-lg">{t.title || t.name}</p>
                                  <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.7)" }}>{t.artist}</p>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Remaining results list */}
                        {results.results && results.results.length > 3 && (
                          <div className="mt-3 space-y-1.5">
                            {results.results.slice(3).map((t: any, i: number) => (
                              <div key={t.spotify_id || t.id || `${t.name || t.title || "track"}-${i}`} className="group flex flex-wrap sm:flex-nowrap items-center gap-2 sm:gap-3 p-3 rounded-lg transition-all cursor-pointer hover:brightness-110"
                                draggable
                                  onDragStart={(e) => { e.dataTransfer.setData("application/json", JSON.stringify({ id: t.spotify_id || t.id || "", title: t.name || t.title || "", artist: t.artist || "" })); }}
                                  style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)" }}
                                onClick={() => t.spotify_id ? openTrackAnalysis({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist, artwork: t.image || t.artwork, preview_url: t.preview_url }) : null}>
                                <span className="text-xs sm:text-sm font-mono w-6 sm:w-8 text-right font-bold shrink-0" style={{ color: "rgba(255,255,255,0.4)" }}>{String(i + 4).padStart(2, "0")}</span>
                                {t.image && <img src={t.image} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" loading="lazy" />}
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm sm:text-base font-bold" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.title || t.name}</p>
                                  {t.artist && <p className="text-xs sm:text-sm" style={{ color: "rgba(255,255,255,0.6)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.artist}</p>}
                                  {t.genres && <p className="text-[10px] mt-0.5" style={{ color: "var(--accent)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.genres.join(" · ")}</p>}
                                </div>
                                {/* Action buttons */}
                                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                                  <button onClick={(e) => { e.stopPropagation(); playTrack({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist, artwork: t.image || t.artwork }); }}
                                    className="px-2 sm:px-2.5 py-1 rounded-md text-xs font-bold transition-all hover:scale-105"
                                    style={{ background: "rgba(168,85,247,0.1)", color: "var(--accent)", border: "1px solid rgba(168,85,247,0.2)" }}>
                                    <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" className="sm:hidden"><polygon points="8,5 19,12 8,19"/></svg>
                                    <span className="hidden sm:inline">Play</span>
                                  </button>
                                  <button onClick={(e) => { e.stopPropagation(); addToQueue({ title: t.title || t.name, artist: t.artist, artwork: t.image || t.artwork, source: "user" }); }}
                                    className="px-2 sm:px-2.5 py-1 rounded-md text-xs font-bold transition-all hover:scale-105 hidden sm:block"
                                    style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.7)", border: "1px solid rgba(255,255,255,0.1)" }}>+ Queue</button>
                                  <button onClick={(e) => { e.stopPropagation(); toggleLikeTrack({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist, artwork: t.image || t.artwork }); }}
                                    className="text-base sm:text-lg transition-all hover:scale-110">
                                    {isLikedTrack({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist }) ? <svg width="16" height="16" viewBox="0 0 24 24" fill="#f472b6" stroke="#f472b6" strokeWidth="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg> : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>}
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Contextual follow-ups */}
                        {results.results && results.results.length > 0 && (() => {
                          const artists = [...new Set(results.results.slice(0, 5).map((t: any) => t.artist).filter(Boolean))];
                          const genres = [...new Set(results.results.flatMap((t: any) => t.genres || []).slice(0, 3))];
                          const mainArtist = artists[0] || "";
                          const secondArtist = artists[1] || "";
                          const topTrack = results.results[0]?.title || results.results[0]?.name || "";
                          const followUps = [
                            mainArtist && secondArtist ? `Compare ${mainArtist} vs. ${secondArtist}` : null,
                            mainArtist ? `More like ${mainArtist}` : null,
                            topTrack && mainArtist ? `Songs similar to ${topTrack}` : null,
                            mainArtist ? `${mainArtist}'s best deep cuts` : null,
                            genres[0] ? `Underground ${genres[0]} artists` : null,
                            mainArtist ? `Artists who influenced ${mainArtist}` : null,
                          ].filter(Boolean).slice(0, 3);
                          return followUps.length > 0 ? (
                            <div className="mt-4 pt-4 animate-in fade-in duration-700" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                              <p className="text-xs font-bold mb-2" style={{ color: "rgba(255,255,255,0.4)" }}>KEEP EXPLORING</p>
                              <div className="flex flex-wrap gap-2">
                                {followUps.map((q) => (
                                  <button key={q} onClick={() => { setQuery(q!); runSearch(q!); }}
                                    className="px-3 py-2 rounded-xl text-sm font-bold transition-all hover:scale-[1.02]"
                                    style={{ background: "rgba(168,85,247,0.08)", border: "1px solid rgba(168,85,247,0.2)", color: "rgba(255,255,255,0.8)" }}>
                                    {q} &rarr;
                                  </button>
                                ))}
                              </div>
                            </div>
                          ) : null;
                        })()}

                        {/* Lyrics */}
                        {lyrics && (results?.track?.title) && (
                          <div className="mt-4 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                            <h4 className="text-sm font-bold mb-2 flex items-center gap-2"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg> Lyrics</h4>
                            {lyrics.loading ? (
                              <p className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>Loading lyrics...</p>
                            ) : lyrics.text ? (
                              <pre className="text-xs leading-relaxed whitespace-pre-wrap max-h-[200px] overflow-y-auto pr-2" style={{ color: "rgba(255,255,255,0.65)", fontFamily: "inherit", scrollbarWidth: "thin" }}>{lyrics.text}</pre>
                            ) : (
                              <p className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>Lyrics not available for this track.</p>
                            )}
                          </div>
                        )}

                        {/* Concert alerts */}
                        {concerts && concerts.length > 0 && (
                          <div className="mt-4 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                            <h4 className="text-sm font-bold mb-2 flex items-center gap-2"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 3v4"/><path d="M8 3v4"/><line x1="2" y1="11" x2="22" y2="11"/></svg> Upcoming Shows</h4>
                            <div className="space-y-1.5">
                              {concerts.slice(0, 5).map((ev: any, i: number) => (
                                <a key={i} href={ev.url} target="_blank" rel="noopener noreferrer"
                                  className="flex items-center justify-between p-2 rounded-lg text-xs transition-all hover:brightness-110"
                                  style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
                                  <div>
                                    <span className="font-bold">{ev.date}</span>
                                    <span className="mx-1.5" style={{ color: "rgba(255,255,255,0.3)" }}>·</span>
                                    <span style={{ color: "rgba(255,255,255,0.6)" }}>{ev.venue}</span>
                                  </div>
                                  <span style={{ color: "rgba(255,255,255,0.5)" }}>{ev.city}, {ev.region}</span>
                                </a>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Why this recommendation badges */}
                                              </div>
                    </div>
                  )}

                  {/* Spotify track/artist list results (search/list contexts only) */}
                  {spotifyResults.length > 0 && !results?.sections && !results?.analysis_loading && (
                    <SearchResultsList
                      results={results}
                      spotifyResults={spotifyResults}
                      query={query}
                      searchMode={searchMode}
                      resultPage={resultPage}
                      resultsPerPage={RESULTS_PER_PAGE}
                      shuffleMode={shuffleMode}
                      albumHistory={albumHistory}
                      albumAnalysis={albumAnalysis}
                      albumAnalysisLoading={albumAnalysisLoading}
                      albumTrackMenu={albumTrackMenu}
                      savedTracks={savedTracks}
                      savingTrack={savingTrack}
                      trackMenu={trackMenu}
                      audioFeatures={audioFeatures}
                      previewFallbacks={previewFallbacks}
                      isLikedTrack={isLikedTrack}
                      isLikedAlbum={isLikedAlbum}
                      filteredTracks={rankAndExplain(applySmartFilters(shuffleMode ? [...spotifyResults].sort(() => Math.random() - 0.5) : spotifyResults).filter((t:any)=>{ const ex=parseQueryControls(query); const artist=String(t?.artists?.[0]?.name||t?.artist||"").toLowerCase(); const genres=String((t?.artists?.[0]?.genres||[]).join(" ")).toLowerCase(); return !ex.artists.some((a:string)=>artist.includes(a.toLowerCase())) && !ex.genres.some((g:string)=>genres.includes(g.toLowerCase())); }), query)}
                      onPlayTrack={playTrack}
                      onOpenTrackAnalysis={openTrackAnalysis}
                      onOpenArtistProfile={openArtistProfile}
                      onHandleSaveTrack={handleSaveTrack}
                      onToggleLikeTrack={toggleLikeTrack}
                      onToggleLikeAlbum={toggleLikeAlbum}
                      onAddToQueue={addToQueue}
                      onOpenPlaylistPickerForTrack={openPlaylistPickerForTrack}
                      onRunSearch={runSearch}
                      onSetTrackMenu={setTrackMenu}
                      onSetAlbumTrackMenu={setAlbumTrackMenu}
                      onSetShuffleMode={setShuffleMode}
                      onSetAlbumHistory={setAlbumHistory}
                      onSetResultPage={setResultPage}
                      onAnalyzeOpenAlbum={analyzeOpenAlbum}
                      onLoadMoreTracks={loadMoreTracks}
                      loadingMore={loadingMoreTracks}
                      routerPush={(url) => router.push(url)}
                    />
                  )}

                  {!results && !artistProfile && spotifyResults.length === 0 && (
                    <div className="text-center py-12">
                      <div className="mb-3 opacity-30"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg></div>
                      <p className="text-sm font-bold mb-1">No results found</p>
                      <p className="text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>Try a different query or check your spelling</p>
                    </div>
                  )}
                </div>
              )}
            
            </div>

            {/* ===== RIGHT RAIL: intelligence panel (collapsible) ===== */}
            <aside className="search-right-rail rounded-2xl flex flex-col overflow-hidden intel-rail-live transition-all duration-300"
              style={{ background: "rgba(12,10,24,0.85)", border: "1px solid rgba(255,255,255,0.12)", backdropFilter: "blur(16px)", boxShadow: "0 8px 32px rgba(0,0,0,0.4)", maxHeight: "calc(100vh - 100px)", position: "sticky", top: "90px" }}>
              <button onClick={() => setAnalyticsOpen(!analyticsOpen)}
                className="flex items-center gap-2 px-3 py-3 text-sm font-bold w-full shrink-0"
                style={{ borderBottom: "1px solid rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.8)" }}>
                {analyticsOpen && <span className="intel-live-dot"></span>}
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
                {analyticsOpen && <span className="flex-1 text-left text-base font-extrabold tracking-wide">Intelligent Analytics</span>}
                <span style={{ fontSize: "12px", color: "rgba(255,255,255,0.4)" }}>{analyticsOpen ? String.fromCharCode(9654) : String.fromCharCode(9664)}</span>
              </button>
              {analyticsOpen ? (<div className="p-3.5 flex-1 flex flex-col gap-3 overflow-y-auto pretty-horizontal-scroll" style={{ scrollbarWidth: "thin" }}>

              {/* Breakout Detector — real momentum data */}
              <div className="rounded-xl p-3" style={{ background: "rgba(245,158,11,0.05)", border: "1px solid rgba(245,158,11,0.12)" }}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold flex items-center gap-1" style={{ color: "#f59e0b" }}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg> Breakout Detector</span>
                  <button onClick={loadBreakouts} disabled={breakoutLoading}
                    className="text-[10px] px-2 py-0.5 rounded-full font-bold transition-all"
                    style={{ background: "rgba(245,158,11,0.15)", color: "#f59e0b" }}>
                    {breakoutLoading ? "Scanning..." : "Scan"}</button>
                </div>
                {breakoutArtists?.breakout_artists?.slice(0, 8).map((a: any, i: number) => {
                  const score = a.momentum_score ?? a.breakout_probability ?? 0;
                  const growth = a.popularity_delta_7d || a.follower_delta_7d || 0;
                  return (
                  <div key={i} className="flex items-center gap-2 py-1.5 cursor-pointer hover:brightness-125 transition-all" onClick={() => runSearch(a.name)}
                    style={{ borderTop: i ? "1px solid rgba(255,255,255,0.04)" : "none" }}>
                    {a.image && <img src={a.image} alt="" className="w-7 h-7 rounded-full" loading="lazy" />}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold truncate">{a.name}</p>
                      <p className="text-[9px] truncate" style={{ color: "rgba(255,255,255,0.3)" }}>
                        {a.followers?.toLocaleString()} followers
                        {a.genres?.length > 0 && <span> · {a.genres[0]}</span>}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-sm font-black" style={{ color: score > 60 ? "#22c55e" : score > 30 ? "#f59e0b" : "rgba(255,255,255,0.5)" }}>{Math.round(score)}</span>
                      {growth > 0 && <p className="text-[8px] font-bold" style={{ color: "#22c55e" }}>+{growth}</p>}
                    </div>
                  </div>
                );})}
                {!breakoutArtists && <p className="text-[10px]" style={{ color: "rgba(255,255,255,0.3)" }}>Scan to find artists about to blow up</p>}
                {breakoutArtists?.source === "stored" && (
                  <button onClick={async () => { setBreakoutLoading(true); try { const scan = await api.breakoutScan(); if (scan?.artists?.length) setBreakoutArtists({ breakout_artists: scan.artists, source: "live_scan" }); } catch {} setBreakoutLoading(false); }}
                    className="w-full text-[9px] mt-2 py-1 rounded text-center font-bold"
                    style={{ color: "rgba(245,158,11,0.5)", background: "rgba(245,158,11,0.05)" }}>
                    Refresh with live scan
                  </button>
                )}
              </div>


              {/* Query-aware header when results exist */}
              {hasResults && results ? (
                <div className="space-y-3">
                  <div>
                  {tasteDNA && (
                    <div className="rounded-2xl p-4 mb-3" style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.08), rgba(59,130,246,0.05))", border: "1px solid rgba(168,85,247,0.2)" }}>
                      <div className="text-sm font-bold mb-2 flex items-center gap-2">
                        <div className="w-5 h-5 rounded-full flex items-center justify-center" style={{ background: "rgba(168,85,247,0.2)" }}>
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="2.5"><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2"/><path d="M12 8v8"/><path d="M8 12h8"/></svg>
                        </div>
                        Your Taste DNA
                      </div>
                      <div className="flex rounded-full overflow-hidden h-2.5 mb-2" style={{ background: "rgba(255,255,255,0.06)" }}>
                        {tasteDNA.topGenres.slice(0, 5).map((g: string, i: number) => {
                          const colors = ["#a855f7", "#22c55e", "#3b82f6", "#f59e0b", "#ef4444"];
                          return <div key={g} className="h-full" style={{ width: `${Math.max(10, 100 / Math.min(5, tasteDNA.topGenres.length))}%`, background: colors[i], opacity: 0.8 }} />;
                        })}
                      </div>
                      <div className="flex flex-wrap gap-1 mb-2">
                        {tasteDNA.topGenres.slice(0, 5).map((g: string, i: number) => {
                          const colors = ["#a855f7", "#22c55e", "#3b82f6", "#f59e0b", "#ef4444"];
                          return <span key={g} className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full" style={{ background: `${colors[i]}18`, color: colors[i] }}>{g}</span>;
                        })}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-center">
                        <div className="rounded-lg p-1.5" style={{ background: "rgba(255,255,255,0.03)" }}>
                          <div className="text-sm font-black" style={{ color: "#a855f7" }}>{tasteDNA.avgPop}</div>
                          <div className="text-[9px]" style={{ color: "rgba(255,255,255,0.4)" }}>Avg Pop</div>
                        </div>
                        <div className="rounded-lg p-1.5" style={{ background: "rgba(255,255,255,0.03)" }}>
                          <div className="text-sm font-black" style={{ color: "#f59e0b" }}>{Math.round(tasteDNA.explicitRatio * 100)}%</div>
                          <div className="text-[9px]" style={{ color: "rgba(255,255,255,0.4)" }}>Explicit</div>
                        </div>
                        <div className="rounded-lg p-1.5" style={{ background: "rgba(255,255,255,0.03)" }}>
                          <div className="text-sm font-black" style={{ color: "#22c55e" }}>{tasteDNA.topDecade || `${tasteDNA.artistCount}`}</div>
                          <div className="text-[9px]" style={{ color: "rgba(255,255,255,0.4)" }}>{tasteDNA.topDecade ? "Era" : "Artists"}</div>
                        </div>
                      </div>
                    </div>
                  )}
                  </div>
                  <h3 className="text-xl font-bold px-1">Query Analysis</h3>
                  <div className="rounded-xl p-3 flex items-center gap-3" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                    <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ background: "rgba(168,85,247,0.15)", border: "1px solid rgba(168,85,247,0.3)" }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                    </div>
                    <div>
                      <div className="text-xs" style={{ color: "rgba(255,255,255,0.45)" }}>Detected Intent</div>
                      <div className="text-sm font-bold" style={{ color: "var(--accent)" }}>{(results.intent || "general").replace(/_/g, " ").toUpperCase()}</div>
                    </div>
                  </div>
                  <div className="rounded-xl p-4 flex items-center gap-4" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                    <div className="relative w-16 h-16 shrink-0">
                      <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
                        <circle cx="18" cy="18" r="15.9" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3"/>
                        <circle cx="18" cy="18" r="15.9" fill="none" stroke="url(#confGrad)" strokeWidth="3" strokeLinecap="round"
                          strokeDasharray={`${(results.confidence || 94)} 100`}
                          style={{ transition: "stroke-dasharray 1.2s ease-out" }}/>
                        <defs><linearGradient id="confGrad"><stop offset="0%" stopColor="#a855f7"/><stop offset="100%" stopColor="#22c55e"/></linearGradient></defs>
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center text-sm font-black">{results.confidence || 94}%</div>
                    </div>
                    <div>
                      <div className="text-xs" style={{ color: "rgba(255,255,255,0.45)" }}>Confidence</div>
                      <div className="text-sm font-bold" style={{ color: "var(--accent)" }}>{(results.confidence || 94) > 80 ? "High Confidence" : (results.confidence || 94) > 50 ? "Moderate" : "Low Confidence"}</div>
                    </div>
                  </div>
                  {results.sources && results.sources.length > 0 && (
                    <div className="rounded-xl p-3" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                      <div className="text-xs mb-1.5" style={{ color: "rgba(255,255,255,0.45)" }}>Providers Used</div>
                      <div className="flex gap-1.5 flex-wrap">
                        {results.sources.map((src: string, i: number) => (
                          <span key={i} className="px-2 py-0.5 rounded-full text-sm font-bold"
                            style={{
                              background: src.toLowerCase() === "spotify" ? "rgba(30,215,96,0.12)" : src.toLowerCase() === "deezer" ? "rgba(255,87,34,0.12)" : "rgba(168,85,247,0.12)",
                              color: src.toLowerCase() === "spotify" ? "#1ed760" : src.toLowerCase() === "deezer" ? "#ff5722" : "var(--accent)",
                            }}>{src}</span>
                        ))}
                      </div>
                    </div>
                  )}
                  {results.provider_status && (
                    <div className="rounded-xl p-3" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                      <div className="text-xs mb-1.5" style={{ color: "rgba(255,255,255,0.45)" }}>Provider Latency</div>
                      {Object.entries(results.provider_status || {}).map(([k, v]: any) => (
                        <div key={k} className="flex justify-between text-xs mb-0.5">
                          <span style={{ color: "rgba(255,255,255,0.6)" }}>{k}</span>
                          <span className="font-bold">{v.latency_ms ? `${v.latency_ms}ms` : v.status || "—"}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {results.request_id && (
                    <div className="text-[10px] px-1" style={{ color: "rgba(255,255,255,0.3)" }}>ID: {results.request_id}</div>
                  )}
                </div>
              ) : (
                /* Default: discovery signals */
                <>
                                    {/* Taste DNA Card */}
                  {tasteDNA && (
                    <div className="rounded-2xl p-4 mb-1" style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.08), rgba(59,130,246,0.05))", border: "1px solid rgba(168,85,247,0.2)" }}>
                      <div className="text-sm font-bold mb-3 flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full flex items-center justify-center" style={{ background: "rgba(168,85,247,0.2)" }}>
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="2.5"><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2"/><path d="M12 8v8"/><path d="M8 12h8"/></svg>
                        </div>
                        Your Taste DNA
                      </div>
                      {/* Genre segments */}
                      <div className="flex rounded-full overflow-hidden h-3 mb-3" style={{ background: "rgba(255,255,255,0.06)" }}>
                        {tasteDNA.topGenres.slice(0, 5).map((g: string, i: number) => {
                          const colors = ["#a855f7", "#22c55e", "#3b82f6", "#f59e0b", "#ef4444"];
                          const width = Math.max(10, 100 / Math.min(5, tasteDNA.topGenres.length));
                          return <div key={g} className="h-full transition-all duration-1000" style={{ width: `${width}%`, background: colors[i], transitionDelay: `${i * 0.15}s`, opacity: 0.8 }} />;
                        })}
                      </div>
                      <div className="flex flex-wrap gap-1.5 mb-3">
                        {tasteDNA.topGenres.slice(0, 5).map((g: string, i: number) => {
                          const colors = ["#a855f7", "#22c55e", "#3b82f6", "#f59e0b", "#ef4444"];
                          return <span key={g} className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ background: `${colors[i]}18`, color: colors[i], border: `1px solid ${colors[i]}30` }}>{g}</span>;
                        })}
                      </div>
                      {/* Stats row */}
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-lg p-2" style={{ background: "rgba(255,255,255,0.03)" }}>
                          <div className="text-lg font-black" style={{ color: "#a855f7" }}>{tasteDNA.avgPop}</div>
                          <div className="text-[10px]" style={{ color: "rgba(255,255,255,0.4)" }}>Avg Pop</div>
                        </div>
                        <div className="rounded-lg p-2" style={{ background: "rgba(255,255,255,0.03)" }}>
                          <div className="text-lg font-black" style={{ color: "#f59e0b" }}>{Math.round(tasteDNA.explicitRatio * 100)}%</div>
                          <div className="text-[10px]" style={{ color: "rgba(255,255,255,0.4)" }}>Explicit</div>
                        </div>
                        <div className="rounded-lg p-2" style={{ background: "rgba(255,255,255,0.03)" }}>
                          <div className="text-lg font-black" style={{ color: "#22c55e" }}>{tasteDNA.topDecade || `${tasteDNA.artistCount}`}</div>
                          <div className="text-[10px]" style={{ color: "rgba(255,255,255,0.4)" }}>{tasteDNA.topDecade ? "Era" : "Artists"}</div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Compact Labs link */}
                  <a href="/labs" className="w-full flex items-center gap-3 p-4 rounded-2xl transition-all hover:scale-[1.01] hover:brightness-110 group"
                    style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.06), rgba(59,130,246,0.04))", border: "1px solid rgba(168,85,247,0.15)" }}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="rgba(168,85,247,0.8)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3h6"/><path d="M10 9V3"/><path d="M14 9V3"/><path d="m10 9 -3.5 8.5c-.7 1.7.5 3.5 2.3 3.5h6.4c1.8 0 3-1.8 2.3-3.5L14 9"/></svg>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold">Music Intelligence Labs</div>
                      <div className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>6 experimental tools · Beta</div>
                    </div>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2"><path d="M9 18l6-6-6-6"/></svg>
                  </a>


                </>
              )}
              </div>) : null}
            </aside>
          </div>
        </div>
      </div>
    
</div>
  );
}


export default function SearchPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--bg)" }}>
        <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <SearchPageInner />
    </Suspense>
  );
}











