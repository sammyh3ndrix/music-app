"use client";

import { useEffect, useMemo, useState } from "react";
import { playTrackGlobal } from "@/components/PlayableTrack";
import Nav from "@/components/Nav";
import { api } from "@/lib/api";

type LibraryTab = "playlists" | "podcasts" | "albums" | "artists" | "events";

export default function LibraryPage() {
  const [tab, setTab] = useState<LibraryTab>("playlists");
  const [synced, setSynced] = useState<any[]>([]);
  const [local, setLocal] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selected, setSelected] = useState<any>(null);
  const [shareUrl, setShareUrl] = useState("");
  const [collabUser, setCollabUser] = useState("");
  const [collabRole, setCollabRole] = useState<"viewer"|"collaborator">("viewer");

  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [cover, setCover] = useState("");
  const [visibility, setVisibility] = useState<"private"|"unlisted"|"public">("private");
  const [tracksText, setTracksText] = useState("Travis Scott - FE!N\nDrake - Headlines\nPlayboi Carti - Sky");
  const [match, setMatch] = useState<any>(null);

  const parsedTracks = useMemo(
    () =>
      tracksText
        .split("\n")
        .map((line) => {
          const [artist, title] = line.split("-").map((x) => x?.trim());
          return { title: title || line.trim(), artist: artist || "" };
        })
        .filter((t) => t.title),
    [tracksText]
  );

  const load = async () => {
    const [s, l] = await Promise.all([api.spotifySyncedPlaylists(), api.localPlaylists()]);
    setSynced(s?.results || []);
    setLocal(l || []);
    if (!selectedId && l?.length) setSelectedId(l[0].id);
  };

  const loadSelected = async (id: number) => {
    setSelectedId(id);
    const d = await api.getPlaylist(id);
    setSelected(d);
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (selectedId) loadSelected(selectedId);
  }, [selectedId]);

  const createPlaylist = async () => {
    if (!name.trim()) return;
    const p = await api.createLocalPlaylist({ name, description: desc, cover_image: cover, is_public: visibility === "public", visibility, tracks: [] } as any);
    setName("");
    setDesc("");
    setCover("");
    setVisibility("private");
    await load();
    setSelectedId(p.id);
  };

  const addTracks = async () => {
    if (!selectedId) return;
    await api.addTracksToLocalPlaylist(selectedId, parsedTracks.map(() => ({})));
    await loadSelected(selectedId);
  };

  const reorderReverse = async () => {
    if (!selectedId || !selected?.items?.length) return;
    const reversed = [...selected.items].reverse().map((i: any) => i.id);
    await api.reorderLocalPlaylist(selectedId, reversed);
    await loadSelected(selectedId);
  };

  const deletePlaylist = async () => {
    if (!selectedId) return;
    await api.deleteLocalPlaylist(selectedId);
    setSelectedId(null);
    setSelected(null);
    await load();
  };

  const doShare = async () => {
    if (!selectedId) return;
    const d = await api.sharePlaylist(selectedId);
    setShareUrl(`${window.location.origin}${d.share_url}`);
  };

  const doMatch = async () => {
    if (!selectedId) return;
    const d = await api.playlistMatchCheck(selectedId, parsedTracks);
    setMatch(d);
  };

  return (
    <div className="min-h-screen noise" style={{ background: "#090d16" }}>
      <Nav />
      <div className="max-w-7xl mx-auto px-6 py-8 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold">Library</h1>
          <div className="inline-flex rounded-full bg-white/5 border border-white/10 p-1 gap-1">
            {[
              ["playlists", "Playlists"],
              ["podcasts", "Podcasts"],
              ["albums", "Albums"],
              ["artists", "Artists"],
              ["events", "Events"],
            ].map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id as LibraryTab)}
                className="px-4 py-2 rounded-full text-sm"
                style={{ background: tab === id ? "rgba(168,85,247,0.35)" : "transparent" }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {tab !== "playlists" ? (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-8 text-center text-white/70">
            {tab[0].toUpperCase() + tab.slice(1)} coming soon.
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <aside className="xl:col-span-3 rounded-2xl border border-white/10 bg-white/5 p-4">
              <h2 className="font-semibold mb-3">My Playlists</h2>
              <div className="space-y-2 max-h-[420px] overflow-auto">
                {local.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className="w-full text-left rounded-xl border p-3"
                    style={{ borderColor: selectedId === p.id ? "#a855f7" : "rgba(255,255,255,0.16)", background: "rgba(255,255,255,0.04)" }}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-lg bg-white/10 overflow-hidden shrink-0">
                        {p.cover_image ? <img src={p.cover_image} className="w-full h-full object-cover" loading="lazy" /> : null}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm truncate">{p.name}</p>
                        <p className="text-xs text-white/60">{p.is_public ? "Public" : "Private"}</p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </aside>

            <section className="xl:col-span-6 rounded-2xl border border-white/10 bg-white/5 p-4">
              <h2 className="font-semibold mb-3">Create / Edit Playlist</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Playlist name" className="rounded-xl bg-white/5 border border-white/10 px-3 py-2" />
                <input value={cover} onChange={(e) => setCover(e.target.value)} placeholder="Cover image URL" className="rounded-xl bg-white/5 border border-white/10 px-3 py-2" />
              </div>
              <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description" className="mt-2 w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2" />

              <div className="mt-3">
                <p className="text-sm text-white/70 mb-1">Visibility</p>
                <div className="inline-flex rounded-xl border border-white/15 bg-white/5 p-1 gap-1">
                  {(["private","unlisted","public"] as const).map((v) => (
                    <button key={v} onClick={() => setVisibility(v)} className="px-3 py-1.5 rounded-lg text-xs" style={{ background: visibility===v ? "rgba(168,85,247,0.35)" : "transparent" }}>
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <button onClick={createPlaylist} className="mt-3 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-sm font-semibold">Create Playlist</button>

              {selected && (
                <>
                  <hr className="my-4 border-white/10" />
                  <div className="flex items-center justify-between">
                    <h3 className="font-medium">{selected.name}</h3>
                    <div className="flex items-center gap-2">
                      <button onClick={reorderReverse} className="px-3 py-1.5 rounded-lg border border-white/20 text-xs">Reorder tracks</button>
                      <button onClick={deletePlaylist} className="px-3 py-1.5 rounded-lg border border-red-400/40 text-xs text-red-300">Delete</button>
                    </div>
                  </div>
                  <p className="text-xs text-white/60 mt-1">Track count: {selected.items?.length || 0}</p>

                  <textarea value={tracksText} onChange={(e) => setTracksText(e.target.value)} rows={6} className="mt-3 w-full rounded-xl bg-[#0e1320] border border-white/10 p-3 text-sm" />
                  <button onClick={addTracks} className="mt-2 px-4 py-2 rounded-xl border border-white/20 bg-white/10 text-sm">Add Tracks</button>
                </>
              )}
            </section>

            <section className="xl:col-span-3 rounded-2xl border border-white/10 bg-white/5 p-4 space-y-4">
              <div>
                <h3 className="font-medium mb-2">Collaborators</h3>
                <div className="flex gap-2">
                  <input value={collabUser} onChange={(e)=>setCollabUser(e.target.value)} placeholder="username" className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs" />
                  <select value={collabRole} onChange={(e)=>setCollabRole(e.target.value as any)} className="rounded-xl bg-white/5 border border-white/10 px-2 py-2 text-xs">
                    <option value="viewer">viewer</option>
                    <option value="collaborator">collaborator</option>
                  </select>
                </div>
                <button onClick={async ()=>{ if(!selectedId||!collabUser.trim()) return; await api.addPlaylistCollaborator(selectedId, collabUser.trim(), collabRole); setCollabUser(""); }} disabled={!selectedId} className="mt-2 px-3 py-1.5 rounded-lg border border-white/20 bg-white/10 text-xs disabled:opacity-50">Add collaborator</button>
              </div>

              <div>
                <h3 className="font-medium mb-2">Share</h3>
                <button onClick={doShare} disabled={!selectedId} className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-sm font-semibold disabled:opacity-50">Generate Share Link</button>
                {shareUrl && <input readOnly value={shareUrl} className="mt-2 w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs" />}
              </div>

              <div>
                <h3 className="font-medium mb-2">Cross-platform availability</h3>
                <button onClick={doMatch} disabled={!selectedId} className="px-4 py-2 rounded-xl border border-white/20 bg-white/10 text-sm disabled:opacity-50">Run Match Check</button>
                {match && <p className="text-xs text-white/70 mt-2">Matched {match.matched}/{match.total}</p>}
              </div>

              <div>
                <h3 className="font-medium mb-2">Spotify Synced</h3>
                <div className="space-y-2 max-h-48 overflow-auto">
                  {synced.slice(0, 8).map((p) => (
                    <div key={p.id} className="rounded-lg border border-white/10 bg-white/5 px-3 py-2">
                      <p className="text-xs font-semibold truncate">{p.name}</p>
                      <p className="text-[11px] text-white/60">{p.track_count} tracks</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
