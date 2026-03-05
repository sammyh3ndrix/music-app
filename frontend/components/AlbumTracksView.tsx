"use client";

import { useState, useEffect } from "react";
import { addToQueue } from "@/components/MiniPlayer";

interface AlbumTracksViewProps {
  results: any;
  spotifyResults: any[];
  albumHistory: string[];
  shuffleMode: boolean;
  albumAnalysis: any;
  albumAnalysisLoading: boolean;
  albumTrackMenu: string | null;
  savedTracks: Set<string>;
  isLikedTrack: (t: any) => boolean;
  isLikedAlbum: (a: any) => boolean;
  currentlyPlayingId?: string;
  onBack: (prevQuery: string) => void;
  onPlay: (track: any) => void;
  onAnalyze: (track: any) => void;
  onArtistClick: (artistId: string, artistName?: string) => void;
  onSaveTrack: (trackId: string, meta?: { name?: string; artist?: string; artwork?: string }) => void;
  onToggleLike: (t: any) => void;
  onToggleLikeAlbum: (a: any) => void;
  onToggleShuffle: () => void;
  onAnalyzeAlbum: () => void;
  onSearch: (q: string) => void;
  onPlaylistPicker: (track: any) => void;
  onSetAlbumTrackMenu: (id: string | null) => void;
}

