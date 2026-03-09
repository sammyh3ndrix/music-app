"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
import WebGLBackground from "@/components/WebGLBackground";
import { useRouter } from "next/navigation";

type Platform = "all" | "spotify" | "deezer" | "soundcloud";
type ViewMode = "search" | "charts" | "related";
type ProviderCardId = "spotify" | "apple_music" | "soundcloud";
type ProviderStatus = "connected" | "expired" | "not_connected";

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
  const [integrationHealth, setIntegrationHealth] = useState<any>({});
  const [refreshingTokens, setRefreshingTokens] = useState(false);
  const [providerLoading, setProviderLoading] = useState<Record<string, boolean>>({});
  const [providerErrors, setProviderErrors] = useState<Record<string, string | null>>({});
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

  useEffect(() => {
    if (!api.getToken()) return;
    refreshProviderState();
  }, []);


  const loadHealth = async () => {
    try {
      const d = await api.integrationsHealth();
      setIntegrationHealth(d || {});
    } catch {}
  };

  const loadIntegrations = async () => {
    try {
      const data = await api.integrationsStatus();
      setIntegrations(data || {});
    } catch {}
  };

  const refreshProviderState = async () => {
    await Promise.allSettled([loadHealth(), loadIntegrations()]);
  };

  const setProviderBusy = (provider: string, isBusy: boolean) => {
    setProviderLoading((prev) => ({ ...prev, [provider]: isBusy }));
  };

  const setProviderError = (provider: string, message: string | null) => {
    setProviderErrors((prev) => ({ ...prev, [provider]: message }));
  };

  const refreshTokens = async () => {
    try {
      setRefreshingTokens(true);
      await api.refreshProviderTokens();
      await refreshProviderState();
    } finally {
      setRefreshingTokens(false);
    }
  };

  const connectProvider = async (provider: ProviderCardId) => {
    try {
      setProviderError(provider, null);
      setConnectingProvider(provider);
      setProviderBusy(provider, true);

      if (provider === "apple_music") {
        const token = window.prompt("Paste your Apple Music user token to connect.");
        if (!token?.trim()) return;
        await api.appleMusicConnectWithUserToken(token.trim());
        await refreshProviderState();
        return;
      }

      const data = await api.integrationConnect(provider);
      if (data?.auth_url) {
        window.location.href = data.auth_url;
        return;
      }
      await refreshProviderState();
    } catch (e: any) {
      const message = e?.message || `Could not connect ${provider}`;
      setProviderError(provider, message);
      window.dispatchEvent(new CustomEvent("app:error", { detail: { message } }));
    } finally {
      setConnectingProvider(null);
      setProviderBusy(provider, false);
    }
  };

  const syncProviderNow = async (provider: ProviderCardId) => {
    try {
      setProviderError(provider, null);
      setProviderBusy(provider, true);
      await api.integrationSync(provider);
      await refreshProviderState();
    } catch (e: any) {
      const message = e?.message || `Could not sync ${provider}`;
      setProviderError(provider, message);
      window.dispatchEvent(new CustomEvent("app:error", { detail: { message } }));
    } finally {
      setProviderBusy(provider, false);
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

  const formatLastSync = (value?: string | null) => {
    if (!value) return "\u2014";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "\u2014";
    return d.toLocaleString();
  };

  const normalizeProviderStatus = (provider: ProviderCardId): ProviderStatus => {
    const integration = integrations?.[provider] || {};
    const health = integrationHealth?.[provider] || {};
    const connected = Boolean(integration?.connected);
    const explicitlyExpired =
      Boolean(integration?.expired) ||
      health?.ok === false ||
      String(health?.status || health?.status_code || "").toLowerCase() === "expired";

    if (connected && explicitlyExpired) return "expired";
    if (connected) return "connected";
    return "not_connected";
  };

  const statusLabel = (status: ProviderStatus) => {
    if (status === "connected") return "Connected";
    if (status === "expired") return "Expired";
    return "Not connected";
  };

  const statusStyles: Record<ProviderStatus, string> = {
    connected: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
    expired: "border-amber-400/40 bg-amber-500/15 text-amber-100",
    not_connected: "border-white/15 bg-white/5 text-white/70",
  };

  const providerCards: Array<{
    id: ProviderCardId;
    name: string;
    logo: string;
    logoBg: string;
    connectSupported: boolean;
    disconnectSupported: boolean;
  }> = [
    { id: "spotify", name: "Spotify", logo: "S", logoBg: "#1DB954", connectSupported: true, disconnectSupported: false },
    { id: "apple_music", name: "Apple Music", logo: "\u266B", logoBg: "#f43f5e", connectSupported: true, disconnectSupported: false },
    { id: "soundcloud", name: "SoundCloud", logo: "SC", logoBg: "#f97316", connectSupported: true, disconnectSupported: false },
  ];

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
    { id: "soundcloud" as Platform, label: "SoundCloud", active: platform === "soundcloud", clickable: true, glow: "#38bdf8" },
    { id: "soon3", label: "Audiomack (soon)", active: false, clickable: false, glow: "#22d3ee" },
    { id: "soon4", label: "Prime Music (soon)", active: false, clickable: false, glow: "#eab308" },
  ] as any[];

  return (
    <>
      <WebGLBackground />
      <div className="relative min-h-screen" style={{ zIndex: 1 }}>
      <Nav />
      <div className="w-full px-4 md:px-6 pt-6 pb-[120px]">
      <div className="w-full max-w-[1200px] mx-auto">
        {/* Hero + segmented tabs */}
        <div className="text-center mb-8">
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Platform Sync</h1>
          <p className="text-sm md:text-base mt-2 text-white/65">Search across platforms, explore charts, and discover related artists.</p>

          <div className="mt-6 overflow-x-auto -mx-4 px-4">
            <div className="inline-flex rounded-full bg-white/5 border border-white/10 p-1.5 gap-1.5 backdrop-blur-xl">
              {[
                { id: "search" as ViewMode, label: "Cross-Platform Search" },
                { id: "charts" as ViewMode, label: "Charts & Trending" },
                { id: "related" as ViewMode, label: "Related Artists" },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setView(t.id)}
                  className="px-4 md:px-6 py-2 md:py-2.5 rounded-full text-xs md:text-sm font-semibold transition-all duration-200 whitespace-nowrap"
                  style={{
                    background: view === t.id ? "linear-gradient(135deg, rgba(147,51,234,0.85), rgba(109,40,217,0.85))" : "transparent",
                    color: view === t.id ? "#fff" : "rgba(255,255,255,0.65)",
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Provider sync cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          {providerCards.map((provider) => {
            const integration = integrations?.[provider.id] || {};
            const status = normalizeProviderStatus(provider.id);
            const busy = Boolean(providerLoading[provider.id]);
            const error = providerErrors[provider.id];
            const canConnect = status === "not_connected" && provider.connectSupported;
            const canReconnect = status === "expired" && provider.connectSupported;
            const canSync = status === "connected" || status === "expired";
            const disconnectDisabledReason = provider.disconnectSupported ? "" : "Disconnect endpoint is not available yet";

            return (
              <div key={provider.id} className="rounded-2xl md:rounded-3xl border border-white/10 bg-white/5 p-4 md:p-5 backdrop-blur-xl">
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl flex items-center justify-center text-sm font-bold text-white" style={{ background: provider.logoBg }}>
                      {provider.logo}
                    </div>
                    <div>
                      <p className="text-sm font-semibold">{provider.name}</p>
                      <p className="text-xs text-white/55">Last sync: {formatLastSync(integration?.last_sync_at)}</p>
                    </div>
                  </div>
                  <span className={`text-[11px] px-2.5 py-1 rounded-full border ${statusStyles[status]}`}>{statusLabel(status)}</span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {canConnect && (
                    <button
                      onClick={() => connectProvider(provider.id)}
                      disabled={busy || connectingProvider === provider.id}
                      className="text-xs px-3 py-1.5 rounded-lg border border-white/15 bg-white/10 hover:bg-white/15 disabled:opacity-60"
                    >
                      {connectingProvider === provider.id ? "Connecting..." : "Connect"}
                    </button>
                  )}

                  {canReconnect && (
                    <button
                      onClick={() => connectProvider(provider.id)}
                      disabled={busy || connectingProvider === provider.id}
                      className="text-xs px-3 py-1.5 rounded-lg border border-amber-300/30 bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-60"
                    >
                      {connectingProvider === provider.id ? "Reconnecting..." : "Reconnect"}
                    </button>
                  )}

                  <button
                    onClick={() => syncProviderNow(provider.id)}
                    disabled={!canSync || busy}
                    className="text-xs px-3 py-1.5 rounded-lg border border-purple-300/30 bg-purple-500/15 hover:bg-purple-500/25 disabled:opacity-50"
                  >
                    {busy ? "Syncing..." : "Sync now"}
                  </button>

                  {provider.disconnectSupported ? (
                    <button className="text-xs px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10">Disconnect</button>
                  ) : (
                    <button
                      disabled
                      title={disconnectDisabledReason}
                      className="text-xs px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 text-white/50 cursor-not-allowed"
                    >
                      Disconnect
                    </button>
                  )}
                </div>

                {error && <p className="mt-3 text-xs text-rose-300">{error}</p>}
              </div>
            );
          })}
        </div>

        {/* SEARCH MODE */}
        {view === "search" && (
          <>
            <div className="max-w-5xl mx-auto rounded-2xl md:rounded-3xl bg-white/5 border border-white/10 p-4 md:p-6 text-center backdrop-blur-xl shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
              {/* Platform chips */}
              <div className="flex flex-wrap justify-center gap-2 mb-5">
                {platformChips.map((c) => {
                  const lit = c.active || hoveredChip === c.id;
                  return (
                    <button
                      key={c.id}
                      onClick={() => c.clickable && setPlatform(c.id)}
                      onMouseEnter={() => setHoveredChip(c.id)}
                      onMouseLeave={() => setHoveredChip(null)}
                      disabled={!c.clickable}
                      className="px-3 py-1.5 md:px-4 md:py-2 rounded-xl text-xs md:text-sm font-medium transition-all duration-200"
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
              <form onSubmit={handleSearch} className="flex gap-2 md:gap-3 max-w-3xl mx-auto w-full">
                <div className="relative flex-1" ref={searchBoxRef}>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setShowSuggestions(true); }}
                    onFocus={() => searchSuggestions.length > 0 && setShowSuggestions(true)}
                    placeholder="Search for a track or artist..."
                    className="w-full h-12 md:h-14 rounded-2xl px-4 md:px-5 text-base md:text-lg outline-none"
                    style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.14)", color: "white" }}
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
                          <div className="text-xs truncate text-white/60">{s.artist} • {s.platform}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button type="submit" disabled={loading} className="h-12 px-6 text-base md:h-14 md:px-8 rounded-2xl font-semibold" style={{ background: "linear-gradient(135deg, #8b5cf6, #7c3aed)", color: "white", boxShadow: "0 8px 30px rgba(124,58,237,0.45)" }}>
                  {loading ? "Searching..." : "Search"}
                </button>
              </form>

              <p className="text-xs mt-3 text-white/50">Tip: try &quot;Feel Good Inc&quot; or &quot;Drake Headlines&quot;.</p>
            </div>

            {/* Results panel */}
            <div className="max-w-5xl mx-auto mt-3 rounded-2xl md:rounded-3xl bg-white/5 border border-white/10 p-0 overflow-hidden backdrop-blur-xl">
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
                        <span className="text-[10px] px-2.5 py-1 rounded-full border border-white/10 bg-white/5 hidden sm:inline">{r.platform}</span>
                        {r.href && <a href={r.href} target="_blank" rel="noopener noreferrer" className="text-xs px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 hidden sm:inline">Open</a>}
                        <button onClick={() => router.push(`/compare?mode=tracks&a=${encodeURIComponent(r.title)}&b=${encodeURIComponent(r.artist || "")}`)} className="text-xs px-3 py-1.5 rounded-lg" style={{ background: "rgba(168,85,247,0.2)", border: "1px solid rgba(168,85,247,0.35)" }}>Analyze</button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-6 md:p-8">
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

                  <div className="rounded-2xl border border-white/10 bg-white/5 p-6 md:p-8">
                    <div className="text-lg font-semibold mb-3">What you can do here</div>
                    <ul className="space-y-2 text-sm text-white/70">
                      <li>Cross-check track availability by platform</li>
                      <li>Open source links instantly</li>
                      <li>Send candidates to Compare for deeper analysis</li>
                    </ul>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* CHARTS MODE */}
        {view === "charts" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
            <div className="rounded-2xl md:rounded-3xl p-4 md:p-6 bg-white/5 border border-white/10">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg md:text-xl font-semibold">Top Tracks</h3>
                <select
                  value={selectedGenre}
                  onChange={(e) => loadGenreCharts(Number(e.target.value))}
                  className="rounded-xl px-3 py-2 text-xs border border-white/10"
                  style={{ backgroundColor: "rgba(255,255,255,0.05)", color: "white" }}
                >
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

            <div className="rounded-2xl md:rounded-3xl p-4 md:p-6 bg-white/5 border border-white/10">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg md:text-xl font-semibold">Top Artists</h3>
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
                      <span className="text-xs text-white/60">{"\u2192"}</span>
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
            <div className="max-w-4xl mx-auto rounded-2xl md:rounded-3xl bg-white/5 border border-white/10 p-4 md:p-8">
              <p className="text-sm mb-4 text-white/70">Search an artist to discover related names.</p>
              <div className="flex gap-2 md:gap-3">
                <div className="relative flex-1" ref={artistBoxRef}>
                  <input
                    type="text"
                    value={artistSearch}
                    onChange={(e) => { setArtistSearch(e.target.value); setShowArtistSuggestions(true); }}
                    onFocus={() => artistSuggestions.length > 0 && setShowArtistSuggestions(true)}
                    onKeyDown={(e) => e.key === "Enter" && searchArtists()}
                    placeholder="Search an artist..."
                    className="w-full h-12 md:h-14 rounded-2xl px-4 md:px-5 text-base md:text-lg outline-none"
                    style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.14)", color: "white" }}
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
                <button onClick={searchArtists} disabled={loading} className="h-12 px-6 text-base md:h-14 md:px-8 rounded-2xl font-semibold" style={{ background: "linear-gradient(135deg, #8b5cf6, #7c3aed)", color: "white", boxShadow: "0 8px 30px rgba(124,58,237,0.45)" }}>Search</button>
              </div>
            </div>

            {selectedArtist && (
              <div className="max-w-4xl mx-auto mt-6 rounded-2xl p-4 border border-white/10 bg-white/5 flex items-center gap-3">
                <div className="w-12 h-12 rounded-full overflow-hidden bg-white/10">{selectedArtist.picture ? <img src={selectedArtist.picture} alt="" className="w-full h-full object-cover" /> : null}</div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate">{selectedArtist.name}</p>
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
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
                      {artistResults.map((a: any) => (
                        <button key={a.id} onClick={() => loadRelated(a)} className="rounded-2xl p-4 md:p-5 text-center border border-white/10 bg-white/5 hover:-translate-y-[2px] hover:bg-white/10 transition-all">
                          <div className="w-16 h-16 md:w-20 md:h-20 rounded-full overflow-hidden mx-auto mb-3 bg-white/10">{a.picture ? <img src={a.picture} alt="" className="w-full h-full object-cover" /> : null}</div>
                          <p className="text-sm font-semibold truncate">{a.name}</p>
                          <p className="text-xs text-white/60">{formatNumber(a.fans)} followers</p>
                        </button>
                      ))}
                    </div>
                  )}

                  {relatedArtists.length > 0 && (
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
                      {relatedArtists.map((a: any) => (
                        <button key={a.id} onClick={() => loadRelated(a)} className="rounded-2xl p-4 md:p-5 text-center border border-white/10 bg-white/5 hover:-translate-y-[2px] hover:bg-white/10 transition-all">
                          <div className="w-16 h-16 md:w-20 md:h-20 rounded-full overflow-hidden mx-auto mb-3 bg-white/10">{a.picture ? <img src={a.picture} alt="" className="w-full h-full object-cover" /> : null}</div>
                          <p className="text-sm font-semibold truncate">{a.name}</p>
                          <p className="text-xs text-white/60">{formatNumber(a.fans)} followers</p>
                        </button>
                      ))}
                    </div>
                  )}

                  {!artistResults.length && !relatedArtists.length && (
                    <div className="rounded-2xl md:rounded-3xl p-8 md:p-10 text-center border border-white/10 bg-white/5 text-white/60">Search an artist to start discovering similar artists.</div>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </div>
      </div>
    </div>
    </>
  );
}
