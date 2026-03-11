"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
import { useRouter } from "next/navigation";
import { playDirectAudio } from "@/components/MiniPlayer";

/* ── Constants ── */

type ViewMode = "discover" | "leaderboard" | "playlists" | "podcasts";
type LeaderboardType = "artists" | "tracks";

const GENRES = [
  "", "Hip Hop", "Rap", "Trap", "Drill", "R&B", "Neo Soul", "Pop", "Indie Pop",
  "Rock", "Indie Rock", "Punk", "Metal", "Alternative", "Grunge",
  "EDM", "House", "Techno", "Drum & Bass", "Lo-Fi", "Ambient", "Phonk",
  "Latin", "Reggaeton", "Afrobeats", "Amapiano", "Dancehall", "Reggae",
  "Jazz", "Blues", "Soul", "Funk", "Gospel", "Country", "Folk",
  "Classical", "Spoken Word", "Experimental",
];
const REGIONS = ["", "US", "Northeast", "Southeast", "Midwest", "Southwest", "West", "Global"];
const TIMEFRAMES = [
  { value: "7d", label: "Week" },
  { value: "30d", label: "Month" },
  { value: "all", label: "All" },
];

const PALETTE = [
  { bg: "#8b5cf614", stroke: "#8b5cf6" },
  { bg: "#ec489914", stroke: "#ec4899" },
  { bg: "#3b82f614", stroke: "#3b82f6" },
  { bg: "#f59e0b14", stroke: "#f59e0b" },
  { bg: "#10b98114", stroke: "#10b981" },
];

/* ── Icons (stroke-based, consistent 24×24 viewBox) ── */

function IconMic({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="2" width="6" height="12" rx="3" />
      <path d="M19 10v1a7 7 0 0 1-14 0v-1" />
      <line x1="12" y1="19" x2="12" y2="22" />
    </svg>
  );
}

function IconMusic({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  );
}

function IconTrending({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
      <polyline points="17 6 23 6 23 12" />
    </svg>
  );
}

