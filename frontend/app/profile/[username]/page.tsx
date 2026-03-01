"use client";

import { useEffect, useState } from "react";
import { playTrackGlobal } from "@/components/PlayableTrack";
import { api } from "@/lib/api";
import Nav from "@/components/Nav";
import { useRouter, useParams } from "next/navigation";

export default function PublicProfilePage() {
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [followLoading, setFollowLoading] = useState(false);
  const params = useParams();
  const router = useRouter();
  const username = params.username as string;

  useEffect(() => {
    if (!api.getToken()) { router.push("/login"); return; }
    loadProfile();
  }, [username]);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const data = await api.getUserProfile(username);
      setProfile(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const toggleFollow = async () => {
    if (!profile) return;
    setFollowLoading(true);
    try {
      if (profile.is_following) {
        await api.unfollowUser(profile.id);
        setProfile((p: any) => ({ ...p, is_following: false, follower_count: p.follower_count - 1 }));
      } else {
        await api.followUser(profile.id);
        setProfile((p: any) => ({ ...p, is_following: true, follower_count: p.follower_count + 1 }));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setFollowLoading(false);
    }
  };

  const formatNumber = (n: number) => {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
    return String(n);
  };

  if (loading) {
    return (
      <div className="min-h-screen noise" style={{ background: "var(--bg)" }}>
        <Nav />
        <div className="flex items-center justify-center h-[60vh]">
          <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen noise" style={{ background: "var(--bg)" }}>
        <Nav />
        <div className="text-center py-24">
          <h2 className="text-2xl font-bold mb-2">User Not Found</h2>
          <p style={{ color: "var(--text-dim)" }}>@{username} doesn't exist.</p>
        </div>
      </div>
    );
  }

  // Private profile
  if (!profile.is_public && profile.message) {
    return (
      <div className="min-h-screen noise" style={{ background: "var(--bg)" }}>
        <Nav />
        <div className="max-w-md mx-auto text-center py-24 px-8">
          <div className="w-20 h-20 rounded-full mx-auto mb-6 flex items-center justify-center text-2xl font-bold" style={{ background: "rgba(168,85,247,0.1)", border: "2px solid rgba(168,85,247,0.2)" }}>
            {profile.profile_picture ? (
              <img src={profile.profile_picture.startsWith("http") ? profile.profile_picture : `http://127.0.0.1:8000${profile.profile_picture}`} alt="" className="w-full h-full rounded-full object-cover" />
            ) : (
              <span style={{ color: "var(--accent)" }}>{(profile.display_name || "?")[0].toUpperCase()}</span>
            )}
          </div>
          <h2 className="text-xl font-bold mb-1">{profile.display_name}</h2>
          <p className="text-sm mb-4" style={{ color: "var(--text-dim)" }}>@{profile.username}</p>
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm" style={{ background: "rgba(255,255,255,0.04)", color: "var(--text-dim)" }}>
            🔒 This profile is private
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen noise" style={{ background: "var(--bg)" }}>
      <Nav />
      <div className="max-w-3xl mx-auto px-8 py-10">
        <div className="rounded-3xl p-8 animate-fade-up" style={{ background: "rgba(255,255,255,0.02)", border: "1px solid var(--card-border)" }}>
          <div className="flex items-start gap-6">
            {/* Avatar */}
            <div className="w-24 h-24 rounded-full overflow-hidden flex items-center justify-center text-3xl font-bold shrink-0"
              style={{ background: "linear-gradient(135deg, rgba(168,85,247,0.2), rgba(124,58,237,0.2))", border: "2px solid rgba(168,85,247,0.3)" }}>
              {profile.profile_picture ? (
                <img src={profile.profile_picture.startsWith("http") ? profile.profile_picture : `http://127.0.0.1:8000${profile.profile_picture}`} alt="" className="w-full h-full object-cover" />
              ) : (
                <span style={{ color: "var(--accent)" }}>{(profile.display_name || profile.username || "?")[0].toUpperCase()}</span>
              )}
            </div>

            <div className="flex-1">
              <div className="flex items-center gap-3 mb-1">
                <h1 className="text-2xl font-bold">{profile.display_name}</h1>
                {profile.artist_verified && (
                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "rgba(59,130,246,0.15)", color: "#3B82F6" }}>✓ Verified</span>
                )}
                {profile.is_artist && !profile.artist_verified && (
                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "rgba(168,85,247,0.15)", color: "var(--accent)" }}>Artist</span>
                )}
              </div>
              <p className="text-sm mb-3" style={{ color: "var(--text-dim)" }}>@{profile.username}</p>
              {profile.bio && <p className="text-sm mb-4" style={{ color: "var(--text-mid)" }}>{profile.bio}</p>}

              <div className="flex items-center gap-6 mb-4">
                <div className="text-center">
                  <p className="text-lg font-bold">{formatNumber(profile.follower_count)}</p>
                  <p className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-dim)" }}>Followers</p>
                </div>
                <div className="text-center">
                  <p className="text-lg font-bold">{formatNumber(profile.following_count)}</p>
                  <p className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-dim)" }}>Following</p>
                </div>
                <div className="text-center">
                  <p className="text-lg font-bold">{profile.upload_count}</p>
                  <p className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-dim)" }}>Tracks</p>
                </div>
                {profile.is_artist && (
                  <div className="text-center">
                    <p className="text-lg font-bold">{formatNumber(profile.avg_monthly_streams)}</p>
                    <p className="text-[10px] uppercase tracking-wider" style={{ color: "var(--text-dim)" }}>Avg Monthly Streams</p>
                  </div>
                )}
              </div>
            </div>

            {/* Follow + Message */}
            <div className="flex flex-col gap-2">
              <button
                onClick={toggleFollow}
                disabled={followLoading}
                className="px-6 py-2.5 rounded-xl text-sm font-semibold transition-all"
                style={{
                  background: profile.is_following ? "transparent" : "linear-gradient(135deg, #a855f7, #7c3aed)",
                  border: profile.is_following ? "1px solid rgba(255,255,255,0.15)" : "none",
                  color: profile.is_following ? "var(--text-mid)" : "white",
                }}
              >
                {followLoading ? "..." : profile.is_following ? "Following" : "Follow"}
              </button>
              <button
                onClick={() => router.push(`/messages?to=${profile.username}`)}
                className="px-6 py-2.5 rounded-xl text-sm font-semibold transition-all"
                style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.18)", color: "white" }}
              >
                Message
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
