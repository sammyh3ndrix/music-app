"use client";

import { useState } from "react";
import Nav from "@/components/Nav";

/* ─── placeholder data ─── */
const SIDEBAR_LINKS = [
  "Dashboard", "Upload Track", "Manage Tracks", "Albums & Projects",
  "Audience", "Royalties", "Collabs", "Labs",
];

const TAB_CHIPS = ["My Tracks", "Upload", "Albums", "Sound Identity", "Performance"];

const STATS = [
  { label: "Streams", value: "0", delta: "0%", sub: "Past 30 days" },
  { label: "Followers", value: "0", delta: "0", sub: "Past 30 days" },
  { label: "Saves", value: "0", delta: "0%", sub: "Past 30 days" },
  { label: "Est. Revenue", value: "$0.00", delta: "$0.00", sub: "Past 30 days" },
];

const TRACKS = [
  { title: "—", sub: "No releases yet", streams: "0", saves: "0", revenue: "$0.00", lastPlayed: "—" },
  { title: "—", sub: "No releases yet", streams: "0", saves: "0", revenue: "$0.00", lastPlayed: "—" },
  { title: "—", sub: "No releases yet", streams: "0", saves: "0", revenue: "$0.00", lastPlayed: "—" },
  { title: "—", sub: "No releases yet", streams: "0", saves: "0", revenue: "$0.00", lastPlayed: "—" },
];

const COLLABS = [
  { name: "No invites yet", overlap: "0% listener overlap" },
  { name: "No invites yet", overlap: "0% listener overlap" },
  { name: "No invites yet", overlap: "0% listener overlap" },
];

const TOP_CITIES = [
  { city: "N/A", pct: 0 },
  { city: "N/A", pct: 0 },
  { city: "N/A", pct: 0 },
  { city: "N/A", pct: 0 },
];

const MOOD_BARS = [
  { mood: "Aggressive", pct: 0 },
  { mood: "Dark", pct: 0 },
  { mood: "Melodic", pct: 0 },
  { mood: "Chill", pct: 0 },
];

