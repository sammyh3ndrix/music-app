"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { playTrackGlobal } from "@/components/PlayableTrack";
import Nav from "@/components/Nav";
import { api } from "@/lib/api";
import { useSCPlayerStore, useSpotifyPlayerStore } from "@/lib/stores";

type ServiceFilter = "all" | "local" | "spotify" | "soundcloud" | "apple_music" | "deezer" | "youtube";
type CategoryTab = "all" | "playlists" | "songs" | "albums" | "people" | "podcasts" | "events";

const formatDuration = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
};

const formatPlaylistDuration = (ms: number) => {
  if (!ms || ms <= 0) return "";
  const totalMin = Math.round(ms / 60000);
  if (totalMin < 60) return `${totalMin} min`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
};

const SERVICE_COLORS: Record<string, { bg: string; border: string; accent: string; dim: string }> = {
  local:      { bg: "rgba(139,92,246,0.08)", border: "rgba(139,92,246,0.18)", accent: "#a855f7", dim: "rgba(139,92,246,0.15)" },
  spotify:    { bg: "rgba(30,215,96,0.06)",  border: "rgba(30,215,96,0.18)",  accent: "#1DB954", dim: "rgba(30,215,96,0.12)" },
  soundcloud:  { bg: "rgba(255,85,0,0.07)",   border: "rgba(255,85,0,0.18)",   accent: "#ff5500", dim: "rgba(255,85,0,0.12)" },
  apple_music: { bg: "rgba(252,60,68,0.07)",  border: "rgba(252,60,68,0.18)",  accent: "#FC3C44", dim: "rgba(252,60,68,0.12)" },
  deezer:      { bg: "rgba(160,51,255,0.07)",  border: "rgba(160,51,255,0.18)",  accent: "#A033FF", dim: "rgba(160,51,255,0.12)" },
  youtube:     { bg: "rgba(255,0,0,0.07)",     border: "rgba(255,0,0,0.18)",     accent: "#FF0000", dim: "rgba(255,0,0,0.12)" },
};

/* ── Icons (stroke-based, consistent 24x24 viewBox) ── */

function IconMusic({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  );
}

function IconPlaylist({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <line x1="8" y1="6" x2="21" y2="6" />
      <line x1="8" y1="12" x2="21" y2="12" />
      <line x1="8" y1="18" x2="21" y2="18" />
      <line x1="3" y1="6" x2="3.01" y2="6" />
      <line x1="3" y1="12" x2="3.01" y2="12" />
      <line x1="3" y1="18" x2="3.01" y2="18" />
    </svg>
  );
}

