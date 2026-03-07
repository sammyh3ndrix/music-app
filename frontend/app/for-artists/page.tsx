"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent, type ChangeEvent } from "react";
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
import ArtistSidebar from "@/components/ArtistSidebar";
import { useRouter } from "next/navigation";

const STATS = [
  { label: "Streams", value: "0", delta: "0%", sub: "Past 30 days", icon: "M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" },
  { label: "Followers", value: "0", delta: "0", sub: "Past 30 days", icon: "M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197" },
  { label: "Saves", value: "0", delta: "0%", sub: "Past 30 days", icon: "M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" },
  { label: "Est. Revenue", value: "$0.00", delta: "$0.00", sub: "Past 30 days", icon: "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" },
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

const GROWTH_TOOLS = ["Boost with AI", "Playlist Pitch", "Polish Track Details"];

const cardStyle = {
  background: "rgba(255,255,255,0.02)",
  border: "1px solid rgba(255,255,255,0.06)",
};

function MyTracksView({ user }: { user: any }) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");

  const handleFiles = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0 || !user?.id) return;
    const file = files[0];
    if (!file.type.startsWith("audio/")) {
      setUploadError("Please upload an audio file (MP3, WAV, FLAC, etc.)");
      return;
    }
    setUploadError("");
    setUploadSuccess("");
    setUploading(true);
    try {
      await api.uploadTrack(file, { user_id: user.id });
      setUploadSuccess(`"${file.name}" uploaded successfully!`);
    } catch (err: any) {
      setUploadError(err.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  }, [user]);

  const onDrop = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    handleFiles(e.dataTransfer.files);
  }, [handleFiles]);

  const onDragOver = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(true);
  }, []);

  const onDragLeave = useCallback(() => setDragging(false), []);

  const onFileChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files);
    e.target.value = "";
  }, [handleFiles]);

  return (
    <div>
      <div className="mb-10">
        <h2 className="text-xl font-bold mb-1">My Tracks</h2>
        <p className="text-sm" style={{ color: "var(--text-dim, rgba(255,255,255,0.4))" }}>
          Upload and manage your music.
        </p>
      </div>

      {/* Upload zone */}
      <div
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onClick={() => fileInputRef.current?.click()}
        className="rounded-xl cursor-pointer transition-all duration-200 flex flex-col items-center justify-center gap-3 mb-8"
        style={{
          border: dragging ? "2px dashed var(--accent, #8b5cf6)" : "2px dashed rgba(255,255,255,0.1)",
          background: dragging ? "rgba(139,92,246,0.08)" : "rgba(255,255,255,0.02)",
          padding: "48px 24px",
          transition: "border-color 0.2s, background 0.2s",
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={onFileChange}
        />
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: dragging ? "var(--accent, #8b5cf6)" : "rgba(255,255,255,0.25)" }}>
          <path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
        </svg>
        {uploading ? (
          <p className="text-sm font-medium" style={{ color: "var(--accent, #8b5cf6)" }}>Uploading...</p>
        ) : (
          <>
            <p className="text-sm font-medium" style={{ color: "rgba(255,255,255,0.6)" }}>
              Drag & drop your track here, or <span style={{ color: "var(--accent, #8b5cf6)" }}>click to browse</span>
            </p>
            <p className="text-[11px]" style={{ color: "rgba(255,255,255,0.25)" }}>
              MP3, WAV, FLAC, OGG — max 50MB
            </p>
          </>
        )}
      </div>

      {uploadError && (
        <p className="text-sm mb-4 px-1" style={{ color: "#ef4444" }}>{uploadError}</p>
      )}
      {uploadSuccess && (
        <p className="text-sm mb-4 px-1" style={{ color: "#22c55e" }}>{uploadSuccess}</p>
      )}

      {/* Tracks list */}
      <div>
        <h3 className="text-sm font-semibold mb-4" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Your Releases</h3>
        <div className="rounded-xl overflow-x-auto" style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}>
          <table className="w-full text-sm min-w-[500px]">
            <thead>
              <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                <th className="text-left px-4 py-3 text-[11px] uppercase tracking-wider font-medium" style={{ color: "var(--text-dim, rgba(255,255,255,0.35))" }}>Track</th>
                <th className="text-left px-4 py-3 text-[11px] uppercase tracking-wider font-medium" style={{ color: "var(--text-dim, rgba(255,255,255,0.35))" }}>Streams</th>
                <th className="text-left px-4 py-3 text-[11px] uppercase tracking-wider font-medium" style={{ color: "var(--text-dim, rgba(255,255,255,0.35))" }}>Saves</th>
                <th className="text-left px-4 py-3 text-[11px] uppercase tracking-wider font-medium" style={{ color: "var(--text-dim, rgba(255,255,255,0.35))" }}>Revenue</th>
              </tr>
            </thead>
            <tbody>
              {TRACKS.map((t, i) => (
                <tr key={i} style={{ borderBottom: i < TRACKS.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none" }}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-md shrink-0" style={{ background: "rgba(139,92,246,0.15)" }} />
                      <div>
                        <p className="text-sm font-medium">{t.title}</p>
                        <p className="text-[11px]" style={{ color: "var(--text-dim, rgba(255,255,255,0.3))" }}>{t.sub}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3" style={{ color: "rgba(255,255,255,0.5)" }}>{t.streams}</td>
                  <td className="px-4 py-3" style={{ color: "rgba(255,255,255,0.5)" }}>{t.saves}</td>
                  <td className="px-4 py-3" style={{ color: "rgba(255,255,255,0.5)" }}>{t.revenue}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const LISTEN_GRAPH = [
  { day: "Mon", value: 12 }, { day: "Tue", value: 28 }, { day: "Wed", value: 18 },
  { day: "Thu", value: 42 }, { day: "Fri", value: 35 }, { day: "Sat", value: 55 }, { day: "Sun", value: 40 },
];

const AUDIENCE_STATS = [
  { label: "Total Listeners", value: "0", change: "+0%", sub: "All time" },
  { label: "New Followers", value: "0", change: "+0", sub: "This week" },
  { label: "Avg. Listen Time", value: "0:00", change: "+0s", sub: "Per session" },
  { label: "Return Rate", value: "0%", change: "+0%", sub: "Repeat listeners" },
];

const DEMOGRAPHICS = [
  { label: "18–24", pct: 0 },
  { label: "25–34", pct: 0 },
  { label: "35–44", pct: 0 },
  { label: "45+", pct: 0 },
];

function AudienceView() {
  const maxVal = Math.max(...LISTEN_GRAPH.map(d => d.value), 1);

  return (
    <div className="pt-4">
      {/* Header */}
      <div className="mb-16">
        <h2 className="text-2xl font-bold mb-2">Audience</h2>
        <p className="text-sm" style={{ color: "var(--text-dim, rgba(255,255,255,0.4))" }}>
          Understand who&#39;s listening and how they engage.
        </p>
      </div>

      {/* Follower growth — hero card */}
      <div className="rounded-xl p-6 mb-14" style={cardStyle}>
        <div className="flex items-center justify-between mb-4">
          <p className="text-xs font-semibold" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Follower Growth</p>
          <span className="text-[11px] font-medium" style={{ color: "var(--accent, #8b5cf6)" }}>+0 this week</span>
        </div>
        <div className="flex items-baseline gap-3 mb-4">
          <span className="text-4xl font-bold">0</span>
          <span className="text-sm" style={{ color: "rgba(255,255,255,0.3)" }}>total followers</span>
        </div>
        <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
          <div className="h-full rounded-full" style={{ width: "0%", background: "var(--accent, #8b5cf6)" }} />
        </div>
        <p className="text-[11px] mt-3" style={{ color: "rgba(255,255,255,0.2)" }}>
          Share your profile to start growing your audience.
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mb-14">
        {AUDIENCE_STATS.map((s) => (
          <div key={s.label} className="rounded-xl p-5" style={cardStyle}>
            <p className="text-[11px] font-medium mb-3" style={{ color: "var(--text-dim, rgba(255,255,255,0.4))" }}>{s.label}</p>
            <p className="text-2xl font-bold mb-1.5">{s.value}</p>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium" style={{ color: "var(--accent, #8b5cf6)" }}>{s.change}</span>
              <span className="text-[10px]" style={{ color: "rgba(255,255,255,0.25)" }}>{s.sub}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Listens graph */}
      <div className="rounded-xl p-6 mb-14" style={cardStyle}>
        <p className="text-xs font-semibold mb-6" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Listens This Week</p>
        <div className="flex items-end gap-4" style={{ height: 160 }}>
          {LISTEN_GRAPH.map((d) => (
            <div key={d.day} className="flex-1 flex flex-col items-center gap-3">
              <div
                className="w-full rounded-t-md transition-all duration-300"
                style={{
                  height: `${(d.value / maxVal) * 100}%`,
                  minHeight: 4,
                  background: "var(--accent, #8b5cf6)",
                  opacity: 0.6,
                }}
              />
              <span className="text-[10px]" style={{ color: "rgba(255,255,255,0.3)" }}>{d.day}</span>
            </div>
          ))}
        </div>
        <p className="text-[11px] mt-5 text-center" style={{ color: "rgba(255,255,255,0.2)" }}>
          Placeholder data — upload tracks to see real analytics
        </p>
      </div>

      {/* Location + Demographics side by side */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-10 mb-14">
        <div className="rounded-xl p-6" style={cardStyle}>
          <p className="text-xs font-semibold mb-5" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Top Locations</p>
          <div className="flex flex-col gap-4">
            {TOP_CITIES.map((c, i) => (
              <div key={i} className="flex items-center gap-3">
                <span className="text-[12px] font-medium w-12" style={{ color: "rgba(255,255,255,0.5)" }}>{c.city}</span>
                <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <div className="h-full rounded-full" style={{ width: `${c.pct}%`, background: "var(--accent, #8b5cf6)" }} />
                </div>
                <span className="text-[11px] w-8 text-right" style={{ color: "rgba(255,255,255,0.3)" }}>{c.pct}%</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl p-6" style={cardStyle}>
          <p className="text-xs font-semibold mb-5" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Age Demographics</p>
          <div className="flex flex-col gap-4">
            {DEMOGRAPHICS.map((d) => (
              <div key={d.label} className="flex items-center gap-3">
                <span className="text-[12px] font-medium w-12" style={{ color: "rgba(255,255,255,0.5)" }}>{d.label}</span>
                <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <div className="h-full rounded-full" style={{ width: `${d.pct}%`, background: "var(--accent, #8b5cf6)" }} />
                </div>
                <span className="text-[11px] w-8 text-right" style={{ color: "rgba(255,255,255,0.3)" }}>{d.pct}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ForArtistsPage() {
  const [user, setUser] = useState<any>(null);
  const [activeSection, setActiveSection] = useState("Dashboard");
  const router = useRouter();

  useEffect(() => {
    api.getMe().then(setUser).catch(() => router.push("/login"));
  }, [router]);

  const displayName = user?.display_name || user?.username?.split("@")[0] || "Artist";

  return (
    <div className="min-h-screen text-white relative" style={{ background: "var(--bg, #060910)" }}>
      <div className="relative z-30">
        <Nav />
      </div>

      <div className="relative z-10 flex" style={{ minHeight: "calc(100vh - 80px)" }}>
        <ArtistSidebar displayName={displayName} active={activeSection} onSelect={setActiveSection} />

        {/* ─── MAIN CONTENT ─── */}
        <main className="flex-1 min-w-0 px-6 md:px-10 pt-12 pb-8" style={{ maxWidth: 1200, margin: "0 auto" }}>

          {activeSection === "My Tracks" && <MyTracksView user={user} />}
          {activeSection === "Audience" && <AudienceView />}

          {activeSection === "Dashboard" && <>
          {/* Header */}
          <div className="mb-14">
            <h1 className="text-2xl font-bold mb-2">
              Welcome, <span style={{ color: "var(--accent, #8b5cf6)" }}>{displayName}</span>
            </h1>
            <p className="text-sm" style={{ color: "var(--text-dim, rgba(255,255,255,0.4))" }}>
              Track performance, manage releases, and grow your audience.
            </p>
          </div>

          {/* Stat cards */}
          <div className="flex flex-wrap gap-4 mb-10">
            {STATS.map((s) => (
              <div
                key={s.label}
                className="rounded-xl cursor-default"
                style={{
                  position: "relative",
                  ...cardStyle,
                  padding: "14px 18px",
                  width: "fit-content",
                  minWidth: 160,
                  transition: "all 0.25s cubic-bezier(0.4,0,0.2,1)",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "rgba(255,255,255,0.05)";
                  e.currentTarget.style.borderColor = "rgba(139,92,246,0.25)";
                  e.currentTarget.style.transform = "translateY(-2px)";
                  e.currentTarget.style.boxShadow = "0 4px 16px rgba(139,92,246,0.1)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "rgba(255,255,255,0.02)";
                  e.currentTarget.style.borderColor = "rgba(255,255,255,0.06)";
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "none";
                }}
              >
                <div style={{ position: "absolute", top: 10, left: 10 }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent, #8b5cf6)", opacity: 0.5 }}>
                    <path d={s.icon} />
                  </svg>
                </div>
                <div className="text-center w-full" style={{ paddingTop: 14 }}>
                  <p className="text-xl font-bold leading-none mb-1" style={{ letterSpacing: "-0.02em" }}>{s.value}</p>
                  <span className="text-[11px] font-medium block" style={{ color: "var(--text-dim, rgba(255,255,255,0.4))" }}>{s.label}</span>
                  <span className="text-[10px] block mt-0.5" style={{ color: "var(--text-dim, rgba(255,255,255,0.4))", opacity: 0.7 }}>{s.sub}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Two-column layout */}
          <div className="grid grid-cols-12 gap-5">
            {/* LEFT */}
            <div className="col-span-12 xl:col-span-8 flex flex-col gap-5">
              {/* Tracks table */}
              <div className="rounded-xl overflow-x-auto" style={cardStyle}>
                <table className="w-full text-sm min-w-[600px]">
                  <thead>
                    <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                      <th className="text-left px-4 py-3 text-[11px] uppercase tracking-wider font-medium" style={{ color: "var(--text-dim, rgba(255,255,255,0.35))" }}>Track</th>
                      <th className="text-left px-4 py-3 text-[11px] uppercase tracking-wider font-medium" style={{ color: "var(--text-dim, rgba(255,255,255,0.35))" }}>Streams</th>
                      <th className="text-left px-4 py-3 text-[11px] uppercase tracking-wider font-medium" style={{ color: "var(--text-dim, rgba(255,255,255,0.35))" }}>Saves</th>
                      <th className="text-left px-4 py-3 text-[11px] uppercase tracking-wider font-medium" style={{ color: "var(--text-dim, rgba(255,255,255,0.35))" }}>Revenue</th>
                      <th className="text-left px-4 py-3 text-[11px] uppercase tracking-wider font-medium" style={{ color: "var(--text-dim, rgba(255,255,255,0.35))" }}>Last Played</th>
                    </tr>
                  </thead>
                  <tbody>
                    {TRACKS.map((t, i) => (
                      <tr key={i} className="transition-colors duration-150" style={{ borderBottom: i < TRACKS.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none" }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.02)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-md shrink-0" style={{ background: "rgba(139,92,246,0.15)" }} />
                            <div>
                              <p className="text-sm font-medium">{t.title}</p>
                              <p className="text-[11px]" style={{ color: "var(--text-dim, rgba(255,255,255,0.3))" }}>{t.sub}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3" style={{ color: "rgba(255,255,255,0.5)" }}>{t.streams}</td>
                        <td className="px-4 py-3" style={{ color: "rgba(255,255,255,0.5)" }}>{t.saves}</td>
                        <td className="px-4 py-3" style={{ color: "rgba(255,255,255,0.5)" }}>{t.revenue}</td>
                        <td className="px-4 py-3" style={{ color: "rgba(255,255,255,0.3)" }}>{t.lastPlayed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Tip bar */}
              <div className="rounded-lg px-4 py-2.5 text-[12px]" style={{ background: "rgba(139,92,246,0.06)", border: "1px solid rgba(139,92,246,0.12)", color: "rgba(255,255,255,0.5)" }}>
                No performance data yet. Upload your first track to start seeing insights.
              </div>

              {/* Action Center */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl p-4" style={cardStyle}>
                  <p className="text-xs font-semibold mb-3" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Growth Tools</p>
                  <div className="flex flex-col gap-2">
                    {GROWTH_TOOLS.map((tool) => (
                      <button
                        key={tool}
                        className="text-left px-3 py-2.5 rounded-lg text-[13px] font-medium transition-all duration-200"
                        style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.6)" }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.06)"; e.currentTarget.style.color = "rgba(255,255,255,0.85)"; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.03)"; e.currentTarget.style.color = "rgba(255,255,255,0.6)"; }}
                      >
                        {tool}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl p-4" style={cardStyle}>
                  <p className="text-xs font-semibold mb-3" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Collab Invites</p>
                  <div className="flex flex-col gap-2">
                    {COLLABS.map((c, i) => (
                      <div key={i} className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
                        <div className="w-7 h-7 rounded-full shrink-0" style={{ background: "rgba(139,92,246,0.15)" }} />
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium" style={{ color: "rgba(255,255,255,0.6)" }}>{c.name}</p>
                          <p className="text-[11px]" style={{ color: "rgba(255,255,255,0.3)" }}>{c.overlap}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT — insights */}
            <div className="col-span-12 xl:col-span-4 flex flex-col gap-5">
              <div className="rounded-xl p-5" style={cardStyle}>
                <p className="text-xs font-semibold mb-4" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Track Performance</p>
                <div className="flex items-baseline gap-1.5 mb-3">
                  <span className="text-2xl font-bold">0</span>
                  <span className="text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>/ 100</span>
                </div>
                <div className="w-full h-1 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <div className="h-full rounded-full" style={{ width: "0%", background: "var(--accent, #8b5cf6)" }} />
                </div>
                <p className="text-[11px] mt-2" style={{ color: "rgba(255,255,255,0.3)" }}>Release music to unlock performance scoring</p>
              </div>

              <div className="rounded-xl p-5" style={cardStyle}>
                <p className="text-xs font-semibold mb-4" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Sound Identity</p>
                <div className="flex items-center gap-3 mb-5">
                  <div className="relative w-14 h-14">
                    <svg viewBox="0 0 36 36" className="w-14 h-14 -rotate-90">
                      <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="3" />
                      <circle cx="18" cy="18" r="15" fill="none" stroke="var(--accent, #8b5cf6)" strokeWidth="3" strokeDasharray="0 94" strokeLinecap="round" opacity="0.6" />
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold" style={{ color: "rgba(255,255,255,0.5)" }}>0%</span>
                  </div>
                  <div>
                    <p className="text-sm font-medium">N/A</p>
                    <p className="text-[11px]" style={{ color: "rgba(255,255,255,0.3)" }}>Primary genre</p>
                  </div>
                </div>
                <div className="flex flex-col gap-3">
                  {MOOD_BARS.map((m) => (
                    <div key={m.mood}>
                      <div className="flex justify-between text-[11px] mb-1">
                        <span style={{ color: "rgba(255,255,255,0.45)" }}>{m.mood}</span>
                        <span style={{ color: "rgba(255,255,255,0.25)" }}>{m.pct}%</span>
                      </div>
                      <div className="w-full h-1 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                        <div className="h-full rounded-full" style={{ width: `${m.pct}%`, background: "var(--accent, #8b5cf6)" }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl p-5" style={cardStyle}>
                <p className="text-xs font-semibold mb-4" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Audience</p>
                <div className="flex flex-col gap-3">
                  {TOP_CITIES.map((c, i) => (
                    <div key={i} className="flex items-center gap-3">
                      <span className="text-[12px] font-medium w-10" style={{ color: "rgba(255,255,255,0.5)" }}>{c.city}</span>
                      <div className="flex-1 h-1 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                        <div className="h-full rounded-full" style={{ width: `${c.pct}%`, background: "var(--accent, #8b5cf6)" }} />
                      </div>
                      <span className="text-[11px] w-7 text-right" style={{ color: "rgba(255,255,255,0.3)" }}>{c.pct}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          </>}
        </main>
      </div>
    </div>
  );
}
