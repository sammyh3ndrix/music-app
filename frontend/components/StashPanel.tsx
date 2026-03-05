"use client";

import React, { memo, useState, useEffect } from "react";
import { api } from "@/lib/api";

interface StashPanelProps {
  track: { title: string; artist: string; artwork?: string; videoId?: string; spotify_id?: string };
  onClose: () => void;
}

const StashPanel = memo(({ track, onClose }: StashPanelProps) => {
  const [playlists, setPlaylists] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const pls = await api.localPlaylists().catch(() => []);
        setPlaylists(Array.isArray(pls) ? pls : (pls?.playlists || []));
      } catch {}
      setLoading(false);
    })();
  }, []);

  const stashTo = async (playlistId: number, playlistName: string) => {
    try {
      await api.saveFromResults({
        source: "mini-player",
        playlist_id: playlistId,
        tracks: [{ spotify_id: track.spotify_id || track.videoId || "", title: track.title, artist: track.artist, artwork: track.artwork || "" }],
      });
      setToast(`Added to ${playlistName}`);
      // Notify other components (like search sidebar) to refresh playlists
      try { window.dispatchEvent(new CustomEvent("playlist-updated", { detail: { playlistId, playlistName } })); } catch {}
      setTimeout(() => { setToast(null); onClose(); }, 1500);
    } catch {
      setToast("Failed to add — try again");
      setTimeout(() => setToast(null), 2500);
    }
  };

  return (
    <>
      {toast && (
        <div className="fixed top-6 right-6 z-[10060] px-5 py-3 rounded-xl text-[14px] font-bold"
          style={{ background: "rgba(20,16,32,0.97)", border: "1px solid rgba(168,85,247,0.35)", color: "#c084fc", boxShadow: "0 4px 20px rgba(0,0,0,0.5)" }}>
          {toast}
        </div>
      )}
      <div className="fixed right-0 top-0 bottom-[100px] z-[9998] w-[360px] flex flex-col"
        style={{ background: "rgba(12,10,22,0.98)", borderLeft: "1px solid rgba(168,85,247,0.1)", backdropFilter: "blur(20px)", boxShadow: "-4px 0 30px rgba(0,0,0,0.5)" }}>
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          <h3 className="text-2xl font-bold">Stash in Playlist</h3>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5">
            <svg width="14" height="14" viewBox="0 0 10 10" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5"><line x1="1" y1="1" x2="9" y2="9"/><line x1="9" y1="1" x2="1" y2="9"/></svg>
          </button>
        </div>
        <div className="px-5 py-3" style={{ borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
          <p className="text-[11px] font-bold tracking-widest mb-2" style={{ color: "rgba(168,85,247,0.75)" }}>ADDING TRACK</p>
          <div className="flex items-center gap-3">
            {track.artwork ? <img src={track.artwork} alt="" className="w-12 h-12 rounded-lg" /> :
              <div className="w-12 h-12 rounded-lg flex items-center justify-center" style={{ background: "rgba(168,85,247,0.1)" }}>♪</div>}
            <div className="min-w-0 flex-1">
              <p className="text-[16px] font-bold truncate">{track.title}</p>
              <p className="text-[13px] truncate" style={{ color: "rgba(255,255,255,0.5)" }}>{track.artist}</p>
            </div>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-3" style={{ scrollbarWidth: "thin" }}>
          <p className="text-[11px] font-bold tracking-widest px-2 mb-3" style={{ color: "rgba(255,255,255,0.35)" }}>YOUR PLAYLISTS</p>
          {loading ? (
            <div className="text-center py-8 text-white/50">Loading playlists…</div>
          ) : playlists.length === 0 ? (
            <div className="text-center py-8 text-white/50">No playlists found. Create one in your vault first.</div>
          ) : (
            <div className="space-y-1">
              {playlists.map((pl: any) => (
                <div key={pl.id}
                  className="flex items-center gap-3 px-3 py-3 rounded-xl cursor-pointer transition-all hover:bg-white/[0.06] group"
                  style={{ border: "1px solid rgba(255,255,255,0.06)" }}
                  onClick={() => stashTo(pl.id, pl.name)}>
                  <div className="w-10 h-10 rounded-lg shrink-0 overflow-hidden" style={{ background: "rgba(168,85,247,0.08)" }}>
                    {pl.cover_image ? <img src={pl.cover_image} alt="" className="w-full h-full object-cover" /> :
                      <div className="w-full h-full flex items-center justify-center">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(168,85,247,0.5)" strokeWidth="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
                      </div>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold truncate">{pl.name}</p>
                    <p className="text-[12px]" style={{ color: "rgba(255,255,255,0.4)" }}>{pl.track_count || 0} tracks</p>
                  </div>
                  <div className="w-9 h-9 rounded-full flex items-center justify-center opacity-60 group-hover:opacity-100 transition-all"
                    style={{ background: "rgba(168,85,247,0.15)", border: "1px solid rgba(168,85,247,0.3)" }}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#c084fc" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
});
StashPanel.displayName = "StashPanel";

export default StashPanel;
