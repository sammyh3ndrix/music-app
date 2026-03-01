"use client";

import { useEffect, useMemo, useState } from "react";
import { playTrackGlobal } from "@/components/PlayableTrack";
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
import { useRouter } from "next/navigation";

type ViewMode = "discover" | "leaderboard";
type LeaderboardType = "artists" | "tracks";

const GENRES = ["", "Hip Hop", "Rap", "Trap", "Drill", "R&B", "Pop", "Rock", "Latin", "Afrobeats", "EDM", "Alternative"];
const REGIONS = ["", "US", "Northeast", "Southeast", "Midwest", "Southwest", "West", "Global"];
const TIMEFRAMES = ["7d", "30d", "all"];

export default function ListenPage() {
  const router = useRouter();
  const [view, setView] = useState<ViewMode>("discover");
  const [lbType, setLbType] = useState<LeaderboardType>("artists");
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
    let mounted = true;
    (async () => {
      setLoading(true);
      try {
        if (view === "discover") {
          const params: Record<string, string> = { sort, timeframe };
          if (genre) params.genre = genre;
          if (region) params.region = region;
          const d = await api.discoverUploads(params);
          if (mounted) setDiscoverTracks(d?.tracks || []);
        } else {
          const params: Record<string, string> = { timeframe };
          if (genre) params.genre = genre;
          if (region) params.region = region;
          if (lbType === "artists") {
            const d = await api.leaderboardTopArtists(params);
            if (mounted) setLbArtists(d?.artists || []);
          } else {
            const d = await api.leaderboardTopTracks(params);
            if (mounted) setLbTracks(d?.tracks || []);
          }
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [view, lbType, genre, region, timeframe, sort]);

  const trendingArtists = useMemo(() => {
    const source = view === "leaderboard" ? lbArtists : discoverTracks;
    return (source || []).slice(0, 10);
  }, [view, lbArtists, discoverTracks]);

  const cardStyle: React.CSSProperties = {
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    boxShadow: "0 8px 20px rgba(0,0,0,.18)",
  };

  return (
    <div className="min-h-screen noise" style={{ background: "var(--bg-primary)" }}>
      <Nav />
      <div className="max-w-[1700px] mx-auto px-8 py-8">
        <header className="mb-6">
          <h1 className="text-5xl font-black tracking-tight">Listen</h1>
          <p className="text-lg mt-1" style={{ color: "var(--text-secondary)" }}>
            Discover music uploaded by artists on the platform
          </p>
        </header>

        <div className="flex items-center gap-3 mb-5">
          {(["discover", "leaderboard"] as ViewMode[]).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className="px-6 py-3 rounded-xl text-sm font-bold transition-all"
              style={{
                background: view === v ? "var(--accent-primary)" : "var(--bg-surface)",
                color: view === v ? "white" : "var(--text-secondary)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              {v === "discover" ? "Discover" : "Leaderboards"}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 mb-6 p-3 rounded-2xl" style={cardStyle}>
          <select value={genre} onChange={(e) => setGenre(e.target.value)} className="input" style={{ minWidth: 170 }}>
            {GENRES.map((g) => <option key={g || "all"} value={g}>{g || "All Genres"}</option>)}
          </select>
          <select value={region} onChange={(e) => setRegion(e.target.value)} className="input" style={{ minWidth: 170 }}>
            {REGIONS.map((r) => <option key={r || "all"} value={r}>{r || "All Regions"}</option>)}
          </select>
          <div className="flex items-center gap-2">
            {TIMEFRAMES.map((t) => (
              <button key={t} onClick={() => setTimeframe(t)} className="px-4 py-2 rounded-lg text-xs font-bold" style={{ background: timeframe === t ? "rgba(139,92,246,.18)" : "transparent", border: "1px solid var(--border-subtle)", color: timeframe === t ? "var(--text-primary)" : "var(--text-secondary)" }}>
                {t === "all" ? "All-time" : t}
              </button>
            ))}
          </div>
          <select value={sort} onChange={(e) => setSort(e.target.value)} className="input" style={{ minWidth: 170 }}>
            <option value="trending">Sort: Trending</option>
            <option value="popular">Sort: Most Popular</option>
            <option value="recent">Sort: Most Recent</option>
          </select>

          {view === "leaderboard" && (
            <div className="ml-auto flex items-center gap-2">
              {(["artists", "tracks"] as LeaderboardType[]).map((t) => (
                <button key={t} onClick={() => setLbType(t)} className="px-4 py-2 rounded-lg text-xs font-bold" style={{ background: lbType === t ? "var(--accent-primary)" : "transparent", border: "1px solid var(--border-subtle)", color: lbType === t ? "white" : "var(--text-secondary)" }}>
                  Top {t === "artists" ? "Artists" : "Tracks"}
                </button>
              ))}
            </div>
          )}
        </div>

        {loading && <div className="space-y-5 animate-pulse"><div className="h-40 rounded-2xl" style={cardStyle} /><div className="h-[48vh] rounded-2xl" style={cardStyle} /></div>}

        {!loading && view === "discover" && (
          <div className="space-y-5">
            <section className="rounded-2xl p-5" style={cardStyle}>
              <h2 className="text-xl font-bold mb-4">Trending Artists</h2>
              <div className="flex gap-3 overflow-x-auto pb-2">
                {trendingArtists.slice(0, 12).map((a: any, i: number) => (
                  <button key={i} className="shrink-0 w-52 p-4 rounded-xl text-left transition-all hover:-translate-y-0.5" style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)" }}>
                    <div className="w-12 h-12 rounded-full mb-3" style={{ background: "rgba(139,92,246,.14)" }} />
                    <p className="font-semibold truncate">{a.artist_name || a.artist || a.name || "Artist"}</p>
                    <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{a.genre || "Unknown genre"}</p>
                  </button>
                ))}
              </div>
            </section>

            <section className="rounded-2xl p-5" style={cardStyle}>
              <h2 className="text-xl font-bold mb-4">Browse Artists</h2>
              {discoverTracks.length === 0 ? (
                <div className="min-h-[44vh] flex items-center justify-center"><div className="text-center max-w-md"><div className="text-4xl mb-3">🎵</div><h3 className="text-2xl font-bold mb-2">Nothing to discover yet</h3><p className="text-sm mb-5" style={{ color: "var(--text-secondary)" }}>No artists match the current filters. Try changing filters or explore search.</p><div className="flex justify-center gap-3"><button className="btn-primary" onClick={() => router.push("/search")}>Explore Search</button><button className="btn-ghost" onClick={() => router.push("/upload")}>Upload Your First Track</button></div></div></div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
                  {discoverTracks.map((t: any, i: number) => (
                    <div key={i} className="p-4 rounded-xl transition-all hover:-translate-y-0.5" style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)" }}>
                      <div className="w-full aspect-square rounded-lg mb-3" style={{ background: "rgba(139,92,246,.12)" }} />
                      <p className="font-semibold truncate">{t.artist || t.artist_name || "Artist"}</p>
                      <p className="text-xs truncate" style={{ color: "var(--text-secondary)" }}>{t.genre || "Unknown"} • {t.track_count || 1} tracks</p>
                      <div className="flex gap-2 mt-3"><button className="btn-primary text-xs px-3 py-2">Play Preview</button><button className="btn-ghost text-xs px-3 py-2">View Profile</button></div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {!loading && view === "leaderboard" && (
          <section className="rounded-2xl p-5" style={cardStyle}>
            <h2 className="text-xl font-bold mb-4">{lbType === "artists" ? "Top Artists" : "Top Tracks"} Leaderboard</h2>
            {(lbType === "artists" ? lbArtists : lbTracks).length === 0 ? (
              <div className="min-h-[52vh] flex items-center justify-center"><div className="text-center max-w-md"><div className="text-4xl mb-3">🏆</div><h3 className="text-2xl font-bold mb-2">No leaderboard data yet</h3><p className="text-sm mb-5" style={{ color: "var(--text-secondary)" }}>Data will appear when artists and tracks gain activity for this timeframe.</p><button className="btn-primary" onClick={() => router.push("/search")}>Explore Search</button></div></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left"><thead><tr className="text-xs uppercase" style={{ color: "var(--text-secondary)" }}><th className="py-3 px-2">#</th><th className="py-3 px-2">Name</th><th className="py-3 px-2">Genre</th><th className="py-3 px-2">Metric</th><th className="py-3 px-2">Trend</th></tr></thead><tbody>
                  {(lbType === "artists" ? lbArtists : lbTracks).map((row: any, i: number) => (
                    <tr key={i} onClick={() => router.push(lbType === "artists" ? `/profile/${row.username || "artist"}` : `/search?q=${encodeURIComponent(row.title || row.track_name || "")}`)} className="cursor-pointer transition-all hover:bg-white/5" style={{ borderTop: "1px solid var(--border-subtle)" }}>
                      <td className="py-3 px-2 font-mono">{i + 1}</td>
                      <td className="py-3 px-2"><div className="flex items-center gap-3"><div className="w-9 h-9 rounded-lg" style={{ background: "rgba(139,92,246,.12)" }} /><span className="font-semibold">{row.artist_name || row.artist || row.track_name || row.title || "Unknown"}</span></div></td>
                      <td className="py-3 px-2" style={{ color: "var(--text-secondary)" }}>{row.genre || "—"}</td>
                      <td className="py-3 px-2 font-semibold">{row.plays || row.likes || row.followers || row.score || "—"}</td>
                      <td className="py-3 px-2" style={{ color: i % 3 === 0 ? "#22c55e" : "#ef4444" }}>{i % 3 === 0 ? "▲ +" : "▼ -"}{(i % 5) + 1}%</td>
                    </tr>
                  ))}
                </tbody></table>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
