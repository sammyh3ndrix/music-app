"use client";

import { useEffect, useRef, useState } from "react";
import { playTrackGlobal } from "@/components/PlayableTrack";
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
import { useRouter } from "next/navigation";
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
      try { setStreamStats(await api.getStreamStats(data.username)); } catch {}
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

  if (!profile || !form.listening_identity) {
    return <div className="min-h-screen" style={{ background: "var(--bg)" }}><Nav /><div className="h-[70vh] flex items-center justify-center"><div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" /></div></div>;
  }

  const navItem = (id: Section, label: string) => (
    <button
      onClick={() => setActive(id)}
      className="w-full text-left px-4 py-3 rounded-xl text-sm font-semibold transition-all"
      style={{
        background: active === id ? "rgba(168,85,247,0.16)" : "transparent",
        border: `1px solid ${active === id ? "rgba(168,85,247,0.3)" : "rgba(255,255,255,0.08)"}`,
        color: active === id ? "white" : "var(--text-mid)",
      }}
    >{label}</button>
  );

  return (
    <div className="min-h-screen" style={{ background: "var(--bg)" }}>
      <Nav />
      <div className="max-w-[1700px] mx-auto px-8 py-8">
        <div className="mb-6">
          <h1 className="text-5xl font-black">Profile Settings</h1>
          <p className="text-lg mt-1" style={{ color: "var(--text-dim)" }}>Identity and personalization control center</p>
        </div>

        <div className="grid grid-cols-12 gap-6">
          <aside className="col-span-12 lg:col-span-3 rounded-2xl p-4 space-y-2" style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.08)" }}>
            {navItem("profile", "Profile")}
            {navItem("preferences", "Preferences")}
            {navItem("discovery", "Discovery")}
            {navItem("appearance", "Appearance & Interface")}
            {navItem("privacy", "Privacy")}
            {navItem("apps", "Connected Apps")}
            {navItem("artist", "Artist Mode")}
          </aside>

          <main className="col-span-12 lg:col-span-9 rounded-2xl p-7" style={{ background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.08)" }}>
            {active === "profile" && (
              <div className="space-y-5">
                <h2 className="text-3xl font-black">Account Basics</h2>
                <div className="flex items-center gap-5">
                  <div onClick={() => fileRef.current?.click()} className="w-24 h-24 rounded-full overflow-hidden cursor-pointer" style={{ background: "rgba(168,85,247,0.2)" }}>
                    {profile.profile_picture ? <img src={profile.profile_picture.startsWith("http") ? profile.profile_picture : `http://127.0.0.1:8000${profile.profile_picture}`} className="w-full h-full object-cover" loading="lazy" /> : null}
                  </div>
                  <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={uploadPicture} />
                  <div>
                    <p className="text-lg font-bold">@{profile.username}</p>
                    <p className="text-sm" style={{ color: "var(--text-dim)" }}>Public Profile: {form.is_public ? "On" : "Off"}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <input className="input" placeholder="Display Name" value={form.display_name} onChange={(e)=>setForm({...form,display_name:e.target.value})} />
                  <input className="input" placeholder="Website" value={form.website_url} onChange={(e)=>setForm({...form,website_url:e.target.value})} />
                  <input className="input" placeholder="City" value={form.city} onChange={(e)=>setForm({...form,city:e.target.value})} />
                  <input className="input" placeholder="State" value={form.state} onChange={(e)=>setForm({...form,state:e.target.value})} />
                </div>
                <textarea className="input w-full h-24" placeholder="Bio" value={form.bio} onChange={(e)=>setForm({...form,bio:e.target.value})} />
                <div className="flex items-center gap-6">
                  <label className="text-sm"><input type="checkbox" checked={form.is_public} onChange={(e)=>setForm({...form,is_public:e.target.checked})} /> Public discoverability</label>
                  <label className="text-sm"><input type="checkbox" checked={form.is_artist} onChange={(e)=>setForm({...form,is_artist:e.target.checked})} /> Artist Mode</label>
                </div>
              </div>
            )}

            {active === "preferences" && (
              <div className="space-y-6">
                <h2 className="text-3xl font-black">Listening Identity</h2>
                <div>
                  <p className="text-sm mb-2">Favorite Genres</p>
                  <div className="flex flex-wrap gap-2">
                    {genres.map((g) => {
                      const selected = form.listening_identity.favorite_genres.includes(g);
                      return <button key={g} onClick={()=>{
                        const arr = selected ? form.listening_identity.favorite_genres.filter((x:string)=>x!==g) : [...form.listening_identity.favorite_genres, g];
                        setForm({...form, listening_identity:{...form.listening_identity, favorite_genres: arr}});
                      }} className="px-3 py-2 rounded-full text-sm" style={{background:selected?"rgba(168,85,247,0.2)":"rgba(255,255,255,0.04)",border:"1px solid rgba(255,255,255,0.1)"}}>{g}</button>;
                    })}
                  </div>
                </div>
                <div>
                  <p className="text-sm">Energy Preference: {form.listening_identity.energy_preference}</p>
                  <input type="range" min={0} max={100} value={form.listening_identity.energy_preference} onChange={(e)=>setForm({...form,listening_identity:{...form.listening_identity,energy_preference:Number(e.target.value)}})} className="w-full" />
                </div>
                <div>
                  <p className="text-sm">Mood Preference: {form.listening_identity.mood_preference}</p>
                  <input type="range" min={0} max={100} value={form.listening_identity.mood_preference} onChange={(e)=>setForm({...form,listening_identity:{...form.listening_identity,mood_preference:Number(e.target.value)}})} className="w-full" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <input className="input" type="number" value={form.listening_identity.bpm_min} onChange={(e)=>setForm({...form,listening_identity:{...form.listening_identity,bpm_min:Number(e.target.value)}})} placeholder="Min BPM" />
                  <input className="input" type="number" value={form.listening_identity.bpm_max} onChange={(e)=>setForm({...form,listening_identity:{...form.listening_identity,bpm_max:Number(e.target.value)}})} placeholder="Max BPM" />
                </div>
                <label className="text-sm"><input type="checkbox" checked={form.listening_identity.explicit_allowed} onChange={(e)=>setForm({...form,listening_identity:{...form.listening_identity,explicit_allowed:e.target.checked}})} /> Allow explicit content</label>
              </div>
            )}

            {active === "discovery" && (
              <div className="space-y-6">
                <h2 className="text-3xl font-black">Discovery Preferences</h2>
                <div><p className="text-sm">Mainstream ↔ Underground: {form.discovery_preferences.mainstream_bias}</p><input type="range" min={0} max={100} value={form.discovery_preferences.mainstream_bias} onChange={(e)=>setForm({...form,discovery_preferences:{...form.discovery_preferences,mainstream_bias:Number(e.target.value)}})} className="w-full" /></div>
                <div><p className="text-sm">Experimental Tolerance: {form.discovery_preferences.experimental_tolerance}</p><input type="range" min={0} max={100} value={form.discovery_preferences.experimental_tolerance} onChange={(e)=>setForm({...form,discovery_preferences:{...form.discovery_preferences,experimental_tolerance:Number(e.target.value)}})} className="w-full" /></div>
                <div><p className="text-sm">Popularity Bias: {form.discovery_preferences.popularity_bias}</p><input type="range" min={0} max={100} value={form.discovery_preferences.popularity_bias} onChange={(e)=>setForm({...form,discovery_preferences:{...form.discovery_preferences,popularity_bias:Number(e.target.value)}})} className="w-full" /></div>
                <input className="input" placeholder="Region focus (Global, US, NY...)" value={form.discovery_preferences.region_focus} onChange={(e)=>setForm({...form,discovery_preferences:{...form.discovery_preferences,region_focus:e.target.value}})} />
              </div>
            )}

            {active === "appearance" && (
              <div className="space-y-6">
                <h2 className="text-3xl font-black">Appearance & Interface</h2>
                <div className="grid grid-cols-3 gap-2">
                  {(["compact","default","spacious"] as const).map((d) => (
                    <button key={d} onClick={() => {
                      const next = { ...form.interface_settings, density: d };
                      setForm({ ...form, interface_settings: next });
                      applyInterfaceSettings(next);
                    }} className="px-4 py-2 rounded-xl text-sm font-semibold" style={{background: form.interface_settings.density===d?"rgba(168,85,247,0.18)":"rgba(255,255,255,0.04)", border:"1px solid rgba(255,255,255,0.1)"}}>{d[0].toUpperCase()+d.slice(1)}</button>
                  ))}
                </div>

                <div>
                  <p className="text-sm">Track list spacing: {form.interface_settings.trackSpacing?.toFixed(2)}</p>
                  <input type="range" min={0.8} max={1.4} step={0.05} value={form.interface_settings.trackSpacing} onChange={(e)=>{ const next={...form.interface_settings,trackSpacing:Number(e.target.value)}; setForm({...form,interface_settings:next}); applyInterfaceSettings(next);} } className="w-full" />
                </div>
                <div>
                  <p className="text-sm">Panel gap scale: {form.interface_settings.panelGap?.toFixed(2)}</p>
                  <input type="range" min={0.75} max={1.5} step={0.05} value={form.interface_settings.panelGap} onChange={(e)=>{ const next={...form.interface_settings,panelGap:Number(e.target.value)}; setForm({...form,interface_settings:next}); applyInterfaceSettings(next);} } className="w-full" />
                </div>
                <div>
                  <p className="text-sm">Font scale: {(form.interface_settings.fontScale*16).toFixed(0)}px base</p>
                  <input type="range" min={0.75} max={1.25} step={0.05} value={form.interface_settings.fontScale} onChange={(e)=>{ const next={...form.interface_settings,fontScale:Number(e.target.value)}; setForm({...form,interface_settings:next}); applyInterfaceSettings(next);} } className="w-full" />
                </div>
                <div>
                  <p className="text-sm">Interface zoom: {(form.interface_settings.uiZoom*100).toFixed(0)}%</p>
                  <input type="range" min={0.8} max={1.25} step={0.05} value={form.interface_settings.uiZoom} onChange={(e)=>{ const next={...form.interface_settings,uiZoom:Number(e.target.value)}; setForm({...form,interface_settings:next}); applyInterfaceSettings(next);} } className="w-full" />
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {(["dark","pure-black","soft-dark","light"] as const).map((theme) => (
                    <button key={theme} onClick={() => { const next={...form.interface_settings,theme}; setForm({...form,interface_settings:next}); applyInterfaceSettings(next);} } className="px-3 py-2 rounded-xl text-xs font-semibold" style={{background: form.interface_settings.theme===theme?"rgba(168,85,247,0.18)":"rgba(255,255,255,0.04)", border:"1px solid rgba(255,255,255,0.1)"}}>{theme}</button>
                  ))}
                </div>
                <div className="p-3 rounded-xl text-sm" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)" }}>
                  Brand accent is fixed to Purple for consistency across all themes.
                </div>

                <label className="text-sm"><input type="checkbox" checked={form.interface_settings.performanceMode} onChange={(e)=>{ const next={...form.interface_settings,performanceMode:e.target.checked}; setForm({...form,interface_settings:next}); applyInterfaceSettings(next);} } /> Performance Mode (reduced animations/effects)</label>
              </div>
            )}

            {active === "privacy" && (
              <div className="space-y-4">
                <h2 className="text-3xl font-black">Privacy Controls</h2>
                <label className="block">Listening Visibility
                  <select className="input w-full" value={form.privacy_settings.listening_visibility} onChange={(e)=>setForm({...form,privacy_settings:{...form.privacy_settings,listening_visibility:e.target.value}})}>
                    <option value="public">Public</option><option value="followers">Followers</option><option value="private">Private</option>
                  </select>
                </label>
                <label className="block">Stats Visibility
                  <select className="input w-full" value={form.privacy_settings.stats_visibility} onChange={(e)=>setForm({...form,privacy_settings:{...form.privacy_settings,stats_visibility:e.target.value}})}>
                    <option value="public">Public</option><option value="followers">Followers</option><option value="private">Private</option>
                  </select>
                </label>
                <label className="block">Follower Visibility
                  <select className="input w-full" value={form.privacy_settings.follower_visibility} onChange={(e)=>setForm({...form,privacy_settings:{...form.privacy_settings,follower_visibility:e.target.value}})}>
                    <option value="public">Public</option><option value="followers">Followers</option><option value="private">Private</option>
                  </select>
                </label>
                <div className="flex gap-3 pt-2">
                  <button className="px-4 py-2 rounded-xl" style={{background:"rgba(255,255,255,0.08)"}}>Export Data</button>
                  <button className="px-4 py-2 rounded-xl" style={{background:"rgba(239,68,68,0.15)",color:"#fca5a5"}}>Delete Account</button>
                </div>
              </div>
            )}

            {active === "apps" && (
              <div className="space-y-4">
                <h2 className="text-3xl font-black">Platform Connections</h2>
                <label className="flex items-center justify-between p-4 rounded-xl" style={{background:"rgba(255,255,255,0.04)"}}><span>Spotify</span><input type="checkbox" checked={form.connected_apps.spotify} onChange={(e)=>setForm({...form,connected_apps:{...form.connected_apps,spotify:e.target.checked}})} /></label>
                <label className="flex items-center justify-between p-4 rounded-xl" style={{background:"rgba(255,255,255,0.04)"}}><span>Apple Music</span><input type="checkbox" checked={form.connected_apps.apple_music} onChange={(e)=>setForm({...form,connected_apps:{...form.connected_apps,apple_music:e.target.checked}})} /></label>
                <label className="flex items-center justify-between p-4 rounded-xl" style={{background:"rgba(255,255,255,0.04)"}}><span>SoundCloud</span><input type="checkbox" checked={form.connected_apps.soundcloud} onChange={(e)=>setForm({...form,connected_apps:{...form.connected_apps,soundcloud:e.target.checked}})} /></label>
              </div>
            )}

            {active === "artist" && (
              <div className="space-y-5">
                <h2 className="text-3xl font-black">Artist Mode</h2>
                {!form.is_artist ? <p style={{color:"var(--text-dim)"}}>Enable Artist Mode in Profile section to unlock Artist Studio controls.</p> : <>
                  <p className="text-sm" style={{ color: "var(--text-dim)" }}>Upload management, visibility defaults, AI sound identity, and growth recommendations.</p>
                  <label className="block">Default upload visibility
                    <select className="input w-full" value={form.artist_mode_settings.upload_visibility_default} onChange={(e)=>setForm({...form,artist_mode_settings:{...form.artist_mode_settings,upload_visibility_default:e.target.value}})}>
                      <option value="public">Public</option><option value="private">Private</option><option value="unlisted">Unlisted</option>
                    </select>
                  </label>
                  <label className="text-sm"><input type="checkbox" checked={form.artist_mode_settings.ai_sound_identity_enabled} onChange={(e)=>setForm({...form,artist_mode_settings:{...form.artist_mode_settings,ai_sound_identity_enabled:e.target.checked}})} /> AI-generated sound identity summaries</label>
                  <label className="text-sm"><input type="checkbox" checked={form.artist_mode_settings.growth_recommendations_enabled} onChange={(e)=>setForm({...form,artist_mode_settings:{...form.artist_mode_settings,growth_recommendations_enabled:e.target.checked}})} /> Growth recommendations from catalog analysis</label>
                  {streamStats && <div className="p-4 rounded-xl" style={{background:"rgba(255,255,255,0.04)"}}>Avg Monthly Streams: <strong>{profile.avg_monthly_streams}</strong></div>}
                </>}
              </div>
            )}

            <div className="pt-8">
              <button onClick={save} disabled={saving} className="px-8 py-3 rounded-xl text-sm font-bold" style={{ background: "linear-gradient(135deg,#a855f7,#7c3aed)", color: "white" }}>
                {saving ? "Saving..." : "Save Settings"}
              </button>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