function IconDisc({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function IconUsers({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function IconPlay({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function IconPlus({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function IconChevron({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

function IconX({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function IconShare({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  );
}

function IconTrash({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  );
}

function IconCalendar({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

function IconUpload({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function IconSearch({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function IconHeart({ size = 16, filled = false }: { size?: number; filled?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  );
}

function IconGlobe({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  );
}

function IconLock({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function IconImport({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

type ImportProvider = "spotify" | "soundcloud" | "apple_music" | "deezer" | "youtube" | null;

const IMPORT_PROVIDERS: { id: ImportProvider & string; label: string; color: string; urlHint: string; pattern: RegExp }[] = [
  { id: "spotify", label: "Spotify", color: "#1DB954", urlHint: "https://open.spotify.com/playlist/...", pattern: /open\.spotify\.com\/playlist\/([a-zA-Z0-9]+)/ },
  { id: "soundcloud", label: "SoundCloud", color: "#FF5500", urlHint: "https://soundcloud.com/user/sets/playlist", pattern: /soundcloud\.com\/([^/]+\/sets\/[^?]+)/ },
  { id: "apple_music", label: "Apple Music", color: "#FC3C44", urlHint: "https://music.apple.com/us/playlist/name/pl.xxx", pattern: /music\.apple\.com\/[a-z]{2}\/playlist\/[^/]+\/(pl\.[a-zA-Z0-9]+)/ },
  { id: "deezer", label: "Deezer", color: "#A238FF", urlHint: "https://www.deezer.com/playlist/123456", pattern: /deezer\.com\/(?:[a-z]{2}\/)?playlist\/(\d+)/ },
  { id: "youtube", label: "YouTube", color: "#FF0000", urlHint: "https://www.youtube.com/playlist?list=...", pattern: /[?&]list=([a-zA-Z0-9_-]+)/ },
];

const ProviderIcon = ({ id, size = 28 }: { id: string; size?: number }) => {
  if (id === "spotify") return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>;
  if (id === "soundcloud") return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M1.175 12.225c-.051 0-.094.046-.101.1l-.233 2.154.233 2.105c.007.058.05.098.101.098.05 0 .09-.04.099-.098l.255-2.105-.27-2.154c-.009-.057-.05-.1-.1-.1m-.899.828c-.06 0-.091.038-.1.1L0 14.479l.176 1.317c.009.06.053.1.1.1.046 0 .09-.04.099-.1l.201-1.317-.201-1.326c-.009-.06-.053-.1-.1-.1m1.818-.744c-.063 0-.099.039-.108.1l-.213 2.07.213 2.063c.009.055.045.094.108.094.063 0 .108-.045.117-.1l.243-2.063-.243-2.069c-.009-.055-.054-.094-.117-.094m.824-.551c-.07 0-.117.047-.126.1l-.191 2.177.191 2.126c.009.063.056.109.126.109.063 0 .117-.046.126-.109l.221-2.126-.221-2.177c-.009-.052-.063-.1-.126-.1m.915-.339c-.072 0-.126.047-.135.109l-.158 2.36.158 2.257c.009.063.063.117.135.117.072 0 .126-.054.135-.117l.192-2.257-.192-2.36c-.009-.063-.063-.109-.135-.109m.977-.158c-.081 0-.135.054-.144.117l-.128 2.397.128 2.322c.009.072.063.126.144.126.072 0 .135-.054.144-.126l.158-2.322-.158-2.397c-.009-.063-.072-.117-.144-.117m1.01-.135c-.09 0-.153.063-.162.126l-.098 2.411.098 2.358c.009.081.072.135.162.135s.153-.054.162-.135l.12-2.358-.12-2.411c-.009-.063-.072-.126-.162-.126m1.06-.142c-.099 0-.162.063-.171.135l-.075 2.432.075 2.376c.009.081.072.144.171.144.09 0 .162-.063.171-.144l.098-2.376-.098-2.432c-.009-.072-.081-.135-.171-.135m1.073-.076c-.1 0-.171.072-.18.153l-.052 2.386.052 2.394c.009.09.08.153.18.153.099 0 .171-.063.18-.153l.072-2.394-.072-2.386c-.009-.081-.081-.153-.18-.153m1.12.011c-.108 0-.18.072-.189.162l-.03 2.264.03 2.358c.009.099.081.171.189.171.108 0 .18-.072.189-.171l.045-2.358-.045-2.264c-.009-.09-.081-.162-.189-.162m1.172.011c-.117 0-.198.081-.207.171l-.007 2.242.007 2.339c.009.108.09.18.207.18.108 0 .189-.072.207-.18l.022-2.34-.022-2.241c-.018-.09-.099-.171-.207-.171m3.057-.795c-.27 0-.531.036-.789.099a7.467 7.467 0 0 0-7.527-7.095c-.711 0-1.413.108-2.025.315-.243.09-.306.171-.306.342v13.851c0 .18.135.342.315.36h10.332A3.477 3.477 0 0 0 24 14.055a3.477 3.477 0 0 0-3.474-3.474"/></svg>;
  if (id === "apple_music") return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M23.994 6.124a9.23 9.23 0 0 0-.24-2.19c-.317-1.31-1.062-2.31-2.18-3.043A5.022 5.022 0 0 0 19.32.063a10.236 10.236 0 0 0-1.898-.06C16.505.001 15.588 0 14.665 0H9.335c-.92 0-1.838.001-2.757.003-.621 0-1.234.034-1.845.123-.88.128-1.691.42-2.401.895-1.117.731-1.862 1.732-2.18 3.043a9.345 9.345 0 0 0-.24 2.19C-.096 7.058-.072 7.993 0 8.928v6.144c.072.935.096 1.87.112 2.804.028.68.112 1.356.24 2.019.317 1.31 1.062 2.31 2.18 3.043a5.022 5.022 0 0 0 2.254.818c.611.089 1.224.123 1.845.123.92.002 1.838.003 2.757.003h5.33c.92 0 1.838-.001 2.757-.003.621 0 1.234-.034 1.845-.123.88-.128 1.691-.42 2.401-.895 1.117-.731 1.862-1.732 2.18-3.043a9.23 9.23 0 0 0 .24-2.19c.028-.935.052-1.87.024-2.804V8.928c.028-.935.004-1.87-.024-2.804zM17.5 17.5c0 .55-.45 1-1 1h-2.3l-.06.002a.807.807 0 0 1-.765-.567l-.028-.112-.007-.057V11.2l-.002-.026a.497.497 0 0 0-.167-.35.477.477 0 0 0-.286-.115l-.046-.002c-1.67 0-3.332.001-5 .003a.8.8 0 0 0-.747.533l-.028.112-.007.057v5.588c0 .55-.45 1-1 1H4.5c-.55 0-1-.45-1-1V6.5c0-.55.45-1 1-1h2.3l.06-.002a.807.807 0 0 1 .765.567l.028.112.007.057v5.516l.002.026a.497.497 0 0 0 .167.35.477.477 0 0 0 .286.115l.046.002c1.67 0 3.332-.001 5-.003a.8.8 0 0 0 .747-.533l.028-.112.007-.057V6.5c0-.55.45-1 1-1h1.557c.55 0 1 .45 1 1V17.5z"/></svg>;
  if (id === "deezer") return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><rect x="0" y="18" width="4" height="3" rx="0.5"/><rect x="5" y="18" width="4" height="3" rx="0.5"/><rect x="5" y="14" width="4" height="3" rx="0.5"/><rect x="10" y="18" width="4" height="3" rx="0.5"/><rect x="10" y="14" width="4" height="3" rx="0.5"/><rect x="10" y="10" width="4" height="3" rx="0.5"/><rect x="15" y="18" width="4" height="3" rx="0.5"/><rect x="15" y="14" width="4" height="3" rx="0.5"/><rect x="15" y="10" width="4" height="3" rx="0.5"/><rect x="15" y="6" width="4" height="3" rx="0.5"/><rect x="20" y="18" width="4" height="3" rx="0.5"/><rect x="20" y="14" width="4" height="3" rx="0.5"/><rect x="20" y="10" width="4" height="3" rx="0.5"/><rect x="20" y="6" width="4" height="3" rx="0.5"/><rect x="20" y="2" width="4" height="3" rx="0.5"/></svg>;
  if (id === "youtube") return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.546 12 3.546 12 3.546s-7.505 0-9.377.504A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.504 9.376.504 9.376.504s7.505 0 9.377-.504a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>;
  return null;
};

export default function LibraryPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [filter, setFilter] = useState<ServiceFilter>("all");
  const [category, setCategory] = useState<CategoryTab>("all");
  const [local, setLocal] = useState<any[]>([]);
  const [synced, setSynced] = useState<any[]>([]);
  const [selectedTile, setSelectedTile] = useState<any>(null);
  const [selectedDetail, setSelectedDetail] = useState<any>(null);
  const [shareUrl, setShareUrl] = useState("");

  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [cover, setCover] = useState("");
  const [visibility, setVisibility] = useState<"private" | "unlisted" | "public">("private");
  const [coverPreview, setCoverPreview] = useState<string>("");
  const [coverDragging, setCoverDragging] = useState(false);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showGenerate, setShowGenerate] = useState(false);

  useEffect(() => {
    if (category !== "all" && category !== "playlists") {
      setShowCreate(false);
      setShowImport(false);
      setShowGenerate(false);
    }
  }, [category]);
  const [genGenres, setGenGenres] = useState<string[]>([]);
  const [genSongCount, setGenSongCount] = useState(20);
  const [genPopularity, setGenPopularity] = useState(0.5);
  const [genName, setGenName] = useState("");
  const [genLoading, setGenLoading] = useState(false);
  const [importProvider, setImportProvider] = useState<ImportProvider>(null);
  const [importUrl, setImportUrl] = useState("");
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState("");
  const [importSuccess, setImportSuccess] = useState<{ name: string; track_count: number } | null>(null);
  const [songPage, setSongPage] = useState(0);
  const SONGS_PER_PAGE = 12;
  const [likedTracks, setLikedTracks] = useState<any[]>([]);
  const [likedAlbums, setLikedAlbums] = useState<any[]>([]);
  const [integrationStatus, setIntegrationStatus] = useState<any>(null);
  const [topArtists, setTopArtists] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Spotify song state
  const [spotifyTracks, setSpotifyTracks] = useState<any[]>([]);

  // SoundCloud state
  const [scProfile, setScProfile] = useState<any>(null);
  const [scLikes, setScLikes] = useState<any[]>([]);
  const [scTracks, setScTracks] = useState<any[]>([]);
  const [scPlaylists, setScPlaylists] = useState<any[]>([]);
  const [scFollowers, setScFollowers] = useState<any[]>([]);
  const [scFollowing, setScFollowing] = useState<any[]>([]);
  const [scLoading, setScLoading] = useState(false);

  // Apple Music, Deezer, YouTube state
  const [appleMusicPlaylists, setAppleMusicPlaylists] = useState<any[]>([]);
  const [deezerPlaylists, setDeezerPlaylists] = useState<any[]>([]);
  const [youtubePlaylists, setYoutubePlaylists] = useState<any[]>([]);

  const scPlay = useSCPlayerStore((s) => s.play);
  const scNowPlaying = useSCPlayerStore((s) => s.track);
  const spotifyPlay = useSpotifyPlayerStore((s) => s.play);
  const spotifyNowPlaying = useSpotifyPlayerStore((s) => s.track);

  const trackKey = (t: any) => String(t?.id || t?.spotify_id || `${t?.title || t?.name || ""}::${t?.artist || ""}`);
  const albumKey = (a: any) => String(a?.spotify_id || a?.id || `${a?.name || ""}::${a?.artist || ""}`);
  const emitLikesUpdated = () => { try { window.dispatchEvent(new CustomEvent("vault-likes-updated")); } catch {} };

  const handleCoverFile = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      setCover(dataUrl);
      setCoverPreview(dataUrl);
    };
    reader.readAsDataURL(file);
  }, []);

  const clearCover = () => {
    setCover("");
    setCoverPreview("");
    if (coverInputRef.current) coverInputRef.current.value = "";
  };

  const reloadLikes = () => {
    try {
      setLikedTracks(JSON.parse(localStorage.getItem("vault_pulse_likes_v1") || "[]"));
      setLikedAlbums(JSON.parse(localStorage.getItem("vault_album_likes_v1") || "[]"));
    } catch {}
  };

  const load = async () => {
    setLoading(true);
    try {
      const [s, l] = await Promise.all([api.spotifySyncedPlaylists().catch(() => ({ results: [] })), api.localPlaylists().catch(() => [])]);
      setSynced(s?.results || []);
      setLocal(l || []);
      try { setIntegrationStatus(await api.integrationsStatus()); } catch {}
      try { const a: any = await api.topArtists("medium_term", 12); setTopArtists(a?.artists || a?.items || a || []); } catch {}
      try {
        const [top, recent]: any[] = await Promise.all([
          api.topTracks("short_term", 50).catch(() => ({ tracks: [] })),
          api.recentlyPlayed(50).catch(() => ({ tracks: [] })),
        ]);
        const seen = new Set<string>();
        const combined: any[] = [];
        for (const t of [...(top?.tracks || []), ...(recent?.tracks || [])]) {
          if (!t?.spotify_id || seen.has(t.spotify_id)) continue;
          seen.add(t.spotify_id);
          combined.push(t);
        }
        setSpotifyTracks(combined);
      } catch {}
    } finally {
      setLoading(false);
    }
  };

  const loadSoundCloud = async () => {
    if (scLoading) return;
    setScLoading(true);
    try {
      const [profile, likes, tracks, playlists] = await Promise.all([
        api.soundcloudProfile().catch(() => null),
        api.soundcloudLikes().catch(() => ({ tracks: [] })),
        api.soundcloudTracks().catch(() => ({ tracks: [] })),
        api.soundcloudPlaylists().catch(() => ({ playlists: [] })),
      ]);
      setScProfile(profile);
      setScLikes(likes?.tracks || []);
      setScTracks(tracks?.tracks || []);
      setScPlaylists(playlists?.playlists || []);
    } catch {} finally { setScLoading(false); }
  };

  const loadScFollowers = async () => {
    if (scFollowers.length > 0) return;
    try { const d = await api.soundcloudFollowers(); setScFollowers(d?.followers || []); } catch {}
  };

  const loadScFollowing = async () => {
    if (scFollowing.length > 0) return;
    try { const d = await api.soundcloudFollowing(); setScFollowing(d?.following || []); } catch {}
  };

  useEffect(() => {
    load(); reloadLikes();
    const onStorage = (e: StorageEvent) => { if (!e.key || e.key === "vault_pulse_likes_v1" || e.key === "vault_album_likes_v1") reloadLikes(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener("vault-likes-updated", reloadLikes as any);
    return () => { window.removeEventListener("storage", onStorage); window.removeEventListener("vault-likes-updated", reloadLikes as any); };
  }, []);

  useEffect(() => {
    const scConn = integrationStatus?.soundcloud?.connected;
    const scExpired = integrationStatus?.soundcloud?.expired || integrationStatus?.soundcloud?.ok === false;
    if (scConn && !scExpired && scLikes.length === 0 && !scLoading) loadSoundCloud();

    // Load Apple Music, Deezer, YouTube playlists if connected
    if (integrationStatus?.apple_music?.connected && integrationStatus?.apple_music?.has_user_token) {
      api.appleMusicLibraryPlaylists().then((d: any) => setAppleMusicPlaylists(d?.playlists || [])).catch(() => {});
    }
    if (integrationStatus?.deezer?.connected) {
      api.deezerLibraryPlaylists().then((d: any) => setDeezerPlaylists(d?.playlists || [])).catch(() => {});
    }
    if (integrationStatus?.youtube?.connected) {
      api.youtubeLibraryPlaylists().then((d: any) => setYoutubePlaylists(d?.playlists || [])).catch(() => {});
    }
  }, [integrationStatus]);

  const scConnected = integrationStatus?.soundcloud?.connected;
  const spotifyConnected = integrationStatus?.spotify?.connected;
  const appleMusicConnected = integrationStatus?.apple_music?.connected;
  const deezerConnected = integrationStatus?.deezer?.connected;
  const youtubeConnected = integrationStatus?.youtube?.connected;

  // Build tile list (collections: playlists, albums, people)
  type Tile = { id: string; label: string; sub: string; service: "local" | "spotify" | "soundcloud" | "apple_music" | "deezer" | "youtube"; category: CategoryTab; artwork?: string; icon?: React.ReactNode; type: string; data?: any };
  const tiles: Tile[] = [];

  local.forEach((p) => {
    const dur = formatPlaylistDuration(p.duration_ms);
    const sub = dur ? `${p.track_count || 0} songs \u00b7 ${dur}` : `${p.track_count || 0} tracks`;
    tiles.push({ id: `local-${p.id}`, label: p.name, sub, service: "local", category: "playlists", type: "playlist", artwork: p.cover_image, data: p });
  });

  synced.forEach((p) => {
    const count = p.track_count ?? p.tracks?.total ?? 0;
    tiles.push({ id: `spotify-${p.id || p.spotify_id}`, label: p.name, sub: `${count} tracks`, service: "spotify", category: "playlists", type: "playlist", artwork: p.image || p.images?.[0]?.url || p.cover_image, data: p });
  });

  scPlaylists.forEach((p) => {
    const count = p.track_count || p.tracks?.length || 0;
    tiles.push({ id: `sc-pl-${p.id}`, label: p.title, sub: `${count} tracks`, service: "soundcloud", category: "playlists", type: "sc-playlist", artwork: p.artwork, data: p });
  });

  appleMusicPlaylists.forEach((p) => {
    tiles.push({ id: `am-pl-${p.id}`, label: p.name, sub: `${p.track_count || 0} tracks`, service: "apple_music", category: "playlists", type: "am-playlist", artwork: p.artwork_url, data: p });
  });

  deezerPlaylists.forEach((p) => {
    tiles.push({ id: `dz-pl-${p.id}`, label: p.name, sub: `${p.track_count || 0} tracks`, service: "deezer", category: "playlists", type: "dz-playlist", artwork: p.artwork_url, data: p });
  });

  youtubePlaylists.forEach((p) => {
    tiles.push({ id: `yt-pl-${p.id}`, label: p.name, sub: `${p.track_count || 0} tracks`, service: "youtube", category: "playlists", type: "yt-playlist", artwork: p.artwork_url, data: p });
  });

  likedAlbums.forEach((a, i) => {
    tiles.push({ id: `album-${a.id || a.spotify_id || i}`, label: a.name, sub: a.artist, service: "local", category: "albums", type: "album", artwork: a.artwork, data: a });
  });

  if (scConnected && scProfile?.followers > 0) {
    tiles.push({ id: "sc-followers", label: "Followers", sub: `${scProfile.followers.toLocaleString()} people`, service: "soundcloud", category: "people", type: "sc-followers",
      icon: <IconUsers size={22} /> });
  }

  if (scConnected && scProfile?.following > 0) {
    tiles.push({ id: "sc-following", label: "Following", sub: `${scProfile.following.toLocaleString()} people`, service: "soundcloud", category: "people", type: "sc-following",
      icon: <IconUsers size={22} /> });
  }

  type SongTile = { id: string; title: string; artist: string; artwork?: string; service: "local" | "spotify" | "soundcloud" | "apple_music" | "deezer" | "youtube"; data: any };
  const songTiles: SongTile[] = [];

  likedTracks.forEach((t, i) => {
    songTiles.push({ id: `liked-${t.id || t.spotify_id || i}`, title: t.title || t.name, artist: t.artist, artwork: t.artwork, service: "local", data: t });
  });

  if (spotifyConnected) {
    spotifyTracks.forEach((t) => {
      songTiles.push({ id: `spotify-${t.spotify_id}`, title: t.title, artist: t.artist, artwork: t.artwork, service: "spotify", data: t });
    });
  }

  if (scConnected) {
    scLikes.forEach((t) => {
      songTiles.push({ id: `sclike-${t.id}`, title: t.title, artist: t.artist, artwork: t.artwork, service: "soundcloud", data: t });
    });
    scTracks.forEach((t) => {
      songTiles.push({ id: `sctrack-${t.id}`, title: t.title, artist: t.artist, artwork: t.artwork, service: "soundcloud", data: t });
    });
  }

  const filteredSongs = songTiles.filter((s) => filter === "all" || s.service === filter);
  const filteredTiles = tiles.filter((t) =>
    (filter === "all" || t.service === filter) &&
    (category === "all" || t.category === category)
  );
  const showSongs = category === "songs" || category === "all";

  const openTile = async (tile: Tile) => {
    setShareUrl("");
    setSelectedTile(tile);
    if (tile.type === "playlist" && tile.service === "local" && tile.data?.id) {
      setSelectedDetail(await api.getPlaylist(tile.data.id));
    } else if (tile.type === "sc-followers") {
      await loadScFollowers();
      setSelectedDetail({ type: "sc-followers", items: scFollowers });
    } else if (tile.type === "sc-following") {
      await loadScFollowing();
      setSelectedDetail({ type: "sc-following", items: scFollowing });
    } else {
      setSelectedDetail(null);
    }
  };

  const closeTile = () => { setSelectedTile(null); setSelectedDetail(null); };

  const createPlaylist = async () => {
    if (!name.trim()) return;
    await api.createLocalPlaylist({ name, description: desc, cover_image: cover, is_public: visibility === "public", visibility, tracks: [] } as any);
    setName(""); setDesc(""); setCover(""); setCoverPreview(""); setShowCreate(false);
    await load();
  };

  const handleImport = async () => {
    if (!importProvider || !importUrl.trim()) return;
    const providerDef = IMPORT_PROVIDERS.find((p) => p.id === importProvider);
    if (!providerDef) return;
    const match = importUrl.match(providerDef.pattern);
    if (!match) { setImportError("Invalid URL format for " + providerDef.label); return; }
    const extractedId = importProvider === "soundcloud" ? importUrl.trim() : match[1];
    setImportLoading(true);
    setImportError("");
    setImportSuccess(null);
    try {
      const res = await api.importPlaylist(importProvider, importUrl, extractedId);
      if (res?.success) {
        setImportSuccess({ name: res.name, track_count: res.track_count });
        await load();
      } else {
        setImportError(res?.detail || "Import failed");
      }
    } catch (e: any) {
      setImportError(e?.message || e?.detail || "Import failed");
    } finally {
      setImportLoading(false);
    }
  };

  const closeImportModal = () => {
    setShowImport(false);
    setImportProvider(null);
    setImportUrl("");
    setImportError("");
    setImportSuccess(null);
    setImportLoading(false);
  };

  const deletePlaylist = async () => {
    if (!selectedTile?.data?.id) return;
    await api.deleteLocalPlaylist(selectedTile.data.id);
    closeTile(); await load();
  };

  const doShare = async () => {
    if (!selectedTile?.data?.id) return;
    const d = await api.sharePlaylist(selectedTile.data.id);
    setShareUrl(`${window.location.origin}${d.share_url}`);
  };

  /* Shared pill style helpers */
  const pill = (active: boolean) => ({
    background: active ? "rgba(255,255,255,.1)" : "transparent",
    color: active ? "var(--text-primary)" : "var(--text-secondary)",
  });
  const accentPill = (active: boolean) => ({
    background: active ? "rgba(139,92,246,.18)" : "transparent",
    color: active ? "var(--accent-primary)" : "var(--text-secondary)",
  });

  const CATEGORIES: [CategoryTab, string][] = [
    ["all", "All"],
    ["playlists", "Playlists"],
    ["songs", "Songs"],
    ["albums", "Albums"],
    ["people", "People"],
    ["podcasts", "Podcasts"],
    ["events", "Events"],
  ];

  const FILTERS: [ServiceFilter, string, string][] = [
    ["all", "All", "var(--text-primary)"],
    ["local", "Local", "#a855f7"],
    ["spotify", "Spotify", "#1DB954"],
    ["soundcloud", "SoundCloud", "#ff5500"],
    ["apple_music", "Apple Music", "#FC3C44"],
    ["deezer", "Deezer", "#A033FF"],
    ["youtube", "YouTube", "#FF0000"],
  ];

  return (
    <div style={{ minHeight: "100dvh", background: "var(--bg-primary)" }}>
      <Nav />

      <main className="library-page-container" style={{ maxWidth: 880, margin: "0 auto", padding: "24px 16px 120px" }}>

        {/* ─── Header ─── */}
        <h1 style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em", marginBottom: 4 }}>
          Library
        </h1>
        <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 24, lineHeight: 1.4 }}>
          Your music, all in one place
        </p>

        {/* ─── Category tabs (segmented control) ─── */}
        <div className="library-tab-bar" style={{
          display: "inline-flex", borderRadius: 10, padding: 3,
          background: "var(--bg-surface)", marginBottom: 16,
        }}>
          {CATEGORIES.map(([id, label]) => (
            <button key={id} onClick={() => { setCategory(id); setSongPage(0); }} style={{
              padding: "6px 16px", borderRadius: 8, fontSize: 13, fontWeight: 600,
              border: "none", cursor: "pointer", transition: "all .15s",
              background: category === id ? "var(--bg-elevated)" : "transparent",
              color: category === id ? "var(--text-primary)" : "var(--text-secondary)",
              boxShadow: category === id ? "0 1px 4px rgba(0,0,0,.25)" : "none",
              whiteSpace: "nowrap",
            }}>
              {label}
            </button>
          ))}
        </div>

        {/* ─── Filter bar ─── */}
        <div className="mobile-scroll-tabs" style={{
          display: "flex", alignItems: "center", gap: 6,
          marginBottom: 28, overflowX: "auto", paddingBottom: 4,
          scrollbarWidth: "none", WebkitOverflowScrolling: "touch",
        }}>
          {FILTERS.map(([id, label, color]) => (
            <button key={id} onClick={() => { setFilter(id); setSongPage(0); }} style={{
              flexShrink: 0, padding: "5px 12px", borderRadius: 20,
              fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer",
              whiteSpace: "nowrap", transition: "all .15s",
              ...(filter === id
                ? { background: id === "all" ? "rgba(255,255,255,.1)" : `${color}30`, color: id === "all" ? "var(--text-primary)" : color }
                : { background: "transparent", color: "var(--text-secondary)" }
              ),
            }}>
              {id !== "all" && (
                <span style={{
                  display: "inline-block", width: 8, height: 8, borderRadius: "50%",
                  background: color, marginRight: 6, verticalAlign: "middle",
                }} />
              )}
              {label}
            </button>
          ))}

        </div>

        {/* ─── Playlist action buttons ─── */}
        {(category === "all" || category === "playlists") && (
        <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
          <button onClick={() => { setShowImport(true); setShowCreate(false); setShowGenerate(false); }} style={{
            display: "inline-flex", alignItems: "center", gap: 5,
            padding: "7px 16px", borderRadius: 20,
            fontSize: 12, fontWeight: 600, cursor: "pointer",
            background: "rgba(59,130,246,.1)", color: "#3b82f6",
            border: "1px solid rgba(59,130,246,.25)", transition: "all .15s",
            whiteSpace: "nowrap",
          }}>
            <IconImport size={12} />
            Import Playlist
          </button>

          <button onClick={() => { setShowCreate(!showCreate); setShowImport(false); setShowGenerate(false); }} style={{
            display: "inline-flex", alignItems: "center", gap: 5,
            padding: "7px 16px", borderRadius: 20,
            fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer",
            background: showCreate ? "rgba(139,92,246,.25)" : "rgba(139,92,246,.1)",
            color: "var(--accent-primary)", transition: "all .15s",
            whiteSpace: "nowrap",
          }}>
            <IconPlus size={12} />
            New Playlist
          </button>

          <button onClick={() => { setShowGenerate(!showGenerate); setShowCreate(false); setShowImport(false); }} style={{
            display: "inline-flex", alignItems: "center", gap: 5,
            padding: "7px 16px", borderRadius: 20,
            fontSize: 12, fontWeight: 600, border: "none", cursor: "pointer",
            background: showGenerate ? "rgba(16,185,129,.25)" : "rgba(16,185,129,.1)",
            color: "#10b981", transition: "all .15s",
            whiteSpace: "nowrap",
          }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2v4m0 12v4M2 12h4m12 0h4M4.93 4.93l2.83 2.83m8.48 8.48l2.83 2.83M4.93 19.07l2.83-2.83m8.48-8.48l2.83-2.83"/></svg>
            Generate Playlist
          </button>
        </div>
        )}

        {/* ─── Create playlist form ─── */}
        {showCreate && (
          <div style={{
            borderRadius: 14, padding: 16, marginBottom: 24,
            background: "var(--bg-surface)",
            border: "1px solid rgba(148,163,184,.06)",
          }}>
            <div className="library-playlist-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Playlist name"
                style={{
                  width: "100%", padding: "8px 14px", borderRadius: 10, fontSize: 13,
                  background: "var(--bg-elevated)", border: "1px solid rgba(148,163,184,.08)",
                  color: "var(--text-primary)", outline: "none",
                }} />
              <div
                onDragOver={(e) => { e.preventDefault(); setCoverDragging(true); }}
                onDragLeave={() => setCoverDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setCoverDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleCoverFile(file);
                }}
                onClick={() => coverInputRef.current?.click()}
                style={{
                  width: "100%", borderRadius: 10, cursor: "pointer",
                  border: coverDragging
                    ? "2px dashed var(--accent-primary)"
                    : "2px dashed rgba(148,163,184,.15)",
                  background: coverDragging ? "rgba(139,92,246,.06)" : "var(--bg-elevated)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  gap: 8, padding: coverPreview ? "4px" : "8px 14px",
                  transition: "all .15s", position: "relative", overflow: "hidden",
                  minHeight: 38,
                }}
              >
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleCoverFile(file);
                  }}
                  style={{ display: "none" }}
                />
                {coverPreview ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 8, width: "100%" }}>
                    <img src={coverPreview} alt="Cover" style={{
                      width: 30, height: 30, borderRadius: 6, objectFit: "cover", flexShrink: 0,
                    }} />
                    <span style={{ fontSize: 12, color: "var(--text-secondary)", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      Cover selected
                    </span>
                    <button
                      onClick={(e) => { e.stopPropagation(); clearCover(); }}
                      style={{
                        background: "rgba(239,68,68,.1)", border: "none", borderRadius: 6,
                        padding: "4px 8px", fontSize: 11, fontWeight: 600,
                        color: "#f87171", cursor: "pointer", flexShrink: 0,
                      }}
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <>
                    <IconUpload size={14} />
                    <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>
                      Drop or click for cover
                    </span>
                  </>
                )}
              </div>
            </div>
            <input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description"
              style={{
                width: "100%", padding: "8px 14px", borderRadius: 10, fontSize: 13,
                background: "var(--bg-elevated)", border: "1px solid rgba(148,163,184,.08)",
                color: "var(--text-primary)", outline: "none", marginBottom: 10,
                boxSizing: "border-box",
              }} />
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
              {(["private", "unlisted", "public"] as const).map((v) => (
                <button key={v} onClick={() => setVisibility(v)} style={{
                  padding: "6px 14px", borderRadius: 8, fontSize: 12, fontWeight: 600,
                  border: "none", cursor: "pointer", transition: "all .15s", textTransform: "capitalize",
                  ...accentPill(visibility === v),
                }}>
                  {v}
                </button>
              ))}
              <span style={{ flex: 1 }} />
              <button onClick={createPlaylist} style={{
                padding: "7px 20px", borderRadius: 8, fontSize: 13, fontWeight: 700,
                border: "none", cursor: "pointer",
                background: "var(--accent-primary)", color: "#fff",
              }}>
                Create
              </button>
            </div>
          </div>
        )}

        {/* ─── Loading skeleton ─── */}
        {loading && (
          <div className="animate-pulse">
            <div style={{ height: 10, width: 80, borderRadius: 5, background: "var(--bg-surface)", marginBottom: 16 }} />
            <div className="library-content-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 16 }}>
              {[0,1,2,3,4,5].map((i) => (
                <div key={i}>
                  <div style={{ width: "100%", aspectRatio: "1", borderRadius: 12, background: "var(--bg-surface)", marginBottom: 8 }} />
                  <div style={{ height: 10, width: "70%", borderRadius: 5, background: "var(--bg-surface)", marginBottom: 6 }} />
                  <div style={{ height: 8, width: "50%", borderRadius: 4, background: "var(--bg-surface)" }} />
                </div>
              ))}
            </div>
          </div>
        )}

        {!loading && (
          <>
            {/* ═══ PLAYLISTS ═══ */}
            {(category === "all" || category === "playlists") && (() => {
              const plTiles = filteredTiles.filter((t) => t.category === "playlists");
              if (plTiles.length === 0) return null;
              return (
                <section style={{ marginBottom: 32 }}>
                  {category === "all" && <SectionLabel icon={<IconPlaylist size={13} />} text="Playlists" />}
                  {category === "all" ? (
                    <HorizontalScroll>
                      {plTiles.map((tile) => <CollectionCard key={tile.id} tile={tile} onOpen={openTile} scPlay={scPlay} />)}
                    </HorizontalScroll>
                  ) : (
                    <div className="library-content-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 16 }}>
                      {plTiles.map((tile) => <CollectionCard key={tile.id} tile={tile} onOpen={openTile} scPlay={scPlay} />)}
                    </div>
                  )}
                </section>
              );
            })()}

            {/* ═══ SONGS ═══ */}
            {(category === "all" || category === "songs") && filteredSongs.length > 0 && (() => {
              const totalPages = Math.ceil(filteredSongs.length / SONGS_PER_PAGE);
              const page = Math.min(songPage, totalPages - 1);
              const pageSongs = filteredSongs.slice(page * SONGS_PER_PAGE, (page + 1) * SONGS_PER_PAGE);
              return (
                <section style={{ marginBottom: 32 }}>
                  {category === "all" && <SectionLabel icon={<IconMusic size={13} />} text="Songs" />}
                  <SongGrid songs={pageSongs} scNowPlaying={scNowPlaying} scPlay={scPlay} spotifyPlay={spotifyPlay} spotifyNowPlaying={spotifyNowPlaying} />
                  {totalPages > 1 && (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, marginTop: 16 }}>
                      <button onClick={() => setSongPage(Math.max(0, page - 1))} disabled={page === 0}
                        style={{
                          width: 36, height: 36, borderRadius: "50%", border: "none", cursor: page === 0 ? "default" : "pointer",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          background: "var(--bg-surface)", color: "var(--text-secondary)",
                          opacity: page === 0 ? 0.3 : 1, transition: "all .15s",
                        }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="15,18 9,12 15,6"/></svg>
                      </button>
                      <span style={{ fontSize: 13, fontWeight: 500, color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>
                        {page + 1} / {totalPages}
                      </span>
                      <button onClick={() => setSongPage(Math.min(totalPages - 1, page + 1))} disabled={page >= totalPages - 1}
                        style={{
                          width: 36, height: 36, borderRadius: "50%", border: "none", cursor: page >= totalPages - 1 ? "default" : "pointer",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          background: "var(--bg-surface)", color: "var(--text-secondary)",
                          opacity: page >= totalPages - 1 ? 0.3 : 1, transition: "all .15s",
                        }}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><polyline points="9,18 15,12 9,6"/></svg>
                      </button>
                    </div>
                  )}
                </section>
              );
            })()}

            {/* ═══ ALBUMS ═══ */}
            {(category === "all" || category === "albums") && (() => {
              const albumTiles = filteredTiles.filter((t) => t.category === "albums");
              if (albumTiles.length === 0) return null;
              return (
                <section style={{ marginBottom: 32 }}>
                  {category === "all" && <SectionLabel icon={<IconDisc size={13} />} text="Albums" />}
                  {category === "all" ? (
                    <HorizontalScroll>
                      {albumTiles.map((tile) => <CollectionCard key={tile.id} tile={tile} onOpen={openTile} scPlay={scPlay} />)}
                    </HorizontalScroll>
                  ) : (
                    <div className="library-content-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 16 }}>
                      {albumTiles.map((tile) => <CollectionCard key={tile.id} tile={tile} onOpen={openTile} scPlay={scPlay} />)}
                    </div>
                  )}
                </section>
              );
            })()}

            {/* ═══ PEOPLE ═══ */}
            {(category === "all" || category === "people") && (() => {
              const peopleTiles = filteredTiles.filter((t) => t.category === "people");
              if (peopleTiles.length === 0) return null;
              return (
                <section style={{ marginBottom: 32 }}>
                  {category === "all" && <SectionLabel icon={<IconUsers size={13} />} text="People" />}
                  <div className="library-content-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 16 }}>
                    {peopleTiles.map((tile) => <CollectionCard key={tile.id} tile={tile} onOpen={openTile} scPlay={scPlay} />)}
                  </div>
                </section>
              );
            })()}

            {/* ═══ PODCASTS ═══ */}
            {(category === "podcasts") && (
              <div style={{
                display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                padding: "80px 24px", textAlign: "center",
              }}>
                <div style={{
                  width: 72, height: 72, borderRadius: 20,
                  background: "rgba(139,92,246,.12)", display: "flex", alignItems: "center", justifyContent: "center",
                  marginBottom: 20,
                }}>
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--accent-primary)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                    <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                    <line x1="12" y1="19" x2="12" y2="23" />
                    <line x1="8" y1="23" x2="16" y2="23" />
                  </svg>
                </div>
                <h3 style={{ fontSize: 18, fontWeight: 700, color: "var(--text-primary)", margin: "0 0 6px" }}>
                  Podcasts
                </h3>
                <p style={{ fontSize: 14, fontWeight: 600, color: "var(--accent-primary)", margin: "0 0 8px" }}>
                  Coming Soon
                </p>
                <p style={{ fontSize: 13, color: "var(--text-secondary)", margin: 0, maxWidth: 300, lineHeight: 1.5 }}>
                  Your favorite podcasts and episodes will appear here.
                </p>
              </div>
            )}

            {/* ═══ EVENTS ═══ */}
            {(category === "events") && (
              <EventsTab />
            )}

            {/* ═══ Synced Libraries row ═══ */}
            {category !== "events" && category !== "podcasts" && <section style={{ marginBottom: 32 }}>
              <SectionLabel icon={<svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 4 23 10 17 10" /><polyline points="1 20 1 14 7 14" /><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" /></svg>} text="Synced Libraries" />
              <div style={{ borderRadius: 14, overflow: "hidden", background: "var(--bg-surface)" }}>
                {[
                  { name: "Spotify", color: "#1DB954", connected: spotifyConnected, sub: spotifyConnected ? `${synced.length} playlists` : "Not connected",
                    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="white"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>,
                    action: () => setFilter("spotify") },
                  { name: "SoundCloud", color: "#FF5500", connected: scConnected, sub: scConnected ? `${scTracks.length} tracks` : "Not connected",
                    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round"><path d="M3 18v-6m4 6v-8m4 8V4m4 14V8m4 10v-4"/></svg>,
                    action: scConnected ? () => setFilter("soundcloud") : () => router.push("/profile?tab=apps") },
                  { name: "Apple Music", color: "#FC3C44", connected: appleMusicConnected, sub: appleMusicConnected ? `${appleMusicPlaylists.length} playlists` : "Not connected",
                    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="white"><path d="M23.994 6.124a9.23 9.23 0 0 0-.24-2.19c-.317-1.31-1.062-2.31-2.18-3.043a5.022 5.022 0 0 0-1.877-.726 10.496 10.496 0 0 0-1.564-.15c-.073-.005-.148-.01-.22-.015H6.117c-.13.007-.26.013-.39.02a9.51 9.51 0 0 0-1.657.17A4.886 4.886 0 0 0 2.07 1.24C1.043 1.93.378 2.858.135 4.04A9.173 9.173 0 0 0 .003 5.67v12.66c.01.15.017.3.03.45a9.332 9.332 0 0 0 .24 2.19c.317 1.31 1.062 2.31 2.18 3.043a5.022 5.022 0 0 0 1.877.726c.513.1 1.035.145 1.564.15.22.01.44.013.66.013h11.81c.22 0 .44-.003.66-.013a10.5 10.5 0 0 0 1.564-.15 5.022 5.022 0 0 0 1.877-.726c1.118-.733 1.863-1.733 2.18-3.043.17-.7.23-1.416.24-2.19.01-.15.017-.3.03-.45V6.574c-.013-.15-.02-.3-.03-.45zM17.43 17.584c0 .182-.032.355-.096.516a1.343 1.343 0 0 1-.766.82c-.243.108-.502.164-.764.163-.015 0-.03-.002-.044-.003-.263-.01-.52-.062-.766-.155a3.05 3.05 0 0 1-.778-.434 2.447 2.447 0 0 1-.554-.597 1.335 1.335 0 0 1-.213-.734 1.34 1.34 0 0 1 .397-.958c.253-.26.572-.445.922-.537.206-.055.415-.094.626-.119.213-.025.427-.04.64-.048V9.964L11.3 10.87v7.04c0 .2-.035.393-.104.574a1.343 1.343 0 0 1-.766.82c-.243.108-.502.164-.764.163-.015 0-.03-.002-.044-.003a2.54 2.54 0 0 1-.766-.155 3.051 3.051 0 0 1-.778-.434 2.447 2.447 0 0 1-.554-.597 1.335 1.335 0 0 1-.213-.734 1.34 1.34 0 0 1 .397-.958c.253-.26.572-.445.922-.537.206-.055.415-.094.626-.119.213-.025.427-.04.64-.048V7.49c0-.228.04-.44.12-.633.08-.192.2-.36.354-.497.153-.137.335-.24.538-.3.204-.062.42-.075.636-.04l5.766-1.1c.164-.032.327-.025.488.02.16.046.304.13.423.243.12.113.21.254.268.413.057.159.087.327.087.504v11.484z"/></svg>,
                    action: appleMusicConnected ? () => setFilter("apple_music") : () => router.push("/profile?tab=apps") },
                  { name: "Deezer", color: "#A033FF", connected: deezerConnected, sub: deezerConnected ? `${deezerPlaylists.length} playlists` : "Not connected",
                    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="white"><rect x="0" y="18" width="4" height="4"/><rect x="6" y="18" width="4" height="4"/><rect x="6" y="13" width="4" height="4"/><rect x="12" y="18" width="4" height="4"/><rect x="12" y="13" width="4" height="4"/><rect x="12" y="8" width="4" height="4"/><rect x="18" y="18" width="4" height="4"/><rect x="18" y="13" width="4" height="4"/><rect x="18" y="8" width="4" height="4"/><rect x="18" y="3" width="4" height="4"/></svg>,
                    action: deezerConnected ? () => setFilter("deezer") : () => router.push("/profile?tab=apps") },
                  { name: "YouTube", color: "#FF0000", connected: youtubeConnected, sub: youtubeConnected ? `${youtubePlaylists.length} playlists` : "Not connected",
                    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="white"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>,
                    action: youtubeConnected ? () => setFilter("youtube") : () => router.push("/profile?tab=apps") },
                ].map((p, i, arr) => (
                  <button
                    key={p.name}
                    onClick={p.action}
                    style={{
                      width: "100%", display: "flex", alignItems: "center", gap: 12,
                      padding: "10px 14px", textAlign: "left" as const,
                      background: "none", border: "none",
                      borderBottom: i < arr.length - 1 ? "1px solid rgba(148,163,184,.06)" : "none",
                      cursor: "pointer", color: "var(--text-primary)", transition: "background .12s",
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-elevated)"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                  >
                    <div style={{
                      width: 36, height: 36, borderRadius: 8, flexShrink: 0,
                      background: p.color, display: "flex", alignItems: "center", justifyContent: "center",
                    }}>
                      {p.icon}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <p style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
                        {p.name}
                      </p>
                      <p style={{
                        fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3,
                        color: p.connected ? p.color : "var(--text-secondary)",
                      }}>
                        {p.sub}
                      </p>
                    </div>
                    {p.connected && (
                      <span style={{ width: 8, height: 8, borderRadius: "50%", flexShrink: 0, background: p.color, boxShadow: `0 0 8px ${p.color}60` }} />
                    )}
                    <span style={{ flexShrink: 0, color: "var(--text-secondary)", opacity: 0.4 }}>
                      <IconChevron size={14} />
                    </span>
                  </button>
                ))}
              </div>
            </section>}

            {/* ═══ Empty state ═══ */}
            {category !== "events" && category !== "podcasts" && filteredTiles.length === 0 && filteredSongs.length === 0 && (
              <EmptyBlock
                icon={filter === "soundcloud" && !scConnected ? <IconMusic size={24} /> : <IconSearch size={24} />}
                title={filter === "soundcloud" && !scConnected ? "Connect SoundCloud" : "No items to show"}
                desc={filter === "soundcloud" && !scConnected ? "Connect your SoundCloud account to see your music here." : "Try adjusting your filters or add some music."}
                action={filter === "soundcloud" && !scConnected ? (
                  <button onClick={() => router.push("/profile?tab=apps")} style={{
                    fontSize: 13, fontWeight: 600, padding: "8px 20px", borderRadius: 8,
                    background: "#ff5500", color: "#fff", border: "none", cursor: "pointer",
                  }}>
                    Connect SoundCloud
                  </button>
                ) : undefined}
              />
            )}
          </>
        )}

        {/* ═══ DETAIL PANEL (selected tile) ═══ */}
        {selectedTile && (
          <PlaylistDetailModal
            selectedTile={selectedTile}
            selectedDetail={selectedDetail}
            setSelectedDetail={setSelectedDetail}
            shareUrl={shareUrl}
            closeTile={closeTile}
            doShare={doShare}
            deletePlaylist={deletePlaylist}
            trackKey={trackKey}
            scNowPlaying={scNowPlaying}
            scPlay={scPlay}
            scFollowers={scFollowers}
            scFollowing={scFollowing}
          />
        )}
      </main>

      {/* ─── Generate Playlist Modal ─── */}
      {showGenerate && (
        <div onClick={() => setShowGenerate(false)} style={{
          position: "fixed", inset: 0, zIndex: 100, background: "rgba(0,0,0,.6)",
          backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16,
        }}>
          <div onClick={(e) => e.stopPropagation()} style={{
            width: "100%", maxWidth: 520, maxHeight: "85vh", overflowY: "auto",
            borderRadius: 20, padding: 28,
            background: "linear-gradient(165deg, var(--bg-surface) 0%, var(--bg-primary) 100%)",
            border: "1px solid rgba(16,185,129,.25)",
            boxShadow: "0 0 40px rgba(16,185,129,.1), 0 16px 32px rgba(0,0,0,.4)",
          }}>
            {/* Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              <div>
                <h3 style={{ fontSize: 18, fontWeight: 700 }}>Generate Playlist</h3>
                <p style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 2 }}>AI-powered playlist based on your preferences</p>
              </div>
              <button onClick={() => setShowGenerate(false)} style={{ background: "none", border: "none", color: "var(--text-dim)", cursor: "pointer", fontSize: 18, padding: 4 }}>✕</button>
            </div>

            {/* Playlist name */}
            <div style={{ marginBottom: 20 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 6, display: "block" }}>Playlist Name</label>
              <input
                type="text"
                value={genName}
                onChange={(e) => setGenName(e.target.value)}
                placeholder="e.g. Late Night R&B Mix"
                style={{
                  width: "100%", padding: "10px 14px", borderRadius: 10, fontSize: 13,
                  background: "rgba(255,255,255,.05)", border: "1px solid rgba(255,255,255,.10)",
                  color: "var(--text-primary)", outline: "none", transition: "border .15s",
                }}
                onFocus={(e) => e.currentTarget.style.borderColor = "rgba(16,185,129,.4)"}
                onBlur={(e) => e.currentTarget.style.borderColor = "rgba(255,255,255,.10)"}
              />
              <p style={{ fontSize: 10, color: "var(--text-dim)", marginTop: 4 }}>Leave empty for auto-generated name</p>
            </div>

            {/* Genre multi-select */}
            <div style={{ marginBottom: 20 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 8, display: "block" }}>Genres</label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {["R&B", "Hip-Hop", "Pop", "Indie", "Rock", "Electronic", "Jazz", "Soul", "Alternative", "Latin", "Country", "Classical", "Metal", "Funk", "Reggae", "Afrobeats"].map((g) => (
                  <button key={g} onClick={() => setGenGenres((prev) => prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g])} style={{
                    padding: "5px 12px", borderRadius: 16, fontSize: 11, fontWeight: 600,
                    background: genGenres.includes(g) ? "rgba(16,185,129,.2)" : "rgba(255,255,255,.05)",
                    border: `1px solid ${genGenres.includes(g) ? "rgba(16,185,129,.4)" : "rgba(255,255,255,.08)"}`,
                    color: genGenres.includes(g) ? "#10b981" : "var(--text-secondary)",
                    cursor: "pointer", transition: "all .15s",
                  }}>{g}</button>
                ))}
              </div>
            </div>

            {/* Song count */}
            <div style={{ marginBottom: 20 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 8, display: "block" }}>
                Number of Songs: <span style={{ color: "#10b981", fontWeight: 700 }}>{genSongCount}</span>
              </label>
              <input type="range" min={5} max={50} step={5} value={genSongCount} onChange={(e) => setGenSongCount(Number(e.target.value))}
                style={{ width: "100%", accentColor: "#10b981" }} />
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--text-dim)" }}>
                <span>5</span><span>25</span><span>50</span>
              </div>
            </div>

            {/* Popularity slider */}
            <div style={{ marginBottom: 24 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 8, display: "block" }}>
                Popularity
              </label>
              <input type="range" min={0} max={1} step={0.1} value={genPopularity} onChange={(e) => setGenPopularity(Number(e.target.value))}
                style={{ width: "100%", accentColor: "#10b981" }} />
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--text-dim)" }}>
                <span>Underground</span><span>Mixed</span><span>Mainstream</span>
              </div>
            </div>

            {/* Generate button */}
            <button
              onClick={async () => {
                setGenLoading(true);
                try {
                  await api.generatePlaylist(genGenres, genSongCount, genPopularity, genName.trim() || undefined);
                  setShowGenerate(false);
                  setGenGenres([]);
                  setGenName("");
                  await load();
                } catch (e: any) {
                  alert(e?.message || "Failed to generate playlist");
                } finally {
                  setGenLoading(false);
                }
              }}
              disabled={genLoading || genGenres.length === 0}
              style={{
                width: "100%", padding: "12px 0", borderRadius: 12, fontSize: 14, fontWeight: 700,
                background: genGenres.length > 0 ? "linear-gradient(135deg, #10b981, #059669)" : "rgba(16,185,129,.15)",
                border: "none", color: genGenres.length > 0 ? "#fff" : "rgba(255,255,255,.3)",
                cursor: genGenres.length > 0 ? "pointer" : "default", transition: "all .2s",
                boxShadow: genGenres.length > 0 ? "0 4px 20px rgba(16,185,129,.3)" : "none",
              }}
            >
              {genLoading ? "Generating..." : `Generate ${genSongCount} Songs`}
            </button>

            <p style={{ fontSize: 10, color: "var(--text-dim)", textAlign: "center", marginTop: 10 }}>
              Select at least one genre to generate
            </p>
          </div>
        </div>
      )}

      {/* ─── Import Playlist Modal ─── */}
      {showImport && (
        <div onClick={closeImportModal} style={{
          position: "fixed", inset: 0, zIndex: 9999,
          background: "rgba(0,0,0,0.7)", backdropFilter: "blur(8px)",
          display: "flex", alignItems: "center", justifyContent: "center",
          padding: 16,
        }}>
          <div onClick={(e) => e.stopPropagation()} className="glass animate-fade-up" style={{
            width: "100%", maxWidth: 500, borderRadius: 20, padding: 28,
            background: "var(--bg-elevated)", border: "1px solid rgba(148,163,184,.08)",
            position: "relative",
          }}>
            {/* Close button */}
            <button onClick={closeImportModal} style={{
              position: "absolute", top: 16, right: 16, background: "rgba(148,163,184,.08)",
              border: "none", borderRadius: 8, padding: 6, cursor: "pointer", color: "var(--text-secondary)",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <IconX size={16} />
            </button>

            <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 4, letterSpacing: "-0.02em" }}>
              Import Playlist
            </h2>
            <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 20 }}>
              Bring your playlists from other platforms
            </p>

            {/* Provider cards */}
            <div style={{ display: "flex", gap: 10, marginBottom: 24, flexWrap: "wrap", justifyContent: "center" }}>
              {IMPORT_PROVIDERS.map((p) => (
                <button key={p.id} onClick={() => { setImportProvider(p.id as ImportProvider); setImportUrl(""); setImportError(""); setImportSuccess(null); }} style={{
                  width: 80, height: 80, borderRadius: 16, border: importProvider === p.id ? `2px solid ${p.color}` : "1px solid rgba(148,163,184,.08)",
                  background: importProvider === p.id ? `${p.color}15` : "var(--bg-surface)",
                  cursor: "pointer", display: "flex", flexDirection: "column" as const,
                  alignItems: "center", justifyContent: "center", gap: 6, transition: "all .15s",
                }}>
                  <span style={{ color: p.color }}>
                    <ProviderIcon id={p.id} size={24} />
                  </span>
                  <span style={{ fontSize: 10, fontWeight: 600, color: importProvider === p.id ? p.color : "var(--text-secondary)" }}>
                    {p.label}
                  </span>
                </button>
              ))}
            </div>

            {/* URL input + Import */}
            {importProvider && !importSuccess && (() => {
              const prov = IMPORT_PROVIDERS.find((p) => p.id === importProvider)!;
              const comingSoon = importProvider === "soundcloud" || importProvider === "apple_music";
              if (comingSoon) {
                return (
                  <div style={{ textAlign: "center" as const, padding: "24px 0" }}>
                    <div style={{ fontSize: 36, marginBottom: 12, opacity: 0.4 }}>
                      <ProviderIcon id={prov.id} size={48} />
                    </div>
                    <p style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>{prov.label} Import</p>
                    <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>Coming soon</p>
                  </div>
                );
              }
              return (
                <div>
                  <input
                    value={importUrl}
                    onChange={(e) => { setImportUrl(e.target.value); setImportError(""); }}
                    placeholder={`Paste your ${prov.label} playlist link here...`}
                    style={{
                      width: "100%", padding: "10px 14px", borderRadius: 12, fontSize: 13,
                      background: "var(--bg-surface)", border: "1px solid rgba(148,163,184,.08)",
                      color: "var(--text-primary)", outline: "none", boxSizing: "border-box" as const,
                    }}
                  />
                  <p style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 6, opacity: 0.6 }}>
                    {prov.urlHint}
                  </p>
                  {importError && (
                    <p style={{ fontSize: 12, color: "#f87171", marginTop: 8 }}>{importError}</p>
                  )}
                  <button
                    onClick={handleImport}
                    disabled={importLoading || !importUrl.trim()}
                    style={{
                      marginTop: 14, width: "100%", padding: "10px 0", borderRadius: 12,
                      fontSize: 14, fontWeight: 700, border: "none", cursor: importLoading ? "wait" : "pointer",
                      background: prov.color, color: "#fff", opacity: importLoading || !importUrl.trim() ? 0.5 : 1,
                      transition: "opacity .15s",
                    }}
                  >
                    {importLoading ? "Importing..." : "Import"}
                  </button>
                </div>
              );
            })()}

            {/* Success state */}
            {importSuccess && (
              <div style={{ textAlign: "center" as const, padding: "16px 0" }}>
                <div style={{ fontSize: 40, marginBottom: 8 }}>&#10003;</div>
                <p style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>
                  {importSuccess.name}
                </p>
                <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>
                  {importSuccess.track_count} tracks imported successfully
                </p>
                <button onClick={closeImportModal} style={{
                  marginTop: 16, padding: "8px 24px", borderRadius: 10,
                  fontSize: 13, fontWeight: 600, border: "none", cursor: "pointer",
                  background: "var(--accent-primary)", color: "#fff",
                }}>
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Shared sub-components ── */

/* ═══════════════════════ EVENTS TAB ═══════════════════════ */

type EventItem = {
  id?: string;
  name: string;
  date?: string;
  time?: string;
  venue: string;
  city: string;
  state?: string;
  url?: string;
  image?: string | null;
  min_price?: number | null;
  max_price?: number | null;
  currency?: string;
  genres?: (string | null)[];
  artists?: string[];
  match_score?: number;
  reason?: string;
  event_type?: string;
  distance_km?: number | null;
};

type DateWindow = "tonight" | "this_week" | "this_month" | "3months" | "any";

const US_STATES: [string, string][] = [
  ["", "All States"],
  ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"],
  ["CA", "California"], ["CO", "Colorado"], ["CT", "Connecticut"], ["DE", "Delaware"],
  ["FL", "Florida"], ["GA", "Georgia"], ["HI", "Hawaii"], ["ID", "Idaho"],
  ["IL", "Illinois"], ["IN", "Indiana"], ["IA", "Iowa"], ["KS", "Kansas"],
  ["KY", "Kentucky"], ["LA", "Louisiana"], ["ME", "Maine"], ["MD", "Maryland"],
  ["MA", "Massachusetts"], ["MI", "Michigan"], ["MN", "Minnesota"], ["MS", "Mississippi"],
  ["MO", "Missouri"], ["MT", "Montana"], ["NE", "Nebraska"], ["NV", "Nevada"],
  ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"], ["NY", "New York"],
  ["NC", "North Carolina"], ["ND", "North Dakota"], ["OH", "Ohio"], ["OK", "Oklahoma"],
  ["OR", "Oregon"], ["PA", "Pennsylvania"], ["RI", "Rhode Island"], ["SC", "South Carolina"],
  ["SD", "South Dakota"], ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"],
  ["VT", "Vermont"], ["VA", "Virginia"], ["WA", "Washington"], ["WV", "West Virginia"],
  ["WI", "Wisconsin"], ["WY", "Wyoming"], ["DC", "Washington DC"],
];

const GENRE_OPTIONS: [string, string][] = [
  ["", "All Genres"],
  ["Hip Hop/Rap", "Hip Hop / Rap"],
  ["R&B", "R&B"],
  ["Pop", "Pop"],
  ["Rock", "Rock"],
  ["EDM", "EDM / Electronic"],
  ["Country", "Country"],
  ["Latin", "Latin"],
  ["Jazz", "Jazz"],
  ["Classical", "Classical"],
  ["Metal", "Metal"],
  ["Indie", "Indie"],
  ["Folk", "Folk"],
  ["Reggae", "Reggae"],
  ["Blues", "Blues"],
  ["Soul", "Soul / Funk"],
  ["Punk", "Punk"],
  ["Alternative", "Alternative"],
];

function EventsTab() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forYou, setForYou] = useState(false);
  const [city, setCity] = useState("");
  const [stateCode, setStateCode] = useState("");
  const [dateWindow, setDateWindow] = useState<DateWindow>("this_month");
  const [genre, setGenre] = useState("");
  const [keyword, setKeyword] = useState("");
  const [sections, setSections] = useState<Record<string, EventItem[]> | null>(null);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSections(null);
    try {
      if (forYou) {
        const data = await api.eventIntelligence({
          city: city.trim() || undefined,
          stateCode: stateCode.trim() || undefined,
          dateWindow: dateWindow === "3months" ? "any" : dateWindow,
          genre: genre || undefined,
          q: keyword.trim() || undefined,
        });
        if (data.error) {
          setError(data.error === "TICKETMASTER_API_KEY missing" ? "Events API not configured" : data.error);
          setEvents([]);
          return;
        }
        const s = data.sections || {};
        setSections(s);
        const all: EventItem[] = s.for_you || [];
        setEvents(all);
      } else {
        const data = await api.ticketmasterEvents({
          city: city.trim() || undefined,
          stateCode: stateCode.trim() || undefined,
          q: keyword.trim() || undefined,
          genre: genre || undefined,
          size: 30,
        });
        if (data.error) {
          setError(data.error === "TICKETMASTER_API_KEY missing" ? "Events API not configured" : data.error);
          setEvents([]);
          return;
        }
        setEvents(data.events || []);
      }
    } catch (e: any) {
      setError(e?.message || "Failed to load events");
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, [forYou, city, stateCode, dateWindow, genre, keyword]);

  useEffect(() => { fetchEvents(); }, [fetchEvents]);

  const formatDate = (d?: string) => {
    if (!d) return "TBA";
    try {
      return new Date(d + "T00:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    } catch { return d; }
  };

  const cleanGenres = (g?: (string | null)[]) =>
    (g || []).filter((x): x is string => !!x && x !== "Undefined" && x !== "undefined");

  const pillStyle = (active: boolean): React.CSSProperties => ({
    padding: "6px 14px",
    borderRadius: 20,
    fontSize: 12,
    fontWeight: 600,
    border: "1px solid " + (active ? "rgba(139,92,246,.4)" : "rgba(255,255,255,.08)"),
    background: active ? "rgba(139,92,246,.15)" : "rgba(255,255,255,.04)",
    color: active ? "#c4b5fd" : "var(--text-secondary)",
    cursor: "pointer",
    transition: "all .15s",
    whiteSpace: "nowrap" as const,
  });

  const inputStyle: React.CSSProperties = {
    padding: "7px 12px",
    borderRadius: 10,
    fontSize: 13,
    border: "1px solid rgba(255,255,255,.08)",
    background: "rgba(255,255,255,.04)",
    color: "var(--text-primary)",
    outline: "none",
    minWidth: 0,
  };

  const DATE_WINDOWS: [DateWindow, string][] = [
    ["tonight", "Tonight"],
    ["this_week", "This Week"],
    ["this_month", "This Month"],
    ["3months", "3 Months"],
    ["any", "All"],
  ];

  // Section titles for intelligence mode
  const SECTION_LABELS: Record<string, string> = {
    for_you: "For You",
    near_you: "Near You",
    artists_you_follow_on_tour: "Artists You Follow",
    similar_artists_live: "Similar Artists Live",
    trending_shows: "Trending",
    genre_nights_festivals: "Festivals & Genre Nights",
  };

  return (
    <section style={{ marginBottom: 32 }}>
      {/* Filter bar */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 20, alignItems: "center" }}>
        <select
          value={stateCode}
          onChange={e => setStateCode(e.target.value)}
          style={{ ...inputStyle, width: 130, appearance: "none", WebkitAppearance: "none", backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%23888'/%3E%3C/svg%3E\")", backgroundRepeat: "no-repeat", backgroundPosition: "right 10px center", paddingRight: 28 }}
        >
          {US_STATES.map(([code, name]) => (
            <option key={code} value={code} style={{ background: "#1a1a2e", color: "#e0e0e0" }}>{code ? `${code} — ${name}` : name}</option>
          ))}
        </select>
        <input
          value={city}
          onChange={e => setCity(e.target.value)}
          placeholder="City (optional)"
          style={{ ...inputStyle, width: 130 }}
          onKeyDown={e => e.key === "Enter" && fetchEvents()}
        />
        <select
          value={genre}
          onChange={e => setGenre(e.target.value)}
          style={{ ...inputStyle, width: 140, appearance: "none", WebkitAppearance: "none", backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%23888'/%3E%3C/svg%3E\")", backgroundRepeat: "no-repeat", backgroundPosition: "right 10px center", paddingRight: 28 }}
        >
          {GENRE_OPTIONS.map(([val, label]) => (
            <option key={val} value={val} style={{ background: "#1a1a2e", color: "#e0e0e0" }}>{label}</option>
          ))}
        </select>
        <input
          value={keyword}
          onChange={e => setKeyword(e.target.value)}
          placeholder="Search artists..."
          style={{ ...inputStyle, width: 150, flex: "1 1 120px" }}
          onKeyDown={e => e.key === "Enter" && fetchEvents()}
        />
        <div style={{ display: "flex", gap: 4 }}>
          {DATE_WINDOWS.map(([val, label]) => (
            <button key={val} onClick={() => setDateWindow(val)} style={pillStyle(dateWindow === val)}>{label}</button>
          ))}
        </div>
        <button
          onClick={() => setForYou(!forYou)}
          style={{
            ...pillStyle(forYou),
            background: forYou ? "linear-gradient(135deg, rgba(139,92,246,.22), rgba(236,72,153,.18))" : "rgba(255,255,255,.04)",
            border: forYou ? "1px solid rgba(139,92,246,.45)" : "1px solid rgba(255,255,255,.08)",
            color: forYou ? "#e9d5ff" : "var(--text-secondary)",
          }}
        >
          ★ For You
        </button>
      </div>

      {/* Loading */}
      {loading && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 14 }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} style={{
              borderRadius: 14, overflow: "hidden",
              background: "rgba(255,255,255,.03)", border: "1px solid rgba(255,255,255,.06)",
            }}>
              <div style={{ height: 140, background: "rgba(255,255,255,.04)", animation: "pulse 1.5s ease-in-out infinite" }} />
              <div style={{ padding: 14 }}>
                <div style={{ height: 14, width: "70%", borderRadius: 6, background: "rgba(255,255,255,.06)", marginBottom: 8 }} />
                <div style={{ height: 12, width: "50%", borderRadius: 6, background: "rgba(255,255,255,.04)", marginBottom: 6 }} />
                <div style={{ height: 12, width: "40%", borderRadius: 6, background: "rgba(255,255,255,.04)" }} />
              </div>
            </div>
          ))}
          <style>{`@keyframes pulse { 0%,100% { opacity: 1 } 50% { opacity: .5 } }`}</style>
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <EmptyBlock
          icon={<IconCalendar size={24} />}
          title={error.includes("not configured") ? "Events API Not Configured" : "Something went wrong"}
          desc={error.includes("not configured")
            ? "The Ticketmaster API key is not set up. Ask the admin to configure it."
            : error}
          action={!error.includes("not configured") ? <button onClick={fetchEvents} style={pillStyle(true)}>Try Again</button> : undefined}
        />
      )}

      {/* Empty */}
      {!loading && !error && events.length === 0 && (
        <EmptyBlock
          icon={<IconCalendar size={24} />}
          title="No events found"
          desc="Try a different city, time window, or search keyword."
        />
      )}

      {/* Intelligence sections */}
      {!loading && !error && forYou && sections && (() => {
        const sectionEntries = Object.entries(sections).filter(([, evts]) => evts && evts.length > 0);
        if (sectionEntries.length === 0) return null;
        return sectionEntries.map(([key, evts]) => (
          <div key={key} style={{ marginBottom: 28 }}>
            <SectionLabel
              icon={<IconCalendar size={13} />}
              text={SECTION_LABELS[key] || key.replace(/_/g, " ")}
            />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 14 }}>
              {evts.slice(0, 8).map((ev, i) => (
                <EventCard key={ev.id || `${ev.name}-${ev.date}-${i}`} event={ev} formatDate={formatDate} cleanGenres={cleanGenres} showScore />
              ))}
            </div>
          </div>
        ));
      })()}

      {/* Regular grid */}
      {!loading && !error && !forYou && events.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 14 }}>
          {events.map((ev, i) => (
            <EventCard key={ev.id || `${ev.name}-${ev.date}-${i}`} event={ev} formatDate={formatDate} cleanGenres={cleanGenres} />
          ))}
        </div>
      )}
    </section>
  );
}

function EventCard({ event, formatDate, cleanGenres, showScore }: {
  event: EventItem;
  formatDate: (d?: string) => string;
  cleanGenres: (g?: (string | null)[]) => string[];
  showScore?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const genres = cleanGenres(event.genres);
  const artists = (event.artists || []).filter(Boolean);

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        borderRadius: 14,
        overflow: "hidden",
        background: hovered ? "rgba(255,255,255,.05)" : "rgba(255,255,255,.025)",
        border: "1px solid " + (hovered ? "rgba(139,92,246,.25)" : "rgba(255,255,255,.06)"),
        transition: "all .2s",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Image */}
      {event.image ? (
        <div style={{ position: "relative", height: 150, background: "#111" }}>
          <img
            src={event.image}
            alt={event.name}
            style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
          {showScore && event.match_score != null && (
            <div style={{
              position: "absolute", top: 8, right: 8, padding: "3px 8px",
              borderRadius: 8, fontSize: 11, fontWeight: 700,
              background: event.match_score >= 60 ? "rgba(139,92,246,.85)" : "rgba(0,0,0,.7)",
              color: "#fff", backdropFilter: "blur(6px)",
            }}>
              {event.match_score}% match
            </div>
          )}
        </div>
      ) : (
        <div style={{
          height: 90, background: "linear-gradient(135deg, rgba(139,92,246,.12), rgba(236,72,153,.08))",
          display: "flex", alignItems: "center", justifyContent: "center", position: "relative",
        }}>
          <IconCalendar size={28} />
          {showScore && event.match_score != null && (
            <div style={{
              position: "absolute", top: 8, right: 8, padding: "3px 8px",
              borderRadius: 8, fontSize: 11, fontWeight: 700,
              background: "rgba(139,92,246,.85)", color: "#fff",
            }}>
              {event.match_score}%
            </div>
          )}
        </div>
      )}

      {/* Content */}
      <div style={{ padding: "12px 14px", flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.3, color: "var(--text-primary)" }}>
          {event.name}
        </div>

        {artists.length > 0 && (
          <div style={{ fontSize: 12, color: "var(--accent-primary)", fontWeight: 500, lineHeight: 1.3 }}>
            {artists.slice(0, 3).join(", ")}
          </div>
        )}

        <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.4 }}>
          <span style={{ fontWeight: 600 }}>{formatDate(event.date)}</span>
          {" · "}
          {event.venue}
          {event.city && ` · ${event.city}${event.state ? `, ${event.state}` : ""}`}
        </div>

        {genres.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 2 }}>
            {genres.slice(0, 3).map(g => (
              <span key={g} style={{
                fontSize: 10, padding: "2px 7px", borderRadius: 8,
                background: "rgba(139,92,246,.1)", color: "rgba(196,181,253,.8)",
                fontWeight: 600,
              }}>{g}</span>
            ))}
          </div>
        )}

        {showScore && event.reason && (
          <div style={{ fontSize: 11, color: "rgba(196,181,253,.6)", fontStyle: "italic", marginTop: 2 }}>
            {event.reason}
          </div>
        )}

        {event.min_price != null && (
          <div style={{ fontSize: 11, color: "var(--text-secondary)", marginTop: 2 }}>
            From ${event.min_price}{event.max_price ? ` – $${event.max_price}` : ""}
          </div>
        )}

        <div style={{ flex: 1 }} />

        {event.url && (
          <a
            href={event.url}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: "inline-flex", alignItems: "center", justifyContent: "center",
              gap: 6, marginTop: 8, padding: "7px 14px", borderRadius: 10,
              fontSize: 12, fontWeight: 600,
              background: "rgba(139,92,246,.15)", color: "#c4b5fd",
              border: "1px solid rgba(139,92,246,.25)",
              textDecoration: "none", transition: "all .15s",
              ...(hovered ? { background: "rgba(139,92,246,.25)" } : {}),
            }}
          >
            Get Tickets ↗
          </a>
        )}
      </div>
    </div>
  );
}

