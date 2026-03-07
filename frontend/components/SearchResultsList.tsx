"use client";
import dynamic from "next/dynamic";

const AlbumTracksView = dynamic(() => import("@/components/AlbumTracksView"), { ssr: false });

interface SearchResultsListProps {
  results: any;
  spotifyResults: any[];
  query: string;
  searchMode: string;
  resultPage: number;
  resultsPerPage: number;
  shuffleMode: boolean;
  albumHistory: string[];
  albumAnalysis: any;
  albumAnalysisLoading: boolean;
  albumTrackMenu: string | null;
  savedTracks: Set<string>;
  savingTrack: string | null;
  trackMenu: string | null;
  audioFeatures: Record<string, any>;
  previewFallbacks: Record<string, any>;
  isLikedTrack: (t: any) => boolean;
  isLikedAlbum: (a: any) => boolean;
  filteredTracks: any[];
  onPlayTrack: (t: any, opts?: any) => void;
  onOpenTrackAnalysis: (t: any) => void;
  onOpenArtistProfile: (id: string, name?: string) => void;
  onHandleSaveTrack: (id: string, extra?: any) => void;
  onToggleLikeTrack: (t: any) => void;
  onToggleLikeAlbum: (a: any) => void;
  onAddToQueue: (t: any) => void;
  onOpenPlaylistPickerForTrack: (t: any) => void;
  onRunSearch: (q: string) => void;
  onSetTrackMenu: (v: string | null) => void;
  onSetAlbumTrackMenu: (v: string | null) => void;
  onSetShuffleMode: (v: boolean) => void;
  onSetAlbumHistory: (v: any) => void;
  onSetResultPage: (v: any) => void;
  onAnalyzeOpenAlbum: () => void;
  onLoadMoreTracks?: () => void;
  loadingMore?: boolean;
  routerPush: (url: string) => void;
}

