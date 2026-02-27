"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
import { useRouter } from "next/navigation";

type Platform = "all" | "spotify" | "deezer";
type ViewMode = "search" | "charts" | "related";

function RowSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-3 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="h-4 w-1/2 rounded bg-white/10 mb-2" />
          <div className="h-3 w-1/3 rounded bg-white/10" />
        </div>
      ))}
    </div>
  );
}

export default function PlatformSyncPage() {
  const [view, setView] = useState<ViewMode>("search");
  const [platform, setPlatform] = useState<Platform>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchSuggestions, setSearchSuggestions] = useState<any[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [spotifyResults, setSpotifyResults] = useState<any[]>([]);
  const [deezerResults, setDeezerResults] = useState<any[]>([]);
  const [chartTracks, setChartTracks] = useState<any[]>([]);
  const [chartArtists, setChartArtists] = useState<any[]>([]);
  const [relatedArtists, setRelatedArtists] = useState<any[]>([]);
  const [selectedArtist, setSelectedArtist] = useState<any>(null);
  const [artistSearch, setArtistSearch] = useState("");
  const [artistSuggestions, setArtistSuggestions] = useState<any[]>([]);
  const [showArtistSuggestions, setShowArtistSuggestions] = useState(false);
  const [artistResults, setArtistResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [integrations, setIntegrations] = useState<any>({});
  const [connectingProvider, setConnectingProvider] = useState<string | null>(null);
  const [genres, setGenres] = useState<any[]>([]);
  const [selectedGenre, setSelectedGenre] = useState<number>(0);
  const [hoveredChip, setHoveredChip] = useState<string | null>(null);

  const searchReqRef = useRef(0);
  const suggestReqRef = useRef(0);
  const artistSearchReqRef = useRef(0);
  const artistSuggestReqRef = useRef(0);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const artistBoxRef = useRef<HTMLDivElement | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (!api.getToken()) {
      router.push("/login?redirect=/sync");
      return;
    }
  }, [router]);


  const loadIntegrations = async () => {
    try {
      const data = await api.integrationsStatus();
      setIntegrations(data || {});
    } catch {}
  };

  const connectProvider = async (provider: string) => {
    try {
      setConnectingProvider(provider);
      const data = await api.integrationConnect(provider);
      if (data?.auth_url) {
        window.location.href = data.auth_url;
        return;
      }
    } catch (e: any) {
      window.dispatchEvent(new CustomEvent("app:error", { detail: { message: e?.message || `Could not connect ${provider}` } }));
    } finally {
      setConnectingProvider(null);
    }
  };
  // Close dropdowns on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchBoxRef.current && !searchBoxRef.current.contains(target)) {
        setShowSuggestions(false);
      }
      if (artistBoxRef.current && !artistBoxRef.current.contains(target)) {
        setShowArtistSuggestions(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!searchQuery.trim()) return;

    setShowSuggestions(false);
    const reqId = ++searchReqRef.current;
    setLoading(true);
    setSpotifyResults([]);
    setDeezerResults([]);

    try {
      const jobs: Promise<any>[] = [];
      if (platform === "all" || platform === "spotify") {
        jobs.push(
          api.spotifySearch(searchQuery, "track", 12).then((d) => {
            if (reqId === searchReqRef.current) setSpotifyResults(d?.tracks?.items || []);
          }).catch(() => {
            if (reqId === searchReqRef.current) setSpotifyResults([]);
          })
        );
      }
      if (platform === "all" || platform === "deezer") {
        jobs.push(
          api.deezerSearch(searchQuery, "track", 12).then((d) => {
            if (reqId === searchReqRef.current) setDeezerResults(d?.tracks || []);
          }).catch(() => {
            if (reqId === searchReqRef.current) setDeezerResults([]);
          })
        );
      }
      await Promise.all(jobs);
    } finally {
      if (reqId === searchReqRef.current) setLoading(false);
    }
  };

  const loadCharts = async () => {
    setLoading(true);
    try {
      const [tracks, artists] = await Promise.all([api.deezerCharts(20), api.deezerChartArtists(20)]);
      setChartTracks(tracks?.tracks || []);
      setChartArtists(artists?.artists || []);
    } finally {
      setLoading(false);
    }
  };

  const loadGenres = async () => {
    try {
      const d = await api.deezerGenres();
      setGenres(d?.genres || []);
    } catch {}
  };

  useEffect(() => {
    if (view === "charts") {
      loadCharts();
      loadGenres();
    }
  }, [view]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (view !== "search" || q.length < 2) {
      setSearchSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    const reqId = ++suggestReqRef.current;
    const timer = setTimeout(async () => {
      try {
        const [sp, dz] = await Promise.all([
          platform === "all" || platform === "spotify" ? api.spotifySearch(q, "track", 5) : Promise.resolve(null),
          platform === "all" || platform === "deezer" ? api.deezerSearch(q, "track", 5) : Promise.resolve(null),
        ]);
        if (reqId !== suggestReqRef.current) return;

        const sps = (sp?.tracks?.items || []).map((t: any) => ({
          id: `sp-${t.id}`,
          title: t.name,
          artist: t.artists?.map((a: any) => a.name).join(", "),
          platform: "spotify",
        }));
        const dzs = (dz?.tracks || []).map((t: any) => ({
          id: `dz-${t.id}`,
          title: t.title,
          artist: t.artist,
          platform: "deezer",
        }));

        setSearchSuggestions([...sps, ...dzs].slice(0, 8));
        setShowSuggestions(true);
      } catch {
        if (reqId === suggestReqRef.current) {
          setSearchSuggestions([]);
          setShowSuggestions(false);
        }
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [searchQuery, platform, view]);

  useEffect(() => {
    const q = artistSearch.trim();
    if (view !== "related" || q.length < 2) {
      setArtistSuggestions([]);
      setShowArtistSuggestions(false);
      return;
    }

    const reqId = ++artistSuggestReqRef.current;
    const timer = setTimeout(async () => {
      try {
        const d = await api.deezerSearch(q, "artist", 8);
        if (reqId !== artistSuggestReqRef.current) return;
        setArtistSuggestions(d?.artists || []);
        setShowArtistSuggestions(true);
      } catch {
        if (reqId === artistSuggestReqRef.current) {
          setArtistSuggestions([]);
          setShowArtistSuggestions(false);
        }
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [artistSearch, view]);

  const loadGenreCharts = async (genreId: number) => {
    setSelectedGenre(genreId);
    setLoading(true);
    try {
      if (genreId === 0) {
        await loadCharts();
      } else {
        const d = await api.deezerGenreTracks(genreId);
        setChartTracks(d?.tracks || []);
      }
    } finally {
      setLoading(false);
    }
  };

  const searchArtists = async () => {
    if (!artistSearch.trim()) return;
    const reqId = ++artistSearchReqRef.current;
    setLoading(true);
    try {
      const d = await api.deezerSearch(artistSearch, "artist", 8);
      if (reqId === artistSearchReqRef.current) setArtistResults(d?.artists || []);
    } finally {
      if (reqId === artistSearchReqRef.current) setLoading(false);
    }
  };

  const loadRelated = async (artist: any) => {
    setSelectedArtist(artist);
    setArtistResults([]);
    setArtistSearch("");
    setShowArtistSuggestions(false);
    setLoading(true);
    try {
      const d = await api.deezerArtistRelated(artist.id, 20);
      setRelatedArtists(d?.artists || []);
    } finally {
      setLoading(false);
    }
  };

  const formatNumber = (n: number) => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
    return String(n || 0);
  };

  const combinedResults = [
    ...spotifyResults.map((t: any) => ({
      id: `sp-${t.id}`,
      title: t.name,
      artist: t.artists?.map((a: any) => a.name).join(", "),
      artwork: t.album?.images?.[2]?.url,
      platform: "Spotify",
      href: t.external_urls?.spotify,
    })),
    ...deezerResults.map((t: any) => ({
      id: `dz-${t.id}`,
      title: t.title,
      artist: t.artist,
      artwork: t.artwork_url,
      platform: "Deezer",
      href: t.link,
    })),
  ];

  const platformChips = [
    { id: "all" as Platform, label: "All", active: platform === "all", clickable: true, glow: "#60a5fa" },
    { id: "spotify" as Platform, label: "Spotify", active: platform === "spotify", clickable: true, glow: "#1DB954" },
    { id: "deezer" as Platform, label: "Deezer", active: platform === "deezer", clickable: true, glow: "#A855F7" },
    { id: "soon", label: "Apple Music (soon)", active: false, clickable: false, glow: "#f59e0b" },
    { id: "soon2", label: "SoundCloud (soon)", active: false, clickable: false, glow: "#38bdf8" },
    { id: "soon3", label: "Audiomack (soon)", active: false, clickable: false, glow: "#22d3ee" },
    { id: "soon4", label: "Prime Music (soon)", active: false, clickable: false, glow: "#eab308" },
  ] as any[];

  return (
    <div className="min-h-screen noise" style={{ background: "#090d16" }}>
      <Nav />
      <div className="min-h-[calc(100vh-72px)] flex items-center justify-center px-8 py-10 md:px-6 md:py-8 px-4 py-6">
      <div className="w-full max-w-[1400px]">
        {/* Hero + segmented tabs */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold tracking-tight">Platform Sync</h1>
          <p className="text-base mt-2 text-white/65">Search across platforms, explore charts, and discover related artists.</p>

          <div className="mt-6 max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-3 text-left">
            {[{ key: "spotify", label: "Spotify" }, { key: "audiomack", label: "Audiomack" }, { key: "soundcloud", label: "SoundCloud" }].map((p) => {
              const status = integrations?.[p.key];
              const connected = !!status?.connected;
              return (
                <div key={p.key} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold">{p.label}</p>
                      <p className="text-xs text-white/60 mt-1">{connected ? "Connected" : "Not connected"}{status?.last_sync_at ? ` • Last sync ${new Date(status.last_sync_at).toLocaleString()}` : ""}</p>
                    </div>
                    <button
                      onClick={() => connectProvider(p.key)}
                      disabled={connectingProvider === p.key}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-white/15 bg-white/10 hover:bg-white/15 disabled:opacity-60"
                    >
                      {connectingProvider === p.key ? "Opening..." : connected ? "Reconnect" : "Connect"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="inline-flex mt-6 rounded-full bg-white/5 border border-white/10 p-2 gap-3">
            {[
              { id: "search" as ViewMode, label: "Cross-Platform Search" },
              { id: "charts" as ViewMode, label: "Charts & Trending" },
              { id: "related" as ViewMode, label: "Related Artists" },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setView(t.id)}
                className="px-7 py-3 rounded-full text-sm font-semibold transition-all duration-200"
                style={{
                  background: view === t.id ? "rgba(168,85,247,0.42)" : "transparent",
                  color: view === t.id ? "#fff" : "rgba(255,255,255,0.65)",
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* SEARCH MODE */}
        {view === "search" && (
          <>
            <div className="max-w-4xl mx-auto rounded-3xl bg-white/5 border border-white/10 p-8 text-center">
              {/* Platform chips */}
              <div className="flex flex-wrap justify-center gap-2 mb-6">
                {platformChips.map((c) => {
                  const lit = c.active || hoveredChip === c.id;
                  return (
                    <button
                      key={c.id}
                      onClick={() => c.clickable && setPlatform(c.id)}
                      onMouseEnter={() => setHoveredChip(c.id)}
                      onMouseLeave={() => setHoveredChip(null)}
                      disabled={!c.clickable}
                      className="px-4 py-2 rounded-full text-xs font-medium transition-all duration-200"
                      style={{
                        background: c.active ? "rgba(168,85,247,0.25)" : "rgba(255,255,255,0.03)",
                        border: lit ? `1px solid ${c.glow}` : "1px solid rgba(255,255,255,0.12)",
                        color: c.clickable ? (lit ? "#fff" : "rgba(255,255,255,0.78)") : "rgba(255,255,255,0.45)",
                        boxShadow: lit ? `0 0 14px ${c.glow}66, 0 0 26px ${c.glow}33` : "none",
                        cursor: c.clickable ? "pointer" : "default",
                      }}
                    >
                      {c.label}
                    </button>
                  );
                })}
              </div>

              {/* Search row */}
              <form onSubmit={handleSearch} className="flex gap-3 max-w-3xl mx-auto w-full">
                <div className="relative flex-1" ref={searchBoxRef}>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setShowSuggestions(true); }}
                    onFocus={() => searchSuggestions.length > 0 && setShowSuggestions(true)}
                    placeholder="Search for a track or artist..."
                    className="w-full h-14 rounded-2xl px-5 text-sm outline-none"
                    style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.12)", color: "white" }}
                  />

                  {showSuggestions && searchSuggestions.length > 0 && (
                    <div className="absolute z-50 w-full mt-2 rounded-2xl overflow-hidden bg-[#0e1220] border border-white/10">
                      {searchSuggestions.map((s) => (
                        <button
                          type="button"
                          key={s.id}
                          onClick={() => { setSearchQuery(`${s.title} ${s.artist ? `by ${s.artist}` : ""}`.trim()); setShowSuggestions(false); setTimeout(() => handleSearch(), 0); }}
                          className="w-full text-left px-4 py-3 hover:bg-white/10 border-b border-white/5 last:border-b-0"
                        >
                          <div className="text-sm font-semibold truncate">{s.title}</div>
                          <div className="text-xs truncate text-white/60">{s.artist} â€¢ {s.platform}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button type="submit" disabled={loading} className="h-14 px-6 rounded-2xl text-sm font-semibold" style={{ background: "linear-gradient(135deg, #a855f7, #7c3aed)", color: "white" }}>
                  {loading ? "Searching..." : "Search"}
                </button>
              </form>

              <p className="text-xs mt-3 text-white/50">Tip: try â€œFeel Good Incâ€ or â€œDrake Headlinesâ€.</p>
            </div>

            {/* Results panel */}
            <div className="max-w-6xl mx-auto mt-4 rounded-3xl bg-white/5 border border-white/10 p-4">
              {loading ? (
                <RowSkeleton rows={8} />
              ) : combinedResults.length ? (
                <div className="space-y-3">
                  {combinedResults.map((r: any) => (
                    <div key={r.id} className="rounded-2xl p-4 border border-white/10 bg-white/5 hover:bg-white/10 transition-all">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl overflow-hidden bg-white/10 shrink-0">{r.artwork ? <img src={r.artwork} alt="" className="w-full h-full object-cover" /> : null}</div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold truncate">{r.title}</p>
                          <p className="text-xs truncate text-white/60">{r.artist}</p>
                        </div>
                        <span className="text-[10px] px-2.5 py-1 rounded-full border border-white/10 bg-white/5">{r.platform}</span>
                        {r.href && <a href={r.href} target="_blank" rel="noopener noreferrer" className="text-xs px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10">Open</a>}
                        <button onClick={() => router.push(`/compare?mode=tracks&a=${encodeURIComponent(r.title)}&b=${encodeURIComponent(r.artist || "")}`)} className="text-xs px-3 py-1.5 rounded-lg" style={{ background: "rgba(168,85,247,0.2)", border: "1px solid rgba(168,85,247,0.35)" }}>Analyze</button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
                    <div className="text-lg font-semibold mb-2">No results yet</div>
                    <p className="text-sm text-white/70 mb-4">Search to compare matches across Spotify/Deezer and jump straight into analysis.</p>
                    <div className="flex flex-wrap gap-2">
                      {["Feel Good Inc", "Drake Headlines", "A$AP Rocky LVL"].map((q) => (
                        <button
                          key={q}
                          onClick={() => { setSearchQuery(q); setTimeout(() => handleSearch(), 0); }}
                          className="px-4 py-2 rounded-full text-sm border border-white/10 bg-white/5 hover:bg-white/10"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
                    <div className="text-lg font-semibold mb-3">What you can do here</div>
                    <ul className="space-y-2 text-sm text-white/70">
                      <li>â€¢ Cross-check track availability by platform</li>
                      <li>â€¢ Open source links instantly</li>
                      <li>â€¢ Send candidates to Compare for deeper analysis</li>
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* CHARTS MODE */}
        {view === "charts" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="rounded-3xl p-6 bg-white/5 border border-white/10">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-semibold">Top Tracks</h3>
                <select value={selectedGenre} onChange={(e) => loadGenreCharts(Number(e.target.value))} className="rounded-xl px-3 py-2 text-xs bg-white/5 border border-white/10">
                  <option value={0}>All Genres</option>
                  {genres.slice(0, 12).map((g: any) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </div>

              {loading ? <RowSkeleton rows={10} /> : chartTracks.length ? (
                <div>
                  {chartTracks.map((t: any, i: number) => (
                    <div key={t.id} className="flex items-center justify-between py-3 border-b border-white/5 last:border-b-0 hover:bg-white/5 rounded-xl px-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 text-xs text-white/60">{i + 1}</span>
                        <div className="w-10 h-10 rounded-lg overflow-hidden bg-white/10">{t.artwork_url ? <img src={t.artwork_url} alt="" className="w-full h-full object-cover" /> : null}</div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{t.title}</p>
                          <p className="text-xs text-white/60 truncate">{t.artist}</p>
                        </div>
                      </div>
                      <span className="text-xs text-white/60">{formatNumber(t.rank || t.position || 0)}</span>
                    </div>
                  ))}
                </div>
              ) : <div className="text-sm text-white/60 py-10 text-center">No chart tracks available.</div>}
            </div>

            <div className="rounded-3xl p-6 bg-white/5 border border-white/10">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-semibold">Top Artists</h3>
                <span className="text-xs text-white/60">Trending</span>
              </div>

              {loading ? <RowSkeleton rows={10} /> : chartArtists.length ? (
                <div>
                  {chartArtists.map((a: any, i: number) => (
                    <div key={a.id} onClick={() => { setView("related"); loadRelated(a); }} className="flex items-center justify-between py-3 border-b border-white/5 last:border-b-0 hover:bg-white/5 rounded-xl px-2 cursor-pointer">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-7 text-xs text-white/60">{i + 1}</span>
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-white/10">{a.picture ? <img src={a.picture} alt="" className="w-full h-full object-cover" /> : null}</div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{a.name}</p>
                          <p className="text-xs text-white/60 truncate">{formatNumber(a.fans)} followers</p>
                        </div>
                      </div>
                      <span className="text-xs text-white/60">â†’</span>
                    </div>
                  ))}
                </div>
              ) : <div className="text-sm text-white/60 py-10 text-center">No chart artists available.</div>}
            </div>
          </div>
        )}

        {/* RELATED MODE */}
        {view === "related" && (
          <>
            <div className="max-w-4xl mx-auto rounded-3xl bg-white/5 border border-white/10 p-8">
              <p className="text-sm mb-4 text-white/70">Search an artist to discover related names.</p>
              <div className="flex gap-3">
                <div className="relative flex-1" ref={artistBoxRef}>
                  <input
                    type="text"
                    value={artistSearch}
                    onChange={(e) => { setArtistSearch(e.target.value); setShowArtistSuggestions(true); }}
                    onFocus={() => artistSuggestions.length > 0 && setShowArtistSuggestions(true)}
                    onKeyDown={(e) => e.key === "Enter" && searchArtists()}
                    placeholder="Search an artist..."
                    className="w-full h-14 rounded-2xl px-5 text-sm outline-none"
                    style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.12)", color: "white" }}
                  />
                  {showArtistSuggestions && artistSuggestions.length > 0 && (
                    <div className="absolute z-50 w-full mt-2 rounded-2xl overflow-hidden bg-[#0e1220] border border-white/10">
                      {artistSuggestions.map((a: any) => (
                        <button key={`sug-${a.id}`} type="button" onClick={() => { setArtistSearch(a.name); setShowArtistSuggestions(false); loadRelated(a); }} className="w-full text-left px-4 py-3 hover:bg-white/10 border-b border-white/5 last:border-b-0">
                          <div className="text-sm font-semibold truncate">{a.name}</div>
                          <div className="text-xs truncate text-white/60">{formatNumber(a.fans)} followers</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button onClick={searchArtists} disabled={loading} className="h-14 px-6 rounded-2xl text-sm font-semibold" style={{ background: "linear-gradient(135deg, #a855f7, #7c3aed)", color: "white" }}>Search</button>
              </div>
            </div>

            {selectedArtist && (
              <div className="max-w-4xl mx-auto mt-6 rounded-2xl p-4 border border-white/10 bg-white/5 flex items-center gap-3">
                <div className="w-12 h-12 rounded-full overflow-hidden bg-white/10">{selectedArtist.picture ? <img src={selectedArtist.picture} alt="" className="w-full h-full object-cover" /> : null}</div>
                <div className="flex-1">
                  <p className="font-semibold">{selectedArtist.name}</p>
                  <p className="text-xs text-white/60">{formatNumber(selectedArtist.fans)} followers</p>
                </div>
                <a
                  href={selectedArtist?.link || `https://www.deezer.com/artist/${selectedArtist?.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs px-3 py-1 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10"
                >
                  Open Profile
                </a>
                <button onClick={() => { setSelectedArtist(null); setRelatedArtists([]); }} className="text-xs px-3 py-1 rounded-lg border border-white/10 bg-white/5">Clear</button>
              </div>
            )}

            <div className="mt-8">
              {loading ? <RowSkeleton rows={8} /> : (
                <>
                  {artistResults.length > 0 && !selectedArtist && (
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                      {artistResults.map((a: any) => (
                        <button key={a.id} onClick={() => loadRelated(a)} className="rounded-2xl p-5 text-center border border-white/10 bg-white/5 hover:-translate-y-[2px] hover:bg-white/10 transition-all">
                          <div className="w-20 h-20 rounded-full overflow-hidden mx-auto mb-3 bg-white/10">{a.picture ? <img src={a.picture} alt="" className="w-full h-full object-cover" /> : null}</div>
                          <p className="text-sm font-semibold truncate">{a.name}</p>
                          <p className="text-xs text-white/60">{formatNumber(a.fans)} followers</p>
                        </button>
                      ))}
                    </div>
                  )}

                  {relatedArtists.length > 0 && (
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                      {relatedArtists.map((a: any) => (
                        <button key={a.id} onClick={() => loadRelated(a)} className="rounded-2xl p-5 text-center border border-white/10 bg-white/5 hover:-translate-y-[2px] hover:bg-white/10 transition-all">
                          <div className="w-20 h-20 rounded-full overflow-hidden mx-auto mb-3 bg-white/10">{a.picture ? <img src={a.picture} alt="" className="w-full h-full object-cover" /> : null}</div>
                          <p className="text-sm font-semibold truncate">{a.name}</p>
                          <p className="text-xs text-white/60">{formatNumber(a.fans)} followers</p>
                        </button>
                      ))}
                    </div>
                  )}

                  {!artistResults.length && !relatedArtists.length && (
                    <div className="rounded-3xl p-10 text-center border border-white/10 bg-white/5 text-white/60">Search an artist to start discovering similar artists.</div>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
      </div>
    </div>
  );
}






