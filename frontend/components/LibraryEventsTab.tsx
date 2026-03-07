"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/api";

type DateWindow = "tonight" | "this_week" | "this_month";
type DiscoveryMode = "known" | "mix" | "discover";
type VenueSize = "all" | "small" | "mid" | "large";
type EventType = "all" | "headline" | "festival" | "small_venue" | "club" | "arena";

type EventCardData = {
  id?: string;
  name: string;
  date?: string;
  time?: string;
  venue?: string;
  city?: string;
  state?: string;
  min_price?: number | null;
  max_price?: number | null;
  currency?: string;
  image?: string | null;
  url?: string;
  match_score?: number;
  reason?: string;
  matched_genres?: string[];
  related_artists?: string[];
  popularity_level?: string;
  user_affinity_score?: number;
  discovery_score?: number;
  distance_km?: number | null;
  event_type?: EventType;
};

type ComboOption = {
  label: string;
  value: string;
  keywords?: string[];
};

const US_STATES: Array<{ code: string; name: string }> = [
  { code: "AL", name: "Alabama" },
  { code: "AK", name: "Alaska" },
  { code: "AZ", name: "Arizona" },
  { code: "AR", name: "Arkansas" },
  { code: "CA", name: "California" },
  { code: "CO", name: "Colorado" },
  { code: "CT", name: "Connecticut" },
  { code: "DE", name: "Delaware" },
  { code: "FL", name: "Florida" },
  { code: "GA", name: "Georgia" },
  { code: "HI", name: "Hawaii" },
  { code: "ID", name: "Idaho" },
  { code: "IL", name: "Illinois" },
  { code: "IN", name: "Indiana" },
  { code: "IA", name: "Iowa" },
  { code: "KS", name: "Kansas" },
  { code: "KY", name: "Kentucky" },
  { code: "LA", name: "Louisiana" },
  { code: "ME", name: "Maine" },
  { code: "MD", name: "Maryland" },
  { code: "MA", name: "Massachusetts" },
  { code: "MI", name: "Michigan" },
  { code: "MN", name: "Minnesota" },
  { code: "MS", name: "Mississippi" },
  { code: "MO", name: "Missouri" },
  { code: "MT", name: "Montana" },
  { code: "NE", name: "Nebraska" },
  { code: "NV", name: "Nevada" },
  { code: "NH", name: "New Hampshire" },
  { code: "NJ", name: "New Jersey" },
  { code: "NM", name: "New Mexico" },
  { code: "NY", name: "New York" },
  { code: "NC", name: "North Carolina" },
  { code: "ND", name: "North Dakota" },
  { code: "OH", name: "Ohio" },
  { code: "OK", name: "Oklahoma" },
  { code: "OR", name: "Oregon" },
  { code: "PA", name: "Pennsylvania" },
  { code: "RI", name: "Rhode Island" },
  { code: "SC", name: "South Carolina" },
  { code: "SD", name: "South Dakota" },
  { code: "TN", name: "Tennessee" },
  { code: "TX", name: "Texas" },
  { code: "UT", name: "Utah" },
  { code: "VT", name: "Vermont" },
  { code: "VA", name: "Virginia" },
  { code: "WA", name: "Washington" },
  { code: "WV", name: "West Virginia" },
  { code: "WI", name: "Wisconsin" },
  { code: "WY", name: "Wyoming" },
];

const MAJOR_US_CITIES = [
  "New York", "Los Angeles", "Chicago", "Houston", "Phoenix", "Philadelphia", "San Antonio", "San Diego", "Dallas", "San Jose",
  "Austin", "Jacksonville", "Fort Worth", "Columbus", "Charlotte", "San Francisco", "Indianapolis", "Seattle", "Denver", "Washington",
  "Boston", "El Paso", "Nashville", "Detroit", "Oklahoma City", "Portland", "Las Vegas", "Memphis", "Louisville", "Baltimore",
  "Milwaukee", "Albuquerque", "Tucson", "Fresno", "Sacramento", "Mesa", "Kansas City", "Atlanta", "Long Beach", "Colorado Springs",
  "Raleigh", "Miami", "Virginia Beach", "Omaha", "Oakland", "Minneapolis", "Tulsa", "Arlington", "Tampa", "New Orleans",
  "Wichita", "Cleveland", "Bakersfield", "Aurora", "Anaheim", "Honolulu", "Santa Ana", "Riverside", "Corpus Christi", "Lexington",
  "Stockton", "St. Louis", "Cincinnati", "Pittsburgh", "Greensboro", "Anchorage", "Plano", "Lincoln", "Orlando", "Irvine",
  "Newark", "Toledo", "Durham", "Chula Vista", "Fort Wayne", "Jersey City", "St. Paul", "Laredo", "Buffalo", "Madison",
  "Lubbock", "Chandler", "Scottsdale", "Reno", "Glendale", "Gilbert", "Winston-Salem", "North Las Vegas", "Norfolk", "Chesapeake",
  "Garland", "Irving", "Hialeah", "Fremont", "Boise", "Richmond", "Baton Rouge", "Spokane", "Des Moines", "Tacoma"
];

