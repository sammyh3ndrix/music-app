"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
import WebGLBackground from "@/components/WebGLBackground";
import { useRouter } from "next/navigation";
import AppleMusicConnect from "@/components/AppleMusicConnect";
import { _searchAndPlay } from "@/components/MiniPlayer";

type Platform = "all" | "spotify" | "deezer" | "soundcloud" | "youtube";
type ViewMode = "search" | "charts" | "control-room";
type ProviderCardId = "spotify" | "apple_music" | "soundcloud" | "deezer" | "youtube";
type ProviderStatus = "connected" | "expired" | "not_connected";

/* ── Icons ── */

function IconSync({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21.5 2v6h-6" /><path d="M2.5 22v-6h6" />
      <path d="M2.5 11.5a10 10 0 0 1 18.8-4.3" /><path d="M21.5 12.5a10 10 0 0 1-18.8 4.3" />
    </svg>
  );
}

function IconSearch({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function IconTrending({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" /><polyline points="17 6 23 6 23 12" />
    </svg>
  );
}

function IconTrophy({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" /><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" /><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20 7 22" />
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20 17 22" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
    </svg>
  );
}

function IconChevron({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function IconMic({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="2" width="6" height="12" rx="3" /><path d="M19 10v1a7 7 0 0 1-14 0v-1" /><line x1="12" y1="19" x2="12" y2="22" />
    </svg>
  );
}

/* ── Section label (matches Listen page) ── */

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

/* ── Skeleton ── */

function RowSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="animate-pulse" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px" }}>
          <div style={{ width: 22, height: 10, borderRadius: 5, background: "var(--bg-elevated)" }} />
          <div style={{ width: 42, height: 42, borderRadius: 8, background: "var(--bg-elevated)", flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <div style={{ height: 10, width: "60%", borderRadius: 5, background: "var(--bg-elevated)", marginBottom: 6 }} />
            <div style={{ height: 8, width: "40%", borderRadius: 4, background: "var(--bg-elevated)" }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function PlatformSyncPage() {
  const [view, setView] = useState<ViewMode>("control-room");
  const [platform, setPlatform] = useState<Platform>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchSuggestions, setSearchSuggestions] = useState<any[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [spotifyResults, setSpotifyResults] = useState<any[]>([]);
  const [deezerResults, setDeezerResults] = useState<any[]>([]);
  const [youtubeResults, setYoutubeResults] = useState<any[]>([]);
  const [chartTracks, setChartTracks] = useState<any[]>([]);
  const [chartArtists, setChartArtists] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [integrations, setIntegrations] = useState<any>({});
  const [connectingProvider, setConnectingProvider] = useState<string | null>(null);
  const [integrationHealth, setIntegrationHealth] = useState<any>({});
  const [refreshingTokens, setRefreshingTokens] = useState(false);
  const [providerLoading, setProviderLoading] = useState<Record<string, boolean>>({});
  const [providerErrors, setProviderErrors] = useState<Record<string, string | null>>({});
  const [genres, setGenres] = useState<any[]>([]);
  const [selectedGenre, setSelectedGenre] = useState<number>(0);
  const [chartSource, setChartSource] = useState<"deezer" | "billboard" | "youtube">("deezer");
  const [billboardChartName, setBillboardChartName] = useState("hot-100");
  const [billboardCharts, setBillboardCharts] = useState<any[]>([]);
  const [expandedProvider, setExpandedProvider] = useState<ProviderCardId | null>(null);

  const searchReqRef = useRef(0);
  const suggestReqRef = useRef(0);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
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
        // Handled by AppleMusicConnect component via MusicKit JS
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
    setYoutubeResults([]);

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
      if (platform === "all" || platform === "youtube") {
        jobs.push(
          api.youtubeSearchPreview(searchQuery, 10).then((d) => {
            if (reqId === searchReqRef.current) setYoutubeResults(d?.results || d?.items || []);
          }).catch(() => {
            if (reqId === searchReqRef.current) setYoutubeResults([]);
          })
        );
      }
      await Promise.all(jobs);
    } finally {
      if (reqId === searchReqRef.current) setLoading(false);
    }
  };

  const loadDeezerCharts = async () => {
    setLoading(true);
    try {
      const [tracks, artists] = await Promise.all([api.deezerCharts(20), api.deezerChartArtists(20)]);
      setChartTracks(tracks?.tracks || []);
      setChartArtists(artists?.artists || []);
    } finally {
      setLoading(false);
    }
  };

  const loadBillboardChart = async (name?: string) => {
    setLoading(true);
    try {
      const chartName = name || billboardChartName;
      const data = await api.billboardChart(chartName, 25);
      setChartTracks((data?.entries || []).map((e: any) => ({
        id: `bb-${e.rank}`,
        title: e.title,
        artist: e.artist,
        artwork_url: e.image,
        rank: e.rank,
        position: e.rank,
        weeks_on_chart: e.weeks_on_chart,
        is_new: e.is_new,
        peak_pos: e.peak_pos,
      })));
      setChartArtists([]);
    } finally {
      setLoading(false);
    }
  };

  const loadYoutubeTrending = async () => {
    setLoading(true);
    try {
      const data = await api.youtubeTrending(20);
      setChartTracks((data?.items || data?.videos || []).map((v: any, i: number) => ({
        id: `yt-${v.video_id || v.id || i}`,
        title: v.title,
        artist: v.channel || v.channelTitle || "",
        artwork_url: v.thumbnail || v.thumbnails?.medium?.url || "",
        rank: i + 1,
        position: i + 1,
        views: v.views || v.viewCount,
      })));
      setChartArtists([]);
    } finally {
      setLoading(false);
    }
  };

  const loadChartsForSource = async (source?: string) => {
    const s = source || chartSource;
    if (s === "deezer") await loadDeezerCharts();
    else if (s === "billboard") await loadBillboardChart();
    else if (s === "youtube") await loadYoutubeTrending();
  };

  const loadGenres = async () => {
    try {
      const d = await api.deezerGenres();
      setGenres(d?.genres || []);
    } catch {}
  };

  const loadBillboardOptions = async () => {
    try {
      const d = await api.billboardAvailable();
      setBillboardCharts(d?.charts || []);
    } catch {}
  };

  useEffect(() => {
    if (view === "charts") {
      loadChartsForSource();
      if (chartSource === "deezer") loadGenres();
      if (chartSource === "billboard") loadBillboardOptions();
    }
  }, [view, chartSource]);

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


  const loadGenreCharts = async (genreId: number) => {
    setSelectedGenre(genreId);
    setLoading(true);
    try {
      if (genreId === 0) {
        await loadDeezerCharts();
      } else {
        const d = await api.deezerGenreTracks(genreId);
        setChartTracks(d?.tracks || []);
      }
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

  const statusDotColor: Record<ProviderStatus, string> = {
    connected: "#34d399",
    expired: "#fbbf24",
    not_connected: "rgba(148,163,184,.35)",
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
    { id: "deezer", name: "Deezer", logo: "DZ", logoBg: "#A855F7", connectSupported: false, disconnectSupported: false },
    { id: "youtube", name: "YouTube", logo: "YT", logoBg: "#FF0000", connectSupported: true, disconnectSupported: false },
  ];

  const combinedResults = [
    ...spotifyResults.map((t: any) => ({
      id: `sp-${t.id}`,
      title: t.name,
      artist: t.artists?.map((a: any) => a.name).join(", "),
      artwork: t.album?.images?.[2]?.url,
      platform: "Spotify",
      platformColor: "#1DB954",
      href: t.external_urls?.spotify,
    })),
    ...deezerResults.map((t: any) => ({
      id: `dz-${t.id}`,
      title: t.title,
      artist: t.artist,
      artwork: t.artwork_url,
      platform: "Deezer",
      platformColor: "#A855F7",
      href: t.link,
    })),
    ...youtubeResults.map((t: any) => ({
      id: `yt-${t.video_id || t.id || t.videoId}`,
      title: t.title || "",
      artist: t.channel || "",
      artwork: t.thumbnail || "",
      platform: "YouTube",
      platformColor: "#FF0000",
      href: t.url || `https://www.youtube.com/watch?v=${t.video_id || t.id}`,
    })),
  ];

  const platformChips = [
    { id: "all" as Platform, label: "All", clickable: true },
    { id: "spotify" as Platform, label: "Spotify", clickable: true },
    { id: "deezer" as Platform, label: "Deezer", clickable: true },
    { id: "youtube" as Platform, label: "YouTube", clickable: true },
    { id: "soundcloud" as Platform, label: "SoundCloud", clickable: true },
  ];

  const comingSoonChips = ["Apple Music", "Audiomack", "Prime Music"];

  /* Shared pill style (matches Listen page) */
  const accentPill = (active: boolean) => ({
    background: active ? "rgba(139,92,246,.18)" : "transparent",
    color: active ? "var(--accent-primary)" : "var(--text-secondary)",
  });

  const PALETTE = [
    { bg: "#8b5cf614", stroke: "#8b5cf6" },
    { bg: "#ec489914", stroke: "#ec4899" },
    { bg: "#3b82f614", stroke: "#3b82f6" },
    { bg: "#f59e0b14", stroke: "#f59e0b" },
    { bg: "#10b98114", stroke: "#10b981" },
  ];
  const pal = (i: number) => PALETTE[i % PALETTE.length];

  return (
    <>
      <WebGLBackground />
      <div style={{ position: "relative", minHeight: "100dvh", zIndex: 1 }}>
        <Nav />

        <main style={{ maxWidth: 880, margin: "0 auto", padding: "24px 16px 120px" }}>

          {/* ─── Header ─── */}
          <h1 style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em", marginBottom: 4 }}>
            Platform Sync
          </h1>
          <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 24, lineHeight: 1.4 }}>
            Search across platforms and explore charts
          </p>

          {/* ─── View toggle (segmented control) ─── */}
          <div className="mobile-scroll-tabs" style={{
            display: "inline-flex", borderRadius: 10, padding: 3,
            background: "var(--bg-surface)", marginBottom: 24,
          }}>
            {([
              { id: "control-room" as ViewMode, label: "Control Room" },
              { id: "search" as ViewMode, label: "Cross-Platform Search" },
              { id: "charts" as ViewMode, label: "Charts & Trending" },
            ]).map((t) => (
              <button key={t.id} onClick={() => setView(t.id)} style={{
                padding: "6px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600,
                border: "none", cursor: "pointer", transition: "all .15s",
                background: view === t.id ? "var(--bg-elevated)" : "transparent",
                color: view === t.id ? "var(--text-primary)" : "var(--text-secondary)",
                boxShadow: view === t.id ? "0 1px 4px rgba(0,0,0,.25)" : "none",
              }}>
                {t.label}
              </button>
            ))}
          </div>

          {/* ═══════════════════════ CONTROL ROOM ═══════════════════════ */}
          {view === "control-room" && (<>
          {/* ─── Stats bar ─── */}
          <div style={{
            display: "flex", gap: 12, marginBottom: 28,
          }}>
            {[
              { label: "Connected", value: providerCards.filter(p => normalizeProviderStatus(p.id) === "connected").length, color: "#10b981", glow: "rgba(16,185,129,.15)" },
              { label: "Expired", value: providerCards.filter(p => normalizeProviderStatus(p.id) === "expired").length, color: "#fbbf24", glow: "rgba(251,191,36,.15)" },
              { label: "Available", value: providerCards.filter(p => normalizeProviderStatus(p.id) === "not_connected").length, color: "rgba(148,163,184,.5)", glow: "rgba(148,163,184,.08)" },
            ].map((stat) => (
              <div key={stat.label} style={{
                flex: 1, padding: "20px", borderRadius: 16, background: stat.glow,
                border: `1px solid ${stat.color}22`, textAlign: "center",
              }}>
                <p style={{ fontSize: 32, fontWeight: 800, color: stat.color, lineHeight: 1, letterSpacing: "-0.02em" }}>{stat.value}</p>
                <p style={{ fontSize: 11, fontWeight: 600, color: stat.color, marginTop: 8, textTransform: "uppercase", letterSpacing: "0.08em", opacity: 0.7 }}>{stat.label}</p>
              </div>
            ))}
          </div>

          {/* ─── Provider cards grid ─── */}
          <section style={{ marginBottom: 28 }}>
            <SectionLabel icon={<IconSync />} text="Your Platforms" />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
              {providerCards.map((provider) => {
                const status = normalizeProviderStatus(provider.id);
                const busy = Boolean(providerLoading[provider.id]);
                const error = providerErrors[provider.id];
                const integration = integrations?.[provider.id] || {};
                const canConnect = status === "not_connected" && provider.connectSupported;
                const canReconnect = status === "expired" && provider.connectSupported;
                const canSync = status === "connected" || status === "expired";
                const borderColor = status === "connected" ? `${provider.logoBg}40` : status === "expired" ? "rgba(251,191,36,.25)" : "rgba(148,163,184,.08)";

                return (
                  <div key={provider.id} style={{
                    padding: "20px", borderRadius: 18,
                    background: "var(--bg-surface)",
                    border: `1px solid ${borderColor}`,
                    transition: "all .2s",
                    position: "relative", overflow: "hidden",
                  }}>
                    {/* Subtle brand glow */}
                    {status === "connected" && (
                      <div style={{
                        position: "absolute", top: -30, right: -30, width: 80, height: 80,
                        borderRadius: "50%", background: provider.logoBg, opacity: 0.06, filter: "blur(20px)",
                      }} />
                    )}

                    {/* Header row: logo + name + status */}
                    <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
                      <div style={{
                        width: 44, height: 44, borderRadius: 12, display: "flex",
                        alignItems: "center", justifyContent: "center",
                        fontSize: 16, fontWeight: 800, color: "#fff",
                        background: provider.logoBg, flexShrink: 0,
                        boxShadow: status === "connected" ? `0 4px 16px ${provider.logoBg}40` : "none",
                      }}>
                        {provider.logo}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontSize: 15, fontWeight: 700, color: "var(--text-primary)" }}>{provider.name}</p>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 2 }}>
                          <span style={{
                            width: 7, height: 7, borderRadius: "50%",
                            background: statusDotColor[status],
                            boxShadow: status === "connected" ? `0 0 8px ${statusDotColor[status]}` : "none",
                          }} />
                          <span style={{ fontSize: 12, color: statusDotColor[status], fontWeight: 600 }}>
                            {statusLabel(status)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Last sync */}
                    <p style={{ fontSize: 11, color: "var(--text-secondary)", marginBottom: 14 }}>
                      Last synced: {formatLastSync(integration?.last_sync_at)}
                    </p>

                    {/* Actions */}
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {provider.id === "apple_music" && (canConnect || canReconnect) ? (
                        <AppleMusicConnect
                          isConnected={(status as string) === "connected"}
                          onConnected={() => refreshProviderState()}
                        />
                      ) : (
                        <>
                          {canConnect && (
                            <button
                              onClick={() => connectProvider(provider.id)}
                              disabled={busy || connectingProvider === provider.id}
                              style={{
                                fontSize: 12, fontWeight: 700, padding: "8px 18px", borderRadius: 10,
                                border: "none", cursor: busy ? "not-allowed" : "pointer",
                                background: provider.logoBg, color: "#fff",
                                opacity: busy ? 0.5 : 1, transition: "all .15s",
                                boxShadow: `0 2px 10px ${provider.logoBg}40`,
                              }}
                            >
                              {connectingProvider === provider.id ? "Connecting..." : "Connect"}
                            </button>
                          )}
                          {canReconnect && (
                            <button
                              onClick={() => connectProvider(provider.id)}
                              disabled={busy || connectingProvider === provider.id}
                              style={{
                                fontSize: 12, fontWeight: 700, padding: "8px 18px", borderRadius: 10,
                                border: "none", cursor: busy ? "not-allowed" : "pointer",
                                background: "rgba(251,191,36,.2)", color: "#fbbf24",
                                opacity: busy ? 0.5 : 1, transition: "all .15s",
                              }}
                            >
                              {connectingProvider === provider.id ? "Reconnecting..." : "Reconnect"}
                            </button>
                          )}
                        </>
                      )}

                      {canSync && (
                        <button
                          onClick={() => syncProviderNow(provider.id)}
                          disabled={busy}
                          style={{
                            fontSize: 12, fontWeight: 700, padding: "8px 18px", borderRadius: 10,
                            border: "1px solid rgba(139,92,246,.2)", cursor: busy ? "not-allowed" : "pointer",
                            background: "rgba(139,92,246,.1)", color: "var(--accent-primary)",
                            opacity: busy ? 0.5 : 1, transition: "all .15s",
                          }}
                        >
                          {busy ? "Syncing..." : "⟳ Sync"}
                        </button>
                      )}

                      {(status === "connected" || status === "expired") && (
                        <button
                          disabled={!provider.disconnectSupported}
                          title={provider.disconnectSupported ? "" : "Coming soon"}
                          style={{
                            fontSize: 12, fontWeight: 600, padding: "8px 14px", borderRadius: 10,
                            border: "1px solid rgba(148,163,184,.08)", cursor: provider.disconnectSupported ? "pointer" : "not-allowed",
                            background: "transparent", color: "var(--text-secondary)",
                            opacity: provider.disconnectSupported ? 0.7 : 0.25, transition: "all .15s",
                          }}
                        >
                          Disconnect
                        </button>
                      )}
                    </div>

                    {error && (
                      <p style={{ marginTop: 10, fontSize: 12, color: "#f87171", background: "rgba(248,113,113,.08)", padding: "6px 10px", borderRadius: 8 }}>{error}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
          </>)}

          {/* ═══════════════════════ SEARCH MODE ═══════════════════════ */}
          {view === "search" && (
            <>
              <section style={{ marginBottom: 28 }}>
                <SectionLabel icon={<IconSearch />} text="Search" />

                {/* Platform filter pills */}
                <div className="mobile-scroll-tabs" style={{
                  display: "flex", alignItems: "center", gap: 6,
                  marginBottom: 14, overflowX: "auto", paddingBottom: 4,
                  scrollbarWidth: "none",
                }}>
                  {platformChips.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => c.clickable && setPlatform(c.id)}
                      style={{
                        flexShrink: 0, padding: "5px 12px", borderRadius: 20,
                        fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer",
                        whiteSpace: "nowrap", transition: "all .15s",
                        ...accentPill(platform === c.id),
                      }}
                    >
                      {c.label}
                    </button>
                  ))}

                  <span style={{ width: 1, height: 14, flexShrink: 0, margin: "0 4px", background: "var(--border-subtle)" }} />

                  {comingSoonChips.map((label) => (
                    <span key={label} style={{
                      flexShrink: 0, padding: "5px 12px", borderRadius: 20,
                      fontSize: 12, fontWeight: 600, whiteSpace: "nowrap",
                      color: "var(--text-secondary)", opacity: 0.4,
                    }}>
                      {label}
                      <span style={{
                        fontSize: 9, marginLeft: 4, padding: "1px 4px", borderRadius: 6,
                        background: "rgba(168,85,247,0.15)", color: "var(--accent-primary)", fontWeight: 700,
                      }}>Soon</span>
                    </span>
                  ))}
                </div>

                {/* Search input */}
                <form onSubmit={handleSearch} style={{ display: "flex", gap: 8 }}>
                  <div style={{ position: "relative", flex: 1 }} ref={searchBoxRef}>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => { setSearchQuery(e.target.value); setShowSuggestions(true); }}
                      onFocus={() => searchSuggestions.length > 0 && setShowSuggestions(true)}
                      placeholder="Search for a track or artist..."
                      style={{
                        width: "100%", height: 44, borderRadius: 14,
                        padding: "0 16px", fontSize: 14, outline: "none",
                        background: "var(--bg-surface)", color: "var(--text-primary)",
                        border: "1px solid rgba(148,163,184,.08)",
                      }}
                    />

                    {showSuggestions && searchSuggestions.length > 0 && (
                      <div style={{
                        position: "absolute", zIndex: 50, width: "100%", marginTop: 6,
                        borderRadius: 14, overflow: "hidden",
                        background: "var(--bg-elevated)", border: "1px solid rgba(148,163,184,.08)",
                      }}>
                        {searchSuggestions.map((s) => (
                          <button
                            type="button"
                            key={s.id}
                            onClick={() => { setSearchQuery(`${s.title} ${s.artist ? `by ${s.artist}` : ""}`.trim()); setShowSuggestions(false); setTimeout(() => handleSearch(), 0); }}
                            style={{
                              width: "100%", textAlign: "left", padding: "10px 14px",
                              background: "none", border: "none", cursor: "pointer",
                              borderBottom: "1px solid rgba(148,163,184,.06)",
                              color: "var(--text-primary)", transition: "background .12s",
                            }}
                            onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-surface)"; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                          >
                            <div style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.title}</div>
                            <div style={{ fontSize: 11, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.artist} · {s.platform}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button type="submit" disabled={loading} style={{
                    height: 44, padding: "0 20px", borderRadius: 14,
                    fontSize: 13, fontWeight: 600, border: "none", cursor: loading ? "not-allowed" : "pointer",
                    background: "var(--accent-primary)", color: "#fff",
                    opacity: loading ? 0.6 : 1, transition: "all .15s",
                    boxShadow: "0 4px 16px rgba(139,92,246,.3)",
                  }}>
                    {loading ? "Searching..." : "Search"}
                  </button>
                </form>

                <p style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 8, opacity: 0.6 }}>
                  Tip: try &quot;Feel Good Inc&quot; or &quot;Drake Headlines&quot;
                </p>
              </section>

              {/* Results */}
              <section>
                {loading ? (
                  <RowSkeleton rows={8} />
                ) : combinedResults.length > 0 ? (
                  <div style={{ borderRadius: 14, overflow: "hidden", background: "var(--bg-surface)" }}>
                    {combinedResults.map((r: any, i: number) => (
                      <div
                        key={r.id}
                        onClick={() => _searchAndPlay(r.title, r.artist, r.artwork)}
                        style={{
                          display: "flex", alignItems: "center", gap: 12,
                          padding: "10px 14px", cursor: "pointer",
                          borderBottom: i < combinedResults.length - 1 ? "1px solid rgba(148,163,184,.06)" : "none",
                          transition: "background .12s",
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-elevated)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                      >
                        {/* Artwork */}
                        <div style={{
                          width: 42, height: 42, borderRadius: 8, flexShrink: 0, overflow: "hidden",
                          background: r.artwork ? undefined : pal(i).bg,
                          display: "flex", alignItems: "center", justifyContent: "center",
                          color: pal(i).stroke,
                        }}>
                          {r.artwork ? (
                            <img src={r.artwork} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                          ) : (
                            <IconMic size={18} />
                          )}
                        </div>

                        {/* Text */}
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <p style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
                            {r.title}
                          </p>
                          <p style={{ fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
                            {r.artist}
                          </p>
                        </div>

                        {/* Platform badge */}
                        <span style={{
                          flexShrink: 0, fontSize: 10, fontWeight: 700, padding: "2px 8px",
                          borderRadius: 10, background: `${r.platformColor}18`, color: r.platformColor,
                          textTransform: "uppercase", letterSpacing: "0.04em",
                        }}>
                          {r.platform}
                        </span>

                        {/* Actions */}
                        {r.href && (
                          <a href={r.href} target="_blank" rel="noopener noreferrer" style={{
                            flexShrink: 0, fontSize: 12, fontWeight: 600, padding: "4px 10px",
                            borderRadius: 8, background: "transparent", color: "var(--text-secondary)",
                            textDecoration: "none", border: "1px solid rgba(148,163,184,.1)",
                            transition: "all .12s",
                          }}
                            onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-elevated)"; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                          >
                            Open
                          </a>
                        )}
                        <button
                          onClick={() => router.push(`/compare?mode=tracks&a=${encodeURIComponent(r.title)}&b=${encodeURIComponent(r.artist || "")}`)}
                          style={{
                            flexShrink: 0, fontSize: 12, fontWeight: 600, padding: "4px 10px",
                            borderRadius: 8, border: "none", cursor: "pointer",
                            background: "rgba(139,92,246,.15)", color: "var(--accent-primary)",
                            transition: "all .12s",
                          }}
                        >
                          Analyze
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  /* Empty state */
                  <div style={{ display: "flex", gap: 14 }}>
                    <div style={{
                      flex: 1, borderRadius: 14, padding: 24,
                      background: "var(--bg-surface)", border: "1px solid rgba(148,163,184,.06)",
                    }}>
                      <p style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>No results yet</p>
                      <p style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.4, marginBottom: 14 }}>
                        Search to compare matches across platforms.
                      </p>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {["Feel Good Inc", "Drake Headlines", "A$AP Rocky LVL"].map((q) => (
                          <button
                            key={q}
                            onClick={() => { setSearchQuery(q); setTimeout(() => handleSearch(), 0); }}
                            style={{
                              padding: "5px 14px", borderRadius: 20, fontSize: 12, fontWeight: 600,
                              border: "none", cursor: "pointer",
                              background: "rgba(139,92,246,.1)", color: "var(--accent-primary)",
                              transition: "all .15s",
                            }}
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div style={{
                      flex: 1, borderRadius: 14, padding: 24,
                      background: "var(--bg-surface)", border: "1px solid rgba(148,163,184,.06)",
                    }}>
                      <p style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>What you can do here</p>
                      <ul style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.8, listStyle: "none", padding: 0, margin: 0 }}>
                        <li>Cross-check track availability by platform</li>
                        <li>Open source links instantly</li>
                        <li>Send candidates to Compare for deeper analysis</li>
                      </ul>
                    </div>
                  </div>
                )}
              </section>
            </>
          )}

          {/* ═══════════════════════ CHARTS MODE ═══════════════════════ */}
          {view === "charts" && (
            <>
              {/* Chart source tabs */}
              <div style={{
                display: "flex", alignItems: "center", gap: 6,
                marginBottom: 16,
              }}>
                {([
                  { id: "deezer" as const, label: "Deezer", color: "#A855F7" },
                  { id: "billboard" as const, label: "Billboard", color: "#ef4444" },
                  { id: "youtube" as const, label: "YouTube", color: "#FF0000" },
                ] as const).map((src) => (
                  <button
                    key={src.id}
                    onClick={() => { setChartSource(src.id); setChartTracks([]); setChartArtists([]); }}
                    style={{
                      padding: "6px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600,
                      border: "none", cursor: "pointer", transition: "all .15s",
                      background: chartSource === src.id ? "var(--bg-elevated)" : "transparent",
                      color: chartSource === src.id ? src.color : "var(--text-secondary)",
                      borderBottom: chartSource === src.id ? `2px solid ${src.color}` : "2px solid transparent",
                    }}
                  >
                    {src.label}
                  </button>
                ))}
              </div>

              {/* Billboard chart selector */}
              {chartSource === "billboard" && (
                <div className="mobile-scroll-tabs" style={{
                  display: "flex", alignItems: "center", gap: 6,
                  marginBottom: 16, overflowX: "auto", paddingBottom: 4,
                  scrollbarWidth: "none",
                }}>
                  {(billboardCharts.length > 0 ? billboardCharts : [
                    { id: "hot-100", name: "Hot 100" },
                    { id: "billboard-200", name: "Billboard 200" },
                    { id: "billboard-global-200", name: "Global 200" },
                    { id: "hot-r-and-b-hip-hop-songs", name: "R&B/Hip-Hop" },
                    { id: "pop-songs", name: "Pop" },
                    { id: "rock-songs", name: "Rock" },
                    { id: "latin-songs", name: "Latin" },
                    { id: "artist-100", name: "Artist 100" },
                  ]).map((c: any) => (
                    <button
                      key={c.id}
                      onClick={() => { setBillboardChartName(c.id); loadBillboardChart(c.id); }}
                      style={{
                        flexShrink: 0, padding: "5px 12px", borderRadius: 20,
                        fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer",
                        whiteSpace: "nowrap", transition: "all .15s",
                        ...accentPill(billboardChartName === c.id),
                      }}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              )}

              {/* Genre filter pills (Deezer only) */}
              {chartSource === "deezer" && <div className="mobile-scroll-tabs" style={{
                display: "flex", alignItems: "center", gap: 6,
                marginBottom: 28, overflowX: "auto", paddingBottom: 4,
                scrollbarWidth: "none",
              }}>
                <button
                  onClick={() => loadGenreCharts(0)}
                  style={{
                    flexShrink: 0, padding: "5px 12px", borderRadius: 20,
                    fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer",
                    whiteSpace: "nowrap", transition: "all .15s",
                    ...accentPill(selectedGenre === 0),
                  }}
                >
                  All Genres
                </button>
                {genres.slice(0, 12).map((g: any) => (
                  <button
                    key={g.id}
                    onClick={() => loadGenreCharts(g.id)}
                    style={{
                      flexShrink: 0, padding: "5px 12px", borderRadius: 20,
                      fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer",
                      whiteSpace: "nowrap", transition: "all .15s",
                      ...accentPill(selectedGenre === g.id),
                    }}
                  >
                    {g.name}
                  </button>
                ))}
              </div>}

              <div style={{ display: "grid", gridTemplateColumns: chartSource === "deezer" ? "1fr 1fr" : "1fr", gap: 16 }}>
                {/* Top Tracks */}
                <section>
                  <SectionLabel icon={<IconTrophy />} text="Top Tracks" />

                  {loading ? <RowSkeleton rows={10} /> : chartTracks.length > 0 ? (
                    <div style={{ borderRadius: 14, overflow: "hidden", background: "var(--bg-surface)" }}>
                      {chartTracks.map((t: any, i: number) => {
                        const c = pal(i);
                        return (
                          <div
                            key={t.id}
                            onClick={() => _searchAndPlay(t.title, t.artist, t.artwork_url)}
                            style={{
                              display: "flex", alignItems: "center", gap: 12,
                              padding: "10px 14px", cursor: "pointer",
                              borderBottom: i < chartTracks.length - 1 ? "1px solid rgba(148,163,184,.06)" : "none",
                              transition: "background .12s",
                            }}
                            onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-elevated)"; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                          >
                            <span style={{
                              width: 22, textAlign: "right" as const, fontSize: 13, fontWeight: 700,
                              fontVariantNumeric: "tabular-nums", flexShrink: 0,
                              color: i < 3 ? "var(--accent-primary)" : "rgba(148,163,184,.35)",
                            }}>
                              {i + 1}
                            </span>
                            <div style={{
                              width: 42, height: 42, borderRadius: 8, flexShrink: 0, overflow: "hidden",
                              background: c.bg, display: "flex", alignItems: "center", justifyContent: "center",
                              color: c.stroke,
                            }}>
                              {t.artwork_url ? (
                                <img src={t.artwork_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                              ) : (
                                <IconMic size={18} />
                              )}
                            </div>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <p style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
                                {t.title}
                              </p>
                              <p style={{ fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
                                {t.artist}
                              </p>
                            </div>
                            <div style={{ flexShrink: 0, textAlign: "right", minWidth: 50 }}>
                              {t.weeks_on_chart && (
                                <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>{t.weeks_on_chart}w</span>
                              )}
                              {t.is_new && (
                                <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 6px", borderRadius: 6, background: "rgba(16,185,129,0.15)", color: "#10b981", marginLeft: 6 }}>NEW</span>
                              )}
                              {t.views && (
                                <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>{formatNumber(t.views)} views</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ padding: "40px 0", textAlign: "center", fontSize: 13, color: "var(--text-secondary)" }}>
                      No chart tracks available.
                    </div>
                  )}
                </section>

                {/* Top Artists (Deezer only) */}
                {chartSource === "deezer" && <section>
                  <SectionLabel icon={<IconTrending />} text="Top Artists" />

                  {loading ? <RowSkeleton rows={10} /> : chartArtists.length > 0 ? (
                    <div style={{ borderRadius: 14, overflow: "hidden", background: "var(--bg-surface)" }}>
                      {chartArtists.map((a: any, i: number) => {
                        const c = pal(i);
                        return (
                          <div
                            key={a.id}
                            onClick={() => _searchAndPlay(a.name || a.title || "", "", a.artwork_url || a.picture_medium)}
                            style={{
                              display: "flex", alignItems: "center", gap: 12,
                              padding: "10px 14px", cursor: "pointer",
                              borderBottom: i < chartArtists.length - 1 ? "1px solid rgba(148,163,184,.06)" : "none",
                              transition: "background .12s",
                            }}
                            onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-elevated)"; }}
                            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                          >
                            <span style={{
                              width: 22, textAlign: "right" as const, fontSize: 13, fontWeight: 700,
                              fontVariantNumeric: "tabular-nums", flexShrink: 0,
                              color: i < 3 ? "var(--accent-primary)" : "rgba(148,163,184,.35)",
                            }}>
                              {i + 1}
                            </span>
                            <div style={{
                              width: 42, height: 42, borderRadius: "50%", flexShrink: 0, overflow: "hidden",
                              background: c.bg, display: "flex", alignItems: "center", justifyContent: "center",
                              color: c.stroke,
                            }}>
                              {a.picture ? (
                                <img src={a.picture} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                              ) : (
                                <IconMic size={18} />
                              )}
                            </div>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <p style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
                                {a.name}
                              </p>
                              <p style={{ fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
                                {formatNumber(a.fans)} followers
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ padding: "40px 0", textAlign: "center", fontSize: 13, color: "var(--text-secondary)" }}>
                      No chart artists available.
                    </div>
                  )}
                </section>}
              </div>
            </>
          )}

        </main>
      </div>
    </>
  );
}
