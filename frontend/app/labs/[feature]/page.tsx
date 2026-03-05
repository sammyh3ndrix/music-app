"use client";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";

const FEATURE_META: Record<string, { name: string; icon: string; color: string; endpoint: string; desc: string }> = {
  "sound-dna": { name: "Sound DNA", icon: "🧬", color: "#a855f7", endpoint: "/labs/sound-dna", desc: "Your taste genome — genres, energy, moods mapped out." },
  "breakout": { name: "Breakout Detector", icon: "📡", color: "#f59e0b", endpoint: "/labs/breakout", desc: "Artists about to blow up before they chart." },
  "signal-feed": { name: "Signal Feed", icon: "📊", color: "#3b82f6", endpoint: "/labs/signal-feed", desc: "Tracks gaining momentum across platforms." },
  "bridge-map": { name: "Bridge Map", icon: "🌉", color: "#8b5cf6", endpoint: "/labs/bridge-map", desc: "Artists connecting two different scenes." },
  "contrast": { name: "Contrast Engine", icon: "⚡", color: "#ef4444", endpoint: "/labs/contrast", desc: "Wildly different styles, overlapping fans." },
  "opportunity-gaps": { name: "Opportunity Gaps", icon: "🎯", color: "#22c55e", endpoint: "/labs/opportunity-gaps", desc: "Strong on one platform, sleeping on another." },
  "emerging-nodes": { name: "Emerging Nodes", icon: "🌱", color: "#06b6d4", endpoint: "/labs/emerging-nodes", desc: "Low-popularity artists gaining traction." },
  "scene-drift": { name: "Scene Drift", icon: "🌊", color: "#ec4899", endpoint: "/labs/scene-drift", desc: "How your taste is shifting over time." },
};

/* ── Radar Chart ──────────────────────────────────── */
function RadarChart({ values, labels, color }: { values: number[]; labels: string[]; color: string }) {
  const size = 280, cx = size / 2, cy = size / 2, r = 110;
  const n = values.length;
  const points = values.map((v, i) => {
    const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
    return { x: cx + Math.cos(angle) * r * v, y: cy + Math.sin(angle) * r * v };
  });
  const polyPoints = points.map(p => `${p.x},${p.y}`).join(" ");

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {[0.25, 0.5, 0.75, 1.0].map(level => (
        <polygon key={level} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1"
          points={Array.from({ length: n }, (_, i) => {
            const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
            return `${cx + Math.cos(angle) * r * level},${cy + Math.sin(angle) * r * level}`;
          }).join(" ")} />
      ))}
      {labels.map((label, i) => {
        const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
        const lx = cx + Math.cos(angle) * (r + 30);
        const ly = cy + Math.sin(angle) * (r + 30);
        return <text key={i} x={lx} y={ly} fill="rgba(255,255,255,0.6)" fontSize="11" fontWeight="bold" textAnchor="middle" dominantBaseline="middle">{label}</text>;
      })}
      <polygon fill={`${color}30`} stroke={color} strokeWidth="2" points={polyPoints} />
      {points.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="4" fill={color} />)}
    </svg>
  );
}

