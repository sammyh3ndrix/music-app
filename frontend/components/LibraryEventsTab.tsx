"use client";

import { useEffect, useMemo, useState } from "react";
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

const sectionMeta: Array<{ key: string; title: string; icon: string; accent: string }> = [
  { key: "for_you", title: "For You", icon: "🎯", accent: "rgba(168,85,247,0.24)" },
  { key: "near_you", title: "Near You", icon: "📍", accent: "rgba(59,130,246,0.2)" },
  { key: "artists_you_follow_on_tour", title: "Artists You Follow on Tour", icon: "🎤", accent: "rgba(236,72,153,0.2)" },
  { key: "similar_artists_live", title: "Similar Artists Live", icon: "✨", accent: "rgba(245,158,11,0.2)" },
  { key: "trending_shows", title: "Trending Shows", icon: "🔥", accent: "rgba(239,68,68,0.2)" },
  { key: "genre_nights_festivals", title: "Genre Nights / Festivals", icon: "🌌", accent: "rgba(34,197,94,0.2)" },
];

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
          <input value={eventCity} onChange={(e) => setEventCity(e.target.value)} placeholder="City" className="rounded-xl px-3 py-2.5 text-[13px]" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }} />
          <input value={eventState} maxLength={2} onChange={(e) => setEventState(e.target.value.toUpperCase())} placeholder="State" className="rounded-xl px-3 py-2.5 text-[13px]" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.12)" }} />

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
