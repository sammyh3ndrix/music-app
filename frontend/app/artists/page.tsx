"use client";

import { useEffect, useState, useRef } from "react";
import { playTrackGlobal } from "@/components/PlayableTrack";
import { api } from "@/lib/api";
import { useRouter } from "next/navigation";
import Nav from "@/components/Nav";

// ─── Types ───
interface TrackData {
  id: number;
  title: string;
  artist: string;
  genre: string | null;
  release_date: string | null;
  duration_sec: number | null;
  features: Record<string, any> | null;
  mood: string | null;
  has_808: boolean | null;
  sentiment: string | null;
  play_count: number;
  like_count: number;
  engagement_score: number;
  status: string;
  created_at: string;
}

interface SoundIdentity {
  has_data: boolean;
  message?: string;
  track_count?: number;
  total_plays?: number;
  total_likes?: number;
  total_duration_min?: number;
  avg_bpm?: number;
  bpm_range?: [number, number];
  dominant_key?: string;
  key_distribution?: Record<string, number>;
  avg_energy?: number;
  avg_brightness?: number;
  dominant_mood?: string;
  mood_distribution?: Record<string, number>;
  dominant_sentiment?: string;
  dominant_genre?: string;
  genre_distribution?: Record<string, number>;
  eight_o_eight_usage?: string;
  top_track?: { id: number; title: string; plays: number; likes: number };
}

interface Performance {
  has_data: boolean;
  total_tracks?: number;
  total_plays?: number;
  total_likes?: number;
  avg_engagement?: number;
  top_tracks?: { id: number; title: string; plays: number; likes: number; engagement: number }[];
}

// ─── Sub-tabs ───
type Tab = "tracks" | "upload" | "albums" | "identity" | "performance" | "detail";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "tracks", label: "My Tracks", icon: "🎵" },
  { id: "upload", label: "Upload", icon: "⬆" },
  { id: "albums", label: "Albums", icon: "💿" },
  { id: "identity", label: "Sound Identity", icon: "🧬" },
  { id: "performance", label: "Performance", icon: "📊" },
];

const GENRE_OPTIONS = [
  "Hip-Hop", "R&B", "Pop", "Rock", "Electronic", "Jazz", "Country",
  "Latin", "Indie", "Alternative", "Soul", "Reggae", "Classical", "Metal", "Other",
];

// ─── Helpers ───
function formatDuration(sec: number | null) {
  if (!sec) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    done: "rgba(34,197,94,0.2)",
    analyzing: "rgba(168,85,247,0.2)",
    pending: "rgba(234,179,8,0.2)",
    error: "rgba(239,68,68,0.2)",
  };
  const textColors: Record<string, string> = {
    done: "#22c55e",
    analyzing: "#a855f7",
    pending: "#eab308",
    error: "#ef4444",
  };
  return (
    <span style={{
      background: colors[status] || "rgba(100,100,100,0.2)",
      color: textColors[status] || "#888",
      padding: "4px 12px",
      borderRadius: "20px",
      fontSize: "12px",
      fontWeight: 600,
      textTransform: "uppercase",
      letterSpacing: "0.5px",
    }}>
      {status}
    </span>
  );
}

function StatCard({ label, value, sub, accent }: { label: string; value: string | number; sub?: string; accent?: boolean }) {
  return (
    <div style={{
      background: "var(--card-bg)",
      border: "1px solid var(--card-border)",
      borderRadius: "16px",
      padding: "24px",
      flex: 1,
      minWidth: "180px",
    }}>
      <div style={{ fontSize: "13px", color: "var(--text-dim)", marginBottom: "8px", textTransform: "uppercase", letterSpacing: "1px" }}>{label}</div>
      <div style={{ fontSize: "32px", fontWeight: 700, color: accent ? "var(--accent)" : "white" }}>{value}</div>
      {sub && <div style={{ fontSize: "13px", color: "var(--text-dim)", marginTop: "4px" }}>{sub}</div>}
    </div>
  );
}

