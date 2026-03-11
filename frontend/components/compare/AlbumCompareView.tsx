"use client";

import { useMemo, useState } from "react";
import { playTrackGlobal } from "@/components/PlayableTrack";

interface Props {
  albums: string[];
  apiData?: any;
  slotColors?: string[];
}

const COLORS_DEFAULT = ["#8b5cf6", "#3b82f6", "#10b981", "#f59e0b"];

const RADAR_FEATURES = ["energy", "danceability", "valence", "acousticness", "speechiness", "instrumentalness"] as const;
const RADAR_LABELS: Record<string, string> = {
  energy: "Energy", danceability: "Dance", valence: "Mood",
  acousticness: "Acoustic", speechiness: "Speech", instrumentalness: "Instrumental",
};
const BAR_FEATURES = ["energy", "danceability", "valence", "acousticness", "speechiness", "instrumentalness", "liveness"] as const;
const BAR_LABELS: Record<string, string> = {
  energy: "Energy", danceability: "Danceability", valence: "Mood (Valence)",
  acousticness: "Acousticness", speechiness: "Speechiness", instrumentalness: "Instrumentalness", liveness: "Liveness",
};

/* ── Helpers ─────────────────────────────── */

function fmtDuration(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSec / 60);
  const seconds = totalSec % 60;
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}h ${mins}m`;
  }
  return `${minutes}m ${seconds}s`;
}

function fmtTrackDuration(ms: number): string {
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function pct(v: number): string { return `${Math.round(v * 100)}%`; }

function moodLabel(v: number): string {
  return v > 0.6 ? "Euphoric" : v > 0.4 ? "Neutral" : v > 0.2 ? "Melancholic" : "Dark";
}
function energyLabel(v: number): string {
  return v > 0.7 ? "Explosive" : v > 0.4 ? "Moderate" : "Chill";
}

/* ── Parse text sections from answer ─────────────────── */

function parseTextSections(answer: string): {
  differences: string[]; similarities: string[]; standouts: string[];
  lyrical: string[]; critical: string[]; cultural: string[]; overlap: string[];
} {
  const differences: string[] = [];
  const similarities: string[] = [];
  const standouts: string[] = [];
  const lyrical: string[] = [];
  const critical: string[] = [];
  const cultural: string[] = [];
  const overlap: string[] = [];
  let section = "none";

  for (const raw of (answer || "").split("\n")) {
    const line = raw.trim();
    if (!line || /^[-━═]{4,}$/.test(line)) continue;
    const norm = line.replace(/^[-*#\s]+/, "").replace(/[🎤🎵🎧⚡🤝🌍👑🎹🎶]/g, "").toLowerCase();

    if (norm.includes("key difference") || norm.includes("differences")) { section = "diff"; continue; }
    if (norm.includes("similarit")) { section = "sim"; continue; }
    if (norm.includes("standout")) { section = "standout"; continue; }
    if (norm.includes("lyrical") && norm.includes("thematic")) { section = "lyrical"; continue; }
    if (norm.includes("critical") && norm.includes("commercial")) { section = "critical"; continue; }
    if (norm.includes("cultural context")) { section = "cultural"; continue; }
    if (norm.includes("listener") && norm.includes("overlap")) { section = "overlap"; continue; }
    if (norm.includes("album comparison") || norm.startsWith("===")) continue;
    if (norm.startsWith("---") && !norm.startsWith("----")) continue;

    const cleaned = line.replace(/^[\-*•\s]+/, "").trim();
    if (!cleaned) continue;
    if (section === "diff") differences.push(cleaned);
    else if (section === "sim") similarities.push(cleaned);
    else if (section === "standout") standouts.push(cleaned);
    else if (section === "lyrical") lyrical.push(cleaned);
    else if (section === "critical") critical.push(cleaned);
    else if (section === "cultural") cultural.push(cleaned);
    else if (section === "overlap") overlap.push(cleaned);
  }
  return { differences, similarities, standouts, lyrical, critical, cultural, overlap };
}

/* ── Radar Chart (SVG) ─────────────────────────── */

function RadarChart({ profiles, colors, size = 220 }: { profiles: Record<string, number>[]; colors: string[]; size?: number }) {
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.38;
  const n = RADAR_FEATURES.length;

  const angleStep = (2 * Math.PI) / n;
  const point = (i: number, val: number) => {
    const angle = angleStep * i - Math.PI / 2;
    return { x: cx + r * val * Math.cos(angle), y: cy + r * val * Math.sin(angle) };
  };

  // Grid rings
  const rings = [0.25, 0.5, 0.75, 1.0];

  return (
    <svg viewBox={`0 0 ${size} ${size}`} style={{ width: "100%", maxWidth: size, height: "auto" }}>
      {/* Grid */}
      {rings.map((ring) => (
        <polygon key={ring}
          points={Array.from({ length: n }, (_, i) => { const p = point(i, ring); return `${p.x},${p.y}`; }).join(" ")}
          fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="0.5" />
      ))}
      {/* Axes */}
      {RADAR_FEATURES.map((_, i) => {
        const p = point(i, 1);
        return <line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="rgba(148,163,184,0.08)" strokeWidth="0.5" />;
      })}
      {/* Data polygons */}
      {profiles.map((prof, pi) => {
        const pts = RADAR_FEATURES.map((f, i) => point(i, prof[f] ?? 0));
        return (
          <g key={pi}>
            <polygon
              points={pts.map(p => `${p.x},${p.y}`).join(" ")}
              fill={colors[pi]} fillOpacity={0.12} stroke={colors[pi]} strokeWidth="1.5" strokeOpacity={0.8} />
            {pts.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r="2.5" fill={colors[pi]} opacity={0.9} />
            ))}
          </g>
        );
      })}
      {/* Labels */}
      {RADAR_FEATURES.map((f, i) => {
        const p = point(i, 1.18);
        return (
          <text key={f} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central"
            fill="var(--text-dim)" fontSize="9" fontWeight="500">
            {RADAR_LABELS[f]}
          </text>
        );
      })}
    </svg>
  );
}

/* ── Main Component ─────────────────────────── */

export default function AlbumCompareView({ albums, apiData, slotColors }: Props) {
  const colors = slotColors || COLORS_DEFAULT;
  const [expandedTracks, setExpandedTracks] = useState<Record<number, boolean>>({});

  // Extract album data from API response
  const albumData = useMemo(() => {
    if (!apiData?.data) return albums.map(name => ({ name }));
    const d = apiData.data;
    return ["a", "b", "c", "d"].slice(0, albums.length).map((key, i) => {
      return d[key] || { name: albums[i] };
    });
  }, [apiData, albums]);

  const { differences, similarities, standouts, lyrical, critical, cultural, overlap } = useMemo(
    () => parseTextSections(apiData?.answer || ""),
    [apiData?.answer]
  );

  // Build radar profiles from audio_profile data
  const radarProfiles = useMemo(() => {
    return albumData.map(a => {
      const prof = a.audio_profile || {};
      const result: Record<string, number> = {};
      for (const f of RADAR_FEATURES) {
        if (prof[f] != null) result[f] = prof[f];
      }
      return result;
    });
  }, [albumData]);

  const hasRadar = radarProfiles.some(p => Object.keys(p).length >= 3);

  return (
    <div className="space-y-5">

      {/* ── Album Identity Cards ── */}
      <div className="album-compare-side-by-side album-compare-grid gap-4 animate-fade-up" style={{ display: "grid", gridTemplateColumns: `repeat(${albumData.length}, 1fr)` }}>
        {albumData.map((album: any, i: number) => {
          const prof = album.audio_profile || {};
          return (
            <div key={i} className="glass p-5 rounded-2xl">
              <div className="flex items-start gap-3 mb-4">
                {album.image ? (
                  <img src={album.image} alt="" className="w-20 h-20 rounded-xl object-cover shrink-0"
                    style={{ border: `2px solid ${colors[i]}25` }} loading="lazy" />
                ) : (
                  <div className="w-20 h-20 rounded-xl shrink-0 flex items-center justify-center"
                    style={{ background: "var(--bg-elevated)", border: `2px solid ${colors[i]}25` }}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ opacity: 0.3 }}>
                      <rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="12" cy="12" r="4" />
                    </svg>
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h3 className="text-[15px] font-semibold truncate" style={{ color: colors[i] }}>{album.name}</h3>
                  {album.artist && <p className="text-[12px] truncate" style={{ color: "var(--text-secondary)" }}>{album.artist}</p>}
                  {album.release_date && <p className="text-[11px]" style={{ color: "var(--text-dim)" }}>{album.release_date}</p>}
                </div>
              </div>

              {/* Stats grid */}
              <div className="grid grid-cols-2 gap-2 mb-3 album-compare-grid">
                <div className="p-2.5 rounded-xl text-center" style={{ background: "var(--bg-surface)" }}>
                  <div className="text-lg font-bold" style={{ color: colors[i], letterSpacing: "-0.02em" }}>
                    {album.total_tracks ?? "?"}
                  </div>
                  <div className="text-[10px]" style={{ color: "var(--text-dim)" }}>Tracks</div>
                </div>
                <div className="p-2.5 rounded-xl text-center" style={{ background: "var(--bg-surface)" }}>
                  <div className="text-lg font-bold" style={{ color: colors[i], letterSpacing: "-0.02em" }}>
                    {album.total_duration_ms ? fmtDuration(album.total_duration_ms) : "?"}
                  </div>
                  <div className="text-[10px]" style={{ color: "var(--text-dim)" }}>Runtime</div>
                </div>
              </div>

              {/* Audio profile stats */}
              {Object.keys(prof).length > 0 && (
                <div className="space-y-2 text-[13px]" style={{ color: "var(--text-secondary)" }}>
                  {prof.tempo != null && (
                    <div className="flex justify-between">
                      <span>Avg BPM</span>
                      <span className="font-mono font-semibold" style={{ color: "var(--text-primary)" }}>{Math.round(prof.tempo)}</span>
                    </div>
                  )}
                  {prof.energy != null && (
                    <div className="flex justify-between">
                      <span>Energy</span>
                      <span className="font-medium" style={{ color: "var(--text-primary)" }}>{pct(prof.energy)} · {energyLabel(prof.energy)}</span>
                    </div>
                  )}
                  {prof.danceability != null && (
                    <div className="flex justify-between">
                      <span>Danceability</span>
                      <span className="font-mono font-medium" style={{ color: "var(--text-primary)" }}>{pct(prof.danceability)}</span>
                    </div>
                  )}
                  {prof.valence != null && (
                    <div className="flex justify-between">
                      <span>Mood</span>
                      <span className="font-medium" style={{ color: "var(--text-primary)" }}>{pct(prof.valence)} · {moodLabel(prof.valence)}</span>
                    </div>
                  )}
                  {prof.dominant_key && (
                    <div className="flex justify-between">
                      <span>Dominant Key</span>
                      <span className="font-medium" style={{ color: "var(--text-primary)" }}>{prof.dominant_key}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Genre tags */}
              {album.genres?.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {album.genres.slice(0, 5).map((g: string) => (
                    <span key={g} className="px-2 py-0.5 rounded-full text-[9px] font-medium"
                      style={{ background: `${colors[i]}15`, border: `1px solid ${colors[i]}25`, color: colors[i] }}>
                      {g}
                    </span>
                  ))}
                </div>
              )}

              {album.spotify_url && (
                <a href={album.spotify_url} target="_blank" rel="noopener noreferrer"
                  className="text-[11px] mt-3 inline-block transition-all duration-200 hover:opacity-80"
                  style={{ color: "var(--text-secondary)" }}>
                  Open on Spotify ↗
                </a>
              )}
            </div>
          );
        })}
      </div>

      {/* ── Radar Chart ── */}
      {hasRadar && (
        <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.08s" }}>
          <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ opacity: 0.5 }}>
              <polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2" />
            </svg>
            Sound Profile Radar
          </h3>
          <div className="flex items-center justify-center album-compare-chart">
            <RadarChart profiles={radarProfiles} colors={colors} size={240} />
          </div>
          <div className="flex items-center justify-center gap-5 mt-3">
            {albumData.map((a: any, i: number) => (
              <div key={i} className="flex items-center gap-1.5">
                <div className="w-2.5 h-2.5 rounded-full" style={{ background: colors[i] }} />
                <span className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>{a.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Audio Feature Bars (detailed) ── */}
      {hasRadar && (
        <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.12s" }}>
          <h3 className="text-[13px] font-semibold mb-5 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.5 }}>
              <rect x="3" y="3" width="18" height="18" rx="2" /><path d="M7 17V13M12 17V7M17 17V11" />
            </svg>
            Audio DNA Comparison
          </h3>
          {BAR_FEATURES.map((metric) => {
            const vals = radarProfiles.map(p => p[metric as string]);
            if (vals.every(v => v == null)) return null;
            return (
              <div key={metric} className="mb-4">
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-medium">{BAR_LABELS[metric]}</span>
                  <div className="flex gap-4 text-[10px] font-mono">
                    {vals.map((v, i) => (
                      <span key={i} style={{ color: colors[i] }}>{v != null ? pct(v) : "—"}</span>
                    ))}
                  </div>
                </div>
                <div className="relative h-3 rounded-full overflow-hidden" style={{ background: "var(--bg-surface)" }}>
                  {vals.map((v, i) => v != null ? (
                    <div key={i} className="absolute h-full rounded-full transition-all duration-1000"
                      style={{ width: `${v * 100}%`, background: colors[i], opacity: 0.6, mixBlendMode: i > 0 ? "screen" : "normal" }} />
                  ) : null)}
                </div>
              </div>
            );
          })}

          {/* Tempo comparison (not 0–1 scaled) */}
          {albumData.some((a: any) => a.audio_profile?.tempo) && (
            <div className="mb-4">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium">Avg Tempo (BPM)</span>
                <div className="flex gap-4 text-[10px] font-mono">
                  {albumData.map((a: any, i: number) => (
                    <span key={i} style={{ color: colors[i] }}>{a.audio_profile?.tempo ? Math.round(a.audio_profile.tempo) : "—"}</span>
                  ))}
                </div>
              </div>
              {(() => {
                const tempos = albumData.map((a: any) => a.audio_profile?.tempo || 0);
                const maxTempo = Math.max(...tempos, 180);
                return (
                  <div className="relative h-3 rounded-full overflow-hidden" style={{ background: "var(--bg-surface)" }}>
                    {tempos.map((t: number, i: number) => t > 0 ? (
                      <div key={i} className="absolute h-full rounded-full transition-all duration-1000"
                        style={{ width: `${(t / maxTempo) * 100}%`, background: colors[i], opacity: 0.6, mixBlendMode: i > 0 ? "screen" : "normal" }} />
                    ) : null)}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Loudness comparison */}
          {albumData.some((a: any) => a.audio_profile?.loudness != null) && (
            <div className="mb-2">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium">Avg Loudness (dB)</span>
                <div className="flex gap-4 text-[10px] font-mono">
                  {albumData.map((a: any, i: number) => (
                    <span key={i} style={{ color: colors[i] }}>{a.audio_profile?.loudness != null ? a.audio_profile.loudness.toFixed(1) : "—"}</span>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center gap-4 mt-3 pt-3" style={{ borderTop: "1px solid var(--border-subtle)" }}>
            {albumData.map((a: any, i: number) => (
              <div key={i} className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full" style={{ background: colors[i] }} />
                <span className="text-[10px]" style={{ color: "var(--text-dim)" }}>{a.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Key / Genre Distribution ── */}
      {albumData.some((a: any) => a.audio_profile?.key_distribution || a.genres?.length) && (
        <div className="album-compare-grid gap-4 animate-fade-up" style={{ display: "grid", gridTemplateColumns: `repeat(${albumData.length}, 1fr)`, animationDelay: "0.16s" }}>
          {albumData.map((album: any, i: number) => {
            const keyDist = album.audio_profile?.key_distribution || {};
            const genres = album.genres || [];
            if (!Object.keys(keyDist).length && !genres.length) return <div key={i} />;
            return (
              <div key={i} className="glass p-4 rounded-xl">
                <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: colors[i] }}>{album.name}</p>
                {Object.keys(keyDist).length > 0 && (
                  <div className="mb-3">
                    <p className="text-[10px] font-semibold mb-1.5" style={{ color: "var(--text-dim)" }}>KEY DISTRIBUTION</p>
                    <div className="space-y-1">
                      {Object.entries(keyDist).slice(0, 4).map(([key, count]) => (
                        <div key={key} className="flex items-center gap-2">
                          <span className="text-[11px] font-mono w-16" style={{ color: "var(--text-secondary)" }}>{key}</span>
                          <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: "var(--bg-surface)" }}>
                            <div className="h-full rounded-full" style={{
                              width: `${((count as number) / Math.max(...Object.values(keyDist).map(Number))) * 100}%`,
                              background: colors[i], opacity: 0.7,
                            }} />
                          </div>
                          <span className="text-[9px] font-mono" style={{ color: "var(--text-dim)" }}>{count as number}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {genres.length > 0 && (
                  <div>
                    <p className="text-[10px] font-semibold mb-1.5" style={{ color: "var(--text-dim)" }}>GENRES</p>
                    <div className="flex flex-wrap gap-1">
                      {genres.slice(0, 6).map((g: string) => (
                        <span key={g} className="px-2 py-0.5 rounded-full text-[9px] font-medium"
                          style={{ background: `${colors[i]}12`, border: `1px solid ${colors[i]}20`, color: colors[i] }}>
                          {g}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── Differences ── */}
      {differences.length > 0 && (
        <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.2s" }}>
          <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
            </svg>
            Key Differences
          </h3>
          <div className="space-y-2">
            {differences.map((line, i) => (
              <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "var(--bg-surface)" }}>
                <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "#fbbf24", opacity: 0.6 }}>▸</span>
                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>{line}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Similarities ── */}
      {similarities.length > 0 && (
        <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.24s" }}>
          <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <circle cx="9" cy="12" r="5" /><circle cx="15" cy="12" r="5" />
            </svg>
            Similarities
          </h3>
          <div className="space-y-2">
            {similarities.map((line, i) => (
              <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "var(--bg-surface)" }}>
                <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "#34d399", opacity: 0.6 }}>▸</span>
                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>{line}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Standout Tracks ── */}
      {standouts.length > 0 && (
        <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.28s" }}>
          <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#f59e0b" }}>
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
            Standout Tracks
          </h3>
          <div className="space-y-2">
            {standouts.map((line, i) => (
              <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "var(--bg-surface)" }}>
                <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "#f59e0b", opacity: 0.6 }}>★</span>
                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>{line}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Track Listings ── */}
      {albumData.some((a: any) => a.tracks?.length > 0) && (
        <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.32s" }}>
          <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent-primary)" }}>
              <path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" />
            </svg>
            Track Listings
          </h3>
          <div className="album-compare-grid gap-6" style={{ display: "grid", gridTemplateColumns: `repeat(${albumData.length}, 1fr)` }}>
            {albumData.map((album: any, i: number) => {
              const tracks = album.tracks || [];
              const isExpanded = expandedTracks[i];
              const visibleTracks = isExpanded ? tracks : tracks.slice(0, 5);
              return (
                <div key={i}>
                  <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: colors[i] }}>{album.name}</p>
                  <div className="space-y-1">
                    {visibleTracks.map((t: any, j: number) => (
                      <div key={j}
                        className="flex items-center gap-2 py-1.5 px-2 rounded-lg transition hover:bg-white/[0.04] cursor-pointer group"
                        onClick={() => playTrackGlobal?.(t.name, t.artist, album.image)}>
                        <span className="text-[10px] font-mono w-4 text-center" style={{ color: "var(--text-dim)" }}>
                          {t.track_number || j + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-semibold truncate group-hover:text-purple-300" style={{ color: "var(--text-primary)" }}>
                            {t.name}
                          </p>
                          <div className="flex items-center gap-2 text-[9px]" style={{ color: "var(--text-dim)" }}>
                            {t.duration_ms && <span>{fmtTrackDuration(t.duration_ms)}</span>}
                            {t.energy != null && <span>⚡{pct(t.energy)}</span>}
                            {t.tempo != null && <span>{Math.round(t.tempo)}bpm</span>}
                          </div>
                        </div>
                      </div>
                    ))}
                    {tracks.length > 5 && (
                      <button
                        onClick={() => setExpandedTracks(p => ({ ...p, [i]: !p[i] }))}
                        className="text-[10px] font-medium px-2 py-1 mt-1 rounded-md transition hover:bg-white/[0.06]"
                        style={{ color: colors[i] }}>
                        {isExpanded ? "Show less" : `Show all ${tracks.length} tracks`}
                      </button>
                    )}
                    {tracks.length === 0 && <p className="text-[10px]" style={{ color: "var(--text-dim)" }}>No tracks available</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Lyrical & Thematic Contrast ── */}
      {albumData.some((a: any) => a.dominant_themes?.length > 0) && (
        <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.36s" }}>
          <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
            </svg>
            Lyrical & Thematic Contrast
          </h3>
          <div className="album-compare-grid gap-4" style={{ display: "grid", gridTemplateColumns: `repeat(${albumData.length}, 1fr)` }}>
            {albumData.map((album: any, i: number) => {
              const themes = album.dominant_themes || [];
              const style = album.narrative_style || "";
              const arc = album.mood_arc || "";
              if (!themes.length && !style && !arc) return <div key={i} />;
              return (
                <div key={i} className="glass p-4 rounded-xl space-y-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: colors[i] }}>{album.name}</p>

                  {/* Narrative style badge */}
                  {style && (
                    <span className="inline-block px-2.5 py-1 rounded-full text-[10px] font-semibold capitalize"
                      style={{ background: `${colors[i]}18`, border: `1px solid ${colors[i]}30`, color: colors[i] }}>
                      {style}
                    </span>
                  )}

                  {/* Theme pills */}
                  {themes.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {themes.map((t: string) => (
                        <span key={t} className="px-2 py-0.5 rounded-full text-[9px] font-medium"
                          style={{ background: "#f59e0b15", border: "1px solid #f59e0b25", color: "#f59e0b" }}>
                          {t}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Mood arc */}
                  {arc && (
                    <div className="p-3 rounded-lg" style={{ background: "var(--bg-surface)", borderLeft: `3px solid ${colors[i]}40` }}>
                      <p className="text-[10px] font-semibold mb-1" style={{ color: "var(--text-dim)" }}>MOOD ARC</p>
                      <p className="text-[11px] italic leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                        &ldquo;{arc}&rdquo;
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Critical & Commercial Impact ── */}
      {albumData.some((a: any) => a.critical_score != null) && (
        <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.4s" }}>
          <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
            </svg>
            Critical & Commercial Impact
          </h3>
          <div className="album-compare-grid gap-4" style={{ display: "grid", gridTemplateColumns: `repeat(${albumData.length}, 1fr)` }}>
            {albumData.map((album: any, i: number) => {
              const score = album.critical_score;
              const consensus = album.critical_consensus || "";
              const awards = album.awards || "";
              const peak = album.commercial_peak || "";
              if (score == null && !consensus) return <div key={i} />;
              return (
                <div key={i} className="glass p-4 rounded-xl space-y-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: colors[i] }}>{album.name}</p>
                  <div className="flex items-start gap-3">
                    {score != null && (
                      <div className="text-center shrink-0">
                        <div className="text-3xl font-bold" style={{ color: score >= 80 ? "#34d399" : score >= 60 ? "#fbbf24" : "#f87171", letterSpacing: "-0.03em" }}>
                          {score}
                        </div>
                        <div className="text-[9px]" style={{ color: "var(--text-dim)" }}>/ 100</div>
                      </div>
                    )}
                    {consensus && (
                      <p className="text-[11px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{consensus}</p>
                    )}
                  </div>
                  {(awards || peak) && (
                    <div className="flex flex-wrap gap-1.5">
                      {peak && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-semibold"
                          style={{ background: "#3b82f615", border: "1px solid #3b82f625", color: "#3b82f6" }}>
                          {peak}
                        </span>
                      )}
                      {awards && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-medium"
                          style={{ background: "#f59e0b12", border: "1px solid #f59e0b20", color: "#f59e0b" }}>
                          {awards}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Cultural Context ── */}
      {albumData.some((a: any) => a.era_significance || a.artist_evolution) && (
        <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.44s" }}>
          <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <circle cx="12" cy="12" r="10" /><path d="M2 12h20" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
            </svg>
            Cultural Context
          </h3>
          <div className="album-compare-grid gap-4" style={{ display: "grid", gridTemplateColumns: `repeat(${albumData.length}, 1fr)` }}>
            {albumData.map((album: any, i: number) => {
              const era = album.era_significance || "";
              const evo = album.artist_evolution || "";
              const influence = album.influence_impact || "";
              if (!era && !evo && !influence) return <div key={i} />;
              return (
                <div key={i} className="glass p-4 rounded-xl space-y-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: colors[i] }}>{album.name}</p>
                  {era && (
                    <div>
                      <p className="text-[10px] font-semibold mb-1" style={{ color: "var(--text-dim)" }}>ERA SIGNIFICANCE</p>
                      <p className="text-[11px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{era}</p>
                    </div>
                  )}
                  {evo && (
                    <div>
                      <p className="text-[10px] font-semibold mb-1" style={{ color: "var(--text-dim)" }}>ARTIST EVOLUTION</p>
                      <p className="text-[11px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{evo}</p>
                    </div>
                  )}
                  {influence && (
                    <div>
                      <p className="text-[10px] font-semibold mb-1" style={{ color: "var(--text-dim)" }}>INFLUENCE</p>
                      <p className="text-[11px] leading-relaxed" style={{ color: "var(--text-secondary)" }}>{influence}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Listener & Taste Overlap ── */}
      {albumData.some((a: any) => a.listener_overlap_score != null) && (
        <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.48s" }}>
          <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            Listener & Taste Overlap
          </h3>
          {(() => {
            const overlapAnalysis = apiData?.overlap_analysis || albumData[0]?.listener_overlap_analysis || null;
            const score = overlapAnalysis?.score ?? albumData[0]?.listener_overlap_score ?? 0;
            const shared = overlapAnalysis?.shared_related_artists || albumData[0]?.shared_taste_artists || [];
            const reasons = overlapAnalysis?.top_reasons || albumData[0]?.listener_overlap_reasons || [];
            const confidenceLabel = overlapAnalysis?.confidence_label || albumData[0]?.listener_overlap_confidence_label;
            const confidence = overlapAnalysis?.confidence ?? albumData[0]?.listener_overlap_confidence;
            return (
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <div className="text-center">
                    <div className="text-3xl font-bold" style={{
                      color: score >= 60 ? "#34d399" : score >= 30 ? "#fbbf24" : "#f87171",
                      letterSpacing: "-0.03em",
                    }}>
                      {score}%
                    </div>
                    <div className="text-[9px]" style={{ color: "var(--text-dim)" }}>overlap</div>
                    {confidenceLabel && (
                      <div className="text-[9px] mt-1 uppercase" style={{ color: "var(--text-dim)" }}>
                        {confidenceLabel}{confidence != null ? ` (${Math.round(confidence * 100)}%)` : ""}
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="h-3 rounded-full overflow-hidden" style={{ background: "var(--bg-surface)" }}>
                      <div className="h-full rounded-full transition-all duration-1000" style={{
                        width: `${score}%`,
                        background: score >= 60 ? "#34d399" : score >= 30 ? "#fbbf24" : "#f87171",
                        opacity: 0.7,
                      }} />
                    </div>
                  </div>
                </div>
                {shared.length > 0 && (
                  <div>
                    <p className="text-[10px] font-semibold mb-2" style={{ color: "var(--text-dim)" }}>SHARED TASTE ARTISTS</p>
                    <div className="flex flex-wrap gap-1.5">
                      {shared.slice(0, 10).map((name: string) => (
                        <span key={name} className="px-2 py-0.5 rounded-full text-[9px] font-medium"
                          style={{ background: "#34d39912", border: "1px solid #34d39920", color: "#34d399" }}>
                          {name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {reasons.length > 0 && (
                  <div>
                    <p className="text-[10px] font-semibold mb-2" style={{ color: "var(--text-dim)" }}>WHY THIS SCORE</p>
                    <div className="space-y-1.5">
                      {reasons.slice(0, 4).map((r: any, idx: number) => (
                        <p key={idx} className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                          • {String(r.signal || "signal").replaceAll("_", " ")}: +{Number(r.contribution || 0).toFixed(1)} ({r.evidence || ""})
                        </p>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
