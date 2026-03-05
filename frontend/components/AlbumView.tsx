"use client";

import React, { useState } from "react";
import { addToQueue } from "@/components/MiniPlayer";

interface AlbumViewProps {
  album: any;
  tracks: any[];
  albumHistory: string[];
  shuffleMode: boolean;
  savedTracks: Set<string>;
  onBack: () => void;
  onPlayTrack: (track: any) => void;
  onAnalyze: (q: string) => void;
  onSaveTrack: (trackId: string, meta?: { name?: string; artist?: string; artwork?: string }) => void;
  onOpenArtistProfile: (id?: string, name?: string) => void;
  onOpenPlaylistPicker: (track: any) => void;
  onToggleShuffle: () => void;
  onToggleLikeTrack: (track: any) => void;
  isLikedTrack: (track: any) => boolean;
}

const AlbumView = React.memo(function AlbumView({
  album,
  tracks,
  albumHistory,
  shuffleMode,
  savedTracks,
  onBack,
  onPlayTrack,
  onAnalyze,
  onSaveTrack,
  onOpenArtistProfile,
  onOpenPlaylistPicker,
  onToggleShuffle,
  onToggleLikeTrack,
  isLikedTrack,
}: AlbumViewProps) {
  const [albumTrackMenu, setAlbumTrackMenu] = useState<string | null>(null);

  const displayTracks = shuffleMode
    ? [...tracks].sort(() => Math.random() - 0.5)
    : tracks;

  return (
    <div className="mb-4">
      {/* Back button */}
      {albumHistory.length > 0 && (
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 mb-4 text-sm font-bold transition-all hover:underline"
          style={{ color: "rgba(255,255,255,0.5)" }}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          >
            <polyline points="15,18 9,12 15,6" />
          </svg>
          Back
        </button>
      )}

      {/* Hero: Album art + info with gradient bg */}
      <div
        className="relative rounded-2xl overflow-hidden mb-5"
        style={{
          background:
            "linear-gradient(135deg, rgba(168,85,247,0.15) 0%, rgba(12,10,24,0.95) 60%)",
        }}
      >
        <div className="flex items-end gap-6 p-6">
          {(album.images?.[0] || tracks?.[0]?.album?.images?.[0]) ? (
            <img
              src={
                album.images?.[0]?.url ||
                tracks[0]?.album?.images?.[0]?.url
              }
              alt=""
              className="w-[200px] h-[200px] rounded-xl shadow-2xl shrink-0"
              style={{ boxShadow: "0 8px 40px rgba(0,0,0,0.5)" }}
              loading="lazy"
            />
          ) : (
            <div
              className="w-[200px] h-[200px] rounded-xl flex items-center justify-center text-5xl shrink-0"
              style={{ background: "rgba(168,85,247,0.1)" }}
            >
              &#127925;
            </div>
          )}
          <div className="flex-1 min-w-0 pb-1">
            <p
              className="text-[11px] font-bold tracking-widest mb-1"
              style={{ color: "rgba(168,85,247,0.7)" }}
            >
              ALBUM
            </p>
            <h1
              className="text-4xl font-black leading-tight mb-2 truncate"
              style={{ letterSpacing: "-0.02em" }}
            >
              {album.name}
            </h1>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() =>
                  onOpenArtistProfile(
                    album.artists?.[0]?.id,
                    album.artists?.[0]?.name,
                  )
                }
                className="text-sm font-bold hover:underline"
                style={{ color: "rgba(255,255,255,0.9)" }}
              >
                {album.artists?.map((a: any) => a.name).join(", ")}
              </button>
              {album.release_date && (
                <span
                  className="text-sm"
                  style={{ color: "rgba(255,255,255,0.4)" }}
                >
                  &middot; Released {album.release_date}
                </span>
              )}
              <span
                className="text-sm"
                style={{ color: "rgba(255,255,255,0.4)" }}
              >
                &middot; {tracks.length} songs
              </span>
              <span
                className="text-sm"
                style={{ color: "rgba(255,255,255,0.4)" }}
              >
                &middot;{" "}
                {Math.floor(
                  tracks.reduce(
                    (a: number, t: any) => a + (t.duration_ms || 0),
                    0,
                  ) / 60000,
                )}{" "}
                min
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Album Bio */}
      <div
        className="mb-5 p-4 rounded-xl"
        style={{
          background: "rgba(168,85,247,0.08)",
          border: "1px solid rgba(168,85,247,0.18)",
        }}
      >
        <p
          className="text-[11px] font-bold uppercase tracking-wider mb-1"
          style={{ color: "rgba(168,85,247,0.75)" }}
        >
          Album Bio
        </p>
        <p
          className="text-sm leading-6"
          style={{ color: "rgba(255,255,255,0.78)" }}
        >
          {(() => {
            const albumName = album?.name || "This album";
            const artist =
              album?.artists?.[0]?.name || "the artist";
            const release =
              album?.release_date ||
              "an important moment in their catalog";
            const mins = Math.floor(
              (tracks || []).reduce(
                (a: number, t: any) => a + (t.duration_ms || 0),
                0,
              ) / 60000,
            );
            const songs = (tracks || []).length;
            return `${albumName} captures ${artist} around ${release}, blending the sound and influences they were leaning into at that point in their career. Across ${songs} tracks and about ${mins} minutes, the record balances statement songs with deeper cuts, so it works as both a mood piece and a snapshot of that era.`;
          })()}
        </p>
      </div>

      {/* Action buttons row */}
      <div className="flex items-center gap-3 mb-5">
        {/* Play All - big purple circle */}
        <button
          onClick={() => {
            const orderedTracks = shuffleMode
              ? [...tracks].sort(() => Math.random() - 0.5)
              : tracks;
            if (orderedTracks[0])
              onPlayTrack({
                id: orderedTracks[0].id,
                title: orderedTracks[0].name,
                artist: orderedTracks[0].artists
                  ?.map((a: any) => a.name)
                  .join(", "),
                artwork:
                  orderedTracks[0].album?.images?.[0]?.url,
                preview_url: orderedTracks[0].preview_url,
              });
          }}
          className="w-14 h-14 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95"
          style={{
            background: "linear-gradient(135deg, #a855f7, #7c3aed)",
            boxShadow: "0 4px 20px rgba(168,85,247,0.3)",
          }}
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="white">
            <polygon points="8,5 19,12 8,19" />
          </svg>
        </button>
        {/* Shuffle */}
        <button
          onClick={onToggleShuffle}
          className="w-10 h-10 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95"
          style={{
            background: shuffleMode
              ? "rgba(168,85,247,0.2)"
              : "transparent",
            color: shuffleMode
              ? "#a855f7"
              : "rgba(255,255,255,0.5)",
          }}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <polyline points="16,3 21,3 21,8" />
            <line x1="4" y1="20" x2="21" y2="3" />
            <polyline points="21,16 21,21 16,21" />
            <line x1="15" y1="15" x2="21" y2="21" />
            <line x1="4" y1="4" x2="9" y2="9" />
          </svg>
        </button>
        {/* Save */}
        <button
          className="w-10 h-10 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95"
          style={{ color: "rgba(255,255,255,0.5)" }}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
          </svg>
        </button>
        {/* Analyze Album */}
        <button
          onClick={() =>
            onAnalyze(
              `analyze album ${album.name} by ${album.artists?.[0]?.name || ""}`,
            )
          }
          className="w-10 h-10 rounded-full flex items-center justify-center transition-all hover:scale-105 active:scale-95"
          style={{ color: "rgba(255,255,255,0.5)" }}
          title="AI Analyze Album"
        >
          <span style={{ fontSize: "18px" }}>&#129504;</span>
        </button>
      </div>

      {/* Column headers */}
      <div
        className="flex items-center gap-4 px-4 pb-2 mb-1"
        style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}
      >
        <span
          className="w-8 text-right text-xs font-bold"
          style={{ color: "rgba(255,255,255,0.35)" }}
        >
          #
        </span>
        <span
          className="flex-1 text-xs font-bold ml-14"
          style={{ color: "rgba(255,255,255,0.35)" }}
        >
          Title
        </span>
        <span
          className="w-[200px] text-xs font-bold hidden sm:block"
          style={{ color: "rgba(255,255,255,0.35)" }}
        >
          Artist
        </span>
        <span
          className="w-8 flex items-center justify-center"
          style={{ color: "rgba(255,255,255,0.35)" }}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <circle cx="12" cy="12" r="10" />
            <polyline points="12,6 12,12 16,14" />
          </svg>
        </span>
      </div>

      {/* Track list */}
      <div
        className="space-y-0"
        onClick={() => albumTrackMenu && setAlbumTrackMenu(null)}
      >
        {displayTracks.map((track: any, i: number) => (
          <div
            key={track.id || i}
            className="flex items-center gap-4 px-4 py-3 rounded-lg group cursor-pointer transition-all hover:bg-white/[0.04]"
            onClick={() =>
              onPlayTrack({
                id: track.id,
                spotify_id: track.id,
                title: track.name,
                name: track.name,
                artist:
                  track.artists
                    ?.map((a: any) => a.name)
                    .join(", ") || "",
                artwork: track.album?.images?.[0]?.url,
                preview_url: track.preview_url,
              })
            }
          >
            {/* Number / Play icon */}
            <div className="w-8 text-right shrink-0">
              <span
                className="text-base font-mono font-bold group-hover:hidden"
                style={{ color: "rgba(255,255,255,0.4)" }}
              >
                {i + 1}
              </span>
              <svg
                className="hidden group-hover:block ml-auto"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="#a855f7"
              >
                <polygon points="6,3 20,12 6,21" />
              </svg>
            </div>
            {/* Track artwork */}
            {(track.album?.images?.[0]?.url ||
              album?.images?.[0]?.url ||
              tracks?.[0]?.album?.images?.[0]?.url) && (
              <img
                src={
                  track.album?.images?.[0]?.url ||
                  album?.images?.[0]?.url ||
                  tracks[0]?.album?.images?.[0]?.url
                }
                alt=""
                className="w-11 h-11 rounded-lg shrink-0"
                loading="lazy"
              />
            )}
            {/* Title + explicit badge */}
            <div className="flex-1 min-w-0">
              <p className="text-base font-bold truncate leading-tight">
                {track.name}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                {track.explicit && (
                  <span
                    className="inline-block px-1 py-0 rounded text-[8px] font-black"
                    style={{
                      background: "rgba(255,255,255,0.15)",
                      color: "rgba(255,255,255,0.6)",
                      lineHeight: "14px",
                    }}
                  >
                    E
                  </span>
                )}
                <p
                  className="text-sm truncate sm:hidden"
                  style={{ color: "rgba(255,255,255,0.4)" }}
                >
                  {track.artists
                    ?.map((a: any) => a.name)
                    .join(", ")}
                </p>
              </div>
            </div>
            {/* Artist (hidden on small screens) */}
            <div className="w-[200px] hidden sm:block min-w-0">
              <p
                className="text-sm truncate"
                style={{ color: "rgba(255,255,255,0.45)" }}
              >
                {track.artists
                  ?.map((a: any) => a.name)
                  .join(", ")}
              </p>
            </div>
            {/* Analyze */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onPlayTrack({
                  id: track.id,
                  spotify_id: track.id,
                  title: track.name,
                  name: track.name,
                  artist:
                    track.artists
                      ?.map((a: any) => a.name)
                      .join(", ") || "",
                  artwork: track.album?.images?.[0]?.url,
                  preview_url: track.preview_url,
                });
                onAnalyze(
                  `analyze ${track.name} by ${track.artists?.map((a: any) => a.name).join(", ") || ""}`,
                );
              }}
              className="px-2 py-1 rounded-md text-[10px] font-bold opacity-0 group-hover:opacity-100 transition-all"
              style={{
                background: "rgba(59,130,246,0.12)",
                color: "#60a5fa",
                border: "1px solid rgba(59,130,246,0.25)",
              }}
            >
              Analyze
            </button>
            {/* Heart on hover */}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onSaveTrack(track.id);
              }}
              className="w-8 h-8 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all hover:scale-110"
              style={{
                color: savedTracks.has(track.id)
                  ? "#a855f7"
                  : "rgba(255,255,255,0.4)",
              }}
            >
              {savedTracks.has(track.id) ? "\u2764" : "\u2661"}
            </button>
            {/* Duration */}
            <span
              className="w-14 text-right text-sm font-mono shrink-0"
              style={{ color: "rgba(255,255,255,0.4)" }}
            >
              {track.duration_ms
                ? `${Math.floor(track.duration_ms / 60000)}:${String(Math.floor((track.duration_ms % 60000) / 1000)).padStart(2, "0")}`
                : "--"}
            </span>
            {/* More menu */}
            <div className="relative opacity-0 group-hover:opacity-100 transition-all shrink-0">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setAlbumTrackMenu(
                    albumTrackMenu === track.id ? null : track.id,
                  );
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 transition-all"
                style={{ color: "rgba(255,255,255,0.5)" }}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <circle cx="12" cy="5" r="2" />
                  <circle cx="12" cy="12" r="2" />
                  <circle cx="12" cy="19" r="2" />
                </svg>
              </button>
              {albumTrackMenu === track.id && (
                <div
                  className="absolute right-0 top-10 z-50 w-64 rounded-xl py-2 shadow-2xl"
                  style={{
                    background: "rgba(22,20,30,0.98)",
                    border: "1px solid rgba(255,255,255,0.08)",
                    backdropFilter: "blur(24px)",
                    boxShadow: "0 8px 40px rgba(0,0,0,0.6)",
                  }}
                >
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setAlbumTrackMenu(null);
                      addToQueue({
                        title: track.name,
                        artist:
                          track.artists
                            ?.map((a: any) => a.name)
                            .join(", ") || "",
                        artwork: track.album?.images?.[0]?.url,
                        source: "user",
                      });
                    }}
                    className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                    style={{ color: "rgba(255,255,255,0.85)" }}
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    >
                      <line x1="12" y1="5" x2="12" y2="19" />
                      <line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                    Queue It Up
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setAlbumTrackMenu(null);
                      onToggleLikeTrack({
                        id: track.id,
                        title: track.name,
                        artist:
                          track.artists
                            ?.map((a: any) => a.name)
                            .join(", ") || "",
                        artwork: track.album?.images?.[0]?.url,
                      });
                      onSaveTrack(track.id, {
                        name: track.name,
                        artist:
                          track.artists
                            ?.map((a: any) => a.name)
                            .join(", "),
                        artwork: track.album?.images?.[0]?.url,
                      });
                    }}
                    className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                    style={{ color: "rgba(255,255,255,0.85)" }}
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill={
                        isLikedTrack({ id: track.id })
                          ? "#f472b6"
                          : "none"
                      }
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                    </svg>
                    {isLikedTrack({ id: track.id })
                      ? "Liked \u2764"
                      : "Drop a Like"}
                  </button>
                  <div
                    className="my-1"
                    style={{
                      borderTop:
                        "1px solid rgba(255,255,255,0.06)",
                    }}
                  />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setAlbumTrackMenu(null);
                      onAnalyze(
                        `analyze ${track.name} by ${track.artists?.map((a: any) => a.name).join(", ") || ""}`,
                      );
                    }}
                    className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                    style={{ color: "rgba(255,255,255,0.85)" }}
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    >
                      <circle cx="12" cy="12" r="10" />
                      <path d="M12 16v-4M12 8h.01" />
                    </svg>
                    Deep Dive
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setAlbumTrackMenu(null);
                      onAnalyze(
                        `songs like ${track.name} by ${track.artists?.map((a: any) => a.name).join(", ") || ""}`,
                      );
                    }}
                    className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                    style={{ color: "rgba(255,255,255,0.85)" }}
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    >
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </svg>
                    Find Similar Vibes
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setAlbumTrackMenu(null);
                      onOpenPlaylistPicker({
                        id: track.id,
                        name: track.name,
                        artist:
                          track.artists
                            ?.map((a: any) => a.name)
                            .join(", ") || "",
                        artwork: track.album?.images?.[0]?.url,
                        uri:
                          track.uri ||
                          `spotify:track:${track.id}`,
                      });
                    }}
                    className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                    style={{ color: "rgba(255,255,255,0.85)" }}
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    >
                      <path d="M12 5v14M5 12h14" />
                      <rect
                        x="3"
                        y="3"
                        width="18"
                        height="18"
                        rx="2"
                      />
                    </svg>
                    Stash in Playlist
                  </button>
                  <div
                    className="my-1"
                    style={{
                      borderTop:
                        "1px solid rgba(255,255,255,0.06)",
                    }}
                  />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setAlbumTrackMenu(null);
                      onOpenArtistProfile(
                        track.artists?.[0]?.id,
                        track.artists?.[0]?.name,
                      );
                    }}
                    className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                    style={{ color: "rgba(255,255,255,0.85)" }}
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    >
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                    Meet the Artist
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setAlbumTrackMenu(null);
                      onAnalyze(
                        `what songs sample ${track.name} by ${track.artists?.map((a: any) => a.name).join(", ") || ""}`,
                      );
                    }}
                    className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                    style={{ color: "rgba(255,255,255,0.85)" }}
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    >
                      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                    </svg>
                    Sample Origins
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setAlbumTrackMenu(null);
                      navigator.clipboard?.writeText(
                        `${track.name} by ${track.artists?.map((a: any) => a.name).join(", ") || ""}`,
                      );
                    }}
                    className="w-full text-left px-5 py-3 text-[16px] font-semibold flex items-center gap-3 hover:bg-white/[0.06] transition-all"
                    style={{ color: "rgba(255,255,255,0.85)" }}
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    >
                      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                      <polyline points="16,6 12,2 8,6" />
                      <line x1="12" y1="2" x2="12" y2="15" />
                    </svg>
                    Share
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Footer: release date + copyright */}
      {album.release_date && (
        <div
          className="mt-6 pt-4"
          style={{ borderTop: "1px solid rgba(255,255,255,0.06)" }}
        >
          <p
            className="text-xs font-bold"
            style={{ color: "rgba(255,255,255,0.4)" }}
          >
            {album.release_date}
          </p>
          {album.label && (
            <p
              className="text-[10px] mt-1"
              style={{ color: "rgba(255,255,255,0.25)" }}
            >
              &copy; {album.label}
            </p>
          )}
        </div>
      )}
    </div>
  );
});

export default AlbumView;
