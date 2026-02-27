"use client";

import { useEffect, useState, useRef, Suspense } from "react";
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
// WebGL removed for clarity on functional pages
import { useRouter, useSearchParams } from "next/navigation";

// Analysis tab component
function AnalysisView({ results }: { results: any }) {
  const [tab, setTab] = useState("overview");
  const track = results.track || {};
  const sections = results.sections || {};
  const radar = results.radar_overview || [];
  const features = results.raw_features || {};

  const TABS = [
    { id: "overview", label: "Overview", color: "#a855f7" },
    { id: "audio", label: "Audio Features", color: "#3b82f6" },
    { id: "lyrical", label: "Lyrical Intelligence", color: "#22c55e" },
    { id: "compare", label: "Compare", color: "#eab308" },
  ];
  const trackTitle = track?.title || track?.name || "";
  const trackArtist = track?.artist || track?.artists?.[0]?.name || "";
  const compareSeedA = [trackTitle, trackArtist].filter(Boolean).join(" by ");

  const similarCandidate =
    results?.similar_tracks?.[0] ||
    results?.recommended_tracks?.[0] ||
    results?.results?.[0] ||
    null;

  const similarTitle = similarCandidate?.title || similarCandidate?.name || "";
  const similarArtist = similarCandidate?.artist || similarCandidate?.artists?.[0]?.name || "";
  const compareSeedB = [similarTitle, similarArtist].filter(Boolean).join(" by ");

  const compareHref = compareSeedA
    ? `/compare?mode=tracks&a=${encodeURIComponent(compareSeedA)}${compareSeedB ? `&b=${encodeURIComponent(compareSeedB)}` : ""}`
    : "/compare?mode=tracks";

  // Helper to format duration
  const formatDuration = (ms: number) => {
    const m = Math.floor(ms / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  // Generate AI insight summary
  const generateSummary = () => {
    const energy = features.energy ? Math.round(features.energy * 100) : null;
    const valence = features.valence ? Math.round(features.valence * 100) : null;
    const bpm = features.bpm ? Math.round(features.bpm) : null;
    const key = features.key || null;
    const dance = features.danceability ? Math.round(features.danceability * 100) : null;

    const energyWord = energy ? (energy > 70 ? "high-energy" : energy > 40 ? "moderate-energy" : "low-energy") : "";
    const moodWord = valence ? (valence > 60 ? "uplifting" : valence > 35 ? "neutral" : "dark, moody") : "";
    const danceWord = dance ? (dance > 70 ? "highly danceable" : dance > 40 ? "moderately groovy" : "subdued rhythm") : "";

    let summary = `"${track.title}" by ${track.artist} is a ${energyWord}${moodWord ? `, ${moodWord}` : ""} track`;
    if (bpm) summary += ` clocking in at ${bpm} BPM`;
    if (key) summary += ` in the key of ${key}`;
    summary += `.`;
    if (danceWord) summary += ` The beat carries a ${danceWord} feel`;
    if (energy && energy > 65) summary += ` with strong rhythmic intensity`;
    summary += `.`;
    if (track.popularity) {
      summary += ` With a popularity score of ${track.popularity}/100 on Spotify, this track ${track.popularity > 70 ? "is a major hit" : track.popularity > 40 ? "has solid traction" : "is more of a deep cut"}.`;
    }
    return summary;
  };

  // Metric card component
  const MetricCard = ({ label, value, sub, color }: { label: string; value: string | number; sub?: string; color?: string }) => (
    <div className="text-center p-6" style={{
      background: "rgba(18,18,22,0.95)",
      border: "1px solid rgba(255,255,255,0.1)",
      borderRadius: "16px",
    }}>
      <p className="text-4xl font-bold" style={{ color: color || "white" }}>{value}</p>
      <p className="text-sm font-bold mt-2" style={{ color: "rgba(255,255,255,0.55)" }}>{label}</p>
      {sub && <p className="text-xs font-semibold mt-1" style={{ color: "var(--accent)" }}>{sub}</p>}
    </div>
  );

  // Progress bar component
  const ProgressMetric = ({ label, value, description }: { label: string; value: number; description?: string }) => (
    <div className="mb-6">
      <div className="flex justify-between text-base mb-2">
        <span className="font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>{label}</span>
        <span className="font-bold text-lg">{Math.round(value * 100)}%</span>
      </div>
      <div className="h-4 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.12)" }}>
        <div className="h-full rounded-full transition-all duration-1000" style={{
          width: `${value * 100}%`,
          background: "linear-gradient(135deg, #a855f7, #6366f1)",
        }} />
      </div>
      {description && <p className="text-sm font-semibold mt-1.5" style={{ color: "rgba(255,255,255,0.55)" }}>{description}</p>}
    </div>
  );

  return (
    <div className="animate-fade-up">
      {/* Track Header */}
      <div className="flex items-center gap-8 mb-8 p-8" style={{
        background: "rgba(18,18,22,0.95)",
        border: "1px solid rgba(168,85,247,0.15)",
        borderRadius: "20px",
        backdropFilter: "none",
      }}>
        {track.artwork_url && (
          <img src={track.artwork_url} alt="" className="w-36 h-36 rounded-2xl object-cover" style={{ border: "2px solid var(--card-border)" }} />
        )}
        <div className="flex-1">
          <h2 className="text-5xl font-bold tracking-tight">{track.title}</h2>
          <p className="text-2xl font-semibold mt-1" style={{ color: "rgba(255,255,255,0.55)" }}>{track.artist}</p>
          <div className="flex items-center gap-4 mt-2">
            {track.album && <span className="text-xs font-bold px-3 py-1 rounded-full" style={{ background: "rgba(20,20,25,0.98)", color: "rgba(255,255,255,0.55)" }}>{track.album}</span>}
            {track.duration_ms && <span className="text-xs font-bold" style={{ color: "rgba(255,255,255,0.55)" }}>{formatDuration(track.duration_ms)}</span>}
            {track.popularity && <span className="text-xs font-bold px-3 py-1 rounded-full" style={{ background: "rgba(168,85,247,0.1)", color: "var(--accent)" }}>Popularity: {track.popularity}</span>}
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-2 mb-6 overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className="px-7 py-3.5 text-base font-bold rounded-xl transition-all duration-200 whitespace-nowrap"
            style={{
              background: tab === t.id ? `${t.color}20` : "rgba(255,255,255,0.03)",
              border: tab === t.id ? `1px solid ${t.color}40` : "1px solid var(--card-border)",
              color: tab === t.id ? t.color : "var(--text-dim)",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === "overview" && (
        <div className="space-y-4">
          {/* Core Metrics Row */}
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
            {features.bpm && <MetricCard label="BPM" value={Math.round(features.bpm)} sub={sections.rhythm_and_tempo?.data?.bpm_category} />}
            {features.key && <MetricCard label="Key" value={features.key} sub={sections.tonal_properties?.data?.key_emotion} color="var(--accent)" />}
            {features.energy != null && <MetricCard label="Energy" value={Math.round(features.energy * 100)} sub={sections.energy_and_dynamics?.data?.energy_label} />}
            {features.danceability != null && <MetricCard label="Danceability" value={Math.round(features.danceability * 100)} sub={sections.rhythm_and_tempo?.data?.danceability_label} />}
            {features.valence != null && <MetricCard label="Mood" value={Math.round(features.valence * 100)} sub={sections.mood_and_emotion?.data?.mood_label} />}
          </div>

          {/* AI Summary */}
          <div className="p-6" style={{
            background: "rgba(168,85,247,0.1)",
            border: "1px solid rgba(168,85,247,0.12)",
            borderRadius: "18px",
          }}>
            <div className="flex items-center gap-2 mb-3">
              <div className="w-2 h-2 rounded-full animate-pulse" style={{ background: "var(--accent)" }} />
              <span className="text-sm font-bold uppercase tracking-wider" style={{ color: "var(--accent)" }}>AI Insight</span>
            </div>
            <p className="text-base font-semibold leading-relaxed" style={{ color: "rgba(255,255,255,0.8)" }}>
              {generateSummary()}
            </p>
          </div>

          {/* Audio DNA Circles */}
          {radar.length > 0 && (
            <div className="p-6" style={{
              background: "rgba(18,18,22,0.95)",
              border: "1px solid rgba(255,255,255,0.1)",
              borderRadius: "18px",
            }}>
              <h3 className="text-2xl font-bold mb-6">Audio DNA</h3>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-4">
                {radar.map((item: any) => (
                  <div key={item.label} className="text-center">
                    <div className="relative w-24 h-24 mx-auto mb-2">
                      <svg viewBox="0 0 36 36" className="w-full h-full" style={{ transform: "rotate(-90deg)" }}>
                        <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="3" />
                        <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--accent)" strokeWidth="3"
                          strokeDasharray={`${(item.value || 0) * 97.4} 97.4`}
                          strokeLinecap="round"
                        />
                      </svg>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-lg font-bold">{Math.round((item.value || 0) * 100)}</span>
                      </div>
                    </div>
                    <p className="text-xs font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>{item.label}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "audio" && (
        <div className="space-y-4">
          {/* Rhythm & Energy */}
          <div className="p-6" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "18px" }}>
            <h3 className="text-2xl font-bold mb-6" style={{ color: "#3b82f6" }}>Rhythm &amp; Energy</h3>
            {features.energy != null && <ProgressMetric label="Energy" value={features.energy} description={sections.energy_and_dynamics?.data?.energy_label} />}
            {features.danceability != null && <ProgressMetric label="Danceability" value={features.danceability} description={sections.rhythm_and_tempo?.data?.danceability_label} />}
            {features.loudness != null && (
              <div className="mb-4">
                <div className="flex justify-between text-sm mb-1.5">
                  <span className="font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>Loudness</span>
                  <span className="font-bold">{features.loudness.toFixed(1)} dB</span>
                </div>
                <p className="text-xs font-semibold" style={{ color: "rgba(255,255,255,0.55)" }}>{sections.energy_and_dynamics?.data?.loudness_label}</p>
              </div>
            )}
            {features.bpm && (
              <div className="flex justify-between text-sm">
                <span className="font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>Tempo</span>
                <span className="font-bold">{Math.round(features.bpm)} BPM â€” {sections.rhythm_and_tempo?.data?.bpm_category}</span>
              </div>
            )}
          </div>

          {/* Mood & Tone */}
          <div className="p-6" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "18px" }}>
            <h3 className="text-2xl font-bold mb-6" style={{ color: "#3b82f6" }}>Mood &amp; Tone</h3>
            {features.valence != null && <ProgressMetric label="Valence (Positivity)" value={features.valence} description={sections.mood_and_emotion?.data?.mood_label} />}
            {features.acousticness != null && <ProgressMetric label="Acousticness" value={features.acousticness} description={sections.tonal_properties?.data?.acoustic_label} />}
            {features.speechiness != null && <ProgressMetric label="Speechiness" value={features.speechiness} description={sections.vocal_and_speech?.data?.type} />}
            {features.instrumentalness != null && <ProgressMetric label="Instrumentalness" value={features.instrumentalness} />}
            {sections.mood_and_emotion?.data?.quadrant && (
              <div className="mt-3 px-4 py-3 rounded-xl" style={{ background: "rgba(59,130,246,0.08)" }}>
                <p className="text-sm font-bold" style={{ color: "#3b82f6" }}>Mood Quadrant: {sections.mood_and_emotion.data.quadrant}</p>
              </div>
            )}
          </div>

          {/* Timbre Fingerprint */}
          {sections.brightness_and_texture?.data?.mfcc_values && (
            <div className="p-6" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "18px" }}>
              <h3 className="text-xl font-bold mb-5" style={{ color: "#3b82f6" }}>Timbre Fingerprint</h3>
              <div className="flex items-end gap-1.5" style={{ height: "100px" }}>
                {sections.brightness_and_texture.data.mfcc_values.map((v: number, i: number) => {
                  const normalized = Math.min(Math.abs(v) / 200, 1);
                  return (
                    <div key={i} className="flex-1 rounded-t-md" style={{
                      height: `${Math.max(normalized * 100, 8)}%`,
                      background: `linear-gradient(to top, rgba(59,130,246,${0.3 + normalized * 0.7}), rgba(99,102,241,${0.3 + normalized * 0.5}))`,
                    }} title={`MFCC ${i + 1}: ${v}`} />
                  );
                })}
              </div>
              <div className="flex gap-1.5 mt-1">
                {sections.brightness_and_texture.data.mfcc_values.map((_: number, i: number) => (
                  <div key={i} className="flex-1 text-center text-[9px] font-bold" style={{ color: "rgba(255,255,255,0.55)" }}>{i + 1}</div>
                ))}
              </div>
              {sections.brightness_and_texture.data.timbre_summary && (
                <p className="text-xs font-bold mt-3" style={{ color: "rgba(255,255,255,0.55)" }}>{sections.brightness_and_texture.data.timbre_summary}</p>
              )}
            </div>
          )}
        </div>
      )}

      {tab === "lyrical" && (
        <div className="space-y-4">
          <div className="p-6" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "18px" }}>
            <h3 className="text-2xl font-bold mb-6" style={{ color: "#22c55e" }}>Lyrical Analysis</h3>
            {/* Derived from audio features */}
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="p-4 rounded-xl text-center" style={{ background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.12)" }}>
                <p className="text-3xl font-bold" style={{ color: "#22c55e" }}>
                  {features.valence != null ? (features.valence > 0.6 ? "Positive" : features.valence > 0.35 ? "Neutral" : "Dark") : "â€”"}
                </p>
                <p className="text-xs font-bold mt-1" style={{ color: "rgba(255,255,255,0.55)" }}>Sentiment</p>
              </div>
              <div className="p-4 rounded-xl text-center" style={{ background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.12)" }}>
                <p className="text-3xl font-bold" style={{ color: "#22c55e" }}>
                  {features.speechiness != null ? (features.speechiness > 0.33 ? "High" : features.speechiness > 0.15 ? "Medium" : "Low") : "â€”"}
                </p>
                <p className="text-xs font-bold mt-1" style={{ color: "rgba(255,255,255,0.55)" }}>Vocal Density</p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex justify-between text-base p-4 rounded-xl" style={{ background: "rgba(18,18,22,0.95)" }}>
                <span className="font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>Vocal Style</span>
                <span className="font-bold">{sections.vocal_and_speech?.data?.type || "Melodic"}</span>
              </div>
              <div className="flex justify-between text-base p-4 rounded-xl" style={{ background: "rgba(18,18,22,0.95)" }}>
                <span className="font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>Confidence Index</span>
                <span className="font-bold">
                  {features.energy != null && features.valence != null
                    ? `${Math.round(((features.energy + (1 - features.valence)) / 2) * 100)}%`
                    : "â€”"}
                </span>
              </div>
              <div className="flex justify-between text-base p-4 rounded-xl" style={{ background: "rgba(18,18,22,0.95)" }}>
                <span className="font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>Mood Quadrant</span>
                <span className="font-bold">{sections.mood_and_emotion?.data?.quadrant || "â€”"}</span>
              </div>
            </div>

            <div className="mt-5 px-4 py-3 rounded-xl" style={{ background: "rgba(34,197,94,0.1)" }}>
              <p className="text-xs font-bold" style={{ color: "#22c55e" }}>
                Dominant themes: {features.energy > 0.6 ? "Energy, Intensity" : "Reflection, Atmosphere"}
                {features.valence < 0.4 ? ", Melancholy" : features.valence > 0.7 ? ", Celebration" : ""}
                {features.speechiness > 0.3 ? ", Storytelling" : ""}
              </p>
            </div>
          </div>

          <div className="p-5 rounded-xl text-center" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.1)" }}>
            <p className="text-xs font-bold" style={{ color: "rgba(255,255,255,0.55)" }}>
              Full lyrical breakdown with rhyme density, flow analysis, and wordplay detection coming in Phase 9
            </p>
          </div>
        </div>
      )}

      {tab === "compare" && (
        <div className="space-y-4">
          <div className="p-6" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "18px" }}>
            <h3 className="text-2xl font-bold mb-6" style={{ color: "#eab308" }}>Artist Context</h3>
            <div className="space-y-3">
              {features.energy != null && (
                <div className="flex items-center justify-between text-sm p-3 rounded-xl" style={{ background: "rgba(18,18,22,0.95)" }}>
                  <span className="font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>Energy vs Avg</span>
                  <span className="font-bold" style={{ color: features.energy > 0.55 ? "#22c55e" : "#ef4444" }}>
                    {features.energy > 0.55 ? "+" : ""}{Math.round((features.energy - 0.55) * 100)}% vs catalog avg
                  </span>
                </div>
              )}
              {features.bpm && (
                <div className="flex items-center justify-between text-sm p-3 rounded-xl" style={{ background: "rgba(18,18,22,0.95)" }}>
                  <span className="font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>BPM vs Avg</span>
                  <span className="font-bold" style={{ color: features.bpm > 120 ? "#22c55e" : "#eab308" }}>
                    {Math.round(features.bpm)} BPM ({features.bpm > 120 ? "above" : "below"} avg tempo)
                  </span>
                </div>
              )}
              {features.valence != null && (
                <div className="flex items-center justify-between text-sm p-3 rounded-xl" style={{ background: "rgba(18,18,22,0.95)" }}>
                  <span className="font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>Mood vs Avg</span>
                  <span className="font-bold" style={{ color: features.valence > 0.45 ? "#22c55e" : "#3b82f6" }}>
                    {features.valence > 0.45 ? "More positive" : "Darker"} than typical
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="p-6" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "18px" }}>
            <h3 className="text-2xl font-bold mb-6" style={{ color: "#eab308" }}>Similar Tracks</h3>
            <p className="text-sm font-semibold mb-4" style={{ color: "rgba(255,255,255,0.55)" }}>
              Based on energy, tempo, and mood profile
            </p>
            <div className="text-center py-6">
              <p className="text-xs font-bold" style={{ color: "rgba(255,255,255,0.55)" }}>
                Use the Compare page for full side-by-side track analysis
              </p>
              <a href={compareHref} className="inline-block mt-3 px-5 py-2 text-sm font-bold rounded-xl transition-all duration-200"
                style={{ background: "rgba(234,179,8,0.1)", color: "#eab308", border: "1px solid rgba(234,179,8,0.2)" }}>
                Go to Compare â†’
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const SUGGESTION_SETS = [
  [
    "What's my top genre?",
    "Find underground rap artists",
    "Analyze Headlines by Drake",
    "Compare Drake and Travis Scott",
    "Show me my listening trends",
    "What BPM is XO Tour Llif3?",
  ],
  [
    "Who are my most played artists?",
    "Find songs similar to Sicko Mode",
    "What key is Blinding Lights in?",
    "Show me rage rap tracks",
    "Am I a night owl listener?",
    "Analyze Take Care by Drake",
  ],
  [
    "What's trending in hip-hop?",
    "Find chill lo-fi beats",
    "Compare The Weeknd and Frank Ocean",
    "What mood is my top playlist?",
    "Show artists under 10K followers",
    "What energy level do I prefer?",
  ],
  [
    "Find songs with 808s",
    "Who sounds like Destroy Lonely?",
    "What's my explicit content ratio?",
    "Analyze New Religion by SoFaygo",
    "Show me melodic rap gems",
    "Compare Lil Uzi and Playboi Carti",
  ],
];


