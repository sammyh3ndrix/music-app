"use client";

import { useEffect, useRef, useState } from "react";
import { playTrackGlobal } from "@/components/PlayableTrack";
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
import { useRouter, useSearchParams } from "next/navigation";
import { applyInterfaceSettings, defaultInterfaceSettings } from "@/lib/interfaceSettings";

type Section = "profile" | "preferences" | "discovery" | "appearance" | "privacy" | "apps" | "artist";

export default function ProfilePage() {
  const [profile, setProfile] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [active, setActive] = useState<Section>("profile");
  const [saving, setSaving] = useState(false);
  const [streamStats, setStreamStats] = useState<any>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!api.getToken()) { router.push("/login?redirect=/profile"); return; }
    loadProfile();
  }, []);

  const loadProfile = async () => {
    const data = await api.getMyProfile();
    setProfile(data);
    setForm({
      display_name: data.display_name || "",
      bio: data.bio || "",
      city: data.city || "",
      state: data.state || "",
      website_url: data.website_url || "",
      instagram_handle: data.instagram_handle || "",
      twitter_handle: data.twitter_handle || "",
      is_public: data.is_public,
      is_artist: data.is_artist,
      listening_identity: {
        favorite_genres: data.listening_identity?.favorite_genres || [],
        energy_preference: data.listening_identity?.energy_preference ?? 50,
        mood_preference: data.listening_identity?.mood_preference ?? 50,
        bpm_min: data.listening_identity?.bpm_min ?? 80,
        bpm_max: data.listening_identity?.bpm_max ?? 150,
        explicit_allowed: data.listening_identity?.explicit_allowed ?? true,
      },
      discovery_preferences: {
        mainstream_bias: data.discovery_preferences?.mainstream_bias ?? 50,
        experimental_tolerance: data.discovery_preferences?.experimental_tolerance ?? 50,
        region_focus: data.discovery_preferences?.region_focus || "Global",
        popularity_bias: data.discovery_preferences?.popularity_bias ?? 50,
      },
      privacy_settings: {
        listening_visibility: data.privacy_settings?.listening_visibility ?? "followers",
        stats_visibility: data.privacy_settings?.stats_visibility ?? "public",
        follower_visibility: data.privacy_settings?.follower_visibility ?? "public",
      },
      connected_apps: {
        spotify: data.connected_apps?.spotify ?? !!data.spotify_linked,
        apple_music: data.connected_apps?.apple_music ?? false,
        soundcloud: data.connected_apps?.soundcloud ?? false,
      },
      artist_mode_settings: {
        upload_visibility_default: data.artist_mode_settings?.upload_visibility_default ?? "public",
        ai_sound_identity_enabled: data.artist_mode_settings?.ai_sound_identity_enabled ?? true,
        growth_recommendations_enabled: data.artist_mode_settings?.growth_recommendations_enabled ?? true,
      },
      interface_settings: {
        ...defaultInterfaceSettings,
        ...(data.interface_settings || {}),
      },
    });

    applyInterfaceSettings({ ...defaultInterfaceSettings, ...(data.interface_settings || {}) });

    if (data.is_artist) {
      try { setStreamStats(await api.getStreamStats(data.username)); } catch { }
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const updated = await api.updateProfile(form);
      setProfile(updated);
    } finally {
      setSaving(false);
    }
  };

  const uploadPicture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await api.uploadProfilePicture(file);
    setProfile((p: any) => ({ ...p, profile_picture: res.profile_picture }));
  };

  const genres = ["Rap", "R&B", "Trap", "Pop", "Alt", "Drill", "Afrobeats", "Electronic", "Rock", "Latin"];

  const searchParams = useSearchParams();

  const ConnectedAppsSection = () => {
    const [statuses, setStatuses] = useState<Record<string, any>>({});
    const [loading, setLoading] = useState(true);
    const [actionProvider, setActionProvider] = useState<string | null>(null);

    const providers = [
      { key: "spotify", name: "Spotify", color: "#1DB954" },
      { key: "soundcloud", name: "SoundCloud", color: "#ff5500" },
      { key: "apple_music", name: "Apple Music", color: "#fc3c44" },
    ];

    const fetchStatus = async () => {
      setLoading(true);
      try {
        const data = await api.integrationsStatus();
        setStatuses(data || {});
      } catch {} finally { setLoading(false); }
    };

    useEffect(() => { fetchStatus(); }, []);

    useEffect(() => {
      const provider = searchParams.get("provider");
      const status = searchParams.get("status");
      if (provider && status === "connected") {
        fetchStatus();
        window.history.replaceState({}, "", "/profile");
        setActive("apps");
      }
    }, [searchParams]);

    const connect = async (provider: string) => {
      try {
        setActionProvider(provider);
        const data = await api.integrationConnect(provider);
        if (data?.auth_url) { window.location.href = data.auth_url; return; }
      } catch (e: any) {
        window.dispatchEvent(new CustomEvent("app:error", { detail: { message: e?.message || `Could not connect ${provider}` } }));
      } finally { setActionProvider(null); }
    };

    const disconnect = async (provider: string) => {
      try {
        setActionProvider(provider);
        await api.disconnectIntegration(provider);
        await fetchStatus();
      } catch (e: any) {
        window.dispatchEvent(new CustomEvent("app:error", { detail: { message: e?.message || `Could not disconnect ${provider}` } }));
      } finally { setActionProvider(null); }
    };

    return (
      <div className="space-y-4">
        <h2 className={sectionTitle}>Connected apps</h2>
        <p className="text-[13px] -mt-2" style={{ color: "rgba(255,255,255,0.4)" }}>Link your music accounts to sync listening history and playlists.</p>
        {loading ? (
          <div className="flex justify-center py-10"><div className="w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" /></div>
        ) : (
          <div className="space-y-3">
            {providers.map(({ key, name, color }) => {
              const info = statuses[key] || {};
              const connected = !!info.connected;
              const busy = actionProvider === key;
              return (
                <div key={key} className="flex items-center justify-between py-4 px-5 rounded-xl transition-colors" style={{ background: connected ? color + "08" : "rgba(255,255,255,0.025)", border: `1px solid ${connected ? color + "30" : "rgba(255,255,255,0.07)"}` }}>
                  <div className="flex items-center gap-3.5">
                    <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: color + "18" }}>
                      <div className="w-3 h-3 rounded-full" style={{ background: color, boxShadow: connected ? `0 0 8px ${color}60` : "none" }} />
                    </div>
                    <div>
                      <span className="text-[14px] font-medium block">{name}</span>
                      <span className="text-[11px]" style={{ color: connected ? color : "rgba(255,255,255,0.35)" }}>
                        {connected ? "Connected" : "Not connected"}
                      </span>
                    </div>
                  </div>
                  {connected ? (
                    <button type="button" disabled={busy} onClick={() => disconnect(key)} className="px-4 py-2 rounded-lg text-[12px] font-medium transition-all" style={{ background: "rgba(239,68,68,0.08)", color: "#fca5a5", border: "1px solid rgba(239,68,68,0.18)" }}>
                      {busy ? "..." : "Disconnect"}
                    </button>
                  ) : (
                    <button type="button" disabled={busy} onClick={() => connect(key)} className="px-4 py-2 rounded-lg text-[12px] font-medium transition-all" style={{ background: color + "15", color, border: `1px solid ${color}30` }}>
                      {busy ? "..." : "Connect"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  if (!profile || !form.listening_identity) {
    return <div style={{ background: "var(--bg)", minHeight: "100dvh" }}><Nav /><div className="h-[70vh] flex items-center justify-center"><div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" /></div></div>;
  }

  const navSections: { id: Section; label: string }[] = [
    { id: "profile", label: "Profile" },
    { id: "preferences", label: "Preferences" },
    { id: "discovery", label: "Discovery" },
    { id: "appearance", label: "Appearance" },
    { id: "privacy", label: "Privacy" },
    { id: "apps", label: "Connected Apps" },
    { id: "artist", label: "Artist Mode" },
  ];

  const cardStyle = { background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)" };
  const labelDim = "text-[13px] font-medium mb-1.5 block";
  const sectionTitle = "text-lg font-semibold mb-4";

  return (
    <div className="text-white" style={{ background: "var(--bg, #060910)", minHeight: "100dvh", paddingBottom: 120 }}>
      <Nav />
      <div style={{ maxWidth: 880, margin: "0 auto", padding: "16px 16px 0" }}>
        <div className="mb-5">
          <h1 className="text-xl font-semibold" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Settings</h1>
          <p className="text-sm mt-0.5" style={{ color: "rgba(255,255,255,0.45)" }}>Profile and preferences</p>
        </div>

        <div className="flex flex-col md:flex-row md:items-start gap-4 md:gap-6">
          <aside className="flex md:flex-col gap-0.5 overflow-x-auto md:overflow-visible shrink-0 rounded-xl p-2 w-fit md:w-48" style={cardStyle}>
            {navSections.map(({ id, label }) => (
              <button
                key={id}
                onClick={() => setActive(id)}
                className="text-left px-3 py-2.5 rounded-lg text-[13px] font-medium whitespace-nowrap transition-colors w-full"
                style={{
                  background: active === id ? "rgba(139,92,246,0.12)" : "transparent",
                  color: active === id ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.5)",
                }}
              >
                {label}
              </button>
            ))}
          </aside>

          <main className="flex-1 min-w-0 rounded-xl px-5 py-5 md:px-7 md:py-6" style={cardStyle}>
            {active === "profile" && (
              <div className="space-y-4">
                <h2 className={sectionTitle}>Account</h2>
                <div className="flex items-center gap-4">
                  <button type="button" onClick={() => fileRef.current?.click()} className="w-14 h-14 rounded-full overflow-hidden shrink-0 flex items-center justify-center" style={{ background: "rgba(139,92,246,0.15)" }}>
                    {profile.profile_picture ? <img src={profile.profile_picture.startsWith("http") ? profile.profile_picture : `http://127.0.0.1:8000${profile.profile_picture}`} className="w-full h-full object-cover" alt="" /> : <span className="text-lg font-medium" style={{ color: "rgba(139,92,246,0.8)" }}>+</span>}
                  </button>
                  <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={uploadPicture} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium">@{profile.username}</p>
                    <p className="text-[12px]" style={{ color: "rgba(255,255,255,0.4)" }}>Public: {form.is_public ? "On" : "Off"}</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 profile-sections-grid">
                  <input className="input py-2.5 text-sm" placeholder="Display name" value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} />
                  <input className="input py-2.5 text-sm" placeholder="Website" value={form.website_url} onChange={(e) => setForm({ ...form, website_url: e.target.value })} />
                  <input className="input py-2.5 text-sm" placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                  <input className="input py-2.5 text-sm" placeholder="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
                </div>
                <textarea className="input w-full py-2.5 text-sm resize-none" rows={3} placeholder="Bio" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
                <div className="flex flex-wrap gap-4 text-[13px]">
                  <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={form.is_public} onChange={(e) => setForm({ ...form, is_public: e.target.checked })} /> Public profile</label>
                  <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={form.is_artist} onChange={(e) => setForm({ ...form, is_artist: e.target.checked })} /> Artist mode</label>
                </div>
              </div>
            )}

            {active === "preferences" && (
              <div className="space-y-4">
                <h2 className={sectionTitle}>Listening</h2>
                <div>
                  <span className={labelDim} style={{ color: "rgba(255,255,255,0.5)" }}>Favorite genres</span>
                  <div className="flex flex-wrap gap-1.5">
                    {genres.map((g) => {
                      const selected = form.listening_identity.favorite_genres.includes(g);
                      return <button key={g} type="button" onClick={() => { const arr = selected ? form.listening_identity.favorite_genres.filter((x: string) => x !== g) : [...form.listening_identity.favorite_genres, g]; setForm({ ...form, listening_identity: { ...form.listening_identity, favorite_genres: arr } }); }} className="px-2.5 py-1.5 rounded-md text-[12px] font-medium" style={{ background: selected ? "rgba(139,92,246,0.2)" : "rgba(255,255,255,0.05)", border: "1px solid " + (selected ? "rgba(139,92,246,0.35)" : "rgba(255,255,255,0.08)"), color: selected ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.6)" }}>{g}</button>;
                    })}
                  </div>
                </div>
                <div><span className={labelDim} style={{ color: "rgba(255,255,255,0.5)" }}>Energy: {form.listening_identity.energy_preference}</span><input type="range" min={0} max={100} value={form.listening_identity.energy_preference} onChange={(e) => setForm({ ...form, listening_identity: { ...form.listening_identity, energy_preference: Number(e.target.value) } })} className="w-full h-1.5 accent-purple-500" /></div>
                <div><span className={labelDim} style={{ color: "rgba(255,255,255,0.5)" }}>Mood: {form.listening_identity.mood_preference}</span><input type="range" min={0} max={100} value={form.listening_identity.mood_preference} onChange={(e) => setForm({ ...form, listening_identity: { ...form.listening_identity, mood_preference: Number(e.target.value) } })} className="w-full h-1.5 accent-purple-500" /></div>
                <div className="grid grid-cols-2 gap-3"><input className="input py-2 text-sm" type="number" value={form.listening_identity.bpm_min} onChange={(e) => setForm({ ...form, listening_identity: { ...form.listening_identity, bpm_min: Number(e.target.value) } })} placeholder="Min BPM" /><input className="input py-2 text-sm" type="number" value={form.listening_identity.bpm_max} onChange={(e) => setForm({ ...form, listening_identity: { ...form.listening_identity, bpm_max: Number(e.target.value) } })} placeholder="Max BPM" /></div>
                <label className="text-[13px] flex items-center gap-2 cursor-pointer" style={{ color: "rgba(255,255,255,0.6)" }}><input type="checkbox" checked={form.listening_identity.explicit_allowed} onChange={(e) => setForm({ ...form, listening_identity: { ...form.listening_identity, explicit_allowed: e.target.checked } })} /> Allow explicit content</label>
              </div>
            )}

            {active === "discovery" && (
              <div className="space-y-4">
                <h2 className={sectionTitle}>Discovery</h2>
                <div><span className={labelDim} style={{ color: "rgba(255,255,255,0.5)" }}>Mainstream ↔ Underground: {form.discovery_preferences.mainstream_bias}</span><input type="range" min={0} max={100} value={form.discovery_preferences.mainstream_bias} onChange={(e) => setForm({ ...form, discovery_preferences: { ...form.discovery_preferences, mainstream_bias: Number(e.target.value) } })} className="w-full h-1.5 accent-purple-500" /></div>
                <div><span className={labelDim} style={{ color: "rgba(255,255,255,0.5)" }}>Experimental: {form.discovery_preferences.experimental_tolerance}</span><input type="range" min={0} max={100} value={form.discovery_preferences.experimental_tolerance} onChange={(e) => setForm({ ...form, discovery_preferences: { ...form.discovery_preferences, experimental_tolerance: Number(e.target.value) } })} className="w-full h-1.5 accent-purple-500" /></div>
                <div><span className={labelDim} style={{ color: "rgba(255,255,255,0.5)" }}>Popularity: {form.discovery_preferences.popularity_bias}</span><input type="range" min={0} max={100} value={form.discovery_preferences.popularity_bias} onChange={(e) => setForm({ ...form, discovery_preferences: { ...form.discovery_preferences, popularity_bias: Number(e.target.value) } })} className="w-full h-1.5 accent-purple-500" /></div>
                <input className="input py-2 text-sm" placeholder="Region (Global, US, …)" value={form.discovery_preferences.region_focus} onChange={(e) => setForm({ ...form, discovery_preferences: { ...form.discovery_preferences, region_focus: e.target.value } })} />
              </div>
            )}

            {active === "appearance" && (
              <div className="space-y-4">
                <h2 className={sectionTitle}>Appearance</h2>
                <div><span className={labelDim} style={{ color: "rgba(255,255,255,0.5)" }}>Density</span><div className="flex gap-2 flex-wrap">{(["compact", "default", "spacious"] as const).map((d) => (<button key={d} type="button" onClick={() => { const next = { ...form.interface_settings, density: d }; setForm({ ...form, interface_settings: next }); applyInterfaceSettings(next); }} className="px-3 py-1.5 rounded-lg text-[12px] font-medium" style={{ background: form.interface_settings.density === d ? "rgba(139,92,246,0.15)" : "rgba(255,255,255,0.05)", border: "1px solid " + (form.interface_settings.density === d ? "rgba(139,92,246,0.3)" : "rgba(255,255,255,0.08)"), color: form.interface_settings.density === d ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.6)" }}>{d[0].toUpperCase() + d.slice(1)}</button>))}</div></div>
                <div><span className={labelDim} style={{ color: "rgba(255,255,255,0.5)" }}>Track spacing: {form.interface_settings.trackSpacing?.toFixed(2)}</span><input type="range" min={0.8} max={1.4} step={0.05} value={form.interface_settings.trackSpacing} onChange={(e) => { const next = { ...form.interface_settings, trackSpacing: Number(e.target.value) }; setForm({ ...form, interface_settings: next }); applyInterfaceSettings(next); }} className="w-full h-1.5 accent-purple-500" /></div>
                <div><span className={labelDim} style={{ color: "rgba(255,255,255,0.5)" }}>Panel gap: {form.interface_settings.panelGap?.toFixed(2)}</span><input type="range" min={0.75} max={1.5} step={0.05} value={form.interface_settings.panelGap} onChange={(e) => { const next = { ...form.interface_settings, panelGap: Number(e.target.value) }; setForm({ ...form, interface_settings: next }); applyInterfaceSettings(next); }} className="w-full h-1.5 accent-purple-500" /></div>
                <div><span className={labelDim} style={{ color: "rgba(255,255,255,0.5)" }}>Font: {(form.interface_settings.fontScale * 16).toFixed(0)}px</span><input type="range" min={0.75} max={1.25} step={0.05} value={form.interface_settings.fontScale} onChange={(e) => { const next = { ...form.interface_settings, fontScale: Number(e.target.value) }; setForm({ ...form, interface_settings: next }); applyInterfaceSettings(next); }} className="w-full h-1.5 accent-purple-500" /></div>
                <div><span className={labelDim} style={{ color: "rgba(255,255,255,0.5)" }}>UI zoom: {(form.interface_settings.uiZoom * 100).toFixed(0)}%</span><input type="range" min={0.8} max={1.25} step={0.05} value={form.interface_settings.uiZoom} onChange={(e) => { const next = { ...form.interface_settings, uiZoom: Number(e.target.value) }; setForm({ ...form, interface_settings: next }); applyInterfaceSettings(next); }} className="w-full h-1.5 accent-purple-500" /></div>
                <div><span className={labelDim} style={{ color: "rgba(255,255,255,0.5)" }}>Theme</span><div className="flex gap-2 flex-wrap">{(["dark", "pure-black", "soft-dark", "light"] as const).map((theme) => (<button key={theme} type="button" onClick={() => { const next = { ...form.interface_settings, theme }; setForm({ ...form, interface_settings: next }); applyInterfaceSettings(next); }} className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium" style={{ background: form.interface_settings.theme === theme ? "rgba(139,92,246,0.15)" : "rgba(255,255,255,0.05)", border: "1px solid " + (form.interface_settings.theme === theme ? "rgba(139,92,246,0.3)" : "rgba(255,255,255,0.08)"), color: form.interface_settings.theme === theme ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.6)" }}>{theme}</button>))}</div></div>
                <p className="text-[12px]" style={{ color: "rgba(255,255,255,0.4)" }}>Accent stays purple across themes.</p>
                <label className="text-[13px] flex items-center gap-2 cursor-pointer" style={{ color: "rgba(255,255,255,0.6)" }}><input type="checkbox" checked={form.interface_settings.performanceMode} onChange={(e) => { const next = { ...form.interface_settings, performanceMode: e.target.checked }; setForm({ ...form, interface_settings: next }); applyInterfaceSettings(next); }} /> Performance mode (fewer animations)</label>
              </div>
            )}

            {active === "privacy" && (
              <div className="space-y-4">
                <h2 className={sectionTitle}>Privacy</h2>
                <div><label className={labelDim} style={{ color: "rgba(255,255,255,0.5)" }}>Listening</label><select style={{ width: "100%", padding: "8px 12px", fontSize: 14, borderRadius: 8, background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.9)", border: "1px solid rgba(255,255,255,0.08)", outline: "none" }} value={form.privacy_settings.listening_visibility} onChange={(e) => setForm({ ...form, privacy_settings: { ...form.privacy_settings, listening_visibility: e.target.value } })}><option value="public">Public</option><option value="followers">Followers</option><option value="private">Private</option></select></div>
                <div><label className={labelDim} style={{ color: "rgba(255,255,255,0.5)" }}>Stats</label><select style={{ width: "100%", padding: "8px 12px", fontSize: 14, borderRadius: 8, background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.9)", border: "1px solid rgba(255,255,255,0.08)", outline: "none" }} value={form.privacy_settings.stats_visibility} onChange={(e) => setForm({ ...form, privacy_settings: { ...form.privacy_settings, stats_visibility: e.target.value } })}><option value="public">Public</option><option value="followers">Followers</option><option value="private">Private</option></select></div>
                <div><label className={labelDim} style={{ color: "rgba(255,255,255,0.5)" }}>Followers</label><select style={{ width: "100%", padding: "8px 12px", fontSize: 14, borderRadius: 8, background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.9)", border: "1px solid rgba(255,255,255,0.08)", outline: "none" }} value={form.privacy_settings.follower_visibility} onChange={(e) => setForm({ ...form, privacy_settings: { ...form.privacy_settings, follower_visibility: e.target.value } })}><option value="public">Public</option><option value="followers">Followers</option><option value="private">Private</option></select></div>
                <div className="flex gap-2 pt-2">
                  <button type="button" className="px-3 py-2 rounded-lg text-[13px] font-medium" style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.1)" }}>Export data</button>
                  <button type="button" className="px-3 py-2 rounded-lg text-[13px] font-medium" style={{ background: "rgba(239,68,68,0.12)", color: "#fca5a5", border: "1px solid rgba(239,68,68,0.25)" }}>Delete account</button>
                </div>
              </div>
            )}

            {active === "apps" && <ConnectedAppsSection />}

            {active === "artist" && (
              <div className="space-y-4">
                <h2 className={sectionTitle}>Artist mode</h2>
                {!form.is_artist ? <p className="text-sm" style={{ color: "rgba(255,255,255,0.5)" }}>Turn on Artist mode in Profile to use artist tools.</p> : (
                  <>
                    <div><label className={labelDim} style={{ color: "rgba(255,255,255,0.5)" }}>Default upload visibility</label><select style={{ width: "100%", padding: "8px 12px", fontSize: 14, borderRadius: 8, background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.9)", border: "1px solid rgba(255,255,255,0.08)", outline: "none" }} value={form.artist_mode_settings.upload_visibility_default} onChange={(e) => setForm({ ...form, artist_mode_settings: { ...form.artist_mode_settings, upload_visibility_default: e.target.value } })}><option value="public">Public</option><option value="private">Private</option><option value="unlisted">Unlisted</option></select></div>
                    <label className="text-[13px] flex items-center gap-2 cursor-pointer" style={{ color: "rgba(255,255,255,0.6)" }}><input type="checkbox" checked={form.artist_mode_settings.ai_sound_identity_enabled} onChange={(e) => setForm({ ...form, artist_mode_settings: { ...form.artist_mode_settings, ai_sound_identity_enabled: e.target.checked } })} /> AI sound identity</label>
                    <label className="text-[13px] flex items-center gap-2 cursor-pointer" style={{ color: "rgba(255,255,255,0.6)" }}><input type="checkbox" checked={form.artist_mode_settings.growth_recommendations_enabled} onChange={(e) => setForm({ ...form, artist_mode_settings: { ...form.artist_mode_settings, growth_recommendations_enabled: e.target.checked } })} /> Growth recommendations</label>
                    {streamStats && <div className="py-2.5 px-3 rounded-lg text-sm" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)" }}>Avg monthly streams: <strong>{profile.avg_monthly_streams}</strong></div>}
                  </>
                )}
              </div>
            )}

            <div className="pt-6 mt-2 border-t" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
              <button type="button" onClick={save} disabled={saving} className="px-5 py-2.5 rounded-lg text-[13px] font-semibold transition-colors" style={{ background: "rgba(139,92,246,0.2)", color: "rgba(255,255,255,0.95)", border: "1px solid rgba(139,92,246,0.35)" }}>
                {saving ? "Saving…" : "Save"}
              </button>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
