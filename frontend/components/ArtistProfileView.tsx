"use client";

import React, { memo, useState } from "react";

const ArtistProfileView = memo(({ profile, onPlay, onAnalyze, onAnalyzeTrack, onExploreArtist, onOpenAlbum, onToggleLike, isLikedTrack }: { profile: any; onPlay: any; onAnalyze: (q: string) => void; onAnalyzeTrack?: (track: any) => void; onExploreArtist: (id: string) => void; onOpenAlbum: (name: string, artist?: string, albumId?: string) => void; onToggleLike?: (track: any) => void; isLikedTrack?: (track: any) => boolean }) => {
  const a = profile.artist;
  const [showMore, setShowMore] = useState<{ tracks: number; albums: number; guest: number; related: number }>({ tracks: 10, albums: 12, guest: 18, related: 8 });
  const formatNum = (n: number) => n >= 1_000_000 ? (n/1_000_000).toFixed(1) + "M" : n >= 1_000 ? (n/1_000).toFixed(0) + "K" : String(n);

  const buildArtistBlurb = () => {
    const genres: string[] = (a?.genres || []).slice(0, 4);
    const top = (profile?.top_tracks || []).slice(0, 4).map((t: any) => t.name).filter(Boolean);
    const pop = Number(a?.popularity || 0);
    const followers = Number(a?.followers || 0);
    const years = (profile?.albums || []).map((al: any) => Number((al?.release_date || "").slice(0,4))).filter((y: number) => y > 1900).sort((x: number, y: number) => x - y);
    const debut = years[0];
    const impact = pop >= 85 ? "a mainstream anchor with global replay power" : pop >= 70 ? "a crossover force with consistent chart gravity" : pop >= 55 ? "a growing name with real audience stickiness" : "a niche leader with strong cult momentum";
    const phase = debut ? `Since around ${debut},` : "Over time,";
    const palette = genres.length ? `${a?.name} draws from ${genres.slice(0, 2).join(" and ")}${genres[2] ? `, layering in ${genres[2]} textures` : ""}${genres[3] ? ` and flashes of ${genres[3]}` : ""}.` : `${a?.name} builds a sound around melody, rhythm, and atmosphere with clear identity.`;
    const reach = followers >= 10_000_000 ? "Their fanbase now moves at headline scale, with major release moments landing instantly." : followers >= 3_000_000 ? "They carry heavyweight momentum across major platforms and playlists." : followers >= 500_000 ? "They sit in a strong growth lane, bridging core fans and broader discovery." : "They are still in an early-breakout lane, but with clear directional momentum.";
    const songs = top.length ? `Records like ${top.map((t: string) => `"${t}"`).join(", ")} show how they balance hooks, mood, and personality without sounding generic.` : "Their catalog repeatedly favors memorable writing and strong sonic character.";
    const close = `Right now, they read as ${impact} - an artist who can work both in solo mode and in collaborative records without losing signature tone.`;
    return `${phase} ${palette} ${reach} ${songs} ${close}`;
  };

  return (
    <div className="animate-fade-up w-full space-y-4">
      <div className="relative rounded-2xl overflow-hidden p-8" style={{ background: "linear-gradient(135deg, rgba(18,18,22,0.97), rgba(168,85,247,0.08))", border: "1px solid rgba(168,85,247,0.15)", minHeight: "200px" }}>
        {a.images?.[0]?.url && <div className="absolute inset-0 opacity-15" style={{ background: `url(${a.images[0].url}) center/cover`, filter: "blur(50px) saturate(1.5)" }} />}
        <div className="relative z-10 flex items-center gap-6">
          {a.images?.[0]?.url && <img src={a.images[0].url} alt="" className="w-32 h-32 rounded-full object-cover" style={{ border: "3px solid rgba(168,85,247,0.3)", boxShadow: "0 0 30px rgba(168,85,247,0.2)" }} loading="lazy" />}
          <div className="flex-1">
            <h2 className="text-4xl font-black tracking-tight">{a.name}</h2>
            <div className="flex flex-wrap gap-2 mt-2">{(a.genres || []).map((g: string) => (<span key={g} className="px-3 py-1 rounded-full text-xs font-bold" style={{ background: "rgba(168,85,247,0.1)", color: "var(--accent)" }}>{g}</span>))}</div>
            <div className="flex gap-6 mt-4"><div><span className="text-2xl font-black">{formatNum(a.followers || 0)}</span><span className="text-xs ml-1" style={{ color: "rgba(255,255,255,0.4)" }}>followers</span></div><div><span className="text-2xl font-black" style={{ color: "var(--accent)" }}>{a.popularity}</span><span className="text-xs ml-1" style={{ color: "rgba(255,255,255,0.4)" }}>/100 popularity</span></div></div>
            {a.external_urls?.spotify && <a href={a.external_urls.spotify} target="_blank" rel="noopener noreferrer" className="inline-block mt-3 px-4 py-2 rounded-lg text-xs font-bold" style={{ background: "rgba(30,215,96,0.1)", color: "#1ed760", border: "1px solid rgba(30,215,96,0.2)" }}>Open in Spotify</a>}
          </div>
        </div>
      </div>

      <div className="p-5 rounded-2xl" style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.08), rgba(59,130,246,0.05))", border: "1px solid rgba(168,85,247,0.15)" }}>
        <div className="text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: "rgba(168,85,247,0.75)" }}>Artist Snapshot</div>
        <p className="text-base leading-7 font-medium" style={{ color: "rgba(255,255,255,0.82)" }}>{buildArtistBlurb()}</p>
      </div>

      <div className="text-xs font-bold uppercase tracking-wider" style={{ color: "rgba(168,85,247,0.6)" }}>Spotlight</div>
      {profile.top_tracks?.length > 0 && (<div className="p-6 rounded-2xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}><h3 className="text-xl font-bold mb-4" style={{ background: "linear-gradient(135deg, #a855f7, #6366f1)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Top Tracks</h3><div className="space-y-1">{profile.top_tracks.slice(0, showMore.tracks).map((t: any, i: number) => (<div key={t.id} className="flex items-center gap-3 p-3 rounded-xl transition-all hover:brightness-110 cursor-pointer group" style={{ background: i % 2 === 0 ? "rgba(255,255,255,0.02)" : "transparent" }} onClick={() => { onPlay({ id: t.id, title: t.name, artist: a.name, artwork: t.artwork, preview_url: t.preview_url }); }}
                            draggable
                            onDragStart={(e) => { e.dataTransfer.setData("application/json", JSON.stringify({ id: t.id, title: t.name, artist: a.name, uri: t.uri || "", artwork: t.artwork })); }}
                            ><span className="text-sm font-bold w-6 text-center" style={{ color: "rgba(255,255,255,0.3)" }}>{i + 1}</span>{t.artwork && <img src={t.artwork} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" />}<div className="flex-1 min-w-0"><div className="text-sm font-bold truncate">{t.name}</div><div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.4)" }}><button onClick={(e)=>{e.stopPropagation(); onOpenAlbum(t.album, a.name);}} className="hover:underline" style={{ color: "rgba(59,130,246,0.9)" }}>{t.album}</button></div></div><div className="text-xs" style={{ color: "rgba(255,255,255,0.3)" }}>{t.duration_ms ? `${Math.floor(t.duration_ms/60000)}:${String(Math.floor((t.duration_ms%60000)/1000)).padStart(2,"0")}` : ""}</div><div className="text-xs font-bold px-2 py-1 rounded-md" style={{ background: "rgba(168,85,247,0.1)", color: "var(--accent)" }}>{t.popularity}</div><button onClick={(e) => { e.stopPropagation(); onPlay({ id: t.id, title: t.name, artist: a.name, artwork: t.artwork, preview_url: t.preview_url }); if (onAnalyzeTrack) onAnalyzeTrack({ id: t.id, title: t.name, artist: a.name, artwork: t.artwork, preview_url: t.preview_url }); else onAnalyze(`analyze ${t.name} by ${a.name}`); try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch {} }} className="px-2 py-1 rounded-md text-[10px] font-bold" style={{ background: "rgba(59,130,246,0.12)", color: "#60a5fa", border: "1px solid rgba(59,130,246,0.25)" }}>Analyze</button><button onClick={(e) => { e.stopPropagation(); onToggleLike?.({ id: t.id, title: t.name, artist: a.name, artwork: t.artwork }); }} className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: "rgba(255,255,255,0.06)", color: isLikedTrack?.({ id: t.id, title: t.name, artist: a.name }) ? "#f472b6" : "rgba(255,255,255,0.7)" }} title="Like track">{isLikedTrack?.({ id: t.id, title: t.name, artist: a.name }) ? "♥" : "♡"}</button><button onClick={(e) => { e.stopPropagation(); onPlay({ id: t.id, title: t.name, artist: a.name, artwork: t.artwork, preview_url: t.preview_url }); }} className="opacity-0 group-hover:opacity-100 transition-opacity w-8 h-8 rounded-full flex items-center justify-center" style={{ background: "rgba(168,85,247,0.2)" }}><svg width="12" height="12" viewBox="0 0 24 24" fill="white"><polygon points="8,5 19,12 8,19"/></svg></button></div>))}</div>
        {profile.top_tracks.length > showMore.tracks && (
          <div className="mt-3 flex justify-center">
            <button onClick={() => setShowMore(prev => ({ ...prev, tracks: prev.tracks + 10 }))}
              className="px-3 py-1.5 rounded-lg text-xs font-bold"
              style={{ background: "rgba(168,85,247,0.12)", border: "1px solid rgba(168,85,247,0.25)", color: "var(--accent)" }}>
              Show More Tracks
            </button>
          </div>
        )}
      </div>)}

      <div className="text-xs font-bold uppercase tracking-wider" style={{ color: "rgba(168,85,247,0.6)" }}>Catalog</div>
      {profile.albums?.length > 0 && (<div className="p-6 rounded-2xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}><h3 className="text-xl font-bold mb-4">Discography</h3><div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-3">{profile.albums.slice(0, showMore.albums).map((al: any) => (<div key={al.id} className="group cursor-pointer transition-all hover:scale-[1.03]" onClick={() => onOpenAlbum(al.name, a.name, al.id)}>{al.artwork ? <img src={al.artwork} alt="" className="w-full aspect-square rounded-xl object-cover" loading="lazy" /> : <div className="w-full aspect-square rounded-xl" style={{ background: "rgba(255,255,255,0.05)" }} />}<div className="text-xs font-bold mt-1.5 truncate">{al.name}</div><div className="text-[10px]" style={{ color: "rgba(255,255,255,0.3)" }}>{(al.release_date || '').slice(0,10) || 'Unknown date'} {String.fromCodePoint(0x00B7)} {al.album_type}</div></div>))}</div>
        {profile.albums.length > showMore.albums && (
          <div className="mt-3 flex justify-center">
            <button onClick={() => setShowMore(prev => ({ ...prev, albums: prev.albums + 12 }))}
              className="px-3 py-1.5 rounded-lg text-xs font-bold"
              style={{ background: "rgba(59,130,246,0.12)", border: "1px solid rgba(59,130,246,0.25)", color: "#60a5fa" }}>
              Show More Albums
            </button>
          </div>
        )}
      </div>)}

      <div className="text-xs font-bold uppercase tracking-wider" style={{ color: "rgba(168,85,247,0.6)" }}>Guest Cuts</div>
      <div className="p-6 rounded-2xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}><h3 className="text-xl font-bold mb-2">Guest Cuts</h3><p className="text-sm mb-4" style={{ color: "rgba(255,255,255,0.5)" }}>Tracks and projects where {a.name} appears as a collaborator.</p>{(profile.guest_tracks || []).length > 0 ? (
        <>
          <div className="space-y-2">
            {(profile.guest_tracks || []).slice(0, showMore.guest).map((t: any, i: number) => (
              <div key={t.id || i} draggable
                            onDragStart={(e) => { e.dataTransfer.setData("application/json", JSON.stringify({ id: t.id || "", title: t.name || "", artist: t.artist_name || "" })); }}
                            className="flex items-center gap-3 p-3 rounded-xl cursor-pointer group" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }} onClick={() => { onPlay({ id: t.id, title: t.name, artist: a.name, artwork: t.artwork, preview_url: t.preview_url }); }}>
                {t.artwork ? <img src={t.artwork} alt="" className="w-10 h-10 rounded-lg object-cover" loading="lazy" /> : <div className="w-10 h-10 rounded-lg" style={{ background: "rgba(255,255,255,0.05)" }} />}
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold truncate">{t.name}</div>
                  <div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.35)" }}>{t.primary_artist || "Collab"} {String.fromCodePoint(0x00B7)} <button onClick={(e)=>{e.stopPropagation(); onOpenAlbum(t.album, a.name);}} className="hover:underline" style={{ color: "rgba(59,130,246,0.9)" }}>{t.album}</button></div>
                </div>
                <button onClick={(e) => { e.stopPropagation(); onPlay({ id: t.id, title: t.name, artist: a.name, artwork: t.artwork, preview_url: t.preview_url }); if (onAnalyzeTrack) onAnalyzeTrack({ id: t.id, title: t.name, artist: a.name, artwork: t.artwork, preview_url: t.preview_url }); else onAnalyze(`analyze ${t.name} by ${a.name}`); try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch {} }} className="px-2 py-1 rounded-md text-[10px] font-bold" style={{ background: "rgba(59,130,246,0.12)", color: "#60a5fa", border: "1px solid rgba(59,130,246,0.25)" }}>Analyze</button>
                <button onClick={(e) => { e.stopPropagation(); onToggleLike?.({ id: t.id, title: t.name, artist: a.name, artwork: t.artwork }); }} className="w-7 h-7 rounded-full flex items-center justify-center" style={{ background: "rgba(255,255,255,0.06)", color: isLikedTrack?.({ id: t.id, title: t.name, artist: a.name }) ? "#f472b6" : "rgba(255,255,255,0.7)" }} title="Like track">{isLikedTrack?.({ id: t.id, title: t.name, artist: a.name }) ? "♥" : "♡"}</button>
                <button onClick={(e) => { e.stopPropagation(); onPlay({ id: t.id, title: t.name, artist: a.name, artwork: t.artwork, preview_url: t.preview_url }); }} className="opacity-0 group-hover:opacity-100 transition-opacity w-7 h-7 rounded-full flex items-center justify-center" style={{ background: "rgba(168,85,247,0.2)" }}><svg width="11" height="11" viewBox="0 0 24 24" fill="white"><polygon points="8,5 19,12 8,19"/></svg></button>
              </div>
            ))}
          </div>
          {(profile.guest_tracks || []).length > showMore.guest && (
            <div className="mt-3 flex justify-center">
              <button onClick={() => setShowMore(prev => ({ ...prev, guest: prev.guest + 12 }))}
                className="px-3 py-1.5 rounded-lg text-xs font-bold"
                style={{ background: "rgba(34,197,94,0.12)", border: "1px solid rgba(34,197,94,0.25)", color: "#22c55e" }}>
                Show More Features
              </button>
            </div>
          )}
        </>
      ) : (profile.appears_on || []).length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{(profile.appears_on || []).slice(0, 18).map((al: any) => (<div key={al.id} className="group cursor-pointer" onClick={() => onOpenAlbum(al.name, (al.artists || [])[0]?.name, al.id)}>{al.artwork ? <img src={al.artwork} alt="" className="w-full aspect-square rounded-xl object-cover" loading="lazy" /> : <div className="w-full aspect-square rounded-xl" style={{ background: "rgba(255,255,255,0.05)" }} />}<div className="text-xs font-bold mt-1.5 truncate">{al.name}</div><div className="text-xs truncate" style={{ color: "rgba(255,255,255,0.35)" }}>{(al.artists || []).map((x: any) => x.name).slice(0,2).join(', ')}</div></div>))}</div>
      ) : (<div className="text-sm" style={{ color: "rgba(255,255,255,0.45)" }}>No featured appearances found yet.</div>)} </div>

      {profile.related_artists?.length > 0 && (<div className="p-6 rounded-2xl" style={{ background: "rgba(18,18,22,0.95)", border: "1px solid rgba(255,255,255,0.08)" }}><h3 className="text-xl font-bold mb-4">Fans Also Like</h3><div className="grid grid-cols-4 gap-3">{profile.related_artists.slice(0, showMore.related).map((r: any) => (<div key={r.id} className="text-center cursor-pointer transition-all hover:scale-[1.05]" onClick={() => onExploreArtist(r.id)}>{r.image ? <img src={r.image} alt="" className="w-16 h-16 rounded-full mx-auto object-cover" loading="lazy" /> : <div className="w-16 h-16 rounded-full mx-auto" style={{ background: "rgba(255,255,255,0.05)" }} />}<div className="text-xs font-bold mt-1.5 truncate">{r.name}</div><div className="text-[10px]" style={{ color: "rgba(255,255,255,0.3)" }}>{(r.genres || []).slice(0,1).join("")}</div></div>))}</div>
        {profile.related_artists.length > showMore.related && (
          <div className="mt-3 flex justify-center">
            <button onClick={() => setShowMore(prev => ({ ...prev, related: prev.related + 8 }))}
              className="px-3 py-1.5 rounded-lg text-xs font-bold"
              style={{ background: "rgba(234,179,8,0.12)", border: "1px solid rgba(234,179,8,0.25)", color: "#facc15" }}>
              Show More Artists
            </button>
          </div>
        )}
      </div>)}
    </div>
  );
});
ArtistProfileView.displayName = 'ArtistProfileView';

export default ArtistProfileView;

