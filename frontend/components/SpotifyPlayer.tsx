"use client";

import { useSpotifyPlayerStore } from "@/lib/stores";

export default function SpotifyPlayer() {
  const { track, visible, close } = useSpotifyPlayerStore();

  if (!visible || !track?.spotify_id) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-[9998]" style={{ pointerEvents: "none" }}>
      <div className="max-w-3xl mx-auto px-4 pb-3" style={{ pointerEvents: "auto" }}>
        <div className="rounded-2xl overflow-hidden shadow-2xl" style={{ background: "rgba(12,8,24,0.97)", border: "1px solid rgba(30,215,96,0.2)", backdropFilter: "blur(24px)", boxShadow: "0 -4px 40px rgba(0,0,0,0.5)" }}>
          {/* Track info header */}
          <div className="flex items-center justify-between px-4 py-2.5">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              {track.artwork ? (
                <img src={track.artwork} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0" />
              ) : (
                <div className="w-9 h-9 rounded-lg shrink-0 flex items-center justify-center" style={{ background: "rgba(30,215,96,0.15)" }}>
                  <div className="w-3.5 h-3.5 rounded-full" style={{ background: "#1DB954" }} />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-white truncate">{track.title}</p>
                <p className="text-[11px] truncate" style={{ color: "rgba(255,255,255,0.4)" }}>{track.artist}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 ml-3">
              {track.spotify_url && (
                <a
                  href={track.spotify_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/10 transition-all"
                  title="Open on Spotify"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2" strokeLinecap="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>
                </a>
              )}
              <button
                onClick={close}
                className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-white/10 transition-all"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
              </button>
            </div>
          </div>
          {/* Spotify Embed iframe */}
          <iframe
            key={track.spotify_id}
            src={`https://open.spotify.com/embed/track/${track.spotify_id}?utm_source=generator&theme=0`}
            width="100%"
            height="80"
            frameBorder="0"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            style={{ display: "block" }}
          />
        </div>
      </div>
    </div>
  );
}
