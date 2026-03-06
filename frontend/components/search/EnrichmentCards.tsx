"use client";

interface EnrichmentCardsProps {
  results: any;
  onTrackAnalysis: (track: { title: string; artist: string; id?: string; artwork?: string; preview_url?: string }) => void;
}

export default function EnrichmentCards({ results, onTrackAnalysis }: EnrichmentCardsProps) {
  if (!results) return null;

  return (
    <>
      {/* Enrichment loading skeletons */}
      {results._enrichments_loading && !results.smart_ranked_tracks && !results.artist_momentum && !results.rag_editorial && (
        <div className="mt-4 pt-4 space-y-4 animate-pulse" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
          <div className="flex items-center gap-2 mb-3">
            <div className="w-5 h-5 rounded" style={{ background: "rgba(255,255,255,0.08)" }} />
            <div className="h-4 w-32 rounded" style={{ background: "rgba(255,255,255,0.08)" }} />
          </div>
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="flex items-center gap-3 p-3 rounded-lg" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.04)" }}>
              <div className="w-6 h-4 rounded" style={{ background: "rgba(255,255,255,0.06)" }} />
              <div className="w-10 h-10 rounded-lg" style={{ background: "rgba(255,255,255,0.06)" }} />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-36 rounded" style={{ background: "rgba(255,255,255,0.08)" }} />
                <div className="h-2.5 w-24 rounded" style={{ background: "rgba(255,255,255,0.05)" }} />
              </div>
              <div className="h-5 w-12 rounded-full" style={{ background: "rgba(255,255,255,0.06)" }} />
            </div>
          ))}
        </div>
      )}

      {/* Artist Momentum */}
      {results.artist_momentum && (
        <div className="mt-4 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
          <h4 className="text-base font-bold mb-3">Artist Momentum</h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {results.artist_momentum.popularity_trend != null && (
              <div className="p-3 rounded-xl" style={{ background: "rgba(168,85,247,0.08)", border: "1px solid rgba(168,85,247,0.15)" }}>
                <p className="text-[11px] font-semibold" style={{ color: "rgba(255,255,255,0.5)" }}>Popularity Trend</p>
                <p className="text-xl font-black" style={{ color: results.artist_momentum.popularity_trend > 0 ? "#22c55e" : results.artist_momentum.popularity_trend < 0 ? "#ef4444" : "white" }}>
                  {results.artist_momentum.popularity_trend > 0 ? "+" : ""}{results.artist_momentum.popularity_trend}
                </p>
              </div>
            )}
            {results.artist_momentum.monthly_listeners != null && (
              <div className="p-3 rounded-xl" style={{ background: "rgba(59,130,246,0.08)", border: "1px solid rgba(59,130,246,0.15)" }}>
                <p className="text-[11px] font-semibold" style={{ color: "rgba(255,255,255,0.5)" }}>Monthly Listeners</p>
                <p className="text-xl font-black" style={{ color: "#60a5fa" }}>{(results.artist_momentum.monthly_listeners / 1000000).toFixed(1)}M</p>
              </div>
            )}
            {results.artist_momentum.follower_growth != null && (
              <div className="p-3 rounded-xl" style={{ background: "rgba(34,197,94,0.08)", border: "1px solid rgba(34,197,94,0.15)" }}>
                <p className="text-[11px] font-semibold" style={{ color: "rgba(255,255,255,0.5)" }}>Follower Growth</p>
                <p className="text-xl font-black" style={{ color: "#22c55e" }}>{results.artist_momentum.follower_growth > 0 ? "+" : ""}{results.artist_momentum.follower_growth}%</p>
              </div>
            )}
            {results.artist_momentum.viral_score != null && (
              <div className="p-3 rounded-xl" style={{ background: "rgba(249,115,22,0.08)", border: "1px solid rgba(249,115,22,0.15)" }}>
                <p className="text-[11px] font-semibold" style={{ color: "rgba(255,255,255,0.5)" }}>Viral Score</p>
                <p className="text-xl font-black" style={{ color: "#f97316" }}>{results.artist_momentum.viral_score}</p>
              </div>
            )}
          </div>
          {results.artist_momentum.summary && (
            <p className="text-sm mt-3 leading-relaxed" style={{ color: "rgba(255,255,255,0.6)" }}>{results.artist_momentum.summary}</p>
          )}
        </div>
      )}

      {/* BPM Matches */}
      {results.bpm_matches && results.bpm_matches.length > 0 && (
        <div className="mt-4 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
          <h4 className="text-base font-bold mb-3">BPM & Key Matches</h4>
          <div className="space-y-1.5">
            {results.bpm_matches.slice(0, 6).map((m: any, i: number) => (
              <div key={m.id || i} className="flex items-center gap-3 p-3 rounded-lg" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)" }}>
                {m.artwork && <img src={m.artwork} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" />}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold truncate">{m.title || m.name}</p>
                  <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{m.artist}</p>
                </div>
                <div className="flex items-center gap-2">
                  {m.bpm && <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(168,85,247,0.1)", color: "#c084fc" }}>{m.bpm} BPM</span>}
                  {m.key && <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(59,130,246,0.1)", color: "#60a5fa" }}>{m.key}</span>}
                  {m.match_score != null && <span className="text-xs font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(34,197,94,0.1)", color: "#22c55e" }}>{m.match_score}%</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* RAG Editorial Insight (Deep Knowledge) */}
      {results.rag_editorial && (
        <div className="mt-4 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
          <div className="flex items-center gap-2 mb-3">
            <span className="text-base">🧠</span>
            <h4 className="text-base font-bold">Deep Knowledge</h4>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(168,85,247,0.12)", color: "#c084fc" }}>RAG</span>
          </div>
          <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.7)" }}>{results.rag_editorial}</p>
          {results.rag_sources && results.rag_sources.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {results.rag_sources.slice(0, 4).map((s: any, i: number) => (
                <span key={i} className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: "rgba(255,255,255,0.04)", color: "rgba(255,255,255,0.45)" }}>
                  {s.title || s.doc_type || `Source ${i + 1}`}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Smart Ranked Tracks */}
      {results.smart_ranked_tracks && results.smart_ranked_tracks.length > 0 && (
        <div className="mt-4 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
          <div className="flex items-center gap-2 mb-3">
            <h4 className="text-base font-bold">Smart Matches</h4>
            {results.discovery_route && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(168,85,247,0.12)", color: "#c084fc" }}>
                {results.discovery_route}
              </span>
            )}
          </div>
          <div className="space-y-1.5">
            {results.smart_ranked_tracks.slice(0, 8).map((t: any, i: number) => (
              <div key={t.id + i} className="flex items-center gap-3 p-3 rounded-lg transition-all cursor-pointer"
                style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)" }}
                onClick={() => onTrackAnalysis({ title: t.name, artist: t.artists?.[0]?.name || "", id: t.id, artwork: t.album?.images?.[0]?.url, preview_url: t.preview_url })}>
                <span className="text-sm font-mono w-6 text-right font-bold" style={{ color: "rgba(255,255,255,0.3)" }}>{i + 1}</span>
                {t.album?.images?.[0]?.url && <img src={t.album.images[0].url} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" />}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold truncate">{t.name}</p>
                  <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{t.artists?.map((a: any) => a.name).join(", ")}</p>
                </div>
                {t.popularity != null && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ background: t.popularity > 70 ? "rgba(34,197,94,0.1)" : "rgba(249,115,22,0.1)", color: t.popularity > 70 ? "#22c55e" : "#f97316" }}>
                    {t.popularity > 70 ? "🔥" : "💎"} {t.popularity}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