/* ─── component ─── */
export default function ForArtistsPage() {
  const [activeTab, setActiveTab] = useState("My Tracks");
  const [activeSidebar, setActiveSidebar] = useState("Dashboard");

  return (
    <div className="min-h-screen text-white relative" style={{ background: "#060910" }}>
      {/* Radial gradient backdrop */}
      <div className="fixed inset-0 pointer-events-none" style={{
        background: "radial-gradient(ellipse 80% 60% at 20% 10%, rgba(139,92,246,0.12), transparent), radial-gradient(ellipse 60% 50% at 80% 80%, rgba(168,85,247,0.08), transparent), radial-gradient(ellipse 50% 40% at 50% 50%, rgba(236,72,153,0.06), transparent)",
      }} />
      {/* Dot grid overlay */}
      <div className="fixed inset-0 pointer-events-none opacity-[0.06]" style={{
        backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.8) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
      }} />

      {/* Nav */}
      <div className="relative z-30">
        <Nav />
      </div>

      <div className="relative z-10 flex" style={{ minHeight: "calc(100vh - 80px)" }}>
        {/* ─── SIDEBAR ─── */}
        <aside className="hidden md:flex w-72 2xl:w-80 shrink-0 sticky top-[80px] self-start overflow-y-auto p-6 2xl:p-7 flex-col gap-7" style={{ borderRight: "1px solid rgba(255,255,255,0.06)", maxHeight: "calc(100vh - 80px)" }}>
          {/* Profile card */}
          <div className="rounded-3xl p-6 flex flex-col items-center gap-4 border border-white/15 bg-white/10 backdrop-blur-xl shadow-[0_14px_36px_rgba(0,0,0,0.28)]">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center text-3xl font-bold shadow-[0_10px_28px_rgba(168,85,247,0.35)]">S</div>
            <div className="text-center">
              <p className="font-bold text-2xl">Samuel</p>
              <p className="text-base text-white/55">Creator HQ</p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 w-full">
              <button className="h-11 rounded-xl text-sm font-bold border border-white/15 bg-white/10 hover:bg-white/15 transition-all duration-200 hover:scale-[1.02]">Share Profile</button>
              <button className="h-11 rounded-xl text-sm font-bold bg-gradient-to-r from-violet-500/85 to-fuchsia-500/85 hover:from-violet-500 hover:to-fuchsia-500 transition-all duration-200 hover:scale-[1.02] shadow-[0_8px_20px_rgba(168,85,247,0.3)]">Upload</button>
            </div>
          </div>

          {/* Shortcuts nav */}
          <nav className="flex flex-col gap-2.5">
            {SIDEBAR_LINKS.map((link) => (
              <button
                key={link}
                onClick={() => setActiveSidebar(link)}
                className="text-left px-5 py-3.5 rounded-2xl text-base font-semibold transition-all duration-200 backdrop-blur-xl hover:scale-[1.02]"
                style={{
                  background: activeSidebar === link
                    ? "linear-gradient(135deg, rgba(139,92,246,0.26), rgba(217,70,239,0.16))"
                    : "rgba(255,255,255,0.06)",
                  color: activeSidebar === link ? "#ddd6fe" : "rgba(255,255,255,0.78)",
                  border: activeSidebar === link ? "1px solid rgba(168,85,247,0.45)" : "1px solid rgba(255,255,255,0.12)",
                  boxShadow: activeSidebar === link
                    ? "0 0 0 1px rgba(168,85,247,0.24), 0 14px 32px rgba(139,92,246,0.24)"
                    : "0 8px 24px rgba(0,0,0,0.20)",
                }}
              >
                {link}
              </button>
            ))}
          </nav>
        </aside>

        {/* ─── MAIN CONTENT ─── */}
        <main className="flex-1 min-w-0 p-6 md:p-8 2xl:p-12">
          {/* Hero */}
          <section className="mb-10">
            <p className="text-xs font-bold tracking-[0.2em] text-violet-400 mb-2">CREATOR HQ</p>
            <h1 className="text-4xl md:text-5xl 2xl:text-6xl font-bold mb-3">Welcome, Samuel</h1>
            <p className="text-white/50 mb-7 max-w-3xl text-base md:text-lg">Your creative command center. Track performance, manage releases, and grow your audience — all in one place.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6 max-w-[620px]">
              <button className="h-14 px-6 rounded-2xl text-base font-bold border border-white/15 bg-white/10 hover:bg-white/15 transition-all duration-200 backdrop-blur-xl shadow-[0_10px_30px_rgba(0,0,0,0.25)] text-center hover:scale-[1.03] hover:border-violet-300/40 hover:shadow-[0_0_0_1px_rgba(168,85,247,0.35),0_16px_36px_rgba(168,85,247,0.22)]">Export Data</button>
              <button className="h-14 px-6 rounded-2xl text-base font-bold border border-violet-400/35 bg-gradient-to-r from-violet-500/30 to-fuchsia-500/30 hover:from-violet-500/40 hover:to-fuchsia-500/40 transition-all duration-200 backdrop-blur-xl shadow-[0_10px_30px_rgba(139,92,246,0.25)] text-center hover:scale-[1.03] hover:border-violet-200/60 hover:shadow-[0_0_0_1px_rgba(192,132,252,0.45),0_16px_36px_rgba(168,85,247,0.30)]">Upload Track</button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
              {TAB_CHIPS.map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className="h-14 px-5 rounded-2xl text-[15px] font-semibold transition-all duration-200 text-center backdrop-blur-xl shadow-[0_10px_30px_rgba(0,0,0,0.22)] hover:scale-[1.03]"
                  style={{
                    background: activeTab === tab ? "linear-gradient(135deg, rgba(139,92,246,0.30), rgba(217,70,239,0.22))" : "rgba(255,255,255,0.08)",
                    border: activeTab === tab ? "1px solid rgba(139,92,246,0.45)" : "1px solid rgba(255,255,255,0.14)",
                    color: activeTab === tab ? "#ddd6fe" : "rgba(255,255,255,0.78)",
                    boxShadow: activeTab === tab
                      ? "0 0 0 1px rgba(168,85,247,0.28), 0 14px 34px rgba(139,92,246,0.20)"
                      : "0 10px 30px rgba(0,0,0,0.22)",
                  }}
                  onMouseEnter={(e) => {
                    const el = e.currentTarget;
                    if (activeTab !== tab) {
                      el.style.borderColor = "rgba(168,85,247,0.40)";
                      el.style.boxShadow = "0 0 0 1px rgba(168,85,247,0.30), 0 16px 34px rgba(168,85,247,0.22)";
                    }
                  }}
                  onMouseLeave={(e) => {
                    const el = e.currentTarget;
                    if (activeTab !== tab) {
                      el.style.borderColor = "rgba(255,255,255,0.14)";
                      el.style.boxShadow = "0 10px 30px rgba(0,0,0,0.22)";
                    }
                  }}
                >
                  {tab}
                </button>
              ))}
            </div>
          </section>

          <div className="flex flex-col min-h-[calc(100vh-260px)]">
            {/* Stat cards */}
            <section className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-5 2xl:gap-6 mb-10">
              {STATS.map((s) => (
                <div key={s.label} className="rounded-2xl p-6 2xl:p-7 border border-white/10 bg-white/5 min-h-[130px]">
                  <p className="text-sm text-white/45 mb-1">{s.label}</p>
                  <p className="text-3xl 2xl:text-4xl font-bold mb-1">{s.value}</p>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-white/10 text-white/65">{s.delta}</span>
                    <span className="text-xs text-white/30">{s.sub}</span>
                  </div>
                </div>
              ))}
            </section>

            {/* Two-column layout */}
            <div className="grid grid-cols-12 gap-6 2xl:gap-8 flex-1">
            {/* LEFT — primary content */}
            <div className="col-span-12 xl:col-span-9 flex flex-col gap-6 2xl:gap-8 h-full">
              {/* Tracks table */}
              <div className="rounded-3xl border border-white/10 bg-white/5 overflow-x-auto mt-6">
                <table className="w-full text-base min-w-[760px]">
                  <thead>
                    <tr className="text-left text-white/30 text-xs uppercase tracking-wider">
                      <th className="px-5 py-4">Track</th>
                      <th className="px-5 py-4">Streams</th>
                      <th className="px-5 py-4">Saves</th>
                      <th className="px-5 py-4">Revenue</th>
                      <th className="px-5 py-4">Last Played</th>
                    </tr>
                  </thead>
                  <tbody>
                    {TRACKS.map((t, i) => (
                      <tr key={i} className="border-t border-white/5 hover:bg-white/[0.03] transition">
                        <td className="px-5 py-4 flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-violet-600/40 to-fuchsia-600/40 shrink-0" />
                          <div>
                            <p className="font-semibold">{t.title}</p>
                            <p className="text-xs text-white/30">{t.sub}</p>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-white/60">{t.streams}</td>
                        <td className="px-5 py-4 text-white/60">{t.saves}</td>
                        <td className="px-5 py-4 text-white/60">{t.revenue}</td>
                        <td className="px-5 py-4 text-white/30">{t.lastPlayed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Tip bar */}
              <div className="rounded-2xl px-5 py-3 border border-violet-500/20 bg-violet-500/5 text-sm text-white/50">
                No performance data yet. Upload your first track to start seeing insights.
              </div>

              {/* Action Center */}
              <div className="rounded-3xl border border-white/10 bg-white/5 p-6 flex-1 min-h-[420px]">
                <h3 className="font-bold text-lg mb-4 text-center">Action Center</h3>
                <div className="grid grid-cols-2 gap-4 h-full">
                  {/* Tools & Opportunities */}
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 h-full flex flex-col">
                    <p className="font-semibold mb-3 text-white/80 text-center">Growth Tools</p>
                    <div className="flex flex-col gap-3 flex-1">
                      {["Boost with AI", "Playlist Pitch", "Polish Track Details"].map((tool) => (
                        <button key={tool} className="text-center px-4 py-3.5 rounded-xl text-base border border-white/8 bg-white/[0.03] hover:bg-white/[0.06] transition-all duration-200 text-white/70 hover:text-white/90 hover:scale-[1.01]">
                          {tool}
                        </button>
                      ))}
                      <div className="flex-1" />
                    </div>
                  </div>
                  {/* Collab Invites */}
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 h-full flex flex-col">
                    <p className="font-semibold mb-3 text-white/80 text-center">Collab Invites</p>
                    <div className="flex flex-col gap-3 flex-1">
                      {COLLABS.map((c) => (
                        <div key={c.name} className="flex items-center gap-3 px-4 py-3.5 rounded-xl border border-white/8 bg-white/[0.03]">
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-fuchsia-500/40 to-violet-500/40 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-base font-medium">{c.name}</p>
                            <p className="text-sm text-white/35">{c.overlap}</p>
                          </div>
                        </div>
                      ))}
                      <div className="flex-1" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT — insights */}
            <div className="col-span-12 xl:col-span-3 flex flex-col gap-6 2xl:gap-8 h-full">
              {/* Track Performance */}
              <div className="rounded-3xl border border-white/10 bg-white/5 p-6">
                <p className="font-bold mb-4">Track Performance</p>
                <div className="flex items-center gap-4 mb-2">
                  <span className="text-3xl font-bold">0</span>
                  <span className="text-sm text-white/30">/ 100</span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500" style={{ width: "0%" }} />
                </div>
                <p className="text-xs text-white/30 mt-2">No data yet — release music to unlock performance scoring</p>
              </div>

              {/* Sound Identity */}
              <div className="rounded-3xl border border-white/10 bg-white/5 p-6">
                <p className="font-bold mb-4">Sound Identity</p>
                {/* Donut placeholder */}
                <div className="flex items-center gap-4 mb-5">
                  <div className="relative w-20 h-20">
                    <svg viewBox="0 0 36 36" className="w-20 h-20 -rotate-90">
                      <circle cx="18" cy="18" r="14" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="4" />
                      <circle cx="18" cy="18" r="14" fill="none" stroke="url(#donutGrad)" strokeWidth="4" strokeDasharray="0 88" strokeLinecap="round" />
                      <defs>
                        <linearGradient id="donutGrad" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#8b5cf6" />
                          <stop offset="100%" stopColor="#d946ef" />
                        </linearGradient>
                      </defs>
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center text-xs font-bold">0%</span>
                  </div>
                  <div>
                    <p className="text-sm font-semibold">N/A</p>
                    <p className="text-xs text-white/30">Primary genre</p>
                  </div>
                </div>
                {/* Mood bars */}
                <div className="flex flex-col gap-3">
                  {MOOD_BARS.map((m) => (
                    <div key={m.mood}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-white/50">{m.mood}</span>
                        <span className="text-white/30">{m.pct}%</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500" style={{ width: `${m.pct}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Audience */}
              <div className="rounded-3xl border border-white/10 bg-white/5 p-6">
                <p className="font-bold mb-4">Audience</p>
                <div className="flex flex-col gap-3">
                  {TOP_CITIES.map((c) => (
                    <div key={c.city} className="flex items-center gap-3">
                      <span className="text-sm font-medium w-16">{c.city}</span>
                      <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500" style={{ width: `${c.pct}%` }} />
                      </div>
                      <span className="text-xs text-white/40 w-8 text-right">{c.pct}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