const sectionMeta: Array<{ key: string; title: string; icon: string; accent: string }> = [
  { key: "for_you", title: "For You", icon: "🎯", accent: "rgba(168,85,247,0.24)" },
  { key: "near_you", title: "Near You", icon: "📍", accent: "rgba(59,130,246,0.2)" },
  { key: "artists_you_follow_on_tour", title: "Artists You Follow on Tour", icon: "🎤", accent: "rgba(236,72,153,0.2)" },
  { key: "similar_artists_live", title: "Similar Artists Live", icon: "✨", accent: "rgba(245,158,11,0.2)" },
  { key: "trending_shows", title: "Trending Shows", icon: "🔥", accent: "rgba(239,68,68,0.2)" },
  { key: "genre_nights_festivals", title: "Genre Nights / Festivals", icon: "🌌", accent: "rgba(34,197,94,0.2)" },
];

function resolveStateCode(input: string) {
  const cleaned = input.trim().toLowerCase();
  if (!cleaned) return "";
  const match = US_STATES.find((state) => state.code.toLowerCase() === cleaned || state.name.toLowerCase() === cleaned);
  if (match) return match.code;
  return cleaned.length === 2 ? cleaned.toUpperCase() : "";
}

function TypeaheadCombobox({
  value,
  options,
  placeholder,
  emptyText,
  onValueChange,
  onSelect,
  className,
}: {
  value: string;
  options: ComboOption[];
  placeholder: string;
  emptyText: string;
  onValueChange: (value: string) => void;
  onSelect?: (option: ComboOption) => void;
  className?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const filteredOptions = useMemo(() => {
    const query = value.trim().toLowerCase();
    if (!query) return options.slice(0, 16);
    return options
      .filter((option) => {
        const haystack = [option.label, option.value, ...(option.keywords || [])].join(" ").toLowerCase();
        return haystack.includes(query);
      })
      .slice(0, 16);
  }, [options, value]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [value, isOpen]);

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, []);

  const commitOption = (option: ComboOption) => {
    onValueChange(option.label);
    onSelect?.(option);
    setIsOpen(false);
  };

  return (
    <div ref={wrapperRef} className={`relative ${className || ""}`}>
      <input
        value={value}
        onFocus={() => setIsOpen(true)}
        onChange={(e) => {
          onValueChange(e.target.value);
          setIsOpen(true);
        }}
        onKeyDown={(e) => {
          if (!isOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            setIsOpen(true);
            return;
          }
          if (!isOpen) return;

          if (e.key === "ArrowDown") {
            e.preventDefault();
            setHighlightedIndex((prev) => (prev + 1) % Math.max(filteredOptions.length, 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHighlightedIndex((prev) => (prev - 1 + Math.max(filteredOptions.length, 1)) % Math.max(filteredOptions.length, 1));
          } else if (e.key === "Enter") {
            if (filteredOptions.length) {
              e.preventDefault();
              commitOption(filteredOptions[highlightedIndex]);
            }
          } else if (e.key === "Escape") {
            e.preventDefault();
            setIsOpen(false);
          }
        }}
        placeholder={placeholder}
        className="w-full rounded-xl px-3 py-2.5 text-[13px]"
        style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}
      />

      {isOpen ? (
        <div
          className="absolute z-30 mt-1 w-full rounded-xl overflow-hidden"
          style={{ background: "rgba(10,6,20,0.96)", border: "1px solid rgba(168,85,247,0.28)", boxShadow: "0 10px 30px rgba(0,0,0,0.3)" }}
        >
          <div className="max-h-56 overflow-y-auto">
            {filteredOptions.length ? (
              filteredOptions.map((option, index) => (
                <button
                  key={`${option.value}-${option.label}`}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => commitOption(option)}
                  className="w-full text-left px-3 py-2 text-[13px] transition-colors"
                  style={{
                    background: index === highlightedIndex ? "rgba(168,85,247,0.22)" : "transparent",
                    color: index === highlightedIndex ? "#f3e8ff" : "rgba(255,255,255,0.86)",
                  }}
                >
                  {option.label}
                </button>
              ))
            ) : (
              <div className="px-3 py-2 text-[12px] text-white/55">{emptyText}</div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function EventCard({ ev }: { ev: EventCardData }) {
  const price =
    ev.min_price || ev.max_price
      ? `${ev.min_price ? `$${Math.round(ev.min_price)}` : ""}${ev.max_price ? ` - $${Math.round(ev.max_price)}` : ""} ${ev.currency || ""}`.trim()
      : "Price TBA";

  return (
    <a
      href={ev.url || "#"}
      target="_blank"
      rel="noreferrer"
      className="rounded-2xl overflow-hidden transition-all hover:scale-[1.01]"
      style={{ background: "rgba(10,6,20,0.62)", border: "1px solid rgba(168,85,247,0.16)", backdropFilter: "blur(10px)" }}
    >
      {ev.image ? <img src={ev.image} className="w-full h-36 object-cover" loading="lazy" /> : null}
      <div className="p-4 space-y-2">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[15px] font-bold line-clamp-2">{ev.name}</p>
          <div className="text-[12px] font-black px-2 py-1 rounded-lg" style={{ background: "rgba(168,85,247,0.22)", color: "#e9d5ff" }}>
            {ev.match_score ?? 0}
          </div>
        </div>

        <p className="text-[12px] text-white/70">{ev.date || "Date TBA"}{ev.time ? ` · ${ev.time}` : ""}</p>
        <p className="text-[12px] text-white/55">{ev.venue || "Venue TBA"} · {ev.city || "Unknown"}{ev.state ? `, ${ev.state}` : ""}</p>

        <div className="flex items-center justify-between text-[12px]">
          <span className="text-white/80">{price}</span>
          <span className="text-white/50">{ev.distance_km != null ? `${ev.distance_km} km` : "Distance N/A"}</span>
        </div>

        <div className="flex items-center gap-2 flex-wrap text-[11px]">
          <span className="px-2 py-0.5 rounded-full" style={{ background: "rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.82)" }}>{ev.event_type || "headline"}</span>
          <span className="px-2 py-0.5 rounded-full" style={{ background: "rgba(168,85,247,0.15)", color: "#d8b4fe" }}>{ev.popularity_level || "rising"}</span>
        </div>

        {ev.reason ? <p className="text-[12px]" style={{ color: "#c4b5fd" }}>{ev.reason}</p> : null}
      </div>
    </a>
  );
}

export default function LibraryEventsTab() {
  const [eventQuery, setEventQuery] = useState("Drake");
  const [eventCity, setEventCity] = useState("New York");
  const [eventState, setEventState] = useState("NY");
  const [eventStateInput, setEventStateInput] = useState("New York (NY)");
  const [dateWindow, setDateWindow] = useState<DateWindow>("this_month");
  const [maxDistanceKm, setMaxDistanceKm] = useState(120);
  const [genre, setGenre] = useState("all");
  const [maxPrice, setMaxPrice] = useState(0);
  const [venueSize, setVenueSize] = useState<VenueSize>("all");
  const [eventType, setEventType] = useState<EventType>("all");
  const [onlyFollowed, setOnlyFollowed] = useState(false);
  const [discoveryMode, setDiscoveryMode] = useState<DiscoveryMode>("mix");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [payload, setPayload] = useState<any>(null);

  const sections = payload?.sections || {};

  const stateOptions = useMemo<ComboOption[]>(
    () => US_STATES.map((state) => ({ label: `${state.name} (${state.code})`, value: state.code, keywords: [state.name, state.code] })),
    []
  );

  const cityOptions = useMemo<ComboOption[]>(
    () => Array.from(new Set(MAJOR_US_CITIES)).map((city) => ({ label: city, value: city, keywords: [city] })),
    []
  );

  const topGenres = useMemo<string[]>(() => {
    const base = payload?.summary?.signal_summary?.top_genres || [];
    const normalized = Array.from(new Set((base as any[]).map((g) => String(g).toLowerCase()))).slice(0, 8) as string[];
    return ["all", ...normalized];
  }, [payload]);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.eventIntelligence({
        city: eventCity,
        stateCode: eventState,
        dateWindow,
        maxDistanceKm,
        genre,
        maxPrice,
        venueSize,
        eventType,
        onlyFollowed,
        discoveryMode,
        q: eventQuery,
        size: 55,
      });
      setPayload(res || null);
      if (!res?.found && res?.error) setError(res.error);
    } catch (e: any) {
      setError(e?.message || "Failed to load event intelligence");
      setPayload(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl p-5" style={{ background: "rgba(10,6,20,0.55)", border: "1px solid rgba(139,92,246,0.12)", backdropFilter: "blur(12px)" }}>
        <h2 className="text-[20px] font-bold">Live shows for your taste profile</h2>
        <p className="text-[13px] mt-1 text-white/60">Personalized live event intelligence across artists you love and discovery picks.</p>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
          <input value={eventQuery} onChange={(e) => setEventQuery(e.target.value)} placeholder="Artist / keyword" className="rounded-xl px-3 py-2.5 text-[13px]" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }} />

          <TypeaheadCombobox
            value={eventCity}
            onValueChange={setEventCity}
            options={cityOptions}
            placeholder="City"
            emptyText="No city matches yet — keep typing"
          />

          <TypeaheadCombobox
            value={eventStateInput}
            onValueChange={(value) => {
              setEventStateInput(value);
              setEventState(resolveStateCode(value));
            }}
            onSelect={(option) => {
              setEventState(option.value);
              setEventStateInput(option.label);
            }}
            options={stateOptions}
            placeholder="State"
            emptyText="No matching states"
          />

          <select value={dateWindow} onChange={(e) => setDateWindow(e.target.value as DateWindow)} className="rounded-xl px-3 py-2.5 text-[13px]" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}>
            <option value="tonight">Tonight</option>
            <option value="this_week">This Week</option>
            <option value="this_month">This Month</option>
          </select>

          <select value={discoveryMode} onChange={(e) => setDiscoveryMode(e.target.value as DiscoveryMode)} className="rounded-xl px-3 py-2.5 text-[13px]" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}>
            <option value="known">Known Artists</option>
            <option value="mix">Mix</option>
            <option value="discover">Discover</option>
          </select>

          <input type="number" min={0} value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value || 0))} placeholder="Max price" className="rounded-xl px-3 py-2.5 text-[13px]" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }} />
          <input type="number" min={10} value={maxDistanceKm} onChange={(e) => setMaxDistanceKm(Number(e.target.value || 120))} placeholder="Distance km" className="rounded-xl px-3 py-2.5 text-[13px]" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }} />

          <select value={genre} onChange={(e) => setGenre(e.target.value)} className="rounded-xl px-3 py-2.5 text-[13px]" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}>
            {topGenres.map((g: string) => <option value={g} key={g}>{g === "all" ? "All genres" : g}</option>)}
          </select>

          <select value={venueSize} onChange={(e) => setVenueSize(e.target.value as VenueSize)} className="rounded-xl px-3 py-2.5 text-[13px]" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}>
            <option value="all">All venue sizes</option>
            <option value="small">Small venue</option>
            <option value="mid">Mid-size headline</option>
            <option value="large">Large arena/festival</option>
          </select>

          <select value={eventType} onChange={(e) => setEventType(e.target.value as EventType)} className="rounded-xl px-3 py-2.5 text-[13px]" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }}>
            <option value="all">All event types</option>
            <option value="headline">Headline</option>
            <option value="festival">Festival</option>
            <option value="small_venue">Small Venue</option>
            <option value="club">Club</option>
            <option value="arena">Arena</option>
          </select>
        </div>

        <div className="mt-3 flex items-center justify-between">
          <label className="text-[13px] text-white/70 flex items-center gap-2">
            <input type="checkbox" checked={onlyFollowed} onChange={(e) => setOnlyFollowed(e.target.checked)} />
            Only artists I follow
          </label>
          <button onClick={load} className="px-5 py-2 rounded-xl text-[13px] font-bold" style={{ background: "linear-gradient(135deg, #7c3aed, #a855f7)" }}>
            Refresh
          </button>
        </div>
      </div>

      {loading ? <div className="text-center py-8 text-white/60">Building personalized event intelligence...</div> : null}
      {error ? <div className="text-red-400 text-[13px]">{error}</div> : null}

      {!loading && !error && sectionMeta.map((section) => {
        const items: EventCardData[] = sections?.[section.key] || [];
        if (!items.length) return null;
        return (
          <div key={section.key} className="rounded-2xl p-4" style={{ background: "rgba(10,6,20,0.5)", border: `1px solid ${section.accent}`, backdropFilter: "blur(12px)" }}>
            <h3 className="text-[16px] font-bold mb-3">{section.icon} {section.title}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {items.map((ev, idx) => <EventCard key={`${section.key}-${ev.id || ev.name}-${idx}`} ev={ev} />)}
            </div>
          </div>
        );
      })}
    </div>
  );
}
