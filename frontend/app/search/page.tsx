"use client";

import { useEffect, useState, useRef, Suspense } from "react";
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
import { playInMiniPlayer, addToQueue, playTrackAndQueueSimilar, playAlbumAndQueue, QueueItem } from "@/components/MiniPlayer";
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
      <div className="animate-fade-up p-6">
        {ld ? (
          <div>
            <div className="flex items-center gap-4 mb-6">
              {ld.thumbnail && <img src={ld.thumbnail} alt="" className="w-20 h-20 rounded-xl object-cover" loading="lazy" />}
              <div>
                <h2 className="text-3xl font-bold">{ld.title}</h2>
                <p className="text-lg" style={{ color: "rgba(255,255,255,0.6)" }}>{ld.artist}</p>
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
    return (
      <div className="animate-fade-up p-6">
        <h2 className="text-3xl font-bold mb-1">{(results.mood_label || "Chill").charAt(0).toUpperCase() + (results.mood_label || "chill").slice(1)} Playlist</h2>
        <p className="text-sm mb-6" style={{ color: "rgba(255,255,255,0.5)" }}>{tracks.length} tracks generated for your mood</p>
        <div className="space-y-2">
          {tracks.map((t: any, i: number) => (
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

function AnalysisView({ results, onPlay }: { results: any; onPlay?: (track: any) => void }) {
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

  // Generate AI insight summary
  const generateSummary = () => {
    const energy = features.energy ? Math.round(features.energy * 100) : null;
    const valence = features.valence ? Math.round(features.valence * 100) : null;
    const bpm = features.bpm ? Math.round(features.bpm) : null;
    const key = features.key || null;
    const dance = features.danceability ? Math.round(features.danceability * 100) : null;

    const energyWord = energy ? (energy > 70 ? "high-energy" : energy > 40 ? "moderate-energy" : "low-energy") : "";
    const moodWord = valence ? (valence > 60 ? "uplifting" : valence > 35 ? "neutral" : "dark, moody") : "";
    const danceWord = dance ? (dance > 70 ? "highly danceable" : dance > 40 ? "moderately groovy" : "subdued rhythm") : "";

    let summary = `"${track.title}" by ${track.artist} is a ${energyWord}${moodWord ? `, ${moodWord}` : ""} track`;
    if (bpm) summary += ` clocking in at ${bpm} BPM`;
    if (key) summary += ` in the key of ${key}`;
    summary += `.`;
    if (danceWord) summary += ` The beat carries a ${danceWord} feel`;
    if (energy && energy > 65) summary += ` with strong rhythmic intensity`;
    summary += `.`;
    if (track.popularity) {
      summary += ` With a popularity score of ${track.popularity}/100 on Spotify, this track ${track.popularity > 70 ? "is a major hit" : track.popularity > 40 ? "has solid traction" : "is more of a deep cut"}.`;
    }
    return summary;
  };

  // Metric card component
  const MetricCard = ({ label, value, sub, color }: { label: string; value: string | number; sub?: string; color?: string }) => (
    <div className="text-center p-5 metric-card-pop relative overflow-hidden group" style={{
      background: "linear-gradient(135deg, rgba(18,18,22,0.95), rgba(168,85,247,0.03))",
      border: "1px solid rgba(255,255,255,0.08)",
      borderRadius: "16px",
    }}>
      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity" style={{ background: "radial-gradient(circle at center, rgba(168,85,247,0.08), transparent 70%)" }} />
      <p className="text-4xl font-bold relative z-10 metric-value-count" style={{ color: color || "white" }}>{value}</p>
      <p className="text-sm font-bold mt-2 relative z-10" style={{ color: "rgba(255,255,255,0.55)" }}>{label}</p>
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
      <div className="flex items-center gap-6 mb-6 p-6 relative overflow-hidden" style={{
        background: `linear-gradient(135deg, rgba(18,18,22,0.97), ${artTint})`,
        border: "1px solid rgba(168,85,247,0.15)",
        borderRadius: "20px",
      }}>
        {/* Ambient glow from artwork */}
        {track.artwork_url && <div className="absolute inset-0 opacity-20" style={{ background: `url(${track.artwork_url}) center/cover`, filter: "blur(60px) saturate(1.5)" }} />}
        <div className="relative z-10 flex items-center gap-6 w-full">
        <div className="relative group shrink-0">
          {track.artwork_url && (
            <img src={track.artwork_url} alt="" className="w-36 h-36 rounded-2xl object-cover" style={{ border: "2px solid var(--card-border)" }} loading="lazy" />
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
          <h2 className="text-5xl font-bold tracking-tight">{track.title}</h2>
          <p className="text-2xl font-semibold mt-1" style={{ color: "rgba(255,255,255,0.55)" }}>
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
          <div className="flex items-center gap-4 mt-2">
            {track.album && <span className="text-xs font-bold px-3 py-1 rounded-full" style={{ background: "rgba(20,20,25,0.98)", color: "rgba(255,255,255,0.55)" }}>{track.album}</span>}
            {track.duration_ms && <span className="text-xs font-bold" style={{ color: "rgba(255,255,255,0.55)" }}>{formatDuration(track.duration_ms)}</span>}
            {track.popularity && <span className="text-xs font-bold px-3 py-1 rounded-full" style={{ background: "rgba(168,85,247,0.1)", color: "var(--accent)" }}>Popularity: {track.popularity}</span>}
          </div>
          {onPlay && (
            <button onClick={() => onPlay({ id: track.spotify_id || track.id, title: track.title, artist: track.artist, artwork: track.artwork_url, preview_url: track.preview_url })}
              className="mt-4 flex items-center gap-3 px-6 py-3 rounded-xl font-bold text-base transition-all hover:scale-[1.03]"
              style={{ background: "linear-gradient(135deg, #a855f7, #7c3aed)", color: "white", boxShadow: "0 4px 20px rgba(168,85,247,0.35)" }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><polygon points="8,5 19,12 8,19"/></svg>
              Play
            </button>
          )}
        </div>
        </div>{/* end relative z-10 */}
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-2 mb-6 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className="px-7 py-3.5 text-base font-bold rounded-xl transition-all duration-200 whitespace-nowrap"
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

const SUGGESTION_POOL = [
  "Underground only", "Radio-safe", "Gym mode", "Late-night mellow",
  "Find underground rap artists", "Analyze Headlines by Drake",
  "Compare Drake and Travis Scott", "Show me my listening trends",
  "What BPM is XO Tour Llif3?", "Who are my most played artists?",
  "Find songs similar to Sicko Mode", "What key is Blinding Lights in?",
  "Show me rage rap tracks", "Am I a night owl listener?",
  "Analyze Take Care by Drake", "What's trending in hip-hop?",
  "Find chill lo-fi beats", "Compare The Weeknd and Frank Ocean",
  "What mood is my top playlist?", "Show artists under 10K followers",
  "What energy level do I prefer?", "Find songs with 808s",
  "Who sounds like Destroy Lonely?", "What's my explicit content ratio?",
  "Analyze New Religion by SoFaygo", "Show me melodic rap gems",
  "Compare Lil Uzi and Playboi Carti", "What's my top genre?",
  "Find me a sad playlist", "Show me feel-good anthems",
  "Roast my music taste", "Who blew up this month?",
  "Find indie gems under 5K plays", "What tempo do I vibe with?",
  "Analyze Nights by Frank Ocean", "Compare Kanye and Kid Cudi",
  "Show me Y2K R&B deep cuts", "Find workout bangers",
  "What genre am I sleeping on?", "Analyze HUMBLE by Kendrick",
  "Find songs like Ivy by Frank Ocean", "Show me UK drill artists",
  "Compare SZA and Summer Walker", "Find jazzy hip-hop beats",
  "What's my most replayed song?", "Show me 90s hip-hop classics",
  "Find ambient study music", "Analyze Money Trees by Kendrick",
  "Who sounds like Baby Keem?", "Find me road trip songs",
  "Compare Doja Cat and Megan Thee Stallion", "Show me Afrobeats hits",
  "Find songs in A minor", "What's my listening personality?",
  "Show me breakup anthems", "Find phonk tracks",
  "Analyze Starboy by The Weeknd", "Compare J. Cole and Drake",
  "Find songs like Redbone", "Show me bedroom pop artists",
  "What decade defines my taste?", "Find songs over 150 BPM",
  "Show me hyperpop artists", "Analyze Runaway by Kanye",
  "Find me cooking playlist vibes", "Compare Tyler and Earl Sweatshirt",
  "Show me Latin trap artists", "Find dreamy shoegaze tracks",
  "What's my energy profile?", "Find Detroit rap artists",
  "Show me neo-soul gems", "Analyze Pink + White by Frank Ocean",
];
function pickRandomSuggestions(pool: string[], count: number, exclude: string[] = []): string[] {
  const available = pool.filter(s => !exclude.includes(s));
  const picked: string[] = [];
  const copy = [...available];
  for (let i = 0; i < Math.min(count, copy.length); i++) {
    const idx = Math.floor(Math.random() * copy.length);
    picked.push(copy.splice(idx, 1)[0]);
  }
  return picked;
}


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
    <h1 className="text-4xl lg:text-5xl font-extrabold tracking-tight transition-all duration-500"
      style={{ minHeight: "3.5rem", opacity: fading ? 0 : 1, transform: fading ? "translateY(8px)" : "translateY(0)", filter: "drop-shadow(0 2px 20px rgba(168,85,247,0.3))" }}>
      <span className="hero-shimmer-text">{phrases[phraseIdx]}</span>
    </h1>
  );
};

function SearchPageInner() {
  // === NEW FEATURE STATES ===
  const [audioIdFile, setAudioIdFile] = useState<File | null>(null);
  const [audioIdResult, setAudioIdResult] = useState<any>(null);
  const [audioIdLoading, setAudioIdLoading] = useState(false);
  const audioIdRef = useRef<HTMLInputElement>(null);
  const [breakoutArtists, setBreakoutArtists] = useState<any>(null);
  const [breakoutLoading, setBreakoutLoading] = useState(false);
  const [moodRecs, setMoodRecs] = useState<any>(null);
  const [moodLoading, setMoodLoading] = useState(false);
  const [crossTrending, setCrossTrending] = useState<any>(null);
  const [crossTrendingLoading, setCrossTrendingLoading] = useState(false);
  const [lyricsResult, setLyricsResult] = useState<any>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [samplesResult, setSamplesResult] = useState<any>(null);
  const [samplesLoading, setSamplesLoading] = useState(false);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any>(null);
  const [spotifyResults, setSpotifyResults] = useState<any[]>([]);
  const [profileResults, setProfileResults] = useState<any[]>([]);
  const [playlistResults, setPlaylistResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [searchMode, setSearchMode] = useState<"auto" | "ask" | "tracks" | "artists" | "profiles" | "playlists" | "discover">("auto");
  const [discoverySignals, setDiscoverySignals] = useState<any>(null);
  const [tasteDNA, setTasteDNA] = useState<any>(null);
  const [djMode, setDjMode] = useState(false);
  const [djVibe, setDjVibe] = useState("");
  const [djBuilding, setDjBuilding] = useState(false);


  const [showMusicMap, setShowMusicMap] = useState(false);
  const [socialTrending, setSocialTrending] = useState<any[]>([]);
  const [artistOrigins, setArtistOrigins] = useState<any[]>([]);
  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [typeahead, setTypeahead] = useState<string[]>([]);
  const [showTypeahead, setShowTypeahead] = useState(false);
  const [relatedQueries, setRelatedQueries] = useState<string[]>([]);
  const [smartFilters, setSmartFilters] = useState<{ bpm?: string; energy?: string; key?: string; decade?: string }>({});
  const [playlistBuilderOpen, setPlaylistBuilderOpen] = useState(false);
  const [playlistQueue, setPlaylistQueue] = useState<any[]>([]);
  const [queueIndex, setQueueIndex] = useState(0);
  const [queueAutoplay, setQueueAutoplay] = useState(false);
  const [vaultPlaylists, setVaultPlaylists] = useState<any[]>([]);
  const [createPlaylistOpen, setCreatePlaylistOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [newPlaylistPublic, setNewPlaylistPublic] = useState(false);
  const [playlistSearch, setPlaylistSearch] = useState("");
  const [playlistSort, setPlaylistSort] = useState<"recent"|"az"|"tracks">("recent");
  const [expandedPlaylistId, setExpandedPlaylistId] = useState<string|null>(null);
  const [expandedPlaylistTracks, setExpandedPlaylistTracks] = useState<any[]>([]);
  const [playlistPins, setPlaylistPins] = useState<number[]>([]);
  const [dragOverPlaylistId, setDragOverPlaylistId] = useState<number | null>(null);
  const [telemetryOpen, setTelemetryOpen] = useState(false);
  const [telemetryStats, setTelemetryStats] = useState<{ topQueries: Array<{q:string,count:number}>, topErrors: Array<{msg:string,count:number}> }>({ topQueries: [], topErrors: [] });
  const [hoverPreviewId, setHoverPreviewId] = useState<string | null>(null);
  const hoverPreviewTimerRef = useRef<any>(null);
  const [pinnedQueries, setPinnedQueries] = useState<string[]>(() => {
    if (typeof window !== "undefined") {
      try { return JSON.parse(localStorage.getItem("pinnedQueries") || "[]"); } catch { return []; }
    }
    return [];
  });
  const [playingPreview, setPlayingPreview] = useState<string | null>(null);
  const [compareSelection, setCompareSelection] = useState<string[]>([]);
  const [savingTrack, setSavingTrack] = useState<string | null>(null);
  const [savedTracks, setSavedTracks] = useState<Set<string>>(new Set());
  const [creatingPlaylist, setCreatingPlaylist] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentTrack, setCurrentTrack] = useState<{ id: string; title: string; artist: string; artwork: string; previewUrl: string; duration: number } | null>(null);
  const [playerProgress, setPlayerProgress] = useState(0);
  const [playerVolume, setPlayerVolume] = useState(0.5);
  const [isPlaying, setIsPlaying] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [audioFeatures, setAudioFeatures] = useState<Record<string, any>>({});
  const [previewFallbacks, setPreviewFallbacks] = useState<Record<string, { deezerPreview?: string; deezerLink?: string; soundcloudLink?: string }>>({});
  const [lyrics, setLyrics] = useState<{ text: string; loading: boolean } | null>(null);
  const [concerts, setConcerts] = useState<any[] | null>(null);
  const [nearbyVenues, setNearbyVenues] = useState<any[] | null>(null);
  const [resultPage, setResultPage] = useState(1);
  const [dailyAlbums, setDailyAlbums] = useState<any[]>([]);
  const [albumHistory, setAlbumHistory] = useState<string[]>([]);
  const [shuffleMode, setShuffleMode] = useState(false);
  const [albumTrackMenu, setAlbumTrackMenu] = useState<string | null>(null);
  const [trackMenu, setTrackMenu] = useState<string | null>(null);
  const [dailyArtists, setDailyArtists] = useState<any[]>([]);
  const [trySomethingNew, setTrySomethingNew] = useState<any[]>([]);
  const [youtubePreviews, setYoutubePreviews] = useState<any[]>([]);
  const [youtubeNowPlaying, setYoutubeNowPlaying] = useState<any | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(true);
  const [analyticsOpen, setAnalyticsOpen] = useState(true);
  const [artistProfile, setArtistProfile] = useState<any>(null);
  const [artistProfileLoading, setArtistProfileLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingStatus, setRecordingStatus] = useState("");
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [scanStage, setScanStage] = useState<"idle"|"listening"|"analyzing"|"matched"|"error">("idle");
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const scanCancelledRef = useRef(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const albumRailRef = useRef<HTMLDivElement>(null);
  const artistRailRef = useRef<HTMLDivElement>(null);
  const tryNewRailRef = useRef<HTMLDivElement>(null);
  const RESULTS_PER_PAGE = 20;
  const [dailyRecs, setDailyRecs] = useState<any[]>([]);
  const recRailRef = useRef<HTMLDivElement>(null);
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const [activeSuggestions, setActiveSuggestions] = useState<string[]>(SUGGESTION_POOL.slice(0, 6));
  const [chipFade, setChipFade] = useState(true);
  const [similarCarouselIndex, setSimilarCarouselIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const similarRailRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const searchParams = useSearchParams();

  useEffect(() => {
    const q = query.trim();
    if (!focused || q.length < 2) { setTypeahead([]); return; }
    // instant local suggestions first
    const local = [...(searchHistory || []), ...(dailyArtists || []).map((a: any) => a?.name).filter(Boolean)]
      .filter((x: any) => String(x).toLowerCase().includes(q.toLowerCase()))
      .slice(0, 5);
    if (local.length) setTypeahead(local as string[]);

    const t = setTimeout(async () => {
      try {
        const [tr, ar] = await Promise.all([
          api.spotifySearch(q, "track", 4).catch(() => null),
          api.spotifySearch(q, "artist", 3).catch(() => null),
        ]);
        const sug: string[] = [];
        ((tr?.tracks?.items || []) as any[]).forEach((t: any) => {
          const a = t?.artists?.[0]?.name || "";
          if (t?.name) sug.push(a ? `${t.name} by ${a}` : t.name);
        });
        ((ar?.artists?.items || []) as any[]).forEach((a: any) => {
          if (a?.name) sug.push(a.name);
        });
        const out: string[] = [];
        const seen = new Set<string>();
        for (const x of sug) { const k = x.toLowerCase(); if (!seen.has(k)) { seen.add(k); out.push(x); } }
        setTypeahead(out.slice(0, 7));
      } catch {
        setTypeahead([]);
      }
    }, 90);
    return () => clearTimeout(t);
  }, [query, focused]);

  useEffect(() => {
    if (!api.getToken()) { router.push("/login?redirect=/search"); return; }
    const q = searchParams.get("q");
    if (q) {
      runSearch(q);
    }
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
        // Shuffle and pick 12 for variety on each load
        const allTracks = topTracksData?.tracks || [];
        const shuffled = [...allTracks].sort(() => Math.random() - 0.5);
        setDailyRecs(shuffled.slice(0, 12));

        // Extract unique albums from tracks
        const albumMap = new Map<string, any>();
        allTracks.forEach((t: any) => {
          const key = t.album || t.title;
          if (key && !albumMap.has(key)) {
            albumMap.set(key, { name: key, artist: t.artist, artwork: t.artwork, spotify_id: t.spotify_id });
          }
        });
        setDailyAlbums([...albumMap.values()].sort(() => Math.random() - 0.5).slice(0, 12));

        // Set artists from top artists
        const artists = topArtistsData?.items || topArtistsData?.artists || [];
        const shuffledArtists = [...artists].sort(() => Math.random() - 0.5);
        setDailyArtists(shuffledArtists.slice(0, 12));

        // Try Something New: pull tracks from genres outside user taste
        const userGenres = new Set<string>();
        artists.forEach((a: any) => (a.genres || []).forEach((g: string) => userGenres.add(String(g).toLowerCase())));
        const genrePool = ["jazz", "classical", "ambient", "afrobeat", "k-pop", "house", "techno", "folk", "metal", "latin", "indie", "blues", "drum and bass", "bossa nova", "reggae", "phonk", "synthwave", "garage", "disco", "orchestral", "lofi", "hyperpop", "funk", "world"];
        const uncommon = genrePool.filter(g => !Array.from(userGenres).some(ug => ug.includes(g) || g.includes(ug))).slice(0, 8);
        const exploreSearches = await Promise.all(
          uncommon.map((g) => api.spotifySearch(`genre:${g}`, "track", 20).catch(() => null))
        );
        const exploreTracksRaw: any[] = [];
        exploreSearches.forEach((res: any, idx: number) => {
          const items = (res?.tracks?.items || res?.items || []).slice(0, 12);
          items.forEach((t: any) => exploreTracksRaw.push({
            id: t.id,
            title: t.name || t.title,
            artist: (t.artists || []).map((a: any) => a.name).join(", ") || t.artist,
            artwork: t.album?.images?.[0]?.url || t.artwork || t.artwork_url || t.image,
            preview_url: t.preview_url,
            genre_hint: uncommon[idx] || "new",
          }));
        });
        const seenTrack = new Set<string>();
        const seenArtist = new Set<string>();
        const perGenre: Record<string, number> = {};
        const exploreTracks = exploreTracksRaw.filter((t) => {
          const title = String(t.title || "").toLowerCase();
          const artist = String((t.artist || "").split(",")[0]).trim().toLowerCase();
          const k = `${title}::${artist}`;
          const g = String(t.genre_hint || "new").toLowerCase();
          if (!t.artwork || String(t.artwork).length < 10) return false;
          if (seenTrack.has(k)) return false;
          if (seenArtist.has(artist)) return false; // keep variety across artists
          if ((perGenre[g] || 0) >= 3) return false; // max 3 per genre
          seenTrack.add(k);
          seenArtist.add(artist);
          perGenre[g] = (perGenre[g] || 0) + 1;
          return true;
        }).slice(0, 24);
        setTrySomethingNew(exploreTracks);

        // YouTube trending is fetched independently above

        // cache for instant next load
        try {
          localStorage.setItem("search_home_cache_v2", JSON.stringify({
            ts: Date.now(),
            discoverySignals: data,
            dailyRecs: shuffled.slice(0, 12),
            dailyAlbums: [...albumMap.values()].sort(() => Math.random() - 0.5).slice(0, 12),
            dailyArtists: shuffledArtists.slice(0, 12),
            trySomethingNew: exploreTracks,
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
        setActiveSuggestions(prev => pickRandomSuggestions(SUGGESTION_POOL, 6, prev));
        setSuggestionIndex(i => i + 1);
        setChipFade(true);
      }, 300);
    }, 7000);
    return () => clearInterval(interval);
  }, []);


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


  // Fallback previews: Deezer first, then SoundCloud link
  useEffect(() => {
    const rows: any[] = (spotifyResults || []).filter((t: any) => !t.preview_url && (t.name || t.title));
    if (!rows.length) return;
    let cancelled = false;
    (async () => {
      const updates: Record<string, { deezerPreview?: string; deezerLink?: string; soundcloudLink?: string }> = {};
      for (const t of rows.slice(0, 25)) {
        const id = t.id || t.spotify_id || `${t.name || t.title}-${t.artist || ""}`;
        const q = `${t.name || t.title} ${t.artist || (t.artists || []).map((a:any)=>a.name).join(" ")}`.trim();
        try {
          const dz: any = await api.deezerSearch(q, "track", 5);
          const items = dz?.data || dz?.tracks?.data || dz?.tracks || [];
          const best = (items || [])[0];
          if (best?.preview) {
            updates[id] = {
              deezerPreview: best.preview,
              deezerLink: best.link,
              soundcloudLink: `https://soundcloud.com/search/sounds?q=${encodeURIComponent(q)}`,
            };
            continue;
          }
        } catch {}
        updates[id] = {
          soundcloudLink: `https://soundcloud.com/search/sounds?q=${encodeURIComponent(q)}`,
        };
      }
      if (!cancelled) setPreviewFallbacks(prev => ({ ...prev, ...updates }));
    })();
    return () => { cancelled = true; };
  }, [spotifyResults]);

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


  // Keyboard shortcuts: / to focus, Esc to clear
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement !== inputRef.current) {
        e.preventDefault();
        inputRef.current?.focus();
      }
      if (e.key === "Escape" && document.activeElement === inputRef.current) {
        setQuery("");
        inputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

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
    } catch {}
    setArtistProfileLoading(false);
  };

  useEffect(() => {
    (window as any).__openArtistProfile = openArtistProfile;
    (window as any).__openAlbumTracks = openAlbumTracks;
    return () => { try { delete (window as any).__openArtistProfile; delete (window as any).__openAlbumTracks; } catch {} };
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
          playInMiniPlayer(first.video_id, title, artist, artwork || first.thumbnail);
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

  // Save track to Spotify
  const handleSaveTrack = async (trackId: string) => {
    setSavingTrack(trackId);
    try {
      await api.saveTrackToSpotify(trackId);
      setSavedTracks(prev => new Set(prev).add(trackId));
    } catch (e) { console.error(e); }
    setSavingTrack(null);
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

  const fetchPlaylistTracks = async (plId: string) => {
    if (expandedPlaylistId === plId) { setExpandedPlaylistId(null); setExpandedPlaylistTracks([]); return; }
    setExpandedPlaylistId(plId);
    setExpandedPlaylistTracks([]);
    try {
      const res: any = await api.playlistTracks(plId);
      setExpandedPlaylistTracks(Array.isArray(res) ? res : (res?.items || res?.tracks || []));
    } catch { setExpandedPlaylistTracks([]); }
  };

  const loadVaultPlaylists = async () => {
    try {
      const pls: any = await api.localPlaylists();
      setVaultPlaylists(Array.isArray(pls) ? pls : (pls?.playlists || []));
    } catch {}
  };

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

  useEffect(() => { setActiveSuggestions(pickRandomSuggestions(SUGGESTION_POOL, 6)); }, []);
  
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

  useEffect(() => { loadVaultPlaylists(); try { const raw = localStorage.getItem("vault_playlist_pins_v1"); if (raw) setPlaylistPins(JSON.parse(raw)); } catch {} }, []);

  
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

  const openAlbumTracks = async (albumName: string, artist?: string) => {
    // Save current query for back navigation
    if (query.trim()) setAlbumHistory(prev => [...prev, query]);
    try {
      setLoading(true);
      setSearchError(null);
      const q = artist ? `${albumName} ${artist}` : albumName;
      const sr: any = await api.spotifySearch(q, "album", 5);
      const albums = sr?.albums?.items || [];
      if (!albums.length) {
        setSearchError(`Could not find album: ${albumName}`);
        return;
      }
      const exact = albums.find((a: any) => (a.name || "").toLowerCase() === (albumName || "").toLowerCase()) || albums[0];
      const data: any = await api.albumTracks(exact.id);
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
    } catch (e: any) {
      setSearchError(e?.message || "Failed to load album tracks");
    } finally {
      setLoading(false);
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

  const handleQuickMood = async (mood: string) => {
    setLoading(true);
    setResults(null);
    setArtistProfile(null);
    setQuery(`mood ${mood}`);
    try {
      const pl: any = await api.moodPlaylist(mood.toLowerCase(), 24);
      let tracks = pl?.tracks || [];
      if (!tracks.length) {
        const sr: any = await api.spotifySearch(`genre:${mood.toLowerCase()}`, "track", 20).catch(() => null);
        tracks = (sr?.tracks?.items || sr?.items || []).map((t: any) => ({
          spotify_id: t.id,
          title: t.name,
          artist: (t.artists || []).map((a: any) => a.name).join(", "),
          artwork: t.album?.images?.[0]?.url,
          preview_url: t.preview_url,
        }));
      }
      setResults({ intent: "mood_playlist", mood_label: mood.toLowerCase(), mood_tracks: tracks });
    } catch (e: any) {
      setSearchError(e?.message || "Could not generate mood playlist");
    } finally {
      setLoading(false);
    }
  };

const runSearch = async (q: string) => {
    q = normalizeQuery(q);
    if (!q.trim()) return;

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

    if (!q.trim()) return;
    setQuery(q);
    setLoading(true);
    setResults(null); setArtistProfile(null);
    const isAnalyzeQuery = /^\s*analy[sz]e\b/i.test(q);
    setSpotifyResults([]);
    setSimilarCarouselIndex(0);
    setSearchError(null);
    setSearchHistory(prev => [q, ...prev.filter(h => h !== q)].slice(0, 8));
    setShowTypeahead(false);
    const qq = q.trim();
    if (/\?$/.test(qq) || /\b(what|why|how|who|when|where)\b/i.test(qq)) {
      setRelatedQueries([`Show my top artists`, `Show my top tracks`, `What is my listening vibe?`, `Analyze my taste profile`]);
    } else {
      const base = qq.replace(/^\s*(songs like|artists like|analyze|best tracks from)\s+/i, "").trim();
      setRelatedQueries([`songs like ${base}`, `artists like ${base}`, `analyze ${base}`, `best tracks from ${base}`].slice(0,4));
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
      const hasIntentWords = /\b(analyze|analysis|compare|find|show|what|why|how|who|songs?|artists?|playlist|bpm|lyrics|similar|underground|top|discover|by)\b/i.test(plainQuery);
      const looksLikePlainArtist = /^[a-z0-9 .,'&-]{2,36}$/i.test(plainQuery) && words.length <= 4 && !hasIntentWords;
      if (!isAnalyzeQuery && searchMode === "auto" && looksLikePlainArtist) {
        try {
          const ar: any = await api.spotifySearch(plainQuery, "artist", 5);
          const items = ar?.artists?.items || [];
          const norm = (x: string) => (x || "").toLowerCase().replace(/[^a-z0-9]/g, "");
          const qn = norm(plainQuery);
          const strong = items.find((a: any) => {
            const an = norm(a?.name || "");
            return an === qn || an.includes(qn) || qn.includes(an);
          });
          if (strong?.id) {
            await openArtistProfile(strong.id, strong.name);
            setLoading(false);
            return;
          }
        } catch {}
      }

      if (searchMode === "profiles") {
        const p = await api.searchProfiles(q, false);
        setProfileResults(p?.results || []);
        setPlaylistResults([]);
        setSpotifyResults([]);
        setResults({ intent: "profiles", results: p?.results || [] });
        return;
      }

      if (searchMode === "playlists") {
        const pl = await api.publicPlaylistSearch({ q, limit: 20 });
        setPlaylistResults(pl?.results || []);
        setProfileResults([]);
        setSpotifyResults([]);
        setResults({ intent: "playlists", results: pl?.results || [] });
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
      setResults(askResult);

      const intent = (askResult?.intent || "").toLowerCase();
      if (intent === "similar_artists" || artistLikeQuestion) {
        setSpotifyResults([]);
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
        setLoading(false); return;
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
        setLoading(false); return;
      }
      if (intent === "release_radar") {
        try {
          const rr: any = await api.releaseRadar(20);
          setResults({ ...askResult, intent: "release_radar", releases: rr?.releases || [] });
        } catch { setResults({ ...askResult, intent: "release_radar", releases: [] }); }
        setLoading(false); return;
      }
      if (intent === "music_roast") {
        try {
          const roast: any = await api.musicRoast();
          setResults({ ...askResult, intent: "music_roast", roast_data: roast });
        } catch(e: any) { setResults({ ...askResult, intent: "music_roast", roast_data: { roast: "Couldn't roast you right now. Try again later.", error: String(e) } }); }
        setLoading(false); return;
      }
      if (intent === "song_bridge") {
        try {
          const items = askResult?.comparison_items || [];
          const start = items[0] || q.split(" to ")[0]?.replace(/(how do i get from|bridge from|connect|path from)/i, "").trim() || "Drake";
          const end = items[1] || q.split(" to ")[1]?.trim() || "classical";
          const bridge: any = await api.songBridge(start, end);
          setResults({ ...askResult, intent: "song_bridge", bridge_data: bridge });
        } catch { setResults({ ...askResult, intent: "song_bridge", bridge_data: { chain: [] } }); }
        setLoading(false); return;
      }
      if (intent === "concert_predict") {
        try {
          const artist = askResult?.artist_name || q.replace(/(when will|tour near me|concert prediction|coming to|touring|tour|concert|show|perform|near me|near)/gi, "").trim();
          const pred: any = await api.concertPredict(artist);
          setResults({ ...askResult, intent: "concert_predict", prediction_data: pred });
        } catch { setResults({ ...askResult, intent: "concert_predict" }); }
        setLoading(false); return;
      }
      if (intent === "sample_detection") {
        try {
          const track = askResult?.track_name || q.replace(/(what samples?|sampled in|sample detection)/gi, "").trim();
          const artist = askResult?.artist_name || "";
          const samples: any = await api.sampleDetection(track, artist);
          setResults({ ...askResult, intent: "sample_detection", sample_data: samples });
        } catch { setResults({ ...askResult, intent: "sample_detection" }); }
        setLoading(false); return;
      }
      if (intent === "listening_timeline") {
        try {
          const tl: any = await api.listeningTimeline();
          setResults({ ...askResult, intent: "listening_timeline", timeline_data: tl?.timeline || {} });
        } catch { setResults({ ...askResult, intent: "listening_timeline", timeline_data: {} }); }
        setLoading(false); return;
      }
      if (intent === "music_quiz") {
        try {
          const topic = askResult?.mood || q.replace(/(quiz me|music quiz|trivia|test my knowledge)\s*(on|about)?/gi, "").trim() || "general music";
          const quiz: any = await api.musicQuiz(topic);
          setResults({ ...askResult, intent: "music_quiz", quiz_data: quiz });
        } catch { setResults({ ...askResult, intent: "music_quiz", quiz_data: { questions: [] } }); }
        setLoading(false); return;
      }
      if (intent === "taste_match") {
        try {
          const taste: any = await api.tasteMatch();
          setResults({ ...askResult, intent: "taste_match", taste_data: taste });
        } catch { setResults({ ...askResult, intent: "taste_match" }); }
        setLoading(false); return;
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
        setLoading(false); return;
      }
      if (intent === "playlist_surgery") {
        setResults({ ...askResult, intent: "playlist_surgery", surgery_note: "Select a playlist from your Vault to analyze" });
        setLoading(false); return;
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

      const forceTrackSearch = searchMode === "tracks" || searchMode === "discover";
      const forceArtistSearch = searchMode === "artists";
      const askOnly = searchMode === "ask";

      const intentNeedsTrackList = ["underground", "top_tracks", "recommendations", "discover"].some(k => intent.includes(k));
      const intentIsAnalytics = ["taste_profile", "top_artists", "deep_analysis", "compare_genres", "compare_artists"].some(k => intent.includes(k));

      // Fallback policy: no irrelevant track spam for analytics / conversational questions
      const shouldFallback = !askOnly && !artistLikeQuestion && intent !== "similar_artists" && (
        forceTrackSearch ||
        forceArtistSearch ||
        (!hasRichResult && !isQuestion) ||
        (intentNeedsTrackList && !intentIsAnalytics)
      );

      if (shouldFallback) {
        const type = forceArtistSearch ? "artist" : "track";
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
    }
  };

  const [scanCountdown, setScanCountdown] = useState(0);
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
    try { setBreakoutArtists(await api.get("/breakout/detect")); } catch (e) { console.error(e); }
    setBreakoutLoading(false);
  }

  async function loadMoodRecs() {
    setMoodLoading(true);
    try { setMoodRecs(await api.get("/recommendations/mood")); } catch (e) { console.error(e); }
    setMoodLoading(false);
  }

  async function loadCrossTrending() {
    setCrossTrendingLoading(true);
    try { setCrossTrending(await api.get("/trending/unified")); } catch (e) { console.error(e); }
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
    <div className="min-h-screen nebula-bg">
      <div className="relative" style={{ zIndex: 1 }}>
        <Nav />

        <div className="px-6 lg:px-10 pb-12 w-full" style={{ minHeight: "calc(100vh - 80px)", display: "flex", flexDirection: "column", justifyContent: hasResults || loading ? "flex-start" : "center",  paddingTop: hasResults || loading ? "24px" : "0" }}>


          {/* Two-panel shell — ALWAYS visible */}
          <div className="grid gap-4" style={{ gridTemplateColumns: `${libraryOpen ? "280px" : "44px"} 1fr ${analyticsOpen ? "340px" : "44px"}`, transition: "grid-template-columns 0.3s ease", height: "calc(100vh - 100px)" }}>

            {/* ===== LEFT RAIL: Music Lab Library ===== */}
            <aside className="rounded-2xl flex flex-col overflow-hidden transition-all duration-300"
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
                  {libraryOpen && <span className="tracking-wide">MY VAULT</span>}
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
                          <div className="text-xs font-bold truncate">{currentTrack.title}</div>
                          <div className="text-xs truncate" style={{ color: "rgba(168,85,247,0.7)" }}>{currentTrack.artist}</div>
                        </div>
                        <div className="w-2 h-2 rounded-full ml-auto animate-pulse" style={{ background: "#a855f7" }} />
                      </div>
                    </div>
                  )}

                  
                  {/* Where Your Music Lives */}
                  {artistOrigins.length > 0 && (
                    <div className="w-full mt-8 pt-6" style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                      <div className="flex items-center justify-between mb-4 px-2">
                        <h3 className="text-lg font-bold flex items-center gap-2" style={{ color: "rgba(255,255,255,0.7)" }}>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="1.5"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
                          Where Your Music Lives
                        </h3>
                        <span className="text-xs" style={{ color: "rgba(255,255,255,0.35)" }}>Based on your top artists</span>
                      </div>

                      {/* World Map */}
                      <div className="relative w-full rounded-2xl overflow-hidden mb-4" style={{ height: "220px", background: "rgba(12,10,24,0.7)", border: "1px solid rgba(168,85,247,0.08)" }}>
                        {/* Simplified world map SVG */}
                        <svg viewBox="0 0 100 60" className="absolute inset-0 w-full h-full" style={{ opacity: 0.12 }}>
                          {/* North America */}
                          <path d="M5,15 Q10,10 20,12 L25,15 Q28,18 27,22 L25,28 Q22,32 18,35 L15,38 Q12,36 10,32 L8,28 Q5,22 5,15Z" fill="#a855f7"/>
                          {/* South America */}
                          <path d="M22,38 Q25,36 27,38 L30,42 Q32,48 28,54 L25,56 Q22,54 20,50 L18,44 Q20,40 22,38Z" fill="#a855f7"/>
                          {/* Europe */}
                          <path d="M42,12 Q46,10 50,12 L54,14 Q56,16 54,20 L50,22 Q46,24 44,20 L42,16 Q40,14 42,12Z" fill="#a855f7"/>
                          {/* Africa */}
                          <path d="M44,24 Q48,22 52,24 L56,28 Q58,34 56,40 L54,46 Q50,50 48,48 L44,42 Q42,36 42,30 L44,24Z" fill="#a855f7"/>
                          {/* Asia */}
                          <path d="M56,10 Q62,8 70,10 L78,12 Q84,14 88,18 L90,22 Q88,28 82,30 L76,28 Q70,26 64,24 L58,20 Q54,16 56,10Z" fill="#a855f7"/>
                          {/* Australia */}
                          <path d="M78,40 Q82,38 88,40 L92,44 Q90,48 86,50 L82,48 Q78,46 78,40Z" fill="#a855f7"/>
                        </svg>

                        {/* Glowing dots for each location */}
                        {artistOrigins.map((loc: any, i: number) => (
                          <button key={`origin-${i}`}
                            onClick={() => runSearch(`${loc.city} artists`)}
                            className="absolute group cursor-pointer"
                            style={{ left: `${loc.x}%`, top: `${loc.y}%`, transform: "translate(-50%, -50%)", zIndex: 2 }}>
                            {/* Pulse ring */}
                            <span className="absolute inset-0 rounded-full" style={{ width: "20px", height: "20px", left: "-4px", top: "-4px", background: "rgba(168,85,247,0.15)", animation: "socialPulse 3s infinite", animationDelay: `${i * 0.5}s` }} />
                            {/* Dot */}
                            <span className="block w-3 h-3 rounded-full" style={{ background: i === 0 ? "#a855f7" : i === 1 ? "#22c55e" : i === 2 ? "#3b82f6" : "#f59e0b", boxShadow: `0 0 12px ${i === 0 ? "#a855f7" : i === 1 ? "#22c55e" : i === 2 ? "#3b82f6" : "#f59e0b"}60` }} />
                            {/* Tooltip on hover */}
                            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
                              style={{ background: "rgba(12,10,24,0.95)", border: "1px solid rgba(168,85,247,0.3)", color: "white" }}>
                              {loc.city}, {loc.country}
                            </div>
                          </button>
                        ))}
                      </div>

                      {/* Location cards */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {artistOrigins.map((loc: any, i: number) => {
                          const colors = ["#a855f7","#22c55e","#3b82f6","#f59e0b","#ef4444","#06b6d4"];
                          const color = colors[i % colors.length];
                          return (
                            <button key={`loc-card-${i}`} onClick={() => runSearch(`${loc.city} artists`)}
                              className="p-3 rounded-xl text-left transition-all hover:scale-[1.02] hover:brightness-110"
                              style={{ background: `${color}08`, border: `1px solid ${color}15` }}>
                              <div className="flex items-center gap-2 mb-1.5">
                                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: color, boxShadow: `0 0 8px ${color}40` }} />
                                <span className="text-sm font-bold" style={{ color }}>{loc.city}</span>
                              </div>
                              <p className="text-[10px] mb-1.5" style={{ color: "rgba(255,255,255,0.4)" }}>{loc.country}</p>
                              <div className="flex flex-wrap gap-1">
                                {loc.artists.map((name: string) => (
                                  <span key={name} className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full" style={{ background: `${color}12`, color: `${color}cc` }}>{name}</span>
                                ))}
                              </div>
                            </button>
                          );
                        })}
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
                          <span className="text-sm font-bold">AI DJ</span>
                        </div>
                        <p className="text-[11px] mt-1" style={{ color: "rgba(255,255,255,0.4)" }}>Describe a vibe, get a mix</p>
                      </div>
                    </button>
                  </div>

                  {/* Stacked orbit nav — unique to us */}
                  <div className="px-3 pt-3 pb-1">
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { label: "Playlists", count: "12", href: "/playlists", grad: "linear-gradient(135deg, rgba(168,85,247,0.18), rgba(168,85,247,0.05))", accent: "rgba(168,85,247,0.7)" },
                        { label: "Events", count: "Live", href: "/playlists?tab=events", grad: "linear-gradient(135deg, rgba(239,68,68,0.15), rgba(239,68,68,0.04))", accent: "rgba(239,68,68,0.7)" },
                        { label: "Artists", count: String(dailyArtists.length), href: "/artists", grad: "linear-gradient(135deg, rgba(59,130,246,0.15), rgba(59,130,246,0.04))", accent: "rgba(59,130,246,0.7)" },
                        { label: "Albums", count: String(dailyAlbums.length), href: "/playlists?tab=albums", grad: "linear-gradient(135deg, rgba(16,185,129,0.15), rgba(16,185,129,0.04))", accent: "rgba(16,185,129,0.7)" },
                      ].map((tile) => (
                        <a key={tile.label} href={tile.href}
                          className="rounded-xl px-3 py-2.5 transition-all hover:scale-[1.03] hover:brightness-125"
                          style={{ background: tile.grad, border: "1px solid rgba(255,255,255,0.06)" }}>
                          <div className="text-xs font-bold" style={{ color: tile.accent }}>{tile.count}</div>
                          <div className="text-sm font-semibold mt-0.5" style={{ color: "rgba(255,255,255,0.75)" }}>{tile.label}</div>
                        </a>
                      ))}
                    </div>

                    {/* Vault Playlists */}
                    <div className="mt-4 p-4 rounded-xl flex-1 flex flex-col" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                      <div className="flex items-center justify-between mb-2 px-1">
                        <div className="text-sm font-bold tracking-widest" style={{ color: "rgba(168,85,247,0.7)" }}>PLAYLISTS</div>
                        <button onClick={() => setCreatePlaylistOpen(true)} className="w-7 h-7 rounded-md text-sm font-bold" style={{ background: "rgba(168,85,247,0.15)", color: "var(--accent)", border: "1px solid rgba(168,85,247,0.25)" }}>+</button>
                      </div>

                      <div className="grid grid-cols-[1fr_auto] gap-1.5 mb-2 px-1">
                        <input value={playlistSearch} onChange={(e)=>setPlaylistSearch(e.target.value)} placeholder="Search playlists"
                          className="px-2.5 py-2 rounded-md text-sm" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }} />
                        <select value={playlistSort} onChange={(e)=>setPlaylistSort(e.target.value as any)} className="px-2 py-2 rounded-md text-xs font-bold"
                          style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}>
                          <option value="recent">Recent</option>
                          <option value="az">A-Z</option>
                          <option value="tracks">Tracks</option>
                        </select>
                      </div>

                      <div className="space-y-1 overflow-y-auto pr-1" style={{ scrollbarWidth: "thin", minHeight: "320px" }}>
                        {(() => {
                          const list = [...vaultPlaylists]
                            .filter((pl:any)=> String(pl?.name||"").toLowerCase().includes(playlistSearch.toLowerCase()));
                          if (playlistSort === "az") list.sort((a:any,b:any)=> String(a?.name||"").localeCompare(String(b?.name||"")));
                          if (playlistSort === "tracks") list.sort((a:any,b:any)=> Number(b?.track_count||b?.tracks?.length||0)-Number(a?.track_count||a?.tracks?.length||0));
                          list.sort((a:any,b:any)=> (playlistPins.includes(b.id)?1:0)-(playlistPins.includes(a.id)?1:0));
                          return list.length ? list.map((pl: any) => (
                            <div key={pl.id}>
                              <div
                                onDragOver={(e)=>{e.preventDefault(); setDragOverPlaylistId(pl.id);}}
                                onDragLeave={()=>setDragOverPlaylistId((cur)=>cur===pl.id?null:cur)}
                                onDrop={(e)=>{ e.preventDefault(); setDragOverPlaylistId(null); try { const payload=JSON.parse(e.dataTransfer.getData("application/json")||"{}"); handleDropToPlaylist(pl.id, payload); } catch {} }}
                                onClick={() => fetchPlaylistTracks(pl.id)}
                                className="px-3 py-3 rounded-lg text-sm flex items-center gap-2 cursor-pointer transition-all hover:brightness-110"
                                style={{ background: expandedPlaylistId===pl.id ? "rgba(168,85,247,0.12)" : dragOverPlaylistId===pl.id ? "rgba(168,85,247,0.14)" : "rgba(255,255,255,0.03)", border: dragOverPlaylistId===pl.id ? "1px solid rgba(168,85,247,0.35)" : expandedPlaylistId===pl.id ? "1px solid rgba(168,85,247,0.25)" : "1px solid rgba(255,255,255,0.08)" }}>
                                <button onClick={(e) => { e.stopPropagation(); togglePinPlaylist(pl.id); }} className="text-sm" style={{ color: playlistPins.includes(pl.id)?"#facc15":"rgba(255,255,255,0.5)" }}>{playlistPins.includes(pl.id)?"*":"*"}</button>
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: "rgba(168,85,247,0.6)", flexShrink: 0 }}><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
                                <span className="truncate flex-1 font-semibold">{pl.name}</span>
                                <span className="text-xs font-bold px-1.5 py-0.5 rounded-md" style={{ background: "rgba(168,85,247,0.1)", color: "rgba(168,85,247,0.7)" }}>{pl.track_count || pl.tracks?.length || 0}</span>
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ color: "rgba(255,255,255,0.4)", transform: expandedPlaylistId===pl.id?"rotate(180deg)":"rotate(0deg)", transition: "transform 0.2s" }}><polyline points="6 9 12 15 18 9"/></svg>
                              </div>
                              {expandedPlaylistId === pl.id && (
                                <div className="ml-4 mt-1 mb-2 space-y-0.5 animate-fade-up">
                                  {expandedPlaylistTracks.length === 0 ? (
                                    <div className="text-xs py-2 pl-2" style={{ color: "rgba(255,255,255,0.4)" }}>Loading tracks...</div>
                                  ) : expandedPlaylistTracks.map((t: any, ti: number) => (
                                    <div key={t.track?.id || ti} className="flex items-center gap-2 px-2 py-1.5 rounded-md text-xs transition-all hover:brightness-110 cursor-pointer"
                                      onClick={() => runSearch(`analyze ${t.track?.name || t.name} by ${t.track?.artists?.[0]?.name || t.artist || ""}`)}
                                      draggable
                                      onDragStart={(e) => { e.dataTransfer.setData("application/json", JSON.stringify({ id: t.track?.id || t.id, title: t.track?.name || t.name, artist: t.track?.artists?.[0]?.name || t.artist || "", uri: t.track?.uri || t.uri || "" })); }}
                                      style={{ background: ti%2===0?"rgba(255,255,255,0.02)":"transparent" }}>
                                      <span className="w-4 text-center font-bold" style={{ color: "rgba(255,255,255,0.3)" }}>{ti+1}</span>
                                      {(t.track?.album?.images?.[0]?.url || t.artwork) && <img src={t.track?.album?.images?.[0]?.url || t.artwork} alt="" className="w-7 h-7 rounded object-cover" loading="lazy" />}
                                      <div className="flex-1 min-w-0">
                                        <div className="truncate font-semibold">{t.track?.name || t.name}</div>
                                        <div className="truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{t.track?.artists?.[0]?.name || t.artist || ""}</div>
                                      </div>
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
                    <span className="text-xs font-bold tracking-widest" style={{ color: "rgba(168,85,247,0.4)" }}>RECENT</span>
                    <div className="flex-1 h-px" style={{ background: "rgba(168,85,247,0.12)" }} />
                  </div>

                  {/* Artist orbs — circular, stacked horizontally with overlap */}
                  <div className="px-3 py-2">
                    <div className="flex -space-x-2">
                      {dailyArtists.slice(0, 6).map((a: any, i: number) => (
                        <div key={`orb-${i}`}
                          onClick={() => runSearch(a.name)}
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
                        onClick={() => runSearch(`analyze album ${al.name} by ${al.artist}`)}
                        className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg transition-all hover:bg-white/5 cursor-pointer group">
                        <div className="w-10 h-10 rounded-lg shrink-0 overflow-hidden" style={{ background: "rgba(255,255,255,0.05)" }}>
                          {al.artwork && <img src={al.artwork} alt="" className="w-full h-full object-cover" loading="lazy" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold truncate group-hover:text-purple-300 transition-colors">{al.name}</div>
                          <div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{al.artist}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Quick tools — unique glass buttons */}
                  <div className="px-3 pt-3 pb-4">
                    <div className="flex items-center gap-2 mb-2 px-1">
                      <div className="flex-1 h-px" style={{ background: "rgba(168,85,247,0.12)" }} />
                      <span className="text-xs font-bold tracking-widest" style={{ color: "rgba(168,85,247,0.4)" }}>EXPLORE</span>
                      <div className="flex-1 h-px" style={{ background: "rgba(168,85,247,0.12)" }} />
                    </div>
                    {[
                      { label: "Underground Lab", sub: "Hidden gems & rising artists", href: "/underground" },
                      { label: "Artist Arena", sub: "Head-to-head comparisons", href: "/compare" },
                      { label: "Sync Hub", sub: "Connect your platforms", href: "/sync" },
                    ].map((tool) => (
                      <a key={tool.label} href={tool.href}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl mt-1.5 transition-all hover:brightness-125 group"
                        style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.05)" }}>
                        <div className="w-1 h-6 rounded-full" style={{ background: "linear-gradient(180deg, rgba(168,85,247,0.6), rgba(168,85,247,0.1))" }} />
                        <div className="min-w-0">
                          <div className="text-xs font-medium group-hover:text-purple-300 transition-colors">{tool.label}</div>
                          <div className="text-[10px]" style={{ color: "rgba(255,255,255,0.35)" }}>{tool.sub}</div>
                        </div>
                      </a>
                    ))}
                  </div>

                  {/* Now Playing / Mood Shortcuts */}
                  <div className="px-3 pb-2">
                    <div className="flex items-center gap-2 mb-2 px-1">
                      <div className="flex-1 h-px" style={{ background: "rgba(168,85,247,0.12)" }} />
                      <span className="text-xs font-bold tracking-widest" style={{ color: "rgba(168,85,247,0.4)" }}>QUICK MOODS</span>
                      <div className="flex-1 h-px" style={{ background: "rgba(168,85,247,0.12)" }} />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { mood: "Chill", color: "59,130,246", q: "give me a chill playlist" },
                        { mood: "Hype", color: "239,68,68", q: "give me a hype playlist" },
                        { mood: "Focus", color: "16,185,129", q: "give me a focus playlist" },
                        { mood: "Sad", color: "168,85,247", q: "give me a sad playlist" },
                        { mood: "Party", color: "245,158,11", q: "give me a party playlist" },
                        { mood: "Rage", color: "220,38,38", q: "give me a rage playlist" },
                      ].map((m) => (
                        <button key={m.mood} onClick={() => handleQuickMood(m.mood)}
                          className="px-4 py-3.5 rounded-xl text-base font-bold transition-all hover:scale-[1.03] hover:brightness-125 text-left"
                          style={{ background: `rgba(${m.color},0.08)`, border: `1px solid rgba(${m.color},0.15)`, color: `rgba(${m.color},0.85)` }}>
                          <div>{m.mood}</div>
                          <div className="text-[10px] font-semibold mt-0.5" style={{ color: "rgba(255,255,255,0.55)" }}>Generate tracks</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* New Features */}
                  <div className="px-3 pb-2">
                    <div className="flex items-center gap-2 mb-2 px-1">
                      <div className="flex-1 h-px" style={{ background: "rgba(168,85,247,0.12)" }} />
                      <span className="text-xs font-bold tracking-widest" style={{ color: "rgba(168,85,247,0.4)" }}>TRY</span>
                      <div className="flex-1 h-px" style={{ background: "rgba(168,85,247,0.12)" }} />
                    </div>
                    {[
                      { label: "Roast My Taste", sub: "AI judges your music", q: "roast my music taste" },
                      { label: "What Dropped?", sub: "New releases this week", q: "what dropped this week" },
                      { label: "Music Quiz", sub: "Test your knowledge", q: "quiz me on hip hop" },
                      { label: "My Timeline", sub: "Listening phases", q: "show my listening timeline" },
                      { label: "Sample Finder", sub: "What was sampled?", q: "what samples Sicko Mode" },
                    ].map((feat) => (
                      <button key={feat.label} onClick={() => runSearch(feat.q)}
                        className="flex items-center gap-2.5 w-full px-3 py-2 rounded-xl mt-1 transition-all hover:brightness-125 group text-left"
                        style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.05)" }}>
                        <div className="w-1 h-5 rounded-full shrink-0" style={{ background: "linear-gradient(180deg, rgba(168,85,247,0.5), rgba(168,85,247,0.1))" }} />
                        <div className="min-w-0">
                          <div className="text-xs font-medium group-hover:text-purple-300 transition-colors">{feat.label}</div>
                          <div className="text-[10px]" style={{ color: "rgba(255,255,255,0.3)" }}>{feat.sub}</div>
                        </div>
                      </button>
                    ))}
                  </div>

                  {/* Stats teaser */}
                  <div className="px-3 pb-4">
                    <div className="rounded-xl p-3 relative overflow-hidden"
                      style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.08), rgba(59,130,246,0.05))", border: "1px solid rgba(168,85,247,0.12)" }}>
                      <div className="absolute inset-0 opacity-20" style={{ background: "radial-gradient(circle at 80% 20%, rgba(168,85,247,0.3), transparent 60%)" }} />
                      <div className="relative">
                        <div className="text-xs font-bold tracking-widest mb-2" style={{ color: "rgba(168,85,247,0.5)" }}>YOUR VIBE</div>
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-lg font-bold">{dailyArtists.length}</div>
                            <div className="text-xs" style={{ color: "rgba(255,255,255,0.45)" }}>Artists</div>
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
                        <a href="/stats" className="block mt-2 text-[10px] font-bold text-center py-1.5 rounded-lg transition-all hover:brightness-125"
                          style={{ background: "rgba(168,85,247,0.1)", color: "rgba(168,85,247,0.7)" }}>View Full Stats</a>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </aside>

            {/* ===== LEFT PANEL: search + content ===== */}
            <div className="rounded-2xl overflow-hidden flex flex-col transition-all duration-500"
              style={{ background: "rgba(12,10,24,0.85)", border: "1px solid rgba(255,255,255,0.12)", backdropFilter: "blur(16px)", boxShadow: "0 8px 32px rgba(0,0,0,0.4)", height: "calc(100vh - 100px)", overflowY: "auto", scrollbarWidth: "thin", scrollbarColor: "rgba(168,85,247,0.3) transparent" }}>

              {/* Hero header — compact */}
              {!hasResults && !loading && (
                <div className="text-center pt-5 pb-1 px-6">
                  <TypingHero />
                </div>
              )}
              {/* Pinned search bar */}
              <div className="px-5 pt-3 pb-3 sticky top-0 z-10" style={{ background: "rgba(12,10,24,0.95)", backdropFilter: "blur(12px)", borderBottom: "1px solid rgba(255,255,255,0.06)",  }}>
                <form onSubmit={handleSearch}>
                  <div className="flex items-center gap-3 px-4 py-3 rounded-xl transition-all"
                    style={{ background: "rgba(255,255,255,0.07)", border: focused ? "1px solid rgba(168,85,247,0.45)" : "1px solid rgba(255,255,255,0.12)", borderRadius: "14px", boxShadow: focused ? "0 0 30px rgba(168,85,247,0.2), inset 0 1px 0 rgba(255,255,255,0.05)" : "inset 0 1px 0 rgba(255,255,255,0.03)" }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
                    </svg>
                    <input
                      ref={inputRef}
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onFocus={() => setFocused(true)}
                      onBlur={() => setFocused(false)}
                      placeholder="Ask Music anything... (press / to focus)"
                      className="flex-1 py-3 bg-transparent focus:outline-none text-xl"
                      style={{ color: "var(--fg)" }}
                      autoFocus
                    />
                    <button type="button" onClick={() => {
                        if (!("webkitSpeechRecognition" in window || "SpeechRecognition" in window)) return;
                        const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
                        const rec = new SR();
                        rec.lang = "en-US"; rec.continuous = false; rec.interimResults = false;
                        rec.onresult = (e: any) => { const t = e.results[0][0].transcript; setQuery(t); runSearch(t); };
                        rec.start();
                      }}
                      className="px-2 py-2 rounded-lg text-sm transition-all hover:brightness-110"
                      style={{ background: "rgba(255,255,255,0.05)" }}
                      title="Voice search">🎤</button>
                    <input ref={audioIdRef} type="file" accept="audio/*" className="hidden" onChange={(e) => { setAudioIdFile(e.target.files?.[0] || null); }} />
                    <button type="button" onClick={() => audioIdRef.current?.click()}
                      className="px-2 py-2 rounded-lg text-sm transition-all hover:brightness-110"
                      style={{ background: audioIdFile ? "rgba(168,85,247,0.2)" : "rgba(255,255,255,0.05)" }}
                      title="Audio ID - identify a song">🎵</button>
                    <button type="button" onClick={() => setTheme(t => t === "dark" ? "light" : "dark")}
                      className="px-2 py-2 rounded-lg text-sm transition-all hover:brightness-110"
                      style={{ background: "rgba(255,255,255,0.05)" }}
                      title="Toggle theme">{theme === "dark" ? "☀️" : "🌙"}</button>
                    <button type="submit" disabled={loading || !query.trim()}
                      className="px-8 py-3.5 text-lg font-bold rounded-xl transition-all"
                      style={{ background: query.trim() ? "linear-gradient(135deg, #a855f7, #7c3aed)" : "rgba(255,255,255,0.06)", color: "white", opacity: query.trim() ? 1 : 0.35, boxShadow: query.trim() ? "0 0 15px rgba(168,85,247,0.3)" : "none" }}>
                      {loading ? "..." : "Ask"}
                    </button>
                  </div>
                </form>

                {/* Typeahead suggestions */}
                {focused && typeahead.length > 0 && (
                  <div className="mt-2 rounded-xl overflow-hidden animate-fade-up" style={{ background: "rgba(16,14,28,0.96)", border: "1px solid rgba(168,85,247,0.2)" }}>
                    {typeahead.map((sug, i) => (
                      <button key={`${sug}-${i}`} type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => { setQuery(sug); setShowTypeahead(false); runSearch(sug); }}
                        className="w-full text-left px-4 py-2.5 text-sm transition-all hover:bg-white/5"
                        style={{ color: "rgba(255,255,255,0.82)", borderTop: i ? "1px solid rgba(255,255,255,0.05)" : "none" }}>
                        {sug}
                      </button>
                    ))}
                  </div>
                )}

                {/* Audio ID result */}
                {audioIdFile && (
                  <div className="mt-2 px-2 flex items-center gap-2">
                    <span className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>🎵 {audioIdFile.name}</span>
                    <button onClick={identifyAudio} disabled={audioIdLoading}
                      className="px-3 py-1 rounded-lg text-xs font-bold"
                      style={{ background: "rgba(168,85,247,0.2)", color: "#a855f7", border: "1px solid rgba(168,85,247,0.3)" }}>
                      {audioIdLoading ? "Identifying..." : "Identify Song"}</button>
                    <button onClick={() => { setAudioIdFile(null); setAudioIdResult(null); }}
                      className="text-xs px-2 py-1 rounded-lg" style={{ background: "rgba(255,255,255,0.05)" }}>✕</button>
                  </div>
                )}
                {audioIdResult?.identified && (
                  <div className="mt-2 mx-2 p-3 rounded-xl flex items-center gap-3" style={{ background: "rgba(168,85,247,0.08)", border: "1px solid rgba(168,85,247,0.2)" }}>
                    {audioIdResult.artwork_url && <img src={audioIdResult.artwork_url} alt="" className="w-12 h-12 rounded-lg" loading="lazy" />}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold">{audioIdResult.title}</p>
                      <p className="text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>{audioIdResult.artist}</p>
                    </div>
                    <button onClick={() => runSearch(`analyze ${audioIdResult.title} by ${audioIdResult.artist}`)}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold" style={{ background: "rgba(168,85,247,0.2)", color: "#a855f7" }}>Analyze</button>
                  </div>
                )}

                {/* SoundScan ? song recognition */}
                <div className="mt-3 px-1">
                  <button type="button" disabled
                    className={"suggestion-pill w-full flex items-center justify-center gap-3 px-6 py-4 rounded-2xl text-lg font-bold transition-all opacity-50 cursor-not-allowed"}
                    style={{
                      background: isRecording ? "linear-gradient(135deg, rgba(239,68,68,0.12), rgba(168,85,247,0.08))" : "rgba(255,255,255,0.02)",
                      color: isRecording ? "#ef4444" : "rgba(168,85,247,0.9)",
                    }}>
                    {isRecording ? (
                      <>
                        <div className="flex items-center gap-1">
                          {[0,1,2,3,4,5,6].map(i => (
                            <div key={i} className="w-1 rounded-full animate-pulse" style={{ height: `${10 + Math.random() * 18}px`, background: "rgba(239,68,68,0.7)", animationDelay: `${i * 0.12}s` }} />
                          ))}
                        </div>
                        <span>Scanning...</span>
                        <span className="text-sm font-mono" style={{ color: "rgba(239,68,68,0.7)" }}>{scanCountdown}s</span>
                      </>
                    ) : (
                      <>
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                          <circle cx="12" cy="12" r="3"/>
                          <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>
                        </svg>
                        <span>SoundScan</span><span className="text-xs px-2 py-0.5 rounded-full ml-1" style={{ background: "rgba(250,204,21,0.15)", color: "#facc15", border: "1px solid rgba(250,204,21,0.3)" }}>Coming Soon</span>
                        <span className="text-sm" style={{ color: "rgba(255,255,255,0.3)" }}>Identify any song playing nearby</span>
                      </>
                    )}
                  </button>
                  {recordingStatus && !isRecording && (
                    <div className="text-center mt-3 py-2 px-4 rounded-xl text-sm font-bold animate-fade-up" style={{
                      background: recordingStatus.includes("Could not") || recordingStatus.includes("denied") || recordingStatus.includes("failed") ? "rgba(239,68,68,0.08)" : "rgba(34,197,94,0.08)",
                      border: recordingStatus.includes("Could not") || recordingStatus.includes("denied") || recordingStatus.includes("failed") ? "1px solid rgba(239,68,68,0.15)" : "1px solid rgba(34,197,94,0.15)",
                      color: recordingStatus.includes("Could not") || recordingStatus.includes("denied") || recordingStatus.includes("failed") ? "rgba(239,68,68,0.8)" : "rgba(34,197,94,0.8)"
                    }}>
                      {recordingStatus.includes("Could not") || recordingStatus.includes("denied") || recordingStatus.includes("failed") ? recordingStatus : "Found: " + recordingStatus}
                    </div>
                  )}
                </div>

                {scanModalOpen && (
                  <div className="fixed inset-0 z-[999]" onClick={() => { scanCancelledRef.current = true; try { const mr: any = mediaRecorderRef.current as any; if (mr && mr.state === "recording") mr.stop(); } catch {}; setRecordingStatus(""); setScanCountdown(0); setScanModalOpen(false); setIsRecording(false); setScanStage("idle"); }} style={{ position: "fixed", inset: 0, width: "100vw", height: "100vh", background: "radial-gradient(ellipse at 50% 35%, rgba(30,40,80,0.5), rgba(4,4,12,0.98) 70%)", backdropFilter: "blur(12px)" }}>
                    {/* scattered stars */}
                    <div className="absolute inset-0" style={{ backgroundImage: "radial-gradient(1.5px 1.5px at 15% 25%, rgba(255,255,255,.7), transparent), radial-gradient(1px 1px at 55% 12%, rgba(255,255,255,.5), transparent), radial-gradient(2px 2px at 82% 65%, rgba(255,255,255,.6), transparent), radial-gradient(1px 1px at 40% 78%, rgba(255,255,255,.4), transparent), radial-gradient(1.5px 1.5px at 70% 45%, rgba(255,255,255,.55), transparent), radial-gradient(1px 1px at 25% 60%, rgba(255,255,255,.45), transparent), radial-gradient(2px 2px at 90% 20%, rgba(255,255,255,.5), transparent), radial-gradient(1px 1px at 8% 85%, rgba(255,255,255,.35), transparent)" }} />

                    {/* centered lyre + close button container */}
                    <div className="absolute inset-0 flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
                      <div className="relative" style={{ width: "min(420px, 60vw)", height: "min(520px, 70vh)" }}>
                        {/* lyre SVG */}
                        <svg viewBox="0 0 500 700" className="w-full h-full" style={{ filter: "drop-shadow(0 0 24px rgba(180,220,255,0.45))" }}>
                          <defs>
                            <linearGradient id="lyreGlow" x1="0" y1="0" x2="0.5" y2="1">
                              <stop offset="0%" stopColor="rgba(220,240,255,0.95)"/>
                              <stop offset="100%" stopColor="rgba(140,190,255,0.8)"/>
                            </linearGradient>
                          </defs>
                          {/* frame */}
                          <path d="M140 125 C80 165,65 290,105 400 C130 475,175 530,250 555 C325 530,370 475,395 400 C435 290,420 165,360 125" fill="none" stroke="url(#lyreGlow)" strokeWidth="5" strokeLinecap="round"/>
                          {/* left scroll */}
                          <path d="M130 125 C105 108,112 80,140 80 C162 80,170 100,158 118 C148 132,130 138,115 128" fill="none" stroke="url(#lyreGlow)" strokeWidth="4" strokeLinecap="round"/>
                          {/* right scroll */}
                          <path d="M370 125 C395 108,388 80,360 80 C338 80,330 100,342 118 C352 132,370 138,385 128" fill="none" stroke="url(#lyreGlow)" strokeWidth="4" strokeLinecap="round"/>
                          {/* crossbar */}
                          <path d="M150 155 L350 155" stroke="url(#lyreGlow)" strokeWidth="5" strokeLinecap="round"/>
                          {/* base */}
                          <path d="M200 560 Q250 580,300 560" stroke="url(#lyreGlow)" strokeWidth="4" fill="none" strokeLinecap="round"/>
                          {/* 7 strings */}
                          {Array.from({length: 7}).map((_,i) => {
                            const x1 = 190 + i * 20;
                            const x2 = 210 + i * 12;
                            return <line key={i} x1={x1} y1={160} x2={x2} y2={552} stroke="rgba(200,230,255,0.6)" strokeWidth={i === 3 ? 2.2 : 1.2}/>;
                          })}
                          {/* glow nodes */}
                          {[[140,125],[360,125],[250,555],[105,400],[395,400],[150,155],[350,155]].map((pt, i) => (
                            <circle key={i} cx={pt[0]} cy={pt[1]} r={i === 2 ? 6 : 4} fill="rgba(230,245,255,0.9)"/>
                          ))}
                        </svg>

                        {/* strum beam across strings */}
                        <div className={"absolute left-[36%] right-[26%] h-[3px] " + (scanStage !== "idle" ? "lyra-strum" : "")} style={{ top: "24%", background: "linear-gradient(90deg, transparent, rgba(220,240,255,0.95), transparent)", boxShadow: "0 0 14px rgba(200,230,255,0.7)" }} />

                        {/* close button floating top-right of lyre */}
                        <button type="button" onClick={() => { scanCancelledRef.current = true; try { const mr: any = mediaRecorderRef.current as any; if (mr && mr.state === "recording") mr.stop(); } catch {}; setRecordingStatus(""); setScanCountdown(0); setScanModalOpen(false); setIsRecording(false); setScanStage("idle"); }} className="absolute -top-4 -right-16 w-12 h-12 rounded-full flex items-center justify-center text-xl font-black transition-all hover:scale-110" style={{ background: "rgba(239,68,68,0.35)", border: "2px solid rgba(239,68,68,0.7)", color: "#ffe4e6", boxShadow: "0 0 20px rgba(239,68,68,0.3)" }}>X</button>
                      </div>
                    </div>

                    {/* status text at bottom */}
                    <div className="absolute left-0 right-0 bottom-12 text-center pointer-events-none">
                      <div className="text-xs tracking-[0.3em] font-bold" style={{ color: "rgba(180,220,255,0.7)" }}>LYRA SOUNDSCAN</div>
                      <div className="text-2xl font-black mt-2">{scanStage === "listening" ? "Listening..." : scanStage === "analyzing" ? "Analyzing audio..." : scanStage === "matched" ? "Match Found" : scanStage === "error" ? "No Match" : "Ready"}</div>
                      <div className="text-base mt-1" style={{ color: "rgba(255,255,255,0.6)" }}>{recordingStatus || (scanStage === "listening" ? `${scanCountdown}s remaining` : "Tap anywhere to cancel")}</div>
                      {scanStage === "listening" && (
                        <div className="mt-3 flex items-center justify-center gap-2">
                          <span className="text-xs" style={{ color: "rgba(180,220,255,0.5)" }}>MIC</span>
                          <div className="w-40 h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.1)" }}>
                            <div className="h-full rounded-full transition-all" style={{ width: `${audioLevel}%`, background: audioLevel > 50 ? "rgba(34,197,94,0.8)" : audioLevel > 20 ? "rgba(250,204,21,0.7)" : "rgba(239,68,68,0.6)" }} />
                          </div>
                          <span className="text-xs font-mono w-8" style={{ color: "rgba(255,255,255,0.4)" }}>{audioLevel}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {hasResults && searchError && (
                  <div className="px-3 py-2 rounded-lg text-sm font-bold mt-2" style={{ background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.25)", color: "rgba(239,68,68,0.95)" }}>
                    {searchError}
                  </div>
                )}

                {/* Search history + pinned */}
                {!hasResults && !loading && (searchHistory.length > 0 || pinnedQueries.length > 0) && (
                  <div className="flex gap-2 mt-2 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
                    {pinnedQueries.map((h) => (
                      <button key={`pin-${h}`} onClick={() => { setQuery(h); runSearch(h); }}
                        className="shrink-0 px-3 py-1 rounded-full text-xs transition-all"
                        style={{ background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.25)", color: "rgba(255,255,255,0.7)" }}>
                        📌 {h}
                      </button>
                    ))}
                    {searchHistory.filter(h => !pinnedQueries.includes(h)).slice(0, 4).map((h) => (
                      <button key={h} onClick={() => { setQuery(h); runSearch(h); }}
                        className="shrink-0 px-3 py-1 rounded-full text-xs transition-all"
                        style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.5)" }}>
                        {h}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* === IDLE STATE: welcome + chips === */}
              {!hasResults && !loading && !searchError && (
                <div className="flex-1 h-full flex flex-col items-center justify-start px-12 py-10 text-center animate-fade-up">
                  <p className="text-sm mb-3" style={{ color: "rgba(255,255,255,0.4)" }}>Quick actions</p>
                  <div className="w-full max-w-3xl mb-3">
                    <div className={"flex flex-col items-center gap-2 transition-opacity duration-300 " + (chipFade ? "opacity-100" : "opacity-0")}>
                      {/* Row 1: 1 pill (smallest) */}
                      <div className="flex justify-center gap-2">
                        {activeSuggestions.slice(0, 1).map((chip) => (
                          <button key={chip} onClick={() => handleChip(chip)}
                            className="suggestion-pill px-4 py-1.5 rounded-full text-xs font-semibold transition-all hover:scale-[1.06] hover:brightness-125"
                            style={{ background: "rgba(168,85,247,0.08)", border: "1px solid rgba(168,85,247,0.25)", color: "rgba(255,255,255,0.8)" }}>
                            {chip}
                          </button>
                        ))}
                      </div>
                      {/* Row 2: 2 pills (medium) */}
                      <div className="flex justify-center gap-2">
                        {activeSuggestions.slice(1, 3).map((chip) => (
                          <button key={chip} onClick={() => handleChip(chip)}
                            className="suggestion-pill px-5 py-2 rounded-full text-sm font-semibold transition-all hover:scale-[1.06] hover:brightness-125"
                            style={{ background: "rgba(168,85,247,0.10)", border: "1px solid rgba(168,85,247,0.3)", color: "rgba(255,255,255,0.85)" }}>
                            {chip}
                          </button>
                        ))}
                      </div>
                      {/* Row 3: 3 pills (largest) */}
                      <div className="flex justify-center gap-2 flex-wrap">
                        {activeSuggestions.slice(3, 6).map((chip) => (
                          <button key={chip} onClick={() => handleChip(chip)}
                            className="suggestion-pill px-5 py-2.5 rounded-full text-base font-semibold transition-all hover:scale-[1.06] hover:brightness-125"
                            style={{ background: "rgba(168,85,247,0.12)", border: "1px solid rgba(168,85,247,0.35)", color: "rgba(255,255,255,0.9)" }}>
                            {chip}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>



                  {showMusicMap && tasteDNA && (
                    <div className="mb-6 rounded-2xl p-5 relative overflow-hidden animate-in fade-in duration-500" style={{ background: "rgba(12,10,24,0.95)", border: "1px solid rgba(168,85,247,0.15)", minHeight: "320px" }}>
                      <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg font-bold">Your Music Constellation</h3>
                        <button onClick={() => setShowMusicMap(false)} className="text-xs px-3 py-1 rounded-full" style={{ background: "rgba(255,255,255,0.05)" }}>Close</button>
                      </div>
                      <div className="relative w-full" style={{ height: "280px" }}>
                        {tasteDNA.topGenres?.slice(0, 5).map((genre: string, gi: number) => {
                          const colors = ["#a855f7","#22c55e","#3b82f6","#f59e0b","#ef4444"];
                          const angle = (gi / 5) * Math.PI * 2 - Math.PI / 2;
                          const cx = 50 + Math.cos(angle) * 35;
                          const cy = 50 + Math.sin(angle) * 35;
                          return (
                            <div key={genre}>
                              <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 0 }}>
                                <line x1="50%" y1="50%" x2={`${cx}%`} y2={`${cy}%`} stroke={colors[gi]} strokeWidth="1" opacity="0.2" />
                              </svg>
                              <button onClick={() => runSearch(`${genre} artists`)}
                                className="absolute map-node-pulse flex items-center justify-center rounded-full cursor-pointer transition-all hover:scale-125 hover:z-10"
                                style={{ left: `${cx}%`, top: `${cy}%`, transform: "translate(-50%, -50%)", width: "70px", height: "70px", background: `${colors[gi]}20`, border: `2px solid ${colors[gi]}50`, animationDelay: `${gi * 0.5}s`, zIndex: 1 }}>
                                <span className="text-[10px] font-bold text-center leading-tight px-1" style={{ color: colors[gi] }}>{genre}</span>
                              </button>
                            </div>
                          );
                        })}
                        <div className="absolute rounded-full flex items-center justify-center"
                          style={{ left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: "50px", height: "50px", background: "rgba(168,85,247,0.3)", border: "2px solid rgba(168,85,247,0.6)", zIndex: 2 }}>
                          <span className="text-xs font-black" style={{ color: "#a855f7" }}>YOU</span>
                        </div>
                        {Array.from({ length: 15 }, (_, si) => (
                          <div key={`star-${si}`} className="absolute rounded-full" style={{ width: "2px", height: "2px", background: "rgba(255,255,255,0.2)", left: `${10 + Math.random() * 80}%`, top: `${10 + Math.random() * 80}%` }} />
                        ))}
                      </div>
                    </div>
                  )}

                  {/* AI DJ slide-up panel */}
                  <div className="fixed left-0 right-0 bottom-0 transition-all duration-700 ease-out"
                    style={{
                      transform: djMode ? "translateY(0)" : "translateY(100%)",
                      opacity: djMode ? 1 : 0,
                      zIndex: 9999,
                      pointerEvents: djMode ? "auto" : "none",
                    }}>
                    <div className="max-w-3xl mx-auto px-6 pb-8">
                      <div className="rounded-2xl p-6 dj-gradient" style={{ border: "1px solid rgba(34,197,94,0.2)", boxShadow: "0 -10px 60px rgba(0,0,0,0.5), 0 0 40px rgba(34,197,94,0.1)", backdropFilter: "blur(20px)" }}>
                        <div className="flex justify-between items-center mb-4">
                          <h3 className="text-lg font-bold flex items-center gap-2">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>
                            AI DJ Mode
                          </h3>
                          <button onClick={() => setDjMode(false)} className="text-xs px-3 py-1.5 rounded-full transition-all hover:scale-105" style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)" }}>Close</button>
                        </div>
                        <p className="text-sm mb-4" style={{ color: "rgba(255,255,255,0.5)" }}>Describe a vibe and I'll build you a mix</p>
                        <div className="flex gap-2 mb-4"
                          style={{
                            background: "rgba(20,20,25,0.98)",
                            border: "1px solid rgba(34,197,94,0.25)",
                            borderRadius: "18px",
                            padding: "6px",
                          }}>
                          <input value={djVibe} onChange={(e) => setDjVibe(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && handleDjMode()}
                            placeholder="Sunday morning cooking breakfast..."
                            className="flex-1 px-5 py-4 bg-transparent focus:outline-none"
                            style={{ color: "var(--fg)", fontSize: "16px" }}
                            autoFocus={djMode} />
                          <button onClick={handleDjMode} disabled={djBuilding}
                            className="px-6 py-3.5 text-sm font-bold rounded-xl transition-all hover:scale-105"
                            style={{ background: "rgba(34,197,94,0.2)", border: "1px solid rgba(34,197,94,0.3)", color: "#22c55e" }}>
                            {djBuilding ? "Mixing..." : "Mix"}
                          </button>
                        </div>
                        <div className="flex gap-2 flex-wrap">
                          {["Late night drive", "Coffee shop vibes", "Gym energy", "Rainy day chill", "House party", "Focus mode"].map(v => (
                            <button key={v} onClick={() => setDjVibe(v)}
                              className="px-3 py-1.5 rounded-full text-xs font-bold transition-all hover:scale-105"
                              style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>{v}</button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  

                  {/* Mood-Aware Recommendations */}
                  {moodRecs?.tracks?.length > 0 && (
                    <div className="w-full mb-6 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                      <div className="flex items-center justify-between mb-3 px-2">
                        <h3 className="text-lg font-bold flex items-center gap-2" style={{ color: "rgba(255,255,255,0.7)" }}>
                          <span style={{ color: "#3b82f6" }}>☀️</span> {moodRecs.mood?.context || "For You Right Now"}
                        </h3>
                        <span className="text-xs" style={{ color: "rgba(255,255,255,0.35)" }}>{moodRecs.mood?.description}</span>
                      </div>
                      <div className="flex gap-3 overflow-x-auto pb-2 pretty-horizontal-scroll" style={{ scrollbarWidth: "thin" }}>
                        {moodRecs.tracks.slice(0, 12).map((t: any, i: number) => (
                          <div key={`mood-${i}`} className="shrink-0 w-[160px] rounded-xl p-3 cursor-pointer transition-all hover:brightness-110"
                            style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}
                            onClick={() => runSearch(`analyze ${t.title} by ${t.artist}`)}>
                            {t.artwork && <img src={t.artwork} alt="" className="w-full aspect-square rounded-lg mb-2" loading="lazy" />}
                            <p className="text-xs font-bold truncate">{t.title}</p>
                            <p className="text-[10px] truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{t.artist}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Recommended Songs carousel */}
                  {dailyRecs.length > 0 && (
                    <div className="w-full mt-auto pt-8" style={{ borderTop: "1px solid rgba(255,255,255,0.10)" }}>
                      <div className="flex items-center justify-between mb-3 px-2">
                        <h3 className="text-lg font-bold" style={{ color: "rgba(255,255,255,0.7)" }}>Recommended Today</h3>
                        <div className="flex gap-1.5">
                          <button onClick={() => recRailRef.current?.scrollBy({ left: -260, behavior: "smooth" })}
                            className="w-6 h-6 rounded-full text-xs flex items-center justify-center"
                            style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>‹</button>
                          <button onClick={() => recRailRef.current?.scrollBy({ left: 260, behavior: "smooth" })}
                            className="w-6 h-6 rounded-full text-xs flex items-center justify-center"
                            style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>›</button>
                        </div>
                      </div>
                      <div ref={recRailRef} className="flex gap-4 overflow-x-auto pb-3 pretty-horizontal-scroll" style={{ scrollbarWidth: "thin" }}>
                        {dailyRecs.map((t: any, i: number) => (
                          <div key={`${t.id || t.title}-${i}`} className="shrink-0 w-[248px] rounded-xl p-3.5 transition-all hover:brightness-110 cursor-pointer"
                            style={{ background: playingPreview === (t.spotify_id || t.id) ? "rgba(168,85,247,0.12)" : "rgba(255,255,255,0.03)", border: playingPreview === (t.spotify_id || t.id) ? "1px solid rgba(168,85,247,0.3)" : "1px solid rgba(255,255,255,0.08)" }}
                            onClick={() => runSearch(`analyze ${t.title || t.name} by ${t.artist}`)}>
                            <div className="flex items-center gap-2.5 mb-2">
                              <div className="relative group/play shrink-0">
                                <img src={t.artwork || t.image || t.album?.images?.[0]?.url || t.artwork_url || ""} onError={(e) => { (e.target as HTMLImageElement).style.display="none"; }} alt=""
                                  className="w-12 h-12 rounded-lg object-cover" />
                                <div className="absolute inset-0 rounded-lg flex items-center justify-center opacity-0 group-hover/play:opacity-100 transition-all" style={{ background: "rgba(0,0,0,0.4)" }}>
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="white"><polygon points="8,5 19,12 8,19"/></svg>
                                </div>
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-bold truncate">{t.title || t.name}</div>
                                <div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{t.artist}</div>
                              </div>
                              <button onClick={(e) => { e.stopPropagation(); playTrack({ id: t.spotify_id || t.id, title: t.title || t.name, artist: t.artist, artwork: t.artwork, preview_url: t.preview_url }); }}
                                className="ml-auto px-2 py-1 rounded-md text-xs font-bold"
                                style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}>
                                Play
                              </button>
                            </div>
                            <div className="flex gap-1.5">
                              <button onClick={() => runSearch(`analyze ${(t.title || t.name)} by ${t.artist}`)}
                                className="text-[10px] px-2 py-1 rounded-md flex-1"
                                style={{ background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.25)", color: "var(--accent)" }}>Analyze</button>
                              <button onClick={(e) => { e.stopPropagation(); addToQueue({ title: t.title || t.name, artist: t.artist, artwork: t.artwork || t.image || t.album?.images?.[0]?.url, source: "user" }); }}
                                className="text-[10px] px-2 py-1 rounded-md flex-1"
                                style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}>+ Queue</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Recommended Albums */}
                  {dailyAlbums.length > 0 && (
                    <div className="w-full mt-6 pt-5" style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                      <div className="flex items-center justify-between mb-3 px-2">
                        <h3 className="text-lg font-bold" style={{ color: "rgba(255,255,255,0.7)" }}>Recommended Albums Today</h3>
                        <div className="flex gap-1.5">
                          <button onClick={() => albumRailRef.current?.scrollBy({ left: -260, behavior: "smooth" })}
                            className="w-7 h-7 rounded-full text-xs flex items-center justify-center"
                            style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>?</button>
                          <button onClick={() => albumRailRef.current?.scrollBy({ left: 260, behavior: "smooth" })}
                            className="w-7 h-7 rounded-full text-xs flex items-center justify-center"
                            style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>?</button>
                        </div>
                      </div>
                      <div ref={albumRailRef} className="flex gap-4 overflow-x-auto pb-3 pretty-horizontal-scroll" style={{ scrollbarWidth: "thin" }}>
                        {dailyAlbums.map((a: any, i: number) => (
                          <div key={`album-${a.name}-${i}`} className="shrink-0 w-[248px] rounded-xl p-3.5 transition-all hover:brightness-110 cursor-pointer"
                            style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}
                            onClick={() => openAlbumTracks(a.name, a.artist)}>
                            <div className="relative group/album">
                              {a.artwork && <img src={a.artwork} alt="" className="w-full h-[140px] rounded-lg object-cover mb-2" onError={(e) => { (e.target as HTMLImageElement).style.display="none"; }} />}
                              <button onClick={(e) => { e.stopPropagation(); openAlbumTracks(a.name, a.artist); }}
                                className="absolute bottom-4 right-2 w-12 h-12 rounded-full flex items-center justify-center opacity-0 group-hover/album:opacity-100 translate-y-2 group-hover/album:translate-y-0 transition-all duration-200 shadow-xl hover:scale-105"
                                style={{ background: "linear-gradient(135deg, #a855f7, #7c3aed)", boxShadow: "0 4px 15px rgba(168,85,247,0.4)" }}>
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><polygon points="8,5 19,12 8,19"/></svg>
                              </button>
                            </div>
                            <div className="text-sm font-bold truncate">{a.name}</div>
                            <div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{a.artist}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Recommended Artists */}
                  {dailyArtists.length > 0 && (
                    <div className="w-full mt-6 pt-5" style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                      <div className="flex items-center justify-between mb-3 px-2">
                        <h3 className="text-lg font-bold" style={{ color: "rgba(255,255,255,0.7)" }}>Recommended Artists Today</h3>
                        <div className="flex gap-1.5">
                          <button onClick={() => artistRailRef.current?.scrollBy({ left: -260, behavior: "smooth" })}
                            className="w-7 h-7 rounded-full text-xs flex items-center justify-center"
                            style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>?</button>
                          <button onClick={() => artistRailRef.current?.scrollBy({ left: 260, behavior: "smooth" })}
                            className="w-7 h-7 rounded-full text-xs flex items-center justify-center"
                            style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>?</button>
                        </div>
                      </div>
                      <div ref={artistRailRef} className="flex gap-4 overflow-x-auto pb-3 pretty-horizontal-scroll" style={{ scrollbarWidth: "thin" }}>
                        {dailyArtists.map((a: any, i: number) => (
                          <div key={`artist-${a.name || a.id}-${i}`} className="shrink-0 w-[248px] rounded-xl p-3.5 text-center transition-all hover:brightness-110 cursor-pointer"
                            style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}
                            onClick={() => openArtistProfile(a.id, a.name)}>
                            {(a.images?.[0]?.url || a.image) && <img src={a.images?.[0]?.url || a.image} alt="" className="w-24 h-24 rounded-full mx-auto mb-2.5 object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display="none"; }} />}
                            <div className="text-sm font-bold truncate">{a.name}</div>
                            <div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{(a.genres || []).slice(0, 2).join(", ") || "Artist"}</div>
                            <div className="mt-2 flex gap-1 justify-center">
                              <button onClick={(e) => { e.stopPropagation(); openArtistProfile(a.id, a.name); }}
                                className="px-2 py-1 rounded-md text-xs"
                                style={{ background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.25)", color: "var(--accent)" }}>Explore</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Music Map Constellation - inline */}
                  {tasteDNA && tasteDNA.topGenres?.length > 0 && (
                    <div className="w-full mt-6 pt-5 mb-2" style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                      <h3 className="text-lg font-bold mb-4 px-2 flex items-center gap-2" style={{ color: "rgba(255,255,255,0.7)" }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="1.5"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="5" r="1.5"/><circle cx="19" cy="5" r="1.5"/><circle cx="5" cy="19" r="1.5"/><circle cx="19" cy="19" r="1.5"/><line x1="12" y1="9" x2="5" y2="6.5" opacity="0.4"/><line x1="15" y1="12" x2="19" y2="5" opacity="0.4"/><line x1="12" y1="15" x2="5" y2="19" opacity="0.4"/><line x1="15" y1="14" x2="19" y2="19" opacity="0.4"/></svg>
                        Your Music Constellation
                      </h3>
                      <div className="relative w-full rounded-2xl overflow-hidden" style={{ height: "400px", background: "radial-gradient(ellipse at center, rgba(168,85,247,0.06) 0%, rgba(8,6,18,0.98) 60%)", border: "1px solid rgba(168,85,247,0.12)" }}>



                        

                        {/* Stellated Polyhedron Wireframe */}
                        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 200 200" style={{ zIndex: 0 }}>
                          <defs>
                            <radialGradient id="polyGlow" cx="50%" cy="50%" r="50%">
                              <stop offset="0%" stopColor="#a855f7" stopOpacity="0.15"/>
                              <stop offset="100%" stopColor="#a855f7" stopOpacity="0"/>
                            </radialGradient>
                            <filter id="wireGlow"><feGaussianBlur stdDeviation="1.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
                          </defs>

                          {/* Background glow */}
                          <circle cx="100" cy="100" r="80" fill="url(#polyGlow)"/>

                          {/* OUTER SHELL - icosahedron vertices projected to 2D */}
                          {(() => {
                            const outer = [
                              [100,18],[145,35],[160,82],[145,130],[118,158],
                              [82,158],[55,130],[40,82],[55,35],[100,65],
                              [130,75],[130,110],[100,135],[70,110],[70,75],
                              [100,48],[120,55],[135,95],[110,140],[90,140],
                              [65,95],[80,55],[100,100]
                            ];
                            const edges: [number,number][] = [
                              // Outer shell
                              [0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,8],[8,0],
                              [0,9],[1,10],[2,11],[3,12],[4,13],[5,13],[6,14],[7,14],[8,9],
                              // Inner shell connections
                              [9,10],[10,11],[11,12],[12,13],[13,14],[14,9],
                              // Cross braces
                              [0,15],[1,16],[2,17],[3,18],[4,19],[5,20],[6,20],[7,21],[8,15],
                              [15,16],[16,17],[17,18],[18,19],[19,20],[20,21],[21,15],
                              // Spokes to center
                              [9,22],[10,22],[11,22],[12,22],[13,22],[14,22],
                              [15,22],[16,22],[17,22],[18,22],[19,22],[20,22],[21,22],
                              // Extra depth lines
                              [0,12],[1,13],[2,14],[3,9],[4,10],[5,11],[6,9],[7,10],[8,11],
                              [0,16],[1,17],[2,18],[3,19],[4,20],[5,21],[6,15],[7,16],[8,17],
                              [15,10],[16,11],[17,12],[18,13],[19,14],[20,9],[21,10],
                              [0,22],[1,22],[2,22],[3,22],[4,22],[5,22],[6,22],[7,22],[8,22],
                            ];
                            const colors = ["rgba(168,85,247,","rgba(120,100,200,","rgba(80,70,160,","rgba(59,130,246,"];
                            return (
                              <g>
                                {/* Animated wireframe lines */}
                                {edges.map(([a,b], i) => {
                                  const depth = (a >= 15 || b >= 15) ? (a >= 22 || b >= 22 ? 3 : 2) : (a >= 9 || b >= 9) ? 1 : 0;
                                  const opBase = [0.55, 0.4, 0.3, 0.2][depth];
                                  const w = [2.5, 1.8, 1.2, 0.8][depth];
                                  const c = colors[depth];
                                  const dur = 4 + (i % 7) * 0.8;
                                  const dashDur = 6 + (i % 5) * 1.2;
                                  return (
                                    <line key={`e${i}`} x1={outer[a][0]} y1={outer[a][1]} x2={outer[b][0]} y2={outer[b][1]}
                                      stroke={`${c}${opBase})`} strokeWidth={w}
                                      filter={depth === 0 ? "url(#wireGlow)" : undefined}>
                                      <animate attributeName="opacity" values={`${opBase};${opBase*2.5};${opBase};${opBase*0.4};${opBase}`} dur={`${dur}s`} repeatCount="indefinite"/>
                                      <animate attributeName="stroke-dasharray" values={`0,300;${40+i%30},${10+i%15};0,300`} dur={`${dashDur}s`} repeatCount="indefinite"/>
                                    </line>
                                  );
                                })}
                                {/* Glowing vertex nodes */}
                                {outer.map(([x,y], i) => {
                                  const isOuter = i < 9;
                                  const isCenter = i === 22;
                                  const r = isCenter ? 0 : isOuter ? 3 : i < 15 ? 2.5 : 1.8;
                                  const c = isOuter ? "#a855f7" : i < 15 ? "#7c6bc4" : "#5046a0";
                                  if (isCenter) return null;
                                  return (
                                    <g key={`n${i}`}>
                                      <circle cx={x} cy={y} r={r * 2.5} fill={`${c}15`}>
                                        <animate attributeName="r" values={`${r*2};${r*3.5};${r*2}`} dur={`${2.5 + i%4 * 0.5}s`} repeatCount="indefinite"/>
                                      </circle>
                                      <circle cx={x} cy={y} r={r} fill={c} opacity={isOuter ? 0.9 : 0.5}>
                                        <animate attributeName="opacity" values={`${isOuter?0.9:0.5};${isOuter?1:0.8};${isOuter?0.9:0.5}`} dur={`${3 + i%3}s`} repeatCount="indefinite"/>
                                      </circle>
                                    </g>
                                  );
                                })}
                              </g>
                            );
                          })()}
                        </svg>

                        {/* Genre nodes */}
                        {tasteDNA.topGenres.slice(0, 5).map((genre: string, gi: number) => {
                          const colors = ["#a855f7","#22c55e","#3b82f6","#f59e0b","#ef4444"];
                          const n = Math.min(5, tasteDNA.topGenres.length);
                          const angle = (gi / n) * Math.PI * 2 - Math.PI / 2;
                          const cx = 50 + Math.cos(angle) * 33;
                          const cy = 50 + Math.sin(angle) * 33;
                          const color = colors[gi];
                          return (
                            <button key={`node-${genre}`} onClick={() => runSearch(`${genre} artists`)}
                              className="absolute constellation-node flex flex-col items-center justify-center rounded-full cursor-pointer transition-all hover:scale-130 hover:z-20"
                              style={{ "--node-color": color, left: `${cx}%`, top: `${cy}%`, transform: "translate(-50%, -50%)", width: "85px", height: "85px", background: `radial-gradient(circle, ${color}20 0%, ${color}08 70%, transparent 100%)`, border: `1.5px solid ${color}40`, animationDelay: `${gi * 0.7}s`, zIndex: 1 } as any}>
                              <span className="text-xs font-bold text-center leading-tight" style={{ color, textShadow: `0 0 10px ${color}60` }}>{genre}</span>
                              <span className="text-[9px] mt-0.5 font-semibold" style={{ color: `${color}80` }}>explore</span>
                            </button>
                          );
                        })}

                        {/* Lines connecting genre nodes + center */}
                        <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 2 }}>
                          {tasteDNA.topGenres.slice(0, 5).map((_g: string, gi: number) => {
                            const colors = ["#a855f7","#22c55e","#3b82f6","#f59e0b","#ef4444"];
                            const n = Math.min(5, tasteDNA.topGenres.length);
                            const a1 = (gi / n) * Math.PI * 2 - Math.PI / 2;
                            const x1 = 50 + Math.cos(a1) * 33;
                            const y1 = 50 + Math.sin(a1) * 33;
                            return (
                              <g key={`nlines-${gi}`}>
                                {/* Line to center (YOU) */}
                                <line x1={`${x1}%`} y1={`${y1}%`} x2="50%" y2="50%"
                                  stroke={colors[gi]} strokeWidth="2.5" filter="url(#wireGlow)">
                                  <animate attributeName="opacity" values="0.7;0.35;0.7;0.9;0.7" dur={`${3 + gi * 0.5}s`} repeatCount="indefinite"/>
                                  <animate attributeName="stroke-dasharray" values="0,500;80,20;0,500" dur={`${5 + gi * 0.7}s`} repeatCount="indefinite"/>
                                </line>
                                {/* Traveling pulse to center */}
                                <circle r="3.5" fill={colors[gi]}>
                                  <animate attributeName="cx" values={`${x1}%;50%;${x1}%`} dur={`${2.5 + gi * 0.4}s`} repeatCount="indefinite"/>
                                  <animate attributeName="cy" values={`${y1}%;50%;${y1}%`} dur={`${2.5 + gi * 0.4}s`} repeatCount="indefinite"/>
                                  <animate attributeName="opacity" values="1;0.3;1" dur={`${2.5 + gi * 0.4}s`} repeatCount="indefinite"/>
                                </circle>
                                {/* Lines to other genre nodes */}
                                {tasteDNA.topGenres.slice(0, 5).map((_g2: string, gj: number) => {
                                  if (gj <= gi) return null;
                                  const a2 = (gj / n) * Math.PI * 2 - Math.PI / 2;
                                  const x2 = 50 + Math.cos(a2) * 33;
                                  const y2 = 50 + Math.sin(a2) * 33;
                                  const mid = gi + gj;
                                  return (
                                    <g key={`nl-${gi}-${gj}`}>
                                      <line x1={`${x1}%`} y1={`${y1}%`} x2={`${x2}%`} y2={`${y2}%`}
                                        stroke={colors[gi]} strokeWidth="2">
                                        <animate attributeName="opacity" values="0.5;0.85;0.5;0.3;0.5" dur={`${4 + mid * 0.3}s`} repeatCount="indefinite"/>
                                        <animate attributeName="stroke-dasharray" values="0,300;50,15,50,185;0,300" dur={`${6 + mid * 0.4}s`} repeatCount="indefinite"/>
                                      </line>
                                      {/* Ghost line counter-phase */}
                                      <line x1={`${x1}%`} y1={`${y1}%`} x2={`${x2}%`} y2={`${y2}%`}
                                        stroke={colors[gj]} strokeWidth="1">
                                        <animate attributeName="opacity" values="0.25;0.6;0.25" dur={`${3.5 + mid * 0.2}s`} repeatCount="indefinite"/>
                                      </line>
                                    </g>
                                  );
                                })}
                              </g>
                            );
                          })}
                        </svg>

                        {/* Center node: YOU */}
                        <div className="absolute constellation-center rounded-full flex flex-col items-center justify-center"
                          style={{ left: "50%", top: "50%", transform: "translate(-50%, -50%)", width: "64px", height: "64px", background: "radial-gradient(circle, rgba(168,85,247,0.25) 0%, rgba(168,85,247,0.05) 100%)", border: "2px solid rgba(168,85,247,0.5)", zIndex: 3, boxShadow: "0 0 40px rgba(168,85,247,0.15), inset 0 0 20px rgba(168,85,247,0.1)" }}>
                          <span className="text-sm font-black" style={{ color: "#a855f7", textShadow: "0 0 12px rgba(168,85,247,0.5)" }}>YOU</span>
                        </div>


                      </div>
                    </div>
                  )}

                  {/* Try Something New */}
                  {trySomethingNew.length > 0 && (
                    <div className="w-full mt-6 pt-5" style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                      <div className="flex items-center justify-between mb-3 px-2">
                        <h3 className="text-lg font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>Try Something New</h3>
                        <div className="text-xs" style={{ color: "rgba(255,255,255,0.45)" }}>Genres outside your usual taste \u00b7 24 fresh picks</div>
                      </div>
                      <div ref={tryNewRailRef} className="flex gap-4 overflow-x-auto pb-3 pretty-horizontal-scroll" style={{ scrollbarWidth: "thin" }}>
                        {trySomethingNew.map((t: any, i: number) => (
                          <div key={`new-${t.id || i}`} className="shrink-0 w-[248px] rounded-xl p-3.5 transition-all hover:brightness-110 cursor-pointer"
                            style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}
                            onClick={() => runSearch(`analyze ${t.title} by ${t.artist}`)}>
                            <div className="relative group/tryplay">
                              {t.artwork && <img src={t.artwork} alt="" className="w-full h-[130px] rounded-lg object-cover mb-2" loading="lazy" />}
                              <button onClick={(e) => { e.stopPropagation(); playTrack({ id: t.id, title: t.title, artist: t.artist, artwork: t.artwork, preview_url: t.preview_url }); }}
                                className="absolute bottom-4 right-2 w-10 h-10 rounded-full flex items-center justify-center opacity-0 group-hover/tryplay:opacity-100 translate-y-2 group-hover/tryplay:translate-y-0 transition-all duration-200 shadow-xl hover:scale-105"
                                style={{ background: "linear-gradient(135deg, #a855f7, #7c3aed)", boxShadow: "0 4px 15px rgba(168,85,247,0.4)" }}>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="white"><polygon points="8,5 19,12 8,19"/></svg>
                              </button>
                            </div>
                            <div className="text-sm font-bold truncate">{t.title}</div>
                            <div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.55)" }}>{t.artist}</div>
                            <div className="text-[11px] mt-1" style={{ color: "var(--accent)" }}>{t.genre_hint}</div>
                            <div className="mt-2 flex gap-2">
                              <button onClick={(e) => { e.stopPropagation(); playTrack({ id: t.id, title: t.title, artist: t.artist, artwork: t.artwork, preview_url: t.preview_url }); }}
                                className="px-2.5 py-1 rounded-md text-[11px] font-bold"
                                style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}>Play</button>
                              <button onClick={(e) => { e.stopPropagation(); runSearch(`analyze ${t.title} by ${t.artist}`); }}
                                className="px-2.5 py-1 rounded-md text-[11px] font-bold"
                                style={{ background: "rgba(168,85,247,0.12)", color: "var(--accent)", border: "1px solid rgba(168,85,247,0.22)" }}>Analyze</button>
                              <button onClick={(e) => { e.stopPropagation(); addToQueue({ title: t.title, artist: t.artist, artwork: t.artwork, source: "user" }); }}
                                className="px-2.5 py-1 rounded-md text-[11px] font-bold"
                                style={{ background: "rgba(59,130,246,0.12)", color: "#60a5fa", border: "1px solid rgba(59,130,246,0.22)" }}>+ Queue</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Cross-Platform Trending */}
                  {crossTrending?.tracks?.length > 0 && (
                    <div className="w-full mt-6 pt-5" style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                      <div className="flex items-center justify-between mb-3 px-2">
                        <h3 className="text-lg font-bold flex items-center gap-2" style={{ color: "rgba(255,255,255,0.7)" }}>
                          <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping" style={{ background: "#22c55e" }}></span><span className="relative inline-flex rounded-full h-2.5 w-2.5" style={{ background: "#22c55e" }}></span></span>
                          Trending Across Platforms
                        </h3>
                        <span className="text-[10px]" style={{ color: "rgba(255,255,255,0.3)" }}>Spotify · Apple Music · YouTube</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {crossTrending.tracks.slice(0, 10).map((t: any, i: number) => (
                          <div key={`ct-${i}`} className="flex items-center gap-2.5 p-2.5 rounded-xl cursor-pointer transition-all hover:brightness-110"
                            style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.05)" }}
                            onClick={() => runSearch(`analyze ${t.title} by ${t.artist}`)}>
                            {t.artwork && <img src={t.artwork} alt="" className="w-10 h-10 rounded-lg" loading="lazy" />}
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-bold truncate">{t.title}</p>
                              <p className="text-[10px] truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{t.artist}</p>
                            </div>
                            <div className="text-right shrink-0">
                              <span className="text-xs font-bold" style={{ color: t.platform_count >= 3 ? "#22c55e" : t.platform_count >= 2 ? "#f59e0b" : "rgba(255,255,255,0.5)" }}>{t.heat_score}</span>
                              <p className="text-[8px]" style={{ color: "rgba(255,255,255,0.25)" }}>{t.platform_count}x platform</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Trending Music Videos */}
                  {youtubePreviews.length > 0 && (
                    <div className="w-full mt-10 pt-7" style={{ borderTop: "1px solid rgba(255,255,255,0.10)" }}>
                      <div className="flex items-center justify-between mb-4 px-2">
                        <h3 className="text-xl font-bold" style={{ color: "rgba(255,255,255,0.82)" }}>Trending Music Videos</h3>
                        <div className="text-sm" style={{ color: "rgba(255,255,255,0.5)" }}>Explore what's hot on YouTube right now</div>
                      </div>

                      <div className="flex gap-3 overflow-x-auto pb-2 pretty-horizontal-scroll" style={{ scrollbarWidth: "thin" }}>
                        {youtubePreviews.map((v:any, i:number) => (
                          <div key={`yt-${v.video_id}-${i}`}
                            className="shrink-0 w-[260px] rounded-xl p-3"
                            style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.10)" }}
                            onClick={() => setYoutubeNowPlaying((cur:any) => cur?.video_id === v.video_id ? null : v)}>
                            <div className="mb-2 flex items-center justify-between">
                              <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(255,0,0,0.15)", color: "#ff7b7b", border: "1px solid rgba(255,0,0,0.35)" }}>#{i+1} Trending</span>
                              {typeof v.views === "number" && <span className="text-[11px]" style={{ color: "rgba(255,255,255,0.55)" }}>{Math.round(v.views/1000)}K views</span>}
                            </div>
                            <div className="w-full rounded-lg overflow-hidden mb-2 relative" style={{ background: "rgba(0,0,0,0.25)", aspectRatio: "9/14" }}>
                              {youtubeNowPlaying?.video_id === v.video_id ? (
                                <iframe
                                  src={v.embed_url || `https://www.youtube.com/embed/${v.video_id}?autoplay=1&mute=1&rel=0&playsinline=1`}
                                  allow="autoplay; encrypted-media"
                                  allowFullScreen
                                  className="absolute inset-0 w-full h-full"
                                  style={{ border: "none" }}
                                />
                              ) : v.thumbnail ? (
                                <img src={v.thumbnail} alt="" className="w-full h-full object-cover" loading="lazy" />
                              ) : (
                                <div className="w-full h-full" />
                              )}
                            </div>
                            <div className="text-sm font-bold line-clamp-2 mb-1">{v.title || v.seed_query}</div>
                            <div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.6)" }}>{v.channel || "YouTube"}</div>
                            <div className="mt-3 flex gap-2">
                              <button onClick={() => { setYoutubeNowPlaying(v); playInMiniPlayer(v.video_id, v.title || "", v.channel || "", v.thumbnail || ""); }}
                                className="px-2.5 py-1 rounded-md text-xs font-bold"
                                style={{ background: "rgba(255,0,0,0.16)", border: "1px solid rgba(255,0,0,0.35)", color: "#ff6b6b" }}>Play Video</button>
                              <a href={v.url} target="_blank" rel="noopener noreferrer"
                                className="px-2.5 py-1 rounded-md text-xs font-bold"
                                style={{ background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.14)" }}>YouTube \u2197</a>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* === LOADING STATE: inside canvas === */}
              {loading && (
                <div className="flex-1 py-8 animate-fade-up">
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
                  <div className="text-4xl mb-3 opacity-40">⚠️</div>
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
                <div className="px-5 pb-6 animate-fade-up">
                  {/* Back button - hidden for album (has its own) */}
                  {results?.intent !== "album_tracks" && (
                    <button onClick={() => { setResults(null); setSpotifyResults([]); setQuery(""); inputRef.current?.focus(); }}
                      className="flex items-center gap-2 mb-4 text-base font-bold transition-all hover:opacity-80" style={{ color: "rgba(255,255,255,0.6)" }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M19 12H5"/><polyline points="12 19 5 12 12 5"/>
                      </svg>
                      Back to Search
                    </button>
                  )}

                  {/* Mode chips - hidden for album view */}
                  <div className="mb-4 flex flex-wrap gap-1.5" style={{ display: results?.intent === "album_tracks" ? "none" : undefined }}>
                    {[
                      { id: "auto", label: "Auto" }, { id: "ask", label: "Ask" }, { id: "tracks", label: "Tracks" },
                      { id: "artists", label: "Artists" }, { id: "discover", label: "Discover" },
                      { id: "profiles", label: "Profiles" }, { id: "playlists", label: "Playlists" },
                    ].map((m) => (
                      <button key={`post-${m.id}`} type="button"
                        onClick={() => { setSearchMode(m.id as any); runSearch(query); }}
                        className="px-3.5 py-1.5 rounded-full text-sm font-bold transition-all"
                        style={{
                          background: searchMode === m.id ? "rgba(168,85,247,0.2)" : "rgba(255,255,255,0.03)",
                          border: searchMode === m.id ? "1px solid rgba(168,85,247,0.4)" : "1px solid rgba(255,255,255,0.08)",
                          color: searchMode === m.id ? "white" : "rgba(255,255,255,0.6)",
                        }}>
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {relatedQueries.length > 0 && results?.intent !== "album_tracks" && (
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
                    <div className="flex-1"><ArtistProfileView profile={artistProfile} onPlay={playTrack} onAnalyze={runSearch} onExploreArtist={(id: string) => openArtistProfile(id)} /></div>
                  )}

                  {/* Deep Analysis View */}
                  {!artistProfile && results?.sections && !["lyrics_search","mood_playlist","release_radar","music_roast","song_bridge","concert_predict","sample_detection","listening_timeline","music_quiz","taste_match","bpm_match","playlist_surgery"].includes(results?.intent) && (<>
                    <div className="flex-1"><AnalysisView results={results} onPlay={playTrack} /></div>

                    {/* Lyrics Analysis + Sample Detection */}
                    {results?.track?.title && results?.track?.artist && (
                      <div className="mt-4 flex gap-2 flex-wrap">
                        <button onClick={() => analyzeLyrics(results.track.title, results.track.artist)} disabled={lyricsLoading}
                          className="px-4 py-2 rounded-xl text-xs font-bold transition-all hover:scale-[1.02]"
                          style={{ background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.2)", color: "#22c55e" }}>
                          {lyricsLoading ? "Analyzing..." : "📝 Deep Lyrics Analysis"}</button>
                        <button onClick={() => detectSamples(results.track.title, results.track.artist)} disabled={samplesLoading}
                          className="px-4 py-2 rounded-xl text-xs font-bold transition-all hover:scale-[1.02]"
                          style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)", color: "#ef4444" }}>
                          {samplesLoading ? "Detecting..." : "🔗 Find Samples"}</button>
                      </div>
                    )}

                    {/* Lyrics Result */}
                    {lyricsResult?.analysis && (
                      <div className="mt-4 rounded-xl p-4" style={{ background: "rgba(34,197,94,0.05)", border: "1px solid rgba(34,197,94,0.15)" }}>
                        <h4 className="text-sm font-bold mb-2 flex items-center gap-2" style={{ color: "#22c55e" }}>📝 Lyrics Analysis</h4>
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
                        <h4 className="text-sm font-bold mb-2 flex items-center gap-2" style={{ color: "#ef4444" }}>🔗 Sample Connections ({samplesResult.total_connections})</h4>
                        {samplesResult.summary?.samples_used?.length > 0 && (
                          <div className="mb-2">
                            <p className="text-[10px] font-bold mb-1" style={{ color: "#f59e0b" }}>Contains samples of:</p>
                            {samplesResult.summary.samples_used.map((s: any, i: number) => (
                              <p key={i} className="text-xs ml-2 cursor-pointer hover:underline" style={{ color: "rgba(255,255,255,0.6)" }}
                                onClick={() => runSearch(`analyze ${s.title} by ${s.artist}`)}>• {s.title} — {s.artist}</p>
                            ))}
                          </div>
                        )}
                        {samplesResult.summary?.sampled_by?.length > 0 && (
                          <div className="mb-2">
                            <p className="text-[10px] font-bold mb-1" style={{ color: "#22c55e" }}>Was sampled in:</p>
                            {samplesResult.summary.sampled_by.map((s: any, i: number) => (
                              <p key={i} className="text-xs ml-2 cursor-pointer hover:underline" style={{ color: "rgba(255,255,255,0.6)" }}
                                onClick={() => runSearch(`analyze ${s.title} by ${s.artist}`)}>• {s.title} — {s.artist}</p>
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
                              <h2 className="text-xl font-bold">{results.track?.title}</h2>
                              <p className="text-sm" style={{ color: "rgba(255,255,255,0.55)" }}>{results.track?.artist}</p>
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

                        <p className="text-base leading-relaxed mb-4" style={{ color: "rgba(255,255,255,0.8)" }}>{results.answer}</p>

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
                            <h4 className="text-base font-bold mb-2">🕒 Listening Time Behavior</h4>
                            <div className="grid grid-cols-2 gap-2 mb-3">
                              <div className="p-3 rounded-lg" style={{ background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.2)" }}>
                                <p className="text-xs" style={{ color: "rgba(255,255,255,0.6)" }}>Late-night share</p>
                                <p className="text-2xl font-black" style={{ color: "var(--accent)" }}>{results.time_of_day.night_percentage}%</p>
                              </div>
                              <div className="p-3 rounded-lg" style={{ background: "rgba(59,130,246,0.1)", border: "1px solid rgba(59,130,246,0.2)" }}>
                                <p className="text-xs" style={{ color: "rgba(255,255,255,0.6)" }}>Peak hour</p>
                                <p className="text-2xl font-black" style={{ color: "#60a5fa" }}>{results.time_of_day.peak_hour}:00</p>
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
                                <h4 className="text-base font-bold">🎤 Similar Artists</h4>
                                <div className="flex gap-1">
                                  <button onClick={() => moveSimilarCarousel(-1)} className="px-2 py-0.5 rounded text-xs" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>←</button>
                                  <button onClick={() => moveSimilarCarousel(1)} className="px-2 py-0.5 rounded text-xs" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>→</button>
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
                            <h4 className="text-base font-bold mb-3">🎵 Your Top Tracks</h4>
                            <div className="space-y-1.5">
                              {results.top_tracks.map((t: any, i: number) => (
                                <div key={t.spotify_id + i} className="flex items-center gap-3 p-3 rounded-lg transition-all cursor-pointer"
                                  draggable
                                  onDragStart={(e) => { e.dataTransfer.setData("application/json", JSON.stringify({ id: t.spotify_id || t.id || "", title: t.name || t.title || "", artist: t.artist || "" })); }}
                                  style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)" }}
                                  onClick={() => runSearch(`analyze ${t.name} by ${t.artist}`)}>
                                  <span className="text-sm font-mono w-8 text-right font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>{String(i + 4).padStart(2, "0")}</span>
                                  {t.image && <img src={t.image} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" />}
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-bold truncate">{t.name}</p>
                                    <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{t.artist}</p>
                                  </div>
                                  <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(168,85,247,0.1)", color: "var(--accent)" }}>Analyze →</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Recommended Tracks */}
                        {results.recommended_tracks && results.recommended_tracks.length > 0 && (
                          <div className="mt-4 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                            <h4 className="text-base font-bold mb-3">✨ Recommended For You</h4>
                            <div className="space-y-1.5">
                              {results.recommended_tracks.map((t: any, i: number) => (
                                <div key={t.spotify_id + i} className="flex items-center gap-3 p-3 rounded-lg transition-all cursor-pointer"
                                  draggable
                                  onDragStart={(e) => { e.dataTransfer.setData("application/json", JSON.stringify({ id: t.spotify_id || t.id || "", title: t.name || t.title || "", artist: t.artist || "" })); }}
                                  style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)" }}
                                  onClick={() => runSearch(`analyze ${t.name} by ${t.artist}`)}>
                                  <span className="text-sm font-mono w-8 text-right font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>{String(i + 4).padStart(2, "0")}</span>
                                  {t.image && <img src={t.image} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" />}
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-bold truncate">{t.name}</p>
                                    <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{t.artist}</p>
                                  </div>
                                  <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(34,197,94,0.1)", color: "#22c55e" }}>Discover →</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Hero cards for top results */}
                        {results.results && results.results.length > 0 && (
                          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-4 animate-in slide-in-from-bottom-4 duration-500">
                            {results.results.slice(0, 3).map((t: any, i: number) => (
                              <button key={`hero-${t.spotify_id || i}`}
                                onClick={() => t.spotify_id ? runSearch(`analyze ${t.title || t.name} by ${t.artist}`) : null}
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
                              <div key={t.spotify_id || t.name + i} className="group flex items-center gap-3 p-3 rounded-lg transition-all cursor-pointer hover:brightness-110"
                                draggable
                                  onDragStart={(e) => { e.dataTransfer.setData("application/json", JSON.stringify({ id: t.spotify_id || t.id || "", title: t.name || t.title || "", artist: t.artist || "" })); }}
                                  style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)" }}
                                onClick={() => t.spotify_id ? runSearch(`analyze ${t.title || t.name} by ${t.artist}`) : null}>
                                <span className="text-sm font-mono w-8 text-right font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>{String(i + 4).padStart(2, "0")}</span>
                                {t.image && <img src={t.image} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" />}
                                <div className="flex-1 min-w-0">
                                  <p className="text-lg font-bold truncate">{t.title || t.name}</p>
                                  {t.artist && <p className="text-base truncate" style={{ color: "rgba(255,255,255,0.6)" }}>{t.artist}</p>}
                                  {t.genres && <p className="text-[10px] truncate mt-0.5" style={{ color: "var(--accent)" }}>{t.genres.join(" · ")}</p>}
                                </div>
                                {/* Waveform preview on hover */}
                                <div className="hidden sm:flex items-end gap-[2px] h-6 opacity-0 group-hover:opacity-100 transition-opacity mr-2">
                                  {Array.from({ length: 5 }, (_, bi) => (
                                    <div key={bi} className="w-[3px] rounded-full waveform-bar" style={{ height: `${40 + Math.sin(bi * 1.2) * 40}%`, background: "var(--accent)", animationDelay: `${bi * 0.1}s` }} />
                                  ))}
                                </div>
                                {t.popularity && <span className="text-sm font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>{t.popularity}</span>}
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
                            <h4 className="text-sm font-bold mb-2">📝 Lyrics</h4>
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
                            <h4 className="text-sm font-bold mb-2">🎪 Upcoming Shows</h4>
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

                  {/* Spotify track/artist list results */}
                  {spotifyResults.length > 0 && (
                    <div>
                      {(() => {
                        const isArtistList = spotifyResults[0]?._entityType === "artist" || searchMode === "artists";
                        return (
                          <>
                            {/* Non-album header */}
                            {results?.intent !== "album_tracks" && (
                              <div className="flex items-center justify-between mb-3">
                                <h2 className="text-xl font-bold">{isArtistList ? "Artists" : "Tracks"}</h2>
                                <span className="text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>{applySmartFilters(spotifyResults).length} results</span>
                              </div>
                            )}

                            {/* ===== SPOTIFY-STYLE ALBUM PAGE ===== */}
                            {results?.intent === "album_tracks" && results?.album && (
                              <div className="mb-4">
                                {/* Back button */}
                                {albumHistory.length > 0 && (
                                  <button onClick={() => { const prev = albumHistory[albumHistory.length - 1]; setAlbumHistory(h => h.slice(0, -1)); runSearch(prev); }}
                                    className="flex items-center gap-1.5 mb-4 text-sm font-bold transition-all hover:underline"
                                    style={{ color: "rgba(255,255,255,0.5)" }}>
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="15,18 9,12 15,6"/></svg>
                                    Back
                                  </button>
                                )}

                                {/* Hero: Album art + info with gradient bg */}
                                <div className="relative rounded-2xl overflow-hidden mb-5" style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.15) 0%, rgba(12,10,24,0.95) 60%)" }}>
                                  <div className="flex items-end gap-6 p-6">
                                    {(results.album.images?.[0] || spotifyResults?.[0]?.album?.images?.[0]) ? (
                                      <img src={results.album.images?.[0]?.url || spotifyResults[0]?.album?.images?.[0]?.url} alt="" className="w-[200px] h-[200px] rounded-xl shadow-2xl shrink-0" style={{ boxShadow: "0 8px 40px rgba(0,0,0,0.5)" }} loading="lazy" />
                                    ) : (
                                      <div className="w-[200px] h-[200px] rounded-xl flex items-center justify-center text-5xl shrink-0" style={{ background: "rgba(168,85,247,0.1)" }}>&#127925;</div>
                                    )}
                                    <div className="flex-1 min-w-0 pb-1">
                                      <p className="text-[11px] font-bold tracking-widest mb-1" style={{ color: "rgba(168,85,247,0.7)" }}>ALBUM</p>
                                      <h1 className="text-4xl font-black leading-tight mb-2 truncate" style={{ letterSpacing: "-0.02em" }}>{results.album.name}</h1>
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <button onClick={() => openArtistProfile(results.album.artists?.[0]?.id, results.album.artists?.[0]?.name)}
                                          className="text-sm font-bold hover:underline" style={{ color: "rgba(255,255,255,0.9)" }}>
                                          {results.album.artists?.map((a:any)=>a.name).join(", ")}
                                        </button>
                                        {results.album.release_date && (
                                          <span className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>&middot; {results.album.release_date.slice(0,4)}</span>
                                        )}
                                        <span className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>&middot; {spotifyResults.length} songs</span>
                                        <span className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>&middot; {Math.floor(spotifyResults.reduce((a:number,t:any) => a + (t.duration_ms || 0), 0) / 60000)} min</span>
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                {/* Action buttons row */}
                                <div className="flex items-center gap-3 mb-5">
                                  {/* Play All - big purple circle */}
                                  <button onClick={() => { const tracks = shuffleMode ? [...spotifyResults].sort(() => Math.random() - 0.5) : spotifyResults; if (tracks[0]) playTrack({ id: tracks[0].id, title: tracks[0].name, artist: tracks[0].artists?.map((a:any)=>a.name).join(", "), artwork: tracks[0].album?.images?.[0]?.url, preview_url: tracks[0].preview_url }); }}
                                    className="w-14 h-14 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95"
                                    style={{ background: "linear-gradient(135deg, #a855f7, #7c3aed)", boxShadow: "0 4px 20px rgba(168,85,247,0.3)" }}>
                                    <svg width="24" height="24" viewBox="0 0 24 24" fill="white"><polygon points="8,5 19,12 8,19"/></svg>
                                  </button>
                                  {/* Shuffle */}
                                  <button onClick={() => setShuffleMode(!shuffleMode)}
                                    className="w-10 h-10 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95"
                                    style={{ background: shuffleMode ? "rgba(168,85,247,0.2)" : "transparent", color: shuffleMode ? "#a855f7" : "rgba(255,255,255,0.5)" }}>
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="16,3 21,3 21,8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21,16 21,21 16,21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>
                                  </button>
                                  {/* Save */}
                                  <button className="w-10 h-10 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95"
                                    style={{ color: "rgba(255,255,255,0.5)" }}>
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                                  </button>
                                  {/* Analyze Album */}
                                  <button onClick={() => runSearch(`analyze album ${results.album.name} by ${results.album.artists?.[0]?.name || ""}`)}
                                    className="w-10 h-10 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95"
                                    style={{ color: "rgba(255,255,255,0.5)" }} title="AI Analyze Album">
                                    <span style={{ fontSize: "18px" }}>&#129504;</span>
                                  </button>
                                </div>

                                {/* Column headers */}
                                <div className="flex items-center gap-4 px-4 pb-2 mb-1" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                                  <span className="w-8 text-right text-xs font-bold" style={{ color: "rgba(255,255,255,0.35)" }}>#</span>
                                  <span className="flex-1 text-xs font-bold ml-14" style={{ color: "rgba(255,255,255,0.35)" }}>Title</span>
                                  <span className="w-[200px] text-xs font-bold hidden sm:block" style={{ color: "rgba(255,255,255,0.35)" }}>Artist</span>
                                  <span className="w-8 flex items-center justify-center" style={{ color: "rgba(255,255,255,0.35)" }}>
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg>
                                  </span>
                                </div>

                                {/* Track list */}
                                <div className="space-y-0" onClick={() => albumTrackMenu && setAlbumTrackMenu(null)}>
                                  {(shuffleMode ? [...spotifyResults].sort(() => Math.random() - 0.5) : spotifyResults).map((track: any, i: number) => (
                                    <div key={track.id || i}
                                      className="flex items-center gap-4 px-4 py-3 rounded-lg group cursor-pointer transition-all hover:bg-white/[0.04]"
                                      onClick={() => playTrack({ id: track.id, spotify_id: track.id, title: track.name, name: track.name, artist: track.artists?.map((a:any)=>a.name).join(", ") || "", artwork: track.album?.images?.[0]?.url, preview_url: track.preview_url })}>
                                      {/* Number / Play icon */}
                                      <div className="w-8 text-right shrink-0">
                                        <span className="text-base font-mono font-bold group-hover:hidden" style={{ color: "rgba(255,255,255,0.4)" }}>{i + 1}</span>
                                        <svg className="hidden group-hover:block ml-auto" width="18" height="18" viewBox="0 0 24 24" fill="#a855f7"><polygon points="6,3 20,12 6,21"/></svg>
                                      </div>
                                      {/* Track artwork */}
                                      {(track.album?.images?.[0]?.url || results.album?.images?.[0]?.url || spotifyResults?.[0]?.album?.images?.[0]?.url) && (
                                        <img src={track.album?.images?.[0]?.url || results.album?.images?.[0]?.url || spotifyResults[0]?.album?.images?.[0]?.url} alt="" className="w-11 h-11 rounded-lg shrink-0" loading="lazy" />
                                      )}
                                      {/* Title + explicit badge */}
                                      <div className="flex-1 min-w-0">
                                        <p className="text-base font-bold truncate leading-tight">{track.name}</p>
                                        <div className="flex items-center gap-1.5 mt-0.5">
                                          {track.explicit && <span className="inline-block px-1 py-0 rounded text-[8px] font-black" style={{ background: "rgba(255,255,255,0.15)", color: "rgba(255,255,255,0.6)", lineHeight: "14px" }}>E</span>}
                                          <p className="text-sm truncate sm:hidden" style={{ color: "rgba(255,255,255,0.4)" }}>{track.artists?.map((a:any)=>a.name).join(", ")}</p>
                                        </div>
                                      </div>
                                      {/* Artist (hidden on small screens) */}
                                      <div className="w-[200px] hidden sm:block min-w-0">
                                        <p className="text-sm truncate" style={{ color: "rgba(255,255,255,0.45)" }}>
                                          {track.artists?.map((a:any)=>a.name).join(", ")}
                                        </p>
                                      </div>
                                      {/* Heart on hover */}
                                      <button onClick={(e) => { e.stopPropagation(); handleSaveTrack(track.id); }}
                                        className="w-8 h-8 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all hover:scale-110"
                                        style={{ color: savedTracks.has(track.id) ? "#a855f7" : "rgba(255,255,255,0.4)" }}>
                                        {savedTracks.has(track.id) ? "♥" : "♡"}
                                      </button>
                                      {/* Duration */}
                                      <span className="w-14 text-right text-sm font-mono shrink-0" style={{ color: "rgba(255,255,255,0.4)" }}>
                                        {track.duration_ms ? `${Math.floor(track.duration_ms / 60000)}:${String(Math.floor((track.duration_ms % 60000) / 1000)).padStart(2, "0")}` : "--"}
                                      </span>
                                      {/* ⋯ More menu */}
                                      <div className="relative opacity-0 group-hover:opacity-100 transition-all shrink-0">
                                        <button onClick={(e) => { e.stopPropagation(); setAlbumTrackMenu(albumTrackMenu === track.id ? null : track.id); }}
                                          className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 transition-all"
                                          style={{ color: "rgba(255,255,255,0.5)" }}>
                                          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
                                        </button>
                                        {albumTrackMenu === track.id && (
                                          <div className="absolute right-0 top-10 z-50 w-56 rounded-xl py-1.5 shadow-2xl"
                                            style={{ background: "rgba(22,20,30,0.98)", border: "1px solid rgba(255,255,255,0.08)", backdropFilter: "blur(24px)", boxShadow: "0 8px 40px rgba(0,0,0,0.6)" }}>
                                            <button onClick={(e) => { e.stopPropagation(); setAlbumTrackMenu(null); addToQueue({ title: track.name, artist: track.artists?.map((a:any)=>a.name).join(", ") || "", artwork: track.album?.images?.[0]?.url, source: "user" }); }}
                                              className="w-full text-left px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                                              style={{ color: "rgba(255,255,255,0.85)" }}>
                                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                              Queue It Up
                                            </button>
                                            <button onClick={(e) => { e.stopPropagation(); setAlbumTrackMenu(null); handleSaveTrack(track.id); }}
                                              className="w-full text-left px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                                              style={{ color: "rgba(255,255,255,0.85)" }}>
                                              <svg width="15" height="15" viewBox="0 0 24 24" fill={savedTracks.has(track.id) ? "#a855f7" : "none"} stroke="currentColor" strokeWidth="2"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                                              {savedTracks.has(track.id) ? "Liked" : "Drop a Like"}
                                            </button>
                                            <div className="my-1" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }} />
                                            <button onClick={(e) => { e.stopPropagation(); setAlbumTrackMenu(null); runSearch(`analyze ${track.name} by ${track.artists?.map((a:any)=>a.name).join(", ") || ""}`); }}
                                              className="w-full text-left px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                                              style={{ color: "rgba(255,255,255,0.85)" }}>
                                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
                                              Deep Dive
                                            </button>
                                            <button onClick={(e) => { e.stopPropagation(); setAlbumTrackMenu(null); runSearch(`songs like ${track.name} by ${track.artists?.map((a:any)=>a.name).join(", ") || ""}`); }}
                                              className="w-full text-left px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                                              style={{ color: "rgba(255,255,255,0.85)" }}>
                                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                                              Find Similar Vibes
                                            </button>
                                            <button onClick={(e) => { e.stopPropagation(); setAlbumTrackMenu(null); /* TODO: add to playlist */ }}
                                              className="w-full text-left px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                                              style={{ color: "rgba(255,255,255,0.85)" }}>
                                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14"/><rect x="3" y="3" width="18" height="18" rx="2"/></svg>
                                              Stash in Playlist
                                            </button>
                                            <div className="my-1" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }} />
                                            <button onClick={(e) => { e.stopPropagation(); setAlbumTrackMenu(null); openArtistProfile(track.artists?.[0]?.id, track.artists?.[0]?.name); }}
                                              className="w-full text-left px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                                              style={{ color: "rgba(255,255,255,0.85)" }}>
                                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                                              Meet the Artist
                                            </button>
                                            <button onClick={(e) => { e.stopPropagation(); setAlbumTrackMenu(null); runSearch(`what songs sample ${track.name} by ${track.artists?.map((a:any)=>a.name).join(", ") || ""}`); }}
                                              className="w-full text-left px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                                              style={{ color: "rgba(255,255,255,0.85)" }}>
                                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                                              Sample Origins
                                            </button>
                                            <button onClick={(e) => { e.stopPropagation(); setAlbumTrackMenu(null); navigator.clipboard?.writeText(`${track.name} by ${track.artists?.map((a:any)=>a.name).join(", ") || ""}`); }}
                                              className="w-full text-left px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                                              style={{ color: "rgba(255,255,255,0.85)" }}>
                                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16,6 12,2 8,6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
                                              Share
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                {/* Footer: release date + copyright */}
                                {results.album.release_date && (
                                  <div className="mt-6 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
                                    <p className="text-xs font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>{results.album.release_date}</p>
                                    {results.album.label && <p className="text-[10px] mt-1" style={{ color: "rgba(255,255,255,0.25)" }}>&copy; {results.album.label}</p>}
                                  </div>
                                )}
                              </div>
                            )}
                            <div className="space-y-1" style={{ display: results?.intent === "album_tracks" ? "none" : "block" }}>
                              {rankAndExplain(applySmartFilters(shuffleMode ? [...spotifyResults].sort(() => Math.random() - 0.5) : spotifyResults).filter((t:any)=>{ const ex=parseQueryControls(query); const artist=String(t?.artists?.[0]?.name||t?.artist||"").toLowerCase(); const genres=String((t?.artists?.[0]?.genres||[]).join(" ")).toLowerCase(); return !ex.artists.some((a:string)=>artist.includes(a.toLowerCase())) && !ex.genres.some((g:string)=>genres.includes(g.toLowerCase())); }), query).slice(0, resultPage * RESULTS_PER_PAGE).map((track: any, i: number) => {
                                if (isArtistList) {
                                  return (
                                    <div key={track.id} className="flex items-center gap-4 p-4 rounded-xl transition-all group cursor-pointer"
                                      draggable
                                  onDragStart={(e) => { e.dataTransfer.setData("application/json", JSON.stringify({ id: track.spotify_id || track.id || "", title: track.name || "", artist: track.artist || "" })); }}
                                  style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)" }}
                                      onClick={() => runSearch(`who sounds like ${track.name}`)}>
                                      <span className="text-sm font-mono w-8 text-right font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>{String(i + 4).padStart(2, "0")}</span>
                                      {track.image ? <img src={track.image} alt="" className="w-14 h-14 rounded-full object-cover" loading="lazy" /> :
                                        <div className="w-14 h-14 rounded-full flex items-center justify-center text-xl" style={{ background: "rgba(255,255,255,0.05)" }}>🎤</div>}
                                      <div className="flex-1 min-w-0">
                                        <p className="text-sm font-bold truncate">{track.name}</p>
                                        <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{(track.genres || []).slice(0, 2).join(", ") || "Artist"}</p>
                                      </div>
                                      <span className="text-sm font-bold" style={{ color: "rgba(255,255,255,0.5)" }}>{Math.round((track.followers_total || 0) / 1000)}K</span>
                                      <button onClick={(e) => { e.stopPropagation(); router.push(`/compare?mode=artists&a=${encodeURIComponent(query)}&b=${encodeURIComponent(track.name)}`); }}
                                        className="px-4 py-2.5 text-sm font-bold rounded-lg"
                                        style={{ background: "rgba(168,85,247,0.1)", color: "var(--accent)", border: "1px solid rgba(168,85,247,0.2)" }}>Compare</button>
                                    </div>
                                  );
                                }
                                return (
                                  <div key={track.id} className="flex items-center gap-4 p-4 rounded-xl transition-all group cursor-pointer"
                                  style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)" }}
                                    onClick={() => playTrack({ id: track.id, spotify_id: track.id, title: track.name, name: track.name, artist: track.artists?.map((a:any)=>a.name).join(", ") || "", artwork: track.album?.images?.[0]?.url, preview_url: track.preview_url })}
                                    draggable
                                    onDragStart={(e) => {
                                      const payload = {
                                        id: track.id || track.spotify_id,
                                        spotify_id: track.id || track.spotify_id,
                                        name: track.name,
                                        title: track.name,
                                        artist: track.artists?.map((a:any)=>a.name).join(", "),
                                        preview_url: track.preview_url || previewFallbacks[track.id]?.deezerPreview,
                                        artwork: track.album?.images?.[0]?.url,
                                      };
                                      e.dataTransfer.setData("application/json", JSON.stringify(payload));
                                      e.dataTransfer.effectAllowed = "copy";
                                    }}
                                    >
                                    <div className="w-8 shrink-0 flex items-center justify-center">
                                      <span className="text-sm font-mono font-bold group-hover:hidden" style={{ color: "rgba(255,255,255,0.4)" }}>{String(i + 4).padStart(2, "0")}</span>
                                      <svg className="hidden group-hover:block" width="16" height="16" viewBox="0 0 24 24" fill="#a855f7"><polygon points="6,3 20,12 6,21"/></svg>
                                    </div>
                                    {track.album?.images?.[0] ? <img src={track.album.images[0].url} alt="" className="w-14 h-14 rounded-xl object-cover" loading="lazy" /> :
                                      <div className="w-14 h-14 rounded-xl flex items-center justify-center text-xl" style={{ background: "rgba(255,255,255,0.05)" }}>🎵</div>}
                                    <div className="flex-1 min-w-0">
                                      <p className="text-lg font-bold truncate">{track.name}</p>
                                      <p className="text-base truncate" style={{ color: "rgba(255,255,255,0.6)" }}>
                                        {track.artists?.map((a: any, idx: number) => (
                                          <span key={a.id || a.name}>
                                            <button
                                              onClick={(e) => { e.stopPropagation(); openArtistProfile(a.id, a.name); }}
                                              className="underline-offset-2 hover:underline"
                                              style={{ color: "rgba(168,85,247,0.9)" }}>
                                              {a.name}
                                            </button>
                                            {idx < (track.artists?.length || 0) - 1 ? ", " : ""}
                                          </span>
                                        ))}
                                      </p>
                                    </div>
                                    <span className="text-xs font-mono" style={{ color: "rgba(255,255,255,0.4)" }}>{Math.floor(track.duration_ms / 60000)}:{String(Math.floor((track.duration_ms % 60000) / 1000)).padStart(2, "0")}</span>
                                    {audioFeatures[track.id] && (
                                      <div className="flex gap-1">
                                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold" style={{ background: "rgba(59,130,246,0.08)", color: "#60a5fa" }}>{audioFeatures[track.id].bpm} BPM</span>
                                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold" style={{ background: "rgba(34,197,94,0.08)", color: "#22c55e" }}>{audioFeatures[track.id].key}</span>
                                      </div>
                                    )}
                                    <button onClick={(e) => { e.stopPropagation(); handleSaveTrack(track.id); }}
                                      className="w-8 h-8 rounded-lg flex items-center justify-center hover:scale-110 active:scale-90 transition-all opacity-0 group-hover:opacity-100"
                                      style={{ color: savedTracks.has(track.id) ? "#a855f7" : "rgba(255,255,255,0.35)" }}>
                                      {savingTrack === track.id ? "..." : savedTracks.has(track.id) ? "♥" : "♡"}
                                    </button>
                                    <div className="relative opacity-0 group-hover:opacity-100 transition-all shrink-0">
                                      <button onClick={(e) => { e.stopPropagation(); setTrackMenu(trackMenu === track.id ? null : track.id); }}
                                        className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 transition-all"
                                        style={{ color: "rgba(255,255,255,0.5)" }}>
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
                                      </button>
                                      {trackMenu === track.id && (
                                        <div className="absolute right-0 top-10 z-50 w-56 rounded-xl py-1.5 shadow-2xl"
                                          style={{ background: "rgba(22,20,30,0.98)", border: "1px solid rgba(255,255,255,0.08)", backdropFilter: "blur(24px)", boxShadow: "0 8px 40px rgba(0,0,0,0.6)" }}>
                                          <button onClick={(e) => { e.stopPropagation(); setTrackMenu(null); addToQueue({ title: track.name, artist: track.artists?.map((a:any)=>a.name).join(", ") || "", artwork: track.album?.images?.[0]?.url, source: "user" }); }}
                                            className="w-full text-left px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                                            style={{ color: "rgba(255,255,255,0.85)" }}>
                                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                                            Queue It Up
                                          </button>
                                          <button onClick={(e) => { e.stopPropagation(); setTrackMenu(null); handleSaveTrack(track.id); }}
                                            className="w-full text-left px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                                            style={{ color: "rgba(255,255,255,0.85)" }}>
                                            <svg width="15" height="15" viewBox="0 0 24 24" fill={savedTracks.has(track.id) ? "#a855f7" : "none"} stroke="currentColor" strokeWidth="2"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                                            {savedTracks.has(track.id) ? "Liked" : "Drop a Like"}
                                          </button>
                                          <div className="my-1" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }} />
                                          <button onClick={(e) => { e.stopPropagation(); setTrackMenu(null); runSearch(`analyze ${track.name} by ${track.artists?.[0]?.name || ""}`); }}
                                            className="w-full text-left px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                                            style={{ color: "rgba(255,255,255,0.85)" }}>
                                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
                                            Deep Dive
                                          </button>
                                          <button onClick={(e) => { e.stopPropagation(); setTrackMenu(null); runSearch(`songs like ${track.name} by ${track.artists?.[0]?.name || ""}`); }}
                                            className="w-full text-left px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                                            style={{ color: "rgba(255,255,255,0.85)" }}>
                                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                                            Find Similar Vibes
                                          </button>
                                          <button onClick={(e) => { e.stopPropagation(); setTrackMenu(null); /* TODO: playlist picker */ }}
                                            className="w-full text-left px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                                            style={{ color: "rgba(255,255,255,0.85)" }}>
                                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14"/><rect x="3" y="3" width="18" height="18" rx="2"/></svg>
                                            Stash in Playlist
                                          </button>
                                          <div className="my-1" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }} />
                                          <button onClick={(e) => { e.stopPropagation(); setTrackMenu(null); openArtistProfile(track.artists?.[0]?.id, track.artists?.[0]?.name); }}
                                            className="w-full text-left px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                                            style={{ color: "rgba(255,255,255,0.85)" }}>
                                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                                            Meet the Artist
                                          </button>
                                          <button onClick={(e) => { e.stopPropagation(); setTrackMenu(null); runSearch(`what songs sample ${track.name} by ${track.artists?.[0]?.name || ""}`); }}
                                            className="w-full text-left px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                                            style={{ color: "rgba(255,255,255,0.85)" }}>
                                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                                            Sample Origins
                                          </button>
                                          <button onClick={(e) => { e.stopPropagation(); setTrackMenu(null); navigator.clipboard?.writeText(`${track.name} by ${track.artists?.map((a:any)=>a.name).join(", ") || ""}`); }}
                                            className="w-full text-left px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                                            style={{ color: "rgba(255,255,255,0.85)" }}>
                                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16,6 12,2 8,6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
                                            Share
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </>
                        );
                      })()}
                      {spotifyResults.length > resultPage * RESULTS_PER_PAGE && (
                        <button onClick={() => setResultPage(p => p + 1)}
                          className="w-full mt-3 py-3 rounded-xl text-sm font-bold transition-all hover:brightness-110"
                          style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                          Load More ({spotifyResults.length - resultPage * RESULTS_PER_PAGE} remaining)
                        </button>
                      )}
                    </div>
                  )}

                  {!results && !artistProfile && spotifyResults.length === 0 && (
                    <div className="text-center py-12">
                      <div className="text-4xl mb-3 opacity-30">🔍</div>
                      <p className="text-sm font-bold mb-1">No results found</p>
                      <p className="text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>Try a different query or check your spelling</p>
                    </div>
                  )}
                </div>
              )}
            
            </div>

            {/* ===== RIGHT RAIL: intelligence panel (collapsible) ===== */}
            <aside className="rounded-2xl flex flex-col overflow-hidden intel-rail-live transition-all duration-300"
              style={{ background: "rgba(12,10,24,0.85)", border: "1px solid rgba(255,255,255,0.12)", backdropFilter: "blur(16px)", boxShadow: "0 8px 32px rgba(0,0,0,0.4)", maxHeight: "calc(100vh - 100px)", position: "sticky", top: "90px" }}>
              <button onClick={() => setAnalyticsOpen(!analyticsOpen)}
                className="flex items-center gap-2 px-3 py-3 text-sm font-bold w-full shrink-0"
                style={{ borderBottom: "1px solid rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.8)" }}>
                {analyticsOpen && <span className="intel-live-dot"></span>}
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
                {analyticsOpen && <span className="flex-1 text-left text-base font-extrabold tracking-wide">Intelligent Analytics</span>}
                <span style={{ fontSize: "12px", color: "rgba(255,255,255,0.4)" }}>{analyticsOpen ? String.fromCharCode(9654) : String.fromCharCode(9664)}</span>
              </button>
              {analyticsOpen ? (<div className="p-5 flex-1 flex flex-col gap-3 overflow-y-auto pretty-horizontal-scroll" style={{ scrollbarWidth: "thin" }}>

              {/* Breakout Detector */}
              <div className="rounded-xl p-3" style={{ background: "rgba(245,158,11,0.05)", border: "1px solid rgba(245,158,11,0.12)" }}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold flex items-center gap-1" style={{ color: "#f59e0b" }}>⚡ Breakout Detector</span>
                  <button onClick={loadBreakouts} disabled={breakoutLoading}
                    className="text-[10px] px-2 py-0.5 rounded-full font-bold"
                    style={{ background: "rgba(245,158,11,0.15)", color: "#f59e0b" }}>
                    {breakoutLoading ? "..." : "Scan"}</button>
                </div>
                {breakoutArtists?.breakout_artists?.slice(0, 5).map((a: any, i: number) => (
                  <div key={i} className="flex items-center gap-2 py-1.5 cursor-pointer" onClick={() => runSearch(a.name)}
                    style={{ borderTop: i ? "1px solid rgba(255,255,255,0.04)" : "none" }}>
                    {a.image && <img src={a.image} alt="" className="w-7 h-7 rounded-full" loading="lazy" />}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold truncate">{a.name}</p>
                      <p className="text-[9px]" style={{ color: "rgba(255,255,255,0.3)" }}>{a.followers?.toLocaleString()} followers</p>
                    </div>
                    <span className="text-sm font-black" style={{ color: a.breakout_probability > 70 ? "#22c55e" : "#f59e0b" }}>{a.breakout_probability}%</span>
                  </div>
                ))}
                {!breakoutArtists && <p className="text-[10px]" style={{ color: "rgba(255,255,255,0.3)" }}>Scan to find artists about to blow up</p>}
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

                  <div className="space-y-3">
                  {(discoverySignals ? [
                    { ...(discoverySignals.signals?.signal_feed || {}), _fallbackKey: "Signal Feed", _fallbackSub: "Live cross-platform movement", _fallbackDesc: "Tracks artists gaining momentum across multiple platforms in real time." },
                    { ...(discoverySignals.signals?.bridge_map || {}), _fallbackKey: "Bridge Map", _fallbackSub: "Artists connecting scenes", _fallbackDesc: "Finds artists that connect two different genre scenes." },
                    { ...(discoverySignals.signals?.contrast_engine || {}), _fallbackKey: "Contrast Engine", _fallbackSub: "High-distance compare pairs", _fallbackDesc: "Surfaces artist pairs with very different styles but overlapping audiences." },
                    { ...(discoverySignals.signals?.opportunity_gaps || {}), _fallbackKey: "Opportunity Gaps", _fallbackSub: "Platform imbalance", _fallbackDesc: "Shows artists strong on one platform but underexposed on another." },
                    { ...(discoverySignals.signals?.emerging_nodes || {}), _fallbackKey: "Emerging Nodes", _fallbackSub: "Early discovery signal", _fallbackDesc: "Share of lower-popularity artists in your taste graph." },
                    { ...(discoverySignals.signals?.scene_drift || {}), _fallbackKey: "Scene Drift", _fallbackSub: "Genre spread over time", _fallbackDesc: "How much your listening is spreading across different genres." },
                  ] : []).map((card: any, idx: number) => {
                    const score = typeof card.score === "number" ? card.score : 50;
                    const title = card.key || card._fallbackKey;
                    const sub = card.sub || card._fallbackSub;
                    const desc = DISCOVERY_DESCRIPTIONS[title] || card._fallbackDesc || "";
                    const colors = ["#a855f7","#22c55e","#3b82f6","#f59e0b","#ef4444","#06b6d4"];
                    const color = colors[idx % colors.length];
                    return (
                    <button key={title} onClick={() => runSearch(card.q || title)}
                      className="w-full flex flex-col items-center p-6 rounded-2xl transition-all hover:scale-[1.02] hover:brightness-110 group"
                      style={{ background: `linear-gradient(135deg, rgba(255,255,255,0.03), ${color}08)`, border: "1px solid rgba(255,255,255,0.08)", boxShadow: `0 4px 20px ${color}10` }}>
                      <div className="relative w-32 h-32 mb-3">
                        {/* outer pulse ring */}
                        <div className="absolute inset-0 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-500" style={{ border: `2px solid ${color}30`, animation: "pulse 2s ease-in-out infinite" }} />
                        <svg viewBox="0 0 36 36" className="w-full h-full" style={{ transform: "rotate(-90deg)" }}>
                          {/* track */}
                          <circle cx="18" cy="18" r="15.9" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="2.5"/>
                          {/* glow behind */}
                          <circle cx="18" cy="18" r="15.9" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round"
                            strokeDasharray={`${score} 100`} opacity="0.3" style={{ filter: "blur(3px)" }}/>
                          {/* main arc */}
                          <circle cx="18" cy="18" r="15.9" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round"
                            strokeDasharray={`${score} 100`}
                            style={{ transition: "stroke-dasharray 1.8s cubic-bezier(0.4, 0, 0.2, 1)", transitionDelay: `${idx * 0.2}s` }}/>
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                          <span className="text-3xl font-black" style={{ color }}>{score}</span>
                          <span className="text-xs font-bold tracking-wider" style={{ color: "rgba(255,255,255,0.45)" }}>/ 100</span>
                        </div>
                      </div>
                      <div className="text-lg font-bold text-center">{title}</div>
                      <div className="text-sm text-center mt-0.5" style={{ color: `${color}cc` }}>{sub}</div>
                      <div className="text-sm text-center mt-2 leading-relaxed" style={{ color: "rgba(255,255,255,0.45)" }}>{desc}</div>
                      <div className="mt-2 text-xs font-bold tracking-widest opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: `${color}aa` }}>EXPLORE</div>
                    </button>
                  );})}
                  </div>
                  {!discoverySignals && !discoveryLoading && (
                    <div className="text-xs text-center py-4" style={{ color: "rgba(255,255,255,0.4)" }}>Discovery signals unavailable</div>
                  )}
                  {discoveryLoading && (
                    <div className="text-xs text-center py-4" style={{ color: "rgba(255,255,255,0.4)" }}>Loading signals...</div>
                  )}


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








  const ArtistProfileView = ({ profile, onPlay, onAnalyze, onExploreArtist }: { profile: any; onPlay: any; onAnalyze: (q: string) => void; onExploreArtist: (id: string) => void }) => {
    const a = profile.artist;
    const [showMore, setShowMore] = useState<{ tracks: number; albums: number; guest: number; related: number }>({ tracks: 10, albums: 12, guest: 18, related: 8 });
    const formatNum = (n: number) => n >= 1_000_000 ? (n/1_000_000).toFixed(1) + "M" : n >= 1_000 ? (n/1_000).toFixed(0) + "K" : String(n);

    const buildArtistBlurb = () => {
      const genres: string[] = (a?.genres || []).slice(0, 4);
      const top = (profile?.top_tracks || []).slice(0, 4).map((t: any) => t.name).filter(Boolean);
      const pop = Number(a?.popularity || 0);
      const followers = Number(a?.followers || 0);
      const years = (profile?.albums || []).map((al: any) => Number((al?.release_date || "").slice(0,4))).filter((y: number) => y > 1900).sort((x: number, y: number) => x - y);
      const debut = years[0];
      const impact = pop >= 85 ? "a mainstream anchor with global replay power" : pop >= 70 ? "a crossover force with consistent chart gravity" : pop >= 55 ? "a growing name with real audience stickiness" : "a niche leader with strong cult momentum";
      const phase = debut ? `Since around ${debut},` : "Over time,";
      const palette = genres.length ? `${a?.name} draws from ${genres.slice(0, 2).join(" and ")}${genres[2] ? `, layering in ${genres[2]} textures` : ""}${genres[3] ? ` and flashes of ${genres[3]}` : ""}.` : `${a?.name} builds a sound around melody, rhythm, and atmosphere with clear identity.`;
      const reach = followers >= 10_000_000 ? "Their fanbase now moves at headline scale, with major release moments landing instantly." : followers >= 3_000_000 ? "They carry heavyweight momentum across major platforms and playlists." : followers >= 500_000 ? "They sit in a strong growth lane, bridging core fans and broader discovery." : "They are still in an early-breakout lane, but with clear directional momentum.";
      const songs = top.length ? `Records like ${top.map((t: string) => `"${t}"`).join(", ")} show how they balance hooks, mood, and personality without sounding generic.` : "Their catalog repeatedly favors memorable writing and strong sonic character.";
      const close = `Right now, they read as ${impact} - an artist who can work both in solo mode and in collaborative records without losing signature tone.`;
      return `${phase} ${palette} ${reach} ${songs} ${close}`;
    };

    return (
      <div className="animate-fade-up w-full space-y-4">
        <div className="relative rounded-2xl overflow-hidden p-8" style={{ background: "linear-gradient(135deg, rgba(18,18,22,0.97), rgba(168,85,247,0.08))", border: "1px solid rgba(168,85,247,0.15)", minHeight: "200px" }}>
          {a.images?.[0]?.url && <div className="absolute inset-0 opacity-15" style={{ background: `url(${a.images[0].url}) center/cover`, filter: "blur(50px) saturate(1.5)" }} />}
          <div className="relative z-10 flex items-center gap-6">
            {a.images?.[0]?.url && <img src={a.images[0].url} alt="" className="w-32 h-32 rounded-full object-cover" style={{ border: "3px solid rgba(168,85,247,0.3)", boxShadow: "0 0 30px rgba(168,85,247,0.2)" }} loading="lazy" />}
            <div className="flex-1">
              <h2 className="text-4xl font-black tracking-tight">{a.name}</h2>
              <div className="flex flex-wrap gap-2 mt-2">{(a.genres || []).map((g: string) => (<span key={g} className="px-3 py-1 rounded-full text-xs font-bold" style={{ background: "rgba(168,85,247,0.1)", color: "var(--accent)" }}>{g}</span>))}</div>
              <div className="flex gap-6 mt-4"><div><span className="text-2xl font-black">{formatNum(a.followers || 0)}</span><span className="text-xs ml-1" style={{ color: "rgba(255,255,255,0.4)" }}>followers</span></div><div><span className="text-2xl font-black" style={{ color: "var(--accent)" }}>{a.popularity}</span><span className="text-xs ml-1" style={{ color: "rgba(255,255,255,0.4)" }}>/100 popularity</span></div></div>
              {a.external_urls?.spotify && <a href={a.external_urls.spotify} target="_blank" rel="noopener noreferrer" className="inline-block mt-3 px-4 py-2 rounded-lg text-xs font-bold" style={{ background: "rgba(30,215,96,0.1)", color: "#1ed760", border: "1px solid rgba(30,215,96,0.2)" }}>Open in Spotify</a>}
            </div>
          </div>
        </div>

        <div className="p-5 rounded-2xl" style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.08), rgba(59,130,246,0.05))", border: "1px solid rgba(168,85,247,0.15)" }}>
          <div className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: "rgba(168,85,247,0.75)" }}>Artist Snapshot</div>
          <p className="text-base leading-7 font-medium" style={{ color: "rgba(255,255,255,0.82)" }}>{buildArtistBlurb()}</p>
        </div>

        <div className="text-xs font-bold uppercase tracking-wider" style={{ color: "rgba(168,85,247,0.6)" }}>Spotlight</div>
        {profile.top_tracks?.length > 0 && (<div className="p-6 rounded-2xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}><h3 className="text-xl font-bold mb-4" style={{ background: "linear-gradient(135deg, #a855f7, #6366f1)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Top Tracks</h3><div className="space-y-1">{profile.top_tracks.slice(0, showMore.tracks).map((t: any, i: number) => (<div key={t.id} className="flex items-center gap-3 p-3 rounded-xl transition-all hover:brightness-110 cursor-pointer group" style={{ background: i % 2 === 0 ? "rgba(255,255,255,0.02)" : "transparent" }} onClick={() => { onAnalyze(`analyze ${t.name} by ${a.name}`); try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch {} }}
                              draggable
                              onDragStart={(e) => { e.dataTransfer.setData("application/json", JSON.stringify({ id: t.id, title: t.name, artist: a.name, uri: t.uri || "", artwork: t.artwork })); }}
                              ><span className="text-sm font-bold w-6 text-center" style={{ color: "rgba(255,255,255,0.3)" }}>{i + 1}</span>{t.artwork && <img src={t.artwork} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" />}<div className="flex-1 min-w-0"><div className="text-sm font-bold truncate">{t.name}</div><div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.4)" }}><button onClick={(e)=>{e.stopPropagation(); onAnalyze(`album ${t.album} by ${a.name}`);}} className="hover:underline" style={{ color: "rgba(59,130,246,0.9)" }}>{t.album}</button></div></div><div className="text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>{t.duration_ms ? `${Math.floor(t.duration_ms/60000)}:${String(Math.floor((t.duration_ms%60000)/1000)).padStart(2,"0")}` : ""}</div><div className="text-xs font-bold px-2 py-1 rounded-md" style={{ background: "rgba(168,85,247,0.1)", color: "var(--accent)" }}>{t.popularity}</div><button onClick={(e) => { e.stopPropagation(); onAnalyze(`analyze ${t.name} by ${a.name}`); try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch {} }} className="px-2 py-1 rounded-md text-[10px] font-bold" style={{ background: "rgba(59,130,246,0.12)", color: "#60a5fa", border: "1px solid rgba(59,130,246,0.25)" }}>Analyze</button>{t.preview_url && (<button onClick={(e) => { e.stopPropagation(); onPlay({ id: t.id, title: t.name, artist: a.name, artwork: t.artwork, preview_url: t.preview_url }); }} className="opacity-0 group-hover:opacity-100 transition-opacity w-8 h-8 rounded-full flex items-center justify-center" style={{ background: "rgba(168,85,247,0.2)" }}><svg width="12" height="12" viewBox="0 0 24 24" fill="white"><polygon points="8,5 19,12 8,19"/></svg></button>)}</div>))}</div>
          {profile.top_tracks.length > showMore.tracks && (
            <div className="mt-3 flex justify-center">
              <button onClick={() => setShowMore(prev => ({ ...prev, tracks: prev.tracks + 10 }))}
                className="px-3 py-1.5 rounded-lg text-xs font-bold"
                style={{ background: "rgba(168,85,247,0.12)", border: "1px solid rgba(168,85,247,0.25)", color: "var(--accent)" }}>
                Show More Tracks
              </button>
            </div>
          )}
        </div>)}

        <div className="text-xs font-bold uppercase tracking-wider" style={{ color: "rgba(168,85,247,0.6)" }}>Catalog</div>
        {profile.albums?.length > 0 && (<div className="p-6 rounded-2xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}><h3 className="text-xl font-bold mb-4">Discography</h3><div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-3">{profile.albums.slice(0, showMore.albums).map((al: any) => (<div key={al.id} className="group cursor-pointer transition-all hover:scale-[1.03]" onClick={() => onAnalyze(`album ${al.name} by ${a.name}`)}>{al.artwork ? <img src={al.artwork} alt="" className="w-full aspect-square rounded-xl object-cover" loading="lazy" /> : <div className="w-full aspect-square rounded-xl" style={{ background: "rgba(255,255,255,0.05)" }} />}<div className="text-xs font-bold mt-1.5 truncate">{al.name}</div><div className="text-[10px]" style={{ color: "rgba(255,255,255,0.3)" }}>{al.release_date?.slice(0,4)} {String.fromCodePoint(0x00B7)} {al.album_type}</div></div>))}</div>
          {profile.albums.length > showMore.albums && (
            <div className="mt-3 flex justify-center">
              <button onClick={() => setShowMore(prev => ({ ...prev, albums: prev.albums + 12 }))}
                className="px-3 py-1.5 rounded-lg text-xs font-bold"
                style={{ background: "rgba(59,130,246,0.12)", border: "1px solid rgba(59,130,246,0.25)", color: "#60a5fa" }}>
                Show More Albums
              </button>
            </div>
          )}
        </div>)}

        <div className="text-xs font-bold uppercase tracking-wider" style={{ color: "rgba(168,85,247,0.6)" }}>Guest Cuts</div>
        <div className="p-6 rounded-2xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}><h3 className="text-xl font-bold mb-2">Guest Cuts</h3><p className="text-sm mb-4" style={{ color: "rgba(255,255,255,0.5)" }}>Tracks and projects where {a.name} appears as a collaborator.</p>{(profile.guest_tracks || []).length > 0 ? (
          <>
            <div className="space-y-2">
              {(profile.guest_tracks || []).slice(0, showMore.guest).map((t: any, i: number) => (
                <div key={t.id || i} draggable
                              onDragStart={(e) => { e.dataTransfer.setData("application/json", JSON.stringify({ id: t.id || "", title: t.name || "", artist: t.artist_name || "" })); }}
                              className="flex items-center gap-3 p-3 rounded-xl cursor-pointer group" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }} onClick={() => { onAnalyze(`analyze ${t.name} by ${a.name}`); try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch {} }}>
                  {t.artwork ? <img src={t.artwork} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" /> : <div className="w-10 h-10 rounded-lg" style={{ background: "rgba(255,255,255,0.05)" }} />}
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold truncate">{t.name}</div>
                    <div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.35)" }}>{t.primary_artist || "Collab"} {String.fromCodePoint(0x00B7)} <button onClick={(e)=>{e.stopPropagation(); onAnalyze(`album ${t.album} by ${a.name}`);}} className="hover:underline" style={{ color: "rgba(59,130,246,0.9)" }}>{t.album}</button></div>
                  </div>
                  {t.preview_url && <button onClick={(e) => { e.stopPropagation(); onPlay({ id: t.id, title: t.name, artist: a.name, artwork: t.artwork, preview_url: t.preview_url }); }} className="opacity-0 group-hover:opacity-100 transition-opacity w-7 h-7 rounded-full flex items-center justify-center" style={{ background: "rgba(168,85,247,0.2)" }}><svg width="11" height="11" viewBox="0 0 24 24" fill="white"><polygon points="8,5 19,12 8,19"/></svg></button>}
                </div>
              ))}
            </div>
            {(profile.guest_tracks || []).length > showMore.guest && (
              <div className="mt-3 flex justify-center">
                <button onClick={() => setShowMore(prev => ({ ...prev, guest: prev.guest + 12 }))}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold"
                  style={{ background: "rgba(34,197,94,0.12)", border: "1px solid rgba(34,197,94,0.25)", color: "#22c55e" }}>
                  Show More Features
                </button>
              </div>
            )}
          </>
        ) : (profile.appears_on || []).length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{(profile.appears_on || []).slice(0, 18).map((al: any) => (<div key={al.id} className="group cursor-pointer" onClick={() => onAnalyze(`album ${al.name}`)}>{al.artwork ? <img src={al.artwork} alt="" className="w-full aspect-square rounded-xl object-cover" loading="lazy" /> : <div className="w-full aspect-square rounded-xl" style={{ background: "rgba(255,255,255,0.05)" }} />}<div className="text-xs font-bold mt-1.5 truncate">{al.name}</div><div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.35)" }}>{(al.artists || []).map((x: any) => x.name).slice(0,2).join(', ')}</div></div>))}</div>
        ) : (<div className="text-sm" style={{ color: "rgba(255,255,255,0.45)" }}>No featured appearances found yet.</div>)} </div>

        {profile.related_artists?.length > 0 && (<div className="p-6 rounded-2xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}><h3 className="text-xl font-bold mb-4">Fans Also Like</h3><div className="grid grid-cols-4 gap-3">{profile.related_artists.slice(0, showMore.related).map((r: any) => (<div key={r.id} className="text-center cursor-pointer transition-all hover:scale-[1.05]" onClick={() => onExploreArtist(r.id)}>{r.image ? <img src={r.image} alt="" className="w-16 h-16 rounded-full mx-auto object-cover" loading="lazy" /> : <div className="w-16 h-16 rounded-full mx-auto" style={{ background: "rgba(255,255,255,0.05)" }} />}<div className="text-xs font-bold mt-1.5 truncate">{r.name}</div><div className="text-[10px]" style={{ color: "rgba(255,255,255,0.3)" }}>{(r.genres || []).slice(0,1).join("")}</div></div>))}</div>
          {profile.related_artists.length > showMore.related && (
            <div className="mt-3 flex justify-center">
              <button onClick={() => setShowMore(prev => ({ ...prev, related: prev.related + 8 }))}
                className="px-3 py-1.5 rounded-lg text-xs font-bold"
                style={{ background: "rgba(234,179,8,0.12)", border: "1px solid rgba(234,179,8,0.25)", color: "#facc15" }}>
                Show More Artists
              </button>
            </div>
          )}
        </div>)}
      </div>
    );
  };

  const LyricalTab = ({ track, features, sections }: { track: any; features: any; sections: any }) => {
    const [lyricsData, setLyricsData] = useState<any>(null);
    const [lyricsLoading, setLyricsLoading] = useState(false);
    const [geniusData, setGeniusData] = useState<any>(null);

    useEffect(() => {
      const fetchLyrics = async () => {
        setLyricsLoading(true);
        try {
          // Fetch from Genius
          const primaryArtist = String(track.artist || "").split(",")[0].replace(/\s*feat\..*/i, "").trim();
          const cleanTitle = String(track.title || "").replace(/\(feat\.[^)]+\)/ig, "").trim();
          const genius: any = await api.geniusSearch(`${cleanTitle} ${primaryArtist || track.artist}`).catch(() => null);
          const geniusList = genius?.results || genius?.hits || [];
          if (geniusList.length > 0) {
            setGeniusData(geniusList[0]);
            // Fetch actual lyrics
            const lyricsRes: any = await api.geniusLyrics(geniusList[0].id).catch(() => null);
            if (lyricsRes?.lyrics) {
              setLyricsData(lyricsRes);
            }
          }
          // Fallback to lyrics.ovh
          if (!lyricsData) {
            const primaryArtist = String(track.artist || "").split(",")[0].replace(/\s*feat\..*/i, "").trim();
            let fallback: any = await api.searchLyrics(primaryArtist || track.artist, cleanTitle || track.title).catch(() => null);
            if (!fallback?.lyrics) {
              fallback = await api.searchLyrics(primaryArtist || track.artist, String(cleanTitle || track.title).split("-")[0].trim()).catch(() => null);
            }
            if (fallback?.lyrics) {
              setLyricsData(fallback);
            }
          }
        } catch {}
        setLyricsLoading(false);
      };
      fetchLyrics();
    }, [track.title, track.artist]);

    const wordCount = lyricsData?.lyrics ? lyricsData.lyrics.split(/\s+/).filter((w: string) => w.length > 0).length : 0;
    const lineCount = lyricsData?.lyrics ? lyricsData.lyrics.split("\n").filter((l: string) => l.trim().length > 0).length : 0;
    const uniqueWords = lyricsData?.lyrics ? new Set(lyricsData.lyrics.toLowerCase().replace(/[^a-z\s]/g, "").split(/\s+/).filter((w: string) => w.length > 2)).size : 0;
    const lexicalDiversity = wordCount > 0 ? Math.round((uniqueWords / wordCount) * 100) : 0;

    return (
      <div className="space-y-4 animate-fade-up">
        {/* Vocal Stats Grid */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-5 rounded-2xl metric-card-pop" style={{ background: "linear-gradient(135deg, rgba(34,197,94,0.08), rgba(18,18,22,0.95))", border: "1px solid rgba(34,197,94,0.12)" }}>
            <div className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: "rgba(34,197,94,0.6)" }}>Sentiment</div>
            <div className="text-4xl font-black" style={{ color: "#22c55e" }}>
              {features.valence != null ? (features.valence > 0.6 ? "Positive" : features.valence > 0.35 ? "Neutral" : "Dark") : "\u2014"}
            </div>
            <div className="mt-2 h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
              <div className="h-full rounded-full progress-bar-fill" style={{ "--target-width": `${(features.valence || 0) * 100}%`, background: "linear-gradient(90deg, #ef4444, #eab308, #22c55e)" } as any} />
            </div>
          </div>
          <div className="p-5 rounded-2xl metric-card-pop" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)", animationDelay: "0.1s" }}>
            <div className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: "rgba(59,130,246,0.6)" }}>Vocal Density</div>
            <div className="text-4xl font-black">
              {features.speechiness != null ? (features.speechiness > 0.33 ? "High" : features.speechiness > 0.15 ? "Medium" : "Low") : "\u2014"}
            </div>
            <div className="text-xs mt-2" style={{ color: "rgba(255,255,255,0.4)" }}>
              {features.speechiness != null ? `${Math.round(features.speechiness * 100)}% speech detected` : ""}
            </div>
          </div>
        </div>

        {/* Vocal Analysis Cards */}
        <div className="grid grid-cols-3 gap-3">
          <div className="p-4 rounded-xl text-center metric-card-pop" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)", animationDelay: "0.2s" }}>
            <div className="text-2xl font-bold" style={{ color: "#a855f7" }}>{sections.vocal_and_speech?.data?.type || "Melodic"}</div>
            <div className="text-[10px] mt-1" style={{ color: "rgba(255,255,255,0.4)" }}>Vocal Style</div>
          </div>
          <div className="p-4 rounded-xl text-center metric-card-pop" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)", animationDelay: "0.3s" }}>
            <div className="text-2xl font-bold" style={{ color: "#3b82f6" }}>
              {features.energy != null && features.valence != null ? `${Math.round(((features.energy + (1 - features.valence)) / 2) * 100)}%` : "\u2014"}
            </div>
            <div className="text-[10px] mt-1" style={{ color: "rgba(255,255,255,0.4)" }}>Confidence</div>
          </div>
          <div className="p-4 rounded-xl text-center metric-card-pop" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)", animationDelay: "0.4s" }}>
            <div className="text-2xl font-bold" style={{ color: "#eab308" }}>{sections.mood_and_emotion?.data?.quadrant || "\u2014"}</div>
            <div className="text-[10px] mt-1" style={{ color: "rgba(255,255,255,0.4)" }}>Mood</div>
          </div>
        </div>

        {/* Theme Tags */}
        <div className="p-4 rounded-xl flex flex-wrap gap-2" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <span className="text-xs font-bold mr-2" style={{ color: "rgba(255,255,255,0.4)" }}>Themes:</span>
          {[
            features.energy > 0.6 ? "Energy" : "Reflection",
            features.energy > 0.6 ? "Intensity" : "Atmosphere",
            features.valence < 0.4 ? "Melancholy" : features.valence > 0.7 ? "Celebration" : "Introspection",
            features.speechiness > 0.3 ? "Storytelling" : "Melody-driven",
            features.acousticness > 0.5 ? "Organic" : "Produced",
            features.danceability > 0.6 ? "Rhythmic" : "Free-form",
          ].map(tag => (
            <span key={tag} className="px-3 py-1 rounded-full text-xs font-bold" style={{ background: "rgba(34,197,94,0.1)", color: "#22c55e" }}>{tag}</span>
          ))}
        </div>

        {/* Genius Song Info */}
        {geniusData && (
          <div className="p-5 rounded-2xl" style={{ background: "linear-gradient(135deg, rgba(255,255,133,0.04), rgba(18,18,22,0.95))", border: "1px solid rgba(255,255,133,0.12)" }}>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center text-sm font-black" style={{ background: "rgba(255,255,133,0.15)", color: "#ffff85" }}>G</div>
              <div>
                <h4 className="text-base font-bold">Genius</h4>
                <p className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>Song intelligence</p>
              </div>
              {geniusData.url && (
                <a href={geniusData.url} target="_blank" rel="noopener noreferrer" className="ml-auto px-3 py-1.5 rounded-lg text-xs font-bold transition-all hover:brightness-110" style={{ background: "rgba(255,255,133,0.1)", color: "#ffff85", border: "1px solid rgba(255,255,133,0.2)" }}>
                  View on Genius
                </a>
              )}
            </div>
            {geniusData.header_image_url && (
              <img src={geniusData.header_image_url} alt="" className="w-full h-32 object-cover rounded-xl mb-3 opacity-60" loading="lazy" />
            )}
            {geniusData.stats && (
              <div className="grid grid-cols-3 gap-2">
                {geniusData.stats.pageviews && <div className="text-center p-2 rounded-lg" style={{ background: "rgba(255,255,255,0.03)" }}><div className="text-lg font-bold">{(geniusData.stats.pageviews / 1000).toFixed(0)}K</div><div className="text-[10px]" style={{ color: "rgba(255,255,255,0.4)" }}>Views</div></div>}
                {geniusData.stats.annotations && <div className="text-center p-2 rounded-lg" style={{ background: "rgba(255,255,255,0.03)" }}><div className="text-lg font-bold">{geniusData.stats.annotations}</div><div className="text-[10px]" style={{ color: "rgba(255,255,255,0.4)" }}>Annotations</div></div>}
                {geniusData.stats.contributors && <div className="text-center p-2 rounded-lg" style={{ background: "rgba(255,255,255,0.03)" }}><div className="text-lg font-bold">{geniusData.stats.contributors}</div><div className="text-[10px]" style={{ color: "rgba(255,255,255,0.4)" }}>Contributors</div></div>}
              </div>
            )}
          </div>
        )}

        {/* Lyrics */}
        <div className="p-6 rounded-2xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-xl font-bold" style={{ background: "linear-gradient(135deg, #22c55e, #3b82f6)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Lyrics</h3>
            {wordCount > 0 && (
              <div className="flex gap-3 text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>
                <span>{wordCount} words</span>
                <span>{lineCount} lines</span>
                <span>{lexicalDiversity}% unique</span>
              </div>
            )}
          </div>
          {lyricsLoading ? (
            <div className="flex items-center gap-3 py-8 justify-center">
              <div className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: "rgba(34,197,94,0.3)", borderTopColor: "transparent" }} />
              <span className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>Fetching lyrics...</span>
            </div>
          ) : lyricsData?.lyrics ? (
            <div className="max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
              <pre className="whitespace-pre-wrap font-sans text-sm leading-7" style={{ color: "rgba(255,255,255,0.7)" }}>
                {lyricsData.lyrics}
              </pre>
            </div>
          ) : (
            <div className="text-center py-8">
              <p className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>Lyrics not available</p>
              <a href={`https://genius.com/search?q=${encodeURIComponent(track.title + " " + track.artist)}`} target="_blank" rel="noopener noreferrer"
                className="inline-block mt-3 px-4 py-2 rounded-lg text-xs font-bold transition-all hover:brightness-110" style={{ background: "rgba(255,255,133,0.1)", color: "#ffff85", border: "1px solid rgba(255,255,133,0.2)" }}>
                Search on Genius
              </a>
            </div>
          )}
        </div>

        {/* Lexical Diversity Meter */}
        {wordCount > 0 && (
          <div className="p-5 rounded-2xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}>
            <h4 className="text-sm font-bold mb-3" style={{ color: "rgba(255,255,255,0.6)" }}>Vocabulary Richness</h4>
            <div className="flex items-center gap-4">
              <div className="relative w-20 h-20">
                <svg viewBox="0 0 36 36" className="w-full h-full" style={{ transform: "rotate(-90deg)" }}>
                  <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="3" />
                  <circle cx="18" cy="18" r="15.5" fill="none" stroke="#22c55e" strokeWidth="3"
                    strokeDasharray={`${lexicalDiversity * 0.974} 97.4`}
                    strokeLinecap="round"
                    className="audio-dna-ring" />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center" onClick={(e)=>e.stopPropagation()}>
                  <span className="text-lg font-bold">{lexicalDiversity}%</span>
                </div>
              </div>
              <div className="flex-1">
                <div className="text-sm font-bold">{uniqueWords} unique words out of {wordCount} total</div>
                <div className="text-xs mt-1" style={{ color: "rgba(255,255,255,0.4)" }}>
                  {lexicalDiversity > 60 ? "Highly diverse vocabulary \u2014 rich, varied word choice" : lexicalDiversity > 40 ? "Moderate diversity \u2014 good balance of repetition and variety" : "Repetition-heavy \u2014 chorus-driven or hook-focused"}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };


