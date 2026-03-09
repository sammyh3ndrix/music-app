"use client";

import { useEffect, useState } from "react";
import { playTrackGlobal } from "@/components/PlayableTrack";
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
import { useRouter } from "next/navigation";

const PLATFORMS = [
  { id: "spotify", name: "Spotify", color: "#1DB954", icon: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>
  )},
  { id: "apple_music", name: "Apple Music", color: "#FC3C44", icon: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M23.994 6.124a9.23 9.23 0 00-.24-2.19c-.317-1.31-1.062-2.31-2.18-3.043A5.022 5.022 0 0019.7.175 10.716 10.716 0 0017.553 0H6.447C5.667 0 4.89.065 4.132.197a5.164 5.164 0 00-1.88.72C1.13 1.635.38 2.635.062 3.947A9.23 9.23 0 000 6.124v11.752c.013.654.072 1.305.18 1.948.317 1.31 1.062 2.31 2.18 3.043.548.37 1.15.6 1.792.738.69.138 1.394.193 2.1.193h11.04c.69 0 1.381-.048 2.063-.18a5.163 5.163 0 001.88-.72c1.122-.718 1.872-1.718 2.19-3.043.108-.643.167-1.294.18-1.948V6.124h-.001zM17.766 10.7l-.001 5.97c0 .472-.084.932-.279 1.36a2.457 2.457 0 01-1.462 1.305c-.378.14-.778.203-1.178.23-.59.04-1.144-.05-1.678-.29A1.93 1.93 0 0112 18.117c-.005-.728.4-1.369 1.03-1.639.434-.185.898-.277 1.364-.292.477-.015.946.07 1.393.245.156.06.303.14.47.22V11.4l-6.18 1.85-.002 6.55c0 .5-.083.988-.29 1.443a2.372 2.372 0 01-1.472 1.286c-.37.137-.766.2-1.16.23-.617.05-1.2-.04-1.757-.29a1.914 1.914 0 01-1.15-1.43c-.098-.59.06-1.118.446-1.565a2.38 2.38 0 011.137-.727c.472-.176.968-.267 1.467-.284.477-.016.946.07 1.393.245.11.046.216.1.338.158V8.17c0-.225.015-.45.058-.67.088-.45.32-.78.718-.98.252-.128.52-.196.804-.243.318-.053.64-.075.885-.1L17.02 5.1c.122-.03.247-.047.37-.047.256 0 .463.116.563.347.052.12.08.25.08.382-.003.158-.003.315-.003.473V10.7h-.264z"/></svg>
  )},
  { id: "soundcloud", name: "SoundCloud", color: "#FF5500", icon: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M1.175 12.225c-.051 0-.094.046-.101.1l-.233 2.154.233 2.105c.007.058.05.098.101.098.05 0 .09-.04.099-.098l.255-2.105-.27-2.154c-.009-.057-.049-.1-.1-.1m-.899.828c-.06 0-.091.037-.104.094L0 14.479l.172 1.308c.013.06.043.094.104.094.058 0 .09-.038.104-.094l.21-1.308-.21-1.334c-.014-.057-.046-.094-.104-.094m1.8-.622c-.064 0-.112.05-.118.117l-.213 2.127.213 2.04c.006.07.054.116.118.116.063 0 .112-.047.118-.116l.247-2.04-.247-2.127c-.006-.067-.055-.117-.118-.117m.9-.184c-.073 0-.126.058-.131.127l-.2 2.311.2 2.024c.005.072.058.13.131.13.072 0 .125-.058.131-.13l.232-2.024-.232-2.311c-.006-.069-.059-.127-.131-.127m.93-.148c-.082 0-.139.064-.144.139l-.186 2.459.186 1.98c.005.08.062.141.144.141.08 0 .138-.061.143-.141l.215-1.98-.215-2.459c-.005-.075-.063-.139-.143-.139m.965-.064c-.091 0-.153.072-.157.155l-.171 2.523.171 1.942c.004.085.066.155.157.155.088 0 .152-.07.157-.155l.197-1.942-.197-2.523c-.005-.083-.069-.155-.157-.155m1.932.088c-.004-.094-.076-.164-.165-.164-.089 0-.161.07-.165.164l-.161 2.435.161 1.917c.004.09.076.16.165.16.089 0 .161-.07.165-.16l.185-1.917-.185-2.435m.795-1.14c-.098 0-.176.08-.18.176l-.143 3.575.143 1.877c.004.098.082.176.18.176.097 0 .175-.078.18-.176l.165-1.877-.165-3.575c-.005-.097-.083-.176-.18-.176m.943-.082c-.107 0-.19.088-.194.193l-.128 3.657.128 1.852c.004.105.087.191.194.191.104 0 .189-.086.193-.191l.147-1.852-.147-3.657c-.004-.105-.089-.193-.193-.193m.977.018c-.003-.116-.095-.208-.209-.208-.113 0-.205.092-.208.208l-.114 3.639.114 1.828c.003.114.095.205.208.205.114 0 .206-.091.209-.205l.131-1.828-.131-3.639m.97-.31c-.118 0-.216.1-.219.219l-.1 3.949.1 1.803c.003.12.101.218.219.218.118 0 .216-.098.219-.218l.116-1.803-.116-3.949c-.003-.119-.101-.219-.219-.219m1.945-.205c-.003-.131-.11-.236-.242-.236-.131 0-.238.105-.241.236l-.097 4.154.097 1.755c.003.129.11.233.241.233.132 0 .239-.104.242-.233l.112-1.755-.112-4.154m.717-1.065c-.131 0-.24.112-.245.244l-.08 5.219.08 1.724c.005.131.114.24.245.24.13 0 .24-.109.244-.24l.093-1.724-.093-5.219c-.004-.132-.114-.244-.244-.244m.982.033c-.003-.143-.12-.258-.261-.258-.14 0-.257.115-.261.258l-.079 5.186.079 1.699c.004.142.121.255.261.255.141 0 .258-.113.261-.255l.091-1.699-.091-5.186m.717-.645c-.14 0-.259.12-.264.266l-.065 5.831.065 1.676c.005.147.124.264.264.264.14 0 .259-.117.264-.264l.075-1.676-.075-5.831c-.005-.146-.124-.266-.264-.266m.985.274c-.003-.155-.13-.28-.281-.28-.15 0-.277.125-.281.28l-.059 5.557.059 1.651c.004.154.131.276.281.276.15 0 .277-.122.281-.276l.068-1.651-.068-5.557m.99-.478c-.16 0-.292.134-.296.298l-.049 6.035.049 1.621c.004.164.136.295.296.295.16 0 .292-.131.296-.295l.057-1.621-.057-6.035c-.004-.164-.136-.298-.296-.298m1.742-.064c-.003-.164-.14-.306-.301-.306-.163 0-.3.142-.303.306l-.044 6.099.044 1.605c.003.164.14.303.303.303.161 0 .298-.139.301-.303l.051-1.605-.051-6.099m.736-.584c-.161 0-.302.144-.309.31l-.034 6.683.034 1.57c.007.168.148.308.309.308.16 0 .301-.14.308-.308l.039-1.57-.039-6.683c-.007-.166-.148-.31-.308-.31m1.723.576c-.004-.178-.148-.326-.326-.326-.178 0-.322.148-.326.326l-.027 6.107.027 1.538c.004.18.148.322.326.322.178 0 .322-.142.326-.322l.031-1.538-.031-6.107m.728-1.129c-.176 0-.322.154-.332.338l-.018 6.898.018 1.513c.01.186.156.336.332.336.178 0 .324-.15.332-.336l.021-1.513-.021-6.898c-.008-.184-.154-.338-.332-.338"/></svg>
  )},
  { id: "audiomack", name: "Audiomack", color: "#FFA200", icon: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="10"/></svg>
  )},
  { id: "amazon", name: "Amazon Music", color: "#25D1DA", icon: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9V8h2v8zm4 0h-2V8h2v8z"/></svg>
  )},
];