/* ── Score Bar ────────────────────────────────────── */
function ScoreBar({ label, value, max = 100, color }: { label: string; value: number; max?: number; color: string }) {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div className="mb-3">
      <div className="flex justify-between text-sm mb-1">
        <span className="text-white/70">{label}</span>
        <span className="font-bold">{Math.round(value)}</span>
      </div>
      <div className="h-2.5 rounded-full bg-white/[0.08]">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

/* ── Artist Card ──────────────────────────────────── */
function ArtistCard({ artist, color, extra }: { artist: any; color: string; extra?: React.ReactNode }) {
  const router = useRouter();
  return (
    <div className="group p-4 rounded-xl bg-white/[0.03] border border-white/[0.08] hover:bg-white/[0.05] hover:border-white/[0.12] transition-all cursor-pointer"
      onClick={() => router.push(`/search?q=${encodeURIComponent(`artist profile ${artist.name || artist.artist}`)}`)}>
      <div className="flex items-center gap-3">
        {artist.image && <img src={artist.image} alt="" className="w-12 h-12 rounded-full object-cover" />}
        <div className="flex-1 min-w-0">
          <div className="font-bold text-base truncate">{artist.name || artist.artist}</div>
          <div className="text-xs truncate text-white/50">
            {(artist.genres || []).slice(0, 3).join(" · ") || `Pop: ${artist.popularity || "?"}`}
          </div>
        </div>
        {extra}
      </div>
    </div>
  );
}

/* ── Main Page ────────────────────────────────────── */
export default function LabFeaturePage() {
  const params = useParams();
  const router = useRouter();
  const feature = String(params?.feature || "");
  const meta = FEATURE_META[feature];

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const doFetch = () => {
    if (!meta) return;
    setLoading(true);
    setError(null);
    api.get(meta.endpoint)
      .then((d: any) => setData(d))
      .catch((e: any) => setError(e?.message || "Failed to load"))
      .finally(() => setLoading(false));
  };

  useEffect(() => { doFetch(); }, [feature]);

  if (!meta) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#030108]">
        <div className="text-center">
          <p className="text-2xl font-bold mb-2">Lab not found</p>
          <button onClick={() => router.push("/labs")} className="text-purple-400 underline">Back to Labs</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#030108] via-[#0a0618] via-40% to-[#110b2e]">
      <div className="max-w-5xl mx-auto px-6 py-10">

        {/* Back */}
        <button onClick={() => router.push("/labs")}
          className="text-sm font-bold mb-6 flex items-center gap-2 text-white/50 hover:text-white/80 transition-colors">
          ← Back to Labs
        </button>

        {/* Header */}
        <div className="flex items-center gap-4 mb-2">
          <span className="text-4xl">{meta.icon}</span>
          <h1 className="text-4xl font-black tracking-tight">{meta.name}</h1>
        </div>
        <p className="text-lg text-white/50 mb-10">{meta.desc}</p>

        {/* Loading */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-10 h-10 border-[3px] border-t-transparent rounded-full animate-spin mb-4" style={{ borderColor: `${meta.color} transparent ${meta.color} ${meta.color}` }} />
            <p className="text-sm text-white/50">Running {meta.name}...</p>
          </div>
        )}

        {/* Error */}
        {error && !loading && (
          <div className="p-6 rounded-xl text-center bg-red-500/10 border border-red-500/30">
            <p className="text-red-400 font-bold">{error}</p>
            <button onClick={doFetch} className="mt-3 px-4 py-2 rounded-lg text-sm font-bold bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors">
              Retry
            </button>
          </div>
        )}

        {/* Data */}
        {data && !loading && (
          <div className="animate-fade-up">

            {/* ── SOUND DNA ── */}
            {feature === "sound-dna" && (
              <div>
                <div className="flex flex-col lg:flex-row gap-8 items-start">
                  <div className="shrink-0">
                    <RadarChart values={data.user_vector || []} labels={(data.dimensions || []).map((d: string) => d.charAt(0).toUpperCase() + d.slice(1))} color={meta.color} />
                  </div>
                  <div className="flex-1">
                    <div className="mb-6">
                      <span className="text-xs font-bold uppercase tracking-wider" style={{ color: meta.color }}>Your Sound</span>
                      <p className="text-2xl font-bold mt-1 capitalize">{data.taste_label || "Balanced"}</p>
                      <p className="text-sm mt-1 text-white/50">Based on {data.track_count || 0} tracks analyzed</p>
                    </div>
                    {(data.dimensions || []).map((dim: string, i: number) => (
                      <ScoreBar key={dim} label={dim.charAt(0).toUpperCase() + dim.slice(1)} value={Math.round((data.user_vector?.[i] || 0) * 100)} color={meta.color} />
                    ))}
                  </div>
                </div>
                {data.genre_distribution && Object.keys(data.genre_distribution).length > 0 && (
                  <div className="mt-10">
                    <h3 className="text-xl font-bold mb-4">Genre Distribution</h3>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(data.genre_distribution).slice(0, 15).map(([genre, weight]: [string, any]) => (
                        <span key={genre} className="px-3 py-1.5 rounded-full text-sm font-bold border"
                          style={{ background: `${meta.color}15`, borderColor: `${meta.color}30`, color: meta.color }}>
                          {genre} <span className="text-white/40">{Math.round(weight * 100)}%</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── BREAKOUT DETECTOR ── */}
            {feature === "breakout" && (
              <div>
                <p className="text-sm text-white/50 mb-6">Scanned {data.total_scanned || 0} artists</p>
                <div className="space-y-3">
                  {(data.artists || []).map((a: any, i: number) => (
                    <ArtistCard key={a.spotify_id || i} artist={a} color={meta.color} extra={
                      <div className="text-right shrink-0">
                        <div className="text-2xl font-black" style={{ color: meta.color }}>{a.breakout_score}</div>
                        <div className="text-[10px] font-bold text-white/40">
                          {a.platforms_rising}/{2} platforms · {Math.round(a.confidence * 100)}% conf
                        </div>
                      </div>
                    } />
                  ))}
                </div>
              </div>
            )}

            {/* ── SIGNAL FEED ── */}
            {feature === "signal-feed" && (
              <div className="space-y-3">
                {(data.tracks || []).map((t: any, i: number) => (
                  <div key={t.spotify_id || i}
                    className="flex items-center gap-4 p-4 rounded-xl bg-white/[0.03] border border-white/[0.08] hover:bg-white/[0.05] transition-all cursor-pointer"
                    onClick={() => router.push(`/search?analyzeTitle=${encodeURIComponent(t.title)}&analyzeArtist=${encodeURIComponent(t.artist)}`)}>
                    {t.image && <img src={t.image} alt="" className="w-12 h-12 rounded-lg object-cover" />}
                    <div className="flex-1 min-w-0">
                      <div className="font-bold truncate">{t.title}</div>
                      <div className="text-xs truncate text-white/50">{t.artist}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xl font-black" style={{ color: meta.color }}>{t.signal_score}</div>
                      <div className="flex gap-1 justify-end mt-1">
                        {(t.platforms || []).map((p: string) => (
                          <span key={p} className="text-[9px] font-bold px-1.5 py-0.5 rounded-full" style={{ background: `${meta.color}20`, color: meta.color }}>{p}</span>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* ── BRIDGE MAP ── */}
            {feature === "bridge-map" && (
              <div className="space-y-3">
                {(data.bridges || []).map((b: any, i: number) => (
                  <div key={i} className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.08]">
                    <div className="flex items-center gap-3 mb-2">
                      {b.image && <img src={b.image} alt="" className="w-10 h-10 rounded-full object-cover" />}
                      <div className="flex-1">
                        <div className="font-bold">{b.artist}</div>
                        <div className="text-xs text-white/50">{(b.genres || []).slice(0, 4).join(" · ")}</div>
                      </div>
                      <div className="text-xl font-black" style={{ color: meta.color }}>{b.bridge_score}</div>
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      <span className="px-2 py-1 rounded-full text-xs font-bold" style={{ background: `${meta.color}20`, color: meta.color }}>{b.scene_a}</span>
                      <span className="text-white/30">↔</span>
                      <span className="px-2 py-1 rounded-full text-xs font-bold" style={{ background: `${meta.color}20`, color: meta.color }}>{b.scene_b}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* ── CONTRAST ENGINE ── */}
            {feature === "contrast" && (
              <div className="space-y-4">
                {(data.pairs || []).map((p: any, i: number) => (
                  <div key={i} className="p-5 rounded-xl bg-white/[0.03] border border-white/[0.08]">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-bold uppercase tracking-wider" style={{ color: meta.color }}>Contrast: {p.contrast_score}%</span>
                      <span className="text-xs text-white/40">Genre diff: {p.genre_difference}%</span>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      {[p.artist_a, p.artist_b].map((a: any) => (
                        <div key={a.id} className="flex items-center gap-3 cursor-pointer hover:brightness-110"
                          onClick={() => router.push(`/search?q=${encodeURIComponent(`artist profile ${a.name}`)}`)}>
                          {a.image && <img src={a.image} alt="" className="w-10 h-10 rounded-full object-cover" />}
                          <div>
                            <div className="font-bold text-sm">{a.name}</div>
                            <div className="text-[10px] text-white/40">{(a.genres || []).slice(0, 2).join(", ")}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* ── OPPORTUNITY GAPS ── */}
            {feature === "opportunity-gaps" && (
              <div className="space-y-3">
                {(data.gaps || []).map((g: any, i: number) => (
                  <div key={i} className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.08]">
                    <div className="flex items-center gap-3 mb-3">
                      {g.image && <img src={g.image} alt="" className="w-10 h-10 rounded-full object-cover" />}
                      <div className="flex-1">
                        <div className="font-bold">{g.artist}</div>
                        <div className="text-xs text-white/50">
                          Strong on <span style={{ color: meta.color }}>{g.strong_platform}</span>, sleeping on <span className="text-red-400">{g.weak_platform}</span>
                        </div>
                      </div>
                      <div className="text-xl font-black" style={{ color: meta.color }}>{g.gap_score}</div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {Object.entries(g.scores || {}).map(([platform, score]: [string, any]) => (
                        <div key={platform} className="text-center p-2 rounded-lg bg-white/[0.04]">
                          <div className="text-lg font-bold">{Math.round(score)}</div>
                          <div className="text-[10px] font-bold uppercase text-white/40">{platform}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* ── EMERGING NODES ── */}
            {feature === "emerging-nodes" && (
              <div className="space-y-3">
                {(data.artists || []).map((a: any, i: number) => (
                  <ArtistCard key={a.spotify_id || i} artist={a} color={meta.color} extra={
                    <div className="text-right shrink-0">
                      <div className="text-2xl font-black" style={{ color: meta.color }}>{a.node_score}</div>
                      <div className="text-[10px] text-white/40">{a.your_plays} plays · {a.your_likes} likes</div>
                    </div>
                  } />
                ))}
              </div>
            )}

            {/* ── SCENE DRIFT ── */}
            {feature === "scene-drift" && (
              <div>
                <div className="flex items-center gap-6 mb-8">
                  <div className="text-center p-6 rounded-2xl border" style={{ background: `${meta.color}10`, borderColor: `${meta.color}25` }}>
                    <div className="text-5xl font-black" style={{ color: meta.color }}>{data.drift_score}%</div>
                    <div className="text-sm font-bold mt-1 text-white/50">Taste Drift</div>
                  </div>
                  <p className="text-base text-white/65">{data.label || "Analyzing your taste evolution..."}</p>
                </div>

                <div className="grid grid-cols-2 gap-6 mb-8">
                  <div>
                    <h3 className="text-lg font-bold mb-3 text-green-500">Growing</h3>
                    {(data.growing_genres || []).map((g: any) => (
                      <div key={g.genre} className="flex justify-between py-2 border-b border-white/[0.06]">
                        <span className="font-semibold">{g.genre}</span>
                        <span className="font-bold text-green-500">+{Math.round(g.delta * 100)}%</span>
                      </div>
                    ))}
                    {(!data.growing_genres?.length) && <p className="text-sm text-white/40">No significant growth detected</p>}
                  </div>
                  <div>
                    <h3 className="text-lg font-bold mb-3 text-red-400">Fading</h3>
                    {(data.fading_genres || []).map((g: any) => (
                      <div key={g.genre} className="flex justify-between py-2 border-b border-white/[0.06]">
                        <span className="font-semibold">{g.genre}</span>
                        <span className="font-bold text-red-400">{Math.round(g.delta * 100)}%</span>
                      </div>
                    ))}
                    {(!data.fading_genres?.length) && <p className="text-sm text-white/40">No significant fade detected</p>}
                  </div>
                </div>

                {data.periods && (
                  <div>
                    <h3 className="text-lg font-bold mb-4">Genre Snapshots</h3>
                    <div className="grid grid-cols-3 gap-4">
                      {Object.entries(data.periods).map(([period, genres]: [string, any]) => (
                        <div key={period} className="p-4 rounded-xl bg-white/[0.03] border border-white/[0.08]">
                          <div className="text-sm font-bold mb-3 capitalize" style={{ color: meta.color }}>
                            {period === "recent" ? "Last 4 weeks" : period === "medium" ? "Last 6 months" : "All time"}
                          </div>
                          {Object.entries(genres || {}).slice(0, 5).map(([g, w]: [string, any]) => (
                            <div key={g} className="text-xs py-1 flex justify-between">
                              <span>{g}</span>
                              <span className="text-white/40">{Math.round(w * 100)}%</span>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