const QUICK_WIDGETS = [
  { label: "Signal Feed", query: "trending cross platform tracks" },
  { label: "Bridge Map", query: "genre bridge artists" },
  { label: "Contrast Engine", query: "compare drake vs kendrick" },
  { label: "Opportunity Gaps", query: "deezer tracks missing spotify" },
];
function SearchPageInner() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any>(null);
  const [spotifyResults, setSpotifyResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [searchMode, setSearchMode] = useState<"auto" | "ask" | "tracks" | "artists" | "discover">("auto");
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const [chipFade, setChipFade] = useState(true);
  const [similarCarouselIndex, setSimilarCarouselIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const similarRailRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const searchParams = useSearchParams();

  useEffect(() => {
    if (!api.getToken()) { router.push("/login?redirect=/search"); return; }
    const q = searchParams.get("q");
    if (q) {
      runSearch(q);
    }
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setChipFade(false);
      setTimeout(() => {
        setSuggestionIndex((prev) => (prev + 1) % SUGGESTION_SETS.length);
        setChipFade(true);
      }, 300);
    }, 25000);
    return () => clearInterval(interval);
  }, []);

  const moveSimilarCarousel = (dir: 1 | -1) => {
    const list = results?.similar_artists || [];
    if (!list.length) return;
    setSimilarCarouselIndex((prev) => (prev + dir + list.length) % list.length);
    if (similarRailRef.current) {
      const card = similarRailRef.current.querySelector("[data-sim-card]") as HTMLElement | null;
      const step = (card?.offsetWidth || 220) + 12;
      similarRailRef.current.scrollBy({ left: dir * step, behavior: "smooth" });
    }
  };

  useEffect(() => {
    const list = results?.similar_artists || [];
    if (!list.length || list.length <= 5) return;
    const interval = setInterval(() => moveSimilarCarousel(1), 4500);
    return () => clearInterval(interval);
  }, [results?.similar_artists]);

  const runSearch = async (q: string) => {
    if (!q.trim()) return;
    setQuery(q);
    setRecentSearches((prev) => [q, ...prev.filter((item) => item.toLowerCase() !== q.toLowerCase())].slice(0, 8));
    setLoading(true);
    setResults(null);
    setSpotifyResults([]);
    setSimilarCarouselIndex(0);

    const isQuestion = /\?|\b(am i|do i|what|why|how|when|who)\b/i.test(q);
    const artistLikeQuestion = /\b(who sounds like|artists? like|sounds like|similar artists? to?|artists? similar to)\b/i.test(q);

    const dedupeTracks = (items: any[]) => {
      const seen = new Set<string>();
      return items.filter((t: any) => {
        const key = `${(t.name || "").toLowerCase()}::${(t.artists?.[0]?.name || "").toLowerCase()}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };

    try {
      const askResult = await api.askMusic(q);
      setResults(askResult);

      const intent = (askResult?.intent || "").toLowerCase();
      if (intent === "similar_artists" || artistLikeQuestion) {
        setSpotifyResults([]);
      }
      const hasRichResult = !!(
        askResult?.results?.length ||
        askResult?.genre_breakdown ||
        askResult?.top_tracks ||
        askResult?.sections ||
        askResult?.top_artists ||
        askResult?.recommended_tracks ||
        askResult?.artist_a ||
        askResult?.tracks?.a ||
        askResult?.genre_intel
      );

      const forceTrackSearch = searchMode === "tracks" || searchMode === "discover";
      const forceArtistSearch = searchMode === "artists";
      const askOnly = searchMode === "ask";

      const intentNeedsTrackList = ["underground", "top_tracks", "recommendations", "discover"].some(k => intent.includes(k));
      const intentIsAnalytics = ["taste_profile", "top_artists", "deep_analysis", "compare_genres", "compare_artists"].some(k => intent.includes(k));

      // Fallback policy: no irrelevant track spam for analytics / conversational questions
      const shouldFallback = !askOnly && !artistLikeQuestion && (
        forceTrackSearch ||
        forceArtistSearch ||
        (!hasRichResult && !isQuestion) ||
        (intentNeedsTrackList && !intentIsAnalytics)
      );

      if (shouldFallback) {
        const type = forceArtistSearch ? "artist" : "track";
        const spotify = await api.spotifySearch(q, type, 12).catch(() => null);
        if (type === "track" && spotify?.tracks?.items) {
          setSpotifyResults(dedupeTracks(spotify.tracks.items));
        } else if (type === "artist" && spotify?.artists?.items) {
          const mapped = spotify.artists.items.map((a: any) => ({
            _entityType: "artist",
            id: a.id,
            name: a.name,
            genres: a.genres || [],
            followers_total: a.followers?.total || 0,
            popularity: a.popularity,
            image: a.images?.[0]?.url,
            spotify_url: a.external_urls?.spotify,
          }));
          setSpotifyResults(mapped);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(query);
  };

  const handleChip = (suggestion: string) => {
    setQuery(suggestion);
    runSearch(suggestion);
  };

  const handleModeSelect = (modeId: "auto" | "ask" | "tracks" | "artists" | "discover") => {
    setSearchMode(modeId);

    if (modeId === "discover" && !query.trim()) {
      router.push("/underground");
      return;
    }

    if (query.trim()) {
      runSearch(query);
    }
  };

  const saveTrack = async (spotifyId: string) => {
    setSaving(spotifyId);
    try {
      await api.spotifyTrack(spotifyId);
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(null);
    }
  };

  const hasResults = results || spotifyResults.length > 0;

  return (
    <div className="min-h-screen" style={{ background: "var(--bg)" }}>
      {/* No WebGL on search â€” clean functional page */}

      <div className="relative" style={{ zIndex: 1 }}>
        <Nav />

                {/* Search Section */}
        <div className="px-4 md:px-6 py-6">
          <div className="max-w-[1500px] mx-auto flex gap-6 items-start justify-center">
            <aside className="hidden lg:block w-[280px] sticky top-6 rounded-2xl p-4" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}>
              <p className="text-xs uppercase tracking-widest mb-3" style={{ color: "rgba(255,255,255,0.55)" }}>Browse</p>
              <div className="space-y-2 mb-5">
                {[{label:"Home",href:"/"},{label:"Search",href:"/search"},{label:"Compare",href:"/compare"},{label:"Underground",href:"/underground"},{label:"Stats",href:"/stats"}].map((item) => (
                  <button key={item.href} onClick={() => router.push(item.href)} className="w-full text-left px-3 py-2 rounded-lg text-sm font-semibold transition-all duration-200"
                    style={{ background: "rgba(255,255,255,0.03)", color: "rgba(255,255,255,0.8)", border: "1px solid rgba(255,255,255,0.06)" }}>
                    {item.label}
                  </button>
                ))}
              </div>

              <p className="text-xs uppercase tracking-widest mb-2" style={{ color: "rgba(255,255,255,0.55)" }}>Quick Modes</p>
              <div className="flex flex-wrap gap-2 mb-5">
                {["auto","ask","tracks","artists","discover"].map((m) => (
                  <button key={m} onClick={() => handleModeSelect(m as any)} className="px-2.5 py-1 rounded-full text-[11px] font-bold"
                    style={{ background: searchMode===m ? "rgba(168,85,247,0.22)" : "rgba(255,255,255,0.04)", border: searchMode===m ? "1px solid rgba(168,85,247,0.45)" : "1px solid rgba(255,255,255,0.08)", color: searchMode===m ? "white" : "rgba(255,255,255,0.65)" }}>
                    {m.charAt(0).toUpperCase()+m.slice(1)}
                  </button>
                ))}
              </div>

              <p className="text-xs uppercase tracking-widest mb-2" style={{ color: "rgba(255,255,255,0.55)" }}>Quick Launch Widgets</p>
              <div className="space-y-2 mb-5">
                {QUICK_WIDGETS.map((w) => (
                  <button key={w.label} onClick={() => runSearch(w.query)} className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold"
                    style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.8)" }}>
                    {w.label}
                  </button>
                ))}
              </div>

              {!!recentSearches.length && (
                <>
                  <p className="text-xs uppercase tracking-widest mb-2" style={{ color: "rgba(255,255,255,0.55)" }}>Recent</p>
                  <div className="space-y-1.5">
                    {recentSearches.slice(0, 6).map((item) => (
                      <button key={item} onClick={() => runSearch(item)} className="w-full text-left px-2 py-1.5 rounded text-xs"
                        style={{ color: "rgba(255,255,255,0.7)", background: "rgba(255,255,255,0.02)" }}>
                        {item}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </aside>

            <div className="w-full max-w-5xl min-w-0 mx-auto">
            {/* Header */}
            {!hasResults && (
              <div className="text-center mb-14 animate-fade-up space-y-5">
                <div className="inline-flex items-center gap-2 px-5 py-2 rounded-full" style={{ background: "rgba(168,85,247,0.08)", border: "1px solid rgba(168,85,247,0.15)" }}>
                  <div className="w-2 h-2 rounded-full animate-pulse" style={{ background: "var(--accent)" }} />
                  <span className="text-sm font-bold" style={{ color: "var(--accent)" }}>AI-Powered</span>
                </div>
                <h1 className="text-7xl font-bold tracking-tight leading-[1.1]">
                  Ask anything about music
                </h1>
                <p className="text-xl font-semibold leading-relaxed max-w-xl mx-auto" style={{ color: "rgba(255,255,255,0.55)" }}>
                  Analyze tracks. Compare artists. Discover patterns. Get instant AI insights.
                </p>
              </div>
            )}

            {/* Search Mode Chips */}
            <div className={hasResults ? "mb-4 flex flex-wrap gap-2" : "mb-5 flex flex-wrap justify-center gap-2 animate-fade-up delay-1"}>
              {[
                { id: "auto", label: "Auto" },
                { id: "ask", label: "Ask" },
                { id: "tracks", label: "Tracks" },
                { id: "artists", label: "Artists" },
                { id: "discover", label: "Discover" },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleModeSelect(m.id as any)}
                  className="px-3 py-1.5 rounded-full text-xs font-bold transition-all duration-200"
                  style={{
                    background: searchMode === m.id ? "rgba(168,85,247,0.2)" : "rgba(255,255,255,0.03)",
                    border: searchMode === m.id ? "1px solid rgba(168,85,247,0.45)" : "1px solid rgba(255,255,255,0.08)",
                    color: searchMode === m.id ? "white" : "rgba(255,255,255,0.65)",
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Search Bar */}
            <form onSubmit={handleSearch} className={hasResults ? "mb-8" : "mb-12 animate-fade-up delay-1"}>
              <div
                className="transition-all duration-300"
                style={{
                  background: "rgba(20,20,25,0.98)",
                  backdropFilter: "none",
                  border: focused ? "1px solid rgba(168,85,247,0.5)" : "1px solid rgba(255,255,255,0.1)",
                  borderRadius: "22px",
                  boxShadow: focused ? "0 0 50px -10px rgba(168,85,247,0.3), 0 0 0 4px rgba(168,85,247,0.08)" : "0 0 30px -10px rgba(0,0,0,0.3)",
                  transform: focused ? "scale(1.01)" : "scale(1)",
                  padding: "8px",
                }}
              >
                <div className="flex items-center">
                  <div className="pl-6 pr-3" style={{ color: focused ? "var(--accent)" : "rgba(255,255,255,0.3)" }}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="11" cy="11" r="8"/>
                      <path d="m21 21-4.3-4.3"/>
                    </svg>
                  </div>
                  <input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    placeholder="Ask Music anything..."
                    className="flex-1 py-5 bg-transparent focus:outline-none"
                    style={{ color: "var(--fg)", fontSize: "18px" }}
                    autoFocus
                  />
                  <button
                    type="submit"
                    disabled={loading || !query.trim()}
                    className="mr-1 px-8 py-4 text-base font-semibold rounded-2xl transition-all duration-300"
                    style={{
                      background: query.trim() ? "linear-gradient(135deg, #a855f7, #7c3aed)" : "rgba(255,255,255,0.04)",
                      color: query.trim() ? "white" : "rgba(255,255,255,0.25)",
                      cursor: query.trim() ? "pointer" : "default",
                      boxShadow: query.trim() ? "0 0 25px -5px rgba(168,85,247,0.3)" : "none",
                    }}
                  >
                    {loading ? (
                      <div className="flex items-center gap-2">
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Analyzing</span>
                      </div>
                    ) : "Search"}
                  </button>
                </div>
              </div>
            </form>

            {/* Suggestion Chips */}
            {!hasResults && !loading && (
              <div
                className="flex flex-wrap gap-4 justify-center animate-fade-up delay-2 transition-opacity duration-300"
                style={{ opacity: chipFade ? 1 : 0 }}
              >
                {SUGGESTION_SETS[suggestionIndex].map((s) => (
                  <button
                    key={s}
                    onClick={() => handleChip(s)}
                    className="suggestion-bubble"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {/* Search Intelligence Lab (unique charm) */}
            {!hasResults && !loading && (
              <div className="mt-12 space-y-8 animate-fade-up delay-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-3xl font-bold">Music Intelligence Lab</h2>
                  <span className="text-xs px-3 py-1 rounded-full" style={{ background: "rgba(168,85,247,0.12)", border: "1px solid rgba(168,85,247,0.25)", color: "var(--accent)" }}>Signal-first discovery</span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {[
                    { key: "Signal Feed", sub: "Live cross-platform movement", q: "trending cross platform tracks", score: 84 },
                    { key: "Bridge Map", sub: "Artists connecting scenes", q: "genre bridge artists", score: 76 },
                    { key: "Contrast Engine", sub: "High-distance compare pairs", q: "compare drake vs kendrick", score: 91 },
                    { key: "Opportunity Gaps", sub: "Platform imbalance opportunities", q: "deezer tracks missing spotify", score: 73 },
                  ].map((card, idx) => (
                    <button
                      key={card.key}
                      onClick={() => runSearch(card.q)}
                      className="text-left rounded-2xl p-5 transition-all duration-300 hover:-translate-y-[2px]"
                      style={{
                        background: "rgba(18,18,22,0.95)",
                        border: "1px solid rgba(255,255,255,0.08)",
                        boxShadow: "0 10px 24px rgba(0,0,0,0.25)",
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.borderColor = "rgba(168,85,247,0.35)"; e.currentTarget.style.boxShadow = "0 12px 28px rgba(0,0,0,0.34), 0 0 24px rgba(168,85,247,0.2)"; }}
                      onMouseLeave={(e) => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)"; e.currentTarget.style.boxShadow = "0 10px 24px rgba(0,0,0,0.25)"; }}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div>
                          <div className="text-xl font-bold">{card.key}</div>
                          <div className="text-sm" style={{ color: "rgba(255,255,255,0.6)" }}>{card.sub}</div>
                        </div>
                        <div className="text-right">
                          <div className="text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>Signal</div>
                          <div className="text-lg font-bold" style={{ color: "var(--accent)" }}>{card.score}</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 h-8">
                        {[0.28, 0.46, 0.35, 0.62, 0.58, 0.79, 0.66].map((h, i) => (
                          <div
                            key={i}
                            className="w-1.5 rounded-full animate-pulse"
                            style={{
                              height: `${h * 100}%`,
                              background: i % 2 === 0 ? "rgba(168,85,247,0.85)" : "rgba(59,130,246,0.75)",
                              animationDelay: `${(i + idx) * 0.1}s`,
                            }}
                          />
                        ))}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    { name: "Emerging Nodes", val: "+18%", q: "emerging underground nodes" },
                    { name: "Scene Drift", val: "0.72", q: "scene drift hip hop" },
                    { name: "Discovery Confidence", val: "88", q: "high confidence discoveries" },
                  ].map((m) => (
                    <button
                      key={m.name}
                      onClick={() => runSearch(m.q)}
                      className="rounded-2xl p-4 text-left transition-all duration-300 hover:-translate-y-[2px]"
                      style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}
                    >
                      <div className="text-xs uppercase tracking-wider mb-1" style={{ color: "rgba(255,255,255,0.55)" }}>{m.name}</div>
                      <div className="text-2xl font-bold">{m.val}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Loading State */}
          {loading && (
            <div className="max-w-3xl mx-auto w-full px-8 mt-12">
              <div className="flex flex-col items-center gap-4 py-16">
                <div className="flex items-center gap-1.5">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="w-1.5 rounded-full animate-pulse"
                      style={{
                        height: `${18 + Math.random() * 24}px`,
                        background: "var(--accent)",
                        animationDelay: `${i * 0.15}s`,
                        opacity: 0.6,
                      }}
                    />
                  ))}
                </div>
                <p className="text-sm" style={{ color: "rgba(255,255,255,0.55)" }}>
                  Analyzing your query across millions of data points...
                </p>
              </div>
            </div>
          )}

          {/* Results */}
          {hasResults && !loading && (
            <div className="max-w-5xl mx-auto w-full px-8 pb-16">
              {/* Back to Search */}
              <button
                onClick={() => { setResults(null); setSpotifyResults([]); setQuery(""); inputRef.current?.focus(); }}
                className="back-to-search-btn mb-8 flex items-center gap-3"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 12H5"/>
                  <polyline points="12 19 5 12 12 5"/>
                </svg>
                <span className="text-base font-bold">Back to Search</span>
              </button>

              {/* Quick Mode Switch (clickable post-search) */}
              <div className="mb-6 flex flex-wrap gap-2">
                {[
                  { id: "auto", label: "Auto" },
                  { id: "ask", label: "Ask" },
                  { id: "tracks", label: "Tracks" },
                  { id: "artists", label: "Artists" },
                  { id: "discover", label: "Discover" },
                ].map((m) => (
                  <button
                    key={`post-${m.id}`}
                    type="button"
                    onClick={() => handleModeSelect(m.id as any)}
                    className="px-3 py-1.5 rounded-full text-xs font-bold transition-all duration-200 cursor-pointer"
                    style={{
                      background: searchMode === m.id ? "rgba(168,85,247,0.2)" : "rgba(255,255,255,0.03)",
                      border: searchMode === m.id ? "1px solid rgba(168,85,247,0.45)" : "1px solid rgba(255,255,255,0.08)",
                      color: searchMode === m.id ? "white" : "rgba(255,255,255,0.65)",
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* Deep Analysis View */}
              {results?.sections && (
                <div className="mb-8">
                  <AnalysisView results={results} />
                </div>
              )}

              {/* Regular AI Insight Card (non-analysis results) */}
              {results && !results.sections && (
                <div className="mb-8 animate-fade-up">
                  {/* Header card */}
                  <div style={{
                    background: "rgba(18,18,22,0.95)",
                    backdropFilter: "none",
                    border: "1px solid rgba(168,85,247,0.15)",
                    borderRadius: "20px",
                    padding: "32px",
                    marginBottom: results.sections ? "16px" : "0",
                  }}>
                    {/* Track header with artwork */}
                    {results.track?.artwork_url && (
                      <div className="flex items-center gap-5 mb-6">
                        <img src={results.track.artwork_url} alt="" className="w-20 h-20 rounded-2xl object-cover" style={{ border: "2px solid var(--card-border)" }} />
                        <div>
                          <h2 className="text-2xl font-bold">{results.track?.title}</h2>
                          <p className="text-base font-semibold" style={{ color: "rgba(255,255,255,0.55)" }}>{results.track?.artist}</p>
                          {results.track?.album && <p className="text-sm font-medium mt-1" style={{ color: "rgba(255,255,255,0.5)" }}>{results.track.album}</p>}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: "rgba(168,85,247,0.15)" }}>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 2a4 4 0 0 1 4 4c0 1.5-.8 2.8-2 3.5L14 12H10l0-2.5A4 4 0 0 1 12 2z"/>
                            <path d="M10 12h4v2a2 2 0 0 1-4 0v-2z"/>
                            <circle cx="12" cy="18" r="1"/>
                            <path d="M12 15v2"/>
                          </svg>
                        </div>
                        <div>
                          <h3 className="text-base font-bold">AI Insight</h3>
                          <span className="text-sm font-bold uppercase tracking-wider" style={{ color: "var(--accent)" }}>
                            {results.intent?.replace(/_/g, " ")}
                          </span>
                        </div>
                      </div>
                      <div className="px-3 py-1.5 rounded-full text-xs font-bold" style={{ background: "rgba(168,85,247,0.1)", color: "var(--accent)" }}>
                        94% confidence
                      </div>
                    </div>

                    <p className="text-base font-semibold leading-relaxed mb-4" style={{ color: "rgba(255,255,255,0.75)" }}>
                      {results.answer}
                    </p>

                    {results.action && !results.sections && (
                      <div className="flex items-center gap-2 text-sm font-semibold p-4 rounded-xl" style={{ background: "rgba(18,18,22,0.95)", color: "rgba(255,255,255,0.55)" }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6"/></svg>
                        {results.action}
                      </div>
                    )}

                    {/* Time-of-day behavior card */}
                    {results.time_of_day && (
                      <div className="mt-5 pt-5" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                        <h4 className="text-xl font-bold mb-3">ðŸ•’ Listening Time Behavior</h4>
                        <div className="grid grid-cols-2 gap-3 mb-4">
                          <div className="p-4 rounded-xl" style={{ background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.2)" }}>
                            <p className="text-sm font-semibold" style={{ color: "rgba(255,255,255,0.65)" }}>Late-night share</p>
                            <p className="text-3xl font-black" style={{ color: "var(--accent)" }}>{results.time_of_day.night_percentage}%</p>
                          </div>
                          <div className="p-4 rounded-xl" style={{ background: "rgba(59,130,246,0.1)", border: "1px solid rgba(59,130,246,0.2)" }}>
                            <p className="text-sm font-semibold" style={{ color: "rgba(255,255,255,0.65)" }}>Peak hour</p>
                            <p className="text-3xl font-black" style={{ color: "#60a5fa" }}>{results.time_of_day.peak_hour}:00</p>
                          </div>
                        </div>
                        <div className="space-y-2">
                          {(results.time_of_day.bins || []).map((b: any) => {
                            const maxCount = Math.max(...(results.time_of_day.bins || []).map((x: any) => x.count || 0), 1);
                            const pct = ((b.count || 0) / maxCount) * 100;
                            return (
                              <div key={b.label}>
                                <div className="flex justify-between text-sm mb-1">
                                  <span style={{ color: "rgba(255,255,255,0.7)" }}>{b.label}</span>
                                  <span className="font-bold">{b.count}</span>
                                </div>
                                <div className="h-2.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.1)" }}>
                                  <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "linear-gradient(135deg, #a855f7, #3b82f6)" }} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Similar artists section */}
                    {results.similar_artists && results.similar_artists.length > 0 && (() => {
                      const list = results.similar_artists;
                      return (
                        <div className="mt-5 pt-5" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                          <div className="flex items-center justify-between mb-4">
                            <h4 className="text-xl font-bold">ðŸŽ¤ Similar Artists (Same Lane)</h4>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => moveSimilarCarousel(-1)}
                                className="px-2.5 py-1 rounded-lg text-xs"
                                style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
                              >
                                â†
                              </button>
                              <button
                                onClick={() => moveSimilarCarousel(1)}
                                className="px-2.5 py-1 rounded-lg text-xs"
                                style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
                              >
                                â†’
                              </button>
                            </div>
                          </div>

                          <div
                            ref={similarRailRef}
                            className="flex gap-3 overflow-x-auto pb-1 scroll-smooth snap-x"
                            style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
                          >
                            {list.map((a: any, i: number) => (
                              <div
                                key={`${a.name}-${i}`}
                                data-sim-card
                                onClick={() => runSearch(`who sounds like ${a.name}`)}
                                className="snap-start shrink-0 w-[190px] text-center p-3 rounded-xl transition-all cursor-pointer"
                                style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}
                              >
                                {a.image && <img src={a.image} alt="" className="w-14 h-14 rounded-full mx-auto mb-2 object-cover" />}
                                <p className="text-sm font-bold truncate">{a.name}</p>
                                <p className="text-[11px] truncate" style={{ color: "rgba(255,255,255,0.55)" }}>{(a.genres || []).slice(0, 1).join(", ") || "â€”"}</p>
                                <div className="flex flex-wrap justify-center gap-1 mt-2">
                                  <button
                                    onClick={(e) => { e.stopPropagation(); runSearch(`who sounds like ${a.name}`); }}
                                    className="px-2 py-1 rounded text-[10px]"
                                    style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
                                  >
                                    Search
                                  </button>
                                  <button
                                    onClick={(e) => { e.stopPropagation(); router.push(`/compare?mode=artists&a=${encodeURIComponent(results.query_artist || results.track?.artist || query || "")}&b=${encodeURIComponent(a.name || "")}`); }}
                                    className="px-2 py-1 rounded text-[10px]"
                                    style={{ background: "rgba(168,85,247,0.15)", border: "1px solid rgba(168,85,247,0.3)", color: "var(--accent)" }}
                                  >
                                    Compare
                                  </button>
                                  {a.spotify_url && (
                                    <a
                                      href={a.spotify_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-2 py-1 rounded text-[10px]"
                                      style={{ background: "rgba(34,197,94,0.12)", border: "1px solid rgba(34,197,94,0.3)", color: "#22c55e" }}
                                    >
                                      Open
                                    </a>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Genre breakdown */}
                    {results.genre_breakdown && results.genre_breakdown.length > 0 && (
                      <div className="mt-5 pt-5 space-y-3" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                        <h4 className="text-lg font-bold mb-3">Genre DNA</h4>
                        {results.genre_breakdown.map((g: any) => (
                          <div key={g.genre}>
                            <div className="flex justify-between text-base mb-1.5">
                              <span className="font-bold" style={{ color: "rgba(255,255,255,0.75)" }}>{g.genre}</span>
                              <span className="font-bold">{g.percentage}%</span>
                            </div>
                            <div className="h-3.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.12)" }}>
                              <div className="h-full rounded-full" style={{ width: `${g.percentage}%`, background: "linear-gradient(135deg, #a855f7, #6366f1)" }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Top artists grid */}
                    {results.top_artists && results.top_artists.length > 0 && (
                      <div className="mt-5 pt-5" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                        <h4 className="text-lg font-bold mb-4">Top Artists</h4>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                          {results.top_artists.map((a: any, i: number) => (
                            <div key={i} className="text-center p-3 rounded-xl" style={{ background: "rgba(255,255,255,0.03)" }}>
                              {a.image && <img src={a.image} alt="" className="w-16 h-16 rounded-full mx-auto mb-2 object-cover" />}
                              <p className="text-sm font-bold truncate">{a.name}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Top Tracks section */}
                    {results.top_tracks && results.top_tracks.length > 0 && (
                      <div className="mt-5 pt-5" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                        <h4 className="text-xl font-bold mb-4">ðŸŽµ Your Top Tracks</h4>
                        <div className="space-y-2">
                          {results.top_tracks.map((t: any, i: number) => (
                            <div key={t.spotify_id + i} className="flex items-center gap-4 p-4 rounded-xl transition-all duration-200 cursor-pointer"
                              style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)" }}
                              onClick={() => runSearch(`analyze ${t.name} by ${t.artist}`)}
                              onMouseEnter={(e) => { e.currentTarget.style.borderColor = "rgba(168,85,247,0.3)"; }}
                              onMouseLeave={(e) => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.06)"; }}
                            >
                              <span className="text-base font-mono w-8 text-right font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>{String(i + 1).padStart(2, "0")}</span>
                              {t.image && <img src={t.image} alt="" className="w-14 h-14 rounded-xl object-cover" />}
                              <div className="flex-1 min-w-0">
                                <p className="text-lg font-bold truncate">{t.name}</p>
                                <p className="text-base truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{t.artist}</p>
                              </div>
                              <span className="text-sm font-bold px-3 py-1 rounded-full" style={{ background: "rgba(168,85,247,0.1)", color: "var(--accent)" }}>Analyze â†’</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Recommended Tracks section */}
                    {results.recommended_tracks && results.recommended_tracks.length > 0 && (
                      <div className="mt-5 pt-5" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                        <h4 className="text-xl font-bold mb-2">âœ¨ Recommended For You</h4>
                        <p className="text-sm font-semibold mb-4" style={{ color: "rgba(255,255,255,0.4)" }}>Based on your listening history</p>
                        <div className="space-y-2">
                          {results.recommended_tracks.map((t: any, i: number) => (
                            <div key={t.spotify_id + i} className="flex items-center gap-4 p-4 rounded-xl transition-all duration-200 cursor-pointer"
                              style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)" }}
                              onClick={() => runSearch(`analyze ${t.name} by ${t.artist}`)}
                              onMouseEnter={(e) => { e.currentTarget.style.borderColor = "rgba(34,197,94,0.3)"; }}
                              onMouseLeave={(e) => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.06)"; }}
                            >
                              <span className="text-base font-mono w-8 text-right font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>{String(i + 1).padStart(2, "0")}</span>
                              {t.image && <img src={t.image} alt="" className="w-14 h-14 rounded-xl object-cover" />}
                              <div className="flex-1 min-w-0">
                                <p className="text-lg font-bold truncate">{t.name}</p>
                                <p className="text-base truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{t.artist}</p>
                              </div>
                              <span className="text-sm font-bold px-3 py-1 rounded-full" style={{ background: "rgba(34,197,94,0.1)", color: "#22c55e" }}>Discover â†’</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Vibe / general search results */}
                    {results.results && results.results.length > 0 && (
                      <div className="mt-5 pt-5 space-y-2" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                        {results.results.map((t: any, i: number) => (
                          <div key={t.spotify_id || t.name + i} className="flex items-center gap-4 p-4 rounded-xl transition-all duration-200 cursor-pointer"
                            style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)" }}
                            onClick={() => t.spotify_id ? runSearch(`analyze ${t.name} by ${t.artist}`) : null}
                            onMouseEnter={(e) => { e.currentTarget.style.borderColor = "rgba(168,85,247,0.3)"; }}
                            onMouseLeave={(e) => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.06)"; }}
                          >
                            <span className="text-base font-mono w-8 text-right font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>{String(i + 1).padStart(2, "0")}</span>
                            {t.image && <img src={t.image} alt="" className="w-14 h-14 rounded-xl object-cover" />}
                            <div className="flex-1 min-w-0">
                              <p className="text-lg font-bold truncate">{t.name}</p>
                              {t.artist && <p className="text-base truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{t.artist}</p>}
                              {t.genres && <p className="text-sm truncate mt-0.5" style={{ color: "var(--accent)" }}>{t.genres.join(" Â· ")}</p>}
                            </div>
                            {t.popularity && <span className="text-base font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>{t.popularity}</span>}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-4 mt-4 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.05)" }}>
                      <span className="text-xs font-bold" style={{ color: "rgba(255,255,255,0.55)" }}>Analyzed from 1.2M data points</span>
                      <span className="text-xs" style={{ color: "rgba(255,255,255,0.1)" }}>Â·</span>
                      <span className="text-xs font-bold" style={{ color: "rgba(255,255,255,0.55)" }}>Cross-platform: Spotify</span>
                    </div>
                  </div>

                </div>
              )}

              {/* Search Result List (tracks or artists by mode) */}
              {spotifyResults.length > 0 && (
                <div className="animate-fade-up" style={{ animationDelay: "0.1s" }}>
                  {(() => {
                    const isArtistList = spotifyResults[0]?._entityType === "artist" || searchMode === "artists";
                    return (
                      <>
                        <div className="flex items-center justify-between mb-4">
                          <h2 className="text-2xl font-semibold mt-1">{isArtistList ? "Artists" : "Tracks"}</h2>
                          <span className="text-sm" style={{ color: "rgba(255,255,255,0.55)" }}>{spotifyResults.length} results</span>
                        </div>
                        <div className="space-y-1">
                          {spotifyResults.map((track: any, i: number) => {
                            if (isArtistList) {
                              return (
                                <div
                                  key={track.id}
                                  className="flex items-center gap-5 p-5 rounded-2xl transition-all duration-200 group"
                                  style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)", cursor: "pointer", marginBottom: "4px" }}
                                  onClick={() => runSearch(`who sounds like ${track.name}`)}
                                  onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(30,30,38,1)"; e.currentTarget.style.borderColor = "rgba(168,85,247,0.3)"; }}
                                  onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(18,18,22,0.95)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.06)"; }}
                                >
                                  <span className="text-base font-mono w-8 text-right font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>{String(i + 1).padStart(2, "0")}</span>
                                  {track.image ? (
                                    <img src={track.image} alt="" className="w-16 h-16 rounded-full object-cover" style={{ border: "1px solid rgba(255,255,255,0.1)" }} />
                                  ) : (
                                    <div className="w-16 h-16 rounded-full flex items-center justify-center text-xl" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}>ðŸŽ¤</div>
                                  )}
                                  <div className="flex-1 min-w-0">
                                    <p className="text-lg font-bold truncate group-hover:text-purple-400 transition">{track.name}</p>
                                    <p className="text-base truncate mt-1" style={{ color: "rgba(255,255,255,0.5)" }}>{(track.genres || []).slice(0, 2).join(", ") || "Artist"}</p>
                                  </div>
                                  <div className="flex items-center gap-3">
                                    <span className="text-sm font-bold" style={{ color: "rgba(255,255,255,0.65)" }}>{Math.round((track.followers_total || 0) / 1000)}K followers</span>
                                    <button
                                      onClick={(e) => { e.stopPropagation(); router.push(`/compare?mode=artists&a=${encodeURIComponent(query)}&b=${encodeURIComponent(track.name)}`); }}
                                      className="px-4 py-2 text-sm font-bold rounded-xl"
                                      style={{ background: "rgba(168,85,247,0.1)", color: "var(--accent)", border: "1px solid rgba(168,85,247,0.2)" }}
                                    >
                                      Compare
                                    </button>
                                  </div>
                                </div>
                              );
                            }

                            const totalEst = track.popularity ? Math.round(Math.pow(track.popularity, 2) * 1200) : 0;
                            const activePlatforms = 2; // Spotify + Deezer
                            const avgPerPlatform = totalEst ? Math.round(totalEst / activePlatforms) : 0;
                            return (
                              <div
                                key={track.id}
                                className="flex items-center gap-5 p-5 rounded-2xl transition-all duration-200 group"
                                style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)", cursor: "pointer", marginBottom: "4px" }}
                                onClick={() => { runSearch(`analyze ${track.name} by ${track.artists?.[0]?.name || ""}`); }}
                                onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(30,30,38,1)"; e.currentTarget.style.borderColor = "rgba(168,85,247,0.3)"; }}
                                onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(18,18,22,0.95)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.06)"; }}
                              >
                                <span className="text-base font-mono w-8 text-right font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>{String(i + 1).padStart(2, "0")}</span>
                                {track.album?.images?.[0] ? (
                                  <img src={track.album.images[0].url} alt="" className="w-16 h-16 rounded-xl object-cover" style={{ border: "1px solid rgba(255,255,255,0.1)" }} />
                                ) : (
                                  <div className="w-16 h-16 rounded-xl flex items-center justify-center text-xl" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}>ðŸŽµ</div>
                                )}
                                <div className="flex-1 min-w-0">
                                  <p className="text-lg font-bold truncate group-hover:text-purple-400 transition">{track.name}</p>
                                  <p className="text-base truncate mt-1" style={{ color: "rgba(255,255,255,0.5)" }}>{track.artists?.map((a: any) => a.name).join(", ")} Â· {track.album?.name}</p>
                                  <p className="text-sm mt-1" style={{ color: "rgba(255,255,255,0.45)" }}>
                                    Avg streams/platform: {avgPerPlatform ? avgPerPlatform.toLocaleString() : "N/A"} Â· Cross-platform total est: {totalEst ? totalEst.toLocaleString() : "N/A"}
                                  </p>
                                </div>
                                <div className="flex items-center gap-5">
                                  <span className="text-base font-mono font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>{Math.floor(track.duration_ms / 60000)}:{String(Math.floor((track.duration_ms % 60000) / 1000)).padStart(2, "0")}</span>
                                  <button
                                    onClick={(e) => { e.stopPropagation(); runSearch(`analyze ${track.name} by ${track.artists?.[0]?.name || ""}`); }}
                                    className="px-6 py-2.5 text-base font-bold rounded-xl transition-all duration-200"
                                    style={{ background: "rgba(168,85,247,0.1)", color: "var(--accent)", border: "1px solid rgba(168,85,247,0.2)" }}
                                  >
                                    Analyze
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}

              {!results && spotifyResults.length === 0 && (
                <div className="text-center py-20 animate-fade-up">
                  <div className="text-5xl mb-4 opacity-30">ðŸ”</div>
                  <p className="text-base font-medium mb-1">No results found</p>
                  <p className="text-sm" style={{ color: "rgba(255,255,255,0.55)" }}>Try a different query or check your spelling</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--bg)" }}>
        <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <SearchPageInner />
    </Suspense>
  );
}
















