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
  local:      { bg: "rgba(139,92,246,0.08)", border: "rgba(139,92,246,0.35)", accent: "#a855f7", dim: "rgba(139,92,246,0.15)" },
  spotify:    { bg: "rgba(30,215,96,0.06)",  border: "rgba(30,215,96,0.3)",   accent: "#1DB954", dim: "rgba(30,215,96,0.12)" },
  soundcloud: { bg: "rgba(255,85,0,0.07)",   border: "rgba(255,85,0,0.4)",    accent: "#ff5500", dim: "rgba(255,85,0,0.12)" },
};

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
    const [s, l] = await Promise.all([api.spotifySyncedPlaylists().catch(() => ({ results: [] })), api.localPlaylists().catch(() => [])]);
    setSynced(s?.results || []);
    setLocal(l || []);
    try { setIntegrationStatus(await api.integrationsStatus()); } catch {}
    try { const a: any = await api.topArtists("medium_term", 12); setTopArtists(a?.artists || a?.items || a || []); } catch {}
    // Fetch Spotify tracks (top tracks + recently played, deduplicated)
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

  // Local playlists
  local.forEach((p) => {
    tiles.push({ id: `local-${p.id}`, label: p.name, sub: `${p.track_count || 0} tracks`, service: "local", category: "playlists", type: "playlist", artwork: p.cover_image, data: p });
  });

  // Spotify synced playlists
  synced.forEach((p) => {
    const count = p.track_count ?? p.tracks?.total ?? 0;
    tiles.push({ id: `spotify-${p.id || p.spotify_id}`, label: p.name, sub: `${count} tracks`, service: "spotify", category: "playlists", type: "playlist", artwork: p.image || p.images?.[0]?.url || p.cover_image, data: p });
  });

  // SC Playlists
  scPlaylists.forEach((p) => {
    const count = p.track_count || p.tracks?.length || 0;
    tiles.push({ id: `sc-pl-${p.id}`, label: p.title, sub: `${count} tracks`, service: "soundcloud", category: "playlists", type: "sc-playlist", artwork: p.artwork, data: p });
  });

  // Local albums
  likedAlbums.forEach((a, i) => {
    tiles.push({ id: `album-${a.id || a.spotify_id || i}`, label: a.name, sub: a.artist, service: "local", category: "albums", type: "album", artwork: a.artwork, data: a });
  });

  // SC Followers
  if (scConnected && scProfile?.followers > 0) {
    tiles.push({ id: "sc-followers", label: "Followers", sub: `${scProfile.followers.toLocaleString()} people`, service: "soundcloud", category: "people", type: "sc-followers",
      icon: <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ff5500" strokeWidth="1.8" strokeLinecap="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg> });
  }

  // SC Following
  if (scConnected && scProfile?.following > 0) {
    tiles.push({ id: "sc-following", label: "Following", sub: `${scProfile.following.toLocaleString()} people`, service: "soundcloud", category: "people", type: "sc-following",
      icon: <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ff5500" strokeWidth="1.8" strokeLinecap="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg> });
  }

  // Build individual song tiles (for "songs" and "all" views)
  type SongTile = { id: string; title: string; artist: string; artwork?: string; service: "local" | "spotify" | "soundcloud"; data: any };
  const songTiles: SongTile[] = [];

  // Local liked tracks as individual song tiles
  likedTracks.forEach((t, i) => {
    songTiles.push({ id: `liked-${t.id || t.spotify_id || i}`, title: t.title || t.name, artist: t.artist, artwork: t.artwork, service: "local", data: t });
  });

  // Spotify tracks as individual song tiles
  if (spotifyConnected) {
    spotifyTracks.forEach((t) => {
      songTiles.push({ id: `spotify-${t.spotify_id}`, title: t.title, artist: t.artist, artwork: t.artwork, service: "spotify", data: t });
    });
  }

  // SC liked tracks as individual song tiles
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

  const FILTERS: [ServiceFilter, string, string][] = [
    ["all", "All", "#fff"],
    ["local", "Local", "#a855f7"],
    ["spotify", "Spotify", "#1DB954"],
    ["soundcloud", "SoundCloud", "#ff5500"],
  ];

  return (
    <div className="min-h-screen text-white" style={{ background: "var(--bg, #060910)" }}>
      <Nav />

      <div className="flex" style={{ maxWidth: 1300, margin: "0 auto", padding: "2rem 1.5rem 6rem", gap: "2rem" }}>

        {/* Main content */}
        <div className="flex-1 min-w-0">
          {/* Header */}
          <div className="mb-5">
            <h1 className="text-2xl font-bold">Library</h1>
            <p className="text-sm mt-1" style={{ color: "var(--text-dim, rgba(255,255,255,0.4))" }}>Your music, all in one place</p>
          </div>

          {/* Category tabs + service filters */}
          <div className="flex items-center gap-4 mb-5 flex-wrap">
            {/* Category pills */}
            <div className="flex gap-1.5">
              {([
                ["all", "All"],
                ["playlists", "Playlists"],
                ["songs", "Songs"],
                ["albums", "Albums"],
                ["people", "People"],
              ] as [CategoryTab, string][]).map(([id, label]) => (
                <button key={id} onClick={() => { setCategory(id); setSongPage(0); }}
                  className="px-4 py-2 rounded-full text-[13px] font-semibold transition-all whitespace-nowrap"
                  style={{
                    background: category === id ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.03)",
                    border: `1px solid ${category === id ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.06)"}`,
                    color: category === id ? "#fff" : "rgba(255,255,255,0.4)",
                  }}>
                  {label}
                </button>
              ))}
            </div>

            {/* Service dot filters */}
            <div className="flex gap-1.5">
              {FILTERS.map(([id, label, color]) => (
                <button key={id} onClick={() => { setFilter(id); setSongPage(0); }}
                  className="w-8 h-8 rounded-full flex items-center justify-center transition-all"
                  title={label}
                  style={{
                    background: filter === id ? (id === "all" ? "rgba(255,255,255,0.15)" : `${color}30`) : "rgba(255,255,255,0.04)",
                    border: `2px solid ${filter === id ? (id === "all" ? "rgba(255,255,255,0.3)" : color) : "rgba(255,255,255,0.08)"}`,
                  }}>
                  {id === "all" ? (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={filter === id ? "#fff" : "rgba(255,255,255,0.3)"} strokeWidth="2.5" strokeLinecap="round"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>
                  ) : (
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: color }} />
                  )}
                </button>
              ))}
            </div>

            <button onClick={() => setShowCreate(!showCreate)}
              className="ml-auto px-3.5 py-1.5 rounded-full text-[12px] font-semibold transition-all hover:bg-white/[0.08]"
              style={{ background: "rgba(139,92,246,0.1)", border: "1px solid rgba(139,92,246,0.2)", color: "#c084fc" }}>
              + New Playlist
            </button>
          </div>

          {/* Create form */}
          {showCreate && (
            <div className="rounded-xl p-5 mb-5 space-y-3" style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}>
              <div className="grid grid-cols-2 gap-3">
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Playlist name"
                  className="rounded-xl px-4 py-2.5 text-[14px] outline-none" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "white" }} />
                <input value={cover} onChange={(e) => setCover(e.target.value)} placeholder="Cover image URL"
                  className="rounded-xl px-4 py-2.5 text-[14px] outline-none" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "white" }} />
              </div>
              <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description"
                className="w-full rounded-xl px-4 py-2.5 text-[14px] outline-none" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "white" }} />
              <div className="flex gap-2">
                {(["private", "unlisted", "public"] as const).map((v) => (
                  <button key={v} onClick={() => setVisibility(v)} className="px-3 py-1.5 rounded-lg text-[12px] font-semibold"
                    style={{ background: visibility === v ? "rgba(139,92,246,0.3)" : "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>{v}</button>
                ))}
                <button onClick={createPlaylist} className="ml-auto px-5 py-1.5 rounded-lg text-[13px] font-bold"
                  style={{ background: "linear-gradient(135deg, #7c3aed, #a855f7)", color: "white" }}>Create</button>
              </div>
            </div>
          )}

          {/* PLAYLISTS (on All or Playlists tab) */}
          {(category === "all" || category === "playlists") && (() => {
            const plTiles = filteredTiles.filter((t) => t.category === "playlists");
            if (plTiles.length === 0) return null;
            return (
              <div>
                {category === "all" && <h2 className="text-[15px] font-bold mb-3">Playlists</h2>}
                {category === "all" ? (
                  <Carousel items={plTiles} onOpen={openTile} />
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {plTiles.map((tile) => <CollectionTile key={tile.id} tile={tile} onOpen={openTile} scPlay={scPlay} />)}
                  </div>
                )}
              </div>
            );
          })()}

          {/* SONGS — album art tiles, clicking plays, paginated */}
          {(category === "all" || category === "songs") && filteredSongs.length > 0 && (() => {
            const totalPages = Math.ceil(filteredSongs.length / SONGS_PER_PAGE);
            const page = Math.min(songPage, totalPages - 1);
            const pageSongs = filteredSongs.slice(page * SONGS_PER_PAGE, (page + 1) * SONGS_PER_PAGE);
            return (
              <div>
                {category === "all" && <h2 className="text-[15px] font-bold mb-3 mt-6">Songs</h2>}
                <SongGrid songs={pageSongs} scNowPlaying={scNowPlaying} scPlay={scPlay} spotifyPlay={spotifyPlay} spotifyNowPlaying={spotifyNowPlaying} />
                {totalPages > 1 && (
                  <div className="flex items-center justify-center gap-3 mt-4">
                    <button onClick={() => setSongPage(Math.max(0, page - 1))} disabled={page === 0}
                      className="w-9 h-9 rounded-full flex items-center justify-center transition-all"
                      style={{ background: page === 0 ? "rgba(255,255,255,0.03)" : "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.1)", opacity: page === 0 ? 0.3 : 1 }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round"><polyline points="15,18 9,12 15,6"/></svg>
                    </button>
                    <span className="text-[13px] font-medium" style={{ color: "rgba(255,255,255,0.5)" }}>
                      {page + 1} / {totalPages}
                    </span>
                    <button onClick={() => setSongPage(Math.min(totalPages - 1, page + 1))} disabled={page >= totalPages - 1}
                      className="w-9 h-9 rounded-full flex items-center justify-center transition-all"
                      style={{ background: page >= totalPages - 1 ? "rgba(255,255,255,0.03)" : "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.1)", opacity: page >= totalPages - 1 ? 0.3 : 1 }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round"><polyline points="9,18 15,12 9,6"/></svg>
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {/* ALBUMS — horizontal scroll with arrows */}
          {(category === "all" || category === "albums") && (() => {
            const albumTiles = filteredTiles.filter((t) => t.category === "albums");
            if (albumTiles.length === 0) return null;
            return (
              <div>
                {category === "all" && <h2 className="text-[15px] font-bold mb-3 mt-6">Albums</h2>}
                <Carousel items={albumTiles} onOpen={openTile} />
              </div>
            );
          })()}

          {/* PEOPLE (followers/following) */}
          {(category === "all" || category === "people") && (() => {
            const peopleTiles = filteredTiles.filter((t) => t.category === "people");
            if (peopleTiles.length === 0) return null;
            return (
              <div>
                {category === "all" && <h2 className="text-[15px] font-bold mb-3 mt-6">People</h2>}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {peopleTiles.map((tile) => <CollectionTile key={tile.id} tile={tile} onOpen={openTile} scPlay={scPlay} />)}
                </div>
              </div>
            );
          })()}

          {/* Empty state */}
          {filteredTiles.length === 0 && filteredSongs.length === 0 && (
            <div className="rounded-xl p-12 text-center" style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}>
              <p className="text-[15px]" style={{ color: "rgba(255,255,255,0.4)" }}>
                {filter === "soundcloud" && !scConnected ? "Connect SoundCloud to see your music here" : "No items to show"}
              </p>
              {filter === "soundcloud" && !scConnected && (
                <button onClick={() => router.push("/profile?tab=apps")} className="mt-3 px-5 py-2 rounded-xl text-[13px] font-semibold" style={{ background: "#ff5500", color: "white" }}>
                  Connect SoundCloud
                </button>
              )}
            </div>
          )}

          {/* EXPANDED DETAIL PANEL */}
          {selectedTile && (
            <div className="mt-5 rounded-xl overflow-hidden" style={{ background: "rgba(255,255,255,0.02)", border: `1px solid ${SERVICE_COLORS[selectedTile.service].border}` }}>
              {/* Header */}
              <div className="flex items-center justify-between p-5 pb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ background: SERVICE_COLORS[selectedTile.service].dim }}>
                    {selectedTile.artwork ? <img src={selectedTile.artwork} alt="" className="w-full h-full rounded-lg object-cover" /> :
                      selectedTile.icon || <div className="w-4 h-4 rounded-full" style={{ background: SERVICE_COLORS[selectedTile.service].accent }} />}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[17px] font-bold truncate">{selectedTile.label}</h3>
                    <p className="text-[12px]" style={{ color: "rgba(255,255,255,0.4)" }}>{selectedTile.sub}</p>
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  {selectedTile.type === "playlist" && selectedTile.service === "local" && (
                    <>
                      <button onClick={doShare} className="px-3 py-1.5 rounded-lg text-[12px] font-semibold" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>Share</button>
                      <button onClick={deletePlaylist} className="px-3 py-1.5 rounded-lg text-[12px] font-semibold" style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)", color: "#fca5a5" }}>Delete</button>
                    </>
                  )}
                  <button onClick={closeTile} className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 transition-all">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                  </button>
                </div>
              </div>
              {shareUrl && <input readOnly value={shareUrl} className="mx-5 mb-3 w-[calc(100%-2.5rem)] rounded-xl px-3 py-2 text-[12px] outline-none" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", color: "white" }} />}

              {/* Content */}
              <div className="max-h-[400px] overflow-y-auto px-2 pb-3" style={{ scrollbarWidth: "thin" }}>
                {/* Local playlist items */}
                {selectedTile.type === "playlist" && selectedTile.service === "local" && selectedDetail?.items?.map((item: any, i: number) => (
                  <TrackRow key={item.id || i} track={item} index={i} />
                ))}

                {/* Local likes */}
                {selectedTile.type === "likes" && selectedTile.data?.map((t: any, i: number) => (
                  <div key={trackKey(t) + i}
                    className="flex items-center gap-3 px-3 py-2.5 mx-1 rounded-xl cursor-pointer transition-all hover:bg-white/[0.04]"
                    onClick={() => playTrackGlobal(t.title || t.name, t.artist, t.artwork)}>
                    <span className="text-[12px] font-mono w-5 text-right" style={{ color: "rgba(255,255,255,0.2)" }}>{i + 1}</span>
                    {t.artwork ? <img src={t.artwork} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" /> : <div className="w-10 h-10 rounded-lg" style={{ background: "rgba(255,255,255,0.04)" }} />}
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold truncate">{t.title || t.name}</p>
                      <p className="text-[11px] truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{t.artist}</p>
                    </div>
                  </div>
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
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-2">
                    {(selectedTile.type === "sc-followers" ? scFollowers : scFollowing).map((u) => (
                      <a key={u.id} href={u.permalink_url} target="_blank" rel="noopener noreferrer"
                        className="rounded-xl p-3 flex items-center gap-3 transition-all hover:bg-white/[0.04] hover:scale-[1.02]"
                        style={{ border: "2px solid rgba(255,85,0,0.3)", background: "rgba(255,85,0,0.03)" }}>
                        {u.avatar ? (
                          <img src={u.avatar} alt="" className="w-10 h-10 rounded-full object-cover shrink-0" loading="lazy" />
                        ) : (
                          <div className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center" style={{ background: "rgba(255,85,0,0.1)" }}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,85,0,0.4)" strokeWidth="1.8"><circle cx="12" cy="8" r="4"/><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/></svg>
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-[12px] font-semibold truncate">{u.full_name || u.username}</p>
                          <p className="text-[10px] truncate" style={{ color: "rgba(255,255,255,0.3)" }}>@{u.username}</p>
                        </div>
                      </a>
                    ))}
                    {(selectedTile.type === "sc-followers" ? scFollowers : scFollowing).length === 0 && (
                      <div className="col-span-full py-8 text-center">
                        <div className="w-6 h-6 border-2 border-t-transparent rounded-full animate-spin mx-auto mb-2" style={{ borderColor: "#ff550066", borderTopColor: "transparent" }} />
                        <p className="text-[12px]" style={{ color: "rgba(255,255,255,0.3)" }}>Loading...</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Spotify playlist (no detail loaded, just show info) */}
                {selectedTile.type === "playlist" && selectedTile.service === "spotify" && (
                  <div className="px-5 py-6 text-center">
                    <p className="text-[13px]" style={{ color: "rgba(255,255,255,0.4)" }}>Synced from Spotify · {selectedTile.sub}</p>
                  </div>
                )}

                {/* Album */}
                {selectedTile.type === "album" && (
                  <div className="flex items-center gap-4 px-5 py-4">
                    {selectedTile.artwork && <img src={selectedTile.artwork} alt="" className="w-20 h-20 rounded-xl object-cover" />}
                    <div>
                      <p className="text-[16px] font-bold">{selectedTile.label}</p>
                      <p className="text-[13px]" style={{ color: "rgba(255,255,255,0.4)" }}>{selectedTile.data?.artist}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT SIDEBAR - Synced Libraries */}
        <aside className="hidden xl:block w-[260px] shrink-0 space-y-4 pt-[4.5rem]">
          <div className="rounded-xl" style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}>
            <div className="p-4 pb-2">
              <h3 className="text-[14px] font-bold">Synced Libraries</h3>
            </div>
            <div className="p-2 pt-0 space-y-1">
              {[
                { name: "Spotify", color: "#1DB954", connected: spotifyConnected, sub: `${synced.length} playlists`,
                  icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="white"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>,
                  action: () => setFilter("spotify") },
                { name: "SoundCloud", color: "#FF5500", connected: scConnected, sub: scConnected ? `${scTracks.length} tracks` : "Not connected",
                  icon: <div className="w-3.5 h-3.5 rounded-full" style={{ background: "white" }} />,
                  action: scConnected ? () => setFilter("soundcloud") : () => router.push("/profile?tab=apps") },
                { name: "YouTube Music", color: "#FF0000", connected: false, sub: "Coming soon",
                  icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="white"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg> },
              ].map((p) => (
                <div key={p.name} onClick={p.action}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg transition-all ${p.action ? "cursor-pointer hover:bg-white/[0.03]" : ""}`}>
                  <div className="w-8 h-8 rounded-md flex items-center justify-center shrink-0" style={{ background: p.color }}>
                    {p.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[12px] font-semibold">{p.name}</p>
                    <p className="text-[10px]" style={{ color: p.connected ? p.color : "rgba(255,255,255,0.3)" }}>{p.sub}</p>
                  </div>
                  {p.connected && <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: p.color, boxShadow: `0 0 6px ${p.color}60` }} />}
                </div>
              ))}
            </div>
          </div>

          {/* SC Profile mini card */}
          {scProfile && (
            <div className="rounded-xl p-4" style={{ background: "rgba(255,85,0,0.04)", border: "1px solid rgba(255,85,0,0.12)" }}>
              <div className="flex items-center gap-3 mb-3">
                {scProfile.avatar ? (
                  <img src={scProfile.avatar} alt="" className="w-10 h-10 rounded-full object-cover" />
                ) : (
                  <div className="w-10 h-10 rounded-full" style={{ background: "rgba(255,85,0,0.15)" }} />
                )}
                <div className="min-w-0">
                  <p className="text-[13px] font-bold truncate">{scProfile.full_name || scProfile.username}</p>
                  <p className="text-[10px] truncate" style={{ color: "rgba(255,255,255,0.35)" }}>@{scProfile.username}</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  { n: scProfile.followers, label: "Followers" },
                  { n: scProfile.track_count, label: "Tracks" },
                  { n: scProfile.likes_count, label: "Likes" },
                ].map(({ n, label }) => (
                  <div key={label}>
                    <p className="text-[14px] font-bold" style={{ color: "#ff5500" }}>{typeof n === "number" ? n.toLocaleString() : "-"}</p>
                    <p className="text-[9px] uppercase tracking-wider" style={{ color: "rgba(255,255,255,0.3)" }}>{label}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick links */}
          <div className="rounded-xl" style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}>
            <div className="p-4 pb-2">
              <h3 className="text-[14px] font-bold">Quick Links</h3>
            </div>
            <div className="p-2 pt-0">
              {[
                { label: "Discover New Music", link: "/search" },
                { label: "Underground", link: "/underground" },
                { label: "Your Stats", link: "/stats" },
                { label: "For Artists", link: "/for-artists" },
              ].map((row) => (
                <div key={row.label} onClick={() => router.push(row.link)}
                  className="flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer transition-all hover:bg-white/[0.03]">
                  <p className="text-[12px] font-medium">{row.label}</p>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="2" strokeLinecap="round"><polyline points="9,18 15,12 9,6"/></svg>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

/* ─── Shared Components ─── */

function CollectionTile({ tile, onOpen, scPlay }: { tile: any; onOpen: (t: any) => void; scPlay?: (t: any) => void }) {
  const svc = SERVICE_COLORS[tile.service];
  const [coverIdx, setCoverIdx] = useState(0);

  // Gather cover images + matching track data: playlist cover first, then track artworks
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
    <div className="rounded-xl overflow-hidden text-left group transition-all hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
      style={{ background: "rgba(255,255,255,0.02)", border: `3px solid ${svc.border}` }}>
      <div className="aspect-square relative overflow-hidden flex items-center justify-center" style={{ background: svc.bg }}
        onClick={playCurrentTrack}>
        {current?.artwork ? (
          <img src={current.artwork} alt="" className="w-full h-full object-cover" loading="lazy" key={current.artwork} />
        ) : (
          <div className="flex items-center justify-center w-full h-full">
            {tile.icon || (
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke={svc.accent} strokeWidth="1.5" opacity="0.4">
                <path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>
              </svg>
            )}
          </div>
        )}
        {/* Cycle arrows */}
        {hasCycle && (
          <>
            <button onClick={(e) => { e.stopPropagation(); setCoverIdx((i) => (i - 1 + covers.length) % covers.length); }}
              className="absolute left-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all"
              style={{ background: "rgba(0,0,0,0.7)", backdropFilter: "blur(4px)" }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round"><polyline points="15,18 9,12 15,6"/></svg>
            </button>
            <button onClick={(e) => { e.stopPropagation(); setCoverIdx((i) => (i + 1) % covers.length); }}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all"
              style={{ background: "rgba(0,0,0,0.7)", backdropFilter: "blur(4px)" }}>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round"><polyline points="9,18 15,12 9,6"/></svg>
            </button>
            {/* Dots */}
            <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 flex gap-1 opacity-0 group-hover:opacity-100 transition-all">
              {covers.map((_, i) => (
                <div key={i} className="w-1.5 h-1.5 rounded-full" style={{ background: i === coverIdx % covers.length ? "#fff" : "rgba(255,255,255,0.35)" }} />
              ))}
            </div>
          </>
        )}
        {/* Play icon center */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all pointer-events-none" style={{ background: "rgba(0,0,0,0.25)" }}>
          <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: svc.accent, opacity: 0.9 }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="white"><polygon points="8,4 20,12 8,20"/></svg>
          </div>
        </div>
      </div>
      <div className="px-3 py-2.5" onClick={() => onOpen(tile)}>
        <p className="text-[13px] font-bold truncate">{tile.label}</p>
        <p className="text-[11px] truncate" style={{ color: "rgba(255,255,255,0.35)" }}>{tile.sub}</p>
      </div>
    </div>
  );
}

function SongGrid({ songs, scNowPlaying, scPlay, spotifyPlay, spotifyNowPlaying }: { songs: any[]; scNowPlaying: any; scPlay: (t: any) => void; spotifyPlay: (t: any) => void; spotifyNowPlaying: any }) {
  return (
    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5">
      {songs.map((song) => {
        const sc = SERVICE_COLORS[song.service];
        const isPlaying = song.service === "soundcloud" ? scNowPlaying?.id === song.data?.id : song.service === "spotify" && spotifyNowPlaying?.spotify_id === song.data?.spotify_id;
        return (
          <button key={song.id}
            onClick={() => {
              if (song.service === "soundcloud") scPlay(song.data);
              else if (song.service === "spotify" && song.data?.spotify_id) spotifyPlay({ spotify_id: song.data.spotify_id, title: song.title, artist: song.artist, artwork: song.artwork, spotify_url: song.data.spotify_url });
              else playTrackGlobal(song.title, song.artist, song.artwork);
            }}
            className="rounded-lg overflow-hidden text-left group transition-all hover:scale-[1.03] active:scale-[0.97]"
            style={{ border: `3px solid ${isPlaying ? sc.accent : sc.border}`, boxShadow: isPlaying ? `0 0 12px ${sc.accent}40` : "none" }}>
            <div className="aspect-square relative overflow-hidden" style={{ background: sc.bg }}>
              {song.artwork ? (
                <img src={song.artwork} alt="" className="w-full h-full object-cover" loading="lazy" />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke={sc.accent} strokeWidth="1.5" opacity="0.3">
                    <path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>
                  </svg>
                </div>
              )}
              <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all" style={{ background: "rgba(0,0,0,0.4)" }}>
                <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: sc.accent }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="white"><polygon points="8,4 20,12 8,20"/></svg>
                </div>
              </div>
              {isPlaying && (
                <div className="absolute bottom-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center" style={{ background: sc.accent }}>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="white"><polygon points="8,4 20,12 8,20"/></svg>
                </div>
              )}
            </div>
            <div className="px-2 py-1.5">
              <p className="text-[11px] font-semibold truncate">{song.title}</p>
              <p className="text-[10px] truncate" style={{ color: "rgba(255,255,255,0.35)" }}>{song.artist}</p>
            </div>
          </button>
        );
      })}
    </div>
  );
}

function Carousel({ items, onOpen }: { items: any[]; onOpen: (t: any) => void }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: dir * 300, behavior: "smooth" });
  };
  return (
    <div className="relative group/carousel">
      <button onClick={() => scroll(-1)}
        className="absolute -left-3 top-[calc(50%-20px)] z-10 w-10 h-10 rounded-full flex items-center justify-center opacity-0 group-hover/carousel:opacity-100 transition-all shadow-lg"
        style={{ background: "rgba(0,0,0,0.8)", border: "1px solid rgba(255,255,255,0.2)", backdropFilter: "blur(8px)" }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round"><polyline points="15,18 9,12 15,6"/></svg>
      </button>
      <button onClick={() => scroll(1)}
        className="absolute -right-3 top-[calc(50%-20px)] z-10 w-10 h-10 rounded-full flex items-center justify-center opacity-0 group-hover/carousel:opacity-100 transition-all shadow-lg"
        style={{ background: "rgba(0,0,0,0.8)", border: "1px solid rgba(255,255,255,0.2)", backdropFilter: "blur(8px)" }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round"><polyline points="9,18 15,12 9,6"/></svg>
      </button>
      <div ref={scrollRef} className="flex gap-3 overflow-x-auto pb-2 px-1" style={{ scrollbarWidth: "none", scrollSnapType: "x mandatory" }}>
        {items.map((tile) => {
          const sc = SERVICE_COLORS[tile.service];
          return (
            <button key={tile.id} onClick={() => onOpen(tile)}
              className="shrink-0 w-[170px] rounded-xl overflow-hidden text-left group transition-all hover:scale-[1.02]"
              style={{ background: "rgba(255,255,255,0.02)", border: `3px solid ${sc.border}`, scrollSnapAlign: "start" }}>
              <div className="aspect-square relative overflow-hidden" style={{ background: sc.bg }}>
                {tile.artwork ? (
                  <img src={tile.artwork} alt="" className="w-full h-full object-cover" loading="lazy" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    {tile.icon || (
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke={sc.accent} strokeWidth="1.5" opacity="0.4">
                        <path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>
                      </svg>
                    )}
                  </div>
                )}
                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all" style={{ background: "rgba(0,0,0,0.4)" }}>
                  <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: sc.accent }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="white"><polygon points="8,4 20,12 8,20"/></svg>
                  </div>
                </div>
              </div>
              <div className="px-3 py-2">
                <p className="text-[12px] font-bold truncate">{tile.label}</p>
                <p className="text-[10px] truncate" style={{ color: "rgba(255,255,255,0.35)" }}>{tile.sub}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TrackRow({ track, index }: { track: any; index: number }) {
  const t = track;
  return (
    <div onClick={() => playTrackGlobal(t.title || t.name, t.artist, t.artwork)}
      className="flex items-center gap-3 px-3 py-2.5 mx-1 rounded-xl cursor-pointer transition-all hover:bg-white/[0.04]">
      <span className="text-[12px] font-mono w-5 text-right" style={{ color: "rgba(255,255,255,0.2)" }}>{index + 1}</span>
      {t.artwork ? <img src={t.artwork} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" /> : <div className="w-10 h-10 rounded-lg" style={{ background: "rgba(255,255,255,0.04)" }} />}
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold truncate">{t.title || t.name}</p>
        <p className="text-[11px] truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{t.artist}</p>
      </div>
    </div>
  );
}

function SCTrackRow({ track, index, showStats, active, onPlay }: { track: any; index: number; showStats?: boolean; active?: boolean; onPlay?: (t: any) => void }) {
  const t = track;
  return (
    <div onClick={() => onPlay?.(t)}
      className="flex items-center gap-3 px-5 py-3 cursor-pointer transition-all hover:bg-white/[0.03]"
      style={{ borderBottom: "1px solid rgba(255,255,255,0.03)", background: active ? "rgba(255,85,0,0.06)" : undefined }}>
      <span className="text-[12px] font-mono w-6 text-right" style={{ color: active ? "#ff5500" : "rgba(255,255,255,0.2)" }}>{active ? "\u25B6" : index + 1}</span>
      {t.artwork ? <img src={t.artwork} alt="" className="w-11 h-11 rounded-lg object-cover" loading="lazy" /> :
        <div className="w-11 h-11 rounded-lg flex items-center justify-center" style={{ background: "rgba(255,85,0,0.06)" }}>
          <div className="w-4 h-4 rounded-full" style={{ background: "rgba(255,85,0,0.3)" }} />
        </div>}
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold truncate">{t.title}</p>
        <p className="text-[11px] truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{t.artist}</p>
      </div>
      {showStats && t.playback_count != null && (
        <div className="text-right shrink-0">
          <p className="text-[12px] font-medium" style={{ color: "#ff8833" }}>{t.playback_count?.toLocaleString()}</p>
          <p className="text-[10px]" style={{ color: "rgba(255,255,255,0.25)" }}>plays</p>
        </div>
      )}
      {t.duration_ms && (
        <span className="text-[11px] shrink-0" style={{ color: "rgba(255,255,255,0.25)" }}>
          {formatDuration(t.duration_ms)}
        </span>
      )}
    </div>
  );
}