export default function StatsPage() {
  const [tab, setTab] = useState<"artists" | "tracks" | "recent" | "genres">("artists");
  const [timeRange, setTimeRange] = useState("medium_term");
  const [platform, setPlatform] = useState("spotify");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<any>(null);
  const router = useRouter();

  // Taste Graph
  const [tasteGraph, setTasteGraph] = useState<any>(null);
  const [graphLoading, setGraphLoading] = useState(false);
  const [graphQuery, setGraphQuery] = useState("");
  const [graphQueryResult, setGraphQueryResult] = useState<any>(null);
  const [graphQueryLoading, setGraphQueryLoading] = useState(false);

  useEffect(() => {
    if (!api.getToken()) { router.push("/login?redirect=/stats"); return; }
    loadOverview();
  }, []);

  useEffect(() => {
    loadTab();
  }, [tab, timeRange]);

  const loadOverview = async () => {
    try {
      const o = await api.combinedOverview();
      setOverview(o);
    } catch (err) { console.error(err); }
  };

  const loadTab = async () => {
    setLoading(true);
    try {
      switch (tab) {
        case "artists": setData(await api.topArtists(timeRange, 20)); break;
        case "tracks": setData(await api.topTracks(timeRange, 20)); break;
        case "recent": setData(await api.recentlyPlayed(50)); break;
        case "genres": setData(await api.genreProgression()); break;
      }
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  };

  async function loadTasteGraph() {
    setGraphLoading(true);
    try { setTasteGraph(await api.get("/taste/graph")); } catch (e) { console.error(e); }
    setGraphLoading(false);
  }

  async function queryTasteGraph() {
    if (!graphQuery.trim()) return;
    setGraphQueryLoading(true);
    try { setGraphQueryResult(await api.get(`/taste/query?q=${encodeURIComponent(graphQuery)}`)); } catch (e) { console.error(e); }
    setGraphQueryLoading(false);
  }

  const TABS = [
    { id: "artists" as const, label: "Top Artists", icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
    )},
    { id: "tracks" as const, label: "Top Tracks", icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
    )},
    { id: "recent" as const, label: "Recently Played", icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
    )},
    { id: "genres" as const, label: "Genre Evolution", icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
    )},
  ];

  return (
    <div className="min-h-screen" style={{ background: "var(--bg)" }}>
      {/* Subtle grid */}
      <div style={{
        position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
        backgroundImage: "linear-gradient(rgba(255,255,255,0.02) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px)",
        backgroundSize: "70px 70px",
        pointerEvents: "none", zIndex: 0,
      }} />

      <div className="relative" style={{ zIndex: 1 }}>
        <Nav />

        {/* Platform Sub-Nav — horizontal scroll on mobile */}
        <div className="flex items-center justify-start md:justify-center gap-2 px-4 md:px-6 py-3 overflow-x-auto" style={{
          background: "rgba(10,10,14,0.8)",
          borderBottom: "1px solid rgba(255,255,255,0.05)",
          backdropFilter: "blur(12px)",
          scrollbarWidth: "none",
          msOverflowStyle: "none",
          WebkitOverflowScrolling: "touch",
        }}>
          {PLATFORMS.map((p) => (
            <button
              key={p.id}
              onClick={() => setPlatform(p.id)}
              className="flex items-center gap-2 px-4 md:px-5 py-2 md:py-2.5 text-sm font-bold rounded-full transition-all duration-200 shrink-0 whitespace-nowrap"
              style={{
                color: platform === p.id ? "white" : "rgba(255,255,255,0.35)",
                background: platform === p.id ? `${p.color}20` : "transparent",
                border: platform === p.id ? `1px solid ${p.color}40` : "1px solid transparent",
              }}
              onMouseEnter={(e) => { if (platform !== p.id) { e.currentTarget.style.color = "rgba(255,255,255,0.7)"; e.currentTarget.style.background = "rgba(255,255,255,0.04)"; }}}
              onMouseLeave={(e) => { if (platform !== p.id) { e.currentTarget.style.color = "rgba(255,255,255,0.35)"; e.currentTarget.style.background = "transparent"; }}}
            >
              <span style={{ color: platform === p.id ? p.color : "inherit", display: "flex" }}>{p.icon}</span>
              <span className="hidden sm:inline">{p.name}</span>
            </button>
          ))}
        </div>

        <div className="w-full px-4 md:px-6 py-8 md:py-12 pb-[120px] max-w-[960px] mx-auto">
          {/* Header */}
          <div className="mb-8 md:mb-10 animate-fade-up">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: "rgba(168,85,247,0.12)" }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
                </svg>
              </div>
              <div>
                <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Listening Stats</h1>
              </div>
            </div>
            <p className="text-base md:text-lg font-semibold" style={{ color: "rgba(255,255,255,0.45)" }}>
              Your cross-platform music intelligence dashboard
            </p>
          </div>

          {/* Overview Stats */}
          {overview && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-5 mb-8 md:mb-10 animate-fade-up delay-1">
              {[
                { label: "Saved Tracks", value: overview.local_stats?.saved_tracks || 0, color: "#a855f7" },
                { label: "Likes", value: overview.local_stats?.total_likes || 0, color: "#ec4899" },
                { label: "Uploads", value: overview.local_stats?.total_uploads || 0, color: "#3b82f6" },
                { label: "Listens", value: overview.local_stats?.total_listens || 0, color: "#22c55e" },
              ].map((stat) => (
                <div key={stat.label} className="p-4 md:p-6 rounded-2xl text-center transition-all duration-300 hover:scale-[1.02]" style={{
                  background: "rgba(18,18,22,0.9)",
                  border: "1px solid rgba(255,255,255,0.08)",
                }}>
                  <div className="text-2xl md:text-4xl font-bold mb-1" style={{ color: stat.color }}>{stat.value}</div>
                  <div className="text-xs md:text-sm font-bold" style={{ color: "rgba(255,255,255,0.45)" }}>{stat.label}</div>
                </div>
              ))}
            </div>
          )}

          {/* Tab Navigation + Time Range — stacked on mobile */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 md:gap-4 mb-6 md:mb-8 animate-fade-up delay-2">
            <div className="flex gap-2 md:gap-3 overflow-x-auto" style={{ scrollbarWidth: "none", msOverflowStyle: "none", WebkitOverflowScrolling: "touch" }}>
              {TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className="flex items-center gap-2 md:gap-2.5 px-4 md:px-6 py-2.5 md:py-3.5 text-sm md:text-base font-bold rounded-xl transition-all duration-200 shrink-0 whitespace-nowrap"
                  style={{
                    color: tab === t.id ? "white" : "rgba(255,255,255,0.4)",
                    background: tab === t.id ? "rgba(168,85,247,0.15)" : "rgba(255,255,255,0.03)",
                    border: tab === t.id ? "1px solid rgba(168,85,247,0.3)" : "1px solid rgba(255,255,255,0.06)",
                  }}
                >
                  <span style={{ color: tab === t.id ? "var(--accent)" : "inherit", display: "flex" }}>{t.icon}</span>
                  {t.label}
                </button>
              ))}
            </div>

            {(tab === "artists" || tab === "tracks") && (
              <div className="flex gap-2 md:gap-3 shrink-0">
                {[
                  { value: "short_term", label: "4 Weeks" },
                  { value: "medium_term", label: "6 Months" },
                  { value: "long_term", label: "All Time" },
                ].map((r) => (
                  <button
                    key={r.value}
                    onClick={() => setTimeRange(r.value)}
                    className="px-4 md:px-5 py-2 md:py-2.5 text-sm font-bold rounded-full transition-all duration-200"
                    style={{
                      background: timeRange === r.value ? "linear-gradient(135deg, #a855f7, #7c3aed)" : "transparent",
                      color: timeRange === r.value ? "white" : "rgba(255,255,255,0.4)",
                      border: timeRange === r.value ? "none" : "1px solid rgba(255,255,255,0.08)",
                      boxShadow: timeRange === r.value ? "0 0 20px -5px rgba(168,85,247,0.3)" : "none",
                    }}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Content */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-24 gap-4">
              <div className="flex items-center gap-1.5">
                {[28, 34, 40, 32, 24].map((h, i) => (
                  <div key={i} className="w-1.5 rounded-full animate-pulse" style={{
                    height: `${h}px`,
                    background: "var(--accent)",
                    animationDelay: `${i * 0.15}s`,
                    opacity: 0.6,
                  }} />
                ))}
              </div>
              <p className="text-sm font-semibold" style={{ color: "rgba(255,255,255,0.35)" }}>Loading your stats...</p>
            </div>
          ) : (
            <div className="animate-fade-up">
              {/* Top Artists */}
              {tab === "artists" && data?.artists && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {data.artists.map((a: any, i: number) => (
                    <a key={a.rank} href={a.spotify_url} target="_blank"
                      className="flex flex-col items-center text-center p-5 md:p-6 rounded-2xl transition-all duration-200 group"
                      style={{
                        background: i < 3 ? "rgba(168,85,247,0.06)" : "rgba(18,18,22,0.9)",
                        border: i < 3 ? "1px solid rgba(168,85,247,0.15)" : "1px solid rgba(255,255,255,0.06)",
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.borderColor = "rgba(168,85,247,0.35)"; e.currentTarget.style.transform = "translateY(-4px)"; }}
                      onMouseLeave={(e) => { e.currentTarget.style.borderColor = i < 3 ? "rgba(168,85,247,0.15)" : "rgba(255,255,255,0.06)"; e.currentTarget.style.transform = "translateY(0)"; }}
                    >
                      <span className="text-sm font-bold font-mono mb-3" style={{ color: i < 3 ? "var(--accent)" : "rgba(255,255,255,0.25)" }}>
                        #{a.rank}
                      </span>
                      {a.image ? (
                        <img src={a.image} alt="" className="rounded-full object-cover mb-4" style={{ width: i < 3 ? "72px" : "56px", height: i < 3 ? "72px" : "56px", maxWidth: "100%", border: i < 3 ? "3px solid rgba(168,85,247,0.3)" : "2px solid rgba(255,255,255,0.08)" }} loading="lazy" />
                      ) : (
                        <div className="w-14 h-14 md:w-16 md:h-16 rounded-full flex items-center justify-center mb-4 text-xl" style={{ background: "rgba(255,255,255,0.05)" }}>🎤</div>
                      )}
                      <p className="font-bold truncate w-full group-hover:text-purple-400 transition" style={{ fontSize: i < 3 ? "16px" : "14px" }}>{a.name}</p>
                      <p className="text-sm truncate w-full mt-1" style={{ color: "rgba(255,255,255,0.35)" }}>{a.genres?.join(" · ") || "—"}</p>
                      <span className="text-sm font-bold font-mono mt-3" style={{ color: "rgba(255,255,255,0.25)" }}>
                        {a.followers >= 1e6 ? `${(a.followers/1e6).toFixed(1)}M` : `${(a.followers/1e3).toFixed(0)}K`}
                      </span>
                    </a>
                  ))}
                </div>
              )}

              {/* Top Tracks */}
              {tab === "tracks" && data?.tracks && (
                <div>
                  {data.summary && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4 mb-6 md:mb-8">
                      {[
                        { label: "Tracks", value: data.summary.total_tracks },
                        { label: "Total Time", value: `${data.summary.total_duration_min}m` },
                        { label: "Avg Popularity", value: data.summary.avg_popularity },
                      ].map((s) => (
                        <div key={s.label} className="p-4 md:p-5 rounded-2xl text-center" style={{ background: "rgba(18,18,22,0.9)", border: "1px solid rgba(255,255,255,0.06)" }}>
                          <div className="text-xl md:text-2xl font-bold">{s.value}</div>
                          <div className="text-sm font-semibold" style={{ color: "rgba(255,255,255,0.4)" }}>{s.label}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {data.tracks.map((t: any, i: number) => (
                      <a key={t.rank} href={t.spotify_url} target="_blank"
                        className="flex flex-col items-center text-center p-5 md:p-6 rounded-2xl transition-all duration-200 group"
                        style={{
                          background: i < 3 ? "rgba(168,85,247,0.06)" : "rgba(18,18,22,0.9)",
                          border: i < 3 ? "1px solid rgba(168,85,247,0.15)" : "1px solid rgba(255,255,255,0.06)",
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.borderColor = "rgba(168,85,247,0.35)"; e.currentTarget.style.transform = "translateY(-4px)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.borderColor = i < 3 ? "rgba(168,85,247,0.15)" : "rgba(255,255,255,0.06)"; e.currentTarget.style.transform = "translateY(0)"; }}
                      >
                        <span className="text-sm font-bold font-mono mb-3" style={{ color: i < 3 ? "var(--accent)" : "rgba(255,255,255,0.25)" }}>
                          #{t.rank}
                        </span>
                        {t.artwork && <img src={t.artwork} alt="" className="rounded-xl object-cover mb-4" style={{ width: i < 3 ? "72px" : "56px", height: i < 3 ? "72px" : "56px", maxWidth: "100%" }} loading="lazy" />}
                        <p className="font-bold truncate w-full group-hover:text-purple-400 transition" style={{ fontSize: i < 3 ? "16px" : "14px" }}>{t.title}</p>
                        <p className="text-sm truncate w-full mt-1" style={{ color: "rgba(255,255,255,0.35)" }}>{t.artist}</p>
                        <span className="text-sm font-bold font-mono mt-3" style={{ color: "rgba(255,255,255,0.25)" }}>
                          {Math.floor(t.duration_ms / 60000)}:{String(Math.floor((t.duration_ms % 60000) / 1000)).padStart(2, "0")}
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Recently Played */}
              {tab === "recent" && data?.tracks && (
                <div>
                  {data.patterns && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4 mb-6 md:mb-8">
                      {[
                        { label: "Unique Tracks", value: data.patterns.unique_tracks, color: "#a855f7" },
                        { label: "Artists", value: data.patterns.unique_artists, color: "#3b82f6" },
                        { label: "Peak Hour", value: data.patterns.peak_hour || "—", color: "#22c55e" },
                      ].map((s) => (
                        <div key={s.label} className="p-4 md:p-5 rounded-2xl text-center" style={{ background: "rgba(18,18,22,0.9)", border: "1px solid rgba(255,255,255,0.06)" }}>
                          <div className="text-xl md:text-2xl font-bold" style={{ color: s.color }}>{s.value}</div>
                          <div className="text-sm font-semibold" style={{ color: "rgba(255,255,255,0.4)" }}>{s.label}</div>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {data.tracks.map((t: any, i: number) => (
                      <div key={i} className="flex flex-col p-4 md:p-5 rounded-2xl transition-all duration-200"
                        style={{ background: "rgba(18,18,22,0.9)", border: "1px solid rgba(255,255,255,0.06)" }}
                        onMouseEnter={(e) => { e.currentTarget.style.borderColor = "rgba(168,85,247,0.25)"; e.currentTarget.style.transform = "translateY(-2px)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.06)"; e.currentTarget.style.transform = "translateY(0)"; }}
                      >
                        <p className="text-base font-bold truncate">{t.title}</p>
                        <p className="text-sm truncate mt-1" style={{ color: "rgba(255,255,255,0.35)" }}>{t.artist}</p>
                        <span className="text-xs font-bold font-mono mt-3 self-start px-3 py-1.5 rounded-full" style={{ background: "rgba(255,255,255,0.04)", color: "rgba(255,255,255,0.35)" }}>
                          {t.played_at ? new Date(t.played_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Genre Evolution */}
              {tab === "genres" && data?.genre_progression && (
                <div className="space-y-6">
                  {data.insight && (
                    <div className="p-5 md:p-6 rounded-2xl" style={{ background: "rgba(168,85,247,0.06)", border: "1px solid rgba(168,85,247,0.12)" }}>
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-2 h-2 rounded-full animate-pulse" style={{ background: "var(--accent)" }} />
                        <span className="text-sm font-bold" style={{ color: "var(--accent)" }}>AI Insight</span>
                      </div>
                      <p className="text-sm md:text-base font-semibold leading-relaxed" style={{ color: "rgba(255,255,255,0.7)" }}>{data.insight}</p>
                    </div>
                  )}
                  {Object.entries(data.genre_progression).map(([key, val]: [string, any]) => (
                    <div key={key} className="p-5 md:p-6 rounded-2xl" style={{ background: "rgba(18,18,22,0.9)", border: "1px solid rgba(255,255,255,0.06)" }}>
                      <h3 className="text-base md:text-lg font-bold mb-4 md:mb-5">{val.label}</h3>
                      <div className="space-y-4">
                        {val.top_genres?.slice(0, 8).map((g: any, i: number) => (
                          <div key={g.genre}>
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-sm font-bold" style={{ color: "rgba(255,255,255,0.7)" }}>{g.genre}</span>
                              <span className="text-sm font-bold font-mono" style={{ color: "rgba(255,255,255,0.35)" }}>{g.count}</span>
                            </div>
                            <div className="h-3 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                              <div className="h-full rounded-full transition-all duration-700" style={{
                                width: `${Math.min((g.count / (val.top_genres?.[0]?.count || 1)) * 100, 100)}%`,
                                background: `linear-gradient(135deg, hsl(${270 - i * 18}, 70%, 60%), hsl(${270 - i * 18}, 60%, 45%))`,
                              }} />
                            </div>
                          </div>
                        ))}
                      </div>
                      <p className="text-sm font-semibold mt-4" style={{ color: "rgba(255,255,255,0.3)" }}>
                        {val.total_unique_genres} unique genres
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ===== TASTE GRAPH ===== */}
          <div className="mt-8 rounded-2xl p-4 md:p-6" style={{ background: "rgba(18,18,22,0.9)", border: "1px solid rgba(168,85,247,0.15)" }}>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: "rgba(168,85,247,0.15)" }}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#a855f7" strokeWidth="2"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="5" r="1.5"/><circle cx="19" cy="5" r="1.5"/><circle cx="19" cy="19" r="1.5"/><line x1="12" y1="9" x2="5" y2="6.5" opacity="0.4"/><line x1="15" y1="12" x2="19" y2="5" opacity="0.4"/><line x1="15" y1="14" x2="19" y2="19" opacity="0.4"/></svg>
                </div>
                <div>
                  <h2 className="text-lg md:text-xl font-bold">Your Taste Graph</h2>
                  <p className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>Map of your listening DNA — artists, genres, and connections</p>
                </div>
              </div>
              <button onClick={loadTasteGraph} disabled={graphLoading}
                className="px-4 py-2 rounded-xl text-sm font-bold transition-all hover:scale-[1.02] shrink-0 self-start sm:self-auto"
                style={{ background: "rgba(168,85,247,0.15)", border: "1px solid rgba(168,85,247,0.25)", color: "#a855f7" }}>
                {graphLoading ? "Building..." : tasteGraph ? "Refresh" : "Build Graph"}
              </button>
            </div>

            {/* Natural language query — flex-wrap on mobile */}
            <div className="flex flex-col sm:flex-row gap-2 mb-5">
              <input value={graphQuery} onChange={(e) => setGraphQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && queryTasteGraph()}
                placeholder="Ask your graph: 'artists that fans of Drake and Travis Scott both love'..."
                className="flex-1 px-4 py-3 rounded-xl text-sm min-w-0"
                style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "var(--fg)" }} />
              <button onClick={queryTasteGraph} disabled={graphQueryLoading || !graphQuery.trim()}
                className="px-5 py-3 rounded-xl text-sm font-bold shrink-0"
                style={{ background: "rgba(168,85,247,0.2)", border: "1px solid rgba(168,85,247,0.3)", color: "#a855f7" }}>
                {graphQueryLoading ? "..." : "Ask"}
              </button>
            </div>

            {/* Graph stats */}
            {tasteGraph && (
              <div className="grid grid-cols-3 gap-2 md:gap-3 mb-5">
                <div className="rounded-xl p-3 text-center" style={{ background: "rgba(168,85,247,0.06)", border: "1px solid rgba(168,85,247,0.1)" }}>
                  <p className="text-xl md:text-2xl font-black" style={{ color: "#a855f7" }}>{tasteGraph.node_count}</p>
                  <p className="text-[10px] font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>Nodes</p>
                </div>
                <div className="rounded-xl p-3 text-center" style={{ background: "rgba(34,197,94,0.06)", border: "1px solid rgba(34,197,94,0.1)" }}>
                  <p className="text-xl md:text-2xl font-black" style={{ color: "#22c55e" }}>{tasteGraph.edge_count}</p>
                  <p className="text-[10px] font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>Connections</p>
                </div>
                <div className="rounded-xl p-3 text-center" style={{ background: "rgba(59,130,246,0.06)", border: "1px solid rgba(59,130,246,0.1)" }}>
                  <p className="text-xl md:text-2xl font-black" style={{ color: "#3b82f6" }}>{tasteGraph.nodes?.filter((n: any) => n.type === "artist").length || 0}</p>
                  <p className="text-[10px] font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>Artists</p>
                </div>
              </div>
            )}

            {/* Visual graph - artists as nodes */}
            {tasteGraph?.nodes?.length > 0 && (
              <div className="relative w-full rounded-xl overflow-hidden mb-5" style={{ height: "320px", background: "radial-gradient(ellipse at center, rgba(168,85,247,0.06) 0%, rgba(8,6,18,0.98) 70%)", border: "1px solid rgba(168,85,247,0.08)" }}>
                <svg className="absolute inset-0 w-full h-full" viewBox="0 0 200 200">
                  {/* Edges */}
                  {tasteGraph.edges?.slice(0, 60).map((e: any, i: number) => {
                    const src = tasteGraph.nodes.findIndex((n: any) => n.id === e.source);
                    const tgt = tasteGraph.nodes.findIndex((n: any) => n.id === e.target);
                    if (src < 0 || tgt < 0) return null;
                    const total = tasteGraph.nodes.length;
                    const x1 = 100 + Math.cos((src / total) * Math.PI * 2) * 75;
                    const y1 = 100 + Math.sin((src / total) * Math.PI * 2) * 75;
                    const x2 = 100 + Math.cos((tgt / total) * Math.PI * 2) * 75;
                    const y2 = 100 + Math.sin((tgt / total) * Math.PI * 2) * 75;
                    const isCoListen = e.relation === "co-listened";
                    return (
                      <line key={`ge-${i}`} x1={x1} y1={y1} x2={x2} y2={y2}
                        stroke={isCoListen ? "rgba(168,85,247,0.2)" : "rgba(255,255,255,0.05)"}
                        strokeWidth={isCoListen ? 1 : 0.5}>
                        <animate attributeName="opacity" values="0.15;0.35;0.15" dur={`${4 + i % 5}s`} repeatCount="indefinite"/>
                      </line>
                    );
                  })}
                  {/* Nodes */}
                  {tasteGraph.nodes?.slice(0, 40).map((n: any, i: number) => {
                    const total = tasteGraph.nodes.length;
                    const x = 100 + Math.cos((i / total) * Math.PI * 2) * (n.type === "genre" ? 55 : 75);
                    const y = 100 + Math.sin((i / total) * Math.PI * 2) * (n.type === "genre" ? 55 : 75);
                    const color = n.type === "artist" ? "#a855f7" : n.type === "genre" ? "#22c55e" : "#3b82f6";
                    const r = n.type === "artist" ? 4 : n.type === "genre" ? 5 : 2.5;
                    return (
                      <g key={`gn-${i}`}>
                        <circle cx={x} cy={y} r={r * 2} fill={`${color}15`}>
                          <animate attributeName="r" values={`${r*1.5};${r*2.5};${r*1.5}`} dur={`${3 + i%4}s`} repeatCount="indefinite"/>
                        </circle>
                        <circle cx={x} cy={y} r={r} fill={color} opacity="0.8"/>
                        {n.type !== "track" && (
                          <text x={x} y={y + r + 8} textAnchor="middle" fill="rgba(255,255,255,0.5)" fontSize="3.5" fontWeight="bold">
                            {(n.name || "").slice(0, 12)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}

            {/* Query result */}
            {graphQueryResult && (
              <div className="rounded-xl p-4" style={{ background: "rgba(168,85,247,0.05)", border: "1px solid rgba(168,85,247,0.12)" }}>
                <p className="text-sm mb-3" style={{ color: "rgba(255,255,255,0.6)" }}>{graphQueryResult.reasoning}</p>
                {graphQueryResult.matching_artists?.length > 0 && (
                  <div className="mb-3">
                    <p className="text-[10px] font-bold mb-1.5" style={{ color: "rgba(255,255,255,0.3)" }}>From your library:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {graphQueryResult.matching_artists.map((a: string) => (
                        <span key={a} className="text-xs px-3 py-1 rounded-full font-bold" style={{ background: "rgba(168,85,247,0.12)", color: "#a855f7", border: "1px solid rgba(168,85,247,0.2)" }}>{a}</span>
                      ))}
                    </div>
                  </div>
                )}
                {graphQueryResult.suggested_new?.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold mb-1.5" style={{ color: "rgba(255,255,255,0.3)" }}>Discover these:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {graphQueryResult.suggested_new.map((a: string) => (
                        <span key={a} className="text-xs px-3 py-1 rounded-full font-bold" style={{ background: "rgba(34,197,94,0.1)", color: "#22c55e", border: "1px solid rgba(34,197,94,0.2)" }}>{a}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {!tasteGraph && !graphLoading && (
              <div className="text-center py-8">
                <p className="text-sm" style={{ color: "rgba(255,255,255,0.3)" }}>Click "Build Graph" to map your listening DNA</p>
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
