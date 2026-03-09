"use client";

import { Suspense, useEffect, useState, useRef, type ReactNode } from "react";
import { playTrackGlobal } from "@/components/PlayableTrack";
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
import { useRouter, useSearchParams } from "next/navigation";

type CompareMode = "artists" | "genres" | "tracks";

const MODES: { id: CompareMode; label: string; icon: ReactNode }[] = [
  {
    id: "artists", label: "Artists",
    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>,
  },
  {
    id: "genres", label: "Genres",
    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="5.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="15.5" r="2.5"/><path d="M8 17V5l12-2v10"/></svg>,
  },
  {
    id: "tracks", label: "Tracks",
    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8" fill="currentColor" stroke="none"/></svg>,
  },
];

const SLOT_COLORS = ["#8b5cf6", "#3b82f6", "#10b981", "#f59e0b"];
const SLOT_LABELS = ["A", "B", "C", "D"];

const SUGGESTIONS: Record<CompareMode, [string, string][][]> = {
  artists: [
    [["Drake", "Kendrick Lamar"], ["Travis Scott", "Playboi Carti"], ["The Weeknd", "Frank Ocean"], ["Future", "Young Thug"], ["Kanye West", "Jay-Z"], ["Lil Uzi Vert", "Lil Baby"]],
    [["J. Cole", "Kendrick Lamar"], ["21 Savage", "Metro Boomin"], ["SZA", "Summer Walker"], ["Juice WRLD", "XXXTentacion"], ["Gunna", "Lil Baby"], ["Tyler The Creator", "Frank Ocean"]],
    [["Eminem", "Jay-Z"], ["Post Malone", "The Weeknd"], ["Doja Cat", "Megan Thee Stallion"], ["A$AP Rocky", "Travis Scott"], ["Yeat", "Ken Carson"], ["Childish Gambino", "Tyler The Creator"]],
    [["Pop Smoke", "Fivio Foreign"], ["Lil Durk", "Lil Baby"], ["Nicki Minaj", "Cardi B"], ["Bad Bunny", "J Balvin"], ["Chris Brown", "Usher"], ["Mac Miller", "Kid Cudi"]],
    [["Destroy Lonely", "Yeat"], ["Don Toliver", "SoFaygo"], ["YoungBoy NBA", "Lil Durk"], ["Tory Lanez", "PartyNextDoor"], ["Bryson Tiller", "6LACK"], ["Anderson .Paak", "Bruno Mars"]],
    [["Rihanna", "Beyoncé"], ["Lil Wayne", "Drake"], ["Nipsey Hussle", "Tupac"], ["Ice Cube", "Dr. Dre"], ["Snoop Dogg", "Wiz Khalifa"], ["Migos", "Rae Sremmurd"]],
    [["Roddy Ricch", "Polo G"], ["Jack Harlow", "Lil Nas X"], ["Summer Walker", "H.E.R."], ["Daniel Caesar", "Brent Faiyaz"], ["Denzel Curry", "JID"], ["Pusha T", "Freddie Gibbs"]],
    [["Cardi B", "GloRilla"], ["Central Cee", "Dave"], ["Stormzy", "Skepta"], ["Wizkid", "Burna Boy"], ["Rema", "Ckay"], ["Tems", "Ayra Starr"]],
    [["Billie Eilish", "Olivia Rodrigo"], ["Harry Styles", "The Weeknd"], ["Dua Lipa", "Doja Cat"], ["Ariana Grande", "SZA"], ["Sabrina Carpenter", "Chappell Roan"], ["Latto", "Ice Spice"]],
    [["Playboi Carti", "Kanye West"], ["Pharrell", "Timbaland"], ["Dr. Dre", "Kanye West"], ["Andre 3000", "Lauryn Hill"], ["Erykah Badu", "Jill Scott"], ["Bob Marley", "Peter Tosh"]],
  ],
  genres: [
    [["Trap", "Drill"], ["R&B", "Soul"], ["Boom Bap", "Trap"], ["Melodic Rap", "Rage Rap"], ["Lo-Fi", "Ambient"], ["Afrobeats", "Dancehall"]],
    [["Phonk", "Hyperpop"], ["Jazz", "Blues"], ["Reggaeton", "Afrobeats"], ["Grunge", "Punk"], ["K-Pop", "Pop"], ["Grime", "UK Drill"]],
    [["Neo Soul", "R&B"], ["House", "Techno"], ["Cloud Rap", "Plugg"], ["Disco", "Funk"], ["Metal", "Punk"], ["Gospel", "Soul"]],
    [["Brooklyn Drill", "UK Drill"], ["Synthwave", "Vaporwave"], ["Dream Pop", "Shoegaze"], ["Trap", "Phonk"], ["Emo Rap", "Cloud Rap"], ["Latin", "Reggaeton"]],
    [["Amapiano", "Afrobeats"], ["Jersey Club", "House"], ["Post-Punk", "New Wave"], ["Indie", "Alternative"], ["Classical", "Jazz"], ["Rap", "Boom Bap"]],
    [["Drill", "Grime"], ["Dancehall", "Reggae"], ["Trap", "Melodic Rap"], ["Blues", "Country"], ["EDM", "House"], ["Funk", "Disco"]],
    [["Rage Rap", "Phonk"], ["Hyperpop", "EDM"], ["R&B", "Pop"], ["Soul", "Gospel"], ["Rock", "Metal"], ["Hip Hop", "Jazz"]],
    [["Lo-Fi", "Jazz"], ["Plugg", "Trap"], ["K-Pop", "J-Pop"], ["Reggaeton", "Dancehall"], ["Ambient", "Classical"], ["Punk", "Emo"]],
    [["Boom Bap", "UK Hip Hop"], ["Afrobeats", "Amapiano"], ["Cloud Rap", "Melodic Rap"], ["Techno", "Trance"], ["Grunge", "Alternative"], ["Neo Soul", "Jazz"]],
    [["Trap", "Reggaeton"], ["Drill", "Trap"], ["R&B", "Afrobeats"], ["House", "Disco"], ["Shoegaze", "Ambient"], ["Funk", "Soul"]],
  ],
  tracks: [
    [["Sicko Mode", "HUMBLE."], ["XO Tour Llif3", "Blinding Lights"], ["Goosebumps", "Antidote"], ["Passionfruit", "Nights"], ["Mask Off", "March Madness"], ["Money Trees", "Alright"]],
    [["God's Plan", "DNA."], ["Magnolia", "Shoota"], ["Lucid Dreams", "SAD!"], ["Runaway", "All Of The Lights"], ["Best Friend", "Lifestyle"], ["Praise The Lord", "New Choppa"]],
    [["One Dance", "Controlla"], ["STAY", "Peaches"], ["Bad Guy", "Blinding Lights"], ["Hotline Bling", "Earned It"], ["HUMBLE.", "Alright"], ["Rockstar", "Congratulations"]],
    [["Levitating", "Kiss Me More"], ["drivers license", "good 4 u"], ["Montero", "Industry Baby"], ["Save Your Tears", "After Hours"], ["Laugh Now Cry Later", "Wants and Needs"], ["Way 2 Sexy", "Knife Talk"]],
    [["Sky", "Magnolia"], ["New Tank", "Stop Breathing"], ["Timeless", "FE!N"], ["Popular", "Toxic"], ["Die For You", "Starboy"], ["Come & Go", "Wishing Well"]],
    [["Swimming Pools", "m.A.A.d city"], ["Power", "Stronger"], ["Nonstop", "Sicko Mode"], ["No Role Modelz", "Love Yourz"], ["Pink + White", "Ivy"], ["Self Control", "Pyramids"]],
    [["HIGHEST IN THE ROOM", "goosebumps"], ["Lemonade", "Drip Too Hard"], ["Robbery", "Lean Wit Me"], ["Die Lit", "Long Time"], ["4r Da Squaw", "No Stylist"], ["Rich Flex", "Circo Loco"]],
    [["Heartless", "Blinding Lights"], ["In My Feelings", "Nice For What"], ["Life Is Good", "Low Life"], ["Devastated", "Broccoli"], ["Bad and Boujee", "Stir Fry"], ["Black Beatles", "No Type"]],
    [["Knife Talk", "Fair Trade"], ["Wait For U", "Love You Better"], ["First Class", "Churchill Downs"], ["Big Energy", "Super Freaky Girl"], ["Creepin'", "Die For You"], ["Snooze", "Kill Bill"]],
    [["Not Like Us", "Euphoria"], ["Like That", "Family Matters"], ["luther", "tv off"], ["Timeless", "All The Stars"], ["Money Trees", "Backseat Freestyle"], ["Poetic Justice", "Bitch Don't Kill My Vibe"]],
  ],
};

