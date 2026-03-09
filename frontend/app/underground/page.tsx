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
    <div style={{ background: "var(--bg-primary)", minHeight: "100dvh" }}>
      <Nav />

      <div style={{ maxWidth: 880, margin: "0 auto", padding: "24px 16px 120px" }}>
        {/* Header */}
        <div style={{ marginBottom: 24, display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.02em" }}>Underground Discovery</h1>
            <p style={{ fontSize: 14, marginTop: 4, color: "var(--text-secondary)" }}>
              Find hidden gems that match the vibe of any song
            </p>
          </div>
          <button
            onClick={() => setShowHow(true)}
            style={{ padding: "8px 14px", borderRadius: 10, fontSize: 12, fontWeight: 600, background: "var(--bg-surface)", border: "1px solid var(--border-subtle)", color: "var(--text-secondary)", whiteSpace: "nowrap", flexShrink: 0 }}
          >
            How it works
          </button>
        </div>

        {/* Workspace grid */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 20 }}>
          {/* Controls rail */}
          <aside>
            <div style={{ borderRadius: 16, padding: 20, background: "var(--bg-surface)", border: "1px solid var(--border-subtle)" }}>
              {/* Seed Track */}
              <section>
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                  <span style={{ width: 26, height: 26, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, background: "rgba(139,92,246,.18)", color: "var(--accent-primary)" }}>1</span>
                  <h3 style={{ fontSize: 13, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Seed Track</h3>
                </div>
                <p style={{ fontSize: 12, marginBottom: 8, color: "var(--text-dim)" }}>Pick the song whose vibe you want to clone underground.</p>

                {!seedTrack ? (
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
                )}
              </section>

              <div style={{ height: 1, margin: "20px 0", background: "rgba(255,255,255,.08)" }} />

              {/* Underground filter */}
              <section>
                {(() => {
                  const pct = maxFollowers / 1_000_000;
                  // Color stops: deep violet → electric purple → hot pink → amber → red
                  const gradientColors = [
                    { at: 0, r: 88, g: 28, b: 235 },    // deep violet
                    { at: 0.25, r: 139, g: 92, b: 246 }, // purple
                    { at: 0.5, r: 236, g: 72, b: 153 },  // hot pink
                    { at: 0.75, r: 245, g: 158, b: 11 }, // amber
                    { at: 1, r: 239, g: 68, b: 68 },     // red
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

                      {/* Custom gradient track */}
                      <div style={{ padding: "0 2px", position: "relative" }}>
                        {/* Track background (full gradient) */}
                        <div style={{ position: "relative", height: 6, borderRadius: 3, background: "rgba(255,255,255,.08)", overflow: "visible" }}>
                          {/* Filled portion */}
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
                          {/* Thumb indicator */}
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
                        {/* Invisible range input overlaid for interaction */}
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

                      {/* Scale labels */}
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
                  onClick={discover}
                  disabled={loading || !seedTrack}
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
                    background: seedTrack ? "var(--accent-primary)" : "rgba(255,255,255,.08)",
                    color: seedTrack ? "white" : "var(--text-dim)",
                    border: "1px solid rgba(255,255,255,.10)",
                    cursor: seedTrack ? "pointer" : "not-allowed",
                  }}
                >
                  {loading ? <><span className="animate-spin" style={{ width: 18, height: 18, border: "2px solid white", borderTopColor: "transparent", borderRadius: "50%", display: "inline-block" }} />Scanning...</> : "Discover Gems"}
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
                <button onClick={discover} className="text-xs font-semibold" style={{ color: "#fca5a5" }}>Retry</button>
              </div>
            )}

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
                    </select>

                    <button
                      onClick={() => setShowReasons((s) => !s)}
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
                            <div style={{ width: 44, height: 44, borderRadius: 10, flexShrink: 0, background: "rgba(139,92,246,.16)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: "var(--accent-primary)" }}><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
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
          </section>
        </div>
      </div>

      {showHow && (
        <div style={{ position: "fixed", inset: 0, zIndex: 100, background: "rgba(0,0,0,.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onClick={() => setShowHow(false)}>
          <div style={{ width: "100%", maxWidth: 400, borderRadius: 16, padding: 24, background: "var(--bg-surface)", border: "1px solid var(--border-subtle)" }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ fontSize: 17, fontWeight: 700, marginBottom: 8 }}>How Underground works</h3>
            <ol style={{ fontSize: 13, color: "var(--text-secondary)", lineHeight: 1.6, paddingLeft: 18, marginBottom: 16 }}>
              <li>Search and select a seed track</li>
              <li>Set a max follower cap to control obscurity</li>
              <li>Hit Discover to find sonically similar underground artists</li>
            </ol>
            <button onClick={() => setShowHow(false)} style={{ padding: "10px 24px", borderRadius: 10, fontSize: 13, fontWeight: 700, background: "var(--accent-primary)", color: "white", border: "none", cursor: "pointer" }}>Got it</button>
          </div>
        </div>
      )}
    </div>
  );
}
