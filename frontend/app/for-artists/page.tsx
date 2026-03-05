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
  { label: "Streams", value: "4,217", delta: "+8.3%", sub: "Past 30 days" },
  { label: "Followers", value: "347", delta: "+23", sub: "Past 30 days" },
  { label: "Saves", value: "891", delta: "+11%", sub: "Past 30 days" },
  { label: "Est. Revenue", value: "$18.42", delta: "+$3.10", sub: "Past 30 days" },
];

const TRACKS = [
  { title: "Kamakaze", sub: "Single · 2024", streams: "1,847", saves: "412", revenue: "$8.06", lastPlayed: "2 hrs ago" },
  { title: "Test", sub: "EP · 2024", streams: "1,203", saves: "287", revenue: "$5.25", lastPlayed: "5 hrs ago" },
  { title: "One Take", sub: "Single · 2023", streams: "748", saves: "119", revenue: "$3.27", lastPlayed: "3 days ago" },
  { title: "STFU", sub: "Album · 2023", streams: "419", saves: "73", revenue: "$1.84", lastPlayed: "1 week ago" },
];

const COLLABS = [
  { name: "Jacob Lane", overlap: "12% listener overlap" },
  { name: "Aimoe Ray", overlap: "9% listener overlap" },
  { name: "Lil Ace", overlap: "7% listener overlap" },
];

const TOP_CITIES = [
  { city: "NYC", pct: 28 },
  { city: "Newark", pct: 19 },
  { city: "Philly", pct: 14 },
  { city: "ATL", pct: 11 },
];

