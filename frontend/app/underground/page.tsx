"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { playTrackGlobal } from "@/components/PlayableTrack";
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
import { useRouter } from "next/navigation";
import { useUndergroundStore } from "@/lib/undergroundStore";

type SortMode = "best" | "underground" | "similar" | "popular";
type DiscoveryMode = "tracks" | "artists" | "albums";

export default function UndergroundPage() {
  // Persisted state (survives navigation)
  const {
    mode, setMode: setStoreMode,
    seedTrack, setSeedTrack: setStoreSeedTrack,
    trackResults: storeTrackResults, setTrackResults: setStoreTrackResults,
    seedArtist, setSeedArtist: setStoreSeedArtist,
    artistResults, setArtistResults: setStoreArtistResults,
    seedAlbum, setSeedAlbum: setStoreSeedAlbum,
    albumResults, setAlbumResults: setStoreAlbumResults,
    albumPage, setAlbumPage,
    maxFollowers, setMaxFollowers: setStoreMaxFollowers,
    sortMode, setSortMode: setStoreSortMode,
    showReasons, setShowReasons: setStoreShowReasons,
    resetAll: storeResetAll,
  } = useUndergroundStore();

  // Wrappers that also use the names the rest of the code expects
  const setMode = setStoreMode;
  const setSeedTrack = setStoreSeedTrack;
  const results = storeTrackResults;
  const setResults = setStoreTrackResults;
  const setSeedArtist = setStoreSeedArtist;
  const setArtistResults = setStoreArtistResults;
  const setSeedAlbum = setStoreSeedAlbum;
  const setAlbumResults = setStoreAlbumResults;
  const setMaxFollowers = setStoreMaxFollowers;
  const setSortMode = setStoreSortMode;
  const setShowReasons = setStoreShowReasons;

  // Ephemeral UI state (OK to reset on navigation)
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [spotifyResults, setSpotifyResults] = useState<any[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searching, setSearching] = useState(false);
  const [showHow, setShowHow] = useState(false);
  const [loadingPill, setLoadingPill] = useState<string | null>(null);
  const [pillError, setPillError] = useState("");

  // Artist mode ephemeral
  const [artistSearch, setArtistSearch] = useState("");
  const [artistSuggestions, setArtistSuggestions] = useState<any[]>([]);
  const [showArtistDropdown, setShowArtistDropdown] = useState(false);
  const [searchingArtists, setSearchingArtists] = useState(false);

  // Album mode ephemeral
  const [albumSearch, setAlbumSearch] = useState("");
  const [albumSuggestions, setAlbumSuggestions] = useState<any[]>([]);
  const [showAlbumDropdown, setShowAlbumDropdown] = useState(false);
  const [searchingAlbums, setSearchingAlbums] = useState(false);

  const searchTimeout = useRef<any>(null);
  const artistSearchTimeout = useRef<any>(null);
  const albumSearchTimeout = useRef<any>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const artistDropdownRef = useRef<HTMLDivElement>(null);
  const albumDropdownRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  // Suggestion pills data
  const trackSuggestions = [
    { name: 'Nights', artist: 'Frank Ocean' },
    { name: 'Money Trees', artist: 'Kendrick Lamar' },
    { name: 'Best Part', artist: 'Daniel Caesar' },
    { name: 'Electric Feel', artist: 'MGMT' },
    { name: 'Redbone', artist: 'Childish Gambino' },
  ];
  const artistSuggestionsData = [
    { name: 'Frank Ocean' },
    { name: 'Tyler, The Creator' },
    { name: 'SZA' },
    { name: 'Mac Miller' },
    { name: 'Tame Impala' },
  ];
  const albumSuggestionsData = [
    { name: 'Blonde', artist: 'Frank Ocean' },
    { name: 'IGOR', artist: 'Tyler, The Creator' },
    { name: 'Malibu', artist: 'Anderson .Paak' },
    { name: 'Ctrl', artist: 'SZA' },
    { name: 'Swimming', artist: 'Mac Miller' },
    { name: 'Sonder Son', artist: 'Brent Faiyaz' },
  ];

  const pillStyle: React.CSSProperties = {
    display: "inline-flex", alignItems: "center", gap: 6,
    padding: "6px 14px", borderRadius: 20,
    background: "rgba(255,255,255,.06)",
    border: "1px solid rgba(255,255,255,.10)",
    color: "var(--text-secondary)", fontSize: 11, fontWeight: 500,
    whiteSpace: "nowrap", cursor: "pointer", flexShrink: 0,
    transition: "all 0.15s",
  };
  const shufflePillStyle: React.CSSProperties = {
    ...pillStyle,
    background: "rgba(139,92,246,.12)",
    border: "1px solid rgba(139,92,246,.25)",
    color: "#c084fc",
  };
  const [pillOffset, setPillOffset] = useState(0);
  // Reset carousel offset when switching tabs
  useEffect(() => { setPillOffset(0); }, [mode]);
  const PILLS_VISIBLE = 3;

  // Auto-rotate carousel
  const currentSuggestionsLen = mode === "tracks" ? trackSuggestions.length : mode === "artists" ? artistSuggestionsData.length : albumSuggestionsData.length;
  useEffect(() => {
    if (currentSuggestionsLen <= PILLS_VISIBLE) return;
    const interval = setInterval(() => {
      setPillOffset(o => (o + 1) % (currentSuggestionsLen - PILLS_VISIBLE + 1));
    }, 3000);
    return () => clearInterval(interval);
  }, [mode, currentSuggestionsLen]);

  const pillContainerStyle: React.CSSProperties = {
    display: "flex", overflowX: "auto", gap: 8, padding: "4px 0", margin: "12px 0",
    scrollbarWidth: "none",
  };
  const carouselWrapStyle: React.CSSProperties = {
    display: "flex", alignItems: "center", gap: 6, margin: "12px 0",
  };
  const carouselArrowStyle = (disabled: boolean): React.CSSProperties => ({
    width: 28, height: 28, borderRadius: "50%", border: "1px solid rgba(255,255,255,.12)",
    background: disabled ? "transparent" : "rgba(255,255,255,.06)",
    color: disabled ? "rgba(255,255,255,.15)" : "var(--text-secondary)",
    cursor: disabled ? "default" : "pointer", display: "flex", alignItems: "center", justifyContent: "center",
    fontSize: 14, fontWeight: 600, flexShrink: 0, transition: "all .15s",
  });
  const carouselTrackStyle: React.CSSProperties = {
    display: "flex", gap: 8, flex: 1, overflow: "hidden",
  };

  const handleTrackPill = async (suggestion: { name: string; artist: string }) => {
    const key = `track:${suggestion.name}`;
    setLoadingPill(key);
    setPillError("");
    try {
      const data = await api.spotifySearch(`${suggestion.name} ${suggestion.artist}`, "track", 1);
      const track = data?.tracks?.items?.[0];
      if (track) {
        const saved = await api.spotifyTrack(track.id);
        setSeedTrack(saved);
        setResults(null);
      } else {
        setPillError("No results found");
        setTimeout(() => setPillError(""), 2000);
      }
    } catch {
      setPillError("Failed to load suggestion");
      setTimeout(() => setPillError(""), 2000);
    } finally {
      setLoadingPill(null);
    }
  };

  const handleArtistPill = async (suggestion: { name: string }) => {
    const key = `artist:${suggestion.name}`;
    setLoadingPill(key);
    setPillError("");
    try {
      const d = await api.deezerSearch(suggestion.name, "artist", 1);
      const artist = d?.artists?.[0];
      if (artist) {
        selectSeedArtist(artist);
      } else {
        setPillError("No results found");
        setTimeout(() => setPillError(""), 2000);
      }
    } catch {
      setPillError("Failed to load suggestion");
      setTimeout(() => setPillError(""), 2000);
    } finally {
      setLoadingPill(null);
    }
  };

  const handleAlbumPill = async (suggestion: { name: string; artist: string }) => {
    const key = `album:${suggestion.name}`;
    setLoadingPill(key);
    setPillError("");
    try {
      const data = await api.spotifySearch(`${suggestion.name} ${suggestion.artist}`, "album", 1);
      const album = data?.albums?.items?.[0];
      if (album) {
        selectSeedAlbum(album);
      } else {
        setPillError("No results found");
        setTimeout(() => setPillError(""), 2000);
      }
    } catch {
      setPillError("Failed to load suggestion");
      setTimeout(() => setPillError(""), 2000);
    } finally {
      setLoadingPill(null);
    }
  };

  const handleSurprise = () => {
    if (loadingPill) return;
    if (mode === "tracks") {
      const pick = trackSuggestions[Math.floor(Math.random() * trackSuggestions.length)];
      handleTrackPill(pick);
    } else if (mode === "artists") {
      const pick = artistSuggestionsData[Math.floor(Math.random() * artistSuggestionsData.length)];
      handleArtistPill(pick);
    } else {
      const pick = albumSuggestionsData[Math.floor(Math.random() * albumSuggestionsData.length)];
      handleAlbumPill(pick);
    }
  };

  useEffect(() => {
    if (!api.getToken()) {
      router.push("/login?redirect=/underground");
      return;
    }
  }, [router]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setShowDropdown(false);
      if (artistDropdownRef.current && !artistDropdownRef.current.contains(e.target as Node)) setShowArtistDropdown(false);
      if (albumDropdownRef.current && !albumDropdownRef.current.contains(e.target as Node)) setShowAlbumDropdown(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Track search
  const handleSearchInput = (value: string) => {
    setSearchQuery(value);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);

    if (!value.trim()) {
      setSpotifyResults([]);
      setShowDropdown(false);
      return;
    }

    setSearching(true);
    searchTimeout.current = setTimeout(async () => {
      try {
        const data = await api.spotifySearch(value, "track", 8);
        const items = data?.tracks?.items || [];
        setSpotifyResults(items);
        setShowDropdown(items.length > 0);
      } catch {
        setSpotifyResults([]);
      } finally {
        setSearching(false);
      }
    }, 280);
  };

  const selectSeed = async (track: any) => {
    try {
      const saved = await api.spotifyTrack(track.id);
      setSeedTrack(saved);
      setSpotifyResults([]);
      setSearchQuery("");
      setShowDropdown(false);
      setResults(null);
      setErrorMsg("");
    } catch {
      setErrorMsg("Could not select this track. Try another one.");
    }
  };

  const discover = async () => {
    if (!seedTrack) return;
    setLoading(true);
    setResults(null);
    setErrorMsg("");
    try {
      const popScore = maxFollowers >= 1_000_000 ? 100 : Math.round((maxFollowers / 1_000_000) * 100);
      const data = await api.underground(seedTrack.id, popScore, 10);
      setResults(data);
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not run underground scan. Please retry.");
    } finally {
      setLoading(false);
    }
  };

  // Artist search
  const handleArtistSearchInput = (value: string) => {
    setArtistSearch(value);
    if (artistSearchTimeout.current) clearTimeout(artistSearchTimeout.current);

    if (!value.trim()) {
      setArtistSuggestions([]);
      setShowArtistDropdown(false);
      return;
    }

    setSearchingArtists(true);
    artistSearchTimeout.current = setTimeout(async () => {
      try {
        const d = await api.deezerSearch(value, "artist", 8);
        const items = d?.artists || [];
        setArtistSuggestions(items);
        setShowArtistDropdown(items.length > 0);
      } catch {
        setArtistSuggestions([]);
      } finally {
        setSearchingArtists(false);
      }
    }, 250);
  };

  const selectSeedArtist = (artist: any) => {
    setSeedArtist(artist);
    setArtistSearch("");
    setArtistSuggestions([]);
    setShowArtistDropdown(false);
    setArtistResults([]);
    setErrorMsg("");
  };

  const discoverArtists = async () => {
    if (!seedArtist) return;
    setLoading(true);
    setArtistResults([]);
    setErrorMsg("");
    try {
      const d = await api.deezerArtistRelated(seedArtist.id, 25);
      const related = d?.artists || [];

      // Enrich with Spotify follower counts in parallel
      const enriched = await Promise.all(
        related.map(async (a: any) => {
          try {
            const sp = await api.spotifySearch(a.name, "artist", 1);
            const spArtist = sp?.artists?.items?.[0];
            return {
              ...a,
              spotify_followers: spArtist?.followers?.total || null,
              genres: spArtist?.genres || [],
              spotify_picture: spArtist?.images?.[1]?.url || spArtist?.images?.[0]?.url || null,
            };
          } catch {
            return { ...a, spotify_followers: null, genres: [] };
          }
        })
      );

      // Filter by follower cap
      const filtered = enriched.filter((a: any) => {
        const followers = a.spotify_followers ?? a.fans ?? 0;
        return maxFollowers >= 1_000_000 || followers <= maxFollowers;
      });

      setArtistResults(filtered);
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not find related artists. Please retry.");
    } finally {
      setLoading(false);
    }
  };

  const drillDownArtist = (artist: any) => {
    setSeedArtist(artist);
    setArtistResults([]);
    discoverArtistsFor(artist);
  };

  const discoverArtistsFor = async (artist: any) => {
    setLoading(true);
    setArtistResults([]);
    setErrorMsg("");
    try {
      const d = await api.deezerArtistRelated(artist.id, 25);
      const related = d?.artists || [];

      const enriched = await Promise.all(
        related.map(async (a: any) => {
          try {
            const sp = await api.spotifySearch(a.name, "artist", 1);
            const spArtist = sp?.artists?.items?.[0];
            return {
              ...a,
              spotify_followers: spArtist?.followers?.total || null,
              genres: spArtist?.genres || [],
              spotify_picture: spArtist?.images?.[1]?.url || spArtist?.images?.[0]?.url || null,
            };
          } catch {
            return { ...a, spotify_followers: null, genres: [] };
          }
        })
      );

      const filtered = enriched.filter((a: any) => {
        const followers = a.spotify_followers ?? a.fans ?? 0;
        return maxFollowers >= 1_000_000 || followers <= maxFollowers;
      });

      setArtistResults(filtered);
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not find related artists. Please retry.");
    } finally {
      setLoading(false);
    }
  };

  const resetAll = () => {
    storeResetAll();
    setSearchQuery("");
    setArtistSearch("");
    setAlbumSearch("");
    setSpotifyResults([]);
    setArtistSuggestions([]);
    setAlbumSuggestions([]);
    setShowDropdown(false);
    setShowArtistDropdown(false);
    setShowAlbumDropdown(false);
    setErrorMsg("");
  };

  const formatFollowers = (n: number) => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${Math.round(n / 1000)}k`;
    return `${n}`;
  };

  const tierLabel = () => {
    if (maxFollowers <= 25000) return "Deep Underground";
    if (maxFollowers <= 100000) return "Hidden Gems";
    if (maxFollowers <= 250000) return "Rising Artists";
    if (maxFollowers <= 500000) return "Semi-Popular";
    if (maxFollowers < 1000000) return "Popular";
    return "All Artists";
  };

  const sortedResults = useMemo(() => {
    const list = [...(results?.results || [])];
    if (!list.length) return list;

    if (sortMode === "similar" || sortMode === "best") {
      return list.sort((a, b) => (b.similarity_score || 0) - (a.similarity_score || 0));
    }

    if (sortMode === "popular") {
      return list.sort((a, b) => (b.track?.popularity || 0) - (a.track?.popularity || 0));
    }

    // most underground: lower popularity first
    return list.sort((a, b) => (a.track?.popularity || 999) - (b.track?.popularity || 999));
  }, [results, sortMode]);

  const sortedArtistResults = useMemo(() => {
    const list = [...artistResults];
    if (!list.length) return list;

    if (sortMode === "best") {
      return list; // relevance order from API
    }
    if (sortMode === "underground") {
      return list.sort((a, b) => {
        const fa = a.spotify_followers ?? a.fans ?? 0;
        const fb = b.spotify_followers ?? b.fans ?? 0;
        return fa - fb;
      });
    }
    if (sortMode === "popular") {
      return list.sort((a, b) => {
        const fa = a.spotify_followers ?? a.fans ?? 0;
        const fb = b.spotify_followers ?? b.fans ?? 0;
        return fb - fa;
      });
    }
    // similar = alphabetical
    return list.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }, [artistResults, sortMode]);

  // ── Album mode functions ──
  const handleAlbumSearchInput = (value: string) => {
    setAlbumSearch(value);
    if (albumSearchTimeout.current) clearTimeout(albumSearchTimeout.current);
    if (!value.trim()) { setAlbumSuggestions([]); setShowAlbumDropdown(false); return; }
    setSearchingAlbums(true);
    albumSearchTimeout.current = setTimeout(async () => {
      try {
        const data = await api.spotifySearch(value, "album", 8);
        const items = data?.albums?.items || [];
        setAlbumSuggestions(items);
        setShowAlbumDropdown(items.length > 0);
      } catch { setAlbumSuggestions([]); }
      finally { setSearchingAlbums(false); }
    }, 280);
  };

  const selectSeedAlbum = (album: any) => {
    setSeedAlbum(album);
    setAlbumSearch("");
    setAlbumSuggestions([]);
    setShowAlbumDropdown(false);
    setAlbumResults([]);
    setErrorMsg("");
  };

  const discoverAlbums = async () => {
    if (!seedAlbum) return;
    setLoading(true);
    setErrorMsg("");
    try {
      const artistName = seedAlbum.artists?.[0]?.name || seedAlbum.name || "";
      if (!artistName) throw new Error("No artist found for this album");

      // Step 1: Find the artist on Deezer
      const deezerResults = await api.deezerSearch(artistName, "artist", 3);
      const deezerArtist = deezerResults?.artists?.[0] || deezerResults?.data?.[0];
      if (!deezerArtist) throw new Error(`Could not find "${artistName}" on Deezer`);

      // Step 2: Get related artists from Deezer (proven to work)
      const related = await api.deezerArtistRelated(deezerArtist.id, 25);
      const relatedArtists = related?.artists || related?.data || [];

      // Step 3: Filter by follower cap
      const getFollowers = (ra: any) => ra.fans ?? ra.nb_fan ?? ra.followers ?? 0;
      let artistPool = relatedArtists.filter((ra: any) => getFollowers(ra) <= maxFollowers);

      // If no one passes the cap (mainstream seed), take the 12 least-followed
      if (artistPool.length === 0) {
        artistPool = [...relatedArtists]
          .sort((a: any, b: any) => getFollowers(a) - getFollowers(b))
          .slice(0, 12);
      }

      // Step 4: Multi-hop — for the 5 smallest artists, get THEIR related artists too
      const smallestFive = [...artistPool]
        .sort((a: any, b: any) => getFollowers(a) - getFollowers(b))
        .slice(0, 5);

      const secondHopResults = await Promise.all(
        smallestFive.map(async (ra: any) => {
          try {
            const d = await api.deezerArtistRelated(ra.id, 10);
            return (d?.artists || d?.data || []).filter((a: any) => getFollowers(a) <= maxFollowers);
          } catch { return []; }
        })
      );

      // Merge and deduplicate all artists
      const artistMap = new Map<string, any>();
      for (const ra of [...artistPool, ...secondHopResults.flat()]) {
        if (ra.id && !artistMap.has(String(ra.id))) artistMap.set(String(ra.id), ra);
      }
      const finalPool = Array.from(artistMap.values()).slice(0, 20);

      // Step 5: For each artist, search Spotify for their albums
      const albumPromises = finalPool.map(async (ra: any) => {
        try {
          const followers = getFollowers(ra);
          const albumsRes = await api.spotifySearch(ra.name, "album", 8);
          const rawItems = albumsRes?.albums?.items || [];
          // Filter: real albums only (not singles/compilations), 4+ tracks
          const albums = rawItems
            .filter((a: any) => a.album_type === "album" && (a.total_tracks || 0) >= 4)
            .map((a: any) => ({
              ...a,
              _artist_followers: followers,
              _artist_name: ra.name,
              _artist_image: ra.picture_medium || ra.picture,
              _album_popularity: a.popularity ?? 0,
            }));
          return albums;
        } catch { return []; }
      });

      const allAlbums = (await Promise.all(albumPromises)).flat();

      // Deduplicate by album name + artist
      const seen = new Set<string>();
      const unique = allAlbums.filter((a: any) => {
        const key = `${(a.name || "").toLowerCase()}_${(a.artists?.[0]?.name || "").toLowerCase()}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      setAlbumResults(unique);
      setAlbumPage(0);
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not find related albums. Please retry.");
    } finally {
      setLoading(false);
    }
  };

  const ALBUMS_PER_PAGE = 15;

  const sortedAlbumResults = useMemo(() => {
    const list = [...albumResults];
    if (sortMode === "underground") return list.sort((a, b) => (a._artist_followers ?? 0) - (b._artist_followers ?? 0));
    if (sortMode === "popular") return list.sort((a, b) => (b._artist_followers ?? 0) - (a._artist_followers ?? 0));
    if (sortMode === "best") return list; // default relevance order
    if (sortMode === "similar") return list.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    return list;
  }, [albumResults, sortMode]);

  const totalAlbumPages = Math.ceil(sortedAlbumResults.length / ALBUMS_PER_PAGE);
  const paginatedAlbums = sortedAlbumResults.slice(albumPage * ALBUMS_PER_PAGE, (albumPage + 1) * ALBUMS_PER_PAGE);

  const isTrackMode = mode === "tracks";
  const isAlbumMode = mode === "albums";

  return (
    <div style={{ background: "var(--bg-primary)", minHeight: "100dvh" }}>
      <Nav />

      <div className="underground-page-wrapper" style={{ maxWidth: 880, margin: "0 auto", padding: "24px 16px 120px" }}>
        {/* Header */}
        <div style={{ marginBottom: 24, display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.02em" }}>Underground Discovery</h1>
            <p style={{ fontSize: 14, marginTop: 4, color: "var(--text-secondary)" }}>
              {isTrackMode
                ? "Find hidden gems that match the vibe of any song"
                : isAlbumMode
                ? "Discover underground albums from artists in the same lane"
                : "Discover underground artists related to your favorites"}
            </p>
          </div>
          <button
            onClick={() => setShowHow(true)}
            style={{ padding: "8px 14px", borderRadius: 10, fontSize: 12, fontWeight: 600, background: "var(--bg-surface)", border: "1px solid var(--border-subtle)", color: "var(--text-secondary)", whiteSpace: "nowrap", flexShrink: 0 }}
          >
            How it works
          </button>
        </div>

        {/* Mode toggle */}
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}>
          <div className="mobile-scroll-tabs" style={{ display: "inline-flex", borderRadius: 9999, background: "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.10)", padding: 4, gap: 4 }}>
            {([
              { id: "tracks" as DiscoveryMode, label: "Underground Tracks", gradient: "linear-gradient(135deg, rgba(88,28,235,0.85), rgba(139,92,246,0.85))", glow: "rgba(139,92,246,.3)" },
              { id: "artists" as DiscoveryMode, label: "Related Artists", gradient: "linear-gradient(135deg, rgba(192,60,180,0.85), rgba(236,72,153,0.85))", glow: "rgba(236,72,153,.3)" },
              { id: "albums" as DiscoveryMode, label: "Deep Cuts Albums", gradient: "linear-gradient(135deg, rgba(245,158,11,0.85), rgba(239,68,68,0.85))", glow: "rgba(245,158,11,.3)" },
            ]).map((m) => (
              <button
                key={m.id}
                onClick={() => { setMode(m.id); setErrorMsg(""); }}
                style={{
                  padding: "8px 24px",
                  borderRadius: 9999,
                  fontSize: 13,
                  fontWeight: 600,
                  transition: "all 0.2s",
                  background: mode === m.id ? m.gradient : "transparent",
                  boxShadow: mode === m.id ? `0 0 20px ${m.glow}` : "none",
                  color: mode === m.id ? "#fff" : "rgba(255,255,255,0.65)",
                  border: "none",
                  cursor: "pointer",
                }}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Workspace grid */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 20 }}>
          {/* Controls rail */}
          <aside>
            <div style={{ borderRadius: 16, padding: 20, background: "var(--bg-surface)", border: "1px solid var(--border-subtle)" }}>
              {/* Seed selection */}
              <section>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                  <span style={{ width: 26, height: 26, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, background: "rgba(139,92,246,.18)", color: "var(--accent-primary)" }}>1</span>
                  <h3 style={{ fontSize: 13, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                    {isTrackMode ? "Seed Track" : isAlbumMode ? "Seed Album" : "Seed Artist"}
                  </h3>
                </div>
                <p style={{ fontSize: 12, marginBottom: 8, color: "var(--text-dim)" }}>
                  {isTrackMode
                    ? "Pick the song whose vibe you want to clone underground."
                    : isAlbumMode
                    ? "Pick an album to discover similar underground albums."
                    : "Search an artist to find similar underground artists."}
                </p>

                {isAlbumMode ? (
                  /* Album search */
                  !seedAlbum ? (
                    <div ref={albumDropdownRef} style={{ position: "relative" }}>
                      <div style={{ position: "relative" }}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text-dim)" }}>
                          <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                        </svg>
                        <input
                          value={albumSearch}
                          onChange={(e) => handleAlbumSearchInput(e.target.value)}
                          onFocus={() => albumSuggestions.length > 0 && setShowAlbumDropdown(true)}
                          placeholder="Search any album on Spotify..."
                          style={{ width: "100%", borderRadius: 10, padding: "12px 14px 12px 40px", fontSize: 13, outline: "none", background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)", color: "var(--text-primary)" }}
                        />
                        {searchingAlbums && <div className="animate-spin" style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", width: 16, height: 16, border: "2px solid rgba(139,92,246,.5)", borderTopColor: "transparent", borderRadius: "50%" }} />}
                      </div>
                      {showAlbumDropdown && albumSuggestions.length > 0 && (
                        <div style={{ position: "absolute", top: "100%", left: 0, right: 0, marginTop: 4, borderRadius: 10, background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)", maxHeight: 320, overflowY: "auto", zIndex: 50 }}>
                          {albumSuggestions.map((album: any, idx: number) => (
                            <button
                              key={album.id || idx}
                              onClick={() => selectSeedAlbum(album)}
                              style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", background: "none", border: "none", borderBottom: "1px solid rgba(255,255,255,.06)", color: "inherit", cursor: "pointer", textAlign: "left" }}
                              onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(139,92,246,.1)"; }}
                              onMouseLeave={(e) => { e.currentTarget.style.background = "none"; }}
                            >
                              <div style={{ width: 40, height: 40, borderRadius: 6, overflow: "hidden", background: "rgba(139,92,246,.12)", flexShrink: 0 }}>
                                {album.images?.[0]?.url ? <img src={album.images[album.images.length > 1 ? 1 : 0].url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                              </div>
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <p style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{album.name}</p>
                                <p style={{ fontSize: 11, color: "var(--text-dim)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{album.artists?.[0]?.name} · {album.total_tracks} tracks · {album.release_date?.slice(0, 4)}</p>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                      {/* Album suggestion pills — carousel */}
                      <div style={carouselWrapStyle}>
                        <button onClick={handleSurprise} disabled={!!loadingPill} style={{ ...shufflePillStyle, ...(loadingPill ? { opacity: 0.5, pointerEvents: "none" as const } : {}) }} onMouseEnter={(e) => { if (!loadingPill) { e.currentTarget.style.background = "rgba(139,92,246,.25)"; } }} onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(139,92,246,.12)"; }}>🎲</button>
                        <button onClick={() => setPillOffset(o => Math.max(0, o - 1))} disabled={pillOffset === 0} style={carouselArrowStyle(pillOffset === 0)}>‹</button>
                        <div style={carouselTrackStyle}>
                          {albumSuggestionsData.slice(pillOffset, pillOffset + PILLS_VISIBLE).map((s) => { const key = `album:${s.name}`; const isLoading = loadingPill === key; return (<button key={key} onClick={() => handleAlbumPill(s)} disabled={!!loadingPill} style={{ ...pillStyle, flex: "1 1 0", minWidth: 0, ...(isLoading ? { opacity: 0.5, pointerEvents: "none" as const } : {}) }} onMouseEnter={(e) => { if (!loadingPill) { e.currentTarget.style.background = "rgba(139,92,246,.15)"; e.currentTarget.style.borderColor = "rgba(139,92,246,.3)"; e.currentTarget.style.color = "var(--text-primary)"; } }} onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,.06)"; e.currentTarget.style.borderColor = "rgba(255,255,255,.10)"; e.currentTarget.style.color = "var(--text-secondary)"; }}>{isLoading && <span className="animate-spin" style={{ width: 10, height: 10, border: "1.5px solid rgba(139,92,246,.5)", borderTopColor: "transparent", borderRadius: "50%", display: "inline-block" }} />}{s.name} – {s.artist}</button>); })}
                        </div>
                        <button onClick={() => setPillOffset(o => Math.min(albumSuggestionsData.length - PILLS_VISIBLE, o + 1))} disabled={pillOffset >= albumSuggestionsData.length - PILLS_VISIBLE} style={carouselArrowStyle(pillOffset >= albumSuggestionsData.length - PILLS_VISIBLE)}>›</button>
                      </div>
                      {pillError && mode === "albums" && <p style={{ fontSize: 11, color: "#f87171", marginTop: 4 }}>{pillError}</p>}
                    </div>
                  ) : (
                    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: 14, borderRadius: 10, background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)" }}>
                      <div style={{ width: 48, height: 48, borderRadius: 6, overflow: "hidden", background: "rgba(139,92,246,.12)", flexShrink: 0 }}>
                        {seedAlbum.images?.[0]?.url ? <img src={seedAlbum.images[seedAlbum.images.length > 1 ? 1 : 0].url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p style={{ fontSize: 14, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{seedAlbum.name}</p>
                        <p style={{ fontSize: 11, color: "var(--text-dim)" }}>{seedAlbum.artists?.[0]?.name} · {seedAlbum.total_tracks} tracks</p>
                      </div>
                      <button onClick={() => { setSeedAlbum(null); setAlbumResults([]); }} style={{ padding: "6px 12px", borderRadius: 8, fontSize: 11, fontWeight: 600, background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.12)", color: "var(--text-secondary)", cursor: "pointer" }}>
                        Change
                      </button>
                    </div>
                  )
                ) : isTrackMode ? (
                  /* Track search */
                  !seedTrack ? (
                    <div ref={dropdownRef} style={{ position: "relative" }}>
                      <div style={{ position: "relative" }}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text-dim)" }}>
                          <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                        </svg>
                        <input
                          value={searchQuery}
                          onChange={(e) => handleSearchInput(e.target.value)}
                          onFocus={() => spotifyResults.length > 0 && setShowDropdown(true)}
                          placeholder="Search any song on Spotify..."
                          style={{ width: "100%", borderRadius: 10, padding: "12px 14px 12px 40px", fontSize: 13, outline: "none", background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)", color: "var(--text-primary)" }}
                        />
                        {searching && <div className="animate-spin" style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", width: 16, height: 16, border: "2px solid rgba(139,92,246,.5)", borderTopColor: "transparent", borderRadius: "50%" }} />}
                      </div>

                      {showDropdown && spotifyResults.length > 0 && (
                        <div style={{ position: "absolute", left: 0, right: 0, marginTop: 4, borderRadius: 12, overflow: "hidden", zIndex: 40, background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)", boxShadow: "0 12px 24px rgba(0,0,0,.3)" }}>
                          {spotifyResults.map((track: any, idx: number) => (
                            <button
                              key={track.id}
                              onClick={() => selectSeed(track)}
                              style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", textAlign: "left", background: "transparent", border: "none", color: "inherit", cursor: "pointer", borderBottom: idx < spotifyResults.length - 1 ? "1px solid rgba(255,255,255,.05)" : "none" }}
                            >
                              <div style={{ width: 36, height: 36, borderRadius: 8, overflow: "hidden", flexShrink: 0, background: "rgba(139,92,246,.12)" }}>
                                {track.album?.images?.[2] ? <img src={track.album.images[2].url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" /> : null}
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <p style={{ fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{track.name}</p>
                                <p style={{ fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--text-dim)" }}>{track.artists?.map((a: any) => a.name).join(", ")}</p>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                      {/* Track suggestion pills — carousel */}
                      <div style={carouselWrapStyle}>
                        <button onClick={handleSurprise} disabled={!!loadingPill} style={{ ...shufflePillStyle, ...(loadingPill ? { opacity: 0.5, pointerEvents: "none" as const } : {}) }} onMouseEnter={(e) => { if (!loadingPill) { e.currentTarget.style.background = "rgba(139,92,246,.25)"; } }} onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(139,92,246,.12)"; }}>🎲</button>
                        <button onClick={() => setPillOffset(o => Math.max(0, o - 1))} disabled={pillOffset === 0} style={carouselArrowStyle(pillOffset === 0)}>‹</button>
                        <div style={carouselTrackStyle}>
                          {trackSuggestions.slice(pillOffset, pillOffset + PILLS_VISIBLE).map((s) => { const key = `track:${s.name}`; const isLoading = loadingPill === key; return (<button key={key} onClick={() => handleTrackPill(s)} disabled={!!loadingPill} style={{ ...pillStyle, flex: "1 1 0", minWidth: 0, ...(isLoading ? { opacity: 0.5, pointerEvents: "none" as const } : {}) }} onMouseEnter={(e) => { if (!loadingPill) { e.currentTarget.style.background = "rgba(139,92,246,.15)"; e.currentTarget.style.borderColor = "rgba(139,92,246,.3)"; e.currentTarget.style.color = "var(--text-primary)"; } }} onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,.06)"; e.currentTarget.style.borderColor = "rgba(255,255,255,.10)"; e.currentTarget.style.color = "var(--text-secondary)"; }}>{isLoading && <span className="animate-spin" style={{ width: 10, height: 10, border: "1.5px solid rgba(139,92,246,.5)", borderTopColor: "transparent", borderRadius: "50%", display: "inline-block" }} />}{s.artist} – {s.name}</button>); })}
                        </div>
                        <button onClick={() => setPillOffset(o => Math.min(trackSuggestions.length - PILLS_VISIBLE, o + 1))} disabled={pillOffset >= trackSuggestions.length - PILLS_VISIBLE} style={carouselArrowStyle(pillOffset >= trackSuggestions.length - PILLS_VISIBLE)}>›</button>
                      </div>
                      {pillError && mode === "tracks" && <p style={{ fontSize: 11, color: "#f87171", marginTop: 4 }}>{pillError}</p>}
                    </div>
                  ) : (
                    <div style={{ padding: 14, borderRadius: 12, display: "flex", alignItems: "center", gap: 12, border: "1px solid rgba(255,255,255,.10)", background: "rgba(255,255,255,.04)" }}>
                      <div style={{ width: 44, height: 44, borderRadius: 8, flexShrink: 0, background: "rgba(139,92,246,.18)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: "var(--accent-primary)" }}><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <p style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{seedTrack.title}</p>
                        <p style={{ fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--text-dim)" }}>{seedTrack.artist}</p>
                      </div>
                      <button onClick={() => { setSeedTrack(null); setResults(null); }} style={{ padding: 8, borderRadius: 8, background: "transparent", border: "none", color: "var(--text-dim)", cursor: "pointer", fontSize: 14 }}>✕</button>
                    </div>
                  )
                ) : (
                  /* Artist search */
                  !seedArtist ? (
                    <div ref={artistDropdownRef} style={{ position: "relative" }}>
                      <div style={{ position: "relative" }}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "var(--text-dim)" }}>
                          <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                        </svg>
                        <input
                          value={artistSearch}
                          onChange={(e) => handleArtistSearchInput(e.target.value)}
                          onFocus={() => artistSuggestions.length > 0 && setShowArtistDropdown(true)}
                          placeholder="Search an artist to find similar underground artists..."
                          style={{ width: "100%", borderRadius: 10, padding: "12px 14px 12px 40px", fontSize: 13, outline: "none", background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)", color: "var(--text-primary)" }}
                        />
                        {searchingArtists && <div className="animate-spin" style={{ position: "absolute", right: 14, top: "50%", transform: "translateY(-50%)", width: 16, height: 16, border: "2px solid rgba(139,92,246,.5)", borderTopColor: "transparent", borderRadius: "50%" }} />}
                      </div>

                      {showArtistDropdown && artistSuggestions.length > 0 && (
                        <div style={{ position: "absolute", left: 0, right: 0, marginTop: 4, borderRadius: 12, overflow: "hidden", zIndex: 40, background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)", boxShadow: "0 12px 24px rgba(0,0,0,.3)" }}>
                          {artistSuggestions.map((artist: any, idx: number) => (
                            <button
                              key={artist.id}
                              onClick={() => selectSeedArtist(artist)}
                              style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", textAlign: "left", background: "transparent", border: "none", color: "inherit", cursor: "pointer", borderBottom: idx < artistSuggestions.length - 1 ? "1px solid rgba(255,255,255,.05)" : "none" }}
                            >
                              <div style={{ width: 36, height: 36, borderRadius: "50%", overflow: "hidden", flexShrink: 0, background: "rgba(139,92,246,.12)" }}>
                                {artist.picture ? <img src={artist.picture} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" /> : null}
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <p style={{ fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{artist.name}</p>
                                <p style={{ fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--text-dim)" }}>{formatFollowers(artist.fans || 0)} followers</p>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                      {/* Artist suggestion pills — carousel */}
                      <div style={carouselWrapStyle}>
                        <button onClick={handleSurprise} disabled={!!loadingPill} style={{ ...shufflePillStyle, ...(loadingPill ? { opacity: 0.5, pointerEvents: "none" as const } : {}) }} onMouseEnter={(e) => { if (!loadingPill) { e.currentTarget.style.background = "rgba(139,92,246,.25)"; } }} onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(139,92,246,.12)"; }}>🎲</button>
                        <button onClick={() => setPillOffset(o => Math.max(0, o - 1))} disabled={pillOffset === 0} style={carouselArrowStyle(pillOffset === 0)}>‹</button>
                        <div style={carouselTrackStyle}>
                          {artistSuggestionsData.slice(pillOffset, pillOffset + PILLS_VISIBLE).map((s) => { const key = `artist:${s.name}`; const isLoading = loadingPill === key; return (<button key={key} onClick={() => handleArtistPill(s)} disabled={!!loadingPill} style={{ ...pillStyle, flex: "1 1 0", minWidth: 0, ...(isLoading ? { opacity: 0.5, pointerEvents: "none" as const } : {}) }} onMouseEnter={(e) => { if (!loadingPill) { e.currentTarget.style.background = "rgba(139,92,246,.15)"; e.currentTarget.style.borderColor = "rgba(139,92,246,.3)"; e.currentTarget.style.color = "var(--text-primary)"; } }} onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,.06)"; e.currentTarget.style.borderColor = "rgba(255,255,255,.10)"; e.currentTarget.style.color = "var(--text-secondary)"; }}>{isLoading && <span className="animate-spin" style={{ width: 10, height: 10, border: "1.5px solid rgba(139,92,246,.5)", borderTopColor: "transparent", borderRadius: "50%", display: "inline-block" }} />}{s.name}</button>); })}
                        </div>
                        <button onClick={() => setPillOffset(o => Math.min(artistSuggestionsData.length - PILLS_VISIBLE, o + 1))} disabled={pillOffset >= artistSuggestionsData.length - PILLS_VISIBLE} style={carouselArrowStyle(pillOffset >= artistSuggestionsData.length - PILLS_VISIBLE)}>›</button>
                      </div>
                      {pillError && mode === "artists" && <p style={{ fontSize: 11, color: "#f87171", marginTop: 4 }}>{pillError}</p>}
                    </div>
                  ) : (
                    <div style={{ padding: 14, borderRadius: 12, display: "flex", alignItems: "center", gap: 12, border: "1px solid rgba(255,255,255,.10)", background: "rgba(255,255,255,.04)" }}>
                      <div style={{ width: 44, height: 44, borderRadius: "50%", flexShrink: 0, background: "rgba(139,92,246,.18)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                        {seedArtist.picture ? (
                          <img src={seedArtist.picture} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" />
                        ) : (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: "var(--accent-primary)" }}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                        )}
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <p style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{seedArtist.name}</p>
                        <p style={{ fontSize: 11, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--text-dim)" }}>{formatFollowers(seedArtist.fans || 0)} followers</p>
                      </div>
                      <button onClick={() => { setSeedArtist(null); setArtistResults([]); }} style={{ padding: 8, borderRadius: 8, background: "transparent", border: "none", color: "var(--text-dim)", cursor: "pointer", fontSize: 14 }}>✕</button>
                    </div>
                  )
                )}
              </section>

              <div style={{ height: 1, margin: "20px 0", background: "rgba(255,255,255,.08)" }} />

              {/* Underground filter */}
              <section>
                {(() => {
                  const pct = maxFollowers / 1_000_000;
                  const gradientColors = [
                    { at: 0, r: 88, g: 28, b: 235 },
                    { at: 0.25, r: 139, g: 92, b: 246 },
                    { at: 0.5, r: 236, g: 72, b: 153 },
                    { at: 0.75, r: 245, g: 158, b: 11 },
                    { at: 1, r: 239, g: 68, b: 68 },
                  ];
                  const lerp = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);
                  let r = gradientColors[0].r, g = gradientColors[0].g, b = gradientColors[0].b;
                  for (let i = 0; i < gradientColors.length - 1; i++) {
                    if (pct >= gradientColors[i].at && pct <= gradientColors[i + 1].at) {
                      const t = (pct - gradientColors[i].at) / (gradientColors[i + 1].at - gradientColors[i].at);
                      r = lerp(gradientColors[i].r, gradientColors[i + 1].r, t);
                      g = lerp(gradientColors[i].g, gradientColors[i + 1].g, t);
                      b = lerp(gradientColors[i].b, gradientColors[i + 1].b, t);
                      break;
                    }
                  }
                  if (pct >= 1) { r = gradientColors[4].r; g = gradientColors[4].g; b = gradientColors[4].b; }
                  const accentColor = `rgb(${r},${g},${b})`;
                  const accentGlow = `rgba(${r},${g},${b},.35)`;
                  const trackGradient = `linear-gradient(90deg, rgb(88,28,235) 0%, rgb(139,92,246) 25%, rgb(236,72,153) 50%, rgb(245,158,11) 75%, rgb(239,68,68) 100%)`;
                  const tierBg = `rgba(${r},${g},${b},.12)`;
                  const tierBorder = `rgba(${r},${g},${b},.25)`;

                  return (
                    <>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                        <h3 style={{ fontSize: 13, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Underground Filter</h3>
                        <span style={{ fontSize: 22, fontWeight: 800, color: accentColor, transition: "color 0.3s ease", textShadow: `0 0 20px ${accentGlow}` }}>{formatFollowers(maxFollowers)}</span>
                      </div>

                      <div style={{ marginBottom: 16 }}>
                        <span style={{ padding: "4px 12px", borderRadius: 20, fontSize: 12, fontWeight: 500, background: tierBg, border: `1px solid ${tierBorder}`, color: accentColor, transition: "all 0.3s ease" }}>
                          {tierLabel()}
                        </span>
                      </div>

                      <div style={{ padding: "0 2px", position: "relative" }}>
                        <div style={{ position: "relative", height: 6, borderRadius: 3, background: "rgba(255,255,255,.08)", overflow: "visible" }}>
                          <div style={{
                            position: "absolute",
                            left: 0,
                            top: 0,
                            height: "100%",
                            width: `${pct * 100}%`,
                            borderRadius: 3,
                            background: trackGradient,
                            backgroundSize: `${100 / Math.max(pct, 0.01)}% 100%`,
                            transition: "width 0.15s ease",
                            boxShadow: `0 0 12px ${accentGlow}, 0 0 4px ${accentGlow}`,
                          }} />
                          <div style={{
                            position: "absolute",
                            left: `${pct * 100}%`,
                            top: "50%",
                            transform: "translate(-50%, -50%)",
                            width: 18,
                            height: 18,
                            borderRadius: "50%",
                            background: accentColor,
                            border: "3px solid white",
                            boxShadow: `0 0 16px ${accentGlow}, 0 2px 6px rgba(0,0,0,.3)`,
                            transition: "left 0.15s ease, background 0.3s ease, box-shadow 0.3s ease",
                            zIndex: 2,
                          }} />
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1000000}
                          step={25000}
                          value={maxFollowers}
                          onChange={(e) => setMaxFollowers(Number(e.target.value))}
                          style={{
                            position: "absolute",
                            left: 0,
                            top: -6,
                            width: "100%",
                            height: 24,
                            opacity: 0,
                            cursor: "pointer",
                            zIndex: 3,
                            margin: 0,
                          }}
                        />
                      </div>

                      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, padding: "0 2px" }}>
                        {["0", "250k", "500k", "750k", "1M"].map((label, idx) => (
                          <span key={label} style={{ fontSize: 10, fontFamily: "monospace", color: pct >= idx * 0.25 ? accentColor : "var(--text-dim)", opacity: pct >= idx * 0.25 ? 0.8 : 0.4, transition: "color 0.3s, opacity 0.3s" }}>{label}</span>
                        ))}
                      </div>

                      <div style={{ marginTop: 16, display: "flex", flexWrap: "wrap", gap: 8 }}>
                        {[25000, 100000, 250000, 1000000].map((v) => {
                          const isActive = maxFollowers === v;
                          const vPct = v / 1_000_000;
                          let vr = gradientColors[0].r, vg = gradientColors[0].g, vb = gradientColors[0].b;
                          for (let i = 0; i < gradientColors.length - 1; i++) {
                            if (vPct >= gradientColors[i].at && vPct <= gradientColors[i + 1].at) {
                              const t = (vPct - gradientColors[i].at) / (gradientColors[i + 1].at - gradientColors[i].at);
                              vr = lerp(gradientColors[i].r, gradientColors[i + 1].r, t);
                              vg = lerp(gradientColors[i].g, gradientColors[i + 1].g, t);
                              vb = lerp(gradientColors[i].b, gradientColors[i + 1].b, t);
                              break;
                            }
                          }
                          if (vPct >= 1) { vr = gradientColors[4].r; vg = gradientColors[4].g; vb = gradientColors[4].b; }
                          return (
                            <button
                              key={v}
                              onClick={() => setMaxFollowers(v)}
                              style={{
                                padding: "7px 14px",
                                borderRadius: 20,
                                fontSize: 12,
                                fontWeight: 600,
                                border: `1px solid ${isActive ? `rgba(${vr},${vg},${vb},.4)` : "rgba(255,255,255,.10)"}`,
                                background: isActive ? `rgba(${vr},${vg},${vb},.18)` : "rgba(255,255,255,.05)",
                                color: isActive ? `rgb(${vr},${vg},${vb})` : "var(--text-secondary)",
                                cursor: "pointer",
                                transition: "all 0.2s ease",
                              }}
                            >
                              {formatFollowers(v)}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  );
                })()}
              </section>

              {/* CTA */}
              <section style={{ marginTop: 20 }}>
                <button
                  onClick={isTrackMode ? discover : isAlbumMode ? discoverAlbums : discoverArtists}
                  disabled={loading || (isTrackMode ? !seedTrack : isAlbumMode ? !seedAlbum : !seedArtist)}
                  style={{
                    width: "100%",
                    padding: "14px 20px",
                    borderRadius: 12,
                    fontSize: 14,
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 10,
                    background: (isTrackMode ? seedTrack : isAlbumMode ? seedAlbum : seedArtist) ? "var(--accent-primary)" : "rgba(255,255,255,.08)",
                    color: (isTrackMode ? seedTrack : isAlbumMode ? seedAlbum : seedArtist) ? "white" : "var(--text-dim)",
                    border: "1px solid rgba(255,255,255,.10)",
                    cursor: (isTrackMode ? seedTrack : isAlbumMode ? seedAlbum : seedArtist) ? "pointer" : "not-allowed",
                  }}
                >
                  {loading ? <><span className="animate-spin" style={{ width: 18, height: 18, border: "2px solid white", borderTopColor: "transparent", borderRadius: "50%", display: "inline-block" }} />Scanning...</> : isTrackMode ? "Discover Gems" : isAlbumMode ? "Discover Albums" : "Discover Artists"}
                </button>
                <button
                  onClick={resetAll}
                  style={{ width: "100%", marginTop: 10, padding: "12px 20px", borderRadius: 12, fontSize: 13, fontWeight: 600, background: "transparent", border: "1px solid rgba(255,255,255,.12)", color: "var(--text-secondary)", cursor: "pointer" }}
                >
                  Reset
                </button>
              </section>
            </div>
          </aside>

          {/* Results panel */}
          <section style={{ borderRadius: 16, padding: 20, background: "var(--bg-surface)", border: "1px solid var(--border-subtle)" }}>
            {/* Error */}
            {errorMsg && (
              <div className="mb-4 p-3 rounded-xl flex items-center justify-between" style={{ background: "rgba(239,68,68,.14)", border: "1px solid rgba(239,68,68,.35)" }}>
                <p className="text-sm" style={{ color: "#fecaca" }}>{errorMsg}</p>
                <button onClick={isTrackMode ? discover : isAlbumMode ? discoverAlbums : discoverArtists} className="text-xs font-semibold" style={{ color: "#fca5a5" }}>Retry</button>
              </div>
            )}

            {/* ===== TRACK MODE RESULTS ===== */}
            {isTrackMode && (
              <>
                {!seedTrack && !loading && !results && (
                  <div style={{ minHeight: 320, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <div style={{ textAlign: "center", maxWidth: 360 }}>
                      <div style={{ marginBottom: 12, display: "flex", justifyContent: "center" }}>
                        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--text-dim)" }}>
                          <circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>
                        </svg>
                      </div>
                      <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Select a seed track to begin</h3>
                      <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                        Pick any song above, set the follower cap, then run discovery.
                      </p>
                    </div>
                  </div>
                )}

                {loading && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="animate-pulse" style={{ borderRadius: 14, padding: 16, background: "rgba(255,255,255,.03)", border: "1px solid rgba(255,255,255,.08)" }}>
                        <div style={{ height: 16, width: "40%", borderRadius: 6, marginBottom: 8, background: "rgba(255,255,255,.08)" }} />
                        <div style={{ height: 12, width: "60%", borderRadius: 6, marginBottom: 10, background: "rgba(255,255,255,.06)" }} />
                        <div style={{ height: 28, width: "100%", borderRadius: 6, background: "rgba(255,255,255,.05)" }} />
                      </div>
                    ))}
                  </div>
                )}

                {!loading && seedTrack && results && (
                  <>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, gap: 12, flexWrap: "wrap" }}>
                      <div>
                        <h2 style={{ fontSize: 20, fontWeight: 800 }}>Results</h2>
                        <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>{sortedResults.length} matches</p>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <select
                          value={sortMode}
                          onChange={(e) => setSortMode(e.target.value as SortMode)}
                          style={{ minWidth: 160, padding: "10px 12px", borderRadius: 10, fontSize: 13, fontWeight: 500, background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.12)", color: "var(--text-primary)", outline: "none" }}
                        >
                          <option value="best">Best match</option>
                          <option value="underground">Most underground</option>
                          <option value="similar">Most similar</option>
                          <option value="popular">Highest followers</option>
                        </select>

                        <button
                          onClick={() => setShowReasons(!showReasons)}
                          style={{ padding: "8px 14px", borderRadius: 8, fontSize: 12, fontWeight: 600, background: showReasons ? "rgba(139,92,246,.18)" : "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.12)", color: "var(--text-secondary)", cursor: "pointer", whiteSpace: "nowrap" }}
                        >
                          {showReasons ? "Hide reasons" : "Show reasons"}
                        </button>
                      </div>
                    </div>

                    {sortedResults.length === 0 ? (
                      <div style={{ minHeight: 320, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <div style={{ textAlign: "center", maxWidth: 360 }}>
                          <div style={{ marginBottom: 12, display: "flex", justifyContent: "center" }}>
                            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--text-dim)" }}>
                              <path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>
                            </svg>
                          </div>
                          <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>No matches found</h3>
                          <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 12 }}>
                            Try raising max followers or choose a different seed track.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        {sortedResults.map((item: any, i: number) => {
                          const score = Math.round(item.similarity_score || 0);
                          const pop = item.track?.popularity;
                          return (
                            <article
                              key={i}
                              style={{ borderRadius: 14, padding: 16, background: "rgba(17,24,39,.4)", border: "1px solid rgba(255,255,255,.10)", transition: "border-color 0.15s" }}
                              onMouseEnter={(e) => { e.currentTarget.style.borderColor = "rgba(139,92,246,.45)"; }}
                              onMouseLeave={(e) => { e.currentTarget.style.borderColor = "rgba(255,255,255,.10)"; }}
                            >
                              <div style={{ display: "flex", alignItems: "flex-start", gap: 14 }}>
                                <div style={{ width: 44, height: 44, borderRadius: 10, flexShrink: 0, background: "rgba(139,92,246,.16)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                                  {item.track?.artwork_url ? (
                                    <img src={item.track.artwork_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" />
                                  ) : (
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: "var(--accent-primary)" }}><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
                                  )}
                                </div>

                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                                    <div style={{ minWidth: 0 }}>
                                      <p style={{ fontSize: 14, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", cursor: "pointer" }} onClick={() => playTrackGlobal(item.track?.title, item.track?.artist, item.track?.artwork_url)}>{item.track?.title}</p>
                                      <p style={{ fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--text-secondary)" }}>{item.track?.artist}</p>
                                    </div>

                                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                                      <div style={{ width: 42, height: 42, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 800, border: "2px solid rgba(139,92,246,.55)", color: "var(--accent-primary)", background: "rgba(139,92,246,.10)" }}>
                                        {score}%
                                      </div>
                                    </div>
                                  </div>

                                  <div style={{ marginTop: 8, fontSize: 11, display: "flex", flexWrap: "wrap", gap: 8, color: "var(--text-dim)" }}>
                                    <span>Pop {pop ?? "—"}</span>
                                    <span>BPM {item.track?.bpm ?? "—"}</span>
                                    <span>Key {item.track?.key ?? "—"}</span>
                                    <span>Energy {item.track?.energy ?? "—"}</span>
                                  </div>

                                  {showReasons && item.reasons?.length > 0 && (
                                    <div style={{ marginTop: 8, display: "flex", flexWrap: "wrap", gap: 6 }}>
                                      {item.reasons.slice(0, 4).map((r: string, j: number) => (
                                        <span key={j} style={{ padding: "3px 8px", borderRadius: 20, fontSize: 11, background: "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.10)", color: "rgba(255,255,255,.75)" }}>
                                          {r}
                                        </span>
                                      ))}
                                    </div>
                                  )}

                                  <div style={{ marginTop: 10, display: "flex", gap: 8 }}>
                                    <button onClick={() => playTrackGlobal(item.track?.title, item.track?.artist, item.track?.artwork_url)} style={{ padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 600, background: "rgba(139,92,246,.15)", border: "1px solid rgba(139,92,246,.25)", color: "#c084fc" }}>
                                      Play
                                    </button>
                                    <button onClick={() => router.push(`/search?q=${encodeURIComponent(`analyze ${item.track?.title} by ${item.track?.artist}`)}`)} style={{ padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 600, background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.12)", color: "var(--text-secondary)" }}>
                                      Analyze
                                    </button>
                                    <button style={{ padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 600, background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.12)", color: "var(--text-secondary)" }}>
                                      Save
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </>
            )}

            {/* ===== ALBUM MODE RESULTS ===== */}
            {isAlbumMode && (
              <>
                {!loading && albumResults.length === 0 && !errorMsg && !seedAlbum && (
                  <div style={{ minHeight: 320, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <div style={{ textAlign: "center", maxWidth: 360 }}>
                      <div style={{ marginBottom: 12, display: "flex", justifyContent: "center" }}>
                        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--text-dim)" }}>
                          <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/>
                        </svg>
                      </div>
                      <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Select a seed album to begin</h3>
                      <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                        Search for an album above, set the follower cap, then discover related underground albums.
                      </p>
                    </div>
                  </div>
                )}

                {!loading && seedAlbum && (
                  <>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
                      <div>
                        <h2 style={{ fontSize: 17, fontWeight: 700 }}>
                          {seedAlbum ? `Albums like ${seedAlbum.name}` : "Results"}
                        </h2>
                        <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>{sortedAlbumResults.length} albums found · Page {albumPage + 1} of {totalAlbumPages}</p>
                      </div>
                      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                        <select
                          value={sortMode}
                          onChange={(e) => setSortMode(e.target.value as SortMode)}
                          style={{ minWidth: 160, padding: "10px 12px", borderRadius: 10, fontSize: 13, fontWeight: 500, background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.12)", color: "var(--text-primary)", outline: "none" }}
                        >
                          <option value="best">By relevance</option>
                          <option value="underground">Lowest followers</option>
                          <option value="popular">Highest followers</option>
                          <option value="similar">Alphabetical</option>
                        </select>
                      </div>
                    </div>

                    {sortedAlbumResults.length === 0 ? (
                      <div style={{ minHeight: 320, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <div style={{ textAlign: "center", maxWidth: 360 }}>
                          <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>No underground albums found</h3>
                          <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 12 }}>
                            Try raising the follower cap or choose a different seed album.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 12 }}>
                        {paginatedAlbums.map((album: any, idx: number) => {
                          const image = album.images?.[album.images.length > 1 ? 1 : 0]?.url;
                          const artistName = album._artist_name || album.artists?.[0]?.name || "Unknown";
                          const followers = album._artist_followers || 0;
                          return (
                            <div
                              key={`${album.id}-${idx}`}
                              style={{
                                borderRadius: 14, padding: 16, textAlign: "center",
                                background: "rgba(17,24,39,.4)", border: "1px solid rgba(255,255,255,.10)",
                                transition: "all 0.15s", color: "inherit",
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.borderColor = "rgba(139,92,246,.45)"; e.currentTarget.style.transform = "translateY(-2px)"; }}
                              onMouseLeave={(e) => { e.currentTarget.style.borderColor = "rgba(255,255,255,.10)"; e.currentTarget.style.transform = "translateY(0)"; }}
                            >
                              <div style={{ width: 120, height: 120, borderRadius: 10, overflow: "hidden", margin: "0 auto 12px", background: "rgba(139,92,246,.1)" }}>
                                {image ? <img src={image} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" /> : (
                                  <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                                    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: "var(--accent-primary)", opacity: 0.5 }}>
                                      <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="12" cy="12" r="4"/>
                                    </svg>
                                  </div>
                                )}
                              </div>
                              <p style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginBottom: 2 }}>{album.name}</p>
                              <p style={{ fontSize: 11, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginBottom: 2 }}>{artistName}</p>
                              <p style={{ fontSize: 10, color: "var(--text-dim)", marginBottom: 4 }}>
                                {album.total_tracks} tracks · {album.release_date?.slice(0, 4) || "?"}
                              </p>
                              <p style={{ fontSize: 10, color: "var(--text-dim)", marginBottom: 4 }}>
                                Artist: {formatFollowers(followers)} followers
                              </p>
                              {(() => {
                                const f = followers;
                                const fColor = f < 10000 ? "#22d3ee" : f < 50000 ? "#34d399" : f < 200000 ? "#fbbf24" : "var(--text-dim)";
                                const fLabel = f < 10000 ? "Hidden Gem" : f < 50000 ? "Underground" : f < 200000 ? "Rising" : "";
                                return fLabel ? (
                                  <p style={{ fontSize: 10, color: fColor, fontWeight: 600, marginBottom: 8 }}>
                                    {fLabel}
                                  </p>
                                ) : <div style={{ marginBottom: 8 }} />;
                              })()}
                              {album.external_urls?.spotify && (
                                <button
                                  onClick={() => {
                                    router.push(`/search?albumName=${encodeURIComponent(album.name)}&albumArtist=${encodeURIComponent(artistName)}&albumId=${album.id}`);
                                  }}
                                  style={{
                                    padding: "5px 12px", borderRadius: 7, fontSize: 10, fontWeight: 600,
                                    background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.12)",
                                    color: "var(--text-secondary)", cursor: "pointer", transition: "all 0.15s",
                                  }}
                                  onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,.12)"; }}
                                  onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,.06)"; }}
                                >
                                  View Album
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Pagination */}
                      {totalAlbumPages > 1 && (
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 20 }}>
                          <button
                            onClick={() => setAlbumPage(Math.max(0, albumPage - 1))}
                            disabled={albumPage === 0}
                            style={{
                              padding: "8px 16px", borderRadius: 8, fontSize: 12, fontWeight: 600,
                              background: albumPage === 0 ? "rgba(255,255,255,.04)" : "rgba(255,255,255,.08)",
                              border: "1px solid rgba(255,255,255,.12)", color: albumPage === 0 ? "var(--text-dim)" : "var(--text-primary)",
                              cursor: albumPage === 0 ? "not-allowed" : "pointer",
                            }}
                          >
                            ← Prev
                          </button>
                          <span style={{ fontSize: 12, color: "var(--text-secondary)", fontWeight: 500 }}>
                            {albumPage + 1} / {totalAlbumPages}
                          </span>
                          <button
                            onClick={() => setAlbumPage(Math.min(totalAlbumPages - 1, albumPage + 1))}
                            disabled={albumPage >= totalAlbumPages - 1}
                            style={{
                              padding: "8px 16px", borderRadius: 8, fontSize: 12, fontWeight: 600,
                              background: albumPage >= totalAlbumPages - 1 ? "rgba(255,255,255,.04)" : "rgba(255,255,255,.08)",
                              border: "1px solid rgba(255,255,255,.12)", color: albumPage >= totalAlbumPages - 1 ? "var(--text-dim)" : "var(--text-primary)",
                              cursor: albumPage >= totalAlbumPages - 1 ? "not-allowed" : "pointer",
                            }}
                          >
                            Next →
                          </button>
                        </div>
                      )}
                      </>
                    )}
                  </>
                )}
              </>
            )}

            {/* ===== ARTIST MODE RESULTS ===== */}
            {!isTrackMode && !isAlbumMode && (
              <>
                {!seedArtist && !loading && artistResults.length === 0 && (
                  <div style={{ minHeight: 320, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <div style={{ textAlign: "center", maxWidth: 360 }}>
                      <div style={{ marginBottom: 12, display: "flex", justifyContent: "center" }}>
                        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--text-dim)" }}>
                          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
                        </svg>
                      </div>
                      <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>Select a seed artist to begin</h3>
                      <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                        Search for an artist above, set the follower cap, then discover related underground artists.
                      </p>
                    </div>
                  </div>
                )}

                {loading && (
                  <div className="underground-results-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 12 }}>
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div key={i} className="animate-pulse" style={{ borderRadius: 14, padding: 20, background: "rgba(255,255,255,.03)", border: "1px solid rgba(255,255,255,.08)", textAlign: "center" }}>
                        <div style={{ width: 64, height: 64, borderRadius: "50%", margin: "0 auto 12px", background: "rgba(255,255,255,.08)" }} />
                        <div style={{ height: 14, width: "70%", borderRadius: 6, margin: "0 auto 8px", background: "rgba(255,255,255,.08)" }} />
                        <div style={{ height: 10, width: "50%", borderRadius: 6, margin: "0 auto", background: "rgba(255,255,255,.06)" }} />
                      </div>
                    ))}
                  </div>
                )}

                {!loading && (seedArtist || artistResults.length > 0) && (
                  <>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, gap: 12, flexWrap: "wrap" }}>
                      <div>
                        <h2 style={{ fontSize: 20, fontWeight: 800 }}>
                          {seedArtist ? `Artists like ${seedArtist.name}` : "Results"}
                        </h2>
                        <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>{sortedArtistResults.length} artists found</p>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <select
                          value={sortMode}
                          onChange={(e) => setSortMode(e.target.value as SortMode)}
                          style={{ minWidth: 160, padding: "10px 12px", borderRadius: 10, fontSize: 13, fontWeight: 500, background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.12)", color: "var(--text-primary)", outline: "none" }}
                        >
                          <option value="best">By relevance</option>
                          <option value="underground">Lowest followers</option>
                          <option value="popular">Highest followers</option>
                          <option value="similar">Alphabetical</option>
                        </select>

                        <button
                          onClick={() => setShowReasons(!showReasons)}
                          style={{ padding: "8px 14px", borderRadius: 8, fontSize: 12, fontWeight: 600, background: showReasons ? "rgba(139,92,246,.18)" : "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.12)", color: "var(--text-secondary)", cursor: "pointer", whiteSpace: "nowrap" }}
                        >
                          {showReasons ? "Hide genres" : "Show genres"}
                        </button>
                      </div>
                    </div>

                    {sortedArtistResults.length === 0 ? (
                      <div style={{ minHeight: 320, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        <div style={{ textAlign: "center", maxWidth: 360 }}>
                          <div style={{ marginBottom: 12, display: "flex", justifyContent: "center" }}>
                            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--text-dim)" }}>
                              <path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>
                            </svg>
                          </div>
                          <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>No underground artists found</h3>
                          <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 12 }}>
                            Try raising the follower cap or choose a different seed artist.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="underground-artist-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: 12 }}>
                        {sortedArtistResults.map((artist: any) => {
                          const followers = artist.spotify_followers ?? artist.fans ?? 0;
                          const picture = artist.spotify_picture || artist.picture;
                          const spotifyUrl = artist.spotify_url || (artist.spotify_id ? `https://open.spotify.com/artist/${artist.spotify_id}` : null);
                          const deezerUrl = artist.link || (artist.id ? `https://www.deezer.com/artist/${artist.id}` : null);
                          const profileUrl = spotifyUrl || deezerUrl;
                          return (
                            <div
                              key={artist.id}
                              style={{
                                borderRadius: 14,
                                padding: 20,
                                textAlign: "center",
                                background: "rgba(17,24,39,.4)",
                                border: "1px solid rgba(255,255,255,.10)",
                                transition: "all 0.15s",
                                color: "inherit",
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.borderColor = "rgba(139,92,246,.45)"; e.currentTarget.style.transform = "translateY(-2px)"; }}
                              onMouseLeave={(e) => { e.currentTarget.style.borderColor = "rgba(255,255,255,.10)"; e.currentTarget.style.transform = "translateY(0)"; }}
                            >
                              <div style={{ width: 72, height: 72, borderRadius: "50%", overflow: "hidden", margin: "0 auto 12px", background: "rgba(139,92,246,.16)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                                {picture ? (
                                  <img src={picture} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" />
                                ) : (
                                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: "var(--accent-primary)" }}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                                )}
                              </div>
                              <p style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginBottom: 4 }}>{artist.name}</p>
                              <p style={{ fontSize: 11, color: "var(--text-dim)", marginBottom: 8 }}>{formatFollowers(followers)} followers</p>
                              {showReasons && artist.genres?.length > 0 && (
                                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 4, marginBottom: 10 }}>
                                  {artist.genres.slice(0, 2).map((g: string, j: number) => (
                                    <span key={j} style={{ padding: "2px 8px", borderRadius: 20, fontSize: 10, background: "rgba(139,92,246,.12)", border: "1px solid rgba(139,92,246,.25)", color: "#c084fc" }}>
                                      {g}
                                    </span>
                                  ))}
                                </div>
                              )}
                              <div style={{ display: "flex", gap: 6, justifyContent: "center", marginTop: 8 }}>
                                <button
                                  onClick={() => drillDownArtist(artist)}
                                  style={{
                                    padding: "6px 14px", borderRadius: 8, fontSize: 11, fontWeight: 600,
                                    background: "linear-gradient(135deg, rgba(147,51,234,0.7), rgba(109,40,217,0.7))",
                                    border: "1px solid rgba(139,92,246,.4)", color: "#fff", cursor: "pointer",
                                    transition: "all 0.15s", whiteSpace: "nowrap",
                                  }}
                                  onMouseEnter={(e) => { e.currentTarget.style.background = "linear-gradient(135deg, rgba(147,51,234,0.9), rgba(109,40,217,0.9))"; }}
                                  onMouseLeave={(e) => { e.currentTarget.style.background = "linear-gradient(135deg, rgba(147,51,234,0.7), rgba(109,40,217,0.7))"; }}
                                >
                                  Find Similar
                                </button>
                                <button
                                  onClick={() => {
                                    const spotifyId = artist.spotify_id || null;
                                    router.push("/search");
                                    setTimeout(() => {
                                      (window as any).__openArtistProfile?.(spotifyId, artist.name);
                                    }, 500);
                                  }}
                                  style={{
                                    padding: "6px 14px", borderRadius: 8, fontSize: 11, fontWeight: 600,
                                    background: "rgba(255,255,255,.06)",
                                    border: "1px solid rgba(255,255,255,.15)", color: "var(--text-secondary)",
                                    cursor: "pointer", transition: "all 0.15s",
                                    display: "inline-flex", alignItems: "center", gap: 4, whiteSpace: "nowrap",
                                  }}
                                  onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,.12)"; e.currentTarget.style.color = "#fff"; }}
                                  onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,.06)"; e.currentTarget.style.color = "var(--text-secondary)"; }}
                                >
                                  View Profile
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </section>
        </div>
      </div>

      {showHow && (
        <div style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(0,0,0,.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onClick={() => setShowHow(false)}>
          <div style={{ width: "100%", maxWidth: 400, borderRadius: 16, padding: 24, background: "var(--bg-surface)", border: "1px solid var(--border-subtle)" }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 8 }}>
              {isTrackMode ? "How Underground works" : isAlbumMode ? "How Album Discovery works" : "How Artist Discovery works"}
            </h3>
            <ol style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6, paddingLeft: 18, marginBottom: 16 }}>
              {isTrackMode ? (
                <>
                  <li>Pick a seed track or tap a suggestion pill to start instantly</li>
                  <li>Dial the follower cap slider to control how underground you go</li>
                  <li>Hit Discover Gems to find sonically similar hidden tracks</li>
                  <li>Sort results by relevance, lowest/highest followers, or alphabetical</li>
                </>
              ) : isAlbumMode ? (
                <>
                  <li>Pick a seed album or tap a suggestion pill to start instantly</li>
                  <li>Dial the follower cap slider to filter by artist obscurity</li>
                  <li>Hit Discover to find deep cuts from related underground artists</li>
                  <li>Sort results and page through discoveries — click View Album to explore</li>
                </>
              ) : (
                <>
                  <li>Pick a seed artist or tap a suggestion pill to start instantly</li>
                  <li>Dial the follower cap slider to filter by obscurity</li>
                  <li>Hit Discover to find related underground artists</li>
                  <li>Sort results, then Find Similar to go deeper or View Profile to explore</li>
                </>
              )}
            </ol>
            <button onClick={() => setShowHow(false)} style={{ padding: "10px 24px", borderRadius: 10, fontSize: 13, fontWeight: 700, background: "var(--accent-primary)", color: "white", border: "none", cursor: "pointer" }}>Got it</button>
          </div>
        </div>
      )}
    </div>
  );
}