function MiniBar({ label, value, max }: { label: string; value: number; max: number }) {
  const pct = max > 0 ? (value / max) * 100 : 0;
  return (
    <div style={{ marginBottom: "10px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", marginBottom: "4px" }}>
        <span style={{ color: "var(--text-mid)" }}>{label}</span>
        <span style={{ color: "var(--text-dim)" }}>{value}</span>
      </div>
      <div style={{ height: "6px", background: "rgba(255,255,255,0.06)", borderRadius: "3px", overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${pct}%`, background: "var(--accent)", borderRadius: "3px", transition: "width 0.6s ease" }} />
      </div>
    </div>
  );
}

// ─── Main Component ───
export default function ArtistStudio() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [tab, setTab] = useState<Tab>("tracks");
  const [tracks, setTracks] = useState<TrackData[]>([]);
  const [identity, setIdentity] = useState<SoundIdentity | null>(null);
  const [performance, setPerformance] = useState<Performance | null>(null);
  const [selectedTrack, setSelectedTrack] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  // Upload form state
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadGenre, setUploadGenre] = useState("");
  const [uploadDate, setUploadDate] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadArtwork, setUploadArtwork] = useState("");

  const [albumTitle, setAlbumTitle] = useState("");
  const [albumArtwork, setAlbumArtwork] = useState("");
  const [albumTracksText, setAlbumTracksText] = useState(`Track One|https://\nTrack Two|https://`);
  const [albumMsg, setAlbumMsg] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const me = await api.getMe();
        setUser(me);
        const t = await api.artistTracks();
        setTracks(t);
      } catch {
        router.push("/login");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const loadIdentity = async () => {
    try {
      const data = await api.artistSoundIdentity();
      setIdentity(data);
    } catch { }
  };

  const loadPerformance = async () => {
    try {
      const data = await api.artistPerformance();
      setPerformance(data);
    } catch { }
  };

  const loadTrackDetail = async (id: number) => {
    try {
      const data = await api.artistTrackDetail(id);
      setSelectedTrack(data);
      setTab("detail");
    } catch { }
  };

  useEffect(() => {
    if (tab === "identity") loadIdentity();
    if (tab === "performance") loadPerformance();
  }, [tab]);

  const handleUpload = async () => {
    if (!uploadFile || !user) return;
    setUploading(true);
    setUploadMsg("");
    try {
      await api.uploadTrack(uploadFile, {
        title: uploadTitle || undefined,
        artist: user.username,
        genre: uploadGenre || undefined,
        release_date: uploadDate || undefined,
        artwork_url: uploadArtwork || undefined,
        user_id: user.id,
      });
      setUploadMsg("Track uploaded & analyzed successfully!");
      setUploadTitle("");
      setUploadGenre("");
      setUploadDate("");
      setUploadArtwork("");
      setUploadFile(null);
      if (fileRef.current) fileRef.current.value = "";
      // Refresh tracks
      const t = await api.artistTracks();
      setTracks(t);
    } catch (e: any) {
      setUploadMsg(`Error: ${e.message}`);
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", background: "var(--bg)" }}>
        <Nav />
        <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "60vh" }}>
          <div className="loading-spinner" />
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--bg)" }}>
      <Nav />

      {/* Header */}
      <div style={{ padding: "48px 60px 0" }}>
        <div style={{ marginBottom: "8px" }}>
          <span style={{ fontSize: "13px", color: "var(--accent)", textTransform: "uppercase", letterSpacing: "2px", fontWeight: 600 }}>Artist Studio</span>
        </div>
        <h1 style={{ fontSize: "36px", fontWeight: 700, margin: 0, color: "white" }}>
          Welcome, {user?.username}
        </h1>
        <p style={{ color: "var(--text-dim)", fontSize: "16px", marginTop: "8px" }}>
          Your professional control center. Upload, analyze, and understand your sound.
        </p>
      </div>

      {/* Sub-nav */}
      <div style={{
        display: "flex",
        gap: "4px",
        padding: "24px 60px 0",
        borderBottom: "1px solid var(--card-border)",
      }}>
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            style={{
              padding: "12px 24px",
              fontSize: "14px",
              fontWeight: 600,
              color: tab === t.id ? "white" : "var(--text-dim)",
              background: tab === t.id ? "rgba(168,85,247,0.12)" : "transparent",
              border: "none",
              borderBottom: tab === t.id ? "2px solid var(--accent)" : "2px solid transparent",
              cursor: "pointer",
              transition: "all 0.2s",
              borderRadius: "8px 8px 0 0",
            }}
          >
            {t.icon} {t.label}
          </button>
        ))}
        {selectedTrack && (
          <button
            onClick={() => setTab("detail")}
            style={{
              padding: "12px 24px",
              fontSize: "14px",
              fontWeight: 600,
              color: tab === "detail" ? "white" : "var(--text-dim)",
              background: tab === "detail" ? "rgba(168,85,247,0.12)" : "transparent",
              border: "none",
              borderBottom: tab === "detail" ? "2px solid var(--accent)" : "2px solid transparent",
              cursor: "pointer",
              borderRadius: "8px 8px 0 0",
            }}
          >
            🔍 {selectedTrack.title}
          </button>
        )}
      </div>

      {/* Content */}
      <div style={{ padding: "32px 60px 80px" }}>

        {/* ═══ MY TRACKS ═══ */}
        {tab === "tracks" && (
          <div>
            {tracks.length === 0 ? (
              <div style={{
                textAlign: "center",
                padding: "80px 20px",
                color: "var(--text-dim)",
              }}>
                <div style={{ fontSize: "48px", marginBottom: "16px" }}>🎤</div>
                <h3 style={{ color: "white", marginBottom: "8px" }}>No tracks yet</h3>
                <p>Upload your first track to start building your Sound Identity.</p>
                <button
                  onClick={() => setTab("upload")}
                  style={{
                    marginTop: "24px",
                    padding: "14px 32px",
                    background: "var(--accent)",
                    color: "white",
                    border: "none",
                    borderRadius: "12px",
                    fontSize: "15px",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Upload Track
                </button>
              </div>
            ) : (
              <div style={{
                background: "var(--card-bg)",
                border: "1px solid var(--card-border)",
                borderRadius: "16px",
                overflow: "hidden",
              }}>
                {/* Table header */}
                <div style={{
                  display: "grid",
                  gridTemplateColumns: "2fr 1fr 80px 80px 80px 100px 90px",
                  padding: "14px 24px",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "var(--text-dim)",
                  textTransform: "uppercase",
                  letterSpacing: "1px",
                  borderBottom: "1px solid var(--card-border)",
                }}>
                  <span>Title</span>
                  <span>Genre</span>
                  <span>BPM</span>
                  <span>Key</span>
                  <span>Mood</span>
                  <span>Duration</span>
                  <span>Status</span>
                </div>

                {tracks.map((t, i) => (
                  <div
                    key={t.id}
                    onClick={() => loadTrackDetail(t.id)}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "2fr 1fr 80px 80px 80px 100px 90px",
                      padding: "16px 24px",
                      cursor: "pointer",
                      transition: "background 0.15s",
                      borderBottom: i < tracks.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none",
                      alignItems: "center",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(168,85,247,0.06)")}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                  >
                    <div>
                      <div style={{ fontWeight: 600, color: "white", fontSize: "15px" }}>{t.title}</div>
                      <div style={{ fontSize: "12px", color: "var(--text-dim)", marginTop: "2px" }}>{t.artist}</div>
                    </div>
                    <span style={{ color: "var(--text-mid)", fontSize: "14px" }}>{t.genre || "—"}</span>
                    <span style={{ color: "var(--text-mid)", fontSize: "14px" }}>{t.features?.bpm || "—"}</span>
                    <span style={{ color: "var(--text-mid)", fontSize: "14px" }}>{t.features?.key || "—"}</span>
                    <span style={{ color: "var(--text-mid)", fontSize: "14px" }}>{t.mood || "—"}</span>
                    <span style={{ color: "var(--text-mid)", fontSize: "14px" }}>{formatDuration(t.duration_sec)}</span>
                    <StatusBadge status={t.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ═══ UPLOAD ═══ */}
        {tab === "upload" && (
          <div style={{ maxWidth: "640px" }}>
            <div style={{
              background: "var(--card-bg)",
              border: "1px solid var(--card-border)",
              borderRadius: "16px",
              padding: "40px",
            }}>
              <h2 style={{ fontSize: "22px", fontWeight: 700, color: "white", marginBottom: "8px", marginTop: 0 }}>Upload a Track</h2>
              <p style={{ color: "var(--text-dim)", fontSize: "14px", marginBottom: "32px" }}>
                Supported: MP3, WAV, FLAC, OGG. Analysis runs automatically after upload.
              </p>

              {/* File drop zone */}
              <div
                onClick={() => fileRef.current?.click()}
                style={{
                  border: "2px dashed rgba(168,85,247,0.3)",
                  borderRadius: "12px",
                  padding: "40px",
                  textAlign: "center",
                  cursor: "pointer",
                  marginBottom: "24px",
                  transition: "border-color 0.2s",
                  background: uploadFile ? "rgba(168,85,247,0.05)" : "transparent",
                }}
              >
                <input
                  ref={fileRef}
                  type="file"
                  accept=".mp3,.wav,.flac,.ogg,audio/*"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setUploadFile(f);
                      if (!uploadTitle) setUploadTitle(f.name.replace(/\.[^.]+$/, ""));
                    }
                  }}
                />
                {uploadFile ? (
                  <div>
                    <div style={{ fontSize: "24px", marginBottom: "8px" }}>🎵</div>
                    <div style={{ color: "white", fontWeight: 600 }}>{uploadFile.name}</div>
                    <div style={{ color: "var(--text-dim)", fontSize: "13px", marginTop: "4px" }}>
                      {(uploadFile.size / 1024 / 1024).toFixed(1)} MB
                    </div>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: "32px", marginBottom: "8px" }}>📁</div>
                    <div style={{ color: "var(--text-mid)" }}>Click to select audio file</div>
                  </div>
                )}
              </div>

              {/* Metadata fields */}
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "13px", color: "var(--text-dim)", marginBottom: "6px", fontWeight: 600 }}>Track Title</label>
                  <input
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    placeholder="My New Track"
                    style={{
                      width: "100%",
                      padding: "12px 16px",
                      background: "rgba(255,255,255,0.04)",
                      border: "1px solid var(--card-border)",
                      borderRadius: "10px",
                      color: "white",
                      fontSize: "15px",
                      outline: "none",
                    }}
                  />
                </div>

                <div style={{ display: "flex", gap: "16px" }}>
                  <div style={{ flex: 1 }}>
                    <label style={{ display: "block", fontSize: "13px", color: "var(--text-dim)", marginBottom: "6px", fontWeight: 600 }}>Genre</label>
                    <select
                      value={uploadGenre}
                      onChange={(e) => setUploadGenre(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "12px 16px",
                        background: "rgba(255,255,255,0.04)",
                        border: "1px solid var(--card-border)",
                        borderRadius: "10px",
                        color: uploadGenre ? "white" : "var(--text-dim)",
                        fontSize: "15px",
                        outline: "none",
                      }}
                    >
                      <option value="">Select genre</option>
                      {GENRE_OPTIONS.map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </div>

                  <div style={{ flex: 1 }}>
                    <label style={{ display: "block", fontSize: "13px", color: "var(--text-dim)", marginBottom: "6px", fontWeight: 600 }}>Release Date</label>
                    <input
                      type="date"
                      value={uploadDate}
                      onChange={(e) => setUploadDate(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "12px 16px",
                        background: "rgba(255,255,255,0.04)",
                        border: "1px solid var(--card-border)",
                        borderRadius: "10px",
                        color: uploadDate ? "white" : "var(--text-dim)",
                        fontSize: "15px",
                        outline: "none",
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Upload button */}
              <button
                onClick={handleUpload}
                disabled={!uploadFile || uploading}
                style={{
                  marginTop: "28px",
                  width: "100%",
                  padding: "16px",
                  background: !uploadFile || uploading ? "rgba(168,85,247,0.3)" : "var(--accent)",
                  color: "white",
                  border: "none",
                  borderRadius: "12px",
                  fontSize: "16px",
                  fontWeight: 700,
                  cursor: !uploadFile || uploading ? "not-allowed" : "pointer",
                  transition: "all 0.2s",
                }}
              >
                {uploading ? "Uploading & Analyzing..." : "Upload & Analyze"}
              </button>

              {uploadMsg && (
                <div style={{
                  marginTop: "16px",
                  padding: "12px 16px",
                  borderRadius: "10px",
                  fontSize: "14px",
                  background: uploadMsg.startsWith("Error") ? "rgba(239,68,68,0.1)" : "rgba(34,197,94,0.1)",
                  color: uploadMsg.startsWith("Error") ? "#ef4444" : "#22c55e",
                }}>
                  {uploadMsg}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ═══ ALBUMS ═══ */}
        {tab === "albums" && (
          <div style={{ maxWidth: "760px" }}>
            <div style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", borderRadius: "16px", padding: "28px" }}>
              <h2 style={{ fontSize: "22px", fontWeight: 700, color: "white", marginTop: 0, marginBottom: "8px" }}>Create Album</h2>
              <p style={{ color: "var(--text-dim)", fontSize: "14px", marginBottom: "20px" }}>Add album art plus per-track title and artwork URL.</p>

              <input value={albumTitle} onChange={(e) => setAlbumTitle(e.target.value)} placeholder="Album title" style={{ width: "100%", marginBottom: "10px", padding: "12px 14px", background: "rgba(255,255,255,0.04)", border: "1px solid var(--card-border)", borderRadius: "10px", color: "white" }} />
              <input value={albumArtwork} onChange={(e) => setAlbumArtwork(e.target.value)} placeholder="Album artwork URL" style={{ width: "100%", marginBottom: "10px", padding: "12px 14px", background: "rgba(255,255,255,0.04)", border: "1px solid var(--card-border)", borderRadius: "10px", color: "white" }} />
              <textarea value={albumTracksText} onChange={(e) => setAlbumTracksText(e.target.value)} rows={7} style={{ width: "100%", padding: "12px 14px", background: "rgba(255,255,255,0.04)", border: "1px solid var(--card-border)", borderRadius: "10px", color: "white" }} />

              <button onClick={async () => {
                try {
                  const tracks = albumTracksText.split("\n").map((l) => {
                    const [title, artwork_url] = l.split("|").map((x) => x?.trim());
                    return { title: title || "Untitled", artwork_url: artwork_url || "" };
                  }).filter((t) => t.title);
                  await api.createArtistAlbum({ title: albumTitle, artwork_url: albumArtwork || undefined, tracks });
                  setAlbumMsg("Album created successfully");
                } catch (e: any) {
                  setAlbumMsg(`Error: ${e.message}`);
                }
              }} style={{ marginTop: "12px", padding: "12px 20px", background: "var(--accent)", color: "white", border: "none", borderRadius: "10px", fontWeight: 600 }}>Create Album</button>
              {albumMsg && <p style={{ marginTop: "10px", color: "var(--text-mid)", fontSize: "13px" }}>{albumMsg}</p>}
            </div>
          </div>
        )}

        {/* ═══ SOUND IDENTITY ═══ */}
        {tab === "identity" && (
          <div>
            {!identity ? (
              <div style={{ textAlign: "center", padding: "60px", color: "var(--text-dim)" }}>
                <div className="loading-spinner" />
              </div>
            ) : !identity.has_data ? (
              <div style={{ textAlign: "center", padding: "80px 20px", color: "var(--text-dim)" }}>
                <div style={{ fontSize: "48px", marginBottom: "16px" }}>🧬</div>
                <h3 style={{ color: "white" }}>No Sound Identity yet</h3>
                <p>{identity.message}</p>
              </div>
            ) : (
              <div>
                {/* Top stats */}
                <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", marginBottom: "32px" }}>
                  <StatCard label="Tracks Analyzed" value={identity.track_count!} accent />
                  <StatCard label="Avg BPM" value={identity.avg_bpm || "—"} sub={identity.bpm_range ? `Range: ${identity.bpm_range[0]}–${identity.bpm_range[1]}` : undefined} />
                  <StatCard label="Dominant Key" value={identity.dominant_key || "—"} />
                  <StatCard label="Dominant Mood" value={identity.dominant_mood || "—"} />
                  <StatCard label="808 Usage" value={identity.eight_o_eight_usage || "0%"} />
                </div>

                {/* Detail panels */}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px" }}>
                  {/* Mood Distribution */}
                  <div style={{
                    background: "var(--card-bg)",
                    border: "1px solid var(--card-border)",
                    borderRadius: "16px",
                    padding: "28px",
                  }}>
                    <h3 style={{ fontSize: "16px", fontWeight: 700, color: "white", marginTop: 0, marginBottom: "20px" }}>Mood Distribution</h3>
                    {identity.mood_distribution && Object.keys(identity.mood_distribution).length > 0 ? (
                      Object.entries(identity.mood_distribution).map(([mood, count]) => (
                        <MiniBar key={mood} label={mood} value={count} max={identity.track_count!} />
                      ))
                    ) : (
                      <p style={{ color: "var(--text-dim)" }}>No mood data</p>
                    )}
                  </div>

                  {/* Key Distribution */}
                  <div style={{
                    background: "var(--card-bg)",
                    border: "1px solid var(--card-border)",
                    borderRadius: "16px",
                    padding: "28px",
                  }}>
                    <h3 style={{ fontSize: "16px", fontWeight: 700, color: "white", marginTop: 0, marginBottom: "20px" }}>Key Distribution</h3>
                    {identity.key_distribution && Object.keys(identity.key_distribution).length > 0 ? (
                      Object.entries(identity.key_distribution)
                        .sort((a, b) => b[1] - a[1])
                        .map(([key, count]) => (
                          <MiniBar key={key} label={key} value={count} max={identity.track_count!} />
                        ))
                    ) : (
                      <p style={{ color: "var(--text-dim)" }}>No key data</p>
                    )}
                  </div>

                  {/* Genre Distribution */}
                  <div style={{
                    background: "var(--card-bg)",
                    border: "1px solid var(--card-border)",
                    borderRadius: "16px",
                    padding: "28px",
                  }}>
                    <h3 style={{ fontSize: "16px", fontWeight: 700, color: "white", marginTop: 0, marginBottom: "20px" }}>Genre Breakdown</h3>
                    {identity.genre_distribution && Object.keys(identity.genre_distribution).length > 0 ? (
                      Object.entries(identity.genre_distribution)
                        .sort((a, b) => b[1] - a[1])
                        .map(([genre, count]) => (
                          <MiniBar key={genre} label={genre} value={count} max={identity.track_count!} />
                        ))
                    ) : (
                      <p style={{ color: "var(--text-dim)" }}>No genre data</p>
                    )}
                  </div>

                  {/* Sonic Profile */}
                  <div style={{
                    background: "var(--card-bg)",
                    border: "1px solid var(--card-border)",
                    borderRadius: "16px",
                    padding: "28px",
                  }}>
                    <h3 style={{ fontSize: "16px", fontWeight: 700, color: "white", marginTop: 0, marginBottom: "20px" }}>Sonic Profile</h3>
                    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "var(--text-dim)", fontSize: "13px" }}>Sentiment</span>
                        <span style={{ color: "white", fontWeight: 600 }}>{identity.dominant_sentiment || "—"}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "var(--text-dim)", fontSize: "13px" }}>Avg Energy</span>
                        <span style={{ color: "white", fontWeight: 600 }}>{identity.avg_energy ? (identity.avg_energy * 1000).toFixed(1) : "—"}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "var(--text-dim)", fontSize: "13px" }}>Avg Brightness</span>
                        <span style={{ color: "white", fontWeight: 600 }}>{identity.avg_brightness?.toFixed(0) || "—"} Hz</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ color: "var(--text-dim)", fontSize: "13px" }}>Total Duration</span>
                        <span style={{ color: "white", fontWeight: 600 }}>{identity.total_duration_min} min</span>
                      </div>
                      {identity.top_track && (
                        <div style={{ marginTop: "8px", padding: "12px", background: "rgba(168,85,247,0.08)", borderRadius: "10px" }}>
                          <div style={{ fontSize: "12px", color: "var(--accent)", marginBottom: "4px", fontWeight: 600 }}>TOP TRACK</div>
                          <div style={{ color: "white", fontWeight: 600 }}>{identity.top_track.title}</div>
                          <div style={{ fontSize: "12px", color: "var(--text-dim)", marginTop: "2px" }}>{identity.top_track.plays} plays · {identity.top_track.likes} likes</div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ═══ PERFORMANCE ═══ */}
        {tab === "performance" && (
          <div>
            {!performance ? (
              <div style={{ textAlign: "center", padding: "60px" }}><div className="loading-spinner" /></div>
            ) : !performance.has_data ? (
              <div style={{ textAlign: "center", padding: "80px 20px", color: "var(--text-dim)" }}>
                <div style={{ fontSize: "48px", marginBottom: "16px" }}>📊</div>
                <h3 style={{ color: "white" }}>No performance data yet</h3>
                <p>Upload tracks and get listeners to see performance insights.</p>
              </div>
            ) : (
              <div>
                <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", marginBottom: "32px" }}>
                  <StatCard label="Total Tracks" value={performance.total_tracks!} accent />
                  <StatCard label="Total Plays" value={performance.total_plays!} />
                  <StatCard label="Total Likes" value={performance.total_likes!} />
                  <StatCard label="Avg Engagement" value={performance.avg_engagement!} />
                </div>

                {performance.top_tracks && performance.top_tracks.length > 0 && (
                  <div style={{
                    background: "var(--card-bg)",
                    border: "1px solid var(--card-border)",
                    borderRadius: "16px",
                    overflow: "hidden",
                  }}>
                    <div style={{ padding: "20px 24px", borderBottom: "1px solid var(--card-border)" }}>
                      <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "white" }}>Top Performing Tracks</h3>
                    </div>
                    {performance.top_tracks.map((t, i) => (
                      <div key={t.id} style={{
                        display: "grid",
                        gridTemplateColumns: "40px 2fr 100px 100px 120px",
                        padding: "14px 24px",
                        alignItems: "center",
                        borderBottom: i < performance.top_tracks!.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none",
                      }}>
                        <span style={{ color: "var(--accent)", fontWeight: 700, fontSize: "18px" }}>#{i + 1}</span>
                        <span style={{ color: "white", fontWeight: 600 }}>{t.title}</span>
                        <span style={{ color: "var(--text-dim)", fontSize: "14px" }}>{t.plays} plays</span>
                        <span style={{ color: "var(--text-dim)", fontSize: "14px" }}>{t.likes} likes</span>
                        <span style={{ color: "var(--text-dim)", fontSize: "14px" }}>Eng: {t.engagement}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ═══ TRACK DETAIL ═══ */}
        {tab === "detail" && selectedTrack && (
          <div>
            <button
              onClick={() => setTab("tracks")}
              style={{
                background: "none",
                border: "none",
                color: "var(--accent)",
                cursor: "pointer",
                fontSize: "14px",
                marginBottom: "24px",
                padding: 0,
              }}
            >
              ← Back to tracks
            </button>

            <div style={{ display: "flex", gap: "24px", alignItems: "flex-start" }}>
              {/* Left: Track info */}
              <div style={{ flex: 1 }}>
                <div style={{
                  background: "var(--card-bg)",
                  border: "1px solid var(--card-border)",
                  borderRadius: "16px",
                  padding: "32px",
                  marginBottom: "24px",
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div>
                      <h2 style={{ fontSize: "28px", fontWeight: 700, color: "white", margin: "0 0 4px" }}>{selectedTrack.title}</h2>
                      <p style={{ color: "var(--text-dim)", margin: 0 }}>{selectedTrack.artist} {selectedTrack.genre ? `· ${selectedTrack.genre}` : ""}</p>
                    </div>
                    <StatusBadge status={selectedTrack.status} />
                  </div>

                  {selectedTrack.release_date && (
                    <div style={{ marginTop: "12px", fontSize: "13px", color: "var(--text-dim)" }}>
                      Released: {selectedTrack.release_date}
                    </div>
                  )}
                </div>

                {/* Analytics Grid */}
                {selectedTrack.features && (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "12px", marginBottom: "24px" }}>
                    <StatCard label="BPM" value={selectedTrack.features.bpm || "—"} />
                    <StatCard label="Key" value={selectedTrack.features.key || "—"} />
                    <StatCard label="Duration" value={formatDuration(selectedTrack.duration_sec)} />
                    <StatCard label="Mood" value={selectedTrack.mood || "—"} />
                    <StatCard label="Sentiment" value={selectedTrack.sentiment || "—"} />
                    <StatCard label="808 Detected" value={selectedTrack.has_808 ? "Yes" : "No"} accent={selectedTrack.has_808} />
                  </div>
                )}

                {/* Detailed features */}
                {selectedTrack.features && (
                  <div style={{
                    background: "var(--card-bg)",
                    border: "1px solid var(--card-border)",
                    borderRadius: "16px",
                    padding: "28px",
                  }}>
                    <h3 style={{ fontSize: "16px", fontWeight: 700, color: "white", marginTop: 0, marginBottom: "20px" }}>Audio Features</h3>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                      {[
                        ["Energy", (selectedTrack.features.energy * 1000).toFixed(1)],
                        ["Brightness", `${selectedTrack.features.brightness?.toFixed(0)} Hz`],
                        ["Zero Crossing Rate", selectedTrack.features.zero_crossing_rate?.toFixed(4)],
                        ["Sub-Bass Energy", selectedTrack.features.sub_bass_energy?.toFixed(4) || "—"],
                      ].map(([label, val]) => (
                        <div key={label as string} style={{ display: "flex", justifyContent: "space-between", padding: "10px 0", borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
                          <span style={{ color: "var(--text-dim)", fontSize: "14px" }}>{label}</span>
                          <span style={{ color: "white", fontWeight: 600, fontSize: "14px" }}>{val}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Right: Performance sidebar */}
              <div style={{ width: "280px" }}>
                <div style={{
                  background: "var(--card-bg)",
                  border: "1px solid var(--card-border)",
                  borderRadius: "16px",
                  padding: "24px",
                }}>
                  <h3 style={{ fontSize: "14px", fontWeight: 700, color: "var(--text-dim)", margin: "0 0 20px", textTransform: "uppercase", letterSpacing: "1px" }}>Performance</h3>
                  <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
                    <div>
                      <div style={{ fontSize: "13px", color: "var(--text-dim)" }}>Plays</div>
                      <div style={{ fontSize: "28px", fontWeight: 700, color: "white" }}>{selectedTrack.play_count}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: "13px", color: "var(--text-dim)" }}>Likes</div>
                      <div style={{ fontSize: "28px", fontWeight: 700, color: "white" }}>{selectedTrack.like_count}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: "13px", color: "var(--text-dim)" }}>Engagement Score</div>
                      <div style={{ fontSize: "28px", fontWeight: 700, color: "var(--accent)" }}>{selectedTrack.engagement_score}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