const MOOD_BARS = [
  { mood: "Aggressive", pct: 42 },
  { mood: "Dark", pct: 24 },
  { mood: "Melodic", pct: 18 },
  { mood: "Chill", pct: 8 },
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
        <aside className="hidden md:flex w-64 shrink-0 sticky top-[80px] self-start overflow-y-auto p-5 flex-col gap-6" style={{ borderRight: "1px solid rgba(255,255,255,0.06)", maxHeight: "calc(100vh - 80px)" }}>
          {/* Profile card */}
          <div className="rounded-2xl p-5 flex flex-col items-center gap-3 border border-white/10 bg-white/5">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center text-2xl font-bold">S</div>
            <div className="text-center">
              <p className="font-bold text-lg">Samuel</p>
              <p className="text-sm text-white/40">Artist Studio</p>
            </div>
            <div className="flex gap-2 w-full">
              <button className="flex-1 py-2 rounded-xl text-xs font-semibold border border-white/10 bg-white/5 hover:bg-white/10 transition">Share</button>
              <button className="flex-1 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:opacity-90 transition">Upload</button>
            </div>
          </div>

          {/* Shortcuts nav */}
          <nav className="flex flex-col gap-1">
            {SIDEBAR_LINKS.map((link) => (
              <button
                key={link}
                onClick={() => setActiveSidebar(link)}
                className="text-left px-4 py-2.5 rounded-xl text-sm font-medium transition"
                style={{
                  background: activeSidebar === link ? "rgba(139,92,246,0.15)" : "transparent",
                  color: activeSidebar === link ? "#c4b5fd" : "rgba(255,255,255,0.45)",
                }}
              >
                {link}
              </button>
            ))}
          </nav>
        </aside>

        {/* ─── MAIN CONTENT ─── */}
        <main className="flex-1 min-w-0 p-8">
          {/* Hero */}
          <section className="mb-10">
            <p className="text-xs font-bold tracking-[0.2em] text-violet-400 mb-2">ARTIST STUDIO</p>
            <h1 className="text-4xl font-bold mb-2">Welcome, Samuel</h1>
            <p className="text-white/40 mb-6 max-w-xl">Your creative command center. Track performance, manage releases, and grow your audience — all in one place.</p>
            <div className="flex items-center gap-3 mb-6">
              <button className="px-5 py-2.5 rounded-xl text-sm font-bold border border-white/10 bg-white/5 hover:bg-white/10 transition">Export</button>
              <button className="px-5 py-2.5 rounded-xl text-sm font-bold bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:opacity-90 transition">Upload Track</button>
            </div>
            <div className="flex gap-2">
              {TAB_CHIPS.map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className="px-4 py-2 rounded-full text-sm font-semibold transition"
                  style={{
                    background: activeTab === tab ? "rgba(139,92,246,0.2)" : "rgba(255,255,255,0.04)",
                    border: activeTab === tab ? "1px solid rgba(139,92,246,0.4)" : "1px solid rgba(255,255,255,0.08)",
                    color: activeTab === tab ? "#c4b5fd" : "rgba(255,255,255,0.5)",
                  }}
                >
                  {tab}
                </button>
              ))}
            </div>
          </section>

          {/* Stat cards */}
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
            {STATS.map((s) => (
              <div key={s.label} className="rounded-2xl p-5 border border-white/10 bg-white/5">
                <p className="text-xs text-white/40 mb-1">{s.label}</p>
                <p className="text-2xl font-bold mb-1">{s.value}</p>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">{s.delta}</span>
                  <span className="text-xs text-white/30">{s.sub}</span>
                </div>
              </div>
            ))}
          </section>

          {/* Two-column layout */}
          <div className="grid grid-cols-12 gap-6">
            {/* LEFT — 8 cols */}
            <div className="col-span-12 xl:col-span-8 flex flex-col gap-6">
              {/* Tracks table */}
              <div className="rounded-3xl border border-white/10 bg-white/5 overflow-x-auto">
                <table className="w-full text-sm min-w-[600px]">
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
                Tip: Tracks with strong first-week saves tend to get recommended 3x more. Keep your release momentum going!
              </div>

              {/* Action Center */}
              <div className="rounded-3xl border border-white/10 bg-white/5 p-6">
                <h3 className="font-bold text-lg mb-4">Action Center</h3>
                <div className="grid grid-cols-2 gap-4">
                  {/* Tools & Opportunities */}
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                    <p className="font-semibold mb-3 text-white/80">Tools &amp; Opportunities</p>
                    <div className="flex flex-col gap-2">
                      {["Boost with AI", "Playlist Pitch", "Polish Track Details"].map((tool) => (
                        <button key={tool} className="text-left px-4 py-2.5 rounded-xl text-sm border border-white/8 bg-white/[0.03] hover:bg-white/[0.06] transition text-white/60 hover:text-white/80">
                          {tool}
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* Collab Invites */}
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                    <p className="font-semibold mb-3 text-white/80">Collab Invites</p>
                    <div className="flex flex-col gap-2">
                      {COLLABS.map((c) => (
                        <div key={c.name} className="flex items-center gap-3 px-4 py-2.5 rounded-xl border border-white/8 bg-white/[0.03]">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-fuchsia-500/40 to-violet-500/40 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium">{c.name}</p>
                            <p className="text-xs text-white/30">{c.overlap}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT — 4 cols: Insights */}
            <div className="col-span-12 xl:col-span-4 flex flex-col gap-6">
              {/* Track Performance */}
              <div className="rounded-3xl border border-white/10 bg-white/5 p-6">
                <p className="font-bold mb-4">Track Performance</p>
                <div className="flex items-center gap-4 mb-2">
                  <span className="text-3xl font-bold">37</span>
                  <span className="text-sm text-white/30">/ 100</span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500" style={{ width: "37%" }} />
                </div>
                <p className="text-xs text-white/30 mt-2">Growing — save rate is strong relative to streams</p>
              </div>

              {/* Sound Identity */}
              <div className="rounded-3xl border border-white/10 bg-white/5 p-6">
                <p className="font-bold mb-4">Sound Identity</p>
                {/* Donut placeholder */}
                <div className="flex items-center gap-4 mb-5">
                  <div className="relative w-20 h-20">
                    <svg viewBox="0 0 36 36" className="w-20 h-20 -rotate-90">
                      <circle cx="18" cy="18" r="14" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="4" />
                      <circle cx="18" cy="18" r="14" fill="none" stroke="url(#donutGrad)" strokeWidth="4" strokeDasharray="39.6 88" strokeLinecap="round" />
                      <defs>
                        <linearGradient id="donutGrad" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#8b5cf6" />
                          <stop offset="100%" stopColor="#d946ef" />
                        </linearGradient>
                      </defs>
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center text-xs font-bold">45%</span>
                  </div>
                  <div>
                    <p className="text-sm font-semibold">Trap</p>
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
        </main>
      </div>
    </div>
  );
}
