"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
import { useRouter } from "next/navigation";

/* ── Constants ── */

type ViewMode = "discover" | "leaderboard";
type LeaderboardType = "artists" | "tracks";

const GENRES = ["", "Hip Hop", "Rap", "Trap", "Drill", "R&B", "Pop", "Rock", "Latin", "Afrobeats", "EDM", "Alternative"];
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
    <div style={{ minHeight: "100vh", minHeight: "100dvh", background: "var(--bg-primary)" } as React.CSSProperties}>
      <Nav />

      {/* Page container — centered, mobile-safe padding bottom for MiniPlayer */}
      <main style={{ maxWidth: 880, margin: "0 auto", padding: "24px 16px 120px" }}>

        {/* ─── Header ─── */}
        <h1 style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em", marginBottom: 4 }}>
          Listen
        </h1>
        <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 24, lineHeight: 1.4 }}>
          Discover music from artists on the platform
        </p>

        {/* ─── View toggle (segmented control) ─── */}
        <div style={{
          display: "inline-flex", borderRadius: 10, padding: 3,
          background: "var(--bg-surface)", marginBottom: 16,
        }}>
          {(["discover", "leaderboard"] as ViewMode[]).map((v) => (
            <button key={v} onClick={() => setView(v)} style={{
              padding: "6px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600,
              border: "none", cursor: "pointer", transition: "all .15s",
              background: view === v ? "var(--bg-elevated)" : "transparent",
              color: view === v ? "var(--text-primary)" : "var(--text-secondary)",
              boxShadow: view === v ? "0 1px 4px rgba(0,0,0,.25)" : "none",
            }}>
              {v === "discover" ? "Discover" : "Leaderboard"}
            </button>
          ))}
        </div>

        {/* ─── Filter bar ─── */}
        <div style={{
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
        </div>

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
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 16 }}>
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
                      <button key={i} style={{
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
                text={`${genre || "All"} Artists${region ? ` · ${region}` : ""}`}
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
                <div style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
                  gap: 16,
                }}>
                  {discoverTracks.map((t, i) => {
                    const c = pal(i);
                    return (
                      <button key={i} style={{
                        textAlign: "left" as const, background: "none", border: "none",
                        cursor: "pointer", padding: 0, color: "var(--text-primary)",
                      }} className="group">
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
                          {getName(t)}
                        </p>
                        <p style={{ fontSize: 11, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {[t.genre, t.track_count ? `${t.track_count} tracks` : null].filter(Boolean).join(" · ") || "Artist"}
                        </p>
                      </button>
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
                  const metric = fmtNum(row.plays || row.streams || row.likes || row.followers || row.score);

                  return (
                    <button
                      key={i}
                      onClick={() => router.push(
                        isArt ? `/profile/${row.username || "artist"}`
                          : `/search?q=${encodeURIComponent(getTrackName(row))}`
                      )}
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
                            {sub}
                          </p>
                        )}
                      </div>

                      {/* Metric + chevron */}
                      {metric && (
                        <span style={{ fontSize: 13, fontWeight: 500, flexShrink: 0, fontVariantNumeric: "tabular-nums", color: "var(--text-secondary)" }}>
                          {metric}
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
      </main>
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
