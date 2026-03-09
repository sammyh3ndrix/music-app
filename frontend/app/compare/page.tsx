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

const SLOT_COLORS = ["#a855f7", "#3b82f6", "#10b981", "#f59e0b"];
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
    <div style={{ flex: 1, minWidth: 0 }} ref={containerRef}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <label style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color }}>{label}</label>
        {canRemove && onRemove && (
          <button onClick={onRemove} style={{ fontSize: 10, padding: "2px 6px", borderRadius: 4, background: "transparent", border: "none", color: "var(--text-dim)", cursor: "pointer", display: "flex", alignItems: "center", gap: 3 }}>
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg> Remove
          </button>
        )}
      </div>
      <div style={{ position: "relative" }}>
        <input
          type="text" value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
          placeholder={placeholder}
          style={{ width: "100%", padding: "12px 16px", borderRadius: 12, fontSize: 14, outline: "none", background: "rgba(255,255,255,0.04)", border: `1.5px solid rgba(255,255,255,0.08)`, color: "var(--fg)", transition: "border-color 0.2s" }}
          onFocusCapture={(e) => (e.target.style.borderColor = color)}
          onBlur={(e) => setTimeout(() => (e.target.style.borderColor = "rgba(255,255,255,0.08)"), 200)}
        />
        {showSuggestions && suggestions.length > 0 && (
          <div style={{ position: "absolute", top: "100%", left: 0, right: 0, marginTop: 4, borderRadius: 12, overflow: "hidden", zIndex: 1000,
            background: "rgba(18,18,22,0.98)", border: "1px solid rgba(255,255,255,0.08)", boxShadow: "0 8px 30px rgba(0,0,0,0.5)",
          }}>
            {suggestions.map((s) => (
              <button key={s.id} onClick={() => { onSelect(s.name); onChange(s.name); setShowSuggestions(false); }}
                style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", textAlign: "left", background: "transparent", border: "none", borderBottom: "1px solid rgba(255,255,255,0.04)", color: "inherit", cursor: "pointer" }}>
                {s.image ? <img src={s.image} alt="" style={{ width: 28, height: 28, borderRadius: "50%", objectFit: "cover" }} loading="lazy" /> : (
                  <div style={{ width: 28, height: 28, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(255,255,255,0.05)" }}>
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="12" cy="12" r="10"/></svg>
                  </div>
                )}
                <div style={{ minWidth: 0 }}>
                  <p style={{ fontSize: 13, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</p>
                  {s.sub && <p style={{ fontSize: 10, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--text-dim)" }}>{s.sub}</p>}
                </div>
              </button>
            ))}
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
      <div className="h-10 rounded-xl" style={{ background: "rgba(255,255,255,0.03)" }} />
      <div className="gap-4" style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {Array.from({ length: cols }).map((_, i) => (
          <div key={i} className="rounded-xl" style={{ background: "rgba(255,255,255,0.03)", height: "140px" }} />
        ))}
      </div>
      <div className="h-28 rounded-xl" style={{ background: "rgba(255,255,255,0.03)" }} />
      <div className="h-28 rounded-xl" style={{ background: "rgba(255,255,255,0.03)" }} />
      <div className="h-24 rounded-xl" style={{ background: "rgba(255,255,255,0.03)" }} />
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
    <div style={{ background: "var(--bg)", minHeight: "100dvh" }} onKeyDown={handleKeyDown}>
      <Nav />
      <div style={{ maxWidth: 880, margin: "0 auto", padding: "24px 16px 120px" }}>

        {/* ── PAGE HEADER ── */}
        <div style={{ marginBottom: showResults || loading ? 24 : 40, textAlign: "center" }}>
          <h1 style={{ fontSize: 28, fontWeight: 800, letterSpacing: "-0.03em", marginBottom: 4 }}>Compare</h1>
          <p style={{ fontSize: 13, color: "var(--text-dim)" }}>Side-by-side AI-powered analysis</p>
        </div>

        {/* ── MODE SELECTOR ── */}
        {!showResults && (
          <div style={{ display: "flex", justifyContent: "center", gap: 4, marginBottom: 32 }}>
            <div style={{ display: "inline-flex", borderRadius: 10, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)", padding: 3 }}>
              {MODES.map((m) => (
                <button key={m.id} onClick={() => { setMode(m.id); resetAll(); }}
                  style={{
                    display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600,
                    background: mode === m.id ? "rgba(255,255,255,0.08)" : "transparent",
                    color: mode === m.id ? "white" : "var(--text-dim)",
                    border: "none", cursor: "pointer", transition: "all 0.15s",
                  }}>
                  <span style={{ display: "flex", opacity: mode === m.id ? 1 : 0.5 }}>{m.icon}</span>
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ── INPUT SECTION ── */}
        {!showResults && !loading && (
          <div>
            {/* Input row */}
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {inputs.map((val, idx) => (
                <div key={idx}>
                  {idx > 0 && (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "6px 0" }}>
                      <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.06)" }} />
                      <button onClick={() => swapInputs(idx - 1, idx)} style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 28, height: 28, borderRadius: "50%", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", color: "var(--text-dim)", cursor: "pointer", fontSize: 10, fontWeight: 800 }} title="Swap">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4"/></svg>
                      </button>
                      <div style={{ flex: 1, height: 1, background: "rgba(255,255,255,0.06)" }} />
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

            {/* Actions */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, marginTop: 20 }}>
              {inputs.length < 4 && (
                <button onClick={addSlot}
                  style={{ padding: "9px 16px", borderRadius: 10, fontSize: 12, fontWeight: 600, background: "transparent", border: "1px solid rgba(255,255,255,0.08)", color: "var(--text-dim)", cursor: "pointer", transition: "all 0.15s" }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.2)"; e.currentTarget.style.color = "white"; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)"; e.currentTarget.style.color = "var(--text-dim)"; }}>
                  + Add {currentMode.label.slice(0, -1)}
                </button>
              )}
              <button onClick={runCompare} disabled={!canCompare}
                style={{
                  padding: "9px 28px", borderRadius: 10, fontSize: 13, fontWeight: 700, border: "none", cursor: canCompare ? "pointer" : "not-allowed",
                  background: canCompare ? "var(--accent)" : "rgba(255,255,255,0.05)",
                  color: canCompare ? "white" : "var(--text-dim)",
                  opacity: canCompare ? 1 : 0.5, transition: "all 0.2s",
                }}>
                Compare →
              </button>
            </div>

            {error && <p style={{ textAlign: "center", fontSize: 12, color: "#ef4444", marginTop: 12 }}>{error}</p>}

            {/* Suggestions */}
            <div style={{ marginTop: 48, textAlign: "center" }}>
              <p style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-dim)", marginBottom: 16 }}>Try these</p>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 8 }}>
                {currentSuggestions.map(([a, b], i) => (
                  <button key={i} onClick={() => fillSuggestion([a, b])}
                    style={{ padding: "8px 16px", borderRadius: 8, fontSize: 13, fontWeight: 500, background: "transparent", border: "1px solid rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.5)", cursor: "pointer", transition: "all 0.15s" }}
                    onMouseEnter={e => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.15)"; e.currentTarget.style.color = "white"; }}
                    onMouseLeave={e => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.06)"; e.currentTarget.style.color = "rgba(255,255,255,0.5)"; }}>
                    {a} <span style={{ color: "rgba(255,255,255,0.25)", margin: "0 6px", fontSize: 11 }}>vs</span> {b}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── LOADING SKELETON ── */}
        {loading && (
          <div>
            <p style={{ textAlign: "center", fontSize: 13, marginBottom: 20, color: "var(--text-dim)" }}>
              Analyzing {filledInputs.map((n, i) => <span key={i} style={{ fontWeight: 600, color: "white" }}>{i > 0 && " vs "}{n}</span>)}...
            </p>
            <ComparisonSkeleton cols={filledInputs.length} />
          </div>
        )}

        {/* ── RESULTS ── */}
        {showResults && (
          <div ref={resultsRef} style={{ display: "flex", flexDirection: "column", gap: 16 }}>

            {/* Result header */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <button onClick={goBack} style={{ fontSize: 12, padding: "6px 12px", borderRadius: 8, background: "transparent", border: "1px solid rgba(255,255,255,0.08)", color: "var(--text-dim)", cursor: "pointer" }}>← Back</button>
                <h2 style={{ fontSize: 18, fontWeight: 700 }}>
                  {filledInputs.map((n, i) => (
                    <span key={i}>
                      {i > 0 && <span style={{ fontWeight: 400, margin: "0 8px", color: "var(--text-dim)", fontSize: 14 }}>vs</span>}
                      <span style={{ color: SLOT_COLORS[i] }}>{n}</span>
                    </span>
                  ))}
                </h2>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button onClick={() => swapInputs(0, 1)} style={{ fontSize: 11, padding: "5px 10px", borderRadius: 6, fontWeight: 500, background: "transparent", border: "1px solid rgba(255,255,255,0.08)", color: "var(--text-dim)", cursor: "pointer" }}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ verticalAlign: "middle", marginRight: 3 }}><path d="M7 16V4m0 0L3 8m4-4l4 4M17 8v12m0 0l4-4m-4 4l-4-4"/></svg>
                  Swap
                </button>
                <button onClick={copyResults} style={{ fontSize: 11, padding: "5px 10px", borderRadius: 6, fontWeight: 500, background: "transparent", border: "1px solid rgba(255,255,255,0.08)", color: copied ? "#22c55e" : "var(--text-dim)", cursor: "pointer" }}>
                  {copied ? "Copied" : "Copy"}
                </button>
                {result.confidence && (
                  <span style={{ fontSize: 10, padding: "4px 10px", borderRadius: 20, fontWeight: 600, background: `${confidenceColor(result.confidence)}15`, color: confidenceColor(result.confidence), border: `1px solid ${confidenceColor(result.confidence)}30` }}>{result.confidence}%</span>
                )}
              </div>
            </div>

            {/* ── GENRE RESULTS ── */}
            {isGenre && (
              <>
                {/* Genre identity stat cards */}
                <div className="gap-4 animate-fade-up" style={{ display: "grid", gridTemplateColumns: allProfiles.length <= 2 ? "repeat(auto-fit, minmax(240px, 1fr))" : `repeat(${allProfiles.length}, 1fr)`, gap: 16, animationDelay: "0.05s" }}>
                  {allProfiles.map((p, i) => (
                    <div key={i} className="glass p-5 rounded-xl" style={{ borderTop: `3px solid ${SLOT_COLORS[i]}` }}>
                      <h3 className="text-base font-bold mb-3" style={{ color: SLOT_COLORS[i] }}>{titleCase(p.name || "")}</h3>
                      <div className="space-y-2 text-xs" style={{ color: "var(--text-dim)" }}>
                        <div className="flex justify-between"><span>Era</span><span className="font-medium text-white">{p.era || "Modern"}</span></div>
                        <div className="flex justify-between"><span>Origin</span><span className="font-medium text-white">{p.origin || "Global"}</span></div>
                        <div className="flex justify-between"><span>BPM</span><span className="font-mono font-medium text-white">{p.bpm_range || "Varies"}</span></div>
                      </div>
                      {p.characteristics && (
                        <p className="text-[11px] mt-3 leading-relaxed line-clamp-2" style={{ color: "var(--text-mid)" }}>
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
                      <div key={sec.key} className="glass rounded-xl overflow-hidden animate-fade-up" style={{ animationDelay: `${0.1 + idx * 0.04}s` }}>
                        <button onClick={() => toggleSection(sec.key)}
                          className="w-full flex items-center justify-between px-5 py-3.5 text-left transition-all duration-200"
                          style={{ background: `${color}0C` }}>
                          <h3 className="text-xs font-bold flex items-center gap-2 uppercase tracking-wider">
                            <span>{sec.icon}</span><span>{sec.title}</span>
                          </h3>
                          <span className="text-[9px] font-semibold px-2.5 py-0.5 rounded-full" style={{ background: "rgba(255,255,255,0.06)", color: "var(--text-dim)" }}>
                            {isOpen ? "Hide" : "Show"}
                          </span>
                        </button>

                        {isOpen && sec.layout === "full" && (
                          <div className="px-5 pb-4 space-y-1.5">
                            {(sec.bullets || []).map((line: string, i: number) => (
                              <div key={i} className="flex items-start gap-2.5 py-0.5">
                                <span className="text-[10px] mt-0.5 shrink-0" style={{ color }}>▸</span>
                                <p className="text-xs leading-relaxed" style={{ color: "var(--text-mid)" }}>{line}</p>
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
                                <div key={colIdx} className="px-5 py-4 space-y-2.5" style={{ borderRight: colIdx < allProfiles.length - 1 ? "1px solid var(--card-border)" : "none" }}>
                                  <p className="text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: SLOT_COLORS[colIdx] }}>{titleCase(inputs[colIdx] || profile.name || "")}</p>
                                  {items.map((item: any, i: number) => (
                                    <div key={i}>
                                      <span className="text-[9px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-dim)" }}>{item.label}</span>
                                      <p className="text-xs mt-0.5 leading-relaxed" style={{ color: "var(--text-mid)" }}>{item.value}</p>
                                    </div>
                                  ))}
                                </div>
                              );
                            })}
                            {sec.shared && sec.shared.length > 0 && (
                              <div className="px-5 pb-3 pt-1.5" style={{ gridColumn: `1 / -1`, borderTop: "1px solid var(--card-border)" }}>
                                <span className="text-[9px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-dim)" }}>Bridge Artists</span>
                                <p className="text-xs mt-0.5" style={{ color: "var(--text-mid)" }}>{sec.shared.join(", ")}</p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {!intel?.sections && answerFallbackLines.length > 0 && (
                    <div className="glass p-5 rounded-xl animate-fade-up">
                      <h3 className="text-sm font-bold mb-4">Genre Comparison Summary</h3>
                      <div className="space-y-2">
                        {answerFallbackLines.map((line, i) => (
                          <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "rgba(168,85,247,0.04)", border: "1px solid rgba(168,85,247,0.08)" }}>
                            <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "var(--accent)" }}>▸</span>
                            <p className="text-xs leading-relaxed" style={{ color: "var(--text-mid)" }}>{line}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Confidence strip */}
                  {intel?.confidence && (
                    <div className="flex items-center gap-3 px-4 py-2.5 rounded-lg" style={{ background: `${confidenceColor(intel.confidence)}08`, border: `1px solid ${confidenceColor(intel.confidence)}20` }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5"/></svg>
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
                <div className="gap-4 animate-fade-up" style={{ display: "grid", gridTemplateColumns: allProfiles.length <= 2 ? "repeat(auto-fit, minmax(240px, 1fr))" : `repeat(${allProfiles.length}, 1fr)`, gap: 16, animationDelay: "0.05s" }}>
                  {allProfiles.map((p, i) => (
                    <div key={i} className="glass p-5 rounded-xl" style={{ borderTop: `3px solid ${SLOT_COLORS[i]}` }}>
                      <div className="flex items-center gap-3 mb-4">
                        {p.image && <img src={p.image} alt="" className="w-14 h-14 rounded-full object-cover" style={{ border: `2px solid ${SLOT_COLORS[i]}40` }} loading="lazy" />}
                        <div className="min-w-0">
                          <p className="text-base font-bold truncate">{p.name || inputs[i]}</p>
                          <p className="text-[10px] truncate" style={{ color: "var(--text-dim)" }}>{p.genres?.slice(0, 3).join(", ") || ""}</p>
                        </div>
                      </div>
                      {p.followers != null && (() => {
                        const popVal = p.popularity || 0;
                        const cardGrad = `linear-gradient(90deg, rgb(88,28,235) 0%, rgb(139,92,246) 25%, rgb(236,72,153) 50%, rgb(245,158,11) 75%, rgb(239,68,68) 100%)`;
                        return (
                          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}><span style={{ color: "var(--text-dim)" }}>Followers</span><span style={{ fontFamily: "monospace", fontWeight: 700 }}>{formatFollowers(p.followers)}</span></div>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}><span style={{ color: "var(--text-dim)" }}>Popularity</span><span style={{ fontFamily: "monospace", fontWeight: 700 }}>{popVal}/100</span></div>
                            <div style={{ position: "relative", height: 6, borderRadius: 3, background: "rgba(255,255,255,0.04)" }}>
                              <div style={{ height: "100%", borderRadius: 3, width: `${popVal}%`, background: cardGrad, backgroundSize: `${100 / Math.max(popVal / 100, 0.01)}% 100%`, transition: "width 1s ease" }} />
                            </div>
                            {p.spotify_url && <a href={p.spotify_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 10, marginTop: 2, display: "inline-block", color: "var(--text-dim)" }}>Open on Spotify →</a>}
                          </div>
                        );
                      })()}
                    </div>
                  ))}
                </div>

                {/* Follower comparison bar */}
                {allProfiles.length >= 2 && allProfiles.every(p => p.followers != null) && (() => {
                  const maxF = Math.max(...allProfiles.map(p => p.followers || 0));
                  const GRADIENT_STOPS = [
                    { at: 0, r: 88, g: 28, b: 235 },
                    { at: 0.25, r: 139, g: 92, b: 246 },
                    { at: 0.5, r: 236, g: 72, b: 153 },
                    { at: 0.75, r: 245, g: 158, b: 11 },
                    { at: 1, r: 239, g: 68, b: 68 },
                  ];
                  const lerp = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);
                  const colorAt = (pct: number) => {
                    let r = GRADIENT_STOPS[0].r, g = GRADIENT_STOPS[0].g, b = GRADIENT_STOPS[0].b;
                    for (let i = 0; i < GRADIENT_STOPS.length - 1; i++) {
                      if (pct >= GRADIENT_STOPS[i].at && pct <= GRADIENT_STOPS[i + 1].at) {
                        const t = (pct - GRADIENT_STOPS[i].at) / (GRADIENT_STOPS[i + 1].at - GRADIENT_STOPS[i].at);
                        r = lerp(GRADIENT_STOPS[i].r, GRADIENT_STOPS[i + 1].r, t);
                        g = lerp(GRADIENT_STOPS[i].g, GRADIENT_STOPS[i + 1].g, t);
                        b = lerp(GRADIENT_STOPS[i].b, GRADIENT_STOPS[i + 1].b, t);
                        break;
                      }
                    }
                    if (pct >= 1) { r = GRADIENT_STOPS[4].r; g = GRADIENT_STOPS[4].g; b = GRADIENT_STOPS[4].b; }
                    return { r, g, b };
                  };
                  const trackGradient = `linear-gradient(90deg, rgb(88,28,235) 0%, rgb(139,92,246) 25%, rgb(236,72,153) 50%, rgb(245,158,11) 75%, rgb(239,68,68) 100%)`;

                  return (
                    <div className="glass rounded-xl animate-fade-up" style={{ padding: 20, animationDelay: "0.15s" }}>
                      <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 20, display: "flex", alignItems: "center", gap: 8 }}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent)" }}><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 17V13M12 17V7M17 17V11"/></svg>
                        Follower Comparison
                      </h3>
                      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                        {allProfiles.map((p, i) => {
                          const pct = maxF > 0 ? p.followers / maxF : 0;
                          const { r, g, b } = colorAt(pct);
                          const accent = `rgb(${r},${g},${b})`;
                          const glow = `rgba(${r},${g},${b},.35)`;
                          return (
                            <div key={i}>
                              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
                                <span style={{ fontWeight: 600 }}>{p.name}</span>
                                <span style={{ fontFamily: "monospace", fontWeight: 800, fontSize: 14, color: accent, textShadow: `0 0 12px ${glow}`, transition: "color 0.3s, text-shadow 0.3s" }}>{formatFollowers(p.followers)}</span>
                              </div>
                              <div style={{ position: "relative", height: 8, borderRadius: 4, background: "rgba(255,255,255,0.04)", overflow: "visible" }}>
                                <div style={{
                                  position: "absolute", left: 0, top: 0, height: "100%",
                                  width: `${pct * 100}%`, borderRadius: 4,
                                  background: trackGradient,
                                  backgroundSize: `${100 / Math.max(pct, 0.01)}% 100%`,
                                  boxShadow: `0 0 14px ${glow}, 0 0 4px ${glow}`,
                                  transition: "width 1s ease",
                                }} />
                                <div style={{
                                  position: "absolute", left: `${pct * 100}%`, top: "50%",
                                  transform: "translate(-50%, -50%)",
                                  width: 14, height: 14, borderRadius: "50%",
                                  background: accent, border: "2.5px solid white",
                                  boxShadow: `0 0 12px ${glow}, 0 2px 4px rgba(0,0,0,.3)`,
                                  transition: "left 1s ease, background 0.3s",
                                  zIndex: 2,
                                }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {/* Scale */}
                      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, fontSize: 9, fontFamily: "monospace", color: "var(--text-dim)" }}>
                        <span>0</span>
                        <span>{formatFollowers(Math.round(maxF * 0.25))}</span>
                        <span>{formatFollowers(Math.round(maxF * 0.5))}</span>
                        <span>{formatFollowers(Math.round(maxF * 0.75))}</span>
                        <span>{formatFollowers(maxF)}</span>
                      </div>
                    </div>
                  );
                })()}

                {/* Popularity comparison */}
                {allProfiles.length >= 2 && allProfiles.every(p => p.popularity != null) && (() => {
                  const popGradient = `linear-gradient(90deg, rgb(88,28,235) 0%, rgb(139,92,246) 25%, rgb(236,72,153) 50%, rgb(245,158,11) 75%, rgb(239,68,68) 100%)`;
                  const GSTOPS = [
                    { at: 0, r: 88, g: 28, b: 235 }, { at: 25, r: 139, g: 92, b: 246 },
                    { at: 50, r: 236, g: 72, b: 153 }, { at: 75, r: 245, g: 158, b: 11 }, { at: 100, r: 239, g: 68, b: 68 },
                  ];
                  const lp = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);
                  const popColor = (val: number) => {
                    let r = GSTOPS[0].r, g = GSTOPS[0].g, b = GSTOPS[0].b;
                    for (let i = 0; i < GSTOPS.length - 1; i++) {
                      if (val >= GSTOPS[i].at && val <= GSTOPS[i + 1].at) {
                        const t = (val - GSTOPS[i].at) / (GSTOPS[i + 1].at - GSTOPS[i].at);
                        r = lp(GSTOPS[i].r, GSTOPS[i + 1].r, t); g = lp(GSTOPS[i].g, GSTOPS[i + 1].g, t); b = lp(GSTOPS[i].b, GSTOPS[i + 1].b, t);
                        break;
                      }
                    }
                    if (val >= 100) { r = GSTOPS[4].r; g = GSTOPS[4].g; b = GSTOPS[4].b; }
                    return `rgb(${r},${g},${b})`;
                  };
                  return (
                    <div className="glass rounded-xl animate-fade-up" style={{ padding: 20, animationDelay: "0.2s" }}>
                      <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 20, display: "flex", alignItems: "center", gap: 8 }}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#f59e0b" }}><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2z"/><path d="M12 6v6l4 2"/></svg>
                        Popularity
                      </h3>
                      <div style={{ display: "grid", gridTemplateColumns: `repeat(${allProfiles.length}, 1fr)`, gap: 20 }}>
                        {allProfiles.map((p, i) => {
                          const val = p.popularity || 0;
                          const accent = popColor(val);
                          const glow = accent.replace("rgb", "rgba").replace(")", ",.3)");
                          return (
                            <div key={i} style={{ textAlign: "center" }}>
                              <div style={{ fontSize: 32, fontWeight: 900, color: accent, textShadow: `0 0 20px ${glow}`, transition: "color 0.3s, text-shadow 0.3s", marginBottom: 4 }}>{val}</div>
                              <div style={{ fontSize: 10, color: "var(--text-dim)" }}>{p.name}</div>
                              <div style={{ position: "relative", height: 6, borderRadius: 3, marginTop: 10, background: "rgba(255,255,255,0.04)", overflow: "visible" }}>
                                <div style={{
                                  position: "absolute", left: 0, top: 0, height: "100%",
                                  width: `${val}%`, borderRadius: 3,
                                  background: popGradient,
                                  backgroundSize: `${100 / Math.max(val / 100, 0.01)}% 100%`,
                                  boxShadow: `0 0 10px ${glow}`,
                                  transition: "width 1s ease",
                                }} />
                              </div>
                            </div>
                          );
                        })}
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
                            <div key={key} className="glass p-5 rounded-xl">
                              <h3 className="text-sm font-bold mb-3" style={{ color: SLOT_COLORS[i] }}>{allProfiles[i]?.name || inputs[i]}</h3>
                              <div className="text-xs leading-relaxed whitespace-pre-wrap" style={{ color: "var(--text-mid)" }}>{sections[key]}</div>
                            </div>
                          ))}
                        </div>
                      )}

                      {sections["differences"] && (
                        <div className="glass p-5 rounded-xl animate-fade-up" style={{ animationDelay: "0.3s" }}>
                          <h3 className="text-sm font-bold mb-4 flex items-center gap-2"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg> Key Differences</h3>
                          <div className="space-y-2">
                            {sections["differences"].split("\n").filter(l => l.trim()).map((line, i) => (
                              <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "rgba(245,158,11,0.04)", border: "1px solid rgba(245,158,11,0.08)" }}>
                                <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "#f59e0b" }}>▸</span>
                                <p className="text-xs leading-relaxed" style={{ color: "var(--text-mid)" }}>{line.replace(/^• ?/, "")}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {sections["similarities"] && (
                        <div className="glass p-5 rounded-xl animate-fade-up" style={{ animationDelay: "0.35s" }}>
                          <h3 className="text-sm font-bold mb-4 flex items-center gap-2"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.42 4.58a5.4 5.4 0 00-7.65 0l-.77.78-.77-.78a5.4 5.4 0 00-7.65 7.65l8.42 8.42 8.42-8.42a5.4 5.4 0 000-7.65z"/></svg> Similarities</h3>
                          <div className="space-y-2">
                            {sections["similarities"].split("\n").filter(l => l.trim()).map((line, i) => (
                              <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "rgba(34,197,94,0.04)", border: "1px solid rgba(34,197,94,0.08)" }}>
                                <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "#22c55e" }}>▸</span>
                                <p className="text-xs leading-relaxed" style={{ color: "var(--text-mid)" }}>{line.replace(/^• ?/, "")}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {sections["impact"] && (
                        <div className="glass p-5 rounded-xl animate-fade-up" style={{ animationDelay: "0.4s" }}>
                          <h3 className="text-sm font-bold mb-4 flex items-center gap-2"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent)" }}><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z"/></svg> Impact &amp; Legacy</h3>
                          <div className="space-y-2">
                            {sections["impact"].split("\n").filter(l => l.trim()).map((line, i) => (
                              <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "rgba(168,85,247,0.04)", border: "1px solid rgba(168,85,247,0.08)" }}>
                                <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "var(--accent)" }}>▸</span>
                                <p className="text-xs leading-relaxed" style={{ color: "var(--text-mid)" }}>{line.replace(/^• ?/, "")}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {!sections["differences"] && !sections["similarities"] && !sections["impact"] && answerFallbackLines.length > 0 && (
                        <div className="glass p-5 rounded-xl animate-fade-up" style={{ animationDelay: "0.42s" }}>
                          <h3 className="text-sm font-bold mb-4">Comparison Summary</h3>
                          <div className="space-y-2">
                            {answerFallbackLines.map((line, i) => (
                              <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "rgba(168,85,247,0.04)", border: "1px solid rgba(168,85,247,0.08)" }}>
                                <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "var(--accent)" }}>▸</span>
                                <p className="text-xs leading-relaxed" style={{ color: "var(--text-mid)" }}>{line}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Genre DNA tags */}
                      {allProfiles.some(p => p.genres?.length > 0) && (
                        <div className="glass p-5 rounded-xl animate-fade-up" style={{ animationDelay: "0.45s" }}>
                          <h3 className="text-sm font-bold mb-4">Genre DNA</h3>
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
                          <div className="glass p-5 rounded-xl animate-fade-up" style={{ animationDelay: "0.48s" }}>
                            <h3 className="text-sm font-bold mb-3 flex items-center gap-2"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/></svg> Genre Overlap</h3>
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
                        <div className="glass p-5 rounded-xl animate-fade-up" style={{ animationDelay: "0.5s" }}>
                          <h3 className="text-sm font-bold mb-4">Top Tracks</h3>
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
                                        <span className="text-[10px] font-bold w-4 text-center" style={{ color: "rgba(255,255,255,0.3)" }}>{j + 1}</span>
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
                        <div key={i} className="glass p-5 rounded-xl" style={{ borderTop: `3px solid ${SLOT_COLORS[i]}` }}>
                        <div className="flex items-center gap-3 mb-4">
                          {t.artwork && <img src={t.artwork} alt="" className="w-14 h-14 rounded-lg object-cover" style={{ border: `2px solid ${SLOT_COLORS[i]}40` }} loading="lazy" />}
                          <div className="min-w-0">
                            <p className="text-sm font-bold truncate">{t.title}</p>
                            <p className="text-[10px] truncate" style={{ color: "var(--text-dim)" }}>{t.artist}</p>
                            {t.album && <p className="text-[10px] truncate" style={{ color: "var(--text-dim)" }}>{t.album}</p>}
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 mb-3">
                          <div className="p-2 rounded-lg text-center" style={{ background: "rgba(255,255,255,0.03)" }}>
                            <div className="text-lg font-black" style={{ color: SLOT_COLORS[i] }}>{t.features?.tempo ? Math.round(t.features.tempo) : "?"}</div>
                            <div className="text-[9px]" style={{ color: "var(--text-dim)" }}>BPM</div>
                          </div>
                          <div className="p-2 rounded-lg text-center" style={{ background: "rgba(255,255,255,0.03)" }}>
                            <div className="text-lg font-black" style={{ color: SLOT_COLORS[i] }}>{t.key_name || "?"}</div>
                            <div className="text-[9px]" style={{ color: "var(--text-dim)" }}>Key</div>
                          </div>
                        </div>
                        <div className="space-y-1.5 text-xs">
                          <div className="flex justify-between"><span style={{ color: "var(--text-dim)" }}>Duration</span><span className="font-mono">{t.duration_ms ? formatDuration(t.duration_ms) : "?"}</span></div>
                          <div className="flex justify-between"><span style={{ color: "var(--text-dim)" }}>Popularity</span><span className="font-mono font-bold">{(t.popularity ?? "?")}/100</span></div>
                          <div style={{ position: "relative", height: 5, borderRadius: 3, background: "rgba(255,255,255,0.04)" }}>
                            <div style={{ height: "100%", borderRadius: 3, width: `${t.popularity || 0}%`, background: "linear-gradient(90deg, rgb(88,28,235) 0%, rgb(139,92,246) 25%, rgb(236,72,153) 50%, rgb(245,158,11) 75%, rgb(239,68,68) 100%)", backgroundSize: `${100 / Math.max((t.popularity || 1) / 100, 0.01)}% 100%`, transition: "width 1s ease" }} />
                          </div>
                        </div>
                      </div>
                      ))}
                    </div>
                  )}

                  {/* Audio DNA bars */}
                  {trackProfiles.length >= 2 && trackProfiles.every(t => t.features) && (
                    <div className="glass p-5 rounded-xl animate-fade-up" style={{ animationDelay: "0.15s" }}>
                      <h3 className="text-sm font-bold mb-5">Audio DNA</h3>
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
                            <div className="relative h-3 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.04)" }}>
                              {trackProfiles.map((t, i) => (
                                <div key={i} className="absolute h-full rounded-full" style={{ width: `${(t.features?.[metric] ?? 0) * 100}%`, background: SLOT_COLORS[i], opacity: 0.6, mixBlendMode: i > 0 ? "screen" : "normal" }} />
                              ))}
                            </div>
                          </div>
                        );
                      })}
                      <div className="flex items-center gap-4 mt-3 pt-3" style={{ borderTop: "1px solid var(--card-border)" }}>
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
                          <div className="glass p-5 rounded-xl animate-fade-up" style={{ animationDelay: "0.25s" }}>
                            <h3 className="text-sm font-bold mb-4 flex items-center gap-2"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg> Key Differences</h3>
                            <div className="space-y-2">
                              {sections["differences"].split("\n").filter(l => l.trim()).map((line, i) => (
                                <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "rgba(245,158,11,0.04)" }}>
                                  <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "#f59e0b" }}>▸</span>
                                  <p className="text-xs leading-relaxed" style={{ color: "var(--text-mid)" }}>{line.replace(/^• ?/, "")}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        {sections["similarities"] && (
                          <div className="glass p-5 rounded-xl animate-fade-up" style={{ animationDelay: "0.3s" }}>
                            <h3 className="text-sm font-bold mb-4 flex items-center gap-2"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.42 4.58a5.4 5.4 0 00-7.65 0l-.77.78-.77-.78a5.4 5.4 0 00-7.65 7.65l8.42 8.42 8.42-8.42a5.4 5.4 0 000-7.65z"/></svg> Similarities</h3>
                            <div className="space-y-2">
                              {sections["similarities"].split("\n").filter(l => l.trim()).map((line, i) => (
                                <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "rgba(34,197,94,0.04)" }}>
                                  <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "#22c55e" }}>▸</span>
                                  <p className="text-xs leading-relaxed" style={{ color: "var(--text-mid)" }}>{line.replace(/^• ?/, "")}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {!sections["differences"] && !sections["similarities"] && answerFallbackLines.length > 0 && (
                          <div className="glass p-5 rounded-xl animate-fade-up" style={{ animationDelay: "0.33s" }}>
                            <h3 className="text-sm font-bold mb-4">Track Comparison Summary</h3>
                            <div className="space-y-2">
                              {answerFallbackLines.map((line, i) => (
                                <div key={i} className="flex items-start gap-3 p-3 rounded-lg" style={{ background: "rgba(168,85,247,0.04)", border: "1px solid rgba(168,85,247,0.08)" }}>
                                  <span className="text-[10px] mt-0.5 shrink-0" style={{ color: "var(--accent)" }}>▸</span>
                                  <p className="text-xs leading-relaxed" style={{ color: "var(--text-mid)" }}>{line}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {trackProfiles.length < 2 && answerFallbackLines.length === 0 && (
                          <div className="glass p-5 rounded-xl animate-fade-up" style={{ animationDelay: "0.34s" }}>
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
            <div style={{ textAlign: "center", paddingTop: 24 }}>
              <button onClick={resetAll}
                style={{ padding: "9px 20px", borderRadius: 10, fontSize: 13, fontWeight: 600, background: "transparent", border: "1px solid rgba(255,255,255,0.08)", color: "var(--text-dim)", cursor: "pointer", transition: "all 0.15s" }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.2)"; e.currentTarget.style.color = "white"; }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)"; e.currentTarget.style.color = "var(--text-dim)"; }}>
                ← New Comparison
              </button>
            </div>

          </div>
        )}
      </div>
    </div>
  );
}


export default function ComparePage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center" style={{ background: "var(--bg)", minHeight: "100dvh" }}>
        <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <ComparePageInner />
    </Suspense>
  );
}





