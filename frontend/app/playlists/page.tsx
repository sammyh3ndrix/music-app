"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { playTrackGlobal } from "@/components/PlayableTrack";
import Nav from "@/components/Nav";
import { api } from "@/lib/api";

type LibraryTab = "playlists" | "likes" | "artists" | "albums" | "history" | "events";

export default function LibraryPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [tab, setTab] = useState<LibraryTab>("playlists");
  const [synced, setSynced] = useState<any[]>([]);
  const [local, setLocal] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selected, setSelected] = useState<any>(null);
  const [shareUrl, setShareUrl] = useState("");

  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [cover, setCover] = useState("");
  const [visibility, setVisibility] = useState<"private" | "unlisted" | "public">("private");
  const [showCreate, setShowCreate] = useState(false);
  const [likedTracks, setLikedTracks] = useState<any[]>([]);
  const [likedAlbums, setLikedAlbums] = useState<any[]>([]);
  const [integrationStatus, setIntegrationStatus] = useState<any>(null);
  const [recentTracks, setRecentTracks] = useState<any[]>([]);
  const [topArtists, setTopArtists] = useState<any[]>([]);
  const [eventQuery, setEventQuery] = useState("Drake");
  const [eventCity, setEventCity] = useState("New York");
  const [eventState, setEventState] = useState("NY");
  const [eventResults, setEventResults] = useState<any[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventsError, setEventsError] = useState("");
  const [eventInsightsLoading, setEventInsightsLoading] = useState(false);
  const [nearMeEvents, setNearMeEvents] = useState<any[]>([]);
  const [tasteMatchEvents, setTasteMatchEvents] = useState<any[]>([]);
  const [touringArtists, setTouringArtists] = useState<any[]>([]);
  const [similarityEvents, setSimilarityEvents] = useState<any[]>([]);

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
    try { const r: any = await api.topTracks("short_term", 10); setRecentTracks(r?.tracks || r?.items || r || []); } catch {}
    try { const a: any = await api.topArtists("medium_term", 12); setTopArtists(a?.artists || a?.items || a || []); } catch {}
  };

  const loadSelected = async (id: number) => { setSelectedId(id); setSelected(await api.getPlaylist(id)); };

  useEffect(() => {
    const t = (searchParams.get("tab") || "").toLowerCase();
    if (["playlists", "likes", "artists", "albums", "history", "events"].includes(t)) setTab(t as LibraryTab);
  }, [searchParams]);

  useEffect(() => {
    load(); reloadLikes();
    const onStorage = (e: StorageEvent) => { if (!e.key || e.key === "vault_pulse_likes_v1" || e.key === "vault_album_likes_v1") reloadLikes(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener("vault-likes-updated", reloadLikes as any);
    return () => { window.removeEventListener("storage", onStorage); window.removeEventListener("vault-likes-updated", reloadLikes as any); };
  }, []);

  useEffect(() => { if (selectedId) loadSelected(selectedId); }, [selectedId]);

  const createPlaylist = async () => {
    if (!name.trim()) return;
    const p = await api.createLocalPlaylist({ name, description: desc, cover_image: cover, is_public: visibility === "public", visibility, tracks: [] } as any);
    setName(""); setDesc(""); setCover(""); setShowCreate(false);
    await load(); setSelectedId(p.id);
  };

  const deletePlaylist = async () => {
    if (!selectedId) return;
    await api.deleteLocalPlaylist(selectedId);
    setSelectedId(null); setSelected(null); await load();
  };

  const doShare = async () => {
    if (!selectedId) return;
    const d = await api.sharePlaylist(selectedId);
    setShareUrl(`${window.location.origin}${d.share_url}`);
  };

  const dedupeEvents = (arr: any[]) => {
    const seen = new Set<string>();
    return arr.filter((e) => {
      const k = String(e?.id || `${e?.name || ""}-${e?.date || ""}-${e?.venue || ""}`);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  };

  const loadEvents = async () => {
    setEventsLoading(true); setEventsError("");
    try {
      const res: any = await api.ticketmasterEvents({ q: eventQuery, city: eventCity, stateCode: eventState, size: 24 });
      setEventResults(Array.isArray(res?.events) ? res.events : []);
      if (!res?.found && res?.error) setEventsError(res.error);
    } catch (e: any) { setEventsError(e?.message || "Failed"); setEventResults([]); }
    finally { setEventsLoading(false); }
  };

  const loadEventInsights = async () => {
    setEventInsightsLoading(true);
    try {
      const base = await api.ticketmasterEvents({ city: eventCity, stateCode: eventState, size: 12 });
      setNearMeEvents(Array.isArray(base?.events) ? base.events : []);

      const artistSeeds = Array.from(new Set(topArtists.map((a: any) => a?.name).filter(Boolean))).slice(0, 6);

      const tasteResponses = await Promise.all(
        artistSeeds.slice(0, 4).map((name) => api.ticketmasterEvents({ q: name, city: eventCity, stateCode: eventState, size: 8 }).catch(() => ({ events: [] })))
      );
      const tasteCombined = dedupeEvents(tasteResponses.flatMap((r: any) => r?.events || [])).slice(0, 12);
      setTasteMatchEvents(tasteCombined);

      const touring = await Promise.all(
        artistSeeds.slice(0, 5).map(async (name) => {
          const r: any = await api.artistConcerts(name).catch(() => ({ events: [] }));
          return { artist: name, count: Array.isArray(r?.events) ? r.events.length : 0, events: r?.events || [] };
        })
      );
      setTouringArtists(touring.filter((t) => t.count > 0).sort((a, b) => b.count - a.count));

      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      let explore: any[] = [];
      if (token) {
        const r = await fetch("/api/discover/explore-artists", { headers: { Authorization: `Bearer ${token}` } }).catch(() => null as any);
        const d = r && r.ok ? await r.json().catch(() => ({})) : {};
        explore = Array.isArray(d?.artists) ? d.artists : [];
      }
      const simResponses = await Promise.all(
        explore.slice(0, 4).map((a: any) => api.ticketmasterEvents({ q: a?.name, city: eventCity, stateCode: eventState, size: 6 }).catch(() => ({ events: [] })))
      );
      setSimilarityEvents(dedupeEvents(simResponses.flatMap((r: any) => r?.events || [])).slice(0, 10));
    } finally {
      setEventInsightsLoading(false);
    }
  };

  useEffect(() => {
    if (tab === "events") {
      loadEvents();
      loadEventInsights();
    }
  }, [tab, eventCity, eventState, topArtists.length]);

  const providers = [
    { name: "Spotify Playlists", icon: "https://upload.wikimedia.org/wikipedia/commons/8/84/Spotify_icon.svg", color: "#1DB954", connected: integrationStatus?.spotify?.connected, count: synced.length, label: "Playlist Synced" },
    { name: "YouTube Music Likes", icon: "", color: "#FF0000", connected: true, count: null, label: "Likes Imported" },
    { name: "SoundCloud Uploads", icon: "", color: "#FF5500", connected: integrationStatus?.soundcloud?.connected, count: null, label: "Tracks Imported" },
  ];

  const TABS: [LibraryTab, string][] = [["playlists", "Playlists"], ["likes", "Liked Songs"], ["artists", "Artists"], ["albums", "Albums"], ["history", "History"], ["events", "Events"]];

  return (
    <div className="min-h-screen relative" style={{ background: "#030108" }}>
      {/* ── Full-page nebula photo background ── */}
      <div className="fixed inset-0 -z-10">
        <img src="/bg/nebula2.jpg" alt="" className="absolute inset-0 w-full h-full object-cover" style={{ filter: "brightness(0.8) saturate(1.8) hue-rotate(30deg)", transform: "scale(1.15)", objectPosition: "center center" }} />
        {/* Mirrored copy for left side coverage */}
        <img src="/bg/nebula2.jpg" alt="" className="absolute inset-0 w-full h-full object-cover" style={{ filter: "brightness(0.6) saturate(1.5) hue-rotate(50deg)", transform: "scale(1.15) scaleX(-1)", objectPosition: "center center", opacity: 0.6, mixBlendMode: "screen" }} />
        {/* Gradient overlay — transparent at top to show nebula, darker toward bottom */}
        <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(5,2,16,0.1) 0%, rgba(5,2,16,0.35) 25%, rgba(5,2,16,0.55) 60%, rgba(5,2,16,0.7) 100%)" }} />
      </div>

      <Nav />

      {/* ── Hero header ── */}
      <div className="relative overflow-hidden">
        <div className="max-w-[1400px] mx-auto px-8 pt-6 pb-4">
          <h1 className="text-[36px] font-bold tracking-tight">Library</h1>
          <p className="text-[16px] mt-1" style={{ color: "rgba(255,255,255,0.45)" }}>Your Music Universe</p>
        </div>
      </div>

      {/* ── Tab bar ── */}
      <div className="max-w-[1400px] mx-auto px-8">
        <div className="flex gap-6 border-b" style={{ borderColor: "rgba(255,255,255,0.08)" }}>
          {TABS.map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)}
              className="pb-3 text-[15px] font-medium transition-all relative"
              style={{ color: tab === id ? "#c084fc" : "rgba(255,255,255,0.4)" }}>
              {label}
              {tab === id && <div className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full" style={{ background: "#a855f7" }} />}
            </button>
          ))}
        </div>
      </div>

      {/* ── Main content ── */}
      <div className="max-w-[1400px] mx-auto px-8 py-6">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">

          {/* ══════ LEFT COLUMN (8 cols) ══════ */}
          <div className="xl:col-span-8 space-y-8">

            {/* ── PLAYLISTS TAB ── */}
            {tab === "playlists" && (
              <>
                {/* Quick Access */}
                <div>
                  <h2 className="text-[18px] font-bold mb-4">Quick Access</h2>
                  <div className="flex gap-3 overflow-x-auto pb-2" style={{ scrollbarWidth: "none" }}>
                    {[
                      { label: "Liked Songs", sub: `${likedTracks.length} Tracks`, icon: (
                        <svg width="32" height="32" viewBox="0 0 24 24" fill="#c084fc"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                      ), action: () => setTab("likes") },
                      { label: "Recently Played", sub: `${recentTracks.length > 0 ? recentTracks.length + "+" : "0"} Tracks`, icon: (
                        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#a5b4fc" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                      ), action: () => {} },
                      { label: "Uploads", sub: "Your Tracks", icon: (
                        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#a5b4fc" strokeWidth="1.8" strokeLinecap="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                      ), action: () => {} },
                      { label: "Underground Finds", sub: "Hidden Gems", icon: (
                        <svg width="30" height="30" viewBox="0 0 24 24" fill="none"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2z" fill="none" stroke="#f97316" strokeWidth="1.8"/><path d="M8 14s1.5 2 4 2 4-2 4-2" stroke="#f97316" strokeWidth="1.8" strokeLinecap="round"/><path d="M9 9h.01M15 9h.01" stroke="#f97316" strokeWidth="2.5" strokeLinecap="round"/></svg>
                      ), action: () => router.push("/underground") },
                      { label: "Discover Again", sub: "Refresh ↻", icon: (
                        <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#c084fc" strokeWidth="1.8" strokeLinecap="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
                      ), action: () => router.push("/search") },
                    ].map((tile, i) => (
                      <button key={i} onClick={tile.action}
                        className="flex-shrink-0 w-[150px] rounded-2xl p-4 flex flex-col items-center gap-2 text-center transition-all hover:scale-[1.04] active:scale-[0.97]"
                        style={{ background: "rgba(139,92,246,0.06)", border: "1px solid rgba(139,92,246,0.15)" }}>
                        <div className="h-[40px] flex items-center justify-center">{tile.icon}</div>
                        <p className="text-[14px] font-semibold text-white leading-tight">{tile.label}</p>
                        <p className="text-[12px]" style={{ color: "rgba(255,255,255,0.4)" }}>{tile.sub}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Your Playlists */}
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-[18px] font-bold">Your Playlists</h2>
                    <button onClick={() => setShowCreate(!showCreate)}
                      className="px-3 py-1.5 rounded-lg text-[13px] font-medium"
                      style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>
                      New ↓
                    </button>
                  </div>

                  {showCreate && (
                    <div className="mb-4 rounded-2xl p-5 space-y-3" style={{ background: "rgba(10,6,20,0.55)", border: "1px solid rgba(139,92,246,0.12)", backdropFilter: "blur(12px)" }}>
                      <div className="grid grid-cols-2 gap-3">
                        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Playlist name"
                          className="rounded-xl px-4 py-2.5 text-[14px]" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "white" }} />
                        <input value={cover} onChange={(e) => setCover(e.target.value)} placeholder="Cover image URL"
                          className="rounded-xl px-4 py-2.5 text-[14px]" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "white" }} />
                      </div>
                      <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description"
                        className="w-full rounded-xl px-4 py-2.5 text-[14px]" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "white" }} />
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

                  <div className="flex gap-3 overflow-x-auto pb-2" style={{ scrollbarWidth: "none" }}>
                    {local.map((p) => (
                      <div key={p.id} onClick={() => setSelectedId(p.id)}
                        className="flex-shrink-0 w-[170px] rounded-2xl overflow-hidden cursor-pointer group transition-all hover:scale-[1.03]"
                        style={{ background: "rgba(255,255,255,0.03)", border: selectedId === p.id ? "1px solid rgba(139,92,246,0.5)" : "1px solid rgba(255,255,255,0.06)" }}>
                        <div className="w-[170px] h-[170px] relative overflow-hidden" style={{ background: "rgba(139,92,246,0.06)" }}>
                          {p.cover_image ? <img src={p.cover_image} alt="" className="w-full h-full object-cover" loading="lazy" /> :
                            <div className="w-full h-full flex items-center justify-center">
                              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="rgba(139,92,246,0.3)" strokeWidth="1.5"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
                            </div>}
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all" style={{ background: "rgba(0,0,0,0.45)" }}>
                            <div className="w-11 h-11 rounded-full flex items-center justify-center" style={{ background: "rgba(139,92,246,0.9)" }}>
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="white"><polygon points="8,4 20,12 8,20"/></svg>
                            </div>
                          </div>
                        </div>
                        <div className="px-3 py-2.5">
                          <p className="text-[14px] font-bold truncate">{p.name}</p>
                          <p className="text-[12px]" style={{ color: "rgba(255,255,255,0.35)" }}>{p.track_count || 0} · {p.visibility || "Private"}</p>
                        </div>
                      </div>
                    ))}
                    {/* Create Playlist card */}
                    <button onClick={() => setShowCreate(true)}
                      className="flex-shrink-0 w-[170px] h-[228px] rounded-2xl flex flex-col items-center justify-center gap-2 transition-all hover:scale-[1.03]"
                      style={{ border: "1px dashed rgba(139,92,246,0.25)", background: "rgba(139,92,246,0.03)" }}>
                      <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: "rgba(139,92,246,0.1)" }}>
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="rgba(139,92,246,0.5)" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                      </div>
                      <p className="text-[13px] font-semibold" style={{ color: "rgba(255,255,255,0.5)" }}>Create Playlist</p>
                    </button>
                  </div>
                </div>

                {/* Selected playlist detail */}
                {selected && (
                  <div className="rounded-2xl p-5" style={{ background: "rgba(10,6,20,0.55)", border: "1px solid rgba(139,92,246,0.12)", backdropFilter: "blur(12px)" }}>
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-[18px] font-bold">{selected.name}</h3>
                        <p className="text-[13px]" style={{ color: "rgba(255,255,255,0.4)" }}>{selected.items?.length || 0} tracks</p>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={doShare} className="px-3 py-1.5 rounded-lg text-[12px] font-semibold" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>Share</button>
                        <button onClick={deletePlaylist} className="px-3 py-1.5 rounded-lg text-[12px] font-semibold" style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)", color: "#fca5a5" }}>Delete</button>
                      </div>
                    </div>
                    {shareUrl && <input readOnly value={shareUrl} className="w-full mb-3 rounded-xl px-3 py-2 text-[12px]" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", color: "white" }} />}
                    <div className="space-y-1 max-h-[350px] overflow-y-auto pr-1" style={{ scrollbarWidth: "thin" }}>
                      {(selected.items || []).map((item: any, i: number) => (
                        <div key={item.id || i} onClick={() => playTrackGlobal(item.title || item.name, item.artist, item.artwork)}
                          className="flex items-center gap-3 px-3 py-2 rounded-xl cursor-pointer transition-all hover:bg-white/[0.04]">
                          <span className="text-[12px] font-mono w-5 text-right" style={{ color: "rgba(255,255,255,0.2)" }}>{i + 1}</span>
                          {item.artwork ? <img src={item.artwork} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" /> : <div className="w-10 h-10 rounded-lg" style={{ background: "rgba(255,255,255,0.04)" }} />}
                          <div className="min-w-0 flex-1">
                            <p className="text-[14px] font-semibold truncate">{item.title || item.name}</p>
                            <p className="text-[12px] truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{item.artist}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* AI Generated For You */}
                <div>
                  <h2 className="text-[18px] mb-4"><span className="font-bold">AI Generated</span> <span style={{ color: "rgba(255,255,255,0.5)" }}>For You</span></h2>
                  <div className="rounded-2xl overflow-hidden" style={{ background: "rgba(10,6,20,0.5)", border: "1px solid rgba(139,92,246,0.1)", backdropFilter: "blur(12px)" }}>
                    {[
                      { icon: "🛰️", label: "Based on Your Listening Graph", link: "/search?q=songs+for+me+based+on+my+taste" },
                      { icon: "📈", label: "Rising Underground Artists", link: "/underground" },
                      { icon: "🎵", label: "Artists Similar to Your Favorites", link: "/search?q=artists+similar+to+my+top+artists" },
                      { icon: "🔥", label: "New Rage Rap Discoveries", link: "/search?q=new+rage+rap+underground" },
                      { icon: "☁️", label: "Emerging SoundCloud Wave", link: "/search?q=emerging+soundcloud+wave+artists" },
                      { icon: "🌙", label: "Late Night Deep Cuts", link: "/search?q=late+night+deep+cuts+for+me" },
                    ].map((row, i) => (
                      <div key={i} onClick={() => router.push(row.link)}
                        className="flex items-center gap-4 px-5 py-3.5 cursor-pointer transition-all hover:bg-white/[0.03]"
                        style={{ borderBottom: i < 5 ? "1px solid rgba(255,255,255,0.04)" : "none" }}>
                        <span className="text-[18px] w-7 text-center">{row.icon}</span>
                        <p className="flex-1 text-[14px] font-medium">{row.label}</p>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="2" strokeLinecap="round"><polyline points="9,18 15,12 9,6"/></svg>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* ── LIKES TAB ── */}
            {tab === "likes" && (
              <div>
                <div className="flex items-center gap-4 mb-5">
                  <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ background: "linear-gradient(135deg, #7c3aed, #be185d)" }}>
                    <svg width="28" height="28" viewBox="0 0 24 24" fill="white"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                  </div>
                  <div>
                    <h2 className="text-[22px] font-bold">Pulse Crate</h2>
                    <p className="text-[14px]" style={{ color: "rgba(255,255,255,0.4)" }}>{likedTracks.length} liked songs</p>
                  </div>
                </div>
                {likedTracks.length === 0 ? (
                  <div className="rounded-2xl p-12 text-center" style={{ background: "rgba(10,6,20,0.5)", border: "1px solid rgba(139,92,246,0.1)", backdropFilter: "blur(12px)" }}>
                    <p className="text-[16px] text-white/50">No liked songs yet</p>
                    <p className="text-[13px] text-white/30 mt-1">Tap hearts on tracks to fill this up</p>
                  </div>
                ) : (
                  <div className="rounded-2xl overflow-hidden" style={{ background: "rgba(10,6,20,0.5)", border: "1px solid rgba(139,92,246,0.1)", backdropFilter: "blur(12px)" }}>
                    <div className="max-h-[65vh] overflow-y-auto" style={{ scrollbarWidth: "thin" }}>
                      {likedTracks.map((t: any, i: number) => (
                        <div key={`${t.id || t.spotify_id || i}`}
                          className="flex items-center gap-3 px-5 py-3 cursor-pointer transition-all hover:bg-white/[0.03]"
                          style={{ borderBottom: "1px solid rgba(255,255,255,0.03)" }}
                          onClick={() => playTrackGlobal(t.title || t.name, t.artist, t.artwork)}>
                          <span className="text-[12px] font-mono w-6 text-right" style={{ color: "rgba(255,255,255,0.2)" }}>{i + 1}</span>
                          {t.artwork ? <img src={t.artwork} className="w-11 h-11 rounded-lg object-cover" loading="lazy" /> :
                            <div className="w-11 h-11 rounded-lg" style={{ background: "rgba(255,255,255,0.05)" }} />}
                          <div className="min-w-0 flex-1">
                            <p className="text-[14px] font-semibold truncate">{t.title || t.name}</p>
                            <p className="text-[12px] truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{t.artist}</p>
                          </div>
                          <button onClick={(e) => {
                            e.stopPropagation();
                            const next = likedTracks.filter((x: any) => trackKey(x) !== trackKey(t));
                            setLikedTracks(next);
                            try { localStorage.setItem("vault_pulse_likes_v1", JSON.stringify(next)); } catch {}
                            emitLikesUpdated();
                          }} className="w-8 h-8 rounded-full flex items-center justify-center transition-all hover:bg-white/10" style={{ color: "#f472b6" }}>♥</button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── ALBUMS TAB ── */}
            {tab === "albums" && (
              <div>
                <h2 className="text-[20px] font-bold mb-4">Saved Albums</h2>
                {likedAlbums.length === 0 ? (
                  <div className="rounded-2xl p-12 text-center" style={{ background: "rgba(10,6,20,0.5)", border: "1px solid rgba(139,92,246,0.1)", backdropFilter: "blur(12px)" }}>
                    <p className="text-white/50">No saved albums yet</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {likedAlbums.map((a: any, i: number) => (
                      <div key={`${a.id || a.spotify_id || a.name || i}`} className="group rounded-2xl overflow-hidden transition-all hover:scale-[1.03]" style={{ background: "rgba(10,6,20,0.55)", border: "1px solid rgba(139,92,246,0.12)", backdropFilter: "blur(12px)" }}>
                        <div className="aspect-square relative overflow-hidden">
                          {a.artwork ? <img src={a.artwork} className="w-full h-full object-cover" loading="lazy" /> :
                            <div className="w-full h-full flex items-center justify-center" style={{ background: "rgba(139,92,246,0.06)" }}>💿</div>}
                          <button onClick={(e) => { e.stopPropagation(); const next = likedAlbums.filter((x: any) => albumKey(x) !== albumKey(a)); setLikedAlbums(next); try { localStorage.setItem("vault_album_likes_v1", JSON.stringify(next)); } catch {}; emitLikesUpdated(); }}
                            className="absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all" style={{ background: "rgba(0,0,0,0.6)", color: "#f472b6" }}>♥</button>
                        </div>
                        <div className="p-3">
                          <p className="text-[13px] font-bold truncate">{a.name}</p>
                          <p className="text-[11px] truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{a.artist}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ── EVENTS TAB ── */}
            {tab === "events" && (
              <div className="space-y-4">
                <div className="rounded-2xl p-5" style={{ background: "rgba(10,6,20,0.55)", border: "1px solid rgba(139,92,246,0.12)", backdropFilter: "blur(12px)" }}>
                  <h2 className="text-[18px] font-bold mb-1">Events Finder</h2>
                  <p className="text-[13px] mb-3" style={{ color: "rgba(255,255,255,0.5)" }}>Answers fast: who's near you, what matches your taste, who you like that's touring, and similar artists worth discovering.</p>
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="flex-1 min-w-[160px]">
                      <p className="text-[11px] font-semibold mb-1" style={{ color: "rgba(255,255,255,0.4)" }}>ARTIST / KEYWORD</p>
                      <input value={eventQuery} onChange={(e) => setEventQuery(e.target.value)} className="w-full rounded-xl px-4 py-2.5 text-[14px]" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "white" }} />
                    </div>
                    <div className="w-[140px]">
                      <p className="text-[11px] font-semibold mb-1" style={{ color: "rgba(255,255,255,0.4)" }}>CITY</p>
                      <input value={eventCity} onChange={(e) => setEventCity(e.target.value)} className="w-full rounded-xl px-4 py-2.5 text-[14px]" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "white" }} />
                    </div>
                    <div className="w-[70px]">
                      <p className="text-[11px] font-semibold mb-1" style={{ color: "rgba(255,255,255,0.4)" }}>STATE</p>
                      <input value={eventState} onChange={(e) => setEventState(e.target.value.toUpperCase())} maxLength={2} className="w-full rounded-xl px-4 py-2.5 text-[14px]" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "white" }} />
                    </div>
                    <button onClick={() => { loadEvents(); loadEventInsights(); }} className="px-5 py-2.5 rounded-xl text-[13px] font-bold" style={{ background: "linear-gradient(135deg, #7c3aed, #a855f7)", color: "white" }}>Refresh</button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                  {[
                    { label: "Who is coming near me", value: nearMeEvents.length, icon: "📍" },
                    { label: "Events that match my taste", value: tasteMatchEvents.length, icon: "🎯" },
                    { label: "Artists I like touring", value: touringArtists.length, icon: "🎤" },
                    { label: "Discover through similarity", value: similarityEvents.length, icon: "✨" },
                  ].map((m) => (
                    <div key={m.label} className="rounded-xl p-4" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(168,85,247,0.18)" }}>
                      <div className="text-xl mb-1">{m.icon}</div>
                      <p className="text-[22px] font-black">{m.value}</p>
                      <p className="text-[12px]" style={{ color: "rgba(255,255,255,0.55)" }}>{m.label}</p>
                    </div>
                  ))}
                </div>

                {eventInsightsLoading && <div className="text-white/60 text-center py-3">Building your event intelligence…</div>}

                {/* 1) Near me */}
                {!eventInsightsLoading && nearMeEvents.length > 0 && (
                  <div className="rounded-2xl p-4" style={{ background: "rgba(10,6,20,0.5)", border: "1px solid rgba(139,92,246,0.12)", backdropFilter: "blur(12px)" }}>
                    <h3 className="text-[15px] font-bold mb-3">📍 Who is coming near you</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {nearMeEvents.slice(0, 6).map((ev: any) => (
                        <a key={`near-${ev.id || ev.name}`} href={ev.url} target="_blank" rel="noreferrer" className="rounded-xl p-3 transition-all hover:scale-[1.01]" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                          <p className="text-[14px] font-bold line-clamp-1">{ev.name}</p>
                          <p className="text-[12px] text-white/60">{ev.date} {ev.time ? `· ${ev.time}` : ""}</p>
                          <p className="text-[12px] text-white/45">{ev.venue} · {ev.city}{ev.state ? `, ${ev.state}` : ""}</p>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* 2) Taste match */}
                {!eventInsightsLoading && tasteMatchEvents.length > 0 && (
                  <div className="rounded-2xl p-4" style={{ background: "rgba(10,6,20,0.5)", border: "1px solid rgba(139,92,246,0.12)", backdropFilter: "blur(12px)" }}>
                    <h3 className="text-[15px] font-bold mb-3">🎯 Which events match your taste</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {tasteMatchEvents.slice(0, 6).map((ev: any) => (
                        <a key={`taste-${ev.id || ev.name}`} href={ev.url} target="_blank" rel="noreferrer" className="rounded-xl p-3" style={{ background: "rgba(168,85,247,0.08)", border: "1px solid rgba(168,85,247,0.2)" }}>
                          <p className="text-[14px] font-bold line-clamp-1">{ev.name}</p>
                          <p className="text-[12px] text-white/60">{ev.date}</p>
                          <p className="text-[12px] text-white/45">{ev.venue}</p>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3) Artists you like touring */}
                {!eventInsightsLoading && touringArtists.length > 0 && (
                  <div className="rounded-2xl p-4" style={{ background: "rgba(10,6,20,0.5)", border: "1px solid rgba(139,92,246,0.12)", backdropFilter: "blur(12px)" }}>
                    <h3 className="text-[15px] font-bold mb-3">🎤 Which artists you like are touring</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {touringArtists.slice(0, 8).map((a: any) => (
                        <div key={`tour-${a.artist}`} className="rounded-xl px-3 py-2 flex items-center justify-between" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                          <span className="text-[13px] font-semibold truncate">{a.artist}</span>
                          <span className="text-[12px] font-bold px-2 py-0.5 rounded-full" style={{ background: "rgba(168,85,247,0.18)", color: "#d8b4fe" }}>{a.count} events</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 4) Similarity discovery */}
                {!eventInsightsLoading && similarityEvents.length > 0 && (
                  <div className="rounded-2xl p-4" style={{ background: "rgba(10,6,20,0.5)", border: "1px solid rgba(139,92,246,0.12)", backdropFilter: "blur(12px)" }}>
                    <h3 className="text-[15px] font-bold mb-3">✨ What shows you might discover through similarity</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {similarityEvents.slice(0, 6).map((ev: any) => (
                        <a key={`sim-${ev.id || ev.name}`} href={ev.url} target="_blank" rel="noreferrer" className="rounded-xl p-3" style={{ background: "rgba(251,191,36,0.06)", border: "1px solid rgba(251,191,36,0.2)" }}>
                          <p className="text-[14px] font-bold line-clamp-1">{ev.name}</p>
                          <p className="text-[12px] text-white/60">{ev.date}</p>
                          <p className="text-[12px] text-white/45">{ev.venue}</p>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {eventsError && <div className="text-[13px] text-red-400">{eventsError}</div>}
                {eventsLoading && <div className="text-white/60 text-center py-6">Searching events...</div>}
                {!eventsLoading && eventResults.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {eventResults.map((ev: any) => (
                      <a key={ev.id || `${ev.name}-${ev.date}`} href={ev.url} target="_blank" rel="noreferrer"
                        className="rounded-2xl overflow-hidden transition-all hover:scale-[1.02]" style={{ background: "rgba(10,6,20,0.55)", border: "1px solid rgba(139,92,246,0.12)", backdropFilter: "blur(12px)" }}>
                        {ev.image && <img src={ev.image} className="w-full h-40 object-cover" loading="lazy" />}
                        <div className="p-4">
                          <p className="text-[15px] font-bold line-clamp-2">{ev.name}</p>
                          <p className="text-[13px] mt-1" style={{ color: "rgba(255,255,255,0.5)" }}>{ev.date}{ev.time ? ` · ${ev.time}` : ""}</p>
                          <p className="text-[12px]" style={{ color: "rgba(255,255,255,0.35)" }}>{ev.venue} · {ev.city}{ev.state ? `, ${ev.state}` : ""}</p>
                        </div>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ── ARTISTS / HISTORY PLACEHOLDER ── */}
            {(tab === "artists" || tab === "history") && (
              <div className="rounded-2xl p-12 text-center" style={{ background: "rgba(10,6,20,0.5)", border: "1px solid rgba(139,92,246,0.1)", backdropFilter: "blur(12px)" }}>
                <p className="text-[16px] text-white/50">{tab === "artists" ? "Artists" : "History"} coming soon</p>
              </div>
            )}
          </div>

          {/* ══════ RIGHT SIDEBAR (4 cols) ══════ */}
          <aside className="xl:col-span-4 space-y-5">

            {/* Synced Libraries */}
            <div className="rounded-2xl p-5" style={{ background: "rgba(10,6,20,0.5)", border: "1px solid rgba(139,92,246,0.1)", backdropFilter: "blur(12px)" }}>
              <div className="flex items-center gap-2 mb-4">
                <h3 className="text-[16px] font-bold">Synced Libraries</h3>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              </div>
              <div className="space-y-2">
                {/* Spotify */}
                <div className="flex items-center gap-3 px-4 py-3 rounded-xl transition-all hover:bg-white/[0.03]" style={{ background: "rgba(10,6,20,0.45)", border: "1px solid rgba(139,92,246,0.08)", backdropFilter: "blur(8px)" }}>
                  <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: "#1DB954" }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>
                  </div>
                  <div className="flex-1">
                    <p className="text-[14px] font-semibold">Spotify Playlists</p>
                    <p className="text-[12px]" style={{ color: "rgba(255,255,255,0.4)" }}>{synced.length} Playlist Synced</p>
                  </div>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="2" strokeLinecap="round"><polyline points="9,18 15,12 9,6"/></svg>
                </div>

                {/* YouTube */}
                <div className="flex items-center gap-3 px-4 py-3 rounded-xl transition-all hover:bg-white/[0.03]" style={{ background: "rgba(10,6,20,0.45)", border: "1px solid rgba(139,92,246,0.08)", backdropFilter: "blur(8px)" }}>
                  <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: "#FF0000" }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="white"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>
                  </div>
                  <div className="flex-1">
                    <p className="text-[14px] font-semibold">YouTube Music Likes</p>
                    <p className="text-[12px]" style={{ color: "rgba(255,255,255,0.4)" }}>Connected</p>
                  </div>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="2" strokeLinecap="round"><polyline points="9,18 15,12 9,6"/></svg>
                </div>

                {/* SoundCloud */}
                <div className="flex items-center gap-3 px-4 py-3 rounded-xl transition-all hover:bg-white/[0.03]" style={{ background: "rgba(10,6,20,0.45)", border: "1px solid rgba(139,92,246,0.08)", backdropFilter: "blur(8px)" }}>
                  <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: "#FF5500" }}>
                    <svg width="20" height="14" viewBox="0 0 24 16" fill="white"><path d="M1.14 10.28c-.057 0-.1-.04-.114-.1L.57 7.61l.457-2.6c.014-.06.057-.1.114-.1.057 0 .1.04.114.1l.571 2.6-.571 2.57c-.014.06-.057.1-.114.1zm2.857.57c-.057 0-.1-.04-.114-.1L3.43 7.61l.457-3.71c.014-.06.057-.1.114-.1s.1.04.114.1l.514 3.71-.514 3.14c-.014.06-.057.1-.114.1zM6.857 11c-.057 0-.114-.04-.114-.114l-.457-3.28.457-4.86c0-.07.057-.114.114-.114.057 0 .114.043.114.114l.514 4.86-.514 3.28c0 .074-.057.114-.114.114zm2.857.14c-.07 0-.114-.043-.128-.114l-.4-3.42.4-5.28c.014-.07.057-.128.128-.128.07 0 .114.057.128.128l.457 5.28-.457 3.42c-.014.07-.057.114-.128.114zm2.857.07c-.07 0-.128-.057-.143-.128l-.37-3.47.37-5.47c.014-.086.07-.143.143-.143.07 0 .128.057.143.143l.4 5.47-.4 3.47c-.014.07-.07.128-.143.128zm2.857-.07c-.086 0-.143-.057-.157-.143l-.343-3.4.343-5.5c.014-.086.07-.157.157-.157.086 0 .143.07.157.157l.37 5.5-.37 3.4c-.014.086-.07.143-.157.143zm4.714-3.53c0 2.1-1.7 3.8-3.8 3.8H14.57c-.086 0-.157-.07-.157-.157V3.79c0-.07.043-.14.114-.157.47-.17.97-.257 1.5-.257 2.66 0 4.83 2.14 4.87 4.8.57-.24 1.2-.37 1.84-.37 2.63 0 4.77 2.14 4.77 4.77z"/></svg>
                  </div>
                  <div className="flex-1">
                    <p className="text-[14px] font-semibold">SoundCloud Uploads</p>
                    <p className="text-[12px]" style={{ color: "rgba(255,255,255,0.4)" }}>{integrationStatus?.soundcloud?.connected ? "Connected" : "Not connected"}</p>
                  </div>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="2" strokeLinecap="round"><polyline points="9,18 15,12 9,6"/></svg>
                </div>
              </div>
            </div>

            {/* Your Artist Activity */}
            <div className="rounded-2xl p-5" style={{ background: "rgba(10,6,20,0.5)", border: "1px solid rgba(139,92,246,0.1)", backdropFilter: "blur(12px)" }}>
              <div className="flex items-center gap-2 mb-3">
                <h3 className="text-[16px] font-bold">Your Artist Activity</h3>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="2" strokeLinecap="round"><polyline points="9,18 15,12 9,6"/></svg>
              </div>
              <div className="rounded-xl overflow-hidden" style={{ border: "1px solid rgba(255,255,255,0.05)" }}>
                {[
                  { label: "Your Uploads", link: "/search?q=my+uploads" },
                  { label: "Recently Released Tracks", link: "/search?q=recently+released" },
                  { label: "Track Stats", link: "/stats" },
                ].map((row, i) => (
                  <div key={i} onClick={() => router.push(row.link)}
                    className="flex items-center justify-between px-4 py-3 cursor-pointer transition-all hover:bg-white/[0.03]"
                    style={{ borderBottom: i < 2 ? "1px solid rgba(255,255,255,0.04)" : "none" }}>
                    <p className="text-[14px] font-medium">{row.label}</p>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="2" strokeLinecap="round"><polyline points="9,18 15,12 9,6"/></svg>
                  </div>
                ))}
              </div>
            </div>

            {/* Recently Played sidebar */}
            {recentTracks.length > 0 && (
              <div className="rounded-2xl p-5" style={{ background: "rgba(10,6,20,0.5)", border: "1px solid rgba(139,92,246,0.1)", backdropFilter: "blur(12px)" }}>
                <h3 className="text-[16px] font-bold mb-3">Recently Played</h3>
                <div className="space-y-1">
                  {recentTracks.slice(0, 6).map((t: any, i: number) => (
                    <div key={i} onClick={() => playTrackGlobal(t.name || t.title, t.artists?.map((a: any) => a.name).join(", ") || t.artist, t.album?.images?.[0]?.url || t.artwork)}
                      className="flex items-center gap-3 px-2 py-2 rounded-lg cursor-pointer transition-all hover:bg-white/[0.04]">
                      {(t.album?.images?.[0]?.url || t.artwork) ?
                        <img src={t.album?.images?.[0]?.url || t.artwork} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" /> :
                        <div className="w-10 h-10 rounded-lg" style={{ background: "rgba(255,255,255,0.04)" }} />}
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-semibold truncate">{t.name || t.title}</p>
                        <p className="text-[11px] truncate" style={{ color: "rgba(255,255,255,0.35)" }}>{t.artists?.map((a: any) => a.name).join(", ") || t.artist}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </aside>
        </div>
      </div>
    </div>
  );
}
