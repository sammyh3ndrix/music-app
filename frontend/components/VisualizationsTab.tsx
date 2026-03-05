"use client";

import React, { useState, useEffect } from "react";
import { api } from "@/lib/api";

// --- VizImage — fetches image with auth header ---
const VizImage = ({ url, alt, vizKey, token, onLoaded, loaded }: { url: string; alt: string; vizKey: string; token: string; onLoaded: () => void; loaded: boolean }) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const resp = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const blob = await resp.blob();
        if (!cancelled) {
          const objUrl = URL.createObjectURL(blob);
          setBlobUrl(objUrl);
          onLoaded();
        }
      } catch {
        if (!cancelled) setError(true);
      }
    })();
    return () => { cancelled = true; };
  }, [url, token]);

  if (error) return <div className="p-6 text-center text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>Failed to load visualization</div>;
  if (!blobUrl) return null;

  return <img src={blobUrl} alt={alt} className="w-full transition-opacity duration-300" style={{ opacity: loaded ? 1 : 0, maxHeight: "360px", objectFit: "contain", borderRadius: "10px" }} />;
};

// --- Visualizations Tab ---
const VisualizationsTab = ({ results, features, sections }: { results: any; features: any; sections: any }) => {
  const [loadedViz, setLoadedViz] = useState<Record<string, boolean>>({});

  const vizUrls = results?.visualizations || {};
  const uploadId = results?.upload?.id;
  const trackId = results?.track?.id;
  const audioSource = results?.audio_source;
  const hasViz = Object.keys(vizUrls).length > 0 || uploadId || !!trackId;

  const API = "/api";
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;

  const vizTypes = [
    { key: "spectrogram", label: "Mel Spectrogram", desc: "Frequency content over time — see where energy lives across the spectrum", icon: "" },
    { key: "chromagram", label: "Chromagram", desc: "Pitch classes (C–B) over time — reveals harmonic and melodic patterns", icon: "" },
    { key: "waveform", label: "Waveform", desc: "Raw amplitude — shows dynamics, structure, and loudness envelope", icon: "" },
    { key: "onset", label: "Onset Strength", desc: "Attack transients — where beats, hits, and note attacks land", icon: "" },
    { key: "tempogram", label: "Tempogram", desc: "Tempo variation over time — shows if the beat is steady or shifting", icon: "" },
    { key: "harmonic_percussive", label: "Harmonic vs Percussive", desc: "Separates melodic content from rhythmic hits", icon: "" },
    { key: "frequency_bands", label: "Frequency Bands", desc: "Energy distribution across sub-bass, bass, mids, and highs", icon: "" },
    { key: "spectral_contrast", label: "Spectral Contrast", desc: "Peaks vs valleys in each frequency band — tonal richness", icon: "" },
  ];

  const getVizUrl = (vizType: string) => {
    if (vizUrls[vizType]) return `${API}${vizUrls[vizType]}`;
    if (uploadId) return `${API}/viz/upload/${uploadId}/${vizType}`;
    if (trackId) return `${API}/viz/track/${trackId}/${vizType}`;
    return null;
  };

  if (!hasViz) {
    return (
      <div className="p-8 text-center rounded-2xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}>
        <div className="text-4xl mb-4">Audio</div>
        <h3 className="text-xl font-bold mb-2">No Audio Source Available</h3>
        <p className="text-sm" style={{ color: "rgba(255,255,255,0.5)" }}>
          This track doesn't have a preview URL or local audio file.
          <br />Try a different track, or upload your own audio for full visualizations.
        </p>
      </div>
    );
  }

  // Enhanced feature cards from librosa analysis
  const featureCards = [
    features.bpm && { label: "BPM", value: Math.round(features.bpm), color: "#a855f7" },
    features.key && { label: "Key", value: `${features.key} ${features.mode || ""}`.trim(), color: "#6366f1" },
    features.valence != null && { label: "Valence", value: `${Math.round(features.valence * 100)}%`, color: "#22c55e" },
    features.arousal != null && { label: "Arousal", value: `${Math.round(features.arousal * 100)}%`, color: "#ef4444" },
    features.onset_density && { label: "Onset Density", value: `${features.onset_density}/s`, color: "#f97316" },
    features.tempo_stability != null && { label: "Tempo Stability", value: `${Math.round(features.tempo_stability * 100)}%`, color: "#3b82f6" },
    features.harmonic_percussive_ratio != null && { label: "H/P Ratio", value: features.harmonic_percussive_ratio.toFixed(2), color: "#c084fc" },
    features.vocal_presence != null && { label: "Vocal Presence", value: `${Math.round(Math.min(features.vocal_presence, 1) * 100)}%`, color: "#14b8a6" },
  ].filter(Boolean) as { label: string; value: string | number; color: string }[];

  return (
    <div className="space-y-4">
      {trackId && audioSource && (
        <div className="p-3 rounded-xl" style={{ background: "rgba(59,130,246,0.10)", border: "1px solid rgba(59,130,246,0.25)" }}>
          <div className="text-xs font-bold" style={{ color: "#93c5fd" }}>
            Audio Source: {String(audioSource.provider || "unknown")} {audioSource.confidence != null ? `(${Math.round(Number(audioSource.confidence) * 100)}% match)` : ""}
          </div>
          {audioSource.reason && (
            <div className="text-[11px] mt-1" style={{ color: "rgba(255,255,255,0.6)" }}>Match details: {audioSource.reason}</div>
          )}
        </div>
      )}
      {/* Quick Stats Bar */}
      {featureCards.length > 0 && (
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
          {featureCards.map((card) => (
            <div key={card.label} className="text-center p-3 rounded-xl" style={{
              background: `${card.color}10`,
              border: `1px solid ${card.color}25`,
            }}>
              <div className="text-xl font-bold" style={{ color: card.color }}>{card.value}</div>
              <div className="text-xs font-bold mt-0.5" style={{ color: "rgba(255,255,255,0.55)" }}>{card.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Frequency Profile Bar (if available) */}
      {features.freq_profile && (
        <div className="p-4 rounded-xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <div className="text-xs font-bold uppercase tracking-wider mb-3" style={{ color: "rgba(168,85,247,0.6)" }}>Frequency Signature</div>
          <div className="flex h-6 rounded-full overflow-hidden gap-px">
            {[
              { key: "sub_bass", label: "Sub-Bass", color: "#7c3aed" },
              { key: "bass", label: "Bass", color: "#8b5cf6" },
              { key: "mids", label: "Mids", color: "#a855f7" },
              { key: "highs", label: "Highs", color: "#c084fc" },
            ].map((band) => {
              const pct = (features.freq_profile[band.key] || 0) * 100;
              return pct > 1 ? (
                <div key={band.key} className="flex items-center justify-center text-[9px] font-bold text-white/90 transition-all"
                  style={{ width: `${pct}%`, background: band.color, minWidth: pct > 5 ? undefined : "20px" }}
                  title={`${band.label}: ${pct.toFixed(1)}%`}>
                  {pct > 8 ? `${band.label} ${pct.toFixed(0)}%` : ""}
                </div>
              ) : null;
            })}
          </div>
          <div className="flex justify-between mt-1.5">
            <span className="text-[9px]" style={{ color: "rgba(255,255,255,0.3)" }}>20 Hz</span>
            <span className="text-[9px]" style={{ color: "rgba(255,255,255,0.3)" }}>16 kHz</span>
          </div>
        </div>
      )}

      {/* Visualization Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {vizTypes.map((viz) => {
          const url = getVizUrl(viz.key);
          if (!url) return null;
          return (
            <div key={viz.key} className="rounded-2xl overflow-hidden transition-all" style={{
              background: "rgba(18,18,22,0.95)",
              border: "1px solid rgba(255,255,255,0.08)",
            }}>
              <div className="w-full flex items-center justify-between p-4" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                <div className="flex items-center gap-3">
                  {viz.icon ? <span className="text-xl">{viz.icon}</span> : null}
                  <div className="text-left">
                    <div className="text-base font-bold">{viz.label}</div>
                    <div className="text-sm" style={{ color: "rgba(255,255,255,0.62)", lineHeight: 1.45 }}>{viz.desc}</div>
                  </div>
                </div>
              </div>

              <div className="px-3 pb-3 pt-2">
                <div className="relative rounded-xl overflow-hidden" style={{ background: "#0a0a0e", minHeight: "180px", maxHeight: "360px" }}>
                  {!loadedViz[viz.key] && (
                    <div className="absolute inset-0 flex items-center justify-center" style={{ background: "linear-gradient(90deg, rgba(168,85,247,0.06), rgba(99,102,241,0.10), rgba(168,85,247,0.06))", animation: "pulse 1.6s ease-in-out infinite" }}>
                      <div className="w-[70%] h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.10)" }}>
                        <div className="h-full" style={{ width: "100%", background: "linear-gradient(90deg, #6366f1, #a855f7)", animation: "pulse 1.2s ease-in-out infinite" }} />
                      </div>
                    </div>
                  )}
                  <VizImage url={url} alt={viz.label} vizKey={viz.key} token={token || ""} onLoaded={() => setLoadedViz(prev => ({ ...prev, [viz.key]: true }))} loaded={!!loadedViz[viz.key]} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Section Data Cards */}
      {sections.source_separation?.data && (
        <div className="p-5 rounded-2xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <h4 className="text-sm font-bold uppercase tracking-wider mb-3" style={{ color: "rgba(168,85,247,0.6)" }}>Source Separation</h4>
          <div className="grid grid-cols-2 gap-3">
            {sections.source_separation.data.dominant && (
              <div className="p-3 rounded-xl" style={{ background: "rgba(168,85,247,0.05)" }}>
                <div className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>Dominant</div>
                <div className="text-sm font-bold mt-1">{sections.source_separation.data.dominant}</div>
              </div>
            )}
            {sections.source_separation.data.vocal_label && (
              <div className="p-3 rounded-xl" style={{ background: "rgba(168,85,247,0.05)" }}>
                <div className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>Vocals</div>
                <div className="text-sm font-bold mt-1">{sections.source_separation.data.vocal_label}</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Structure Timeline */}
      {sections.structure?.data?.boundaries && sections.structure.data.boundaries.length > 0 && (
        <div className="p-5 rounded-2xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <h4 className="text-sm font-bold uppercase tracking-wider mb-3" style={{ color: "rgba(168,85,247,0.6)" }}>
            Song Structure ({sections.structure.data.num_sections} sections)
          </h4>
          <div className="flex h-8 rounded-full overflow-hidden gap-0.5">
            {(() => {
              const bounds = sections.structure.data.boundaries as number[];
              const dur = features.duration_sec || bounds[bounds.length - 1] || 1;
              const colors = ["#7c3aed", "#a855f7", "#6366f1", "#c084fc", "#8b5cf6", "#4c1d95"];
              return bounds.map((b: number, i: number) => {
                const next = bounds[i + 1] || dur;
                const pct = ((next - b) / dur) * 100;
                return (
                  <div key={i} className="flex items-center justify-center text-[9px] font-bold text-white/70"
                    style={{ width: `${pct}%`, background: colors[i % colors.length], minWidth: "2px" }}
                    title={`Section ${i + 1}: ${b.toFixed(1)}s – ${next.toFixed(1)}s`}>
                    {pct > 8 ? `${b.toFixed(0)}s` : ""}
                  </div>
                );
              });
            })()}
          </div>
          <div className="flex justify-between mt-1.5">
            <span className="text-[9px]" style={{ color: "rgba(255,255,255,0.3)" }}>0:00</span>
            <span className="text-[9px]" style={{ color: "rgba(255,255,255,0.3)" }}>
              {features.duration_sec ? `${Math.floor(features.duration_sec / 60)}:${String(Math.floor(features.duration_sec % 60)).padStart(2, "0")}` : ""}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

const LyricalTab = ({ track, features, sections }: { track: any; features: any; sections: any }) => {
  const [lyricsData, setLyricsData] = useState<any>(null);
  const [lyricsLoading, setLyricsLoading] = useState(false);
  const [geniusData, setGeniusData] = useState<any>(null);

  useEffect(() => {
    const fetchLyrics = async () => {
      setLyricsLoading(true);
      try {
        // Fetch from Genius
        const primaryArtist = String(track.artist || "").split(",")[0].replace(/\s*feat\..*/i, "").trim();
        const cleanTitle = String(track.title || "").replace(/\(feat\.[^)]+\)/ig, "").trim();
        const genius: any = await api.geniusSearch(`${cleanTitle} ${primaryArtist || track.artist}`).catch(() => null);
        const geniusList = genius?.results || genius?.hits || [];
        if (geniusList.length > 0) {
          setGeniusData(geniusList[0]);
          // Fetch actual lyrics
          const lyricsRes: any = await api.geniusLyrics(geniusList[0].id).catch(() => null);
          if (lyricsRes?.lyrics) {
            setLyricsData(lyricsRes);
          }
        }
        // Fallback to lyrics.ovh
        if (!lyricsData) {
          const primaryArtist = String(track.artist || "").split(",")[0].replace(/\s*feat\..*/i, "").trim();
          let fallback: any = await api.searchLyrics(primaryArtist || track.artist, cleanTitle || track.title).catch(() => null);
          if (!fallback?.lyrics) {
            fallback = await api.searchLyrics(primaryArtist || track.artist, String(cleanTitle || track.title).split("-")[0].trim()).catch(() => null);
          }
          if (fallback?.lyrics) {
            setLyricsData(fallback);
          }
        }
      } catch {}
      setLyricsLoading(false);
    };
    fetchLyrics();
  }, [track.title, track.artist]);

  const wordCount = lyricsData?.lyrics ? lyricsData.lyrics.split(/\s+/).filter((w: string) => w.length > 0).length : 0;
  const lineCount = lyricsData?.lyrics ? lyricsData.lyrics.split("\n").filter((l: string) => l.trim().length > 0).length : 0;
  const uniqueWords = lyricsData?.lyrics ? new Set(lyricsData.lyrics.toLowerCase().replace(/[^a-z\s]/g, "").split(/\s+/).filter((w: string) => w.length > 2)).size : 0;
  const lexicalDiversity = wordCount > 0 ? Math.round((uniqueWords / wordCount) * 100) : 0;

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Vocal Stats Grid */}
      <div className="grid grid-cols-2 gap-3">
        <div className="p-5 rounded-2xl metric-card-pop" style={{ background: "linear-gradient(135deg, rgba(34,197,94,0.08), rgba(18,18,22,0.95))", border: "1px solid rgba(34,197,94,0.12)" }}>
          <div className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: "rgba(34,197,94,0.6)" }}>Sentiment</div>
          <div className="text-4xl font-black" style={{ color: "#22c55e" }}>
            {features.valence != null ? (features.valence > 0.6 ? "Positive" : features.valence > 0.35 ? "Neutral" : "Dark") : "\u2014"}
          </div>
          <div className="mt-2 h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
            <div className="h-full rounded-full progress-bar-fill" style={{ "--target-width": `${(features.valence || 0) * 100}%`, background: "linear-gradient(90deg, #ef4444, #eab308, #22c55e)" } as any} />
          </div>
        </div>
        <div className="p-5 rounded-2xl metric-card-pop" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)", animationDelay: "0.1s" }}>
          <div className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: "rgba(59,130,246,0.6)" }}>Vocal Density</div>
          <div className="text-4xl font-black">
            {features.speechiness != null ? (features.speechiness > 0.33 ? "High" : features.speechiness > 0.15 ? "Medium" : "Low") : "\u2014"}
          </div>
          <div className="text-xs mt-2" style={{ color: "rgba(255,255,255,0.4)" }}>
            {features.speechiness != null ? `${Math.round(features.speechiness * 100)}% speech detected` : ""}
          </div>
        </div>
      </div>

      {/* Vocal Analysis Cards */}
      <div className="grid grid-cols-3 gap-3">
        <div className="p-4 rounded-xl text-center metric-card-pop" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)", animationDelay: "0.2s" }}>
          <div className="text-2xl font-bold" style={{ color: "#a855f7" }}>{sections.vocal_and_speech?.data?.type || "Melodic"}</div>
          <div className="text-[10px] mt-1" style={{ color: "rgba(255,255,255,0.4)" }}>Vocal Style</div>
        </div>
        <div className="p-4 rounded-xl text-center metric-card-pop" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)", animationDelay: "0.3s" }}>
          <div className="text-2xl font-bold" style={{ color: "#3b82f6" }}>
            {features.energy != null && features.valence != null ? `${Math.round(((features.energy + (1 - features.valence)) / 2) * 100)}%` : "\u2014"}
          </div>
          <div className="text-[10px] mt-1" style={{ color: "rgba(255,255,255,0.4)" }}>Confidence</div>
        </div>
        <div className="p-4 rounded-xl text-center metric-card-pop" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)", animationDelay: "0.4s" }}>
          <div className="text-2xl font-bold" style={{ color: "#eab308" }}>{sections.mood_and_emotion?.data?.quadrant || "\u2014"}</div>
          <div className="text-[10px] mt-1" style={{ color: "rgba(255,255,255,0.4)" }}>Mood</div>
        </div>
      </div>

      {/* Theme Tags */}
      <div className="p-4 rounded-xl flex flex-wrap gap-2" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}>
        <span className="text-xs font-bold mr-2" style={{ color: "rgba(255,255,255,0.4)" }}>Themes:</span>
        {[
          features.energy > 0.6 ? "Energy" : "Reflection",
          features.energy > 0.6 ? "Intensity" : "Atmosphere",
          features.valence < 0.4 ? "Melancholy" : features.valence > 0.7 ? "Celebration" : "Introspection",
          features.speechiness > 0.3 ? "Storytelling" : "Melody-driven",
          features.acousticness > 0.5 ? "Organic" : "Produced",
          features.danceability > 0.6 ? "Rhythmic" : "Free-form",
        ].map(tag => (
          <span key={tag} className="px-3 py-1 rounded-full text-xs font-bold" style={{ background: "rgba(34,197,94,0.1)", color: "#22c55e" }}>{tag}</span>
        ))}
      </div>

      {/* Genius Song Info */}
      {geniusData && (
        <div className="p-5 rounded-2xl" style={{ background: "linear-gradient(135deg, rgba(255,255,133,0.04), rgba(18,18,22,0.95))", border: "1px solid rgba(255,255,133,0.12)" }}>
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-sm font-black" style={{ background: "rgba(255,255,133,0.15)", color: "#ffff85" }}>G</div>
            <div>
              <h4 className="text-base font-bold">Genius</h4>
              <p className="text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>Song intelligence</p>
            </div>
            {geniusData.url && (
              <a href={geniusData.url} target="_blank" rel="noopener noreferrer" className="ml-auto px-3 py-1.5 rounded-lg text-xs font-bold transition-all hover:brightness-110" style={{ background: "rgba(255,255,133,0.1)", color: "#ffff85", border: "1px solid rgba(255,255,133,0.2)" }}>
                View on Genius
              </a>
            )}
          </div>
          {geniusData.header_image_url && (
            <img src={geniusData.header_image_url} alt="" className="w-full h-32 object-cover rounded-xl mb-3 opacity-60" loading="lazy" />
          )}
          {geniusData.stats && (
            <div className="grid grid-cols-3 gap-2">
              {geniusData.stats.pageviews && <div className="text-center p-2 rounded-lg" style={{ background: "rgba(255,255,255,0.03)" }}><div className="text-lg font-bold">{(geniusData.stats.pageviews / 1000).toFixed(0)}K</div><div className="text-[10px]" style={{ color: "rgba(255,255,255,0.4)" }}>Views</div></div>}
              {geniusData.stats.annotations && <div className="text-center p-2 rounded-lg" style={{ background: "rgba(255,255,255,0.03)" }}><div className="text-lg font-bold">{geniusData.stats.annotations}</div><div className="text-[10px]" style={{ color: "rgba(255,255,255,0.4)" }}>Annotations</div></div>}
              {geniusData.stats.contributors && <div className="text-center p-2 rounded-lg" style={{ background: "rgba(255,255,255,0.03)" }}><div className="text-lg font-bold">{geniusData.stats.contributors}</div><div className="text-[10px]" style={{ color: "rgba(255,255,255,0.4)" }}>Contributors</div></div>}
            </div>
          )}
        </div>
      )}

      {/* Lyrics */}
      <div className="p-6 rounded-2xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xl font-bold" style={{ background: "linear-gradient(135deg, #22c55e, #3b82f6)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Lyrics</h3>
          {wordCount > 0 && (
            <div className="flex gap-3 text-xs" style={{ color: "rgba(255,255,255,0.4)" }}>
              <span>{wordCount} words</span>
              <span>{lineCount} lines</span>
              <span>{lexicalDiversity}% unique</span>
            </div>
          )}
        </div>
        {lyricsLoading ? (
          <div className="flex items-center gap-3 py-8 justify-center">
            <div className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: "rgba(34,197,94,0.3)", borderTopColor: "transparent" }} />
            <span className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>Fetching lyrics...</span>
          </div>
        ) : lyricsData?.lyrics ? (
          <div className="max-h-[500px] overflow-y-auto pr-2 custom-scrollbar">
            <pre className="whitespace-pre-wrap font-sans text-sm leading-7" style={{ color: "rgba(255,255,255,0.7)" }}>
              {lyricsData.lyrics}
            </pre>
          </div>
        ) : (
          <div className="text-center py-8">
            <p className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>Lyrics not available</p>
            <a href={`https://genius.com/search?q=${encodeURIComponent(track.title + " " + track.artist)}`} target="_blank" rel="noopener noreferrer"
              className="inline-block mt-3 px-4 py-2 rounded-lg text-xs font-bold transition-all hover:brightness-110" style={{ background: "rgba(255,255,133,0.1)", color: "#ffff85", border: "1px solid rgba(255,255,133,0.2)" }}>
              Search on Genius
            </a>
          </div>
        )}
      </div>

      {/* Lexical Diversity Meter */}
      {wordCount > 0 && (
        <div className="p-5 rounded-2xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <h4 className="text-sm font-bold mb-3" style={{ color: "rgba(255,255,255,0.6)" }}>Vocabulary Richness</h4>
          <div className="flex items-center gap-4">
            <div className="relative w-20 h-20">
              <svg viewBox="0 0 36 36" className="w-full h-full" style={{ transform: "rotate(-90deg)" }}>
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="3" />
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="#22c55e" strokeWidth="3"
                  strokeDasharray={`${lexicalDiversity * 0.974} 97.4`}
                  strokeLinecap="round"
                  className="audio-dna-ring" />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center" onClick={(e)=>e.stopPropagation()}>
                <span className="text-lg font-bold">{lexicalDiversity}%</span>
              </div>
            </div>
            <div className="flex-1">
              <div className="text-sm font-bold">{uniqueWords} unique words out of {wordCount} total</div>
              <div className="text-xs mt-1" style={{ color: "rgba(255,255,255,0.4)" }}>
                {lexicalDiversity > 60 ? "Highly diverse vocabulary \u2014 rich, varied word choice" : lexicalDiversity > 40 ? "Moderate diversity \u2014 good balance of repetition and variety" : "Repetition-heavy \u2014 chorus-driven or hook-focused"}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export { LyricalTab };
export default VisualizationsTab;