const ALL_GENRES = [
  "Trap", "Drill", "R&B", "Soul", "Boom Bap", "Melodic Rap", "Rage Rap", "Lo-Fi", "Ambient",
  "Afrobeats", "Dancehall", "Rap", "Hip Hop", "Jazz", "Pop", "Rock", "Country", "EDM", "House",
  "Techno", "Reggae", "Funk", "Gospel", "Blues", "Metal", "Punk", "Indie", "Alternative",
  "Classical", "Latin", "K-Pop", "Reggaeton", "Grunge", "Emo", "Phonk", "Hyperpop", "Cloud Rap",
  "Neo Soul", "Grime", "UK Drill", "Brooklyn Drill", "Plugg", "Jersey Club", "Amapiano",
  "Synthwave", "Vaporwave", "Shoegaze", "Dream Pop", "Post-Punk", "New Wave", "Disco",
];

/* ── Autocomplete Input ─────────────────────────────────────── */

interface Suggestion { id: string; name: string; image?: string; sub?: string; }

function AutoInput({ value, onChange, placeholder, color, label, onSelect, mode, onRemove, canRemove }: {
  value: string; onChange: (v: string) => void; placeholder: string;
  color: string; label: string; onSelect: (name: string) => void; mode: CompareMode;
  onRemove?: () => void; canRemove?: boolean;
}) {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const debounceRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!value.trim() || value.length < 2) { setSuggestions([]); return; }
    debounceRef.current = setTimeout(async () => {
      try {
        if (mode === "genres") {
          const filtered = ALL_GENRES.filter(g => g.toLowerCase().includes(value.toLowerCase())).slice(0, 6);
          setSuggestions(filtered.map(g => ({ id: g, name: g, sub: "Genre" })));
          setShowSuggestions(true);
        } else {
          const type = mode === "artists" ? "artist" : "track";
          const data = await api.spotifySearch(value, type, 6);
          const items = type === "artist" ? data?.artists?.items : data?.tracks?.items;
          setSuggestions((items || []).map((item: any) => ({
            id: item.id, name: item.name,
            image: item.images?.[2]?.url || item.album?.images?.[2]?.url,
            sub: type === "artist"
              ? (item.genres?.slice(0, 2).join(", ") || `${((item.followers?.total || 0) / 1000).toFixed(0)}K followers`)
              : item.artists?.[0]?.name,
          })));
          setShowSuggestions(true);
        }
      } catch { setSuggestions([]); }
    }, 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [value, mode]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setShowSuggestions(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div className="flex-1 min-w-0" ref={containerRef}>
      <div className="flex items-center justify-between mb-2">
        <label className="text-[11px] font-semibold uppercase" style={{ color, letterSpacing: "0.08em" }}>{label}</label>
        {canRemove && onRemove && (
          <button onClick={onRemove} className="text-[11px] px-2 py-0.5 rounded-md transition-all duration-200 hover:bg-white/10" style={{ color: "var(--text-secondary)" }}>Remove</button>
        )}
      </div>
      <div className="relative">
        <input
          type="text" value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
          placeholder={placeholder}
          className="w-full rounded-xl text-sm focus:outline-none transition-all duration-250"
          style={{ padding: "14px 18px", background: "color-mix(in srgb, var(--bg-surface) 92%, transparent)", border: `1px solid var(--border-subtle)`, color: "var(--text-primary)" }}
          onFocusCapture={(e) => { e.target.style.borderColor = color; e.target.style.boxShadow = `0 0 0 3px ${color}22`; }}
          onBlur={(e) => setTimeout(() => { e.target.style.borderColor = ""; e.target.style.boxShadow = "none"; }, 200)}
        />
        {showSuggestions && suggestions.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-2 glass rounded-xl overflow-hidden" style={{ zIndex: 1000, boxShadow: "0 16px 48px rgba(0,0,0,0.4)" }}>
            <div style={{ padding: "4px" }}>
              {suggestions.map((s) => (
                <button key={s.id} onClick={() => { onSelect(s.name); onChange(s.name); setShowSuggestions(false); }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 text-left transition-all duration-150 rounded-lg hover:bg-white/[0.06]">
                  {s.image ? <img src={s.image} alt="" className="w-8 h-8 rounded-full object-cover" loading="lazy" /> : (
                    <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: "var(--bg-elevated)" }}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ opacity: 0.4 }}><circle cx="12" cy="12" r="10"/></svg>
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium truncate" style={{ color: "var(--text-primary)" }}>{s.name}</p>
                    {s.sub && <p className="text-[11px] truncate" style={{ color: "var(--text-secondary)" }}>{s.sub}</p>}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Skeleton Loader ─────────────────────────────────────── */

function ComparisonSkeleton({ cols }: { cols: number }) {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-12 rounded-xl" style={{ background: "var(--bg-surface)" }} />
      <div className="gap-4" style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {Array.from({ length: cols }).map((_, i) => (
          <div key={i} className="rounded-xl" style={{ background: "var(--bg-surface)", height: "180px" }} />
        ))}
      </div>
      <div className="h-32 rounded-xl" style={{ background: "var(--bg-surface)" }} />
      <div className="h-28 rounded-xl" style={{ background: "var(--bg-surface)" }} />
    </div>
  );
}

/* ── Helpers ─────────────────────────────────────── */

const confidenceColor = (c: number) => c >= 80 ? "#22c55e" : c >= 60 ? "#f59e0b" : "#ef4444";
const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const formatFollowers = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : `${(n / 1_000).toFixed(0)}K`;
const formatDuration = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const moodLabel = (v: number) => v > 0.6 ? "Euphoric" : v > 0.4 ? "Neutral" : v > 0.2 ? "Melancholic" : "Dark";
const energyLabel = (v: number) => v > 0.7 ? "Explosive" : v > 0.4 ? "Moderate" : "Chill";


const summarizeInsight = (answer: string) => {
  if (!answer) return [] as string[];
  return answer
    .split("\n")
    .map((line) => line.replace(/^[\-*•\s]+/, "").trim())
    .filter((line) => line && !line.startsWith("---") && !line.startsWith("___"))
    .slice(0, 4);
};

const normalizeHeader = (line: string) =>
  line
    .replace(/^[-*#\s]+/, "")
    .replace(/[🎤🎵🎧⚡🤝🌍👑]/g, "")
    .replace(/&/g, " and ")
    .trim()
    .toLowerCase();

const parseSections = (text: string) => {
  const sections: Record<string, string> = {};
  const lines = (text || "").split("\n");
  let currentKey = "";
  let currentLines: string[] = [];

  const flush = () => {
    if (!currentKey) return;
    const content = currentLines.join("\n").trim();
    if (content) sections[currentKey] = content;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const normalized = normalizeHeader(line);

    const isEntityHeader = /^['\"]?.+['\"]?\s+by\s+.+$/i.test(normalized) ||
      normalized.startsWith("artist ") ||
      normalized.startsWith("track ");

    if (normalized.includes("key differences")) {
      flush();
      currentKey = "differences";
      currentLines = [];
      continue;
    }
    if (normalized.includes("similarities")) {
      flush();
      currentKey = "similarities";
      currentLines = [];
      continue;
    }
    if (normalized.includes("impact") || normalized.includes("legacy")) {
      flush();
      currentKey = "impact";
      currentLines = [];
      continue;
    }
    if (isEntityHeader && line.length < 120) {
      flush();
      currentKey = `entity_${Object.keys(sections).filter((k) => k.startsWith("entity_")).length}`;
      currentLines = [];
      continue;
    }

    if (!/^[-━]{8,}$/.test(line)) currentLines.push(rawLine);
  }

  flush();
  return sections;
};

function buildGenreItems(profile: any, sectionKey: string): { label: string; value: string }[] {
  if (!profile) return [];
  const name = titleCase(profile.name || "");
  switch (sectionKey) {
    case "context": return [
      { label: "Era", value: profile.era || "Modern" },
      { label: "Origin", value: profile.origin || "Global" },
      { label: "Roots", value: (profile.roots || []).join(", ") || "Various influences" },
    ];
    case "sound_dna": return [
      { label: "BPM", value: profile.bpm_range || "Varies" },
      { label: "Characteristics", value: profile.characteristics || "Distinctive production style" },
    ];
    case "identification": return [
      { label: "Listen for", value: `${name}-style rhythmic pocket and production signature` },
      { label: "Key signal", value: "Groove placement + arrangement pacing" },
    ];
    case "references": return [
      { label: "Artists", value: (profile.associated_artists || profile.pioneers || []).slice(0, 5).join(", ") || "N/A" },
    ];
    case "use_cases": return [
      { label: "Best for", value: "Distinctive listening contexts" },
    ];
    default: return [];
  }
}

/* ── Main Component ─────────────────────────────────────── */

function ComparePageInner() {
  const [mode, setMode] = useState<CompareMode>("artists");
  const [inputs, setInputs] = useState<string[]>(["", ""]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [allProfiles, setAllProfiles] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);
  const [autoRun, setAutoRun] = useState(false);
  const [topTracksMap, setTopTracksMap] = useState<Record<string, any[]>>({});
  const [suggestionWindowStart, setSuggestionWindowStart] = useState(0);
  const [currentSuggestions, setCurrentSuggestions] = useState<[string, string][]>([]);
  const resultsRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const searchParams = useSearchParams();

  const showResults = !!result && !loading;
  const filledInputs = inputs.filter(i => i.trim());
  const canCompare = filledInputs.length >= 2;
  const currentMode = MODES.find(m => m.id === mode)!;
  const suggestionPool = (SUGGESTIONS[mode] || []).flat();
  const visibleSuggestionCount = 6;

  useEffect(() => { if (!api.getToken()) router.push("/login?redirect=/compare"); }, []);

  // Prefill from query params: /compare?mode=tracks&a=Song&b=Artist
  const autoTriggeredRef = useRef(false);
  useEffect(() => {
    const a = searchParams.get("a") || "";
    const b = searchParams.get("b") || "";
    const m = (searchParams.get("mode") || "").toLowerCase();

    if (m === "artists" || m === "genres" || m === "tracks") {
      setMode(m as CompareMode);
    }

    if (a || b) {
      const next = ["", ""];
      if (a) next[0] = a;
      if (b) next[1] = b;
      setInputs(next);
    }

    // Auto-trigger comparison when both a and b are provided
    if (a && b && !autoTriggeredRef.current) {
      autoTriggeredRef.current = true;
      // Defer to next tick so inputs state is set
      setTimeout(() => {
        autoTriggeredRef.current = false;
        setAutoRun(true);
      }, 100);
    }
  }, [searchParams]);

  // Initialize visible suggestions per mode
  useEffect(() => {
    const len = suggestionPool.length;
    if (!len) {
      setCurrentSuggestions([]);
      setSuggestionWindowStart(0);
      return;
    }
    const initial = Array.from({ length: Math.min(visibleSuggestionCount, len) }, (_, i) => suggestionPool[i % len]);
    setCurrentSuggestions(initial as [string, string][]);
    setSuggestionWindowStart(0);
  }, [mode]);

  // Rotate suggestions every 8s — all cards switch at the same time
  useEffect(() => {
    const len = suggestionPool.length;
    if (!len || currentSuggestions.length === 0) return;

    const interval = setInterval(() => {
      const nextStart = (suggestionWindowStart + 1) % len;
      const nextWindow = Array.from(
        { length: Math.min(visibleSuggestionCount, len) },
        (_, i) => suggestionPool[(nextStart + i) % len]
      ) as [string, string][];
      setCurrentSuggestions(nextWindow);
      setSuggestionWindowStart(nextStart);
    }, 8000);

    return () => clearInterval(interval);
  }, [mode, suggestionWindowStart, suggestionPool, currentSuggestions.length]);

  // Auto-run when triggered from URL params
  useEffect(() => {
    if (autoRun && inputs[0].trim() && inputs[1].trim() && !loading) {
      setAutoRun(false);
      runCompare();
    }
  }, [autoRun, inputs]);

  // Auto-scroll to results
  useEffect(() => {
    if (showResults && resultsRef.current) resultsRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [showResults]);

  const toggleSection = (key: string) => setExpandedSections(p => ({ ...p, [key]: !p[key] }));
  const updateInput = (idx: number, val: string) => setInputs(p => { const n = [...p]; n[idx] = val; return n; });
  const addSlot = () => { if (inputs.length < 4) setInputs(p => [...p, ""]); };
  const removeSlot = (idx: number) => { if (inputs.length > 2) setInputs(p => p.filter((_, i) => i !== idx)); };
  const swapInputs = (i: number, j: number) => setInputs(p => { const n = [...p]; [n[i], n[j]] = [n[j], n[i]]; return n; });

  const goBack = () => { setResult(null); setAllProfiles([]); setTopTracksMap({}); };
  const resetAll = () => { setResult(null); setAllProfiles([]); setTopTracksMap({}); setInputs(["", ""]); setError(""); };

  const copyResults = () => {
    if (result?.answer) { navigator.clipboard.writeText(result.answer); setCopied(true); setTimeout(() => setCopied(false), 2000); }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => { if (e.key === "Enter" && canCompare && !loading) runCompare(); };

  const fillSuggestion = (pair: [string, string]) => {
    const next = [...inputs];
    next[0] = pair[0]; next[1] = pair[1];
    setInputs(next);
  };

  const warnIfNonCompareIntent = (payload: any, requestPrompt: string) => {
    const intent = String(payload?.intent || "").toLowerCase();
    const hasAnswer = Boolean(payload?.answer);
    if (hasAnswer && intent && !intent.startsWith("compare_")) {
      console.warn(`[compare] Non-compare intent "${intent}" for prompt: ${requestPrompt}`);
    }
  };

  const runCompare = async () => {
    if (!canCompare) return;
    setLoading(true); setResult(null); setAllProfiles([]); setError(""); setExpandedSections({});

    const filled = inputs.map(i => i.trim()).filter(Boolean);
    try {
      // Primary comparison: first two items (deterministic compare router)
      let prompt = "";
      if (mode === "artists") prompt = `compare artists ${filled[0]} vs ${filled[1]}`;
      else if (mode === "genres") prompt = `compare genres ${filled[0]} vs ${filled[1]}`;
      else prompt = `compare tracks ${filled[0]} vs ${filled[1]}`;

      const data = await api.askMusicCompare(prompt);
      warnIfNonCompareIntent(data, prompt);

      // Build profiles array
      const profiles: any[] = [];
      // Slot 0 (A)
      const pA: any = { name: filled[0] };
      if (data?.data?.a) Object.assign(pA, data.data.a);
      if (data?.artist_a) Object.assign(pA, data.artist_a);
      if (data?.tracks?.a) Object.assign(pA, data.tracks.a);
      profiles.push(pA);
      // Slot 1 (B)
      const pB: any = { name: filled[1] };
      if (data?.data?.b) Object.assign(pB, data.data.b);
      if (data?.artist_b) Object.assign(pB, data.artist_b);
      if (data?.tracks?.b) Object.assign(pB, data.tracks.b);
      profiles.push(pB);

      // Extra items (3rd, 4th) — parallel fetch
      if (filled.length > 2) {
        const extras = await Promise.all(filled.slice(2).map(item => {
          const ep = mode === "genres"
            ? `compare genres ${filled[0]} vs ${item}`
            : mode === "artists"
            ? `compare artists ${filled[0]} vs ${item}`
            : `compare tracks ${filled[0]} vs ${item}`;
          return api.askMusicCompare(ep)
            .then((resp) => {
              warnIfNonCompareIntent(resp, ep);
              return resp;
            })
            .catch(() => null);
        }));
        for (let i = 0; i < extras.length; i++) {
          const ex = extras[i];
          const p: any = { name: filled[i + 2] };
          if (ex?.data?.b) Object.assign(p, ex.data.b);
          if (ex?.artist_b) Object.assign(p, ex.artist_b);
          if (ex?.tracks?.b) Object.assign(p, ex.tracks.b);
          profiles.push(p);
        }
      }

      setResult(data);
      setAllProfiles(profiles);

      // Fetch top tracks for artist comparisons (non-blocking)
      if (mode === "artists") {
        const tracksMap: Record<string, any[]> = {};
        await Promise.all(filled.map(async (artist) => {
          try {
            const searchData = await api.spotifySearch(artist, "track", 5);
            const items = searchData?.tracks?.items || [];
            tracksMap[artist] = items.map((t: any) => ({
              title: t.name, artist: t.artists?.[0]?.name || artist,
              artwork: t.album?.images?.[2]?.url || t.album?.images?.[0]?.url,
              popularity: t.popularity, preview_url: t.preview_url,
              spotify_id: t.id,
            }));
          } catch { tracksMap[artist] = []; }
        }));
        setTopTracksMap(tracksMap);
      }
    } catch (err: any) {
      setError("Failed to generate comparison. Try again.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  /* ── RENDER ─────────────────────────────────────── */

  const colCount = allProfiles.length || filledInputs.length || 2;
  const compareIntent = String(result?.intent || "").toLowerCase();
  const isGenre = compareIntent.includes("compare_genre");
  const isTrack = compareIntent.includes("compare_track");
  const intel = result?.genre_intel;
  const answerFallbackLines = summarizeInsight(result?.answer || "");

  return (
    <div className="flex flex-col" style={{ background: "var(--bg-primary)", minHeight: "100dvh" }} onKeyDown={handleKeyDown}>
      <Nav />
      <style>{`
        @keyframes marquee-scroll { 0% { transform: translateX(0); } 100% { transform: translateX(-50%); } }
        .compare-marquee { animation: marquee-scroll 30s linear infinite; }
        .compare-marquee:hover { animation-play-state: paused; }
      `}</style>
      <div className="flex-1 flex items-center justify-center" style={{ paddingBottom: 120 }}>
      <div className={`w-full px-4 sm:px-6 ${showResults || loading ? "py-8" : ""}`} style={{ maxWidth: 880, margin: "0 auto" }}>

        {/* ── PAGE HEADER ── */}
        <div className="text-center mb-10 animate-fade-up">
          <h1 className="text-3xl sm:text-4xl font-bold mb-2" style={{ letterSpacing: "-0.03em", color: "var(--text-primary)" }}>Compare</h1>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>Side-by-side AI-powered analysis</p>
        </div>

        {/* ── MODE SELECTOR ── */}
        {!showResults && (
          <div className="flex justify-center mb-8 sm:mb-10 animate-fade-up">
            <div className="inline-flex gap-1 rounded-full p-[5px]" style={{ background: "var(--bg-surface)", border: "1px solid var(--border-subtle)" }}>
              {MODES.map((m) => (
                <button key={m.id} onClick={() => { setMode(m.id); resetAll(); }}
                  className="flex items-center gap-[6px] rounded-full text-[13px] font-medium transition-all duration-200"
                  style={{
                    padding: "8px 18px",
                    background: mode === m.id ? "var(--accent-primary)" : "transparent",
                    color: mode === m.id ? "#fff" : "var(--text-secondary)",
                    cursor: "pointer",
                    border: "none",
                    boxShadow: mode === m.id ? "0 2px 8px rgba(139,92,246,0.3)" : "none",
                  }}>
                  <span style={{ display: "flex" }}>{m.icon}</span>
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ── INPUT SECTION ── */}
        {!showResults && !loading && (
          <div className="animate-fade-up space-y-10">
            {/* Input row */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
              {inputs.map((val, idx) => (
                <div key={idx} className="contents">
                  {idx > 0 && (
                    <div className="flex sm:flex-col items-center justify-center gap-1 py-1 sm:pb-3">
                      <button onClick={() => swapInputs(idx - 1, idx)} className="w-7 h-7 rounded-lg flex items-center justify-center transition-all duration-200 hover:bg-white/10" style={{ color: "var(--text-secondary)" }} title="Swap">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4"/></svg>
                      </button>
                      <div className="w-9 h-9 rounded-full flex items-center justify-center text-[10px] font-bold tracking-wider shrink-0"
                        style={{ background: "var(--bg-surface)", border: "1px solid var(--border-subtle)", color: "var(--text-secondary)" }}>VS</div>
                    </div>
                  )}
                  <AutoInput
                    value={val} onChange={(v) => updateInput(idx, v)}
                    placeholder={`Search ${currentMode.label.toLowerCase()}...`}
                    color={SLOT_COLORS[idx]} label={`${currentMode.label.slice(0, -1)} ${SLOT_LABELS[idx]}`}
                    onSelect={(n) => updateInput(idx, n)} mode={mode}
                    canRemove={inputs.length > 2} onRemove={() => removeSlot(idx)}
                  />
                </div>
              ))}
            </div>

            {/* Add slot + Compare */}
            <div className="flex items-center justify-center gap-3 !mt-14">
              {inputs.length < 4 && (
                <button onClick={addSlot}
                  className="rounded-full text-[13px] font-medium transition-all duration-200"
                  style={{ padding: "8px 20px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-subtle)", color: "var(--text-secondary)", cursor: "pointer" }}
                  onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.08)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.18)"; e.currentTarget.style.color = "#fff"; }}
                  onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.05)"; e.currentTarget.style.borderColor = "var(--border-subtle)"; e.currentTarget.style.color = "var(--text-secondary)"; }}>
                  + Add {currentMode.label.slice(0, -1)}
                </button>
              )}
              <button onClick={runCompare} disabled={!canCompare}
                className="rounded-full text-[13px] font-semibold transition-all duration-200"
                style={{
                  padding: "8px 24px",
                  background: canCompare ? "var(--accent-primary)" : "rgba(255,255,255,0.04)",
                  color: canCompare ? "#fff" : "var(--text-dim)",
                  border: "none",
                  cursor: canCompare ? "pointer" : "default",
                  boxShadow: canCompare ? "0 2px 8px rgba(139,92,246,0.3)" : "none",
                }}
                onMouseEnter={e => { if (canCompare) { e.currentTarget.style.background = "var(--accent-hover)"; e.currentTarget.style.transform = "translateY(-1px)"; e.currentTarget.style.boxShadow = "0 4px 12px rgba(139,92,246,0.4)"; } }}
                onMouseLeave={e => { if (canCompare) { e.currentTarget.style.background = "var(--accent-primary)"; e.currentTarget.style.transform = ""; e.currentTarget.style.boxShadow = "0 2px 8px rgba(139,92,246,0.3)"; } }}>
                Compare {currentMode.label}
              </button>
            </div>

            {error && <p className="text-center text-sm" style={{ color: "#ef4444" }}>{error}</p>}

            {/* Suggestions Marquee */}
            {(() => {
              const allSuggestions = suggestionPool.slice(0, 12);
              const isGenreMode = mode === "genres";
              const GENRE_COLORS: Record<string, string> = {
                "Trap": "#8b5cf6", "Drill": "#ef4444", "R&B": "#ec4899", "Soul": "#f59e0b", "Boom Bap": "#7c3aed",
                "Melodic Rap": "#6366f1", "Rage Rap": "#dc2626", "Lo-Fi": "#14b8a6", "Ambient": "#06b6d4", "Afrobeats": "#22c55e",
                "Dancehall": "#eab308", "Phonk": "#f43f5e", "Hyperpop": "#d946ef", "Jazz": "#0ea5e9", "Blues": "#3b82f6",
                "House": "#8b5cf6", "Techno": "#6366f1", "Punk": "#ef4444", "Metal": "#71717a", "Rock": "#f97316",
                "Pop": "#ec4899", "K-Pop": "#f472b6", "Reggaeton": "#84cc16", "Grunge": "#a3a3a3", "Hip Hop": "#8b5cf6",
                "EDM": "#06b6d4", "Reggae": "#22c55e", "Funk": "#f59e0b", "Disco": "#d946ef", "Gospel": "#fbbf24",
                "Country": "#ca8a04", "Latin": "#ef4444", "Indie": "#10b981", "Alternative": "#6366f1", "Classical": "#94a3b8",
              };
              const genreColor = (name: string) => GENRE_COLORS[name] || "#8b5cf6";
              const imgSeed = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12);

              const PillImage = ({ name }: { name: string }) => {
                if (isGenreMode) {
                  return <div style={{ width: 24, height: 24, borderRadius: "50%", background: genreColor(name), flexShrink: 0 }} />;
                }
                return <img src={`https://picsum.photos/seed/${imgSeed(name)}/48/48`} alt="" style={{ width: 24, height: 24, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} loading="lazy" />;
              };

              const marqueeItems = [...allSuggestions, ...allSuggestions];

              return (
                <div style={{ marginTop: 40, textAlign: "center" }}>
                  <p className="text-[11px] font-semibold uppercase" style={{ letterSpacing: "0.08em", color: "var(--text-dim)", marginBottom: 16 }}>Popular Comparisons</p>
                  <div style={{ overflow: "hidden", margin: "0 -16px", padding: "8px 0", maskImage: "linear-gradient(90deg, transparent 0%, black 8%, black 92%, transparent 100%)", WebkitMaskImage: "linear-gradient(90deg, transparent 0%, black 8%, black 92%, transparent 100%)" }}>
                    <div className="compare-marquee" style={{ display: "flex", gap: 10, width: "max-content" }}>
                      {marqueeItems.map(([a, b], i) => (
                        <button key={i} onClick={() => fillSuggestion([a, b])}
                          className="glass transition-all duration-250 hover:scale-[1.03] hover:border-white/20"
                          style={{
                            display: "flex", alignItems: "center", gap: 8, padding: "8px 14px 8px 8px",
                            borderRadius: 50, color: "var(--text-secondary)", cursor: "pointer", whiteSpace: "nowrap", fontSize: 13, fontWeight: 500,
                          }}>
                          <PillImage name={a} />
                          <span>{a}</span>
                          <span style={{ color: "var(--text-dim)", fontSize: 11 }}>vs</span>
                          <PillImage name={b} />
                          <span>{b}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* ── LOADING SKELETON ── */}
        {loading && (
          <div className="animate-fade-up">
            <p className="text-center text-sm mb-6" style={{ color: "var(--text-secondary)" }}>
              Analyzing {filledInputs.map((n, i) => <span key={i} className="font-semibold" style={{ color: "var(--text-primary)" }}>{i > 0 && " vs "}{n}</span>)}...
            </p>
            <ComparisonSkeleton cols={filledInputs.length} />
          </div>
        )}

        {/* ── RESULTS ── */}
        {showResults && (
          <div ref={resultsRef} className="space-y-5 animate-fade-up">

            {/* Result header */}
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <button onClick={goBack} className="text-xs px-3 py-1.5 rounded-lg font-medium transition-all duration-200 hover:bg-white/10" style={{ color: "var(--text-secondary)", border: "1px solid var(--border-subtle)" }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: "inline", verticalAlign: "middle", marginRight: 4 }}><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
                  Edit
                </button>
                <h2 className="text-lg sm:text-xl font-bold" style={{ letterSpacing: "-0.02em" }}>
                  {filledInputs.map((n, i) => (
                    <span key={i}>
                      {i > 0 && <span className="font-normal mx-2 text-sm" style={{ color: "var(--text-dim)" }}>vs</span>}
                      <span style={{ color: SLOT_COLORS[i] }}>{n}</span>
                    </span>
                  ))}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => swapInputs(0, 1)} className="text-xs px-3 py-1.5 rounded-lg font-medium transition-all duration-200 hover:bg-white/10" style={{ color: "var(--text-secondary)", border: "1px solid var(--border-subtle)" }}>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display: "inline", verticalAlign: "middle", marginRight: 3 }}><path d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4"/></svg>
                  Swap
                </button>
                <button onClick={copyResults} className="text-xs px-3 py-1.5 rounded-lg font-medium transition-all duration-200 hover:bg-white/10" style={{ color: copied ? "#22c55e" : "var(--text-secondary)", border: "1px solid var(--border-subtle)" }}>
                  {copied ? "Copied" : "Copy"}
                </button>
                {result.confidence && (
                  <span className="text-xs px-3 py-1.5 rounded-full font-semibold" style={{
                    background: `${confidenceColor(result.confidence)}15`, color: confidenceColor(result.confidence),
                    border: `1px solid ${confidenceColor(result.confidence)}30`,
                  }}>{result.confidence}%</span>
                )}
              </div>
            </div>

            {/* ── GENRE RESULTS ── */}
            {isGenre && (
              <>
                {/* Genre identity stat cards */}
                <div className="gap-4 animate-fade-up" style={{ display: "grid", gridTemplateColumns: `repeat(${allProfiles.length}, 1fr)`, animationDelay: "0.05s" }}>
                  {allProfiles.map((p, i) => (
                    <div key={i} className="glass p-5 rounded-2xl">
                      <div className="flex items-center gap-2 mb-4">
                        <div className="w-1 h-5 rounded-full" style={{ background: SLOT_COLORS[i] }} />
                        <h3 className="text-[15px] font-semibold" style={{ color: SLOT_COLORS[i] }}>{titleCase(p.name || "")}</h3>
                      </div>
                      <div className="space-y-2.5 text-[13px]" style={{ color: "var(--text-secondary)" }}>
                        <div className="flex justify-between"><span>Era</span><span className="font-medium" style={{ color: "var(--text-primary)" }}>{p.era || "Modern"}</span></div>
                        <div className="flex justify-between"><span>Origin</span><span className="font-medium" style={{ color: "var(--text-primary)" }}>{p.origin || "Global"}</span></div>
                        <div className="flex justify-between"><span>BPM</span><span className="font-mono font-medium" style={{ color: "var(--text-primary)" }}>{p.bpm_range || "Varies"}</span></div>
                      </div>
                      {p.characteristics && (
                        <p className="text-[12px] mt-4 leading-relaxed line-clamp-2" style={{ color: "var(--text-secondary)" }}>
                          {p.characteristics.split(".")[0]}.
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {/* Genre intel sections */}
                <div className="space-y-3">
                  {intel?.sections && intel.sections.map((sec: any, idx: number) => {
                    const COLOR_MAP: Record<string, string> = {
                      tldr: "#a855f7", context: "#3b82f6", sound_dna: "#f59e0b",
                      identification: "#22c55e", references: "#ec4899", overlap: "#f97316",
                      use_cases: "#06b6d4", explore: "#8b5cf6",
                    };
                    const DEFAULT_OPEN = new Set(["tldr", "context", "sound_dna"]);
                    const color = COLOR_MAP[sec.key] || "#a855f7";
                    const isOpen = expandedSections[sec.key] ?? DEFAULT_OPEN.has(sec.key);

                    return (
                      <div key={sec.key} className="glass rounded-2xl overflow-hidden animate-fade-up" style={{ animationDelay: `${0.1 + idx * 0.04}s` }}>
                        <button onClick={() => toggleSection(sec.key)}
                          className="w-full flex items-center justify-between px-5 py-3.5 text-left transition-all duration-200"
                          style={{ background: `${color}08` }}>
                          <h3 className="text-[11px] font-semibold flex items-center gap-2 uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
                            <span style={{ opacity: 0.7 }}>{sec.icon}</span><span>{sec.title}</span>
                          </h3>
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ color: "var(--text-dim)", transform: isOpen ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.3s ease" }}>
                            <path d="M6 9l6 6 6-6"/>
                          </svg>
                        </button>

                        {isOpen && sec.layout === "full" && (
                          <div className="px-5 pb-4 space-y-1.5">
                            {(sec.bullets || []).map((line: string, i: number) => (
                              <div key={i} className="flex items-start gap-2.5 py-0.5">
                                <span className="text-[10px] mt-0.5 shrink-0" style={{ color }}>▸</span>
                                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>{line}</p>
                              </div>
                            ))}
                          </div>
                        )}

                        {isOpen && sec.layout === "side_by_side" && (
                          <div style={{ display: "grid", gridTemplateColumns: `repeat(${allProfiles.length}, 1fr)` }}>
                            {allProfiles.map((profile, colIdx) => {
                              const items = colIdx === 0 ? (sec.a?.items || [])
                                : colIdx === 1 ? (sec.b?.items || [])
                                : buildGenreItems(profile, sec.key);
                              return (
                                <div key={colIdx} className="px-5 py-4 space-y-2.5" style={{ borderRight: colIdx < allProfiles.length - 1 ? "1px solid var(--border-subtle)" : "none" }}>
                                  <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: SLOT_COLORS[colIdx] }}>{titleCase(inputs[colIdx] || profile.name || "")}</p>
                                  {items.map((item: any, i: number) => (
                                    <div key={i}>
                                      <span className="text-[9px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-dim)" }}>{item.label}</span>
                                      <p className="text-xs mt-0.5 leading-relaxed" style={{ color: "var(--text-secondary)" }}>{item.value}</p>
                                    </div>
                                  ))}
                                </div>
                              );
                            })}
                            {sec.shared && sec.shared.length > 0 && (
                              <div className="px-5 pb-3 pt-1.5" style={{ gridColumn: `1 / -1`, borderTop: "1px solid var(--border-subtle)" }}>
                                <span className="text-[9px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-dim)" }}>Bridge Artists</span>
                                <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>{sec.shared.join(", ")}</p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {!intel?.sections && answerFallbackLines.length > 0 && (
                    <div className="glass p-5 rounded-2xl animate-fade-up">
                      <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent-primary)" }}><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z"/><path d="M12 16v-4M12 8h.01"/></svg>
                        Summary
                      </h3>
                      <div className="space-y-2">
                        {answerFallbackLines.map((line, i) => (
                          <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "var(--bg-surface)" }}>
                            <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "var(--accent-primary)" }}>▸</span>
                            <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>{line}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Confidence strip */}
                  {intel?.confidence && (
                    <div className="flex items-center gap-3 px-4 py-2.5 rounded-lg" style={{ background: `${confidenceColor(intel.confidence)}08`, border: `1px solid ${confidenceColor(intel.confidence)}20` }}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: confidenceColor(intel.confidence), flexShrink: 0 }}><path d="M20 6L9 17l-5-5"/></svg>
                      <span className="text-[10px] font-bold" style={{ color: confidenceColor(intel.confidence) }}>{intel.confidence}%</span>
                      <p className="text-[10px]" style={{ color: "var(--text-dim)" }}>{(intel.evidence || []).join(" · ")}</p>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* ── ARTIST RESULTS ── */}
            {!isGenre && !isTrack && (
              <>
                {/* Profile cards */}
                <div className="gap-4 animate-fade-up" style={{ display: "grid", gridTemplateColumns: `repeat(${allProfiles.length}, 1fr)`, animationDelay: "0.05s" }}>
                  {allProfiles.map((p, i) => (
                    <div key={i} className="glass p-5 rounded-2xl">
                      <div className="flex items-center gap-3 mb-4">
                        {p.image && <img src={p.image} alt="" className="w-12 h-12 rounded-full object-cover" style={{ border: `2px solid ${SLOT_COLORS[i]}30` }} loading="lazy" />}
                        <div className="min-w-0">
                          <p className="text-[15px] font-semibold truncate">{p.name || inputs[i]}</p>
                          <p className="text-[11px] truncate" style={{ color: "var(--text-secondary)" }}>{p.genres?.slice(0, 3).join(", ") || ""}</p>
                        </div>
                      </div>
                      {p.followers != null && (
                        <div className="space-y-2.5">
                          <div className="flex justify-between text-[13px]"><span style={{ color: "var(--text-secondary)" }}>Followers</span><span className="font-mono font-semibold">{formatFollowers(p.followers)}</span></div>
                          <div className="flex justify-between text-[13px]"><span style={{ color: "var(--text-secondary)" }}>Popularity</span><span className="font-mono font-semibold">{p.popularity}/100</span></div>
                          <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "var(--bg-surface)" }}>
                            <div className="h-full rounded-full transition-all duration-1000" style={{ width: `${p.popularity || 0}%`, background: SLOT_COLORS[i], opacity: 0.8 }} />
                          </div>
                          {p.spotify_url && <a href={p.spotify_url} target="_blank" rel="noopener noreferrer" className="text-[11px] mt-2 inline-block transition-all duration-200 hover:opacity-80" style={{ color: "var(--text-secondary)" }}>Open on Spotify</a>}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Follower comparison bar */}
                {allProfiles.length >= 2 && allProfiles.every(p => p.followers != null) && (() => {
                  const maxF = Math.max(...allProfiles.map(p => p.followers || 0));
                  const BAR_GRADIENT = "linear-gradient(90deg, rgb(88,28,235) 0%, rgb(139,92,246) 25%, rgb(236,72,153) 50%, rgb(245,158,11) 75%, rgb(239,68,68) 100%)";
                  const GSTOPS = [
                    { at: 0, r: 88, g: 28, b: 235 }, { at: 0.25, r: 139, g: 92, b: 246 },
                    { at: 0.5, r: 236, g: 72, b: 153 }, { at: 0.75, r: 245, g: 158, b: 11 }, { at: 1, r: 239, g: 68, b: 68 },
                  ];
                  const lerpC = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);
                  const colorAt = (p: number) => {
                    for (let i = 0; i < GSTOPS.length - 1; i++) {
                      if (p >= GSTOPS[i].at && p <= GSTOPS[i + 1].at) {
                        const t = (p - GSTOPS[i].at) / (GSTOPS[i + 1].at - GSTOPS[i].at);
                        return `rgb(${lerpC(GSTOPS[i].r, GSTOPS[i + 1].r, t)},${lerpC(GSTOPS[i].g, GSTOPS[i + 1].g, t)},${lerpC(GSTOPS[i].b, GSTOPS[i + 1].b, t)})`;
                      }
                    }
                    return `rgb(${GSTOPS[4].r},${GSTOPS[4].g},${GSTOPS[4].b})`;
                  };
                  return (
                    <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.15s" }}>
                      <h3 className="text-[13px] font-semibold mb-5 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.5 }}><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 17V13M12 17V7M17 17V11"/></svg>
                        Followers
                      </h3>
                      <div className="space-y-5">
                        {allProfiles.map((p, i) => {
                          const ratio = maxF > 0 ? p.followers / maxF : 0;
                          const accent = colorAt(ratio);
                          const glow = accent.replace("rgb", "rgba").replace(")", ",.2)");
                          return (
                            <div key={i}>
                              <div className="flex justify-between text-[13px] mb-2">
                                <span className="font-medium" style={{ color: "var(--text-secondary)" }}>{p.name}</span>
                                <span className="font-mono font-semibold" style={{ color: accent, transition: "color 0.3s" }}>{formatFollowers(p.followers)}</span>
                              </div>
                              <div className="h-1.5 rounded-full" style={{ background: "var(--bg-surface)", position: "relative", overflow: "visible" }}>
                                <div className="h-full rounded-full transition-all duration-1000" style={{ width: `${ratio * 100}%`, background: BAR_GRADIENT, backgroundSize: `${100 / Math.max(ratio, 0.01)}% 100%`, boxShadow: `0 0 8px ${glow}` }} />
                                <div style={{ position: "absolute", left: `${ratio * 100}%`, top: "50%", transform: "translate(-50%, -50%)", width: 10, height: 10, borderRadius: "50%", background: accent, border: "2px solid var(--text-primary)", boxShadow: `0 0 6px ${glow}`, transition: "left 1s, background 0.3s", zIndex: 2 }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Popularity comparison */}
                {allProfiles.length >= 2 && allProfiles.every(p => p.popularity != null) && (() => {
                  const POP_GRADIENT = "linear-gradient(90deg, rgb(88,28,235) 0%, rgb(139,92,246) 25%, rgb(236,72,153) 50%, rgb(245,158,11) 75%, rgb(239,68,68) 100%)";
                  return (
                    <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.2s" }}>
                      <h3 className="text-[13px] font-semibold mb-5 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.5 }}><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2z"/><path d="M12 6v6l4 2"/></svg>
                        Popularity
                      </h3>
                      <div className="gap-6" style={{ display: "grid", gridTemplateColumns: `repeat(${allProfiles.length}, 1fr)` }}>
                        {allProfiles.map((p, i) => (
                          <div key={i} className="text-center">
                            <div className="text-2xl font-bold mb-0.5" style={{ color: SLOT_COLORS[i], letterSpacing: "-0.03em" }}>{p.popularity}</div>
                            <div className="text-[11px] mb-3" style={{ color: "var(--text-dim)" }}>{p.name}</div>
                            <div className="h-1.5 rounded-full" style={{ background: "var(--bg-surface)" }}>
                              <div className="h-full rounded-full transition-all duration-1000" style={{ width: `${p.popularity}%`, background: POP_GRADIENT, backgroundSize: `${100 / Math.max(p.popularity / 100, 0.01)}% 100%` }} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Overview + Differences + Similarities (text sections) */}
                {(() => {
                  const sections = parseSections(result.answer || "");
                  const sectionKeys = Object.keys(sections);
                  const entityKeys = sectionKeys.filter(k => k.startsWith("entity_"));

                  return (
                    <>
                      {/* Entity overviews side by side */}
                      {entityKeys.length >= 2 && (
                        <div className="gap-4 animate-fade-up" style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(entityKeys.length, allProfiles.length)}, 1fr)`, animationDelay: "0.25s" }}>
                          {entityKeys.slice(0, allProfiles.length).map((key, i) => (
                            <div key={key} className="glass p-5 rounded-2xl">
                              <h3 className="text-[14px] font-semibold mb-3" style={{ color: SLOT_COLORS[i] }}>{allProfiles[i]?.name || inputs[i]}</h3>
                              <div className="text-xs leading-relaxed whitespace-pre-wrap" style={{ color: "var(--text-secondary)" }}>{sections[key]}</div>
                            </div>
                          ))}
                        </div>
                      )}

                      {sections["differences"] && (
                        <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.3s" }}>
                          <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg> Key Differences</h3>
                          <div className="space-y-2">
                            {sections["differences"].split("\n").filter(l => l.trim()).map((line, i) => (
                              <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "var(--bg-surface)" }}>
                                <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "#fbbf24", opacity: 0.6 }}>▸</span>
                                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>{line.replace(/^• ?/, "")}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {sections["similarities"] && (
                        <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.35s" }}>
                          <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/><path d="M8 12h8M12 8v8"/></svg> Similarities</h3>
                          <div className="space-y-2">
                            {sections["similarities"].split("\n").filter(l => l.trim()).map((line, i) => (
                              <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "var(--bg-surface)" }}>
                                <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "#34d399", opacity: 0.6 }}>▸</span>
                                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>{line.replace(/^• ?/, "")}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {sections["impact"] && (
                        <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.4s" }}>
                          <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent-primary)", flexShrink: 0 }}><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg> Impact & Legacy</h3>
                          <div className="space-y-2">
                            {sections["impact"].split("\n").filter(l => l.trim()).map((line, i) => (
                              <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "var(--bg-surface)" }}>
                                <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "var(--accent-primary)" }}>▸</span>
                                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>{line.replace(/^• ?/, "")}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {!sections["differences"] && !sections["similarities"] && !sections["impact"] && answerFallbackLines.length > 0 && (
                        <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.42s" }}>
                          <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent-primary)" }}><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z"/><path d="M12 16v-4M12 8h.01"/></svg>
                            Summary
                          </h3>
                          <div className="space-y-2">
                            {answerFallbackLines.map((line, i) => (
                              <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "var(--bg-surface)" }}>
                                <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "var(--accent-primary)" }}>▸</span>
                                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>{line}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Genre DNA tags */}
                      {allProfiles.some(p => p.genres?.length > 0) && (
                        <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.45s" }}>
                          <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent-primary)" }}><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg> Genre DNA</h3>
                          <div className="gap-6" style={{ display: "grid", gridTemplateColumns: `repeat(${allProfiles.length}, 1fr)` }}>
                            {allProfiles.map((p, i) => (
                              <div key={i}>
                                <p className="text-[10px] font-bold mb-2" style={{ color: SLOT_COLORS[i] }}>{p.name}</p>
                                <div className="flex flex-wrap gap-1.5">
                                  {(p.genres || []).map((g: string) => (
                                    <span key={g} className="px-2 py-1 rounded-full text-[10px] font-medium" style={{ background: `${SLOT_COLORS[i]}15`, border: `1px solid ${SLOT_COLORS[i]}30`, color: SLOT_COLORS[i] }}>{g}</span>
                                  ))}
                                  {(!p.genres || p.genres.length === 0) && <span className="text-[10px]" style={{ color: "var(--text-dim)" }}>No genres tagged</span>}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Genre overlap */}
                      {allProfiles.length >= 2 && allProfiles.every(p => p.genres?.length > 0) && (() => {
                        const genreSets = allProfiles.map(p => new Set<string>((p.genres || []).map((g: string) => g.toLowerCase())));
                        const shared = Array.from(genreSets[0]).filter(g => genreSets.slice(1).every(s => s.has(g)));
                        if (shared.length === 0) return null;
                        return (
                          <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.48s" }}>
                            <h3 className="text-[13px] font-semibold mb-3 flex items-center gap-2" style={{ color: "var(--text-primary)" }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/></svg> Genre Overlap</h3>
                            <div className="flex flex-wrap gap-1.5">
                              {shared.map(g => (
                                <span key={g} className="px-3 py-1.5 rounded-full text-[11px] font-semibold" style={{ background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.25)", color: "#22c55e" }}>{titleCase(g)}</span>
                              ))}
                            </div>
                            <p className="text-[10px] mt-2" style={{ color: "var(--text-dim)" }}>{shared.length} shared genre{shared.length !== 1 ? "s" : ""} across all artists</p>
                          </div>
                        );
                      })()}

                      {/* Top tracks per artist */}
                      {Object.keys(topTracksMap).length > 0 && (
                        <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.5s" }}>
                          <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent-primary)" }}><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg> Top Tracks</h3>
                          <div className="gap-6" style={{ display: "grid", gridTemplateColumns: `repeat(${allProfiles.length}, 1fr)` }}>
                            {allProfiles.map((p, i) => {
                              const tracks = topTracksMap[inputs[i]?.trim()] || topTracksMap[p.name] || [];
                              return (
                                <div key={i}>
                                  <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: SLOT_COLORS[i] }}>{p.name || inputs[i]}</p>
                                  <div className="space-y-1.5">
                                    {tracks.slice(0, 5).map((t: any, j: number) => (
                                      <div key={j} className="flex items-center gap-2 py-1.5 px-2 rounded-lg transition hover:bg-white/[0.04] cursor-pointer group"
                                        onClick={() => t.preview_url && playTrackGlobal?.(t.title, t.artist, t.artwork)}>
                                        <span className="text-[10px] font-bold w-4 text-center" style={{ color: "var(--text-dim)" }}>{j + 1}</span>
                                        {t.artwork && <img src={t.artwork} alt="" className="w-8 h-8 rounded object-cover" loading="lazy" />}
                                        <div className="flex-1 min-w-0">
                                          <p className="text-[11px] font-semibold truncate group-hover:text-purple-300">{t.title}</p>
                                          <p className="text-[9px] truncate" style={{ color: "var(--text-dim)" }}>{t.artist}</p>
                                        </div>
                                        {t.popularity != null && (
                                          <span className="text-[9px] font-mono" style={{ color: "var(--text-dim)" }}>{t.popularity}</span>
                                        )}
                                      </div>
                                    ))}
                                    {tracks.length === 0 && <p className="text-[10px]" style={{ color: "var(--text-dim)" }}>No tracks found</p>}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}
              </>
            )}

            {/* ── TRACK RESULTS ── */}
            {isTrack && (() => {
              const trackProfiles = allProfiles.filter(p => p.title);

              return (
                <>
                  {/* Track cards */}
                  {trackProfiles.length > 0 && (
                    <div className="gap-4 animate-fade-up" style={{ display: "grid", gridTemplateColumns: `repeat(${trackProfiles.length}, 1fr)`, animationDelay: "0.05s" }}>
                      {trackProfiles.map((t, i) => (
                        <div key={i} className="glass p-5 rounded-2xl">
                        <div className="flex items-center gap-3 mb-4">
                          {t.artwork && <img src={t.artwork} alt="" className="w-12 h-12 rounded-lg object-cover" style={{ border: `2px solid ${SLOT_COLORS[i]}25` }} loading="lazy" />}
                          <div className="min-w-0">
                            <p className="text-[14px] font-semibold truncate">{t.title}</p>
                            <p className="text-[11px] truncate" style={{ color: "var(--text-secondary)" }}>{t.artist}</p>
                            {t.album && <p className="text-[11px] truncate" style={{ color: "var(--text-dim)" }}>{t.album}</p>}
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 mb-3">
                          <div className="p-2.5 rounded-xl text-center" style={{ background: "var(--bg-surface)" }}>
                            <div className="text-lg font-bold" style={{ color: SLOT_COLORS[i], letterSpacing: "-0.02em" }}>{t.features?.tempo ? Math.round(t.features.tempo) : "?"}</div>
                            <div className="text-[10px]" style={{ color: "var(--text-dim)" }}>BPM</div>
                          </div>
                          <div className="p-2.5 rounded-xl text-center" style={{ background: "var(--bg-surface)" }}>
                            <div className="text-lg font-bold" style={{ color: SLOT_COLORS[i], letterSpacing: "-0.02em" }}>{t.key_name || "?"}</div>
                            <div className="text-[10px]" style={{ color: "var(--text-dim)" }}>Key</div>
                          </div>
                        </div>
                        <div className="space-y-2 text-[13px]">
                          <div className="flex justify-between"><span style={{ color: "var(--text-secondary)" }}>Duration</span><span className="font-mono">{t.duration_ms ? formatDuration(t.duration_ms) : "?"}</span></div>
                          <div className="flex justify-between"><span style={{ color: "var(--text-secondary)" }}>Popularity</span><span className="font-mono font-semibold">{(t.popularity ?? "?")}/100</span></div>
                          <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "var(--bg-surface)" }}>
                            <div className="h-full rounded-full" style={{ width: `${t.popularity || 0}%`, background: SLOT_COLORS[i], opacity: 0.8 }} />
                          </div>
                        </div>
                      </div>
                      ))}
                    </div>
                  )}

                  {/* Audio DNA bars */}
                  {trackProfiles.length >= 2 && trackProfiles.every(t => t.features) && (
                    <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.15s" }}>
                      <h3 className="text-[13px] font-semibold mb-5 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.5 }}><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 9h1M14 9h1M9 14h6"/></svg>
                        Audio DNA
                      </h3>
                      {["energy", "danceability", "valence", "acousticness", "speechiness", "instrumentalness"].map((metric) => {
                        const labels: Record<string, string> = { energy: "Energy", danceability: "Danceability", valence: "Mood", acousticness: "Acousticness", speechiness: "Speechiness", instrumentalness: "Instrumentalness" };
                        return (
                          <div key={metric} className="mb-4">
                            <div className="flex justify-between text-xs mb-1.5">
                              <span className="font-medium">{labels[metric]}</span>
                              <div className="flex gap-4 text-[10px] font-mono">
                                {trackProfiles.map((t, i) => <span key={i} style={{ color: SLOT_COLORS[i] }}>{pct(t.features?.[metric] ?? 0)}</span>)}
                              </div>
                            </div>
                            <div className="relative h-3 rounded-full overflow-hidden" style={{ background: "var(--bg-surface)" }}>
                              {trackProfiles.map((t, i) => (
                                <div key={i} className="absolute h-full rounded-full" style={{ width: `${(t.features?.[metric] ?? 0) * 100}%`, background: SLOT_COLORS[i], opacity: 0.6, mixBlendMode: i > 0 ? "screen" : "normal" }} />
                              ))}
                            </div>
                          </div>
                        );
                      })}
                      <div className="flex items-center gap-4 mt-3 pt-3" style={{ borderTop: "1px solid var(--border-subtle)" }}>
                        {trackProfiles.map((t, i) => (
                          <div key={i} className="flex items-center gap-1.5">
                            <div className="w-2 h-2 rounded-full" style={{ background: SLOT_COLORS[i] }} />
                            <span className="text-[10px]" style={{ color: "var(--text-dim)" }}>{t.title}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Text sections (differences, similarities) */}
                  {(() => {
                    const sections = parseSections(result.answer || "");
                    return (
                      <>
                        {sections["differences"] && (
                          <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.25s" }}>
                            <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg> Key Differences</h3>
                            <div className="space-y-2">
                              {sections["differences"].split("\n").filter(l => l.trim()).map((line, i) => (
                                <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "var(--bg-surface)" }}>
                                  <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "#fbbf24", opacity: 0.6 }}>▸</span>
                                  <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>{line.replace(/^• ?/, "")}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {sections["similarities"] && (
                          <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.3s" }}>
                            <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"/><path d="M8 12h8M12 8v8"/></svg> Similarities</h3>
                            <div className="space-y-2">
                              {sections["similarities"].split("\n").filter(l => l.trim()).map((line, i) => (
                                <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "var(--bg-surface)" }}>
                                  <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "#34d399", opacity: 0.6 }}>▸</span>
                                  <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>{line.replace(/^• ?/, "")}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {!sections["differences"] && !sections["similarities"] && answerFallbackLines.length > 0 && (
                          <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.33s" }}>
                            <h3 className="text-[13px] font-semibold mb-4 flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.5 }}><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z"/><path d="M12 16v-4M12 8h.01"/></svg>
                              Summary
                            </h3>
                            <div className="space-y-2">
                              {answerFallbackLines.map((line, i) => (
                                <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "var(--bg-surface)" }}>
                                  <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "var(--accent-primary)" }}>▸</span>
                                  <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>{line}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {trackProfiles.length < 2 && answerFallbackLines.length === 0 && (
                          <div className="glass p-5 rounded-2xl animate-fade-up" style={{ animationDelay: "0.34s" }}>
                            <p className="text-xs" style={{ color: "var(--text-dim)" }}>
                              We couldn’t load full track metadata for both tracks, but the comparison request completed.
                            </p>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </>
              );
            })()}

            {/* ── NEW COMPARISON ── */}
            <div className="text-center pt-6 animate-fade-up" style={{ animationDelay: "0.5s" }}>
              <button onClick={resetAll}
                className="px-6 py-2.5 rounded-xl text-sm font-medium transition-all duration-250 hover:bg-white/10 hover:text-white"
                style={{ border: "1px solid var(--border-subtle)", color: "var(--text-secondary)" }}>
                New Comparison
              </button>
            </div>

          </div>
        )}
      </div>
      </div>
    </div>
  );
}


export default function ComparePage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center" style={{ background: "var(--bg-primary)", minHeight: "100dvh" }}>
        <div className="w-8 h-8 rounded-full animate-spin" style={{ border: "2px solid var(--bg-elevated)", borderTopColor: "var(--accent-primary)" }} />
      </div>
    }>
      <ComparePageInner />
    </Suspense>
  );
}





