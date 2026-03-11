"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type DragEvent, type ChangeEvent, type ReactNode } from "react";

/** Eased scroll animation (ease-in-out) over duration ms. */
function animateScroll(container: HTMLElement, toScrollTop: number, duration: number) {
  const start = container.scrollTop;
  const startTime = performance.now();
  function easeInOutCubic(t: number) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }
  function tick(now: number) {
    const elapsed = now - startTime;
    const t = Math.min(elapsed / duration, 1);
    container.scrollTop = start + (toScrollTop - start) * easeInOutCubic(t);
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
import ArtistSidebar, { SECTION_HASHES } from "@/components/ArtistSidebar";
import { useRouter } from "next/navigation";

function hashToSection(): string {
  if (typeof window === "undefined") return "Dashboard";
  const hash = window.location.hash.slice(1).toLowerCase();
  return SECTION_HASHES[hash] ?? "Dashboard";
}

function sectionToHash(section: string): string {
  const entry = Object.entries(SECTION_HASHES).find(([, label]) => label === section);
  return entry ? entry[0] : "dashboard";
}

/** Section ids in DOM order for scroll spy. */
const FOR_ARTISTS_SECTION_IDS = ["dashboard", "my-music", "audience", "collabs", "royalties"];

/** Section spacing between major blocks (smaller gap so less empty space). */
const SECTION_GAP = "gap-[3.5rem]";

/** Wraps a section; spacing comes from parent's gap. */
function Section({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}

const STATS_ICONS = [
  { label: "Streams", icon: "M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" },
  { label: "Followers", icon: "M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197" },
  { label: "Saves", icon: "M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" },
  { label: "Est. Revenue", icon: "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1" },
];

function makeDashStats(ds: any) {
  if (!ds) return STATS_ICONS.map(s => ({ ...s, value: "0", delta: "0", sub: "Past 30 days" }));
  return [
    { ...STATS_ICONS[0], value: String(ds.streams_30d || 0), delta: "", sub: "Past 30 days" },
    { ...STATS_ICONS[1], value: String(ds.followers_30d || 0), delta: "", sub: "Past 30 days" },
    { ...STATS_ICONS[2], value: String(ds.saves_30d || 0), delta: "", sub: "Past 30 days" },
    { ...STATS_ICONS[3], value: `$${(ds.est_revenue_30d || 0).toFixed(2)}`, delta: "", sub: "Past 30 days" },
  ];
}

const TRACKS = [
  { title: "-", sub: "No releases yet", streams: "0", saves: "0", revenue: "$0.00", lastPlayed: "-" },
  { title: "-", sub: "No releases yet", streams: "0", saves: "0", revenue: "$0.00", lastPlayed: "-" },
  { title: "-", sub: "No releases yet", streams: "0", saves: "0", revenue: "$0.00", lastPlayed: "-" },
  { title: "-", sub: "No releases yet", streams: "0", saves: "0", revenue: "$0.00", lastPlayed: "-" },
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

/* ─── Types for upload flow ─────────────────────────────────── */
type ReleaseType = "single" | "ep" | "album";
type UploadStep = 0 | 1 | 2 | 3 | 4; // 0 = type select, 1-4 = form steps

type UploadedTrack = {
  file: File;
  uploadId: number | null;
  title: string;
  explicit: boolean;
  status: "pending" | "uploading" | "analyzing" | "done" | "error";
  progress: number;
  duration_sec: number | null;
  error?: string;
};

type TrackCredit = { role: string; person_name: string };

const GENRES = ["R&B", "Hip-Hop", "Pop", "Indie", "Rock", "Electronic", "Jazz", "Soul", "Alternative", "Latin", "Country", "Classical", "Metal", "Funk", "Reggae", "Afrobeats", "Other"];
const CREDIT_ROLES = ["Producer", "Songwriter", "Lyricist", "Composer", "Featured Artist", "Mixing Engineer", "Mastering Engineer", "Audio Engineer", "Arranger", "Vocals", "Instrumentalist"];
const ACCEPTED_AUDIO = ".mp3,.wav,.flac,.ogg";
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

const RELEASE_TYPE_CONFIG: Record<ReleaseType, { label: string; icon: string; min: number; max: number; desc: string }> = {
  single: { label: "Upload Single", icon: "single", min: 1, max: 1, desc: "One track release" },
  ep:     { label: "Upload EP",     icon: "ep", min: 2, max: 6, desc: "2-6 tracks" },
  album:  { label: "Upload Album",  icon: "album", min: 7, max: 50, desc: "7+ tracks" },
};

const STEP_LABELS = ["Release Info", "Upload Tracks", "Credits", "Review"];

/* ─── Step indicator ─────────────────────────────────────────── */
function StepIndicator({ current, total }: { current: number; total: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 0, marginBottom: 32 }}>
      {Array.from({ length: total }).map((_, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center" }}>
          <div style={{
            width: 32, height: 32, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 13, fontWeight: 700,
            background: i + 1 <= current ? "#8b5cf6" : "rgba(255,255,255,0.06)",
            color: i + 1 <= current ? "#fff" : "rgba(255,255,255,0.3)",
            border: i + 1 === current ? "2px solid #a78bfa" : "2px solid transparent",
            transition: "all 0.2s",
          }}>
            {i + 1 <= current - 1 ? "\u2713" : i + 1}
          </div>
          {i < total - 1 && (
            <div style={{ width: 48, height: 2, background: i + 1 < current ? "#8b5cf6" : "rgba(255,255,255,0.08)", transition: "background 0.2s" }} />
          )}
        </div>
      ))}
    </div>
  );
}

/* ─── MyMusicView ────────────────────────────────────────────── */
function MyMusicView({ user }: { user: any }) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Flow state
  const [step, setStep] = useState<UploadStep>(0);
  const [releaseType, setReleaseType] = useState<ReleaseType | null>(null);
  const [releaseId, setReleaseId] = useState<number | null>(null);

  // Step 1 - release info
  const [relTitle, setRelTitle] = useState("");
  const [relGenre, setRelGenre] = useState("");
  const [relDate, setRelDate] = useState("");
  const [relDesc, setRelDesc] = useState("");
  const [relArtwork, setRelArtwork] = useState<string | null>(null);
  const [artworkFile, setArtworkFile] = useState<File | null>(null);

  // Step 2 - tracks
  const [tracks, setTracks] = useState<UploadedTrack[]>([]);
  const [dragging, setDragging] = useState(false);

  // Step 3 - credits
  const [trackCredits, setTrackCredits] = useState<Record<number, TrackCredit[]>>({});

  // Releases list
  const [releases, setReleases] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [publishing, setPublishing] = useState(false);

  // Load releases
  useEffect(() => {
    api.getReleases().then(r => setReleases(Array.isArray(r) ? r : r?.releases || [])).catch(() => {});
  }, []);

  const resetFlow = useCallback(() => {
    setStep(0);
    setReleaseType(null);
    setReleaseId(null);
    setRelTitle("");
    setRelGenre("");
    setRelDate("");
    setRelDesc("");
    setRelArtwork(null);
    setArtworkFile(null);
    setTracks([]);
    setTrackCredits({});
    setError("");
    setPublishing(false);
  }, []);

  // ─── Step 1 helpers ──────────────────────────
  const handleArtworkDrop = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      setArtworkFile(file);
      setRelArtwork(URL.createObjectURL(file));
    }
  }, []);

  const handleArtworkSelect = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && file.type.startsWith("image/")) {
      setArtworkFile(file);
      setRelArtwork(URL.createObjectURL(file));
    }
  }, []);

  // ─── Step 2 helpers ──────────────────────────
  const uploadFile = useCallback(async (file: File, idx: number) => {
    setTracks(prev => prev.map((t, i) => i === idx ? { ...t, status: "uploading", progress: 0 } : t));
    try {
      const result = await api.uploadTrack(file, { user_id: user.id, title: file.name.replace(/\.[^.]+$/, "") });
      setTracks(prev => prev.map((t, i) => i === idx ? { ...t, uploadId: result.id, status: "analyzing", progress: 100, duration_sec: result.duration_sec } : t));
      // Poll for analysis completion
      const poll = async () => {
        for (let attempt = 0; attempt < 60; attempt++) {
          await new Promise(r => setTimeout(r, 2000));
          try {
            const s = await api.request(`/uploads/${result.id}/status`);
            if (s.status === "done" || s.status === "published") {
              setTracks(prev => prev.map((t, i) => i === idx ? { ...t, status: "done" } : t));
              return;
            }
            if (s.status === "error") {
              setTracks(prev => prev.map((t, i) => i === idx ? { ...t, status: "error", error: s.error || "Analysis failed" } : t));
              return;
            }
          } catch { break; }
        }
      };
      poll();
    } catch (err: any) {
      setTracks(prev => prev.map((t, i) => i === idx ? { ...t, status: "error", error: err.message || "Upload failed" } : t));
    }
  }, [user]);

  const handleTrackFiles = useCallback((files: FileList | null) => {
    if (!files || !user?.id) return;
    const config = releaseType ? RELEASE_TYPE_CONFIG[releaseType] : null;
    const newTracks: UploadedTrack[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!file.type.startsWith("audio/") && !file.name.match(/\.(mp3|wav|flac|ogg)$/i)) continue;
      if (file.size > MAX_FILE_SIZE) continue;
      if (config && tracks.length + newTracks.length >= config.max) break;
      newTracks.push({ file, uploadId: null, title: file.name.replace(/\.[^.]+$/, ""), explicit: false, status: "pending", progress: 0, duration_sec: null });
    }
    const startIdx = tracks.length;
    setTracks(prev => [...prev, ...newTracks]);
    // Start uploads
    newTracks.forEach((t, i) => uploadFile(t.file, startIdx + i));
  }, [tracks, releaseType, user, uploadFile]);

  const onTrackDrop = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    handleTrackFiles(e.dataTransfer.files);
  }, [handleTrackFiles]);

  const removeTrack = useCallback((idx: number) => {
    setTracks(prev => {
      const track = prev[idx];
      if (track?.uploadId) {
        api.deleteUpload(track.uploadId).catch(() => {});
      }
      return prev.filter((_, i) => i !== idx);
    });
  }, []);

  const moveTrack = useCallback((from: number, to: number) => {
    setTracks(prev => {
      const arr = [...prev];
      const [item] = arr.splice(from, 1);
      arr.splice(to, 0, item);
      return arr;
    });
  }, []);

  // ─── Step 3: credits helpers ──────────────────
  const addCredit = useCallback((trackIdx: number) => {
    setTrackCredits(prev => ({
      ...prev,
      [trackIdx]: [...(prev[trackIdx] || []), { role: "Producer", person_name: "" }],
    }));
  }, []);

  const updateCredit = useCallback((trackIdx: number, creditIdx: number, field: "role" | "person_name", value: string) => {
    setTrackCredits(prev => ({
      ...prev,
      [trackIdx]: (prev[trackIdx] || []).map((c, i) => i === creditIdx ? { ...c, [field]: value } : c),
    }));
  }, []);

  const removeCredit = useCallback((trackIdx: number, creditIdx: number) => {
    setTrackCredits(prev => ({
      ...prev,
      [trackIdx]: (prev[trackIdx] || []).filter((_, i) => i !== creditIdx),
    }));
  }, []);

  const [applyToAll, setApplyToAll] = useState(false);

  // ─── Publish ──────────────────────────────────
  const handlePublish = useCallback(async (asDraft: boolean) => {
    if (!releaseType) return;
    setPublishing(true);
    setError("");
    try {
      // 1. Create release
      const rel = await api.createRelease({
        title: relTitle,
        release_type: releaseType,
        genre: relGenre || undefined,
        description: relDesc || undefined,
        release_date: relDate || undefined,
        artwork_url: relArtwork || undefined,
        status: asDraft ? "draft" : "published",
      });
      const rid = rel.id;

      // 2. Add tracks to release
      for (let i = 0; i < tracks.length; i++) {
        const t = tracks[i];
        if (t.uploadId) {
          await api.addTrackToRelease(rid, t.uploadId, i + 1);
          // Update track metadata
          await api.updateUpload(t.uploadId, { title: t.title, explicit: t.explicit, genre: relGenre, artist: user?.display_name || user?.username || undefined });
        }
      }

      // 3. Add credits
      for (let i = 0; i < tracks.length; i++) {
        const t = tracks[i];
        if (!t.uploadId) continue;
        let credits = trackCredits[i] || [];
        if (applyToAll && i > 0 && trackCredits[0]?.length) {
          credits = [...credits, ...(trackCredits[0] || [])];
        }
        const validCredits = credits.filter(c => c.person_name.trim());
        if (validCredits.length > 0) {
          await api.addCredits(t.uploadId, validCredits);
        }
      }

      // Refresh releases list
      const updated = await api.getReleases();
      setReleases(Array.isArray(updated) ? updated : updated?.releases || []);
      resetFlow();
    } catch (err: any) {
      setError(err.message || "Failed to publish release");
    } finally {
      setPublishing(false);
    }
  }, [releaseType, relTitle, relGenre, relDate, relDesc, relArtwork, tracks, trackCredits, applyToAll, resetFlow]);

  const config = releaseType ? RELEASE_TYPE_CONFIG[releaseType] : null;
  const readyTracks = tracks.filter(t => t.uploadId !== null);
  const canProceedStep2 = config ? readyTracks.length >= config.min : false;

  // ─── Render ───────────────────────────────────
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "3.5rem" }}>
      <Section>
        <div>
          <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>My Music</h2>
          <p style={{ fontSize: 14, color: "rgba(255,255,255,0.4)" }}>
            Upload tracks, manage releases, and add credits.
          </p>
        </div>
      </Section>

      {/* ─── Step 0: Release type selection ──────── */}
      {step === 0 && (
        <Section>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16 }}>
            {(["single", "ep", "album"] as ReleaseType[]).map(type => {
              const cfg = RELEASE_TYPE_CONFIG[type];
              return (
                <button
                  key={type}
                  onClick={() => { setReleaseType(type); setStep(1); }}
                  style={{
                    background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)",
                    borderRadius: 12, padding: "28px 20px", cursor: "pointer", textAlign: "center",
                    transition: "all 0.2s", color: "#fff", display: "flex", flexDirection: "column", alignItems: "center", gap: 10,
                  }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = "rgba(139,92,246,0.4)"; e.currentTarget.style.background = "rgba(139,92,246,0.06)"; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.06)"; e.currentTarget.style.background = "rgba(255,255,255,0.02)"; }}
                >
                  <span style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
                    {cfg.icon === "single" ? (
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--accent-primary)" }}><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
                    ) : cfg.icon === "ep" ? (
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#3b82f6" }}><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/></svg>
                    ) : (
                      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#f59e0b" }}><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/><path d="M12 2a10 10 0 0 1 0 20"/><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/></svg>
                    )}
                  </span>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{cfg.label}</span>
                  <span style={{ fontSize: 12, color: "rgba(255,255,255,0.35)" }}>{cfg.desc}</span>
                </button>
              );
            })}
          </div>
        </Section>
      )}

      {/* ─── Multi-step form ─────────────────────── */}
      {step >= 1 && step <= 4 && (
        <Section>
          <StepIndicator current={step} total={4} />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <p style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", textTransform: "uppercase", letterSpacing: 1, fontWeight: 600 }}>
              Step {step}: {STEP_LABELS[step - 1]}
            </p>
            <button onClick={resetFlow} style={{ fontSize: 12, color: "rgba(255,255,255,0.3)", background: "none", border: "none", cursor: "pointer" }}>Cancel</button>
          </div>

          {/* ── STEP 1: Release Info ──────────────── */}
          {step === 1 && (
            <div style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 12, padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>
              <div style={{ display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "#8b5cf6", background: "rgba(139,92,246,0.12)", padding: "4px 10px", borderRadius: 6 }}>
                  {releaseType?.toUpperCase()}
                </span>
              </div>

              {/* Title */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 500, color: "rgba(255,255,255,0.5)", display: "block", marginBottom: 6 }}>Release Title *</label>
                <input value={relTitle} onChange={e => setRelTitle(e.target.value)} placeholder="My Release"
                  style={{ width: "100%", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, padding: "10px 14px", color: "#fff", fontSize: 14, outline: "none" }}
                  onFocus={e => e.currentTarget.style.borderColor = "#8b5cf6"} onBlur={e => e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)"} />
              </div>

              {/* Genre */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 500, color: "rgba(255,255,255,0.5)", display: "block", marginBottom: 6 }}>Genre *</label>
                <select value={relGenre} onChange={e => setRelGenre(e.target.value)}
                  style={{ width: "100%", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, padding: "10px 14px", color: "#fff", fontSize: 14, outline: "none", appearance: "none" as const }}>
                  <option value="" style={{ background: "#1a1a2e" }}>Select genre...</option>
                  {GENRES.map(g => <option key={g} value={g} style={{ background: "#1a1a2e" }}>{g}</option>)}
                </select>
              </div>

              {/* Release date */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 500, color: "rgba(255,255,255,0.5)", display: "block", marginBottom: 6 }}>Release Date</label>
                <input type="date" value={relDate} onChange={e => setRelDate(e.target.value)}
                  style={{ width: "100%", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, padding: "10px 14px", color: "#fff", fontSize: 14, outline: "none", colorScheme: "dark" }} />
              </div>

              {/* Cover art */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 500, color: "rgba(255,255,255,0.5)", display: "block", marginBottom: 6 }}>Cover Art</label>
                <div
                  onDrop={handleArtworkDrop}
                  onDragOver={e => e.preventDefault()}
                  onClick={() => document.getElementById("artwork-input")?.click()}
                  style={{
                    border: "2px dashed rgba(255,255,255,0.1)", borderRadius: 12, padding: relArtwork ? 0 : "32px 20px",
                    cursor: "pointer", textAlign: "center", position: "relative", overflow: "hidden",
                    width: 200, height: 200, display: "flex", alignItems: "center", justifyContent: "center",
                    background: "rgba(255,255,255,0.02)",
                  }}
                >
                  <input id="artwork-input" type="file" accept="image/*" onChange={handleArtworkSelect} style={{ display: "none" }} />
                  {relArtwork ? (
                    <img src={relArtwork} alt="Cover" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (
                    <div style={{ color: "rgba(255,255,255,0.25)", fontSize: 12 }}>
                      <div style={{ fontSize: 28, marginBottom: 8 }}>{"\uD83D\uDDBC\uFE0F"}</div>
                      Drop image or click
                    </div>
                  )}
                </div>
              </div>

              {/* Description */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 500, color: "rgba(255,255,255,0.5)", display: "block", marginBottom: 6 }}>Description (optional)</label>
                <textarea value={relDesc} onChange={e => setRelDesc(e.target.value)} rows={3} placeholder="Tell listeners about this release..."
                  style={{ width: "100%", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, padding: "10px 14px", color: "#fff", fontSize: 14, outline: "none", resize: "vertical" }}
                  onFocus={e => e.currentTarget.style.borderColor = "#8b5cf6"} onBlur={e => e.currentTarget.style.borderColor = "rgba(255,255,255,0.1)"} />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 8 }}>
                <button onClick={() => setStep(0)} style={{ padding: "10px 20px", borderRadius: 8, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)", cursor: "pointer", fontSize: 13, fontWeight: 500 }}>Back</button>
                <button onClick={() => setStep(2)} disabled={!relTitle.trim() || !relGenre}
                  style={{ padding: "10px 24px", borderRadius: 8, background: relTitle.trim() && relGenre ? "#8b5cf6" : "rgba(139,92,246,0.3)", border: "none", color: "#fff", cursor: relTitle.trim() && relGenre ? "pointer" : "not-allowed", fontSize: 13, fontWeight: 600, opacity: relTitle.trim() && relGenre ? 1 : 0.5 }}>
                  Next
                </button>
              </div>
            </div>
          )}

          {/* ── STEP 2: Upload Tracks ────────────── */}
          {step === 2 && (
            <div style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 12, padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>
              {/* Drop zone */}
              <div
                onDrop={onTrackDrop}
                onDragOver={e => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onClick={() => fileInputRef.current?.click()}
                style={{
                  border: dragging ? "2px dashed #8b5cf6" : "2px dashed rgba(255,255,255,0.1)",
                  borderRadius: 12, padding: "40px 24px", cursor: "pointer", textAlign: "center",
                  background: dragging ? "rgba(139,92,246,0.08)" : "rgba(255,255,255,0.01)",
                  boxShadow: dragging ? "inset 0 0 30px rgba(139,92,246,0.1)" : "none",
                  transition: "all 0.2s",
                }}
              >
                <input ref={fileInputRef} type="file" accept={ACCEPTED_AUDIO} multiple={releaseType !== "single"} onChange={e => { handleTrackFiles(e.target.files); e.target.value = ""; }} style={{ display: "none" }} />
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: dragging ? "#8b5cf6" : "rgba(255,255,255,0.2)", margin: "0 auto 12px" }}>
                  <path d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                <p style={{ fontSize: 13, fontWeight: 500, color: "rgba(255,255,255,0.5)" }}>
                  Drag & drop audio files, or <span style={{ color: "#8b5cf6" }}>click to browse</span>
                </p>
                <p style={{ fontSize: 11, color: "rgba(255,255,255,0.25)", marginTop: 6 }}>
                  MP3, WAV, FLAC, OGG - max 50MB each
                  {config && <> &middot; {config.min === config.max ? `${config.min} track` : `${config.min}-${config.max} tracks`}</>}
                </p>
              </div>

              {/* Track list */}
              {tracks.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <p style={{ fontSize: 11, fontWeight: 600, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: 1 }}>
                    Tracks ({tracks.length}{config ? `/${config.max}` : ""})
                  </p>
                  {tracks.map((t, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", borderRadius: 10, background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
                      {/* Track number / reorder */}
                      <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 24 }}>
                        {i > 0 && <button onClick={() => moveTrack(i, i - 1)} style={{ background: "none", border: "none", color: "rgba(255,255,255,0.3)", cursor: "pointer", fontSize: 10, padding: 0, lineHeight: 1 }}>{"\u25B2"}</button>}
                        <span style={{ fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,0.4)", textAlign: "center" }}>{i + 1}</span>
                        {i < tracks.length - 1 && <button onClick={() => moveTrack(i, i + 1)} style={{ background: "none", border: "none", color: "rgba(255,255,255,0.3)", cursor: "pointer", fontSize: 10, padding: 0, lineHeight: 1 }}>{"\u25BC"}</button>}
                      </div>

                      {/* Info */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <input value={t.title} onChange={e => setTracks(prev => prev.map((tr, j) => j === i ? { ...tr, title: e.target.value } : tr))}
                          style={{ background: "transparent", border: "none", color: "#fff", fontSize: 13, fontWeight: 500, width: "100%", outline: "none", padding: 0 }} />
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4 }}>
                          <span style={{ fontSize: 11, color: t.status === "done" ? "#10b981" : t.status === "error" ? "#ef4444" : "#8b5cf6" }}>
                            {t.status === "uploading" ? "Uploading..." : t.status === "analyzing" ? "Analyzing..." : t.status === "done" ? "Ready" : t.status === "error" ? (t.error || "Error") : "Pending"}
                          </span>
                          {t.duration_sec && <span style={{ fontSize: 11, color: "rgba(255,255,255,0.25)" }}>{Math.floor(t.duration_sec / 60)}:{String(Math.floor(t.duration_sec % 60)).padStart(2, "0")}</span>}
                        </div>
                        {(t.status === "uploading" || t.status === "analyzing") && (
                          <div style={{ width: "100%", height: 2, borderRadius: 1, background: "rgba(255,255,255,0.06)", marginTop: 6, overflow: "hidden" }}>
                            <div style={{ height: "100%", borderRadius: 1, background: "#8b5cf6", width: t.status === "uploading" ? "60%" : "90%", transition: "width 0.5s" }} />
                          </div>
                        )}
                      </div>

                      {/* Explicit toggle */}
                      <button onClick={() => setTracks(prev => prev.map((tr, j) => j === i ? { ...tr, explicit: !tr.explicit } : tr))}
                        style={{ fontSize: 11, fontWeight: 700, padding: "3px 8px", borderRadius: 4, cursor: "pointer", border: "none",
                          background: t.explicit ? "rgba(239,68,68,0.15)" : "rgba(255,255,255,0.06)",
                          color: t.explicit ? "#ef4444" : "rgba(255,255,255,0.3)" }}>
                        E
                      </button>

                      {/* Remove */}
                      <button onClick={() => removeTrack(i)} style={{ background: "none", border: "none", color: "rgba(255,255,255,0.2)", cursor: "pointer", fontSize: 16, padding: "0 4px" }}>{"\u00D7"}</button>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 8 }}>
                <button onClick={() => setStep(1)} style={{ padding: "10px 20px", borderRadius: 8, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)", cursor: "pointer", fontSize: 13, fontWeight: 500 }}>Back</button>
                <button onClick={() => setStep(3)} disabled={!canProceedStep2}
                  style={{ padding: "10px 24px", borderRadius: 8, background: canProceedStep2 ? "#8b5cf6" : "rgba(139,92,246,0.3)", border: "none", color: "#fff", cursor: canProceedStep2 ? "pointer" : "not-allowed", fontSize: 13, fontWeight: 600, opacity: canProceedStep2 ? 1 : 0.5 }}>
                  Next
                </button>
              </div>
            </div>
          )}

          {/* ── STEP 3: Credits ──────────────────── */}
          {step === 3 && (
            <div style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 12, padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>
              {tracks.length > 1 && (
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "rgba(255,255,255,0.5)", cursor: "pointer" }}>
                  <input type="checkbox" checked={applyToAll} onChange={e => setApplyToAll(e.target.checked)} style={{ accentColor: "#8b5cf6" }} />
                  Apply Track 1 credits to all tracks
                </label>
              )}

              {tracks.map((t, tIdx) => (
                <div key={tIdx} style={{ borderRadius: 10, border: "1px solid rgba(255,255,255,0.06)", overflow: "hidden" }}>
                  <div style={{ padding: "12px 16px", background: "rgba(255,255,255,0.03)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{tIdx + 1}. {t.title}</span>
                    <button onClick={() => addCredit(tIdx)} style={{ fontSize: 11, fontWeight: 600, color: "#8b5cf6", background: "rgba(139,92,246,0.1)", border: "none", borderRadius: 6, padding: "4px 12px", cursor: "pointer" }}>+ Add Credit</button>
                  </div>
                  {(trackCredits[tIdx] || []).length > 0 && (
                    <div style={{ padding: "12px 16px", display: "flex", flexDirection: "column", gap: 8 }}>
                      {(trackCredits[tIdx] || []).map((c, cIdx) => (
                        <div key={cIdx} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                          <select value={c.role} onChange={e => updateCredit(tIdx, cIdx, "role", e.target.value)}
                            style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, padding: "6px 10px", color: "#fff", fontSize: 12, outline: "none", flex: "0 0 160px", appearance: "none" as const }}>
                            {CREDIT_ROLES.map(r => <option key={r} value={r} style={{ background: "#1a1a2e" }}>{r}</option>)}
                          </select>
                          <input value={c.person_name} onChange={e => updateCredit(tIdx, cIdx, "person_name", e.target.value)} placeholder="Person name"
                            style={{ flex: 1, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 6, padding: "6px 10px", color: "#fff", fontSize: 12, outline: "none" }} />
                          <button onClick={() => removeCredit(tIdx, cIdx)} style={{ background: "none", border: "none", color: "rgba(255,255,255,0.25)", cursor: "pointer", fontSize: 14 }}>{"\u00D7"}</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 8 }}>
                <button onClick={() => setStep(2)} style={{ padding: "10px 20px", borderRadius: 8, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)", cursor: "pointer", fontSize: 13, fontWeight: 500 }}>Back</button>
                <button onClick={() => setStep(4)}
                  style={{ padding: "10px 24px", borderRadius: 8, background: "#8b5cf6", border: "none", color: "#fff", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>
                  Next
                </button>
              </div>
            </div>
          )}

          {/* ── STEP 4: Review ───────────────────── */}
          {step === 4 && (
            <div style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 12, padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>
              {/* Summary */}
              <div style={{ display: "flex", gap: 20, alignItems: "flex-start" }}>
                {relArtwork && (
                  <img src={relArtwork} alt="Cover" style={{ width: 120, height: 120, borderRadius: 10, objectFit: "cover", flexShrink: 0 }} />
                )}
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "#8b5cf6", background: "rgba(139,92,246,0.12)", padding: "3px 8px", borderRadius: 4, textTransform: "uppercase" }}>
                      {releaseType}
                    </span>
                  </div>
                  <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>{relTitle}</h3>
                  {relGenre && <p style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>{relGenre}</p>}
                  {relDate && <p style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>{relDate}</p>}
                  {relDesc && <p style={{ fontSize: 12, color: "rgba(255,255,255,0.35)", marginTop: 8 }}>{relDesc}</p>}
                </div>
              </div>

              {/* Track list */}
              <div>
                <p style={{ fontSize: 11, fontWeight: 600, color: "rgba(255,255,255,0.4)", textTransform: "uppercase", letterSpacing: 1, marginBottom: 10 }}>Tracklist</p>
                {tracks.map((t, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "10px 0", borderBottom: i < tracks.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none" }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,0.3)", minWidth: 20 }}>{i + 1}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ fontSize: 13, fontWeight: 500 }}>{t.title}</span>
                        {t.explicit && <span style={{ fontSize: 10, fontWeight: 700, color: "#ef4444", background: "rgba(239,68,68,0.12)", padding: "1px 5px", borderRadius: 3 }}>E</span>}
                        <span style={{ fontSize: 11, color: t.status === "done" ? "#10b981" : "#8b5cf6" }}>{t.status === "done" ? "\u2713" : t.status}</span>
                      </div>
                      {(trackCredits[i] || []).filter(c => c.person_name.trim()).length > 0 && (
                        <div style={{ marginTop: 4 }}>
                          {(trackCredits[i] || []).filter(c => c.person_name.trim()).map((c, ci) => (
                            <span key={ci} style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", marginRight: 12 }}>{c.role}: {c.person_name}</span>
                          ))}
                        </div>
                      )}
                    </div>
                    {t.duration_sec && <span style={{ fontSize: 11, color: "rgba(255,255,255,0.25)" }}>{Math.floor(t.duration_sec / 60)}:{String(Math.floor(t.duration_sec % 60)).padStart(2, "0")}</span>}
                  </div>
                ))}
              </div>

              {error && <p style={{ fontSize: 13, color: "#ef4444" }}>{error}</p>}

              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 8 }}>
                <button onClick={() => setStep(3)} style={{ padding: "10px 20px", borderRadius: 8, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)", cursor: "pointer", fontSize: 13, fontWeight: 500 }}>Back</button>
                <div style={{ display: "flex", gap: 10 }}>
                  <button onClick={() => handlePublish(true)} disabled={publishing}
                    style={{ padding: "10px 20px", borderRadius: 8, background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)", color: "rgba(255,255,255,0.6)", cursor: publishing ? "not-allowed" : "pointer", fontSize: 13, fontWeight: 500 }}>
                    {publishing ? "Saving..." : "Save as Draft"}
                  </button>
                  <button onClick={() => handlePublish(false)} disabled={publishing}
                    style={{ padding: "10px 24px", borderRadius: 8, background: publishing ? "rgba(16,185,129,0.4)" : "#10b981", border: "none", color: "#fff", cursor: publishing ? "not-allowed" : "pointer", fontSize: 13, fontWeight: 600 }}>
                    {publishing ? "Publishing..." : "Publish"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </Section>
      )}

      {/* ─── Your Releases ───────────────────────── */}
      <Section>
        <div>
          <h3 style={{ fontSize: 13, fontWeight: 600, color: "rgba(255,255,255,0.5)", marginBottom: 16 }}>Your Releases</h3>
          {releases.length === 0 ? (
            <div style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 12, padding: "40px 20px", textAlign: "center" }}>
              <p style={{ fontSize: 13, color: "rgba(255,255,255,0.3)" }}>No releases yet. Create your first release above.</p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {releases.map((r: any) => (
                <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 16px", borderRadius: 10, background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" }}>
                  {r.artwork_url ? (
                    <img src={r.artwork_url} alt="" style={{ width: 44, height: 44, borderRadius: 8, objectFit: "cover", flexShrink: 0 }} />
                  ) : (
                    <div style={{ width: 44, height: 44, borderRadius: 8, background: "rgba(139,92,246,0.12)", flexShrink: 0 }} />
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.title}</p>
                    <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 2 }}>
                      <span style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", color: "#8b5cf6", background: "rgba(139,92,246,0.1)", padding: "2px 6px", borderRadius: 4 }}>{r.release_type}</span>
                      <span style={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>{r.track_count || 0} track{(r.track_count || 0) !== 1 ? "s" : ""}</span>
                      <span style={{ fontSize: 11, color: r.status === "published" ? "#10b981" : "rgba(255,255,255,0.3)" }}>{r.status}</span>
                    </div>
                  </div>
                  {r.genre && <span style={{ fontSize: 11, color: "rgba(255,255,255,0.25)" }}>{r.genre}</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      </Section>
    </div>
  );
}

const DEMOGRAPHICS_DEFAULT = [
  { label: "18-24", pct: 0 },
  { label: "25-34", pct: 0 },
  { label: "35-44", pct: 0 },
  { label: "45+", pct: 0 },
];

const ROYALTY_SUMMARY = [
  { label: "Total earned", value: "$0.00", sub: "All time" },
  { label: "This period", value: "$0.00", sub: "Current month" },
  { label: "Pending", value: "$0.00", sub: "Next payout" },
];

const ROYALTY_BY_SOURCE = [
  { source: "Streaming", amount: "$0.00", pct: 0 },
  { source: "Downloads", amount: "$0.00", pct: 0 },
  { source: "Sync / other", amount: "$0.00", pct: 0 },
];

const ROYALTY_BY_TRACK = [
  { title: "-", revenue: "$0.00", streams: "0" },
  { title: "-", revenue: "$0.00", streams: "0" },
];

function AudienceView() {
  const [stats, setStats] = useState<any>(null);
  const [listens, setListens] = useState<any[]>([]);
  const [followerGrowth, setFollowerGrowth] = useState<any>(null);
  const [locations, setLocations] = useState<any[]>([]);
  const [demographics, setDemographics] = useState<any[]>(DEMOGRAPHICS_DEFAULT);

  useEffect(() => {
    api.getAudienceStats().then(setStats).catch(() => {});
    api.getListensWeekly().then((d: any) => setListens(d?.days || [])).catch(() => {});
    api.getFollowerGrowth().then(setFollowerGrowth).catch(() => {});
    api.getAudienceLocations().then((d: any) => setLocations(d?.locations || [])).catch(() => {});
    api.getAudienceDemographics().then((d: any) => {
      const groups = d?.age_groups || [];
      setDemographics(groups.map((g: any) => ({ label: g.range, pct: g.percentage })));
    }).catch(() => {});
  }, []);

  const maxVal = Math.max(...listens.map((d: any) => d.count || 0), 1);
  const fmtTime = (sec: number) => { const m = Math.floor(sec / 60); const s = sec % 60; return `${m}:${String(s).padStart(2, "0")}`; };

  const audienceStats = stats ? [
    { label: "Total Listeners", value: String(stats.total_listeners), change: `${stats.total_listeners_change >= 0 ? "+" : ""}${stats.total_listeners_change}%`, sub: "All time" },
    { label: "New Followers", value: String(stats.new_followers), change: `${stats.new_followers_change >= 0 ? "+" : ""}${stats.new_followers_change}`, sub: "This week" },
    { label: "Avg. Listen Time", value: fmtTime(stats.avg_listen_time_sec), change: `${stats.avg_listen_time_change >= 0 ? "+" : ""}${stats.avg_listen_time_change}s`, sub: "Per session" },
    { label: "Return Rate", value: `${stats.return_rate}%`, change: `${stats.return_rate_change >= 0 ? "+" : ""}${stats.return_rate_change}%`, sub: "Repeat listeners" },
  ] : [
    { label: "Total Listeners", value: "0", change: "+0%", sub: "All time" },
    { label: "New Followers", value: "0", change: "+0", sub: "This week" },
    { label: "Avg. Listen Time", value: "0:00", change: "+0s", sub: "Per session" },
    { label: "Return Rate", value: "0%", change: "+0%", sub: "Repeat listeners" },
  ];

  const fg = followerGrowth || { total: 0, change_this_week: 0 };
  const growthPct = fg.total > 0 ? Math.min((fg.change_this_week / fg.total) * 100, 100) : 0;

  return (
    <div className={`flex flex-col ${SECTION_GAP}`}>
      <Section>
        <div>
          <h2 className="text-2xl font-bold mb-2">Audience</h2>
          <p className="text-sm" style={{ color: "var(--text-dim, rgba(255,255,255,0.4))" }}>
            Understand who&#39;s listening and how they engage.
          </p>
        </div>
      </Section>

      <Section>
      <div className="rounded-xl p-6" style={cardStyle}>
        <div className="flex items-center justify-between mb-4">
          <p className="text-xs font-semibold" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Follower Growth</p>
          <span className="text-[11px] font-medium" style={{ color: "var(--accent, #8b5cf6)" }}>+{fg.change_this_week} this week</span>
        </div>
        <div className="flex items-baseline gap-3 mb-4">
          <span className="text-4xl font-bold">{fg.total}</span>
          <span className="text-sm" style={{ color: "rgba(255,255,255,0.3)" }}>total followers</span>
        </div>
        <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
          <div className="h-full rounded-full" style={{ width: `${growthPct}%`, background: "var(--accent, #8b5cf6)" }} />
        </div>
        {fg.total === 0 && (
          <p className="text-[11px] mt-3" style={{ color: "rgba(255,255,255,0.2)" }}>
            Share your profile to start growing your audience.
          </p>
        )}
      </div>
      </Section>

      <Section>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 for-artists-stats-grid">
        {audienceStats.map((s) => (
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
      </Section>

      <Section>
      <div className="rounded-xl p-6" style={cardStyle}>
        <p className="text-xs font-semibold mb-6" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Listens This Week</p>
        <div className="flex items-end gap-4" style={{ height: 160 }}>
          {(listens.length > 0 ? listens : [{ day: "Mon", count: 0 }, { day: "Tue", count: 0 }, { day: "Wed", count: 0 }, { day: "Thu", count: 0 }, { day: "Fri", count: 0 }, { day: "Sat", count: 0 }, { day: "Sun", count: 0 }]).map((d: any) => (
            <div key={d.day} className="flex-1 flex flex-col items-center gap-3">
              <div
                className="w-full rounded-t-md transition-all duration-300"
                style={{
                  height: `${(d.count / maxVal) * 100}%`,
                  minHeight: 4,
                  background: "var(--accent, #8b5cf6)",
                  opacity: 0.6,
                }}
              />
              <span className="text-[10px]" style={{ color: "rgba(255,255,255,0.3)" }}>{d.day}</span>
            </div>
          ))}
        </div>
        {listens.every((d: any) => d.count === 0) && (
          <p className="text-[11px] mt-5 text-center" style={{ color: "rgba(255,255,255,0.2)" }}>
            No listens this week yet - upload tracks to see real analytics
          </p>
        )}
      </div>
      </Section>

      <Section>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
        <div className="rounded-xl p-6" style={cardStyle}>
          <p className="text-xs font-semibold mb-5" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Top Locations</p>
          <div className="flex flex-col gap-4">
            {locations.length > 0 ? locations.map((c: any, i: number) => (
              <div key={i} className="flex items-center gap-3">
                <span className="text-[12px] font-medium w-16 truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{c.name}</span>
                <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <div className="h-full rounded-full" style={{ width: `${c.percentage}%`, background: "var(--accent, #8b5cf6)" }} />
                </div>
                <span className="text-[11px] w-10 text-right" style={{ color: "rgba(255,255,255,0.3)" }}>{c.percentage}%</span>
              </div>
            )) : (
              <p className="text-[11px]" style={{ color: "rgba(255,255,255,0.2)" }}>No location data yet</p>
            )}
          </div>
        </div>

        <div className="rounded-xl p-6" style={cardStyle}>
          <p className="text-xs font-semibold mb-5" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Age Demographics</p>
          <div className="flex flex-col gap-4">
            {demographics.map((d) => (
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
      </Section>
    </div>
  );
}

/* ─── CollabsView ────────────────────────────────────────────── */
function CollabsView({ user }: { user: any }) {
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [invites, setInvites] = useState<any[]>([]);
  const [activeCollabs, setActiveCollabs] = useState<any[]>([]);
  const [sendingTo, setSendingTo] = useState<number | null>(null);
  const [respondingTo, setRespondingTo] = useState<number | null>(null);

  const load = useCallback(() => {
    api.getCollabSuggestions().then(setSuggestions).catch(() => {});
    api.getCollabInvites().then((d: any) => setInvites(Array.isArray(d) ? d : [])).catch(() => {});
    api.getActiveCollabs().then((d: any) => setActiveCollabs(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleInvite = async (userId: number) => {
    setSendingTo(userId);
    try {
      await api.sendCollabInvite(userId);
      load();
    } catch { /* ignore */ }
    setSendingTo(null);
  };

  const handleRespond = async (inviteId: number, status: "accepted" | "declined") => {
    setRespondingTo(inviteId);
    try {
      await api.respondCollabInvite(inviteId, status);
      load();
    } catch { /* ignore */ }
    setRespondingTo(null);
  };

  const pendingReceived = invites.filter((i: any) => i.status === "pending" && i.to_user_id === user?.id);
  const pendingSent = invites.filter((i: any) => i.status === "pending" && i.from_user_id === user?.id);
  const statusColor: Record<string, string> = { pending: "#eab308", accepted: "#22c55e", declined: "#ef4444" };

  return (
    <div className={`flex flex-col ${SECTION_GAP}`}>
      <Section>
        <div>
          <h2 className="text-2xl font-bold mb-2">Collabs</h2>
          <p className="text-sm" style={{ color: "var(--text-dim, rgba(255,255,255,0.4))" }}>
            Find collaborators, manage invites, and build together.
          </p>
        </div>
      </Section>

      {/* Find Collaborators */}
      <Section>
        <div className="rounded-xl p-6" style={cardStyle}>
          <p className="text-xs font-semibold mb-5" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Find Collaborators</p>
          {suggestions.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {suggestions.map((s: any) => (
                <div key={s.user_id} className="rounded-xl p-4" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)", backdropFilter: "blur(12px)" }}>
                  <div className="flex items-center gap-3 mb-3">
                    {s.avatar_url ? (
                      <img src={s.avatar_url} alt="" className="w-10 h-10 rounded-full object-cover" />
                    ) : (
                      <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold" style={{ background: "rgba(139,92,246,0.2)", color: "var(--accent, #8b5cf6)" }}>
                        {(s.display_name || s.username || "?")[0].toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{s.display_name || s.username}</p>
                      <p className="text-[11px] truncate" style={{ color: "rgba(255,255,255,0.3)" }}>{s.follower_count} followers</p>
                    </div>
                  </div>
                  {s.genres?.length > 0 && (
                    <div className="flex flex-wrap gap-1 mb-3">
                      {s.genres.slice(0, 3).map((g: string) => (
                        <span key={g} className="text-[10px] px-2 py-0.5 rounded-full" style={{ background: "rgba(139,92,246,0.12)", color: "rgba(255,255,255,0.6)" }}>{g}</span>
                      ))}
                    </div>
                  )}
                  <div className="mb-3">
                    <div className="flex justify-between text-[10px] mb-1">
                      <span style={{ color: "rgba(255,255,255,0.4)" }}>Listener overlap</span>
                      <span style={{ color: s.overlap_score > 30 ? "#22c55e" : s.overlap_score > 10 ? "#eab308" : "rgba(255,255,255,0.3)" }}>{s.overlap_score}%</span>
                    </div>
                    <div className="w-full h-1 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                      <div className="h-full rounded-full" style={{ width: `${Math.min(s.overlap_score, 100)}%`, background: s.overlap_score > 30 ? "#22c55e" : s.overlap_score > 10 ? "#eab308" : "var(--accent, #8b5cf6)" }} />
                    </div>
                  </div>
                  <button
                    onClick={() => handleInvite(s.user_id)}
                    disabled={sendingTo === s.user_id}
                    className="w-full text-[12px] font-medium py-2 rounded-lg transition-all"
                    style={{ background: "rgba(139,92,246,0.15)", color: "var(--accent, #8b5cf6)", border: "1px solid rgba(139,92,246,0.25)" }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(139,92,246,0.3)"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(139,92,246,0.15)"; }}
                  >
                    {sendingTo === s.user_id ? "Sending..." : "Invite"}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[12px]" style={{ color: "rgba(255,255,255,0.3)" }}>No collaborator suggestions yet. Other artists will appear here as the community grows.</p>
          )}
        </div>
      </Section>

      {/* Pending Invites */}
      <Section>
        <div className="rounded-xl p-6" style={cardStyle}>
          <p className="text-xs font-semibold mb-5" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Pending Invites</p>
          {(pendingReceived.length > 0 || pendingSent.length > 0) ? (
            <div className="flex flex-col gap-3">
              {pendingReceived.map((inv: any) => (
                <div key={inv.id} className="flex items-center gap-3 p-3 rounded-lg" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
                  <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold" style={{ background: "rgba(139,92,246,0.2)", color: "var(--accent, #8b5cf6)" }}>
                    {(inv.from_display_name || "?")[0].toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-medium">{inv.from_display_name}</p>
                    <p className="text-[11px]" style={{ color: "rgba(255,255,255,0.3)" }}>Received{inv.message ? ` — "${inv.message}"` : ""}</p>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-medium" style={{ background: `${statusColor.pending}20`, color: statusColor.pending }}>pending</span>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleRespond(inv.id, "accepted")}
                      disabled={respondingTo === inv.id}
                      className="text-[11px] font-medium px-3 py-1.5 rounded-lg"
                      style={{ background: "rgba(34,197,94,0.15)", color: "#22c55e", border: "1px solid rgba(34,197,94,0.25)" }}
                    >Accept</button>
                    <button
                      onClick={() => handleRespond(inv.id, "declined")}
                      disabled={respondingTo === inv.id}
                      className="text-[11px] font-medium px-3 py-1.5 rounded-lg"
                      style={{ background: "rgba(239,68,68,0.15)", color: "#ef4444", border: "1px solid rgba(239,68,68,0.25)" }}
                    >Decline</button>
                  </div>
                </div>
              ))}
              {pendingSent.map((inv: any) => (
                <div key={inv.id} className="flex items-center gap-3 p-3 rounded-lg" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
                  <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold" style={{ background: "rgba(139,92,246,0.2)", color: "var(--accent, #8b5cf6)" }}>
                    {(inv.to_display_name || "?")[0].toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-medium">{inv.to_display_name}</p>
                    <p className="text-[11px]" style={{ color: "rgba(255,255,255,0.3)" }}>Sent{inv.message ? ` — "${inv.message}"` : ""}</p>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-medium" style={{ background: `${statusColor.pending}20`, color: statusColor.pending }}>pending</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[12px]" style={{ color: "rgba(255,255,255,0.3)" }}>No pending invites</p>
          )}
        </div>
      </Section>

      {/* Active Collabs */}
      <Section>
        <div className="rounded-xl p-6" style={cardStyle}>
          <p className="text-xs font-semibold mb-5" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Active Collabs</p>
          {activeCollabs.length > 0 ? (
            <div className="flex flex-col gap-3">
              {activeCollabs.map((c: any) => (
                <div key={c.invite_id} className="flex items-center gap-3 p-3 rounded-lg" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
                  {c.avatar_url ? (
                    <img src={c.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover" />
                  ) : (
                    <div className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold" style={{ background: "rgba(34,197,94,0.2)", color: "#22c55e" }}>
                      {(c.display_name || "?")[0].toUpperCase()}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-medium">{c.display_name}</p>
                    <p className="text-[11px]" style={{ color: "rgba(255,255,255,0.3)" }}>@{c.username}</p>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-medium" style={{ background: "rgba(34,197,94,0.15)", color: "#22c55e" }}>active</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[12px]" style={{ color: "rgba(255,255,255,0.3)" }}>No active collaborations yet. Send invites to get started!</p>
          )}
        </div>
      </Section>
    </div>
  );
}

function RoyaltiesView() {
  return (
    <div className={`flex flex-col ${SECTION_GAP}`}>
      <Section>
        <div>
          <h2 className="text-2xl font-bold mb-2">Royalties</h2>
          <p className="text-sm" style={{ color: "var(--text-dim, rgba(255,255,255,0.4))" }}>
            Track earnings from streams, downloads, and other uses of your music.
          </p>
        </div>
      </Section>

      <Section>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          {ROYALTY_SUMMARY.map((s) => (
            <div key={s.label} className="rounded-xl p-5" style={cardStyle}>
              <p className="text-[11px] font-medium mb-2" style={{ color: "var(--text-dim, rgba(255,255,255,0.4))" }}>{s.label}</p>
              <p className="text-2xl font-bold">{s.value}</p>
              <p className="text-[10px] mt-1" style={{ color: "rgba(255,255,255,0.25)" }}>{s.sub}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section>
        <div className="rounded-xl p-6" style={cardStyle}>
          <p className="text-xs font-semibold mb-4" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Earnings by source</p>
          <div className="flex flex-col gap-4">
            {ROYALTY_BY_SOURCE.map((r) => (
              <div key={r.source} className="flex items-center gap-3">
                <span className="text-sm font-medium w-28" style={{ color: "rgba(255,255,255,0.6)" }}>{r.source}</span>
                <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <div className="h-full rounded-full" style={{ width: `${r.pct || 5}%`, background: "var(--accent, #8b5cf6)" }} />
                </div>
                <span className="text-sm font-medium w-16 text-right" style={{ color: "rgba(255,255,255,0.5)" }}>{r.amount}</span>
              </div>
            ))}
          </div>
          <p className="text-[11px] mt-4" style={{ color: "rgba(255,255,255,0.2)" }}>
            Once you have plays and earnings, breakdown will appear here.
          </p>
        </div>
      </Section>

      <Section>
        <div className="rounded-xl overflow-x-auto pt-4" style={cardStyle}>
          <p className="text-xs font-semibold mb-4 px-1" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Earnings by track</p>
          <table className="w-full text-sm min-w-[400px]">
            <thead>
              <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                <th className="text-left px-4 py-3 text-[11px] uppercase tracking-wider font-medium" style={{ color: "var(--text-dim, rgba(255,255,255,0.35))" }}>Track</th>
                <th className="text-right px-4 py-3 text-[11px] uppercase tracking-wider font-medium" style={{ color: "var(--text-dim, rgba(255,255,255,0.35))" }}>Streams</th>
                <th className="text-right px-4 py-3 text-[11px] uppercase tracking-wider font-medium" style={{ color: "var(--text-dim, rgba(255,255,255,0.35))" }}>Revenue</th>
              </tr>
            </thead>
            <tbody>
              {ROYALTY_BY_TRACK.map((t, i) => (
                <tr key={i} style={{ borderBottom: i < ROYALTY_BY_TRACK.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none" }}>
                  <td className="px-4 py-3 font-medium">{t.title}</td>
                  <td className="px-4 py-3 text-right" style={{ color: "rgba(255,255,255,0.5)" }}>{t.streams}</td>
                  <td className="px-4 py-3 text-right" style={{ color: "var(--accent, #8b5cf6)" }}>{t.revenue}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section>
        <div className="rounded-xl p-6" style={cardStyle}>
          <p className="text-xs font-semibold mb-2" style={{ color: "var(--text-dim, rgba(255,255,255,0.5))" }}>Payout schedule</p>
          <p className="text-sm" style={{ color: "rgba(255,255,255,0.5)" }}>
            Payouts are processed monthly. Update your payout method in{" "}
            <span style={{ color: "var(--accent, #8b5cf6)" }}>Settings</span> to receive earnings.
          </p>
          <p className="text-[11px] mt-3" style={{ color: "rgba(255,255,255,0.2)" }}>
            No payouts yet - start earning when your music gets plays.
          </p>
        </div>
      </Section>
    </div>
  );
}

export default function ForArtistsPage() {
  const [user, setUser] = useState<any>(null);
  const [activeSection, setActiveSection] = useState("Dashboard");
  const [dashStats, setDashStats] = useState<any>(null);
  const [dashInvites, setDashInvites] = useState<any[]>([]);
  const router = useRouter();

  useEffect(() => {
    api.getMe().then(setUser).catch(() => router.push("/login"));
    api.getDashboardStats().then(setDashStats).catch(() => {});
    api.getCollabInvites().then((d: any) => setDashInvites(Array.isArray(d) ? d : [])).catch(() => {});
  }, [router]);

  // URL hash is source of truth for sidebar highlight: init from hash on load, sync on hashchange, scroll spy updates hash when user scrolls
  useEffect(() => {
    if (typeof window === "undefined") return;
    const hash = window.location.hash.slice(1).toLowerCase();
    const validId = FOR_ARTISTS_SECTION_IDS.includes(hash);
    if (validId) {
      setActiveSection(SECTION_HASHES[hash] ?? "Dashboard");
      requestAnimationFrame(() => {
        document.getElementById(hash)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
    const syncFromHash = () => setActiveSection(hashToSection());
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  const setSection = useCallback((section: string) => {
    setActiveSection(section);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `${window.location.pathname}#${sectionToHash(section)}`);
    }
  }, []);

  const mainRef = useRef<HTMLElement>(null);
  const scrollSpyRef = useRef<boolean>(false);

  // Scroll spy: highlight + URL hash follow the section at the top of the viewport (works for both main and window scroll)
  useLayoutEffect(() => {
    const threshold = 280; // px from viewport top - section is "active" when its top is within this (nav + padding; Royalties heading can sit lower)
    let rafId: number | null = null;
    let scrollEndTimer: ReturnType<typeof setTimeout> | null = null;
    const SCROLL_END_MS = 120;

    const updateActiveFromScroll = () => {
      if (scrollSpyRef.current) return;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        let bestId = FOR_ARTISTS_SECTION_IDS[0];
        let bestTop = -Infinity;
        for (const id of FOR_ARTISTS_SECTION_IDS) {
          const section = document.getElementById(id);
          if (!section) continue;
          const sectionTop = section.getBoundingClientRect().top;
          if (sectionTop <= threshold && sectionTop > bestTop) {
            bestTop = sectionTop;
            bestId = id;
          }
        }
        if (bestTop === -Infinity) bestId = FOR_ARTISTS_SECTION_IDS[FOR_ARTISTS_SECTION_IDS.length - 1];
        const label = SECTION_HASHES[bestId];
        if (label) {
          setActiveSection(label);
          if (typeof window !== "undefined") {
            const currentHash = window.location.hash.slice(1);
            if (currentHash !== bestId) {
              window.history.replaceState(null, "", `${window.location.pathname}#${bestId}`);
            }
          }
        }
        rafId = null;
      });
    };

    const onScroll = () => {
      updateActiveFromScroll();
      if (scrollEndTimer !== null) clearTimeout(scrollEndTimer);
      scrollEndTimer = setTimeout(() => {
        scrollEndTimer = null;
        updateActiveFromScroll(); // sync URL again after scroll stops so it doesn't get stuck
      }, SCROLL_END_MS);
    };

    const main = mainRef.current ?? document.querySelector<HTMLElement>("main.for-artists-main");
    if (main) main.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    updateActiveFromScroll();

    return () => {
      if (main) main.removeEventListener("scroll", onScroll);
      window.removeEventListener("scroll", onScroll);
      if (scrollEndTimer !== null) clearTimeout(scrollEndTimer);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  const scrollToSection = useCallback((hash: string) => {
    scrollSpyRef.current = true;
    requestAnimationFrame(() => {
      const el = document.getElementById(hash);
      if (!el) return;
      const main = mainRef.current ?? document.querySelector<HTMLElement>("main.for-artists-main");
      if (main && main.scrollHeight > main.clientHeight) {
        const scrollPadding = 112; // match scroll-mt-28
        const delta = el.getBoundingClientRect().top - main.getBoundingClientRect().top - scrollPadding;
        const targetScrollTop = main.scrollTop + delta;
        animateScroll(main, Math.max(0, targetScrollTop), 700);
      } else {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      setTimeout(() => { scrollSpyRef.current = false; }, 800);
    });
  }, []);

  const displayName = user?.display_name || user?.username?.split("@")[0] || "Artist";

  return (
    <div className="text-white relative flex flex-col" style={{ background: "var(--bg, #060910)", minHeight: "100dvh" }}>
      <div className="relative z-30 shrink-0">
        <Nav />
      </div>

      <div className="relative z-10 flex overflow-hidden" style={{ height: "calc(100dvh - 80px)" }}>
        <ArtistSidebar displayName={displayName} active={activeSection} onSelect={setSection} onScrollTo={scrollToSection} />

        <main ref={mainRef} className="flex-1 min-w-0 px-4 sm:px-6 md:px-10 overflow-y-auto for-artists-main" style={{ maxWidth: 1200, margin: "0 auto", paddingTop: "2.5rem", paddingBottom: "8rem" }}>
          <div className={`flex flex-col ${SECTION_GAP}`}>
            {/* Dashboard */}
            <section id="dashboard" className="scroll-mt-28">
              <div className={`flex flex-col ${SECTION_GAP}`}>
                <Section>
                  <div>
                    <h1 className="text-2xl font-bold mb-2">
                      Welcome, <span style={{ color: "var(--accent, #8b5cf6)" }}>{displayName}</span>
                    </h1>
                    <p className="text-sm" style={{ color: "var(--text-dim, rgba(255,255,255,0.4))" }}>
                      Track performance, manage releases, and grow your audience.
                    </p>
                  </div>
                </Section>

                <Section>
                {/* Stat cards */}
          <div className="flex flex-wrap gap-4">
            {makeDashStats(dashStats).map((s) => (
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
          </Section>

          <Section>
          {/* Two-column layout */}
          <div className="grid grid-cols-12 gap-8 pt-4 for-artists-main-grid">
            {/* LEFT */}
            <div className="col-span-12 xl:col-span-8 flex flex-col gap-8">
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
                    {dashInvites.filter((inv: any) => inv.status === "pending" && inv.to_user_id === user?.id).length > 0 ? (
                      dashInvites.filter((inv: any) => inv.status === "pending" && inv.to_user_id === user?.id).slice(0, 3).map((inv: any) => (
                        <div key={inv.id} className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
                          <div className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold" style={{ background: "rgba(139,92,246,0.15)", color: "var(--accent, #8b5cf6)" }}>
                            {(inv.from_display_name || "?")[0].toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium" style={{ color: "rgba(255,255,255,0.6)" }}>{inv.from_display_name}</p>
                            <p className="text-[11px]" style={{ color: "rgba(255,255,255,0.3)" }}>{inv.message || "Collab invite"}</p>
                          </div>
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full ml-auto" style={{ background: "rgba(234,179,8,0.15)", color: "#eab308" }}>pending</span>
                        </div>
                      ))
                    ) : (
                      [0, 1, 2].map((i) => (
                        <div key={i} className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
                          <div className="w-7 h-7 rounded-full shrink-0" style={{ background: "rgba(139,92,246,0.15)" }} />
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium" style={{ color: "rgba(255,255,255,0.6)" }}>No invites yet</p>
                            <p className="text-[11px]" style={{ color: "rgba(255,255,255,0.3)" }}>0% listener overlap</p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT - insights */}
            <div className="col-span-12 xl:col-span-4 flex flex-col gap-8 for-artists-sidebar">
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
          </Section>
              </div>
            </section>

            {/* My Music */}
            <section id="my-music" className="scroll-mt-28">
              <MyMusicView user={user} />
            </section>

            {/* Audience */}
            <section id="audience" className="scroll-mt-28">
              <AudienceView />
            </section>

            {/* Collabs */}
            <section id="collabs" className="scroll-mt-28">
              <CollabsView user={user} />
            </section>

            {/* Royalties */}
            <section id="royalties" className="scroll-mt-28">
              <RoyaltiesView />
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
