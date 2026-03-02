"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { playTrackGlobal } from "@/components/PlayableTrack";
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
import { useRouter } from "next/navigation";

type SortMode = "best" | "underground" | "similar";

export default function UndergroundPage() {
  const [maxFollowers, setMaxFollowers] = useState(250000);
  const [results, setResults] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [spotifyResults, setSpotifyResults] = useState<any[]>([]);
  const [seedTrack, setSeedTrack] = useState<any>(null);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searching, setSearching] = useState(false);

  const [sortMode, setSortMode] = useState<SortMode>("best");
  const [showReasons, setShowReasons] = useState(true);
  const [showHow, setShowHow] = useState(false);

  const searchTimeout = useRef<any>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!api.getToken()) {
      router.push("/login?redirect=/underground");
      return;
    }
  }, [router]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setShowDropdown(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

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

  const resetAll = () => {
    setSeedTrack(null);
    setSearchQuery("");
    setSpotifyResults([]);
    setShowDropdown(false);
    setResults(null);
    setErrorMsg("");
    setMaxFollowers(250000);
    setSortMode("best");
    setShowReasons(true);
  };

  const formatFollowers = (n: number) => {
    if (n >= 1_000_000) return "1M";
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

    // most underground: lower popularity first
    return list.sort((a, b) => (a.track?.popularity || 999) - (b.track?.popularity || 999));
  }, [results, sortMode]);

  return (
    <div className="min-h-screen noise" style={{ background: "var(--bg-primary)" }}>
      <Nav />

      <div className="max-w-[1440px] mx-auto px-8 py-10 md:px-6 md:py-8 sm:px-4 sm:py-6">
        {/* Header */}
        <div className="mb-8 md:mb-6 sm:mb-5 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl md:text-2xl font-black tracking-tight">Underground Discovery</h1>
            <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
              Find hidden gems that match the vibe of any song—filtered by popularity.
            </p>
            <p className="text-xs mt-1" style={{ color: "var(--text-dim)" }}>
              Lower follower cap = deeper underground.
            </p>
          </div>
          <button
            onClick={() => setShowHow(true)}
            className="px-3 py-2 rounded-lg text-xs font-semibold"
            style={{ background: "var(--bg-surface)", border: "1px solid var(--border-subtle)", color: "var(--text-secondary)" }}
          >
            How it works
          </button>
        </div>

        {/* Workspace grid */}
        <div className="grid grid-cols-[420px_1fr] gap-8 items-start max-[1024px]:grid-cols-1 max-[1024px]:gap-6 max-[640px]:gap-5">
          {/* Controls rail */}
          <aside className="lg:sticky lg:top-6">
            <div className="rounded-3xl p-6 sm:p-5 space-y-6 sm:space-y-5" style={{ background: "var(--bg-surface)", border: "1px solid var(--border-subtle)", backdropFilter: "blur(8px)" }}>
              {/* Seed Track */}
              <section>
                <div className="flex items-center gap-3 mb-3">
                  <span className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold" style={{ background: "rgba(139,92,246,.18)", color: "var(--accent-primary)" }}>1</span>
                  <h3 className="text-sm font-semibold uppercase tracking-wide">Seed Track</h3>
                </div>
                <p className="text-xs mb-2" style={{ color: "var(--text-dim)" }}>Pick the song whose vibe you want to clone underground.</p>

                {!seedTrack ? (
                  <div ref={dropdownRef} className="relative">
                    <div className="relative">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="absolute left-4 top-1/2 -translate-y-1/2" style={{ color: "var(--text-dim)" }}>
                        <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                      </svg>
                      <input
                        value={searchQuery}
                        onChange={(e) => handleSearchInput(e.target.value)}
                        onFocus={() => spotifyResults.length > 0 && setShowDropdown(true)}
                        placeholder="Search any song on Spotify..."
                        className="w-full rounded-xl py-3.5 px-4 text-sm outline-none"
                        style={{ paddingLeft: "44px", background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)", color: "var(--text-primary)" }}
                      />
                      {searching && <div className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 border-2 border-violet-400 border-t-transparent rounded-full animate-spin" />}
                    </div>

                    {showDropdown && spotifyResults.length > 0 && (
                      <div className="absolute left-0 right-0 mt-1 rounded-xl overflow-hidden z-40" style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-subtle)", boxShadow: "0 12px 24px rgba(0,0,0,.3)" }}>
                        {spotifyResults.map((track: any, i: number) => (
                          <button
                            key={track.id}
                            onClick={() => selectSeed(track)}
                            className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-white/[0.05]"
                            style={{ borderBottom: i < spotifyResults.length - 1 ? "1px solid rgba(255,255,255,.05)" : "none" }}
                          >
                            <div className="w-9 h-9 rounded-lg overflow-hidden shrink-0" style={{ background: "rgba(139,92,246,.12)" }}>
                              {track.album?.images?.[2] ? <img src={track.album.images[2].url} alt="" className="w-full h-full object-cover" loading="lazy" /> : null}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm truncate cursor-pointer hover:underline" onClick={(e) => { e.stopPropagation(); playTrackGlobal(track.name, track.artists?.map((a: any) => a.name).join(", "), track.album?.images?.[0]?.url); }}>{track.name}</p>
                              <p className="text-xs truncate" style={{ color: "var(--text-dim)" }}>{track.artists?.map((a: any) => a.name).join(", ")}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl flex items-center gap-4" style={{ border: "1px solid rgba(255,255,255,.10)", background: "rgba(255,255,255,.04)" }}>
                    <div className="w-12 h-12 rounded-lg shrink-0" style={{ background: "rgba(139,92,246,.18)" }} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold truncate">{seedTrack.title}</p>
                      <p className="text-xs truncate" style={{ color: "var(--text-dim)" }}>{seedTrack.artist}</p>
                    </div>
                    <button onClick={() => { setSeedTrack(null); setResults(null); }} className="p-2 rounded-lg hover:bg-white/5" style={{ color: "var(--text-dim)" }}>✕</button>
                  </div>
                )}
              </section>

              <div className="h-px my-6 sm:my-5" style={{ background: "rgba(255,255,255,.08)" }} />

              {/* Underground filter */}
              <section>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-sm font-semibold uppercase tracking-wide">Underground Filter</h3>
                  <span className="text-sm font-semibold" style={{ color: "var(--accent-primary)" }}>Max Followers: {formatFollowers(maxFollowers)}</span>
                </div>

                <div className="mb-5">
                  <span className="px-3 py-1 rounded-full text-xs" style={{ background: "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.10)", color: "var(--text-secondary)" }}>
                    {tierLabel()}
                  </span>
                </div>

                <div className="px-1">
                  <input
                    type="range"
                    min={0}
                    max={1000000}
                    step={25000}
                    value={maxFollowers}
                    onChange={(e) => setMaxFollowers(Number(e.target.value))}
                    className="w-full underground-slider"
                  />

                  <div className="relative w-full h-3 mt-1">
                    {Array.from({ length: 41 }, (_, i) => i * 25000).map((val) => (
                      <div key={val} className="absolute" style={{ left: `${(val / 1000000) * 100}%`, transform: "translateX(-50%)" }}>
                        <div style={{ width: "1px", height: val % 250000 === 0 ? "8px" : "4px", background: val <= maxFollowers ? "rgba(139,92,246,.6)" : "rgba(255,255,255,.16)" }} />
                      </div>
                    ))}
                  </div>

                  <div className="relative w-full mt-0.5 max-[768px]:hidden">
                    {[0, 250000, 500000, 750000, 1000000].map((val) => (
                      <span key={val} className="absolute text-[10px] font-mono" style={{ left: `${(val / 1000000) * 100}%`, transform: "translateX(-50%)", color: "var(--text-dim)" }}>
                        {val === 0 ? "0" : formatFollowers(val)}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap gap-2">
                  {[25000, 100000, 250000, 1000000].map((v) => (
                    <button
                      key={v}
                      onClick={() => setMaxFollowers(v)}
                      className="py-2 px-3 rounded-full text-xs font-semibold"
                      style={{
                        border: "1px solid rgba(255,255,255,.10)",
                        background: maxFollowers === v ? "rgba(139,92,246,.18)" : "rgba(255,255,255,.05)",
                        color: maxFollowers === v ? "var(--text-primary)" : "var(--text-secondary)",
                      }}
                    >
                      {formatFollowers(v)}
                    </button>
                  ))}
                </div>
              </section>

              {/* CTA */}
              <section className="mt-6">
                <button
                  onClick={discover}
                  disabled={loading || !seedTrack}
                  className="w-full px-6 py-3.5 rounded-2xl text-sm font-bold flex items-center justify-center gap-3"
                  style={{
                    background: seedTrack ? "var(--accent-primary)" : "rgba(255,255,255,.08)",
                    color: seedTrack ? "white" : "var(--text-dim)",
                    border: "1px solid rgba(255,255,255,.10)",
                    cursor: seedTrack ? "pointer" : "not-allowed",
                  }}
                >
                  {loading ? <><span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />Scanning underground...</> : "Discover Gems"}
                </button>
                <button
                  onClick={resetAll}
                  className="w-full mt-3 px-6 py-3 rounded-2xl text-sm font-semibold"
                  style={{ background: "transparent", border: "1px solid rgba(255,255,255,.12)", color: "var(--text-secondary)" }}
                >
                  Reset
                </button>
              </section>
            </div>
          </aside>

          {/* Results panel */}
          <section className="rounded-3xl p-6" style={{ background: "var(--bg-surface)", border: "1px solid var(--border-subtle)", backdropFilter: "blur(8px)" }}>
            {/* Error */}
            {errorMsg && (
              <div className="mb-4 p-3 rounded-xl flex items-center justify-between" style={{ background: "rgba(239,68,68,.14)", border: "1px solid rgba(239,68,68,.35)" }}>
                <p className="text-sm" style={{ color: "#fecaca" }}>{errorMsg}</p>
                <button onClick={discover} className="text-xs font-semibold" style={{ color: "#fca5a5" }}>Retry</button>
              </div>
            )}

            {!seedTrack && !loading && !results && (
              <div className="min-h-[520px] flex items-center justify-center">
                <div className="text-center max-w-md">
                  <div className="text-4xl mb-3">🧭</div>
                  <h3 className="text-2xl font-bold mb-2">Select a seed track to begin</h3>
                  <p className="text-sm mb-4" style={{ color: "var(--text-secondary)" }}>
                    Pick any song in the Controls panel, set the follower cap, then run discovery.
                  </p>
                </div>
              </div>
            )}

            {loading && (
              <div className="space-y-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="rounded-2xl p-5 animate-pulse" style={{ background: "rgba(255,255,255,.03)", border: "1px solid rgba(255,255,255,.08)" }}>
                    <div className="h-5 w-44 rounded mb-2" style={{ background: "rgba(255,255,255,.08)" }} />
                    <div className="h-4 w-72 rounded mb-3" style={{ background: "rgba(255,255,255,.06)" }} />
                    <div className="h-8 w-full rounded" style={{ background: "rgba(255,255,255,.06)" }} />
                  </div>
                ))}
              </div>
            )}

            {!loading && seedTrack && results && (
              <>
                <div className="flex items-center justify-between mb-6 gap-3 flex-wrap">
                  <div>
                    <h2 className="text-2xl font-black">Results</h2>
                    <p className="text-sm" style={{ color: "var(--text-secondary)" }}>{sortedResults.length} matches</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={sortMode}
                      onChange={(e) => setSortMode(e.target.value as SortMode)}
                      className="input"
                      style={{ minWidth: 170, padding: "10px 12px" }}
                    >
                      <option value="best">Best match</option>
                      <option value="underground">Most underground</option>
                      <option value="similar">Most similar</option>
                    </select>

                    <button
                      onClick={() => setShowReasons((s) => !s)}
                      className="px-3 py-2 rounded-lg text-xs font-semibold"
                      style={{ background: showReasons ? "rgba(139,92,246,.18)" : "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.12)", color: "var(--text-secondary)" }}
                    >
                      {showReasons ? "Hide reasons" : "Show reasons"}
                    </button>
                  </div>
                </div>

                {sortedResults.length === 0 ? (
                  <div className="min-h-[520px] flex items-center justify-center">
                    <div className="text-center max-w-md">
                      <div className="text-4xl mb-3">🎧</div>
                      <h3 className="text-2xl font-bold mb-2">No matches found</h3>
                      <p className="text-sm mb-4" style={{ color: "var(--text-secondary)" }}>
                        Try raising max followers or choose a different seed track.
                      </p>
                      <div className="flex justify-center gap-2 text-xs">
                        <span className="px-3 py-1 rounded-full" style={{ background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.12)" }}>Try raising follower cap</span>
                        <span className="px-3 py-1 rounded-full" style={{ background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.12)" }}>Try different seed</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {sortedResults.map((item: any, i: number) => {
                      const score = Math.round(item.similarity_score || 0);
                      const pop = item.track?.popularity;
                      return (
                        <article
                          key={i}
                          className="rounded-2xl p-5 sm:p-4 transition-all"
                          style={{ background: "rgba(17,24,39,.4)", border: "1px solid rgba(255,255,255,.10)" }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.transform = "translateY(-2px)";
                            e.currentTarget.style.borderColor = "rgba(139,92,246,.45)";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.transform = "translateY(0px)";
                            e.currentTarget.style.borderColor = "rgba(255,255,255,.10)";
                          }}
                        >
                          <div className="flex items-start gap-4">
                            <div className="w-12 h-12 rounded-xl shrink-0" style={{ background: "rgba(139,92,246,.16)" }} />

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                  <p className="text-sm font-bold truncate cursor-pointer hover:underline" onClick={() => playTrackGlobal(item.track?.title, item.track?.artist, item.track?.artwork_url)}>{item.track?.title}</p>
                                  <p className="text-xs truncate" style={{ color: "var(--text-secondary)" }}>{item.track?.artist}</p>
                                </div>

                                <div className="text-right shrink-0">
                                  <div className="w-12 h-12 rounded-full flex items-center justify-center text-sm font-black" style={{ border: "2px solid rgba(139,92,246,.55)", color: "var(--accent-primary)", background: "rgba(139,92,246,.10)" }}>
                                    {score}%
                                  </div>
                                  <p className="text-[10px] mt-1" style={{ color: "var(--text-dim)" }}>match</p>
                                </div>
                              </div>

                              <div className="mt-2 text-xs flex flex-wrap gap-2" style={{ color: "var(--text-dim)" }}>
                                <span>Popularity: {pop ?? "—"}</span>
                                <span>•</span>
                                <span>BPM: {item.track?.bpm ?? "—"}</span>
                                <span>•</span>
                                <span>Key: {item.track?.key ?? "—"}</span>
                                <span>•</span>
                                <span>Energy: {item.track?.energy ?? "—"}</span>
                              </div>

                              {showReasons && item.reasons?.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                  {item.reasons.slice(0, 4).map((r: string, j: number) => (
                                    <span key={j} className="px-2 py-1 rounded-full text-[11px]" style={{ background: "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.10)", color: "rgba(255,255,255,.75)" }}>
                                      {r}
                                    </span>
                                  ))}
                                </div>
                              )}

                              <div className="mt-3 flex gap-2">
                                <button onClick={() => playTrackGlobal(item.track?.title, item.track?.artist, item.track?.artwork_url)} className="px-3 py-2 rounded-lg text-xs font-semibold" style={{ background: "rgba(139,92,246,.15)", border: "1px solid rgba(139,92,246,.25)", color: "#c084fc" }}>
                                  ▶ Play
                                </button>
                                <button onClick={() => router.push(`/search?q=${encodeURIComponent(`analyze ${item.track?.title} by ${item.track?.artist}`)}`)} className="px-3 py-2 rounded-lg text-xs font-semibold" style={{ background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.12)", color: "var(--text-secondary)" }}>
                                  Analyze
                                </button>
                                <button className="px-3 py-2 rounded-lg text-xs font-semibold" style={{ background: "rgba(255,255,255,.06)", border: "1px solid rgba(255,255,255,.12)", color: "var(--text-secondary)" }}>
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
          </section>
        </div>
      </div>

      {showHow && (
        <div className="fixed inset-0 z-[100] bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl p-5" style={{ background: "var(--bg-surface)", border: "1px solid var(--border-subtle)" }}>
            <h3 className="text-lg font-bold mb-2">How Underground works</h3>
            <p className="text-sm mb-3" style={{ color: "var(--text-secondary)" }}>
              Choose a seed track, set a follower cap, then scan. Lower cap finds deeper cuts; higher cap finds broader matches.
            </p>
            <button onClick={() => setShowHow(false)} className="btn-primary">Got it</button>
          </div>
        </div>
      )}
    </div>
  );
}
