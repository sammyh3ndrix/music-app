"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { api } from "@/lib/api";
import { useRouter, useSearchParams } from "next/navigation";
import Nav from "@/components/Nav";
import { addToQueue } from "@/components/MiniPlayer";

// ── Helpers ──

function relativeTime(ts: number): string {
  const diff = Date.now() / 1000 - ts;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function fmtDuration(s: number): string {
  if (!s || s <= 0) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

function dayLabel(ts: number): string {
  const d = new Date(ts * 1000);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = (today.getTime() - target.getTime()) / 86400000;
  if (diff < 1 && diff >= 0) return "Today";
  if (diff >= 1 && diff < 2) return "Yesterday";
  return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

function timeOfDay(ts: number): string {
  return new Date(ts * 1000).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
}

function sessionMood(tracks: any[]): { emoji: string; label: string } {
  const genres = tracks.map((t: any) => (t.genre || "").toLowerCase()).filter(Boolean);
  const genreStr = genres.join(" ");
  if (/chill|ambient|lo-fi|lofi|jazz/.test(genreStr)) return { emoji: "\u{1F319}", label: "Chill Vibes" };
  if (/rap|hip.?hop|trap/.test(genreStr)) return { emoji: "\u{1F525}", label: "Hype Mode" };
  if (/rock|metal|punk/.test(genreStr)) return { emoji: "\u26A1", label: "High Energy" };
  if (/pop|dance|edm/.test(genreStr)) return { emoji: "\u{1F389}", label: "Party Mode" };
  if (/r&b|soul|blues/.test(genreStr)) return { emoji: "\u{1F49C}", label: "Soulful" };
  if (/classical|piano|orchestra/.test(genreStr)) return { emoji: "\u{1F3B5}", label: "Focus Mode" };
  return { emoji: "\u{1F3A7}", label: "Mixed Vibes" };
}

// ── Animated Number ──

function AnimatedNumber({ value, suffix = "" }: { value: number | string; suffix?: string }) {
  const [display, setDisplay] = useState(0);
  const numVal = typeof value === "string" ? parseFloat(value) || 0 : value;
  useEffect(() => {
    let frame: number;
    const dur = 800;
    const start = performance.now();
    const from = 0;
    const animate = (now: number) => {
      const t = Math.min((now - start) / dur, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (numVal - from) * eased);
      if (t < 1) frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [numVal]);
  const formatted = Number.isInteger(numVal) ? Math.round(display) : display.toFixed(1);
  return <>{formatted}{suffix}</>;
}

// ── Page ──

const PERIODS = [
  { value: "today", label: "Today" },
  { value: "week", label: "This Week" },
  { value: "month", label: "This Month" },
  { value: "all", label: "All Time" },
];

const FILTER_PILLS = [
  { value: "all", label: "All" },
  { value: "completed", label: "Completed" },
  { value: "skipped", label: "Skipped" },
];

const DATE_PRESETS = [
  { value: "", label: "All Dates" },
  { value: "today", label: "Today" },
  { value: "week", label: "This Week" },
  { value: "month", label: "This Month" },
  { value: "custom", label: "Custom" },
];

export default function HistoryPage() {
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<any>(null);
  const [statsPeriod, setStatsPeriod] = useState("today");
  const [patterns, setPatterns] = useState<any>(null);
  const [filterType, setFilterType] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [datePreset, setDatePreset] = useState("");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [genreFilter, setGenreFilter] = useState("");
  const [viewMode, setViewMode] = useState<"timeline" | "sessions">("timeline");
  const [expandedSession, setExpandedSession] = useState<number | null>(null);
  const searchTimeout = useRef<any>(null);

  useEffect(() => {
    if (!api.getToken()) { router.push("/login"); return; }
    api.getHistoryPatterns().then(setPatterns).catch(() => {});
  }, []);

  useEffect(() => {
    api.getHistoryStats(statsPeriod).then(setStats).catch(() => {});
  }, [statsPeriod]);

  useEffect(() => {
    loadHistory();
  }, [page, filterType, datePreset, customFrom, customTo, genreFilter]);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    const params: any = { page, limit: 30 };
    if (filterType === "completed") params.completed_only = true;
    if (filterType === "skipped") params.completed_only = false;
    if (searchQuery) params.search = searchQuery;
    if (genreFilter) params.genre = genreFilter;

    const now = new Date();
    if (datePreset === "today") {
      params.date_from = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    } else if (datePreset === "week") {
      params.date_from = new Date(now.getTime() - 7 * 86400000).toISOString();
    } else if (datePreset === "month") {
      params.date_from = new Date(now.getTime() - 30 * 86400000).toISOString();
    } else if (datePreset === "custom") {
      if (customFrom) params.date_from = customFrom;
      if (customTo) params.date_to = customTo;
    }

    try {
      const data = await api.getHistory(params);
      if (page === 1) setItems(data.items);
      else setItems(prev => [...prev, ...data.items]);
      setTotal(data.total);
      setPages(data.pages);
    } finally {
      setLoading(false);
    }
  }, [page, filterType, searchQuery, datePreset, customFrom, customTo, genreFilter]);

  const handleSearch = (val: string) => {
    setSearchQuery(val);
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => {
      setPage(1);
      setItems([]);
      loadHistory();
    }, 400);
  };

  // Collect genres from loaded items for dropdown
  const genres = [...new Set(items.map(i => i.genre).filter(Boolean))];

  // Group items by day
  const grouped: { label: string; items: any[] }[] = [];
  let currentLabel = "";
  for (const item of items) {
    const label = dayLabel(item.played_at);
    if (label !== currentLabel) {
      grouped.push({ label, items: [item] });
      currentLabel = label;
    } else {
      grouped[grouped.length - 1].items.push(item);
    }
  }

  const cardStyle: React.CSSProperties = {
    background: "linear-gradient(180deg, rgba(255,255,255,0.03), rgba(255,255,255,0.015))",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: "16px",
  };

  const selectStyle: React.CSSProperties = {
    backgroundColor: "rgba(255,255,255,0.05)",
    color: "var(--text-mid)",
    border: "1px solid rgba(255,255,255,0.1)",
  };

  const playTrack = (item: any) => {
    if (typeof window !== "undefined") {
      const ev = new CustomEvent("play-track", { detail: { videoId: item.video_id, title: item.track_title, artist: item.artist, artwork: item.artwork } });
      window.dispatchEvent(ev);
    }
  };

  return (
    <div className="min-h-screen" style={{ background: "var(--bg)" }}>
      <Nav />
      <div className="max-w-[1200px] mx-auto px-4 md:px-6 py-6 md:py-8 pb-[120px]">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight mb-1">Listening History</h1>
        <p className="text-sm mb-6 md:mb-8" style={{ color: "var(--text-dim)" }}>Your complete listening timeline</p>

        {/* ── Stats Banner ── */}
        {stats && (
          <div className="rounded-2xl p-4 md:p-6 mb-6" style={{
            background: "linear-gradient(135deg, rgba(168,85,247,0.12), rgba(139,92,246,0.08), rgba(88,28,135,0.06))",
            border: "1px solid rgba(168,85,247,0.2)",
          }}>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6 mb-4 history-stats-grid">
              <div>
                <span className="text-2xl md:text-4xl font-black"><AnimatedNumber value={stats.tracks_played} /></span>
                <span className="ml-1 md:ml-2 text-xs md:text-lg" style={{ color: "var(--text-dim)" }}>tracks</span>
              </div>
              <div>
                <span className="text-2xl md:text-4xl font-black"><AnimatedNumber value={stats.total_hours} suffix="h" /></span>
                <span className="ml-1 md:ml-2 text-xs md:text-lg" style={{ color: "var(--text-dim)" }}>listened</span>
              </div>
              <div>
                <span className="text-2xl md:text-4xl font-black"><AnimatedNumber value={stats.unique_artists} /></span>
                <span className="ml-1 md:ml-2 text-xs md:text-lg" style={{ color: "var(--text-dim)" }}>artists</span>
              </div>
              {stats.top_track && (
                <div className="text-sm col-span-2 md:col-span-1" style={{ color: "var(--text-mid)" }}>
                  Top: <strong className="text-white">{stats.top_track.title}</strong> ({stats.top_track.count}x)
                </div>
              )}
            </div>
            <div className="flex gap-2 flex-wrap">
              {PERIODS.map((p) => (
                <button
                  key={p.value}
                  onClick={() => setStatsPeriod(p.value)}
                  className="px-3 md:px-4 py-1.5 rounded-full text-xs md:text-sm font-bold transition-all"
                  style={{
                    background: statsPeriod === p.value ? "rgba(168,85,247,0.25)" : "rgba(255,255,255,0.05)",
                    border: `1px solid ${statsPeriod === p.value ? "rgba(168,85,247,0.4)" : "rgba(255,255,255,0.08)"}`,
                    color: statsPeriod === p.value ? "white" : "var(--text-dim)",
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ── On This Day + Streak ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          {patterns?.on_this_day?.length > 0 && (
            <div className="rounded-2xl p-4 md:p-5" style={{
              background: "linear-gradient(135deg, rgba(168,85,247,0.15), rgba(88,28,135,0.1))",
              border: "1px solid rgba(168,85,247,0.25)",
            }}>
              <p className="text-xs md:text-sm font-bold mb-3" style={{ color: "rgba(168,85,247,0.8)" }}>ON THIS DAY</p>
              <p className="text-base md:text-lg font-bold mb-3">A year ago you were listening to...</p>
              <div className="space-y-2">
                {patterns.on_this_day.slice(0, 3).map((t: any, i: number) => (
                  <div key={i} className="flex items-center gap-3 p-2 rounded-lg hover:bg-white/5 cursor-pointer" onClick={() => playTrack({ video_id: t.video_id, track_title: t.track_title, artist: t.artist, artwork: t.artwork })}>
                    {t.artwork ? <img src={t.artwork} alt="" className="w-10 h-10 rounded-lg" /> : <div className="w-10 h-10 rounded-lg" style={{ background: "rgba(168,85,247,0.2)" }} />}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold truncate">{t.track_title}</p>
                      <p className="text-xs truncate" style={{ color: "var(--text-dim)" }}>{t.artist} &middot; {t.year}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {patterns?.listening_streak && (
            <div className="rounded-2xl p-4 md:p-5" style={cardStyle}>
              <div className="flex items-center gap-2 mb-3">
                <span className="text-2xl">{patterns.listening_streak.current_days > 0 ? "\u{1F525}" : "\u{1F4A4}"}</span>
                <span className="text-xl md:text-2xl font-black">{patterns.listening_streak.current_days}-day streak!</span>
              </div>
              <p className="text-sm mb-4" style={{ color: "var(--text-dim)" }}>
                Longest: {patterns.listening_streak.longest_days} days
              </p>
              <div className="flex gap-1.5 flex-wrap">
                {patterns.listening_streak.dots?.map((dot: any, i: number) => (
                  <div
                    key={i}
                    className="w-4 h-4 md:w-5 md:h-5 rounded-full"
                    title={dot.date}
                    style={{
                      background: dot.active ? "linear-gradient(135deg, #a855f7, #7c3aed)" : "rgba(255,255,255,0.08)",
                      boxShadow: dot.active ? "0 0 8px rgba(168,85,247,0.4)" : "none",
                    }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── Filter & Search Bar ── */}
        <div className="flex flex-col md:flex-row flex-wrap items-stretch md:items-center gap-3 mb-6 history-filters">
          <div className="relative w-full md:w-auto md:flex-1 md:min-w-[200px] md:max-w-[400px]">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input
              type="text"
              placeholder="Search tracks or artists..."
              value={searchQuery}
              onChange={(e) => handleSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl text-sm bg-transparent outline-none"
              style={{ border: "1px solid rgba(255,255,255,0.1)", color: "white" }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 md:gap-3">
            {FILTER_PILLS.map((f) => (
              <button
                key={f.value}
                onClick={() => { setFilterType(f.value); setPage(1); setItems([]); }}
                className="px-3 md:px-4 py-2 rounded-full text-xs md:text-sm font-bold transition-all"
                style={{
                  background: filterType === f.value ? "rgba(168,85,247,0.2)" : "rgba(255,255,255,0.05)",
                  border: `1px solid ${filterType === f.value ? "rgba(168,85,247,0.35)" : "rgba(255,255,255,0.08)"}`,
                  color: filterType === f.value ? "white" : "var(--text-dim)",
                }}
              >
                {f.label}
              </button>
            ))}
            <select
              value={datePreset}
              onChange={(e) => { setDatePreset(e.target.value); setPage(1); setItems([]); }}
              className="px-3 py-2 rounded-xl text-sm font-bold outline-none cursor-pointer"
              style={{ ...selectStyle }}
            >
              {DATE_PRESETS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
            {datePreset === "custom" && (
              <div className="flex gap-2 w-full md:w-auto">
                <input type="date" value={customFrom} onChange={(e) => { setCustomFrom(e.target.value); setPage(1); setItems([]); }} className="px-2 py-1.5 rounded-lg text-sm bg-transparent outline-none flex-1 md:flex-none" style={{ border: "1px solid rgba(255,255,255,0.1)", color: "var(--text-mid)" }} />
                <input type="date" value={customTo} onChange={(e) => { setCustomTo(e.target.value); setPage(1); setItems([]); }} className="px-2 py-1.5 rounded-lg text-sm bg-transparent outline-none flex-1 md:flex-none" style={{ border: "1px solid rgba(255,255,255,0.1)", color: "var(--text-mid)" }} />
              </div>
            )}
            {genres.length > 0 && (
              <select
                value={genreFilter}
                onChange={(e) => { setGenreFilter(e.target.value); setPage(1); setItems([]); }}
                className="px-3 py-2 rounded-xl text-sm font-bold outline-none cursor-pointer"
                style={{ ...selectStyle }}
              >
                <option value="">All Genres</option>
                {genres.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            )}
          </div>
        </div>

        {/* ── View Toggle ── */}
        <div className="flex items-center gap-2 mb-6">
          {(["timeline", "sessions"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setViewMode(v)}
              className="px-4 py-2 rounded-lg text-sm font-bold transition-all"
              style={{
                background: viewMode === v ? "rgba(168,85,247,0.2)" : "transparent",
                border: `1px solid ${viewMode === v ? "rgba(168,85,247,0.3)" : "rgba(255,255,255,0.06)"}`,
                color: viewMode === v ? "white" : "var(--text-dim)",
              }}
            >
              {v === "timeline" ? "Timeline" : "Sessions"}
            </button>
          ))}
        </div>

        {/* ── Timeline View ── */}
        {viewMode === "timeline" && (
          <div className="space-y-6 md:space-y-8">
            {grouped.map((group) => (
              <div key={group.label}>
                <h3 className="text-base md:text-xl font-black mb-2 md:mb-3 sticky top-0 py-2 z-10" style={{ color: "var(--text-mid)", background: "var(--bg)" }}>{group.label}</h3>
                <div className="space-y-1">
                  {group.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 md:gap-4 p-2 md:p-3 rounded-xl hover:bg-white/[0.03] cursor-pointer transition-all group"
                      onClick={() => playTrack(item)}
                    >
                      {/* Artwork */}
                      <div className="relative shrink-0">
                        {item.artwork ? <img src={item.artwork} alt="" className="w-10 h-10 md:w-12 md:h-12 rounded-lg object-cover" /> : <div className="w-10 h-10 md:w-12 md:h-12 rounded-lg" style={{ background: "rgba(168,85,247,0.15)" }} />}
                        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all bg-black/40 rounded-lg">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="white"><polygon points="8,4 21,12 8,20"/></svg>
                        </div>
                      </div>

                      {/* Info */}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold truncate">{item.track_title}</p>
                        <p className="text-xs md:text-sm truncate" style={{ color: "var(--text-dim)" }}>{item.artist}</p>
                      </div>

                      {/* Repeat badge - hidden on mobile */}
                      {item.play_count_week >= 10 && (
                        <span className="hidden md:inline-flex px-2.5 py-1 rounded-full text-xs font-bold shrink-0" style={{ background: "rgba(249,115,22,0.2)", border: "1px solid rgba(249,115,22,0.4)", color: "#fb923c", animation: "pulse 2s infinite" }}>
                          On Repeat
                        </span>
                      )}
                      {item.play_count_week >= 5 && item.play_count_week < 10 && (
                        <span className="hidden md:inline-flex px-2.5 py-1 rounded-full text-xs font-bold shrink-0" style={{ background: "rgba(168,85,247,0.2)", border: "1px solid rgba(168,85,247,0.4)", color: "#c084fc", boxShadow: "0 0 12px rgba(168,85,247,0.3)" }}>
                          {item.play_count_week}x this week
                        </span>
                      )}
                      {item.play_count_week > 1 && item.play_count_week < 5 && (
                        <span className="hidden md:inline-flex px-2.5 py-1 rounded-full text-xs font-bold shrink-0" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "var(--text-dim)" }}>
                          {item.play_count_week}x this week
                        </span>
                      )}

                      {/* Duration - hidden on mobile */}
                      <span className="hidden md:inline text-xs font-mono shrink-0" style={{ color: "var(--text-dim)" }}>
                        {fmtDuration(item.duration_listened)} / {fmtDuration(item.track_duration)}
                      </span>

                      {/* Completion indicator - hidden on mobile */}
                      <span className="hidden md:inline-flex shrink-0">
                        {item.completed ? (
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round"><polyline points="20,6 9,17 4,12"/></svg>
                        ) : (
                          <span className="flex items-center gap-1">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f97316" strokeWidth="2.5" strokeLinecap="round"><polygon points="5,3 19,12 5,21"/><line x1="19" y1="3" x2="19" y2="21"/></svg>
                            <span className="text-xs" style={{ color: "#f97316" }}>{item.skip_point_pct}%</span>
                          </span>
                        )}
                      </span>

                      {/* Time */}
                      <span className="text-xs shrink-0" style={{ color: "var(--text-dim)" }}>{timeOfDay(item.played_at)}</span>

                      {/* Add to queue - hidden on mobile */}
                      <button
                        onClick={(e) => { e.stopPropagation(); addToQueue({ videoId: item.video_id, title: item.track_title, artist: item.artist, artwork: item.artwork, source: "user" }); }}
                        className="hidden md:flex w-7 h-7 rounded-full items-center justify-center hover:bg-white/10 opacity-0 group-hover:opacity-100 transition-all shrink-0"
                        title="Add to queue"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ── Sessions View ── */}
        {viewMode === "sessions" && patterns?.session_groups && (
          <div className="space-y-3">
            {patterns.session_groups.map((session: any, idx: number) => {
              const mood = sessionMood(session.tracks);
              const durMin = Math.round((session.end_time - session.start_time) / 60);
              const dt = new Date(session.start_time * 1000);
              const h = dt.getHours();
              const timeLabel = h < 12 ? "Morning" : h < 17 ? "Afternoon" : h < 22 ? "Evening" : "Night";
              const expanded = expandedSession === idx;

              return (
                <div key={idx} className="rounded-2xl overflow-hidden" style={cardStyle}>
                  <button
                    className="w-full flex items-center gap-3 md:gap-4 p-3 md:p-4 text-left hover:bg-white/[0.02] transition-all"
                    onClick={() => setExpandedSession(expanded ? null : idx)}
                  >
                    <span className="text-xl md:text-2xl">{mood.emoji}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm md:text-base font-bold truncate">{timeLabel} Session &middot; {session.track_count} tracks &middot; {durMin} min</p>
                      <p className="text-xs md:text-sm truncate" style={{ color: "var(--text-dim)" }}>{mood.label} &middot; {dayLabel(session.start_time)} {timeOfDay(session.start_time)}</p>
                    </div>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="2" style={{ transform: expanded ? "rotate(180deg)" : "none", transition: "transform 0.2s" }}><polyline points="6,9 12,15 18,9"/></svg>
                  </button>
                  {expanded && (
                    <div className="px-3 md:px-4 pb-3 md:pb-4 space-y-1">
                      {session.tracks.map((t: any, ti: number) => (
                        <div key={ti} className="flex items-center gap-3 py-2 px-2 rounded-lg hover:bg-white/[0.03] cursor-pointer" onClick={() => playTrack({ video_id: t.video_id, track_title: t.track_title, artist: t.artist, artwork: t.artwork })}>
                          {t.artwork ? <img src={t.artwork} alt="" className="w-9 h-9 rounded-lg" /> : <div className="w-9 h-9 rounded-lg" style={{ background: "rgba(168,85,247,0.1)" }} />}
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold truncate">{t.track_title}</p>
                            <p className="text-xs truncate" style={{ color: "var(--text-dim)" }}>{t.artist}</p>
                          </div>
                          <button
                            onClick={(e) => { e.stopPropagation(); addToQueue({ videoId: t.video_id, title: t.track_title, artist: t.artist, artwork: t.artwork, source: "user" }); }}
                            className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-white/10"
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Load more */}
        {viewMode === "timeline" && page < pages && (
          <div className="flex justify-center mt-8">
            <button
              onClick={() => setPage(p => p + 1)}
              disabled={loading}
              className="px-8 py-3 rounded-xl text-base font-bold transition-all hover:-translate-y-0.5"
              style={{ background: "rgba(168,85,247,0.15)", border: "1px solid rgba(168,85,247,0.3)", color: "#c084fc" }}
            >
              {loading ? "Loading..." : "Load More"}
            </button>
          </div>
        )}

        {!loading && items.length === 0 && viewMode === "timeline" && (
          <div className="text-center py-20">
            <p className="text-xl font-bold mb-2" style={{ color: "var(--text-dim)" }}>No listening history yet</p>
            <p className="text-sm" style={{ color: "var(--text-dim)" }}>Start playing music to build your timeline!</p>
          </div>
        )}
      </div>
    </div>
  );
}