/* ── Playlist Detail Modal ── */

function ExportButtons({ playlistId }: { playlistId: number }) {
  const [exporting, setExporting] = useState<string | null>(null);
  const [result, setResult] = useState<{ platform: string; url?: string; matched?: number; unmatched?: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const exportTo = async (platform: string) => {
    setExporting(platform);
    setResult(null);
    setError(null);
    try {
      let res: any;
      if (platform === "spotify") res = await api.exportPlaylistToSpotify(playlistId);
      else if (platform === "deezer") res = await api.exportPlaylistToDeezer(playlistId);
      else if (platform === "youtube") res = await api.exportPlaylistToYouTube(playlistId);
      else if (platform === "apple") res = await api.exportPlaylistToApple(playlistId);
      setResult({
        platform,
        url: res?.spotify_url || res?.deezer_url || res?.youtube_url || res?.playlist_url || res?.url,
        matched: res?.matched,
        unmatched: res?.unmatched || res?.failed,
      });
    } catch (e: any) {
      setError(e?.message || `Export to ${platform} failed`);
    } finally {
      setExporting(null);
    }
  };

  const platforms = [
    { id: "spotify", label: "Spotify", color: "#1DB954", icon: "S", enabled: true },
    { id: "youtube", label: "YouTube", color: "#FF0000", icon: "YT", enabled: true },
    { id: "deezer", label: "Deezer", color: "#A855F7", icon: "DZ", enabled: false },
    { id: "apple", label: "Apple Music", color: "#f43f5e", icon: "♫", enabled: true },
  ];

  return (
    <div style={{ marginTop: 10 }}>
      <p style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--text-dim)", marginBottom: 6 }}>
        Export to
      </p>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {platforms.map((p) => (
          <button
            key={p.id}
            onClick={() => exportTo(p.id)}
            disabled={!!exporting}
            style={{
              display: "inline-flex", alignItems: "center", gap: 5,
              padding: "5px 10px", borderRadius: 8, border: "none", cursor: exporting ? "wait" : "pointer",
              background: `${p.color}15`, color: p.color,
              fontSize: 11, fontWeight: 600, transition: "all .15s",
              opacity: exporting && exporting !== p.id ? 0.4 : 1,
            }}
          >
            <span style={{ fontSize: 10, fontWeight: 800 }}>{p.icon}</span>
            {exporting === p.id ? "Exporting..." : p.label}
          </button>
        ))}
      </div>
      {result && (
        <div style={{ marginTop: 8, padding: "8px 12px", borderRadius: 8, background: "rgba(34,197,94,.08)", fontSize: 11, color: "#4ade80" }}>
          ✓ Exported — {result.matched} tracks matched{result.unmatched ? `, ${result.unmatched} not found` : ""}
          {result.url && (
            <a href={result.url} target="_blank" rel="noopener noreferrer" style={{ marginLeft: 8, color: "#60a5fa", textDecoration: "underline" }}>
              Open ↗
            </a>
          )}
        </div>
      )}
      {error && (
        <div style={{ marginTop: 8, padding: "8px 12px", borderRadius: 8, background: "rgba(239,68,68,.08)", fontSize: 11, color: "#f87171" }}>
          {error}
        </div>
      )}
    </div>
  );
}