function IconSearch({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function IconTrophy({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" />
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20 7 22" />
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20 17 22" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
    </svg>
  );
}

function IconPlay({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function IconChevron({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

/* ── Helpers ── */

function getName(item: any): string {
  return item.artist_name || item.artist || item.name || "Artist";
}
function getTrackName(item: any): string {
  return item.track_name || item.title || "Untitled";
}
function fmtNum(n: any): string {
  if (!n && n !== 0) return "";
  const v = Number(n);
  if (isNaN(v)) return String(n);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return String(v);
}
function pal(i: number) {
  return PALETTE[i % PALETTE.length];
}

/* ── Page ── */

export default function ListenPage() {
  const router = useRouter();
  const [view, setView] = useState<ViewMode>("discover");
  const [lbType, setLbType] = useState<LeaderboardType>("tracks");
  const [genre, setGenre] = useState("");
  const [region, setRegion] = useState("");
  const [timeframe, setTimeframe] = useState("30d");
  const [sort, setSort] = useState("trending");
  const [loading, setLoading] = useState(true);

  const [discoverTracks, setDiscoverTracks] = useState<any[]>([]);
  const [lbArtists, setLbArtists] = useState<any[]>([]);
  const [lbTracks, setLbTracks] = useState<any[]>([]);

  useEffect(() => {
    if (!api.getToken()) router.push("/login?redirect=/listen");
  }, [router]);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      try {
        if (view === "discover") {
          const p: Record<string, string> = { sort, timeframe };
          if (genre) p.genre = genre;
          if (region) p.region = region;
          const d = await api.discoverUploads(p);
          if (alive) setDiscoverTracks(d?.tracks || []);
        } else {
          const p: Record<string, string> = { timeframe };
          if (genre) p.genre = genre;
          if (region) p.region = region;
          if (lbType === "artists") {
            const d = await api.leaderboardTopArtists(p);
            if (alive) setLbArtists(d?.artists || []);
          } else {
            const d = await api.leaderboardTopTracks(p);
            if (alive) setLbTracks(d?.tracks || []);
          }
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [view, lbType, genre, region, timeframe, sort]);

  const trendingArtists = useMemo(() => (discoverTracks || []).slice(0, 12), [discoverTracks]);
  const lbRows = lbType === "artists" ? lbArtists : lbTracks;

  /* Shared pill style */
  const pill = (active: boolean) => ({
    background: active ? "rgba(255,255,255,.1)" : "transparent",
    color: active ? "var(--text-primary)" : "var(--text-secondary)",
  });
  const accentPill = (active: boolean) => ({
    background: active ? "rgba(139,92,246,.18)" : "transparent",
    color: active ? "var(--accent-primary)" : "var(--text-secondary)",
  });

  return (
    <div style={{ minHeight: "100dvh", background: "var(--bg-primary)" }}>
      <Nav />

      {/* Page container — centered, mobile-safe padding bottom for MiniPlayer */}
      <main className="listen-page-container" style={{ maxWidth: 880, margin: "0 auto", padding: "24px 16px 120px" }}>

        {/* ─── Header ─── */}
        <h1 style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em", marginBottom: 4 }}>
          Listen
        </h1>
        <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 24, lineHeight: 1.4 }}>
          Discover music from artists on the platform
        </p>

        {/* ─── View toggle (segmented control) ─── */}
        <div className="mobile-scroll-tabs" style={{
          display: "inline-flex", borderRadius: 10, padding: 3,
          background: "var(--bg-surface)", marginBottom: 16,
        }}>
          {(["discover", "leaderboard", "playlists", "podcasts"] as ViewMode[]).map((v) => (
            <button key={v} onClick={() => v !== "podcasts" && setView(v)} style={{
              padding: "6px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600,
              border: "none", cursor: v === "podcasts" ? "default" : "pointer", transition: "all .15s",
              background: view === v ? "var(--bg-elevated)" : "transparent",
              color: v === "podcasts" ? "var(--text-dim)" : (view === v ? "var(--text-primary)" : "var(--text-secondary)"),
              boxShadow: view === v ? "0 1px 4px rgba(0,0,0,.25)" : "none",
              opacity: v === "podcasts" ? 0.5 : 1,
              position: "relative",
            }}>
              {v === "discover" ? "Discover" : v === "leaderboard" ? "Leaderboard" : v === "playlists" ? "Playlists" : "Podcasts"}
              {v === "podcasts" && <span style={{ fontSize: 9, position: "absolute", top: -2, right: -4, background: "rgba(168,85,247,0.3)", color: "#c084fc", padding: "1px 4px", borderRadius: 6, fontWeight: 700 }}>Soon</span>}
            </button>
          ))}
        </div>

        {/* ─── Filter bar ─── */}
        {(view === "discover" || view === "leaderboard") && <div className="mobile-scroll-tabs" style={{
          display: "flex", alignItems: "center", gap: 6,
          marginBottom: 28, overflowX: "auto", paddingBottom: 4,
          scrollbarWidth: "none", WebkitOverflowScrolling: "touch",
        }}>
          {TIMEFRAMES.map((t) => (
            <button key={t.value} onClick={() => setTimeframe(t.value)} style={{
              flexShrink: 0, padding: "5px 12px", borderRadius: 20,
              fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer",
              whiteSpace: "nowrap", transition: "all .15s",
              ...accentPill(timeframe === t.value),
            }}>
              {t.label}
            </button>
          ))}

          <span style={{ width: 1, height: 14, flexShrink: 0, margin: "0 4px", background: "var(--border-subtle)" }} />

          {/* Genre select — styled as a pill, not a form input */}
          <select value={genre} onChange={(e) => setGenre(e.target.value)} style={{
            flexShrink: 0, padding: "5px 12px", borderRadius: 20,
            fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer",
            appearance: "none", WebkitAppearance: "none", outline: "none",
            ...accentPill(!!genre),
          }}>
            {GENRES.map((g) => <option key={g || "_"} value={g}>{g || "All Genres"}</option>)}
          </select>

          <select value={region} onChange={(e) => setRegion(e.target.value)} style={{
            flexShrink: 0, padding: "5px 12px", borderRadius: 20,
            fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer",
            appearance: "none", WebkitAppearance: "none", outline: "none",
            ...accentPill(!!region),
          }}>
            {REGIONS.map((r) => <option key={r || "_"} value={r}>{r || "All Regions"}</option>)}
          </select>

          {view === "discover" && (
            <select value={sort} onChange={(e) => setSort(e.target.value)} style={{
              flexShrink: 0, padding: "5px 12px", borderRadius: 20,
              fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer",
              appearance: "none", WebkitAppearance: "none", outline: "none",
              background: "transparent", color: "var(--text-secondary)",
            }}>
              <option value="trending">Trending</option>
              <option value="popular">Popular</option>
              <option value="recent">Recent</option>
            </select>
          )}

          {view === "leaderboard" && (
            <>
              <span style={{ flex: 1, minWidth: 8 }} />
              <div style={{ display: "inline-flex", borderRadius: 10, padding: 3, background: "var(--bg-surface)", flexShrink: 0 }}>
                {(["tracks", "artists"] as LeaderboardType[]).map((t) => (
                  <button key={t} onClick={() => setLbType(t)} style={{
                    padding: "5px 14px", borderRadius: 8, fontSize: 12, fontWeight: 600,
                    border: "none", cursor: "pointer", whiteSpace: "nowrap", transition: "all .15s",
                    background: lbType === t ? "var(--bg-elevated)" : "transparent",
                    color: lbType === t ? "var(--text-primary)" : "var(--text-secondary)",
                    boxShadow: lbType === t ? "0 1px 4px rgba(0,0,0,.25)" : "none",
                  }}>
                    {t === "tracks" ? "Tracks" : "Artists"}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>}

        {/* ─── Loading skeleton ─── */}
        {loading && (
          <div className="animate-pulse">
            <div style={{ display: "flex", gap: 12, marginBottom: 32, overflow: "hidden" }}>
              {[0,1,2,3,4].map((i) => (
                <div key={i} style={{ flexShrink: 0, width: 110 }}>
                  <div style={{ width: "100%", aspectRatio: "1", borderRadius: 12, background: "var(--bg-surface)", marginBottom: 8 }} />
                  <div style={{ height: 10, width: 72, borderRadius: 5, background: "var(--bg-surface)" }} />
                </div>
              ))}
            </div>
            <div style={{ height: 10, width: 80, borderRadius: 5, background: "var(--bg-surface)", marginBottom: 16 }} />
            <div className="listen-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 16 }}>
              {[0,1,2,3,4,5].map((i) => (
                <div key={i}>
                  <div style={{ width: "100%", aspectRatio: "1", borderRadius: 12, background: "var(--bg-surface)", marginBottom: 8 }} />
                  <div style={{ height: 10, width: "70%", borderRadius: 5, background: "var(--bg-surface)", marginBottom: 6 }} />
                  <div style={{ height: 8, width: "50%", borderRadius: 4, background: "var(--bg-surface)" }} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ═══════════════════════ DISCOVER ═══════════════════════ */}
        {!loading && view === "discover" && (
          <>
            {/* Trending row */}
            {trendingArtists.length > 0 && (
              <section style={{ marginBottom: 36 }}>
                <SectionLabel icon={<IconTrending size={13} />} text="Trending" />
                <div style={{
                  display: "flex", gap: 14, overflowX: "auto", paddingBottom: 4,
                  scrollbarWidth: "none", margin: "0 -16px", padding: "0 16px 4px",
                }}>
                  {trendingArtists.map((a, i) => {
                    const c = pal(i);
                    return (
                      <button key={i} onClick={() => {
                        if (a.username) router.push(`/profile/${a.username}`);
                      }} style={{
                        flexShrink: 0, width: 110, textAlign: "left" as const,
                        background: "none", border: "none", cursor: "pointer", padding: 0,
                        color: "var(--text-primary)",
                      }}>
                        <div style={{
                          width: "100%", aspectRatio: "1", borderRadius: 14,
                          background: c.bg, display: "flex", alignItems: "center", justifyContent: "center",
                          marginBottom: 8, color: c.stroke, transition: "transform .15s",
                        }}>
                          <IconMic size={24} />
                        </div>
                        <p style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {getName(a)}
                        </p>
                        <p style={{ fontSize: 11, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {a.genre || "Artist"}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Artist grid */}
            <section>
              <SectionLabel
                icon={<IconMusic size={13} />}
                text={`${genre || "All"} Tracks${region ? ` · ${region}` : ""}`}
              />

              {discoverTracks.length === 0 ? (
                <EmptyBlock
                  icon={<IconSearch size={24} />}
                  title="No results"
                  desc="Try adjusting your filters."
                  action={<button onClick={() => router.push("/search")} style={{
                    fontSize: 13, fontWeight: 600, color: "var(--accent-primary)",
                    background: "none", border: "none", cursor: "pointer", textDecoration: "underline",
                  }}>Search instead</button>}
                />
              ) : (
                <div className="listen-grid" style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
                  gap: 16,
                }}>
                  {discoverTracks.map((t, i) => {
                    const c = pal(i);
                    const audioUrl = t.filename ? `/uploaded-files/${t.filename}` : null;
                    return (
                      <div
                        key={i}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          if (audioUrl) {
                            playDirectAudio(audioUrl, t.title || "Untitled", t.artist || t.display_name || "Unknown", t.artwork_url || undefined, t.id, t.username);
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            if (audioUrl) {
                              playDirectAudio(audioUrl, t.title || "Untitled", t.artist || t.display_name || "Unknown", t.artwork_url || undefined, t.id, t.username);
                            }
                          }
                        }}
                        style={{
                          textAlign: "left" as const, cursor: "pointer", padding: 0, color: "var(--text-primary)",
                        }}
                        className="group"
                      >
                        <div style={{
                          width: "100%", aspectRatio: "1", borderRadius: 14,
                          background: c.bg, display: "flex", alignItems: "center", justifyContent: "center",
                          marginBottom: 8, color: c.stroke, position: "relative", overflow: "hidden",
                        }}>
                          <IconMic size={32} />
                          {/* Hover play overlay — hidden on touch, visible on pointer hover */}
                          <div className="group-hover:opacity-100" style={{
                            position: "absolute", inset: 0,
                            display: "flex", alignItems: "center", justifyContent: "center",
                            background: "rgba(0,0,0,.4)", opacity: 0, transition: "opacity .15s",
                          }}>
                            <div style={{
                              width: 40, height: 40, borderRadius: "50%",
                              background: "var(--accent-primary)",
                              display: "flex", alignItems: "center", justifyContent: "center",
                              color: "#fff",
                            }}>
                              <IconPlay size={16} />
                            </div>
                          </div>
                        </div>
                        <p style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {t.title || getName(t)}
                        </p>
                        <p
                          onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (t.username) router.push(`/profile/${t.username}`);
                          }}
                          style={{
                            fontSize: 11,
                            color: t.username ? "var(--accent-primary)" : "var(--text-secondary)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            cursor: t.username ? "pointer" : "default",
                            padding: "2px 0",
                          }}
                          title={t.username ? `View @${t.username}` : undefined}
                        >
                          {t.artist || t.display_name || "Unknown Artist"}
                          {t.genre && <span style={{ color: "var(--text-secondary)" }}> · {t.genre}</span>}
                        </p>
                        {t.username && (
                          <p
                            onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
                            onClick={(e) => { e.preventDefault(); e.stopPropagation(); router.push(`/profile/${t.username}`); }}
                            style={{ fontSize: 10, color: "var(--text-secondary)", cursor: "pointer", textDecoration: "underline", textUnderlineOffset: 2 }}
                          >
                            View profile ↗
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}

        {/* ═══════════════════════ LEADERBOARD ═══════════════════════ */}
        {!loading && view === "leaderboard" && (
          <section>
            <SectionLabel
              icon={<IconTrophy size={13} />}
              text={`Top ${lbType === "artists" ? "Artists" : "Tracks"}${genre ? ` · ${genre}` : ""}`}
            />

            {lbRows.length === 0 ? (
              <EmptyBlock
                icon={<IconTrophy size={24} />}
                title="No data yet"
                desc="Leaderboard data appears as artists gain streams."
              />
            ) : (
              <div style={{ borderRadius: 14, overflow: "hidden", background: "var(--bg-surface)" }}>
                {lbRows.map((row, i) => {
                  const c = pal(i);
                  const isArt = lbType === "artists";
                  const name = isArt ? getName(row) : getTrackName(row);
                  const sub = isArt
                    ? (row.genre || "")
                    : [row.artist || row.artist_name, row.genre].filter(Boolean).join(" · ");
                  const metricRaw = isArt
                    ? (row.total_plays || row.plays || row.streams || row.followers || row.score)
                    : (row.play_count || row.streams || row.plays || row.like_count || row.likes || row.score);
                  const metric = fmtNum(metricRaw || 0);

                  return (
                    <button
                      key={i}
                      onClick={() => {
                        if (isArt) {
                          router.push(`/profile/${row.username || "artist"}`);
                        } else {
                          const audioUrl = row.filename ? `/uploaded-files/${row.filename}` : null;
                          if (audioUrl) {
                            playDirectAudio(audioUrl, getTrackName(row), row.artist || row.display_name || "Unknown", row.artwork_url || undefined, row.id, row.username);
                          } else {
                            router.push(`/search?q=${encodeURIComponent(getTrackName(row))}`);
                          }
                        }
                      }}
                      style={{
                        width: "100%", display: "flex", alignItems: "center", gap: 12,
                        padding: "10px 14px", textAlign: "left" as const,
                        background: "none", border: "none", borderBottom: i < lbRows.length - 1 ? "1px solid rgba(148,163,184,.06)" : "none",
                        cursor: "pointer", color: "var(--text-primary)", transition: "background .12s",
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-elevated)"; }}
                      onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                    >
                      {/* Rank */}
                      <span style={{
                        width: 22, textAlign: "right" as const, fontSize: 13, fontWeight: 700,
                        fontVariantNumeric: "tabular-nums", flexShrink: 0,
                        color: i < 3 ? "var(--accent-primary)" : "rgba(148,163,184,.35)",
                      }}>
                        {i + 1}
                      </span>

                      {/* Avatar */}
                      <div style={{
                        width: 42, height: 42, flexShrink: 0,
                        borderRadius: isArt ? "50%" : 8,
                        background: c.bg, color: c.stroke,
                        display: "flex", alignItems: "center", justifyContent: "center",
                      }}>
                        {isArt ? <IconMic size={18} /> : <IconMusic size={18} />}
                      </div>

                      {/* Text */}
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <p style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
                          {name}
                        </p>
                        {sub && (
                          <p style={{ fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
                            {!isArt && row.username ? (
                              <span
                                onClick={(e) => { e.stopPropagation(); router.push(`/profile/${row.username}`); }}
                                style={{ cursor: "pointer", transition: "color .15s" }}
                                onMouseEnter={(e) => { (e.target as HTMLElement).style.color = "var(--accent-primary)"; }}
                                onMouseLeave={(e) => { (e.target as HTMLElement).style.color = "var(--text-secondary)"; }}
                              >{row.artist || row.artist_name}</span>
                            ) : sub}
                            {!isArt && row.username && row.genre && <span> · {row.genre}</span>}
                          </p>
                        )}
                      </div>

                      {/* Metric + chevron */}
                      {metric && (
                        <span style={{ fontSize: 13, fontWeight: 500, flexShrink: 0, fontVariantNumeric: "tabular-nums", color: "var(--text-secondary)" }}>
                          {metric}{!isArt ? " streams" : " total plays"}
                        </span>
                      )}
                      <span style={{ flexShrink: 0, color: "var(--text-secondary)", opacity: 0.4 }}>
                        <IconChevron size={14} />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ─── Playlists view ─── */}
        {view === "playlists" && (
          <PlaylistsView />
        )}
      </main>
    </div>
  );
}

/* ── Playlists View (Public Discovery) ── */
function PlaylistsView() {
  const [playlists, setPlaylists] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [likedIds, setLikedIds] = useState<Set<number>>(new Set());
  const router = useRouter();

  useEffect(() => {
    (async () => {
      try {
        const data = await api.discoverPublicPlaylists(20, 0);
        setPlaylists(Array.isArray(data) ? data : []);
      } catch {}
      setLoading(false);
    })();
  }, []);

  const handleLike = async (e: React.MouseEvent, playlistId: number) => {
    e.stopPropagation();
    const wasLiked = likedIds.has(playlistId);
    // Optimistic update
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (wasLiked) next.delete(playlistId);
      else next.add(playlistId);
      return next;
    });
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === playlistId
          ? { ...pl, like_count: (pl.like_count || 0) + (wasLiked ? -1 : 1) }
          : pl
      )
    );
    try {
      const res = await api.togglePlaylistLike(playlistId);
      // Reconcile with server
      setPlaylists((prev) =>
        prev.map((pl) =>
          pl.id === playlistId ? { ...pl, like_count: res.like_count } : pl
        )
      );
      setLikedIds((prev) => {
        const next = new Set(prev);
        if (res.liked) next.add(playlistId);
        else next.delete(playlistId);
        return next;
      });
    } catch {
      // Revert on error
      setLikedIds((prev) => {
        const next = new Set(prev);
        if (wasLiked) next.add(playlistId);
        else next.delete(playlistId);
        return next;
      });
      setPlaylists((prev) =>
        prev.map((pl) =>
          pl.id === playlistId
            ? { ...pl, like_count: (pl.like_count || 0) + (wasLiked ? 1 : -1) }
            : pl
        )
      );
    }
  };

  if (loading) {
    return (
      <div className="listen-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 14 }}>
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} style={{ borderRadius: 14, padding: 14, background: "var(--bg-surface)" }}>
            <div style={{ width: "100%", aspectRatio: "1", borderRadius: 10, background: "var(--bg-elevated)", marginBottom: 10 }} />
            <div style={{ height: 10, width: "70%", borderRadius: 5, background: "var(--bg-elevated)", marginBottom: 6 }} />
            <div style={{ height: 8, width: "50%", borderRadius: 4, background: "var(--bg-elevated)" }} />
          </div>
        ))}
      </div>
    );
  }

  if (playlists.length === 0) {
    return (
      <EmptyBlock
        icon={<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>}
        title="No public playlists yet"
        desc="Public playlists from the community will appear here."
      />
    );
  }

  return (
    <div className="listen-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 14 }}>
      {playlists.map((pl: any) => (
        <button
          key={pl.id}
          onClick={() => router.push(`/library?playlist=${pl.id}`)}
          style={{
            borderRadius: 14, padding: 14, background: "var(--bg-surface)",
            border: "1px solid rgba(148,163,184,.06)", cursor: "pointer",
            textAlign: "left", transition: "all .15s", position: "relative",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = "rgba(168,85,247,.3)"; e.currentTarget.style.transform = "translateY(-2px)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = "rgba(148,163,184,.06)"; e.currentTarget.style.transform = "translateY(0)"; }}
        >
          <div style={{
            width: "100%", aspectRatio: "1", borderRadius: 10, marginBottom: 10,
            background: pl.cover_image ? `url(${pl.cover_image}) center/cover` : "linear-gradient(135deg, rgba(168,85,247,.2), rgba(59,130,246,.15))",
            display: "flex", alignItems: "center", justifyContent: "center",
            overflow: "hidden",
          }}>
            {!pl.cover_image && (
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: "var(--accent-primary)", opacity: 0.5 }}>
                <path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>
              </svg>
            )}
          </div>
          <p style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {pl.name || "Untitled"}
          </p>
          <p style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {pl.creator_name || "Unknown"}
          </p>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6 }}>
            <span
              role="button"
              onClick={(e) => handleLike(e, pl.id)}
              style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 11, color: likedIds.has(pl.id) ? "#ef4444" : "var(--text-secondary)", cursor: "pointer" }}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill={likedIds.has(pl.id) ? "#ef4444" : "none"} stroke="currentColor" strokeWidth="2">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
              </svg>
              {pl.like_count || 0}
            </span>
            <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>
              {pl.track_count ?? 0} tracks
            </span>
          </div>
        </button>
      ))}
    </div>
  );
}

/* ── Shared sub-components ── */

function SectionLabel({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 14, color: "var(--text-secondary)" }}>
      {icon}
      <span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>
        {text}
      </span>
    </div>
  );
}

function EmptyBlock({ icon, title, desc, action }: { icon: React.ReactNode; title: string; desc: string; action?: React.ReactNode }) {
  return (
    <div style={{ padding: "60px 0", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
      <div style={{
        width: 48, height: 48, borderRadius: "50%", marginBottom: 16,
        background: "rgba(139,92,246,.08)", color: "var(--accent-primary)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        {icon}
      </div>
      <p style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>{title}</p>
      <p style={{ fontSize: 13, color: "var(--text-secondary)", maxWidth: 260, lineHeight: 1.4 }}>{desc}</p>
      {action && <div style={{ marginTop: 12 }}>{action}</div>}
    </div>
  );
}