export default function SearchResultsList(props: SearchResultsListProps) {
  const {
    results, spotifyResults, query, searchMode, resultPage, resultsPerPage,
    shuffleMode, albumHistory, albumAnalysis, albumAnalysisLoading, albumTrackMenu,
    savedTracks, savingTrack, trackMenu, audioFeatures,
    isLikedTrack, isLikedAlbum, filteredTracks,
    onPlayTrack, onOpenTrackAnalysis, onOpenArtistProfile,
    onHandleSaveTrack, onToggleLikeTrack, onToggleLikeAlbum,
    onAddToQueue, onOpenPlaylistPickerForTrack, onRunSearch,
    onSetTrackMenu, onSetAlbumTrackMenu, onSetShuffleMode,
    onSetAlbumHistory, onSetResultPage, onAnalyzeOpenAlbum, routerPush,
  } = props;

  const isArtistList = spotifyResults[0]?._entityType === "artist" || searchMode === "artists";

  return (
    <div>
      {/* Non-album header */}
      {results?.intent !== "album_tracks" && (
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xl font-bold">{isArtistList ? "Artists" : "Tracks"}</h2>
          <span className="text-xs" style={{ color: "rgba(255,255,255,0.5)" }}>{spotifyResults.length} results</span>
        </div>
      )}

      {/* ===== SPOTIFY-STYLE ALBUM PAGE ===== */}
      {results?.intent === "album_tracks" && results?.album && (
        <AlbumTracksView
          results={results}
          spotifyResults={spotifyResults}
          albumHistory={albumHistory}
          shuffleMode={shuffleMode}
          albumAnalysis={albumAnalysis}
          albumAnalysisLoading={albumAnalysisLoading}
          albumTrackMenu={albumTrackMenu}
          savedTracks={savedTracks}
          isLikedTrack={isLikedTrack}
          isLikedAlbum={isLikedAlbum}
          onBack={(prev) => { onSetAlbumHistory((h: string[]) => h.slice(0, -1)); onRunSearch(prev); }}
          onPlay={onPlayTrack}
          onAnalyze={onOpenTrackAnalysis}
          onArtistClick={onOpenArtistProfile}
          onSaveTrack={onHandleSaveTrack}
          onToggleLike={onToggleLikeTrack}
          onToggleLikeAlbum={onToggleLikeAlbum}
          onToggleShuffle={() => onSetShuffleMode(!shuffleMode)}
          onAnalyzeAlbum={onAnalyzeOpenAlbum}
          onSearch={onRunSearch}
          onPlaylistPicker={onOpenPlaylistPickerForTrack}
          onSetAlbumTrackMenu={onSetAlbumTrackMenu}
        />
      )}

      {/* Track/Artist list */}
      <div className="space-y-1" style={{ display: results?.intent === "album_tracks" ? "none" : "block" }}>
        {filteredTracks.slice(0, resultPage * resultsPerPage).map((track: any, i: number) => {
          if (isArtistList) {
            return (
              <div key={`${track.id}-${i}`} className="flex items-center gap-4 p-4 rounded-xl transition-all group cursor-pointer"
                draggable
                onDragStart={(e) => { e.dataTransfer.setData("application/json", JSON.stringify({ id: track.spotify_id || track.id || "", title: track.name || "", artist: track.artist || "" })); }}
                style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)" }}
                onClick={() => onRunSearch(`who sounds like ${track.name}`)}>
                <span className="text-sm font-mono w-8 text-right font-bold" style={{ color: "rgba(255,255,255,0.4)" }}>{String(i + 4).padStart(2, "0")}</span>
                {track.image ? <img src={track.image} alt="" className="w-14 h-14 rounded-full object-cover" loading="lazy" /> :
                  <div className="w-14 h-14 rounded-full flex items-center justify-center text-xl" style={{ background: "rgba(255,255,255,0.05)" }}>🎵</div>}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold truncate">{track.name}</p>
                  <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{(track.genres || []).slice(0, 2).join(", ") || "Artist"}</p>
                </div>
                <span className="text-sm font-bold" style={{ color: "rgba(255,255,255,0.5)" }}>{Math.round((track.followers_total || 0) / 1000)}K</span>
                <button onClick={(e) => { e.stopPropagation(); routerPush(`/compare?mode=artists&a=${encodeURIComponent(query)}&b=${encodeURIComponent(track.name)}`); }}
                  className="px-4 py-2.5 text-sm font-bold rounded-lg"
                  style={{ background: "rgba(168,85,247,0.1)", color: "var(--accent)", border: "1px solid rgba(168,85,247,0.2)" }}>Compare</button>
              </div>
            );
          }
          return (
            <div key={`${track.id}-${i}`} className="flex items-center gap-4 p-4 rounded-xl transition-all group cursor-pointer"
              style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.06)" }}
              onClick={() => onPlayTrack({ id: track.id, spotify_id: track.id, title: track.name, name: track.name, artist: track.artists?.map((a:any)=>a.name).join(", ") || "", artwork: track.album?.images?.[0]?.url, preview_url: track.preview_url })}
              draggable
              onDragStart={(e) => {
                const payload = {
                  id: track.id || track.spotify_id,
                  spotify_id: track.id || track.spotify_id,
                  name: track.name,
                  title: track.name,
                  artist: track.artists?.map((a:any)=>a.name).join(", "),
                  preview_url: track.preview_url,
                  artwork: track.album?.images?.[0]?.url,
                };
                e.dataTransfer.setData("application/json", JSON.stringify(payload));
                e.dataTransfer.effectAllowed = "copy";
              }}>
              <div className="w-8 shrink-0 flex items-center justify-center">
                <span className="text-sm font-mono font-bold group-hover:hidden" style={{ color: "rgba(255,255,255,0.4)" }}>{String(i + 4).padStart(2, "0")}</span>
                <svg className="hidden group-hover:block" width="16" height="16" viewBox="0 0 24 24" fill="#a855f7"><polygon points="6,3 20,12 6,21"/></svg>
              </div>
              {track.album?.images?.[0] ? <img src={track.album.images[0].url} alt="" className="w-14 h-14 rounded-xl object-cover" loading="lazy" /> :
                <div className="w-14 h-14 rounded-xl flex items-center justify-center text-xl" style={{ background: "rgba(255,255,255,0.05)" }}>🎵</div>}
              <div className="flex-1 min-w-0">
                <p className="text-lg font-bold truncate">{track.name}</p>
                <p className="text-base truncate" style={{ color: "rgba(255,255,255,0.6)" }}>
                  {track.artists?.map((a: any, idx: number) => (
                    <span key={a.id || a.name}>
                      <button
                        onClick={(e) => { e.stopPropagation(); onOpenArtistProfile(a.id, a.name); }}
                        className="underline-offset-2 hover:underline"
                        style={{ color: "rgba(168,85,247,0.9)" }}>
                        {a.name}
                      </button>
                      {idx < (track.artists?.length || 0) - 1 ? ", " : ""}
                    </span>
                  ))}
                </p>
              </div>
              <span className="text-xs font-mono" style={{ color: "rgba(255,255,255,0.4)" }}>{Math.floor(track.duration_ms / 60000)}:{String(Math.floor((track.duration_ms % 60000) / 1000)).padStart(2, "0")}</span>
              {audioFeatures[track.id] && (
                <div className="flex gap-1">
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold" style={{ background: "rgba(59,130,246,0.08)", color: "#60a5fa" }}>{audioFeatures[track.id].bpm} BPM</span>
                  <span className="px-1.5 py-0.5 rounded text-[9px] font-bold" style={{ background: "rgba(34,197,94,0.08)", color: "#22c55e" }}>{audioFeatures[track.id].key}</span>
                </div>
              )}
              <button onClick={(e) => { e.stopPropagation(); onAddToQueue({ title: track.name, artist: track.artists?.map((a:any)=>a.name).join(", ") || "", artwork: track.album?.images?.[0]?.url, source: "user" }); }}
                className="px-2 py-1 rounded-md text-xs font-bold transition-all hover:scale-105 opacity-0 group-hover:opacity-100"
                style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.7)", border: "1px solid rgba(255,255,255,0.1)" }}>+ Queue</button>
              <button onClick={(e) => { e.stopPropagation(); onHandleSaveTrack(track.id); }}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:scale-110 active:scale-90 transition-all opacity-0 group-hover:opacity-100"
                style={{ color: savedTracks.has(track.id) ? "#a855f7" : "rgba(255,255,255,0.35)" }}>
                {savingTrack === track.id ? "..." : savedTracks.has(track.id) ? "\u2665" : "\u2661"}
              </button>
              <div className="relative opacity-0 group-hover:opacity-100 transition-all shrink-0">
                <button onClick={(e) => { e.stopPropagation(); onSetTrackMenu(trackMenu === track.id ? null : track.id); }}
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 transition-all"
                  style={{ color: "rgba(255,255,255,0.5)" }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
                </button>
                {trackMenu === track.id && (
                  <div className="absolute right-0 top-10 z-50 w-64 rounded-xl py-2 shadow-2xl"
                    style={{ background: "rgba(22,20,30,0.98)", border: "1px solid rgba(255,255,255,0.08)", backdropFilter: "blur(24px)", boxShadow: "0 8px 40px rgba(0,0,0,0.6)" }}>
                    <button onClick={(e) => { e.stopPropagation(); onSetTrackMenu(null); onAddToQueue({ title: track.name, artist: track.artists?.map((a:any)=>a.name).join(", ") || "", artwork: track.album?.images?.[0]?.url, source: "user" }); }}
                      className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                      style={{ color: "rgba(255,255,255,0.85)" }}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                      Queue It Up
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); onSetTrackMenu(null); onToggleLikeTrack({ id: track.id, title: track.name, artist: track.artists?.[0]?.name || "", artwork: track.album?.images?.[0]?.url }); onHandleSaveTrack(track.id, { name: track.name, artist: track.artists?.[0]?.name, artwork: track.album?.images?.[0]?.url }); }}
                      className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                      style={{ color: "rgba(255,255,255,0.85)" }}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill={isLikedTrack({ id: track.id }) ? "#f472b6" : "none"} stroke="currentColor" strokeWidth="2"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
                      {isLikedTrack({ id: track.id }) ? "Liked \u2764" : "Drop a Like"}
                    </button>
                    <div className="my-1" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }} />
                    <button onClick={(e) => { e.stopPropagation(); onSetTrackMenu(null); onOpenTrackAnalysis({ id: track.id, title: track.name, artist: track.artists?.[0]?.name || "", artwork: track.album?.images?.[0]?.url, preview_url: track.preview_url }); }}
                      className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                      style={{ color: "rgba(255,255,255,0.85)" }}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
                      Deep Dive
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); onSetTrackMenu(null); onRunSearch(`songs like ${track.name} by ${track.artists?.[0]?.name || ""}`); }}
                      className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                      style={{ color: "rgba(255,255,255,0.85)" }}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                      Find Similar Vibes
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); onSetTrackMenu(null); onOpenPlaylistPickerForTrack({ id: track.id, name: track.name, artist: track.artists?.[0]?.name || "", artwork: track.album?.images?.[0]?.url, uri: track.uri || `spotify:track:${track.id}` }); }}
                      className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                      style={{ color: "rgba(255,255,255,0.85)" }}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14"/><rect x="3" y="3" width="18" height="18" rx="2"/></svg>
                      Stash in Playlist
                    </button>
                    <div className="my-1" style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }} />
                    <button onClick={(e) => { e.stopPropagation(); onSetTrackMenu(null); onOpenArtistProfile(track.artists?.[0]?.id, track.artists?.[0]?.name); }}
                      className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                      style={{ color: "rgba(255,255,255,0.85)" }}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                      Meet the Artist
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); onSetTrackMenu(null); onRunSearch(`what songs sample ${track.name} by ${track.artists?.[0]?.name || ""}`); }}
                      className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                      style={{ color: "rgba(255,255,255,0.85)" }}>
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
                      Sample Origins
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); onSetTrackMenu(null); navigator.clipboard?.writeText(`${track.name} by ${track.artists?.map((a:any)=>a.name).join(", ") || ""}`); }}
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

      {/* Pagination */}
      {spotifyResults.length > resultPage * resultsPerPage ? (
        <button onClick={() => onSetResultPage((p: number) => p + 1)}
          className="w-full mt-3 py-3 rounded-xl text-sm font-bold transition-all hover:brightness-110"
          style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
          Show More ({spotifyResults.length - resultPage * resultsPerPage} remaining)
        </button>
      ) : props.onLoadMoreTracks && spotifyResults.length >= 10 ? (
        <button onClick={props.onLoadMoreTracks} disabled={props.loadingMore}
          className="w-full mt-3 py-3 rounded-xl text-sm font-bold transition-all hover:brightness-110 disabled:opacity-40"
          style={{ background: "rgba(168,85,247,0.06)", border: "1px solid rgba(168,85,247,0.15)", color: "#c084fc" }}>
          {props.loadingMore ? "Loading..." : "Load More from Spotify"}
        </button>
      ) : null}
    </div>
  );
}
