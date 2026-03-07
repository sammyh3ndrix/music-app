"use client";

import { useEffect, useMemo, useState } from "react";
import { playTrackGlobal } from "@/components/PlayableTrack";
import { api } from "@/lib/api";
import { useRouter } from "next/navigation";
import Nav from "@/components/Nav";
import { addToQueue } from "@/components/MiniPlayer";
import DashboardTour from "@/components/DashboardTour";

const timeRanges = [
  { value: "short_term", label: "4 Weeks" },
  { value: "medium_term", label: "6 Months" },
  { value: "long_term", label: "All Time" },
];

export default function DashboardPage() {
  const [user, setUser] = useState<any>(null);
  const [topArtists, setTopArtists] = useState<any[]>([]);
  const [topTracks, setTopTracks] = useState<any[]>([]);
  const [genres, setGenres] = useState<any[]>([]);
  const [timeRange, setTimeRange] = useState("medium_term");
  const [loading, setLoading] = useState(true);
  const [ringsReady, setRingsReady] = useState(false);
  const [recentlyPlayed, setRecentlyPlayed] = useState<any[]>([]);
  const [continueTracks, setContinueTracks] = useState<any[]>([]);
  const [patterns, setPatterns] = useState<any>(null);
  const [hoveredRecent, setHoveredRecent] = useState<number | null>(null);
  const [dashTab, setDashTab] = useState<"overview" | "history">("overview");
  const [historyStats, setHistoryStats] = useState<any>(null);
  const router = useRouter();

  useEffect(() => {
    if (!api.getToken()) {
      router.push("/login");
      return;
    }
    loadData();
    // Load history data
    api
      .getHistory({ limit: 12 })
      .then((d) => setRecentlyPlayed(d.items || []))
      .catch(() => {});
    api
      .getHistoryPatterns()
      .then(setPatterns)
      .catch(() => {});
    api
      .getHistoryStats("week")
      .then(setHistoryStats)
      .catch(() => {});
    // Load incomplete tracks for "Continue Listening"
    const twoDaysAgo = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
    api
      .getHistory({ limit: 20, date_from: twoDaysAgo })
      .then((d) => {
        const incomplete = (d.items || []).filter((t: any) => {
          if (t.event_type !== "skip") return false;
          if (!t.track_duration || t.track_duration <= 0) return false;
          const ratio = t.duration_listened / t.track_duration;
          return ratio >= 0.2 && ratio < 0.85;
        });
        // Dedupe by track title
        const seen = new Set<string>();
        const deduped = incomplete.filter((t: any) => {
          const key = `${t.track_title}::${t.artist}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        setContinueTracks(deduped.slice(0, 5));
      })
      .catch(() => {});
  }, [timeRange]);

  useEffect(() => {
    setRingsReady(false);
    const t = setTimeout(() => setRingsReady(true), 180);
    return () => clearTimeout(t);
  }, [genres]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [me, artistsData, tracksData] = await Promise.all([
        api.getMe(),
        api
          .topArtists(timeRange, 16)
          .catch(() => ({ artists: [], genre_distribution: [] })),
        api.topTracks(timeRange, 16).catch(() => ({ tracks: [] })),
      ]);
      setUser(me);
      setTopArtists(artistsData.artists || []);
      setGenres(artistsData.genre_distribution || []);
      setTopTracks(tracksData.tracks || []);
    } finally {
      setLoading(false);
    }
  };

  const fmt = (n: number) => {
    if (!n && n !== 0) return "--";
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
    return String(n);
  };

  const stats = useMemo(() => {
    const avgPopularity = topArtists.length
      ? Math.round(
          topArtists.reduce((s, a) => s + (a.popularity || 0), 0) /
            topArtists.length,
        )
      : 0;
    const totalFollowers = topArtists.reduce(
      (s, a) => s + (a.followers || 0),
      0,
    );
    const explicitShare = 84; // existing inferred quick stat
    return {
      avgPopularity,
      totalFollowers,
      explicitShare,
      topGenre: genres[0]?.genre || "Unknown",
    };
  }, [topArtists, genres]);

  const cardBase: React.CSSProperties = {
    background: "rgba(255,255,255,0.025)",
    border: "1px solid rgba(255,255,255,0.06)",
  };

  if (loading) {
    return (
      <div className="min-h-screen" style={{ background: "var(--bg)" }}>
        <Nav />
        <div className="max-w-[1850px] mx-auto px-8 py-8 animate-pulse">
          <div
            className="h-12 w-[520px] rounded-xl mb-3"
            style={{ background: "rgba(255,255,255,0.07)" }}
          />
          <div
            className="h-6 w-[780px] rounded mb-8"
            style={{ background: "rgba(255,255,255,0.05)" }}
          />
          <div
            className="h-14 w-[460px] rounded-full mb-8"
            style={{ background: "rgba(255,255,255,0.05)" }}
          />
          <div className="grid grid-cols-12 gap-5">
            <div
              className="col-span-12 h-36 rounded-3xl"
              style={{ background: "rgba(255,255,255,0.05)" }}
            />
            <div
              className="col-span-12 xl:col-span-8 h-[38vh] rounded-3xl"
              style={{ background: "rgba(255,255,255,0.05)" }}
            />
            <div
              className="col-span-12 xl:col-span-4 h-[78vh] rounded-3xl"
              style={{ background: "rgba(255,255,255,0.05)" }}
            />
            <div
              className="col-span-12 xl:col-span-8 h-[38vh] rounded-3xl"
              style={{ background: "rgba(255,255,255,0.05)" }}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: "var(--bg)" }}>
      <Nav />
      <DashboardTour />

      <div style={{ maxWidth: 1400, margin: "0 auto", padding: "32px 32px" }}>
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-10">
          <div>
            <h1
              className="text-2xl font-semibold tracking-tight"
              style={{ letterSpacing: "-0.02em" }}
            >
              {(() => {
                try {
                  if (sessionStorage.getItem("just_registered")) {
                    sessionStorage.removeItem("just_registered");
                    return (
                      <>
                        Welcome,{" "}
                        <span style={{ color: "var(--accent)" }}>
                          {user?.display_name || user?.username}
                        </span>
                      </>
                    );
                  }
                } catch {}
                return (
                  <>
                    Welcome back,{" "}
                    <span style={{ color: "var(--accent)" }}>
                      {user?.display_name || user?.username}
                    </span>
                  </>
                );
              })()}
            </h1>
            <p className="text-sm mt-1" style={{ color: "var(--text-dim)" }}>
              Here&apos;s your music analytics.
            </p>
          </div>
          <button
            data-tour="profile"
            onClick={() => router.push("/profile")}
            className="inline-flex items-center gap-3 px-4 py-2.5 rounded-lg transition-all duration-200 hover:-translate-y-0.5"
            style={{
              background: "rgba(255,255,255,0.03)",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold"
              style={{
                background: "rgba(139,92,246,0.2)",
                color: "var(--accent)",
              }}
            >
              {(user?.display_name || user?.username || "?")[0].toUpperCase()}
            </div>
            <div className="text-left leading-tight">
              <p className="text-sm font-medium">
                {user?.display_name || user?.username}
              </p>
              <p className="text-[11px]" style={{ color: "var(--text-dim)" }}>
                Profile & settings
              </p>
            </div>
          </button>
        </div>

        {/* Tabs + Time range in one row */}
        <div className="flex items-center justify-between mb-8">
          <div data-tour="tabs" className="flex items-center gap-4">
            {[
              { key: "overview" as const, label: "Overview" },
              { key: "history" as const, label: "History" },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setDashTab(tab.key)}
                className="text-sm font-medium transition-all duration-200"
                style={{
                  color: dashTab === tab.key ? "white" : "var(--text-dim)",
                  borderBottom:
                    dashTab === tab.key
                      ? "1.5px solid var(--accent)"
                      : "1.5px solid transparent",
                  paddingBottom: 6,
                  background: "none",
                  border: "none",
                  borderBlockEnd:
                    dashTab === tab.key
                      ? "1.5px solid var(--accent)"
                      : "1.5px solid transparent",
                  cursor: "pointer",
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {dashTab === "overview" && (
            <div data-tour="time-range" className="flex items-center gap-3">
              {timeRanges.map((t) => (
                <button
                  key={t.value}
                  onClick={() => setTimeRange(t.value)}
                  className="text-xs font-medium transition-all duration-200"
                  style={{
                    color:
                      timeRange === t.value
                        ? "var(--accent)"
                        : "var(--text-dim)",
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ═══ OVERVIEW TAB ═══ */}
        {dashTab === "overview" && (
          <>
            {/* Stats cards */}
            <div className="grid grid-cols-12 gap-5">
              <div
                data-tour="stats"
                className="col-span-12 flex flex-wrap gap-3"
              >
                {[
                  {
                    label: "Tracked Artists",
                    value: topArtists.length,
                    desc: "Connected platforms",
                    icon: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2",
                  },
                  {
                    label: "Tracked Tracks",
                    value: topTracks.length,
                    desc: "Songs in your library",
                    icon: "M9 18V5l12-2v13",
                  },
                  {
                    label: "Avg Popularity",
                    value: `${stats.avgPopularity}%`,
                    desc: "Across your taste",
                    icon: "M13 2L3 14h9l-1 8 10-12h-9l1-8",
                  },
                  {
                    label: "Audience Reach",
                    value: fmt(stats.totalFollowers),
                    desc: "Total artist followers",
                    icon: "M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z",
                  },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="rounded-xl cursor-default"
                    style={{
                      position: "relative",
                      background: "rgba(255,255,255,0.02)",
                      border: "1px solid rgba(255,255,255,0.08)",
                      padding: "14px 18px",
                      width: "fit-content",
                      minWidth: 160,
                      transition: "all 0.25s cubic-bezier(0.4,0,0.2,1)",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background =
                        "rgba(255,255,255,0.05)";
                      e.currentTarget.style.borderColor =
                        "rgba(139,92,246,0.25)";
                      e.currentTarget.style.transform = "translateY(-2px)";
                      e.currentTarget.style.boxShadow =
                        "0 4px 16px rgba(139,92,246,0.1)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background =
                        "rgba(255,255,255,0.02)";
                      e.currentTarget.style.borderColor =
                        "rgba(255,255,255,0.08)";
                      e.currentTarget.style.transform = "translateY(0)";
                      e.currentTarget.style.boxShadow = "none";
                    }}
                  >
                    <div style={{ position: "absolute", top: 10, left: 10 }}>
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        style={{ color: "var(--accent)", opacity: 0.5 }}
                      >
                        <path d={m.icon} />
                      </svg>
                    </div>
                    <div
                      className="text-center w-full"
                      style={{ paddingTop: 14 }}
                    >
                      <p
                        className="text-xl font-bold leading-none mb-1"
                        style={{ letterSpacing: "-0.02em" }}
                      >
                        {m.value}
                      </p>
                      <span
                        className="text-[11px] font-medium block"
                        style={{ color: "var(--text-dim)" }}
                      >
                        {m.label}
                      </span>
                      <span
                        className="text-[10px] block mt-0.5"
                        style={{ color: "var(--text-dim)", opacity: 0.7 }}
                      >
                        {m.desc}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* left stack */}
              <section
                data-tour="top-tracks"
                className="col-span-12 xl:col-span-8 rounded-2xl p-6 min-h-[38vh]"
                style={cardBase}
              >
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <h2
                      className="text-lg font-semibold"
                      style={{ letterSpacing: "-0.01em" }}
                    >
                      Top Tracks
                    </h2>
                  </div>
                  <span
                    className="text-xs font-medium px-2.5 py-1 rounded-md"
                    style={{
                      background: "rgba(255,255,255,0.05)",
                      color: "var(--text-dim)",
                    }}
                  >
                    {topTracks.length} tracks
                  </span>
                </div>
                <div className="grid grid-cols-1 2xl:grid-cols-2 gap-1.5">
                  {topTracks.slice(0, 12).map((t, i) => (
                    <button
                      key={t.spotify_id || i}
                      onClick={() =>
                        router.push(
                          `/search?q=${encodeURIComponent(`analyze ${t.title} by ${t.artist}`)}`,
                        )
                      }
                      className="w-full text-left flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-150 hover:bg-white/[0.04]"
                    >
                      <span
                        className="w-6 text-xs font-mono text-right"
                        style={{ color: "var(--text-dim)" }}
                      >
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      {t.artwork ? (
                        <img
                          src={t.artwork}
                          alt=""
                          className="w-10 h-10 rounded-lg object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div
                          className="w-10 h-10 rounded-lg"
                          style={{ background: "rgba(139,92,246,0.15)" }}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">
                          {t.title}
                        </p>
                        <p
                          className="text-xs truncate"
                          style={{ color: "var(--text-dim)" }}
                        >
                          {t.artist}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </section>

              {/* right insights spans both rows */}
              <aside
                data-tour="insights"
                className="col-span-12 xl:col-span-4 xl:row-span-2 rounded-2xl p-6 min-h-[78vh]"
                style={cardBase}
              >
                <div className="mb-6">
                  <h2
                    className="text-lg font-semibold mb-1"
                    style={{ letterSpacing: "-0.01em" }}
                  >
                    Insights
                  </h2>
                  <p className="text-xs" style={{ color: "var(--text-dim)" }}>
                    Core style:{" "}
                    <span style={{ color: "var(--accent)" }}>
                      {stats.topGenre}
                    </span>
                  </p>
                </div>

                <p
                  className="text-[11px] font-medium uppercase tracking-widest mb-3"
                  style={{ color: "var(--text-dim)", letterSpacing: "0.1em" }}
                >
                  Genre DNA
                </p>
                <div className="space-y-2 mb-8">
                  {genres.slice(0, 6).map((g, i) => {
                    const pct = Math.min(g.percentage || 0, 100);
                    const r = 18;
                    const c = 2 * Math.PI * r;
                    const dash = ringsReady ? (pct / 100) * c : 0;
                    return (
                      <div
                        key={g.genre || i}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-lg"
                        style={{ background: "rgba(255,255,255,0.025)" }}
                      >
                        <div className="relative w-10 h-10 shrink-0">
                          <svg
                            viewBox="0 0 44 44"
                            className="w-full h-full -rotate-90"
                          >
                            <circle
                              cx="22"
                              cy="22"
                              r={r}
                              fill="none"
                              stroke="rgba(255,255,255,0.07)"
                              strokeWidth="3"
                            />
                            <circle
                              cx="22"
                              cy="22"
                              r={r}
                              fill="none"
                              stroke="rgba(139,92,246,0.7)"
                              strokeWidth="3"
                              strokeLinecap="round"
                              strokeDasharray={`${dash} ${c}`}
                              style={{
                                transition: "stroke-dasharray 1200ms ease",
                              }}
                            />
                          </svg>
                          <div
                            className="absolute inset-0 flex items-center justify-center text-[9px] font-semibold"
                            style={{ color: "var(--text-dim)" }}
                          >
                            {pct}%
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium truncate">
                            {g.genre}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <p
                  className="text-[11px] font-medium uppercase tracking-widest mb-3"
                  style={{ color: "var(--text-dim)", letterSpacing: "0.1em" }}
                >
                  Profile Summary
                </p>
                <div className="space-y-3 mb-8">
                  {[
                    {
                      label: "Listener profile",
                      value:
                        stats.avgPopularity >= 65
                          ? "Mainstream"
                          : stats.avgPopularity >= 45
                            ? "Balanced"
                            : "Underground",
                    },
                    {
                      label: "Avg popularity",
                      value: `${stats.avgPopularity}/100`,
                    },
                    {
                      label: "Top genres",
                      value:
                        genres
                          .slice(0, 3)
                          .map((g) => g.genre)
                          .join(", ") || "N/A",
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between"
                    >
                      <span
                        className="text-xs"
                        style={{ color: "var(--text-dim)" }}
                      >
                        {item.label}
                      </span>
                      <span className="text-xs font-medium">{item.value}</span>
                    </div>
                  ))}
                </div>

                <button
                  onClick={() => router.push("/profile")}
                  className="w-full px-4 py-2.5 rounded-lg text-xs font-medium transition-all duration-200 hover:-translate-y-0.5"
                  style={{
                    background: "rgba(139,92,246,0.15)",
                    border: "1px solid rgba(139,92,246,0.2)",
                    color: "var(--accent)",
                  }}
                >
                  Profile Settings
                </button>
              </aside>

              <section
                className="col-span-12 xl:col-span-8 rounded-2xl p-6 min-h-[38vh]"
                style={cardBase}
              >
                <div className="flex items-center justify-between mb-5">
                  <h2
                    className="text-lg font-semibold"
                    style={{ letterSpacing: "-0.01em" }}
                  >
                    Top Artists
                  </h2>
                  <span
                    className="text-xs font-medium px-2.5 py-1 rounded-md"
                    style={{
                      background: "rgba(255,255,255,0.05)",
                      color: "var(--text-dim)",
                    }}
                  >
                    {topArtists.length} artists
                  </span>
                </div>
                <div className="grid grid-cols-1 2xl:grid-cols-2 gap-1.5">
                  {topArtists.slice(0, 12).map((a, i) => (
                    <div
                      key={a.rank || i}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-150 hover:bg-white/[0.04]"
                    >
                      <span
                        className="w-6 text-xs font-mono text-right"
                        style={{ color: "var(--text-dim)" }}
                      >
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      {a.image ? (
                        <img
                          src={a.image}
                          alt=""
                          className="w-10 h-10 rounded-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <div
                          className="w-10 h-10 rounded-full"
                          style={{ background: "rgba(139,92,246,0.15)" }}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">{a.name}</p>
                        <p
                          className="text-xs truncate"
                          style={{ color: "var(--text-dim)" }}
                        >
                          {a.genres?.join(" · ") || "--"}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </>
        )}

        {/* ═══ HISTORY TAB ═══ */}
        {dashTab === "history" && (
          <>
            <div className="grid grid-cols-12 gap-5">
              {/* History stats banner */}
              {historyStats && (
                <div className="col-span-12 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
                  {[
                    {
                      label: "Tracks Played",
                      value: historyStats.tracks_played || 0,
                      icon: "🎵",
                    },
                    {
                      label: "Hours Listened",
                      value: historyStats.total_hours || 0,
                      icon: "⏱️",
                    },
                    {
                      label: "Unique Artists",
                      value: historyStats.unique_artists || 0,
                      icon: "🎤",
                    },
                    {
                      label: "Completion Rate",
                      value: `${historyStats.avg_completion_pct || 0}%`,
                      icon: "✅",
                    },
                  ].map((m) => (
                    <div
                      key={m.label}
                      className="rounded-3xl p-6 transition-all duration-200 hover:-translate-y-1"
                      style={cardBase}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-xl">{m.icon}</span>
                        <p
                          className="text-sm font-semibold"
                          style={{ color: "var(--text-dim)" }}
                        >
                          {m.label}
                        </p>
                      </div>
                      <p className="text-4xl font-black">{m.value}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* ── TASK 13: Continue Listening ── */}
              {continueTracks.length > 0 && (
                <section
                  className="col-span-12 rounded-3xl p-6"
                  style={cardBase}
                >
                  <h2 className="text-3xl font-black mb-4">
                    Continue Listening
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5 gap-3">
                    {continueTracks.map((t, i) => {
                      const stoppedAt = Math.floor(t.duration_listened);
                      const totalDur = Math.floor(t.track_duration);
                      const stopMin = Math.floor(stoppedAt / 60);
                      const stopSec = stoppedAt % 60;
                      const totMin = Math.floor(totalDur / 60);
                      const totSec = totalDur % 60;
                      return (
                        <div
                          key={i}
                          className="flex items-center gap-3 p-4 rounded-xl transition-all hover:-translate-y-0.5 cursor-pointer"
                          style={{ background: "rgba(255,255,255,0.03)" }}
                          onClick={() => {
                            const ev = new CustomEvent("play-track", {
                              detail: {
                                videoId: t.video_id,
                                title: t.track_title,
                                artist: t.artist,
                                artwork: t.artwork,
                                seekTo: stoppedAt,
                              },
                            });
                            window.dispatchEvent(ev);
                          }}
                        >
                          <div className="relative shrink-0">
                            {t.artwork ? (
                              <img
                                src={t.artwork}
                                alt=""
                                className="w-14 h-14 rounded-xl object-cover"
                              />
                            ) : (
                              <div
                                className="w-14 h-14 rounded-xl"
                                style={{ background: "rgba(168,85,247,0.2)" }}
                              />
                            )}
                            <div className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-xl">
                              <svg
                                width="18"
                                height="18"
                                viewBox="0 0 24 24"
                                fill="white"
                              >
                                <polygon points="8,4 21,12 8,20" />
                              </svg>
                            </div>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-base font-bold truncate">
                              {t.track_title}
                            </p>
                            <p
                              className="text-sm truncate"
                              style={{ color: "var(--text-dim)" }}
                            >
                              {t.artist}
                            </p>
                            <p
                              className="text-xs mt-1"
                              style={{ color: "#f97316" }}
                            >
                              Stopped at {stopMin}:
                              {String(stopSec).padStart(2, "0")} / {totMin}:
                              {String(totSec).padStart(2, "0")}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* ── TASKS 11-12: Recently Played ── */}
              {recentlyPlayed.length > 0 && (
                <section
                  className="col-span-12 rounded-3xl p-6"
                  style={cardBase}
                >
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-3xl font-black">Recently Played</h2>
                    <button
                      onClick={() => router.push("/history")}
                      className="text-sm font-bold transition-all hover:text-white"
                      style={{ color: "var(--accent)" }}
                    >
                      View All
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                    {recentlyPlayed.slice(0, 8).map((t, i) => {
                      const pct =
                        t.track_duration > 0
                          ? Math.min(
                              (t.duration_listened / t.track_duration) * 100,
                              100,
                            )
                          : 0;
                      const r = 28;
                      const c = 2 * Math.PI * r;
                      const dash = (pct / 100) * c;
                      const diff = Date.now() / 1000 - t.played_at;
                      const ago =
                        diff < 60
                          ? "just now"
                          : diff < 3600
                            ? `${Math.floor(diff / 60)}m ago`
                            : diff < 86400
                              ? `${Math.floor(diff / 3600)}h ago`
                              : `${Math.floor(diff / 86400)}d ago`;
                      const hovered = hoveredRecent === i;

                      return (
                        <div
                          key={t.id}
                          className="relative p-4 rounded-xl transition-all duration-200 hover:-translate-y-1 group cursor-pointer"
                          style={{ background: "rgba(255,255,255,0.03)" }}
                          onMouseEnter={() => setHoveredRecent(i)}
                          onMouseLeave={() => setHoveredRecent(null)}
                          onClick={() => {
                            const ev = new CustomEvent("play-track", {
                              detail: {
                                videoId: t.video_id,
                                title: t.track_title,
                                artist: t.artist,
                                artwork: t.artwork,
                              },
                            });
                            window.dispatchEvent(ev);
                          }}
                        >
                          <div className="flex items-center gap-4">
                            {/* Album art with progress ring */}
                            <div className="relative shrink-0 w-16 h-16">
                              <svg
                                viewBox="0 0 64 64"
                                className="absolute inset-0 w-full h-full -rotate-90"
                              >
                                <circle
                                  cx="32"
                                  cy="32"
                                  r={r}
                                  fill="none"
                                  stroke="rgba(255,255,255,0.08)"
                                  strokeWidth="3"
                                />
                                <circle
                                  cx="32"
                                  cy="32"
                                  r={r}
                                  fill="none"
                                  stroke="#a855f7"
                                  strokeWidth="3"
                                  strokeLinecap="round"
                                  strokeDasharray={`${dash} ${c}`}
                                  style={{
                                    transition: "stroke-dasharray 800ms ease",
                                    filter:
                                      "drop-shadow(0 0 4px rgba(168,85,247,0.4))",
                                  }}
                                />
                              </svg>
                              <div className="absolute inset-[4px] rounded-lg overflow-hidden">
                                {t.artwork ? (
                                  <img
                                    src={t.artwork}
                                    alt=""
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div
                                    className="w-full h-full"
                                    style={{
                                      background: "rgba(168,85,247,0.15)",
                                    }}
                                  />
                                )}
                              </div>
                              {/* Hover overlay with actions */}
                              {hovered && (
                                <div className="absolute inset-[4px] rounded-lg bg-black/60 flex items-center justify-center gap-1.5 z-10">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const ev = new CustomEvent("play-track", {
                                        detail: {
                                          videoId: t.video_id,
                                          title: t.track_title,
                                          artist: t.artist,
                                          artwork: t.artwork,
                                        },
                                      });
                                      window.dispatchEvent(ev);
                                    }}
                                    className="w-8 h-8 rounded-full flex items-center justify-center bg-white/20 hover:bg-white/30"
                                    title="Play"
                                  >
                                    <svg
                                      width="12"
                                      height="12"
                                      viewBox="0 0 24 24"
                                      fill="white"
                                    >
                                      <polygon points="8,4 21,12 8,20" />
                                    </svg>
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      addToQueue({
                                        videoId: t.video_id,
                                        title: t.track_title,
                                        artist: t.artist,
                                        artwork: t.artwork,
                                        source: "user",
                                      });
                                    }}
                                    className="w-8 h-8 rounded-full flex items-center justify-center bg-white/20 hover:bg-white/30"
                                    title="Add to queue"
                                  >
                                    <svg
                                      width="12"
                                      height="12"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="white"
                                      strokeWidth="2"
                                    >
                                      <line x1="12" y1="5" x2="12" y2="19" />
                                      <line x1="5" y1="12" x2="19" y2="12" />
                                    </svg>
                                  </button>
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-lg font-bold truncate">
                                {t.track_title}
                              </p>
                              <p
                                className="text-sm truncate"
                                style={{ color: "var(--text-dim)" }}
                              >
                                {t.artist}
                              </p>
                              <div className="flex items-center gap-2 mt-1">
                                <span
                                  className="text-xs"
                                  style={{ color: "var(--text-dim)" }}
                                >
                                  {ago}
                                </span>
                                {t.play_count_week > 1 && (
                                  <span
                                    className="text-xs px-2 py-0.5 rounded-full font-bold"
                                    style={{
                                      background: "rgba(168,85,247,0.15)",
                                      color: "#c084fc",
                                    }}
                                  >
                                    {t.play_count_week}x
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* ── TASK 14: Listening Patterns ── */}
              {patterns?.time_of_day && (
                <section
                  className="col-span-12 xl:col-span-8 rounded-3xl p-6"
                  style={cardBase}
                >
                  <h2 className="text-3xl font-black mb-4">
                    Your Listening Patterns
                  </h2>
                  {(() => {
                    const h = new Date().getHours();
                    const currentBucket =
                      h >= 6 && h < 12
                        ? "morning"
                        : h >= 12 && h < 17
                          ? "afternoon"
                          : h >= 17 && h < 22
                            ? "evening"
                            : "night";
                    const currentGenre =
                      patterns.time_of_day[currentBucket]?.top_genre;
                    const buckets = [
                      {
                        key: "morning",
                        label: "Morning",
                        emoji: "\u{1F305}",
                        range: "6am-12pm",
                      },
                      {
                        key: "afternoon",
                        label: "Afternoon",
                        emoji: "\u2600\uFE0F",
                        range: "12pm-5pm",
                      },
                      {
                        key: "evening",
                        label: "Evening",
                        emoji: "\u{1F319}",
                        range: "5pm-10pm",
                      },
                      {
                        key: "night",
                        label: "Night",
                        emoji: "\u{1F30C}",
                        range: "10pm-6am",
                      },
                    ];
                    const maxCount = Math.max(
                      ...buckets.map(
                        (b) => patterns.time_of_day[b.key]?.count || 0,
                      ),
                      1,
                    );
                    return (
                      <>
                        {currentGenre && (
                          <p
                            className="text-lg mb-5"
                            style={{ color: "var(--text-mid)" }}
                          >
                            Right now you usually listen to:{" "}
                            <strong className="text-white">
                              {currentGenre}
                            </strong>
                          </p>
                        )}
                        <div className="space-y-3">
                          {buckets.map((b) => {
                            const data = patterns.time_of_day[b.key] || {
                              count: 0,
                              top_genre: "",
                            };
                            const pct = (data.count / maxCount) * 100;
                            return (
                              <div
                                key={b.key}
                                className="flex items-center gap-3"
                              >
                                <span className="text-xl w-8">{b.emoji}</span>
                                <span
                                  className="text-sm font-bold w-24"
                                  style={{
                                    color:
                                      b.key === currentBucket
                                        ? "white"
                                        : "var(--text-dim)",
                                  }}
                                >
                                  {b.label}
                                </span>
                                <div
                                  className="flex-1 h-6 rounded-full overflow-hidden relative"
                                  style={{
                                    background: "rgba(255,255,255,0.06)",
                                  }}
                                >
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${pct}%`,
                                      background:
                                        b.key === currentBucket
                                          ? "linear-gradient(90deg, #a855f7, #7c3aed)"
                                          : "rgba(168,85,247,0.3)",
                                      transition: "width 800ms ease",
                                    }}
                                  />
                                  {data.count > 0 && (
                                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold">
                                      {data.count}
                                    </span>
                                  )}
                                </div>
                                <span
                                  className="text-xs w-20 text-right"
                                  style={{ color: "var(--text-dim)" }}
                                >
                                  {data.top_genre || "—"}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    );
                  })()}
                </section>
              )}

              {/* View full history link */}
              <div className="col-span-12 text-center py-4">
                <button
                  onClick={() => router.push("/history")}
                  className="px-8 py-3 rounded-full text-base font-bold transition-all hover:-translate-y-0.5"
                  style={{
                    background: "rgba(168,85,247,0.15)",
                    color: "var(--accent)",
                    border: "1px solid rgba(168,85,247,0.3)",
                  }}
                >
                  View Full History →
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