function PlaylistDetailModal({
  selectedTile, selectedDetail, setSelectedDetail, shareUrl, closeTile, doShare, deletePlaylist, trackKey,
  scNowPlaying, scPlay, scFollowers, scFollowing,
}: {
  selectedTile: any; selectedDetail: any; setSelectedDetail: (d: any) => void; shareUrl: string;
  closeTile: () => void; doShare: () => void; deletePlaylist: () => void;
  trackKey: (t: any) => string;
  scNowPlaying: any; scPlay: (t: any) => void;
  scFollowers: any[]; scFollowing: any[];
}) {
  const isLocalPlaylist = selectedTile.type === "playlist" && selectedTile.service === "local";
  const playlistId = selectedTile.data?.id;

  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(selectedDetail?.like_count || 0);
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState("");
  const [isPublic, setIsPublic] = useState(
    selectedDetail?.is_public || selectedDetail?.visibility === "public" || false
  );

  // Lock body scroll
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  // Fetch like status
  useEffect(() => {
    if (!isLocalPlaylist || !playlistId) return;
    api.getPlaylistLikeStatus(playlistId).then((res: any) => {
      if (res?.liked !== undefined) setLiked(res.liked);
    }).catch(() => {});
  }, [isLocalPlaylist, playlistId]);

  // Sync when selectedDetail loads
  useEffect(() => {
    if (selectedDetail) {
      setIsPublic(selectedDetail.is_public || selectedDetail.visibility === "public" || false);
      setLikeCount(selectedDetail.like_count || 0);
    }
  }, [selectedDetail]);

  const [coverImage, setCoverImage] = useState<string | null>(selectedTile.artwork || null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const handleCoverChange = async (file: File) => {
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      setCoverImage(dataUrl);
      if (!playlistId) return;
      try {
        await api.request(`/playlists/${playlistId}`, {
          method: "PATCH",
          body: JSON.stringify({ cover_image: dataUrl }),
        });
      } catch {}
    };
    reader.readAsDataURL(file);
  };

  const handleToggleLike = async () => {
    if (!playlistId) return;
    const wasLiked = liked;
    setLiked(!wasLiked);
    setLikeCount((c: number) => wasLiked ? Math.max(0, c - 1) : c + 1);
    try {
      const res = await api.togglePlaylistLike(playlistId);
      if (res?.liked !== undefined) setLiked(res.liked);
      if (res?.like_count !== undefined) setLikeCount(res.like_count);
    } catch {
      setLiked(wasLiked);
      setLikeCount((c: number) => wasLiked ? c + 1 : Math.max(0, c - 1));
    }
  };

  const handleToggleVisibility = async () => {
    if (!playlistId) return;
    const wasPublic = isPublic;
    setIsPublic(!wasPublic);
    try {
      const res = await api.togglePlaylistVisibility(playlistId);
      if (res?.is_public !== undefined) setIsPublic(res.is_public);
    } catch {
      setIsPublic(wasPublic);
    }
  };

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 50,
      display: "flex", alignItems: "center", justifyContent: "center",
      padding: "40px 16px 100px",
    }}>
      <div onClick={closeTile} style={{
        position: "absolute", inset: 0,
        background: "rgba(0,0,0,.7)", backdropFilter: "blur(6px)",
      }} />
      <div style={{
        position: "relative", width: "100%", maxWidth: 600,
        maxHeight: "80vh", borderRadius: 16,
        background: "var(--bg-primary)", border: "1px solid rgba(148,163,184,.1)",
        overflow: "hidden", boxShadow: "0 24px 80px rgba(0,0,0,.5)",
        display: "flex", flexDirection: "column",
      }}>
        {/* Header */}
        <div style={{
          padding: "16px 20px", borderBottom: "1px solid rgba(148,163,184,.06)",
          flexShrink: 0,
        }}>
          <div style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0, flex: 1 }}>
              <div
                onClick={() => isLocalPlaylist && coverInputRef.current?.click()}
                style={{
                  width: 44, height: 44, borderRadius: 10, flexShrink: 0, overflow: "hidden",
                  background: SERVICE_COLORS[selectedTile.service]?.bg || "var(--bg-surface)",
                  color: SERVICE_COLORS[selectedTile.service]?.accent || "var(--text-secondary)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  cursor: isLocalPlaylist ? "pointer" : "default",
                  position: "relative",
                }}
              >
                {coverImage ? (
                  <img src={coverImage} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                ) : selectedTile.icon || <IconMusic size={20} />}
                {isLocalPlaylist && (
                  <div style={{
                    position: "absolute", inset: 0, background: "rgba(0,0,0,.5)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    opacity: 0, transition: "opacity .15s",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.opacity = "1"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.opacity = "0"; }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/></svg>
                  </div>
                )}
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  style={{ display: "none" }}
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) handleCoverChange(f); }}
                />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                {isLocalPlaylist && renaming ? (
                  <form onSubmit={async (e) => { e.preventDefault(); if (!renameValue.trim() || !playlistId) return; try { await api.renamePlaylist(playlistId, renameValue.trim()); selectedTile.label = renameValue.trim(); } catch {} setRenaming(false); }} style={{ display: "flex", gap: 6 }}>
                    <input autoFocus value={renameValue} onChange={(e) => setRenameValue(e.target.value)} onBlur={() => setRenaming(false)} style={{ flex: 1, padding: "4px 8px", borderRadius: 6, fontSize: 14, fontWeight: 700, background: "var(--bg-elevated)", border: "1px solid rgba(139,92,246,.3)", color: "var(--text-primary)", outline: "none" }} />
                  </form>
                ) : (
                  <p onClick={() => { if (isLocalPlaylist) { setRenameValue(selectedTile.label); setRenaming(true); } }} style={{ fontSize: 15, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", cursor: isLocalPlaylist ? "pointer" : "default" }} title={isLocalPlaylist ? "Click to rename" : undefined}>
                    {selectedTile.label}
                    {isLocalPlaylist && <span style={{ marginLeft: 6, fontSize: 11, color: "var(--text-dim)", fontWeight: 400 }}>✎</span>}
                  </p>
                )}
                <p style={{ fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {selectedTile.sub}
                </p>
              </div>
            </div>
            <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
              {isLocalPlaylist && (
                <>
                  <button onClick={doShare} style={{
                    width: 36, height: 36, borderRadius: 8, border: "none", cursor: "pointer",
                    background: "var(--bg-surface)", color: "var(--text-secondary)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    transition: "all .15s",
                  }}>
                    <IconShare />
                  </button>
                  <button onClick={deletePlaylist} style={{
                    width: 36, height: 36, borderRadius: 8, border: "none", cursor: "pointer",
                    background: "rgba(239,68,68,.1)", color: "#f87171",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    transition: "all .15s",
                  }}>
                    <IconTrash />
                  </button>
                </>
              )}
              <button onClick={closeTile} style={{
                width: 36, height: 36, borderRadius: 8, border: "none", cursor: "pointer",
                background: "var(--bg-surface)", color: "var(--text-secondary)",
                display: "flex", alignItems: "center", justifyContent: "center",
                transition: "all .15s",
              }}>
                <IconX />
              </button>
            </div>
          </div>

          {/* Like + Visibility row */}
          {isLocalPlaylist && (
            <div style={{
              display: "flex", alignItems: "center", gap: 10, marginTop: 12,
            }}>
              <button onClick={handleToggleLike} style={{
                display: "inline-flex", alignItems: "center", gap: 5,
                padding: "5px 12px", borderRadius: 20, border: "none", cursor: "pointer",
                background: liked ? "rgba(239,68,68,.12)" : "var(--bg-surface)",
                color: liked ? "#f87171" : "var(--text-secondary)",
                fontSize: 13, fontWeight: 600, transition: "all .15s",
              }}>
                <IconHeart size={15} filled={liked} />
                {likeCount > 0 && <span>{likeCount}</span>}
              </button>
              <span style={{ flex: 1 }} />
              <button onClick={handleToggleVisibility} style={{
                display: "inline-flex", alignItems: "center", gap: 6,
                padding: "5px 12px", borderRadius: 20, border: "none", cursor: "pointer",
                background: isPublic ? "rgba(139,92,246,.12)" : "var(--bg-surface)",
                color: isPublic ? "var(--accent-primary)" : "var(--text-secondary)",
                fontSize: 12, fontWeight: 600, transition: "all .15s",
              }}>
                {isPublic ? <IconGlobe size={13} /> : <IconLock size={13} />}
                {isPublic ? "Public" : "Private"}
              </button>
            </div>
          )}

          {/* Play / Shuffle + Duration */}
          {isLocalPlaylist && selectedDetail?.items?.length > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12 }}>
              <button
                onClick={() => {
                  const first = selectedDetail.items[0];
                  if (first) playTrackGlobal(first.title || "", first.artist || "", first.artwork_url);
                }}
                style={{
                  display: "inline-flex", alignItems: "center", gap: 6,
                  padding: "6px 16px", borderRadius: 20, border: "none", cursor: "pointer",
                  background: "linear-gradient(135deg, #a855f7, #7c3aed)",
                  color: "#fff", fontSize: 12, fontWeight: 700, transition: "all .15s",
                  boxShadow: "0 2px 10px rgba(139,92,246,.3)",
                }}
              >
                <IconPlay size={14} /> Play
              </button>
              <button
                onClick={async () => {
                  if (!playlistId) return;
                  try {
                    const res = await api.shufflePlaylist(playlistId);
                    if (res?.items) setSelectedDetail({ ...selectedDetail, items: res.items });
                  } catch {}
                }}
                style={{
                  display: "inline-flex", alignItems: "center", gap: 6,
                  padding: "6px 16px", borderRadius: 20, cursor: "pointer",
                  background: "transparent", border: "1px solid rgba(148,163,184,.15)",
                  color: "var(--text-secondary)", fontSize: 12, fontWeight: 600, transition: "all .15s",
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="16 3 21 3 21 8" /><line x1="4" y1="20" x2="21" y2="3" />
                  <polyline points="21 16 21 21 16 21" /><line x1="15" y1="15" x2="21" y2="21" />
                  <line x1="4" y1="4" x2="9" y2="9" />
                </svg>
                Shuffle
              </button>
              {selectedDetail.duration_ms > 0 && (
                <span style={{ marginLeft: "auto", fontSize: 11, color: "var(--text-dim)", fontWeight: 500 }}>
                  {formatPlaylistDuration(selectedDetail.duration_ms)}
                </span>
              )}
            </div>
          )}

          {/* Export buttons */}
          {isLocalPlaylist && playlistId && (
            <ExportButtons playlistId={playlistId} />
          )}
        </div>

        {shareUrl && (
          <div style={{ padding: "0 20px 12px", flexShrink: 0 }}>
            <input readOnly value={shareUrl} style={{
              width: "100%", padding: "8px 14px", borderRadius: 10, fontSize: 12,
              background: "var(--bg-surface)", border: "1px solid rgba(148,163,184,.08)",
              color: "var(--text-primary)", outline: "none", boxSizing: "border-box",
            }} />
          </div>
        )}

        {/* Scrollable track list */}
        <div className="playlist-modal-scroll" style={{
          overflowY: "auto", flex: 1, padding: "4px 0 20px",
          scrollbarWidth: "thin",
          scrollbarColor: "rgba(148,163,184,.25) transparent",
        }}>
          <style>{`
            .playlist-modal-scroll::-webkit-scrollbar { width: 6px; }
            .playlist-modal-scroll::-webkit-scrollbar-track { background: transparent; }
            .playlist-modal-scroll::-webkit-scrollbar-thumb { background: rgba(148,163,184,.25); border-radius: 3px; }
            .playlist-modal-scroll::-webkit-scrollbar-thumb:hover { background: rgba(148,163,184,.4); }
          `}</style>

          {isLocalPlaylist && selectedDetail?.items?.map((item: any, i: number) => (
            <TrackRow key={item.id || i} track={item} index={i} />
          ))}

          {selectedTile.type === "likes" && selectedTile.data?.map((t: any, i: number) => (
            <TrackRow key={trackKey(t) + i} track={t} index={i} />
          ))}

          {(selectedTile.type === "sc-likes" || selectedTile.type === "sc-tracks") && selectedTile.data?.map((t: any, i: number) => (
            <SCTrackRow key={t.id || i} track={t} index={i} showStats={selectedTile.type === "sc-tracks"} active={scNowPlaying?.id === t.id} onPlay={scPlay} />
          ))}

          {selectedTile.type === "sc-playlist" && selectedTile.data?.tracks?.map((t: any, i: number) => (
            <SCTrackRow key={t.id || i} track={t} index={i} active={scNowPlaying?.id === t.id} onPlay={scPlay} />
          ))}

          {(selectedTile.type === "sc-followers" || selectedTile.type === "sc-following") && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 8, padding: "0 16px" }}>
              {(selectedTile.type === "sc-followers" ? scFollowers : scFollowing).map((u) => (
                <a key={u.id} href={u.permalink_url} target="_blank" rel="noopener noreferrer"
                  style={{
                    display: "flex", alignItems: "center", gap: 10, padding: 10,
                    borderRadius: 12, background: "var(--bg-surface)",
                    textDecoration: "none", color: "var(--text-primary)",
                    transition: "background .12s",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-elevated)"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "var(--bg-surface)"; }}
                >
                  {u.avatar ? (
                    <img src={u.avatar} alt="" style={{ width: 36, height: 36, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} loading="lazy" />
                  ) : (
                    <div style={{ width: 36, height: 36, borderRadius: "50%", flexShrink: 0, background: "rgba(255,85,0,.1)", display: "flex", alignItems: "center", justifyContent: "center", color: "#ff5500" }}>
                      <IconUsers size={16} />
                    </div>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {u.full_name || u.username}
                    </p>
                    <p style={{ fontSize: 11, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      @{u.username}
                    </p>
                  </div>
                </a>
              ))}
              {(selectedTile.type === "sc-followers" ? scFollowers : scFollowing).length === 0 && (
                <div style={{ gridColumn: "1 / -1", padding: "40px 0", textAlign: "center" }}>
                  <div className="animate-spin" style={{ width: 20, height: 20, border: "2px solid rgba(255,85,0,.2)", borderTopColor: "#ff5500", borderRadius: "50%", margin: "0 auto 8px" }} />
                  <p style={{ fontSize: 12, color: "var(--text-secondary)" }}>Loading...</p>
                </div>
              )}
            </div>
          )}

          {selectedTile.type === "playlist" && selectedTile.service === "spotify" && (
            <div style={{ padding: "40px 20px", textAlign: "center" }}>
              <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>Synced from Spotify · {selectedTile.sub}</p>
            </div>
          )}

          {selectedTile.type === "album" && (
            <div style={{ display: "flex", alignItems: "center", gap: 16, padding: "16px 20px" }}>
              {selectedTile.artwork && (
                <img src={selectedTile.artwork} alt="" style={{ width: 72, height: 72, borderRadius: 12, objectFit: "cover", flexShrink: 0 }} />
              )}
              <div style={{ minWidth: 0 }}>
                <p style={{ fontSize: 16, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {selectedTile.label}
                </p>
                <p style={{ fontSize: 13, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {selectedTile.data?.artist}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SectionLabel({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 14, color: "var(--text-secondary)" }}>
      {icon}
      <span style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}>
        {text}
      </span>
    </div>
  );
}

function EmptyBlock({ icon, title, desc, action }: { icon: React.ReactNode; title: string; desc: string; action?: React.ReactNode }) {
  return (
    <div style={{ padding: "60px 0", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
      <div style={{
        width: 48, height: 48, borderRadius: "50%", marginBottom: 16,
        background: "rgba(139,92,246,.08)", color: "var(--accent-primary)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        {icon}
      </div>
      <p style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>{title}</p>
      <p style={{ fontSize: 13, color: "var(--text-secondary)", maxWidth: 260, lineHeight: 1.4 }}>{desc}</p>
      {action && <div style={{ marginTop: 12 }}>{action}</div>}
    </div>
  );
}

function HorizontalScroll({ children }: { children: React.ReactNode }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: dir * 300, behavior: "smooth" });
  };
  return (
    <div style={{ position: "relative" }}>
      <div ref={scrollRef} style={{
        display: "flex", gap: 14, overflowX: "auto", paddingBottom: 4,
        scrollbarWidth: "none", margin: "0 -16px", padding: "0 16px 4px",
        scrollSnapType: "x mandatory",
      }}>
        {(Array.isArray(children) ? children : [children]).map((child, i) => (
          <div key={i} style={{ flexShrink: 0, width: 160, scrollSnapAlign: "start" }}>
            {child}
          </div>
        ))}
      </div>
    </div>
  );
}

function CollectionCard({ tile, onOpen, scPlay }: { tile: any; onOpen: (t: any) => void; scPlay?: (t: any) => void }) {
  const svc = SERVICE_COLORS[tile.service];
  const [coverIdx, setCoverIdx] = useState(0);
  const [hovered, setHovered] = useState(false);

  const trackList = tile.data?.tracks || tile.data?.items || [];
  const covers: { artwork: string; track?: any }[] = [];
  if (tile.artwork) covers.push({ artwork: tile.artwork });
  for (const t of trackList) {
    const art = t?.artwork || t?.album?.images?.[0]?.url;
    if (art && !covers.some((c) => c.artwork === art)) covers.push({ artwork: art, track: t });
    if (covers.length >= 6) break;
  }
  const hasCycle = covers.length > 1;
  const current = covers[coverIdx % covers.length] || null;

  const playCurrentTrack = () => {
    const trk = current?.track;
    if (!trk) { onOpen(tile); return; }
    if (tile.service === "soundcloud" && scPlay) scPlay(trk);
    else playTrackGlobal(trk.title || trk.name, trk.artist || trk.artists?.map((a: any) => a.name).join(", "), trk.artwork || trk.album?.images?.[0]?.url);
  };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        borderRadius: 14, overflow: "hidden", textAlign: "left" as const,
        background: svc.bg, cursor: "pointer",
        transition: "transform .15s",
        transform: hovered ? "scale(1.02)" : "scale(1)",
      }}
    >
      <div
        onClick={playCurrentTrack}
        style={{
          width: "100%", aspectRatio: "1", position: "relative", overflow: "hidden",
          background: svc.bg, display: "flex", alignItems: "center", justifyContent: "center",
          color: svc.accent,
        }}
      >
        {current?.artwork ? (
          <img src={current.artwork} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" key={current.artwork} />
        ) : (
          tile.icon || <IconMusic size={32} />
        )}
        {/* Hover play overlay */}
        <div style={{
          position: "absolute", inset: 0,
          display: "flex", alignItems: "center", justifyContent: "center",
          background: "rgba(0,0,0,.4)", opacity: hovered ? 1 : 0,
          transition: "opacity .15s", pointerEvents: "none",
        }}>
          <div style={{
            width: 40, height: 40, borderRadius: "50%",
            background: svc.accent,
            display: "flex", alignItems: "center", justifyContent: "center",
            color: "#fff",
          }}>
            <IconPlay size={16} />
          </div>
        </div>
        {/* Cycle arrows */}
        {hasCycle && hovered && (
          <>
            <button onClick={(e) => { e.stopPropagation(); setCoverIdx((i) => (i - 1 + covers.length) % covers.length); }}
              style={{
                position: "absolute", left: 6, top: "50%", transform: "translateY(-50%)",
                width: 28, height: 28, borderRadius: "50%", border: "none", cursor: "pointer",
                background: "rgba(0,0,0,.7)", backdropFilter: "blur(4px)",
                display: "flex", alignItems: "center", justifyContent: "center", color: "#fff",
              }}>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="15,18 9,12 15,6"/></svg>
            </button>
            <button onClick={(e) => { e.stopPropagation(); setCoverIdx((i) => (i + 1) % covers.length); }}
              style={{
                position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)",
                width: 28, height: 28, borderRadius: "50%", border: "none", cursor: "pointer",
                background: "rgba(0,0,0,.7)", backdropFilter: "blur(4px)",
                display: "flex", alignItems: "center", justifyContent: "center", color: "#fff",
              }}>
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><polyline points="9,18 15,12 9,6"/></svg>
            </button>
          </>
        )}
      </div>
      <div onClick={() => onOpen(tile)} style={{ padding: "8px 10px" }}>
        <p style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {tile.label}
        </p>
        <p style={{ fontSize: 11, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {tile.sub}
        </p>
      </div>
    </div>
  );
}

function SongGrid({ songs, scNowPlaying, scPlay, spotifyPlay, spotifyNowPlaying }: { songs: any[]; scNowPlaying: any; scPlay: (t: any) => void; spotifyPlay: (t: any) => void; spotifyNowPlaying: any }) {
  return (
    <div className="library-content-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 14 }}>
      {songs.map((song) => {
        const sc = SERVICE_COLORS[song.service];
        const isPlaying = song.service === "soundcloud" ? scNowPlaying?.id === song.data?.id : song.service === "spotify" && spotifyNowPlaying?.spotify_id === song.data?.spotify_id;
        return (
          <SongCard key={song.id} song={song} sc={sc} isPlaying={isPlaying} scPlay={scPlay} spotifyPlay={spotifyPlay} />
        );
      })}
    </div>
  );
}

function SongCard({ song, sc, isPlaying, scPlay, spotifyPlay }: { song: any; sc: any; isPlaying: boolean; scPlay: (t: any) => void; spotifyPlay: (t: any) => void }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => {
        if (song.service === "soundcloud") scPlay(song.data);
        else if (song.service === "spotify" && song.data?.spotify_id) spotifyPlay({ spotify_id: song.data.spotify_id, title: song.title, artist: song.artist, artwork: song.artwork, spotify_url: song.data.spotify_url });
        else playTrackGlobal(song.title, song.artist, song.artwork);
      }}
      style={{
        borderRadius: 14, overflow: "hidden", textAlign: "left" as const,
        background: isPlaying ? sc.bg : "transparent",
        border: "none", cursor: "pointer", padding: 0,
        color: "var(--text-primary)",
        transition: "transform .15s",
        transform: hovered ? "scale(1.03)" : "scale(1)",
      }}
    >
      <div style={{
        width: "100%", aspectRatio: "1", position: "relative", overflow: "hidden",
        borderRadius: 14, background: sc.bg,
        display: "flex", alignItems: "center", justifyContent: "center",
        color: sc.accent,
      }}>
        {song.artwork ? (
          <img src={song.artwork} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} loading="lazy" />
        ) : (
          <IconMusic size={24} />
        )}
        {/* Play overlay on hover */}
        <div style={{
          position: "absolute", inset: 0,
          display: "flex", alignItems: "center", justifyContent: "center",
          background: "rgba(0,0,0,.4)", opacity: hovered ? 1 : 0,
          transition: "opacity .15s",
        }}>
          <div style={{
            width: 36, height: 36, borderRadius: "50%",
            background: sc.accent, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff",
          }}>
            <IconPlay size={14} />
          </div>
        </div>
        {/* Now-playing indicator */}
        {isPlaying && (
          <div style={{
            position: "absolute", bottom: 6, right: 6,
            width: 22, height: 22, borderRadius: "50%",
            background: sc.accent, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff",
          }}>
            <IconPlay size={10} />
          </div>
        )}
      </div>
      <div style={{ padding: "6px 2px 2px" }}>
        <p style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {song.title}
        </p>
        <p style={{ fontSize: 11, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {song.artist}
        </p>
      </div>
    </button>
  );
}

function TrackRow({ track, index }: { track: any; index: number }) {
  const t = track;
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onClick={() => playTrackGlobal(t.title || t.name, t.artist, t.artwork)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex", alignItems: "center", gap: 12,
        padding: "8px 20px", cursor: "pointer",
        background: hovered ? "var(--bg-surface)" : "transparent",
        transition: "background .12s",
      }}
    >
      <span style={{ width: 22, textAlign: "right" as const, fontSize: 13, fontWeight: 500, flexShrink: 0, color: "rgba(148,163,184,.35)", fontVariantNumeric: "tabular-nums" }}>
        {index + 1}
      </span>
      {t.artwork ? (
        <img src={t.artwork} alt="" style={{ width: 40, height: 40, borderRadius: 8, objectFit: "cover", flexShrink: 0 }} loading="lazy" />
      ) : (
        <div style={{ width: 40, height: 40, borderRadius: 8, flexShrink: 0, background: "var(--bg-surface)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-secondary)" }}>
          <IconMusic size={16} />
        </div>
      )}
      <div style={{ minWidth: 0, flex: 1 }}>
        <p style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
          {t.title || t.name}
        </p>
        <p style={{ fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
          {t.artist}
        </p>
      </div>
    </div>
  );
}

function SCTrackRow({ track, index, showStats, active, onPlay }: { track: any; index: number; showStats?: boolean; active?: boolean; onPlay?: (t: any) => void }) {
  const t = track;
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onClick={() => onPlay?.(t)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex", alignItems: "center", gap: 12,
        padding: "8px 20px", cursor: "pointer",
        borderBottom: "1px solid rgba(148,163,184,.04)",
        background: active ? "rgba(255,85,0,.06)" : hovered ? "var(--bg-surface)" : "transparent",
        transition: "background .12s",
      }}
    >
      <span style={{ width: 22, textAlign: "right" as const, fontSize: 13, fontWeight: 500, flexShrink: 0, fontVariantNumeric: "tabular-nums", color: active ? "#ff5500" : "rgba(148,163,184,.35)" }}>
        {active ? "\u25B6" : index + 1}
      </span>
      {t.artwork ? (
        <img src={t.artwork} alt="" style={{ width: 42, height: 42, borderRadius: 8, objectFit: "cover", flexShrink: 0 }} loading="lazy" />
      ) : (
        <div style={{ width: 42, height: 42, borderRadius: 8, flexShrink: 0, background: "rgba(255,85,0,.06)", display: "flex", alignItems: "center", justifyContent: "center", color: "rgba(255,85,0,.3)" }}>
          <IconMusic size={18} />
        </div>
      )}
      <div style={{ minWidth: 0, flex: 1 }}>
        <p style={{ fontSize: 14, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
          {t.title}
        </p>
        <p style={{ fontSize: 12, color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.3 }}>
          {t.artist}
        </p>
      </div>
      {showStats && t.playback_count != null && (
        <div style={{ textAlign: "right" as const, flexShrink: 0 }}>
          <p style={{ fontSize: 12, fontWeight: 500, color: "#ff8833" }}>{t.playback_count?.toLocaleString()}</p>
          <p style={{ fontSize: 10, color: "var(--text-secondary)" }}>plays</p>
        </div>
      )}
      {t.duration_ms && (
        <span style={{ fontSize: 11, flexShrink: 0, color: "var(--text-secondary)", fontVariantNumeric: "tabular-nums" }}>
          {formatDuration(t.duration_ms)}
        </span>
      )}
    </div>
  );
}