export default function AlbumTracksView({
  results, spotifyResults, albumHistory, shuffleMode,
  albumAnalysis, albumAnalysisLoading, albumTrackMenu,
  savedTracks, isLikedTrack, isLikedAlbum,
  onBack, onPlay, onAnalyze, onArtistClick, onSaveTrack,
  onToggleLike, onToggleLikeAlbum, onToggleShuffle,
  onAnalyzeAlbum, onSearch, onPlaylistPicker, onSetAlbumTrackMenu,
  currentlyPlayingId,
}: AlbumTracksViewProps) {
  const album = results?.album;
  if (!album) return null;

  // Listen for currently playing track from MiniPlayer
  const [nowPlayingId, setNowPlayingId] = useState<string | null>(() => {
    try {
      const saved = localStorage.getItem("mini-player-state");
      if (saved) { const s = JSON.parse(saved); return s?.spotify_id || null; }
    } catch {}
    return null;
  });
  useEffect(() => {
    const handler = () => {
      try {
        const saved = localStorage.getItem("mini-player-state");
        if (saved) { const s = JSON.parse(saved); setNowPlayingId(s?.spotify_id || null); }
      } catch {}
    };
    window.addEventListener("storage", handler);
    // Also listen for custom mini-player events
    const interval = setInterval(handler, 2000);
    return () => { window.removeEventListener("storage", handler); clearInterval(interval); };
  }, []);
  const activeTrackId = currentlyPlayingId || nowPlayingId;

  const trackList = shuffleMode ? [...spotifyResults].sort(() => Math.random() - 0.5) : spotifyResults;

  return (
    <div className="mb-4">
      <style>{`@keyframes eqBounce { from { height: 4px; } to { height: 16px; } }`}</style>
      {/* Back button */}
      {albumHistory.length > 0 && (
        <button onClick={() => onBack(albumHistory[albumHistory.length - 1])}
          className="flex items-center gap-1.5 mb-4 text-sm font-bold transition-all hover:underline"
          style={{ color: "rgba(255,255,255,0.5)" }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="15,18 9,12 15,6"/></svg>
          Back
        </button>
      )}

      {/* Hero: Album art + info with gradient bg */}
      <div className="relative rounded-2xl overflow-hidden mb-5" style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.15) 0%, rgba(12,10,24,0.95) 60%)" }}>
        <div className="flex items-end gap-6 p-6">
          {(album.images?.[0] || spotifyResults?.[0]?.album?.images?.[0]) ? (
            <img src={album.images?.[0]?.url || spotifyResults[0]?.album?.images?.[0]?.url} alt="" className="w-[200px] h-[200px] rounded-xl shadow-2xl shrink-0" style={{ boxShadow: "0 8px 40px rgba(0,0,0,0.5)" }} loading="lazy" />
          ) : (
            <div className="w-[200px] h-[200px] rounded-xl flex items-center justify-center text-5xl shrink-0" style={{ background: "rgba(168,85,247,0.1)" }}>&#127925;</div>
          )}
          <div className="flex-1 min-w-0 pb-1">
            <p className="text-[11px] font-bold tracking-widest mb-1" style={{ color: "rgba(168,85,247,0.7)" }}>ALBUM</p>
            <h1 className="text-4xl font-black leading-tight mb-2 truncate" style={{ letterSpacing: "-0.02em" }}>{album.name}</h1>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold" style={{ color: "rgba(255,255,255,0.9)" }}>
                {album.artists?.map((a: any, idx: number, arr: any[]) => (
                  <span key={a.id || a.name}>
                    <button onClick={(e) => { e.stopPropagation(); onArtistClick(a.id, a.name); }}
                      className="hover:underline underline-offset-2 transition-all"
                      style={{ color: "rgba(255,255,255,0.9)" }}>
                      {a.name}
                    </button>
                    {idx < arr.length - 1 ? ", " : ""}
                  </span>
                ))}
              </span>
              {album.release_date && (
                <span className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>&middot; Released {album.release_date}</span>
              )}
              <span className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>&middot; {spotifyResults.length} songs</span>
              <span className="text-sm" style={{ color: "rgba(255,255,255,0.4)" }}>&middot; {Math.floor(spotifyResults.reduce((a: number, t: any) => a + (t.duration_ms || 0), 0) / 60000)} min</span>
            </div>
          </div>
        </div>
      </div>

      {/* Album Bio */}
      <div className="mb-5 p-4 rounded-xl" style={{ background: "rgba(168,85,247,0.08)", border: "1px solid rgba(168,85,247,0.18)" }}>
        <p className="text-[11px] font-bold uppercase tracking-wider mb-1" style={{ color: "rgba(168,85,247,0.75)" }}>Album Bio</p>
        <p className="text-sm leading-6" style={{ color: "rgba(255,255,255,0.78)" }}>
          {(() => {
            const albumName = album?.name || "This album";
            const artist = album?.artists?.[0]?.name || "the artist";
            const release = album?.release_date || "an important moment in their catalog";
            const mins = Math.floor((spotifyResults || []).reduce((a: number, t: any) => a + (t.duration_ms || 0), 0) / 60000);
            const songs = (spotifyResults || []).length;
            return `${albumName} captures ${artist} around ${release}, blending the sound and influences they were leaning into at that point in their career. Across ${songs} tracks and about ${mins} minutes, the record balances statement songs with deeper cuts, so it works as both a mood piece and a snapshot of that era.`;
          })()}
        </p>
      </div>

      {/* Action buttons row */}
      <div className="flex items-center gap-3 mb-5">
        <button onClick={() => { const tracks = shuffleMode ? [...spotifyResults].sort(() => Math.random() - 0.5) : spotifyResults; if (tracks[0]) onPlay({ id: tracks[0].id, title: tracks[0].name, artist: tracks[0].artists?.map((a: any) => a.name).join(", "), artwork: tracks[0].album?.images?.[0]?.url, preview_url: tracks[0].preview_url }); }}
          className="w-14 h-14 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95"
          style={{ background: "linear-gradient(135deg, #a855f7, #7c3aed)", boxShadow: "0 4px 20px rgba(168,85,247,0.3)" }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="white"><polygon points="8,5 19,12 8,19"/></svg>
        </button>
        <button onClick={onToggleShuffle}
          className="w-10 h-10 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95"
          style={{ background: shuffleMode ? "rgba(168,85,247,0.2)" : "transparent", color: shuffleMode ? "#a855f7" : "rgba(255,255,255,0.5)" }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="16,3 21,3 21,8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21,16 21,21 16,21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>
        </button>
        <button onClick={() => onToggleLikeAlbum({
            id: album?.id,
            name: album?.name,
            artist: album?.artists?.map((x: any) => x.name).join(", "),
            artwork: album?.images?.[0]?.url || spotifyResults?.[0]?.album?.images?.[0]?.url,
          })}
          className="w-10 h-10 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95"
          style={{ color: isLikedAlbum({ id: album?.id, name: album?.name }) ? "#f472b6" : "rgba(255,255,255,0.5)" }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill={isLikedAlbum({ id: album?.id, name: album?.name }) ? "#f472b6" : "none"} stroke="currentColor" strokeWidth="2"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
        </button>
        <button onClick={onAnalyzeAlbum}
          className="px-3 h-10 rounded-full flex items-center justify-center gap-1.5 transition-all hover:scale-105 active:scale-95"
          style={{ color: "rgba(255,255,255,0.86)", border: "1px solid rgba(168,85,247,0.3)", background: "rgba(168,85,247,0.12)" }} title="AI Analyze Album">
          <span style={{ fontSize: "16px" }}>&#129504;</span>
          <span className="text-xs font-bold">{albumAnalysisLoading ? "Analyzing..." : "Analyze Album"}</span>
        </button>
      </div>

      {/* Inline album analysis */}
      {(albumAnalysisLoading || albumAnalysis) && (
        <div className="mb-5 p-4 rounded-xl" style={{ background: "rgba(99,102,241,0.08)", border: "1px solid rgba(99,102,241,0.2)" }}>
          <div className="flex items-center justify-between mb-2">
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: "rgba(129,140,248,0.9)" }}>Album Analysis</p>
            {albumAnalysis?.confidence ? <span className="text-xs font-bold" style={{ color: "rgba(255,255,255,0.65)" }}>{albumAnalysis.confidence}%</span> : null}
          </div>
          <p className="text-sm leading-6" style={{ color: "rgba(255,255,255,0.82)" }}>
            {albumAnalysisLoading ? "Analyzing this album's cohesion, energy arc, and standout records..." : (albumAnalysis?.answer || "No analysis yet.")}
          </p>
          {!albumAnalysisLoading && albumAnalysis?.topTracks?.length > 0 && (
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
              {albumAnalysis.topTracks.slice(0, 3).map((t: any, idx: number) => (
                <button key={`${t.name}-${idx}`} onClick={() => onAnalyze({ title: t.name, artist: t.artist, id: t.spotify_id || t.id, artwork: t.image || t.artwork, preview_url: t.preview_url })} className="text-left p-2 rounded-lg transition-all hover:brightness-110" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}>
                  <div className="text-xs font-bold truncate">{t.name}</div>
                  <div className="text-[10px] truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{t.artist}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Column headers */}
      <div className="flex items-center gap-4 px-4 pb-2 mb-1" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        <span className="w-8 text-right text-xs font-bold" style={{ color: "rgba(255,255,255,0.35)" }}>#</span>
        <span className="flex-1 text-xs font-bold ml-14" style={{ color: "rgba(255,255,255,0.35)" }}>Title</span>
        <span className="w-[200px] text-xs font-bold hidden sm:block" style={{ color: "rgba(255,255,255,0.35)" }}>Artist</span>
        <span className="w-8 flex items-center justify-center" style={{ color: "rgba(255,255,255,0.35)" }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg>
        </span>
      </div>

      {/* Track list */}
      <div className="space-y-0" onClick={() => albumTrackMenu && onSetAlbumTrackMenu(null)}>
        {trackList.map((track: any, i: number) => {
          const isPlaying = activeTrackId && track.id === activeTrackId;
          return (
          <div key={track.id || i}
            className="flex items-center gap-4 px-4 py-3 rounded-lg group cursor-pointer transition-all hover:bg-white/[0.04]"
            style={isPlaying ? { background: "rgba(168,85,247,0.12)", borderLeft: "3px solid #a855f7" } : {}}
            onClick={() => onPlay({ id: track.id, spotify_id: track.id, title: track.name, name: track.name, artist: track.artists?.map((a: any) => a.name).join(", ") || "", artwork: track.album?.images?.[0]?.url || album?.images?.[0]?.url, preview_url: track.preview_url, album: { name: album?.name, id: album?.id, images: album?.images } })}>
            <div className="w-8 text-right shrink-0">
              {isPlaying ? (
                <div className="flex items-center justify-end gap-[2px]" style={{ height: 18 }}>
                  <span className="inline-block w-[3px] rounded-full bg-purple-400" style={{ height: 10, animation: "eqBounce 0.4s ease infinite alternate" }} />
                  <span className="inline-block w-[3px] rounded-full bg-purple-400" style={{ height: 16, animation: "eqBounce 0.4s ease 0.1s infinite alternate" }} />
                  <span className="inline-block w-[3px] rounded-full bg-purple-400" style={{ height: 8, animation: "eqBounce 0.4s ease 0.2s infinite alternate" }} />
                </div>
              ) : (
                <>
                  <span className="text-base font-mono font-bold group-hover:hidden" style={{ color: "rgba(255,255,255,0.4)" }}>{i + 1}</span>
                  <svg className="hidden group-hover:block ml-auto" width="18" height="18" viewBox="0 0 24 24" fill="#a855f7"><polygon points="6,3 20,12 6,21"/></svg>
                </>
              )}
            </div>
            {(track.album?.images?.[0]?.url || album?.images?.[0]?.url || spotifyResults?.[0]?.album?.images?.[0]?.url) && (
              <img src={track.album?.images?.[0]?.url || album?.images?.[0]?.url || spotifyResults[0]?.album?.images?.[0]?.url} alt="" className="w-11 h-11 rounded-lg shrink-0" loading="lazy" />
            )}
            <div className="flex-1 min-w-0">
              <p className="text-base font-bold truncate leading-tight">{track.name}</p>
              <div className="flex items-center gap-1.5 mt-0.5">
                {track.explicit && <span className="inline-block px-1 py-0 rounded text-[8px] font-black" style={{ background: "rgba(255,255,255,0.15)", color: "rgba(255,255,255,0.6)", lineHeight: "14px" }}>E</span>}
                <p className="text-sm truncate sm:hidden" style={{ color: "rgba(255,255,255,0.4)" }}>
                  {track.artists?.map((a: any, idx: number, arr: any[]) => (
                    <span key={a.id || a.name}>
                      <button onClick={(e) => { e.stopPropagation(); onArtistClick(a.id, a.name); }}
                        className="hover:underline underline-offset-2 transition-all"
                        style={{ color: "rgba(255,255,255,0.4)" }}>
                        {a.name}
                      </button>
                      {idx < arr.length - 1 ? ", " : ""}
                    </span>
                  ))}
                </p>
              </div>
            </div>
            <div className="w-[200px] hidden sm:block min-w-0">
              <p className="text-sm truncate" style={{ color: "rgba(255,255,255,0.45)" }}>
                {track.artists?.map((a: any, idx: number, arr: any[]) => (
                  <span key={a.id || a.name}>
                    <button onClick={(e) => { e.stopPropagation(); onArtistClick(a.id, a.name); }}
                      className="hover:underline underline-offset-2 transition-all"
                      style={{ color: "rgba(255,255,255,0.45)" }}>
                      {a.name}
                    </button>
                    {idx < arr.length - 1 ? ", " : ""}
                  </span>
                ))}
              </p>
            </div>
            <button onClick={(e) => { e.stopPropagation(); onPlay({ id: track.id, spotify_id: track.id, title: track.name, name: track.name, artist: track.artists?.map((a: any) => a.name).join(", ") || "", artwork: track.album?.images?.[0]?.url, preview_url: track.preview_url }); onAnalyze({ id: track.id, title: track.name, artist: track.artists?.map((a: any) => a.name).join(", ") || "", artwork: track.album?.images?.[0]?.url, preview_url: track.preview_url }); }}
              className="px-2 py-1 rounded-md text-[10px] font-bold opacity-0 group-hover:opacity-100 transition-all"
              style={{ background: "rgba(59,130,246,0.12)", color: "#60a5fa", border: "1px solid rgba(59,130,246,0.25)" }}>
              Analyze
            </button>
            <button onClick={(e) => { e.stopPropagation(); onToggleLike({ id: track.id, title: track.name, artist: track.artists?.map((a: any) => a.name).join(", ") || "", artwork: track.album?.images?.[0]?.url }); }}
              className="w-8 h-8 rounded-full flex items-center justify-center transition-all hover:scale-110 active:scale-90"
              style={{ color: isLikedTrack({ id: track.id }) ? "#f472b6" : "rgba(255,255,255,0.3)" }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill={isLikedTrack({ id: track.id }) ? "#f472b6" : "none"} stroke="currentColor" strokeWidth="2">
                <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
              </svg>
            </button>
            <span className="w-14 text-right text-sm font-mono shrink-0" style={{ color: "rgba(255,255,255,0.4)" }}>
              {track.duration_ms ? `${Math.floor(track.duration_ms / 60000)}:${String(Math.floor((track.duration_ms % 60000) / 1000)).padStart(2, "0")}` : "--"}
            </span>
            <div className="relative opacity-0 group-hover:opacity-100 transition-all shrink-0">
              <button onClick={(e) => { e.stopPropagation(); onSetAlbumTrackMenu(albumTrackMenu === track.id ? null : track.id); }}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 transition-all"
                style={{ color: "rgba(255,255,255,0.5)" }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
              </button>
              {albumTrackMenu === track.id && (
                <div className="absolute right-0 top-10 z-50 w-64 rounded-xl py-2 shadow-2xl"
                  style={{ background: "rgba(22,20,30,0.98)", border: "1px solid rgba(255,255,255,0.08)", backdropFilter: "blur(24px)", boxShadow: "0 8px 40px rgba(0,0,0,0.6)" }}>
                  <button onClick={(e) => { e.stopPropagation(); onSetAlbumTrackMenu(null); addToQueue({ title: track.name, artist: track.artists?.map((a: any) => a.name).join(", ") || "", artwork: track.album?.images?.[0]?.url, source: "user" }); }}
                    className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                    style={{ color: "rgba(255,255,255,0.85)" }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                    Queue It Up
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); onSetAlbumTrackMenu(null); onToggleLike({ id: track.id, title: track.name, artist: track.artists?.map((a: any) => a.name).join(", ") || "", artwork: track.album?.images?.[0]?.url }); }}
                    className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                    style={{ color: "rgba(255,255,255,0.85)" }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill={isLikedTrack({ id: track.id }) ? "#f472b6" : "none"} stroke="currentColor" strokeWidth="2"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                    {isLikedTrack({ id: track.id }) ? "Liked \u2714" : "Drop a Like"}
                  </button>
                  <div className="my-1" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }} />
                  <button onClick={(e) => { e.stopPropagation(); onSetAlbumTrackMenu(null); onAnalyze({ id: track.id, title: track.name, artist: track.artists?.map((a: any) => a.name).join(", ") || "", artwork: track.album?.images?.[0]?.url, preview_url: track.preview_url }); }}
                    className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                    style={{ color: "rgba(255,255,255,0.85)" }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
                    Deep Dive
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); onSetAlbumTrackMenu(null); onSearch(`songs like ${track.name} by ${track.artists?.map((a: any) => a.name).join(", ") || ""}`); }}
                    className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                    style={{ color: "rgba(255,255,255,0.85)" }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                    Find Similar Vibes
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); onSetAlbumTrackMenu(null); onPlaylistPicker({ id: track.id, name: track.name, artist: track.artists?.map((a: any) => a.name).join(", ") || "", artwork: track.album?.images?.[0]?.url, uri: track.uri || `spotify:track:${track.id}` }); }}
                    className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                    style={{ color: "rgba(255,255,255,0.85)" }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14"/><rect x="3" y="3" width="18" height="18" rx="2"/></svg>
                    Stash in Playlist
                  </button>
                  <div className="my-1" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }} />
                  <button onClick={(e) => { e.stopPropagation(); onSetAlbumTrackMenu(null); onArtistClick(track.artists?.[0]?.id, track.artists?.[0]?.name); }}
                    className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                    style={{ color: "rgba(255,255,255,0.85)" }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                    Meet the Artist
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); onSetAlbumTrackMenu(null); onSearch(`what songs sample ${track.name} by ${track.artists?.map((a: any) => a.name).join(", ") || ""}`); }}
                    className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                    style={{ color: "rgba(255,255,255,0.85)" }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                    Sample Origins
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); onSetAlbumTrackMenu(null); navigator.clipboard?.writeText(`${track.name} by ${track.artists?.map((a: any) => a.name).join(", ") || ""}`); }}
                    className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                    style={{ color: "rgba(255,255,255,0.85)" }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16,6 12,2 8,6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
                    Share
                  </button>
                </div>
              )}
            </div>
          </div>
          );
        })}
      </div>

      {/* Footer: release date + copyright */}
      {album.release_date && (
        <div className="mt-6 pt-4" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}>
          <p className="text-xs font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>{album.release_date}</p>
          {album.label && <p className="text-[10px] mt-1" style={{ color: "rgba(255,255,255,0.25)" }}>&copy; {album.label}</p>}
        </div>
      )}
    </div>
  );
}
