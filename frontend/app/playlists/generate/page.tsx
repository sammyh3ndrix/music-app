"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
import { playTrackGlobal } from "@/components/PlayableTrack";
import { useRouter } from "next/navigation";

const MOODS = [
  "chill", "hype", "sad", "happy", "dark", "energetic",
  "romantic", "aggressive", "dreamy", "nostalgic", "party",
  "focus", "workout", "late night", "melancholic",
];

const GENRES = [
  "hip hop", "r&b", "pop", "rock", "jazz", "soul", "electronic",
  "house", "indie", "alternative", "country", "metal", "punk",
  "lo-fi", "ambient", "classical", "blues", "latin", "afrobeats",
  "trap", "drill", "funk", "disco", "reggae",
];

const ERAS = ["2020s", "2010s", "2000s", "90s", "80s", "70s"];

export default function PlaylistGeneratorPage() {
  const router = useRouter();
  const [mood, setMood] = useState<string | null>(null);
  const [genre, setGenre] = useState<string | null>(null);
  const [era, setEra] = useState<string | null>(null);
  const [seedArtist, setSeedArtist] = useState("");
  const [trackCount, setTrackCount] = useState(20);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");

  const canGenerate = mood || genre || era || seedArtist.trim();

  const generate = async () => {
    if (!canGenerate) return;
    setLoading(true);
    setResult(null);
    setError("");
    try {
      const data = await api.generatePlaylist({
        mood: mood || undefined,
        genre: genre || undefined,
        era: era || undefined,
        seed_artists: seedArtist.trim() ? [seedArtist.trim()] : undefined,
        track_count: trackCount,
      });
      setResult(data);
    } catch (err: any) {
      setError(err?.message || "Failed to generate playlist");
    } finally {
      setLoading(false);
    }
  };

  const saveToSpotify = async () => {
    if (!result?.tracks?.length) return;
    try {
      const uris = result.tracks.map((t: any) => `spotify:track:${t.spotify_id}`).filter(Boolean);
      await api.createSpotifyPlaylist(result.name, result.description || "", uris);
      setError("");
      alert("Playlist saved to Spotify!");
    } catch {
      setError("Failed to save to Spotify");
    }
  };

  const Chip = ({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) => (
    <button
      onClick={onClick}
      className="px-4 py-2 rounded-xl text-xs font-semibold transition-all duration-200"
      style={{
        background: selected ? "rgba(168,85,247,0.2)" : "rgba(255,255,255,0.03)",
        border: selected ? "1px solid rgba(168,85,247,0.5)" : "1px solid var(--card-border)",
        color: selected ? "white" : "var(--text-dim)",
      }}
    >
      {label}
    </button>
  );

  return (
    <div className="min-h-screen" style={{ background: "var(--bg)" }}>
      <Nav />
      <div className="max-w-3xl mx-auto px-6 py-10">
        <div className="text-center mb-10">
          <h1 className="text-3xl font-bold mb-2">Playlist Generator</h1>
          <p className="text-sm" style={{ color: "var(--text-dim)" }}>Build a playlist from mood, genre, era, or artist</p>
        </div>

        {!result && (
          <div className="space-y-8 animate-fade-up">
            {/* Mood */}
            <div>
              <label className="text-xs font-bold uppercase tracking-widest mb-3 block" style={{ color: "var(--text-dim)" }}>Mood</label>
              <div className="flex flex-wrap gap-2">
                {MOODS.map(m => (
                  <Chip key={m} label={m} selected={mood === m} onClick={() => setMood(mood === m ? null : m)} />
                ))}
              </div>
            </div>

            {/* Genre */}
            <div>
              <label className="text-xs font-bold uppercase tracking-widest mb-3 block" style={{ color: "var(--text-dim)" }}>Genre</label>
              <div className="flex flex-wrap gap-2">
                {GENRES.map(g => (
                  <Chip key={g} label={g} selected={genre === g} onClick={() => setGenre(genre === g ? null : g)} />
                ))}
              </div>
            </div>

            {/* Era */}
            <div>
              <label className="text-xs font-bold uppercase tracking-widest mb-3 block" style={{ color: "var(--text-dim)" }}>Era</label>
              <div className="flex flex-wrap gap-2">
                {ERAS.map(e => (
                  <Chip key={e} label={e} selected={era === e} onClick={() => setEra(era === e ? null : e)} />
                ))}
              </div>
            </div>

            {/* Seed artist */}
            <div>
              <label className="text-xs font-bold uppercase tracking-widest mb-3 block" style={{ color: "var(--text-dim)" }}>Seed Artist (optional)</label>
              <input
                type="text"
                value={seedArtist}
                onChange={e => setSeedArtist(e.target.value)}
                placeholder="e.g. Drake, SZA, Frank Ocean..."
                className="w-full px-5 py-3 rounded-xl text-sm focus:outline-none"
                style={{ background: "rgba(18,18,22,0.95)", border: "1px solid var(--card-border)", color: "var(--fg)" }}
              />
            </div>

            {/* Track count */}
            <div className="flex items-center gap-4">
              <label className="text-xs font-bold uppercase tracking-widest" style={{ color: "var(--text-dim)" }}>Tracks</label>
              <input
                type="range" min={5} max={50} value={trackCount}
                onChange={e => setTrackCount(Number(e.target.value))}
                className="flex-1 accent-purple-500"
              />
              <span className="text-sm font-mono font-bold w-8 text-right">{trackCount}</span>
            </div>

            {error && <p className="text-xs text-center" style={{ color: "#ef4444" }}>{error}</p>}

            <div className="text-center pt-2">
              <button
                onClick={generate}
                disabled={!canGenerate || loading}
                className="px-10 py-3 rounded-xl text-sm font-bold transition-all duration-300"
                style={{
                  background: canGenerate ? "linear-gradient(135deg, #a855f7, #7c3aed)" : "rgba(255,255,255,0.05)",
                  color: canGenerate ? "white" : "var(--text-dim)",
                  opacity: canGenerate ? 1 : 0.5,
                  boxShadow: canGenerate ? "0 0 20px rgba(168,85,247,0.25)" : "none",
                }}
              >
                {loading ? "Generating..." : "Generate Playlist"}
              </button>
            </div>
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="text-center py-16 animate-pulse">
            <div className="w-10 h-10 mx-auto border-2 border-purple-500 border-t-transparent rounded-full animate-spin mb-4" />
            <p className="text-sm" style={{ color: "var(--text-dim)" }}>Building your playlist...</p>
          </div>
        )}

        {/* Results */}
        {result && !loading && (
          <div className="animate-fade-up space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">{result.name}</h2>
                <p className="text-xs" style={{ color: "var(--text-dim)" }}>
                  {result.track_count} tracks · {result.duration_minutes} min
                </p>
              </div>
              <div className="flex gap-2">
                <button onClick={saveToSpotify} className="px-4 py-2 rounded-xl text-xs font-bold transition hover:scale-105"
                  style={{ background: "rgba(30,215,96,0.15)", border: "1px solid rgba(30,215,96,0.4)", color: "#1ed760" }}>
                  Save to Spotify
                </button>
                <button onClick={() => setResult(null)} className="px-4 py-2 rounded-xl text-xs font-semibold transition hover:bg-white/10"
                  style={{ border: "1px solid var(--card-border)", color: "var(--text-dim)" }}>
                  New Playlist
                </button>
              </div>
            </div>

            {error && <p className="text-xs" style={{ color: "#ef4444" }}>{error}</p>}

            <div className="space-y-1">
              {(result.tracks || []).map((t: any, i: number) => (
                <div
                  key={`${t.spotify_id}-${i}`}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl transition hover:bg-white/[0.04] cursor-pointer group"
                  style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.04)" }}
                  onClick={() => t.preview_url && playTrackGlobal?.({ id: t.spotify_id, title: t.title, artist: t.artist, artwork: t.artwork, preview_url: t.preview_url })}
                >
                  <span className="text-xs font-bold w-6 text-center" style={{ color: "rgba(255,255,255,0.3)" }}>{i + 1}</span>
                  {t.artwork && <img src={t.artwork} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" />}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate group-hover:text-purple-300">{t.title}</p>
                    <p className="text-[11px] truncate" style={{ color: "var(--text-dim)" }}>{t.artist}</p>
                  </div>
                  {t.popularity != null && (
                    <span className="text-[10px] font-mono" style={{ color: "var(--text-dim)" }}>{t.popularity}</span>
                  )}
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="rgba(168,85,247,0.5)" className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                    <polygon points="8,5 19,12 8,19"/>
                  </svg>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
