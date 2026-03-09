"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { playTrackGlobal } from "@/components/PlayableTrack";
import Nav from "@/components/Nav";
import { api } from "@/lib/api";
import { useSCPlayerStore, useSpotifyPlayerStore } from "@/lib/stores";

type ServiceFilter = "all" | "local" | "spotify" | "soundcloud";
type CategoryTab = "all" | "playlists" | "songs" | "albums" | "people";

const formatDuration = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
};

const SERVICE_COLORS: Record<string, { bg: string; border: string; accent: string; dim: string }> = {
  local:      { bg: "rgba(139,92,246,0.08)", border: "rgba(139,92,246,0.18)", accent: "#a855f7", dim: "rgba(139,92,246,0.15)" },
  spotify:    { bg: "rgba(30,215,96,0.06)",  border: "rgba(30,215,96,0.18)",  accent: "#1DB954", dim: "rgba(30,215,96,0.12)" },
  soundcloud: { bg: "rgba(255,85,0,0.07)",   border: "rgba(255,85,0,0.18)",   accent: "#ff5500", dim: "rgba(255,85,0,0.12)" },
};

/* ── Icons (stroke-based, consistent 24x24 viewBox) ── */

function IconMusic({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  );
}

function IconPlaylist({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="8" y1="6" x2="21" y2="6" />
      <line x1="8" y1="12" x2="21" y2="12" />
      <line x1="8" y1="18" x2="21" y2="18" />
      <line x1="3" y1="6" x2="3.01" y2="6" />
      <line x1="3" y1="12" x2="3.01" y2="12" />
      <line x1="3" y1="18" x2="3.01" y2="18" />
    </svg>
  );
}

function IconDisc({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function IconUsers({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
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

function IconPlus({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function IconChevron({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

function IconX({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function IconShare({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  );
}

function IconTrash({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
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

export default function LibraryPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [filter, setFilter] = useState<ServiceFilter>("all");
  const [category, setCategory] = useState<CategoryTab>("all");
  const [local, setLocal] = useState<any[]>([]);
  const [synced, setSynced] = useState<any[]>([]);
  const [selectedTile, setSelectedTile] = useState<any>(null);
  const [selectedDetail, setSelectedDetail] = useState<any>(null);
  const [shareUrl, setShareUrl] = useState("");

  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [cover, setCover] = useState("");
  const [visibility, setVisibility] = useState<"private" | "unlisted" | "public">("private");
  const [showCreate, setShowCreate] = useState(false);
  const [songPage, setSongPage] = useState(0);
  const SONGS_PER_PAGE = 12;
  const [likedTracks, setLikedTracks] = useState<any[]>([]);
  const [likedAlbums, setLikedAlbums] = useState<any[]>([]);
  const [integrationStatus, setIntegrationStatus] = useState<any>(null);
  const [topArtists, setTopArtists] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Spotify song state
  const [spotifyTracks, setSpotifyTracks] = useState<any[]>([]);

  // SoundCloud state
  const [scProfile, setScProfile] = useState<any>(null);
  const [scLikes, setScLikes] = useState<any[]>([]);
  const [scTracks, setScTracks] = useState<any[]>([]);
  const [scPlaylists, setScPlaylists] = useState<any[]>([]);
  const [scFollowers, setScFollowers] = useState<any[]>([]);
  const [scFollowing, setScFollowing] = useState<any[]>([]);
  const [scLoading, setScLoading] = useState(false);
  const scPlay = useSCPlayerStore((s) => s.play);
  const scNowPlaying = useSCPlayerStore((s) => s.track);
  const spotifyPlay = useSpotifyPlayerStore((s) => s.play);
  const spotifyNowPlaying = useSpotifyPlayerStore((s) => s.track);

  const trackKey = (t: any) => String(t?.id || t?.spotify_id || `${t?.title || t?.name || ""}::${t?.artist || ""}`);
  const albumKey = (a: any) => String(a?.spotify_id || a?.id || `${a?.name || ""}::${a?.artist || ""}`);
  const emitLikesUpdated = () => { try { window.dispatchEvent(new CustomEvent("vault-likes-updated")); } catch {} };

  const reloadLikes = () => {
    try {
      setLikedTracks(JSON.parse(localStorage.getItem("vault_pulse_likes_v1") || "[]"));
      setLikedAlbums(JSON.parse(localStorage.getItem("vault_album_likes_v1") || "[]"));
    } catch {}
  };

  const load = async () => {
    setLoading(true);
    try {
      const [s, l] = await Promise.all([api.spotifySyncedPlaylists().catch(() => ({ results: [] })), api.localPlaylists().catch(() => [])]);
      setSynced(s?.results || []);
      setLocal(l || []);
      try { setIntegrationStatus(await api.integrationsStatus()); } catch {}
      try { const a: any = await api.topArtists("medium_term", 12); setTopArtists(a?.artists || a?.items || a || []); } catch {}
      try {
        const [top, recent]: any[] = await Promise.all([
          api.topTracks("short_term", 50).catch(() => ({ tracks: [] })),
          api.recentlyPlayed(50).catch(() => ({ tracks: [] })),
        ]);
        const seen = new Set<string>();
        const combined: any[] = [];
        for (const t of [...(top?.tracks || []), ...(recent?.tracks || [])]) {
          if (!t?.spotify_id || seen.has(t.spotify_id)) continue;
          seen.add(t.spotify_id);
          combined.push(t);
        }
        setSpotifyTracks(combined);
      } catch {}
    } finally {
      setLoading(false);
    }
  };

  const loadSoundCloud = async () => {
    if (scLoading) return;
    setScLoading(true);
    try {
      const [profile, likes, tracks, playlists] = await Promise.all([
        api.soundcloudProfile().catch(() => null),
        api.soundcloudLikes().catch(() => ({ tracks: [] })),
        api.soundcloudTracks().catch(() => ({ tracks: [] })),
        api.soundcloudPlaylists().catch(() => ({ playlists: [] })),
      ]);
      setScProfile(profile);
      setScLikes(likes?.tracks || []);
      setScTracks(tracks?.tracks || []);
      setScPlaylists(playlists?.playlists || []);
    } catch {} finally { setScLoading(false); }
  };

  const loadScFollowers = async () => {
    if (scFollowers.length > 0) return;
    try { const d = await api.soundcloudFollowers(); setScFollowers(d?.followers || []); } catch {}
  };

  const loadScFollowing = async () => {
    if (scFollowing.length > 0) return;
    try { const d = await api.soundcloudFollowing(); setScFollowing(d?.following || []); } catch {}
  };

  useEffect(() => {
    load(); reloadLikes();
    const onStorage = (e: StorageEvent) => { if (!e.key || e.key === "vault_pulse_likes_v1" || e.key === "vault_album_likes_v1") reloadLikes(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener("vault-likes-updated", reloadLikes as any);
    return () => { window.removeEventListener("storage", onStorage); window.removeEventListener("vault-likes-updated", reloadLikes as any); };
  }, []);

  useEffect(() => {
    const scConn = integrationStatus?.soundcloud?.connected;
    if (scConn && scLikes.length === 0 && !scLoading) loadSoundCloud();
  }, [integrationStatus]);

  const scConnected = integrationStatus?.soundcloud?.connected;
  const spotifyConnected = integrationStatus?.spotify?.connected;

  // Build tile list (collections: playlists, albums, people)
  type Tile = { id: string; label: string; sub: string; service: "local" | "spotify" | "soundcloud"; category: CategoryTab; artwork?: string; icon?: React.ReactNode; type: string; data?: any };
  const tiles: Tile[] = [];

  local.forEach((p) => {
    tiles.push({ id: `local-${p.id}`, label: p.name, sub: `${p.track_count || 0} tracks`, service: "local", category: "playlists", type: "playlist", artwork: p.cover_image, data: p });
  });

  synced.forEach((p) => {
    const count = p.track_count ?? p.tracks?.total ?? 0;
    tiles.push({ id: `spotify-${p.id || p.spotify_id}`, label: p.name, sub: `${count} tracks`, service: "spotify", category: "playlists", type: "playlist", artwork: p.image || p.images?.[0]?.url || p.cover_image, data: p });
  });

  scPlaylists.forEach((p) => {
    const count = p.track_count || p.tracks?.length || 0;
    tiles.push({ id: `sc-pl-${p.id}`, label: p.title, sub: `${count} tracks`, service: "soundcloud", category: "playlists", type: "sc-playlist", artwork: p.artwork, data: p });
  });

  likedAlbums.forEach((a, i) => {
    tiles.push({ id: `album-${a.id || a.spotify_id || i}`, label: a.name, sub: a.artist, service: "local", category: "albums", type: "album", artwork: a.artwork, data: a });
  });

  if (scConnected && scProfile?.followers > 0) {
    tiles.push({ id: "sc-followers", label: "Followers", sub: `${scProfile.followers.toLocaleString()} people`, service: "soundcloud", category: "people", type: "sc-followers",
      icon: <IconUsers size={22} /> });
  }

  if (scConnected && scProfile?.following > 0) {
    tiles.push({ id: "sc-following", label: "Following", sub: `${scProfile.following.toLocaleString()} people`, service: "soundcloud", category: "people", type: "sc-following",
      icon: <IconUsers size={22} /> });
  }

  type SongTile = { id: string; title: string; artist: string; artwork?: string; service: "local" | "spotify" | "soundcloud"; data: any };
  const songTiles: SongTile[] = [];

  likedTracks.forEach((t, i) => {
    songTiles.push({ id: `liked-${t.id || t.spotify_id || i}`, title: t.title || t.name, artist: t.artist, artwork: t.artwork, service: "local", data: t });
  });

  if (spotifyConnected) {
    spotifyTracks.forEach((t) => {
      songTiles.push({ id: `spotify-${t.spotify_id}`, title: t.title, artist: t.artist, artwork: t.artwork, service: "spotify", data: t });
    });
  }

  if (scConnected) {
    scLikes.forEach((t) => {
      songTiles.push({ id: `sclike-${t.id}`, title: t.title, artist: t.artist, artwork: t.artwork, service: "soundcloud", data: t });
    });
    scTracks.forEach((t) => {
      songTiles.push({ id: `sctrack-${t.id}`, title: t.title, artist: t.artist, artwork: t.artwork, service: "soundcloud", data: t });
    });
  }

  const filteredSongs = songTiles.filter((s) => filter === "all" || s.service === filter);
  const filteredTiles = tiles.filter((t) =>
    (filter === "all" || t.service === filter) &&
    (category === "all" || t.category === category)
  );
  const showSongs = category === "songs" || category === "all";

  const openTile = async (tile: Tile) => {
    setShareUrl("");
    setSelectedTile(tile);
    if (tile.type === "playlist" && tile.service === "local" && tile.data?.id) {
      setSelectedDetail(await api.getPlaylist(tile.data.id));
    } else if (tile.type === "sc-followers") {
      await loadScFollowers();
      setSelectedDetail({ type: "sc-followers", items: scFollowers });
    } else if (tile.type === "sc-following") {
      await loadScFollowing();
      setSelectedDetail({ type: "sc-following", items: scFollowing });
    } else {
      setSelectedDetail(null);
    }
  };

  const closeTile = () => { setSelectedTile(null); setSelectedDetail(null); };

  const createPlaylist = async () => {
    if (!name.trim()) return;
    await api.createLocalPlaylist({ name, description: desc, cover_image: cover, is_public: visibility === "public", visibility, tracks: [] } as any);
    setName(""); setDesc(""); setCover(""); setShowCreate(false);
    await load();
  };

  const deletePlaylist = async () => {
    if (!selectedTile?.data?.id) return;
    await api.deleteLocalPlaylist(selectedTile.data.id);
    closeTile(); await load();
  };

  const doShare = async () => {
    if (!selectedTile?.data?.id) return;
    const d = await api.sharePlaylist(selectedTile.data.id);
    setShareUrl(`${window.location.origin}${d.share_url}`);
  };

  /* Shared pill style helpers */
  const pill = (active: boolean) => ({
    background: active ? "rgba(255,255,255,.1)" : "transparent",
    color: active ? "var(--text-primary)" : "var(--text-secondary)",
  });
  const accentPill = (active: boolean) => ({
    background: active ? "rgba(139,92,246,.18)" : "transparent",
    color: active ? "var(--accent-primary)" : "var(--text-secondary)",
  });

  const CATEGORIES: [CategoryTab, string][] = [
    ["all", "All"],
    ["playlists", "Playlists"],
    ["songs", "Songs"],
    ["albums", "Albums"],
    ["people", "People"],
  ];

  const FILTERS: [ServiceFilter, string, string][] = [
    ["all", "All", "var(--text-primary)"],
    ["local", "Local", "#a855f7"],
    ["spotify", "Spotify", "#1DB954"],
    ["soundcloud", "SoundCloud", "#ff5500"],
  ];

  return (
    <div style={{ minHeight: "100vh", minHeight: "100dvh", background: "var(--bg-primary)" } as React.CSSProperties}>
      <Nav />

      <main style={{ maxWidth: 880, margin: "0 auto", padding: "24px 16px 120px" }}>

        {/* ─── Header ─── */}
        <h1 style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em", marginBottom: 4 }}>
          Library
        </h1>
        <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 24, lineHeight: 1.4 }}>
          Your music, all in one place
        </p>

        {/* ─── Category tabs (segmented control) ─── */}
        <div style={{
          display: "inline-flex", borderRadius: 10, padding: 3,
          background: "var(--bg-surface)", marginBottom: 16,
        }}>
          {CATEGORIES.map(([id, label]) => (
            <button key={id} onClick={() => { setCategory(id); setSongPage(0); }} style={{
              padding: "6px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600,
              border: "none", cursor: "pointer", transition: "all .15s",
              background: category === id ? "var(--bg-elevated)" : "transparent",
              color: category === id ? "var(--text-primary)" : "var(--text-secondary)",
              boxShadow: category === id ? "0 1px 4px rgba(0,0,0,.25)" : "none",
              whiteSpace: "nowrap",
            }}>
              {label}
            </button>
          ))}
        </div>

        {/* ─── Filter bar ─── */}
        <div style={{
          display: "flex", alignItems: "center", gap: 6,
          marginBottom: 28, overflowX: "auto", paddingBottom: 4,
          scrollbarWidth: "none", WebkitOverflowScrolling: "touch",
        }}>
          {FILTERS.map(([id, label, color]) => (
            <button key={id} onClick={() => { setFilter(id); setSongPage(0); }} style={{
              flexShrink: 0, padding: "5px 12px", borderRadius: 20,
              fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer",
              whiteSpace: "nowrap", transition: "all .15s",
              ...(filter === id
                ? { background: id === "all" ? "rgba(255,255,255,.1)" : `${color}30`, color: id === "all" ? "var(--text-primary)" : color }
                : { background: "transparent", color: "var(--text-secondary)" }
              ),
            }}>
              {id !== "all" && (
                <span style={{
                  display: "inline-block", width: 8, height: 8, borderRadius: "50%",
                  background: color, marginRight: 6, verticalAlign: "middle",
                }} />
              )}
              {label}
            </button>
          ))}

          <span style={{ flex: 1, minWidth: 8 }} />

          <button onClick={() => setShowCreate(!showCreate)} style={{
            flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 4,
            padding: "5px 14px", borderRadius: 20,
            fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer",
            background: showCreate ? "rgba(139,92,246,.25)" : "rgba(139,92,246,.1)",
            color: "var(--accent-primary)", transition: "all .15s",
            whiteSpace: "nowrap",
          }}>
            <IconPlus size={12} />
            New Playlist
          </button>
        </div>

        {/* ─── Create playlist form ─── */}
        {showCreate && (
          <div style={{
            borderRadius: 14, padding: 16, marginBottom: 24,
            background: "var(--bg-surface)",
            border: "1px solid rgba(148,163,184,.06)",
          }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Playlist name"
                style={{
                  width: "100%", padding: "8px 14px", borderRadius: 10, fontSize: 13,
                  background: "var(--bg-elevated)", border: "1px solid rgba(148,163,184,.08)",
                  color: "var(--text-primary)", outline: "none",
                }} />
              <input value={cover} onChange={(e) => setCover(e.target.value)} placeholder="Cover image URL"
                style={{
                  width: "100%", padding: "8px 14px", borderRadius: 10, fontSize: 13,
                  background: "var(--bg-elevated)", border: "1px solid rgba(148,163,184,.08)",
                  color: "var(--text-primary)", outline: "none",
                }} />
            </div>
            <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description"
              style={{
                width: "100%", padding: "8px 14px", borderRadius: 10, fontSize: 13,
                background: "var(--bg-elevated)", border: "1px solid rgba(148,163,184,.08)",
                color: "var(--text-primary)", outline: "none", marginBottom: 10,
                boxSizing: "border-box",
              }} />
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              {(["private", "unlisted", "public"] as const).map((v) => (
                <button key={v} onClick={() => setVisibility(v)} style={{
                  padding: "6px 14px", borderRadius: 8, fontSize: 12, fontWeight: 600,
                  border: "none", cursor: "pointer", transition: "all .15s", textTransform: "capitalize",
                  ...accentPill(visibility === v),
                }}>
                  {v}
                </button>
              ))}
              <span style={{ flex: 1 }} />
              <button onClick={createPlaylist} style={{
                padding: "7px 20px", borderRadius: 8, fontSize: 13, fontWeight: 700,
                border: "none", cursor: "pointer",
                background: "var(--accent-primary)", color: "#fff",
              }}>
                Create
              </button>
            </div>
          </div>
        )}

        {/* ─── Loading skeleton ─── */}
        {loading && (
          <div className="animate-pulse">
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

        {!loading && (
          <>
            {/* ═══ PLAYLISTS ═══ */}
            {(category === "all" || category === "playlists") && (() => {
              const plTiles = filteredTiles.filter((t) => t.category === "playlists");
              if (plTiles.length === 0) return null;
              return (
                <section style={{ marginBottom: 32 }}>
                  {category === "all" && <SectionLabel icon={<IconPlaylist size={13} />} text="Playlists" />}
                  {category === "all" ? (
                    <HorizontalScroll>
                      {plTiles.map((tile) => <CollectionCard key={tile.id} tile={tile} onOpen={openTile} scPlay={scPlay} />)}
                    </HorizontalScroll>
                  ) : (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 16 }}>
                      {plTiles.map((tile) => <CollectionCard key={tile.id} tile={tile} onOpen={openTile} scPlay={scPlay} />)}
                    </div>
                  )}
                </section>
              );
            })()}

            {/* ═══ SONGS ═══ */}
            {(category === "all" || category === "songs") && filteredSongs.length > 0 && (() => {
              const totalPages = Math.ceil(filteredSongs.length / SONGS_PER_PAGE);
              const page = Math.min(songPage, totalPages - 1);
              const pageSongs = filteredSongs.slice(page * SONGS_PER_PAGE, (page + 1) * SONGS_PER_PAGE);
              return (
                <section style={{ marginBottom: 32 }}>
                  {category === "all" && <SectionLabel icon={<IconMusic size={13} />} text="Songs" />}
                  <SongGrid songs={pageSongs} scNowPlaying={scNowPlaying} scPlay={scPlay} spotifyPlay={spotifyPlay} spotifyNowPlaying={spotifyNowPlaying} />
                  {totalPages > 1 && (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, marginTop: 16 }}>
                      <button onClick={() => setSongPage(Math.max(0, page - 1))} disabled={page === 0}
                        style={{
                          width: 36, height: 36, borderRadius: "50%", border: "none", cursor: page === 0 ? "default" : "pointer",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          background: "var(--bg-surface)", color: "var(--text-secondary)",
                          opacity: page === 0 ? 0.3 : 1, transition: "all .15s",
                        }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="15,18 9,12 15,6"/></svg>
                      </button>
                      <span style={{ fontSize: 13, fontWeight: 500, color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>
                        {page + 1} / {totalPages}
                      </span>
                      <button onClick={() => setSongPage(Math.min(totalPages - 1, page + 1))} disabled={page >= totalPages - 1}
                        style={{
                          width: 36, height: 36, borderRadius: "50%", border: "none", cursor: page >= totalPages - 1 ? "default" : "pointer",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          background: "var(--bg-surface)", color: "var(--text-secondary)",
                          opacity: page >= totalPages - 1 ? 0.3 : 1, transition: "all .15s",
                        }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="9,18 15,12 9,6"/></svg>
                      </button>
                    </div>
                  )}
                </section>
              );
            })()}

            {/* ═══ ALBUMS ═══ */}
            {(category === "all" || category === "albums") && (() => {
              const albumTiles = filteredTiles.filter((t) => t.category === "albums");
              if (albumTiles.length === 0) return null;
              return (
                <section style={{ marginBottom: 32 }}>
                  {category === "all" && <SectionLabel icon={<IconDisc size={13} />} text="Albums" />}
                  {category === "all" ? (
                    <HorizontalScroll>
                      {albumTiles.map((tile) => <CollectionCard key={tile.id} tile={tile} onOpen={openTile} scPlay={scPlay} />)}
                    </HorizontalScroll>
                  ) : (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 16 }}>
                      {albumTiles.map((tile) => <CollectionCard key={tile.id} tile={tile} onOpen={openTile} scPlay={scPlay} />)}
                    </div>
                  )}
                </section>
              );
            })()}

            {/* ═══ PEOPLE ═══ */}
            {(category === "all" || category === "people") && (() => {
              const peopleTiles = filteredTiles.filter((t) => t.category === "people");
              if (peopleTiles.length === 0) return null;
              return (
                <section style={{ marginBottom: 32 }}>
                  {category === "all" && <SectionLabel icon={<IconUsers size={13} />} text="People" />}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 16 }}>
                    {peopleTiles.map((tile) => <CollectionCard key={tile.id} tile={tile} onOpen={openTile} scPlay={scPlay} />)}
                  </div>
                </section>
              );
            })()}

            {/* ═══ Synced Libraries row ═══ */}
            <section style={{ marginBottom: 32 }}>
              <SectionLabel icon={<svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" /><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" /></svg>} text="Synced Libraries" />
              <div style={{ borderRadius: 14, overflow: "hidden", background: "var(--bg-surface)" }}>
                {[
                  { name: "Spotify", color: "#1DB954", connected: spotifyConnected, sub: spotifyConnected ? `${synced.length} playlists` : "Not connected",
                    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="white"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>,
                    action: () => setFilter("spotify") },
                  { name: "SoundCloud", color: "#FF5500", connected: scConnected, sub: scConnected ? `${scTracks.length} tracks` : "Not connected",
                    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round"><path d="M3 18v-6m4 6v-8m4 8V4m4 14V8m4 10v-4"/></svg>,
                    action: scConnected ? () => setFilter("soundcloud") : () => router.push("/profile?tab=apps") },
                ].map((p, i, arr) => (
                  <button
                    key={p.name}
                    onClick={p.action}
                    style={{
                      width: "100%", display: "flex", alignItems: "center", gap: 12,
                      padding: "10px 14px", textAlign: "left" as const,
                      background: "none", border: "none",
                      borderBottom: i < arr.length - 1 ? "1px solid rgba(148,163,184,.06)" : "none",
                      cursor: "pointer", color: "var(--text-primary)", transition: "background .12s",
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-elevated)"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                  >
                    <div style={{
                      width: 36, height: 36, borderRadius: 8, flexShrink: 0,
                      background: p.color, display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                      {p.icon}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <p style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
                        {p.name}
                      </p>
                      <p style={{
                        fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3,
                        color: p.connected ? p.color : "var(--text-secondary)",
                      }}>
                        {p.sub}
                      </p>
                    </div>
                    {p.connected && (
                      <span style={{ width: 8, height: 8, borderRadius: "50%", flexShrink: 0, background: p.color, boxShadow: `0 0 8px ${p.color}60` }} />
                    )}
                    <span style={{ flexShrink: 0, color: "var(--text-secondary)", opacity: 0.4 }}>
                      <IconChevron size={14} />
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* ═══ Empty state ═══ */}
            {filteredTiles.length === 0 && filteredSongs.length === 0 && (
              <EmptyBlock
                icon={filter === "soundcloud" && !scConnected ? <IconMusic size={24} /> : <IconSearch size={24} />}
                title={filter === "soundcloud" && !scConnected ? "Connect SoundCloud" : "No items to show"}
                desc={filter === "soundcloud" && !scConnected ? "Connect your SoundCloud account to see your music here." : "Try adjusting your filters or add some music."}
                action={filter === "soundcloud" && !scConnected ? (
                  <button onClick={() => router.push("/profile?tab=apps")} style={{
                    fontSize: 13, fontWeight: 600, padding: "8px 20px", borderRadius: 8,
                    background: "#ff5500", color: "#fff", border: "none", cursor: "pointer",
                  }}>
                    Connect SoundCloud
                  </button>
                ) : undefined}
              />
            )}
          </>
        )}

        {/* ═══ DETAIL PANEL (selected tile) ═══ */}
        {selectedTile && (
          <div style={{
            position: "fixed", inset: 0, zIndex: 50,
            display: "flex", alignItems: "flex-end", justifyContent: "center",
          }}>
            {/* Backdrop */}
            <div onClick={closeTile} style={{
              position: "absolute", inset: 0,
              background: "rgba(0,0,0,.6)", backdropFilter: "blur(4px)",
            }} />
            {/* Panel */}
            <div style={{
              position: "relative", width: "100%", maxWidth: 880,
              maxHeight: "80vh", borderRadius: "16px 16px 0 0",
              background: "var(--bg-primary)", border: "1px solid rgba(148,163,184,.1)",
              borderBottom: "none", overflow: "hidden",
              display: "flex", flexDirection: "column",
            }}>
              {/* Header */}
              <div style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                padding: "16px 20px", borderBottom: "1px solid rgba(148,163,184,.06)",
                flexShrink: 0,
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0, flex: 1 }}>
                  <div style={{
                    width: 44, height: 44, borderRadius: 10, flexShrink: 0, overflow: "hidden",
                    background: SERVICE_COLORS[selectedTile.service].bg,
                    color: SERVICE_COLORS[selectedTile.service].accent,
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    {selectedTile.artwork ? (
                      <img src={selectedTile.artwork} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : selectedTile.icon || <IconMusic size={20} />}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 15, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {selectedTile.label}
                    </p>
                    <p style={{ fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {selectedTile.sub}
                    </p>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                  {selectedTile.type === "playlist" && selectedTile.service === "local" && (
                    <>
                      <button onClick={doShare} style={{
                        width: 36, height: 36, borderRadius: 8, border: "none", cursor: "pointer",
                        background: "var(--bg-surface)", color: "var(--text-secondary)",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        transition: "all .15s",
                      }}>
                        <IconShare />
                      </button>
                      <button onClick={deletePlaylist} style={{
                        width: 36, height: 36, borderRadius: 8, border: "none", cursor: "pointer",
                        background: "rgba(239,68,68,.1)", color: "#f87171",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        transition: "all .15s",
                      }}>
                        <IconTrash />
                      </button>
                    </>
                  )}
                  <button onClick={closeTile} style={{
                    width: 36, height: 36, borderRadius: 8, border: "none", cursor: "pointer",
                    background: "var(--bg-surface)", color: "var(--text-secondary)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    transition: "all .15s",
                  }}>
                    <IconX />
                  </button>
                </div>
              </div>

              {shareUrl && (
                <div style={{ padding: "0 20px 12px" }}>
                  <input readOnly value={shareUrl} style={{
                    width: "100%", padding: "8px 14px", borderRadius: 10, fontSize: 12,
                    background: "var(--bg-surface)", border: "1px solid rgba(148,163,184,.08)",
                    color: "var(--text-primary)", outline: "none", boxSizing: "border-box",
                  }} />
                </div>
              )}

              {/* Content */}
              <div style={{ overflowY: "auto", flex: 1, padding: "4px 0 20px" }}>
                {/* Local playlist items */}
                {selectedTile.type === "playlist" && selectedTile.service === "local" && selectedDetail?.items?.map((item: any, i: number) => (
                  <TrackRow key={item.id || i} track={item} index={i} />
                ))}

                {/* Local likes */}
                {selectedTile.type === "likes" && selectedTile.data?.map((t: any, i: number) => (
                  <TrackRow key={trackKey(t) + i} track={t} index={i} />
                ))}

                {/* SC likes / tracks */}
                {(selectedTile.type === "sc-likes" || selectedTile.type === "sc-tracks") && selectedTile.data?.map((t: any, i: number) => (
                  <SCTrackRow key={t.id || i} track={t} index={i} showStats={selectedTile.type === "sc-tracks"} active={scNowPlaying?.id === t.id} onPlay={scPlay} />
                ))}

                {/* SC playlist tracks */}
                {selectedTile.type === "sc-playlist" && selectedTile.data?.tracks?.map((t: any, i: number) => (
                  <SCTrackRow key={t.id || i} track={t} index={i} active={scNowPlaying?.id === t.id} onPlay={scPlay} />
                ))}

                {/* SC followers / following */}
                {(selectedTile.type === "sc-followers" || selectedTile.type === "sc-following") && (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 8, padding: "0 16px" }}>
                    {(selectedTile.type === "sc-followers" ? scFollowers : scFollowing).map((u) => (
                      <a key={u.id} href={u.permalink_url} target="_blank" rel="noopener noreferrer"
                        style={{
                          display: "flex", alignItems: "center", gap: 10, padding: 10,
                          borderRadius: 12, background: "var(--bg-surface)",
                          textDecoration: "none", color: "var(--text-primary)",
                          transition: "background .12s",
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-elevated)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = "var(--bg-surface)"; }}
                      >
                        {u.avatar ? (
                          <img src={u.avatar} alt="" style={{ width: 36, height: 36, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} loading="lazy" />
                        ) : (
                          <div style={{ width: 36, height: 36, borderRadius: "50%", flexShrink: 0, background: "rgba(255,85,0,.1)", display: "flex", alignItems: "center", justifyContent: "center", color: "#ff5500" }}>
                            <IconUsers size={16} />
                          </div>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <p style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {u.full_name || u.username}
                          </p>
                          <p style={{ fontSize: 11, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            @{u.username}
                          </p>
                        </div>
                      </a>
                    ))}
                    {(selectedTile.type === "sc-followers" ? scFollowers : scFollowing).length === 0 && (
                      <div style={{ gridColumn: "1 / -1", padding: "40px 0", textAlign: "center" }}>
                        <div className="animate-spin" style={{ width: 20, height: 20, border: "2px solid rgba(255,85,0,.2)", borderTopColor: "#ff5500", borderRadius: "50%", margin: "0 auto 8px" }} />
                        <p style={{ fontSize: 12, color: "var(--text-secondary)" }}>Loading...</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Spotify playlist info */}
                {selectedTile.type === "playlist" && selectedTile.service === "spotify" && (
                  <div style={{ padding: "40px 20px", textAlign: "center" }}>
                    <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>Synced from Spotify · {selectedTile.sub}</p>
                  </div>
                )}

                {/* Album detail */}
                {selectedTile.type === "album" && (
                  <div style={{ display: "flex", alignItems: "center", gap: 16, padding: "16px 20px" }}>
                    {selectedTile.artwork && (
                      <img src={selectedTile.artwork} alt="" style={{ width: 72, height: 72, borderRadius: 12, objectFit: "cover", flexShrink: 0 }} />
                    )}
                    <div style={{ minWidth: 0 }}>
                      <p style={{ fontSize: 16, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {selectedTile.label}
                      </p>
                      <p style={{ fontSize: 13, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {selectedTile.data?.artist}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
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

function HorizontalScroll({ children }: { children: React.ReactNode }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: dir * 300, behavior: "smooth" });
  };
  return (
    <div style={{ position: "relative" }}>
      <div ref={scrollRef} style={{
        display: "flex", gap: 14, overflowX: "auto", paddingBottom: 4,
        scrollbarWidth: "none", margin: "0 -16px", padding: "0 16px 4px",
        scrollSnapType: "x mandatory",
      }}>
        {(Array.isArray(children) ? children : [children]).map((child, i) => (
          <div key={i} style={{ flexShrink: 0, width: 160, scrollSnapAlign: "start" }}>
            {child}
          </div>
        ))}
      </div>
    </div>
  );
}

function CollectionCard({ tile, onOpen, scPlay }: { tile: any; onOpen: (t: any) => void; scPlay?: (t: any) => void }) {
  const svc = SERVICE_COLORS[tile.service];
  const [coverIdx, setCoverIdx] = useState(0);
  const [hovered, setHovered] = useState(false);

  const trackList = tile.data?.tracks || tile.data?.items || [];
  const covers: { artwork: string; track?: any }[] = [];
  if (tile.artwork) covers.push({ artwork: tile.artwork });
  for (const t of trackList) {
    const art = t?.artwork || t?.album?.images?.[0]?.url;
    if (art && !covers.some((c) => c.artwork === art)) covers.push({ artwork: art, track: t });
    if (covers.length >= 6) break;
  }
  const hasCycle = covers.length > 1;
  const current = covers[coverIdx % covers.length] || null;

  const playCurrentTrack = () => {
    const trk = current?.track;
    if (!trk) { onOpen(tile); return; }
    if (tile.service === "soundcloud" && scPlay) scPlay(trk);
    else playTrackGlobal(trk.title || trk.name, trk.artist || trk.artists?.map((a: any) => a.name).join(", "), trk.artwork || trk.album?.images?.[0]?.url);
  };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        borderRadius: 14, overflow: "hidden", textAlign: "left" as const,
        background: svc.bg, cursor: "pointer",
        transition: "transform .15s",
        transform: hovered ? "scale(1.02)" : "scale(1)",
      }}
    >
      <div
        onClick={playCurrentTrack}
        style={{
          width: "100%", aspectRatio: "1", position: "relative", overflow: "hidden",
          background: svc.bg, display: "flex", alignItems: "center", justifyContent: "center",
          color: svc.accent,
        }}
      >
        {current?.artwork ? (
          <img src={current.artwork} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" key={current.artwork} />
        ) : (
          tile.icon || <IconMusic size={32} />
        )}
        {/* Hover play overlay */}
        <div style={{
          position: "absolute", inset: 0,
          display: "flex", alignItems: "center", justifyContent: "center",
          background: "rgba(0,0,0,.4)", opacity: hovered ? 1 : 0,
          transition: "opacity .15s", pointerEvents: "none",
        }}>
          <div style={{
            width: 40, height: 40, borderRadius: "50%",
            background: svc.accent,
            display: "flex", alignItems: "center", justifyContent: "center",
            color: "#fff",
          }}>
            <IconPlay size={16} />
          </div>
        </div>
        {/* Cycle arrows */}
        {hasCycle && hovered && (
          <>
            <button onClick={(e) => { e.stopPropagation(); setCoverIdx((i) => (i - 1 + covers.length) % covers.length); }}
              style={{
                position: "absolute", left: 6, top: "50%", transform: "translateY(-50%)",
                width: 28, height: 28, borderRadius: "50%", border: "none", cursor: "pointer",
                background: "rgba(0,0,0,.7)", backdropFilter: "blur(4px)",
                display: "flex", alignItems: "center", justifyContent: "center", color: "#fff",
              }}>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="15,18 9,12 15,6"/></svg>
            </button>
            <button onClick={(e) => { e.stopPropagation(); setCoverIdx((i) => (i + 1) % covers.length); }}
              style={{
                position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)",
                width: 28, height: 28, borderRadius: "50%", border: "none", cursor: "pointer",
                background: "rgba(0,0,0,.7)", backdropFilter: "blur(4px)",
                display: "flex", alignItems: "center", justifyContent: "center", color: "#fff",
              }}>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="9,18 15,12 9,6"/></svg>
            </button>
          </>
        )}
      </div>
      <div onClick={() => onOpen(tile)} style={{ padding: "8px 10px" }}>
        <p style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {tile.label}
        </p>
        <p style={{ fontSize: 11, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {tile.sub}
        </p>
      </div>
    </div>
  );
}

function SongGrid({ songs, scNowPlaying, scPlay, spotifyPlay, spotifyNowPlaying }: { songs: any[]; scNowPlaying: any; scPlay: (t: any) => void; spotifyPlay: (t: any) => void; spotifyNowPlaying: any }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 14 }}>
      {songs.map((song) => {
        const sc = SERVICE_COLORS[song.service];
        const isPlaying = song.service === "soundcloud" ? scNowPlaying?.id === song.data?.id : song.service === "spotify" && spotifyNowPlaying?.spotify_id === song.data?.spotify_id;
        return (
          <SongCard key={song.id} song={song} sc={sc} isPlaying={isPlaying} scPlay={scPlay} spotifyPlay={spotifyPlay} />
        );
      })}
    </div>
  );
}

function SongCard({ song, sc, isPlaying, scPlay, spotifyPlay }: { song: any; sc: any; isPlaying: boolean; scPlay: (t: any) => void; spotifyPlay: (t: any) => void }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => {
        if (song.service === "soundcloud") scPlay(song.data);
        else if (song.service === "spotify" && song.data?.spotify_id) spotifyPlay({ spotify_id: song.data.spotify_id, title: song.title, artist: song.artist, artwork: song.artwork, spotify_url: song.data.spotify_url });
        else playTrackGlobal(song.title, song.artist, song.artwork);
      }}
      style={{
        borderRadius: 14, overflow: "hidden", textAlign: "left" as const,
        background: isPlaying ? sc.bg : "transparent",
        border: "none", cursor: "pointer", padding: 0,
        color: "var(--text-primary)",
        transition: "transform .15s",
        transform: hovered ? "scale(1.03)" : "scale(1)",
      }}
    >
      <div style={{
        width: "100%", aspectRatio: "1", position: "relative", overflow: "hidden",
        borderRadius: 14, background: sc.bg,
        display: "flex", alignItems: "center", justifyContent: "center",
        color: sc.accent,
      }}>
        {song.artwork ? (
          <img src={song.artwork} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" />
        ) : (
          <IconMusic size={24} />
        )}
        {/* Play overlay on hover */}
        <div style={{
          position: "absolute", inset: 0,
          display: "flex", alignItems: "center", justifyContent: "center",
          background: "rgba(0,0,0,.4)", opacity: hovered ? 1 : 0,
          transition: "opacity .15s",
        }}>
          <div style={{
            width: 36, height: 36, borderRadius: "50%",
            background: sc.accent, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff",
          }}>
            <IconPlay size={14} />
          </div>
        </div>
        {/* Now-playing indicator */}
        {isPlaying && (
          <div style={{
            position: "absolute", bottom: 6, right: 6,
            width: 22, height: 22, borderRadius: "50%",
            background: sc.accent, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff",
          }}>
            <IconPlay size={10} />
          </div>
        )}
      </div>
      <div style={{ padding: "6px 2px 2px" }}>
        <p style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {song.title}
        </p>
        <p style={{ fontSize: 11, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {song.artist}
        </p>
      </div>
    </button>
  );
}

function TrackRow({ track, index }: { track: any; index: number }) {
  const t = track;
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onClick={() => playTrackGlobal(t.title || t.name, t.artist, t.artwork)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex", alignItems: "center", gap: 12,
        padding: "8px 20px", cursor: "pointer",
        background: hovered ? "var(--bg-surface)" : "transparent",
        transition: "background .12s",
      }}
    >
      <span style={{ width: 22, textAlign: "right" as const, fontSize: 13, fontWeight: 500, flexShrink: 0, color: "rgba(148,163,184,.35)", fontVariantNumeric: "tabular-nums" }}>
        {index + 1}
      </span>
      {t.artwork ? (
        <img src={t.artwork} alt="" style={{ width: 40, height: 40, borderRadius: 8, objectFit: "cover", flexShrink: 0 }} loading="lazy" />
      ) : (
        <div style={{ width: 40, height: 40, borderRadius: 8, flexShrink: 0, background: "var(--bg-surface)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-secondary)" }}>
          <IconMusic size={16} />
        </div>
      )}
      <div style={{ minWidth: 0, flex: 1 }}>
        <p style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
          {t.title || t.name}
        </p>
        <p style={{ fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
          {t.artist}
        </p>
      </div>
    </div>
  );
}

function SCTrackRow({ track, index, showStats, active, onPlay }: { track: any; index: number; showStats?: boolean; active?: boolean; onPlay?: (t: any) => void }) {
  const t = track;
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onClick={() => onPlay?.(t)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex", alignItems: "center", gap: 12,
        padding: "8px 20px", cursor: "pointer",
        borderBottom: "1px solid rgba(148,163,184,.04)",
        background: active ? "rgba(255,85,0,.06)" : hovered ? "var(--bg-surface)" : "transparent",
        transition: "background .12s",
      }}
    >
      <span style={{ width: 22, textAlign: "right" as const, fontSize: 13, fontWeight: 500, flexShrink: 0, fontVariantNumeric: "tabular-nums", color: active ? "#ff5500" : "rgba(148,163,184,.35)" }}>
        {active ? "\u25B6" : index + 1}
      </span>
      {t.artwork ? (
        <img src={t.artwork} alt="" style={{ width: 42, height: 42, borderRadius: 8, objectFit: "cover", flexShrink: 0 }} loading="lazy" />
      ) : (
        <div style={{ width: 42, height: 42, borderRadius: 8, flexShrink: 0, background: "rgba(255,85,0,.06)", display: "flex", alignItems: "center", justifyContent: "center", color: "rgba(255,85,0,.3)" }}>
          <IconMusic size={18} />
        </div>
      )}
      <div style={{ minWidth: 0, flex: 1 }}>
        <p style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
          {t.title}
        </p>
        <p style={{ fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
          {t.artist}
        </p>
      </div>
      {showStats && t.playback_count != null && (
        <div style={{ textAlign: "right" as const, flexShrink: 0 }}>
          <p style={{ fontSize: 12, fontWeight: 500, color: "#ff8833" }}>{t.playback_count?.toLocaleString()}</p>
          <p style={{ fontSize: 10, color: "var(--text-secondary)" }}>plays</p>
        </div>
      )}
      {t.duration_ms && (
        <span style={{ fontSize: 11, flexShrink: 0, color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>
          {formatDuration(t.duration_ms)}
        </span>
      )}
    </div>
  );
}
