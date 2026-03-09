import { normalizeQueryIntelligenceFromAsk } from "@/lib/query-intelligence";
const API_BASE = "/api";

const normalizeErrorMessage = (error: any): string => {
  if (!error) return "Request failed";
  if (typeof error === "string") return error;
  if (typeof error.detail === "string") return error.detail;
  if (Array.isArray(error.detail)) {
    return error.detail.map((d: any) => d?.msg || JSON.stringify(d)).join("; ");
  }
  if (typeof error.msg === "string") return error.msg;
  try { return JSON.stringify(error); } catch { return "Request failed"; }
};

type RequestConfig = {
  cacheTtlMs?: number;
  skipCache?: boolean;
  suppressErrors?: boolean;
};

type CacheEntry = {
  data: any;
  expiresAt: number;
};

// Fake JWT for demo mode (header.payload.signature — passes 3-part validation)
const DEMO_TOKEN = "eyJhbGciOiJIUzI1NiJ9.eyJkZW1vIjp0cnVlfQ.demo_signature";

const DEMO_USER = {
  id: 1, username: "demo_user", email: "demo@example.com",
  display_name: "Demo User", is_artist: false, created_at: "2025-01-01T00:00:00Z",
};

const DEMO_RESPONSES: Record<string, () => any> = {
  "/users/me": () => DEMO_USER,
  "/profiles/me": () => ({ ...DEMO_USER, bio: "Exploring music in demo mode", avatar_url: null, followers_count: 0, following_count: 0 }),
  "/stats/spotify/top-artists": () => ({ artists: [], genre_distribution: [] }),
  "/stats/spotify/top-tracks": () => ({ tracks: [] }),
  "/stats/spotify/recently-played": () => ({ items: [] }),
  "/stats/spotify/genre-progression": () => ({ progressions: [] }),
  "/stats/combined/taste-profile": () => ({ profile: {} }),
  "/stats/combined/overview": () => ({ overview: {} }),
  "/history": () => ({ items: [], total: 0 }),
  "/history/stats": () => ({ total_tracks: 0, total_time: 0, unique_artists: 0 }),
  "/history/patterns": () => ({ hours: [], days: [] }),
  "/integrations/status": () => ({ integrations: [] }),
  "/integrations/health": () => ({ providers: [] }),
  "/playlists/synced/spotify": () => ([]),
  "/playlists/local": () => ([]),
  "/notifications": () => ([]),
  "/notifications/unread-count": () => ({ count: 0 }),
  "/social/feed": () => ({ items: [] }),
  "/social/recommendations": () => ({ users: [] }),
  "/onboarding/goals": () => ({ goals: [] }),
  "/onboarding/genres": () => ({ genres: [] }),
  "/ask/discover": () => ({ signals: [] }),
  "/leaderboard/filters": () => ({ genres: [], periods: [] }),
  "/leaderboard/top-artists": () => ({ artists: [] }),
  "/leaderboard/top-tracks": () => ({ tracks: [] }),
  "/leaderboard/discover": () => ({ items: [] }),
  "/artist-studio/tracks": () => ({ tracks: [] }),
  "/artist-studio/sound-identity": () => ({ identity: {} }),
  "/artist-studio/performance": () => ({ performance: {} }),
  "/artist-studio/albums": () => ({ albums: [] }),
  "/rag/stats": () => ({ total: 0 }),
};

class ApiClient {
  private token: string | null = null;
  private cache = new Map<string, CacheEntry>();
  private inflight = new Map<string, Promise<any>>();
  private refreshPromise: Promise<boolean> | null = null;

  setToken(token: string) {
    const clean = (token || "").trim();
    if (!clean || clean === "undefined" || clean === "null" || clean.split(".").length !== 3) {
      this.clearToken();
      return;
    }
    this.token = clean;
    if (typeof window !== "undefined") {
      localStorage.setItem("token", clean);
    }
    this.clearCache();
  }

  setRefreshToken(token: string) {
    const clean = (token || "").trim();
    if (!clean || clean === "undefined" || clean === "null") return;
    if (typeof window !== "undefined") {
      localStorage.setItem("refresh_token", clean);
    }
  }

  getRefreshToken(): string | null {
    if (typeof window !== "undefined") {
      return localStorage.getItem("refresh_token");
    }
    return null;
  }

  getToken(): string | null {
    if (this.token && this.token.split(".").length === 3) return this.token;
    if (typeof window !== "undefined") {
      const raw = (localStorage.getItem("token") || "").trim();
      if (raw && raw !== "undefined" && raw !== "null" && raw.split(".").length === 3) {
        this.token = raw;
      } else {
        this.token = null;
        localStorage.removeItem("token");
      }
    }
    return this.token;
  }

  clearToken() {
    this.token = null;
    if (typeof window !== "undefined") {
      localStorage.removeItem("token");
      localStorage.removeItem("refresh_token");
      localStorage.removeItem("demo_mode");
    }
    this.clearCache();
  }

  isDemoMode(): boolean {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("demo_mode") === "1";
  }

  loginDemo() {
    if (typeof window !== "undefined") {
      localStorage.setItem("demo_mode", "1");
    }
    this.token = DEMO_TOKEN;
    if (typeof window !== "undefined") {
      localStorage.setItem("token", DEMO_TOKEN);
    }
    this.clearCache();
  }

  private async attemptTokenRefresh(): Promise<boolean> {
    if (this.refreshPromise) return this.refreshPromise;

    this.refreshPromise = (async () => {
      const refreshToken = this.getRefreshToken();
      if (!refreshToken) return false;
      try {
        const res = await fetch(`${API_BASE}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });
        if (!res.ok) return false;
        const data = await res.json();
        this.setToken(data.access_token);
        if (data.refresh_token) this.setRefreshToken(data.refresh_token);
        return true;
      } catch {
        return false;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  clearCache(prefix?: string) {
    if (!prefix) {
      this.cache.clear();
      return;
    }
    for (const key of this.cache.keys()) {
      if (key.includes(prefix)) this.cache.delete(key);
    }
  }

  private async request(path: string, options: RequestInit = {}, cfg: RequestConfig = {}) {
    // Demo mode: return mock data instead of hitting the backend
    if (this.isDemoMode()) {
      const basePath = path.split("?")[0];
      for (const key of Object.keys(DEMO_RESPONSES)) {
        if (basePath === key || basePath.startsWith(key + "/")) {
          return DEMO_RESPONSES[key]();
        }
      }
      // Fallback: return empty object for unknown endpoints
      return {};
    }

    const method = (options.method || "GET").toUpperCase();
    const isGet = method === "GET";
    const cacheKey = `${method}:${path}`;

    if (isGet && !cfg.skipCache) {
      const hit = this.cache.get(cacheKey);
      if (hit && hit.expiresAt > Date.now()) return hit.data;
      if (hit) this.cache.delete(cacheKey);

      // de-dupe concurrent identical GETs
      const inflight = this.inflight.get(cacheKey);
      if (inflight) return inflight;
    }

    const startedAt = (typeof performance !== "undefined" ? performance.now() : Date.now());

    const run = async () => {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...(options.headers as Record<string, string>),
      };

      const token = this.getToken();
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000);

      let res: Response;
      try {
        res = await fetch(`${API_BASE}${path}`, { ...options, headers, signal: controller.signal });
      } finally {
        clearTimeout(timeoutId);
      }

      if (res.status === 401 && !path.startsWith("/auth/refresh")) {
        const refreshed = await this.attemptTokenRefresh();
        if (refreshed) {
          const retryHeaders: Record<string, string> = {
            "Content-Type": "application/json",
            ...(options.headers as Record<string, string>),
          };
          const newToken = this.getToken();
          if (newToken) retryHeaders["Authorization"] = `Bearer ${newToken}`;
          const retryRes = await fetch(`${API_BASE}${path}`, { ...options, headers: retryHeaders });
          if (retryRes.ok) return retryRes.json();
        }
        this.clearToken();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("app:error", { detail: { message: "Session expired. Please log in again." } }));
          window.location.href = "/login";
        }
        throw new Error("Unauthorized");
      }

      if (!res.ok) {
        const error = await res.json().catch(() => ({ detail: "Request failed" }));
        const message = normalizeErrorMessage(error);
        if (typeof window !== "undefined" && !cfg.suppressErrors) {
          window.dispatchEvent(new CustomEvent("app:error", { detail: { message } }));
        }
        throw new Error(typeof message === "string" ? message : normalizeErrorMessage(message));
      }

      const data = await res.json();

      if (isGet && !cfg.skipCache) {
        this.cache.set(cacheKey, {
          data,
          expiresAt: Date.now() + (cfg.cacheTtlMs ?? 60_000),
        });
      }

      // Mutation invalidation (simple + safe)
      if (!isGet) {
        this.clearCache();
      }

      return data;
    };

    const reqPromise = run()
      .finally(() => {
        if (isGet && !cfg.skipCache) this.inflight.delete(cacheKey);
        if (typeof window !== "undefined") {
          const dur = (typeof performance !== "undefined" ? performance.now() : Date.now()) - startedAt;
          if (dur > 350) console.debug(`[api] ${method} ${path} ${Math.round(dur)}ms`);
        }
      });

    if (isGet && !cfg.skipCache) this.inflight.set(cacheKey, reqPromise);
    return reqPromise;
  }

  // Generic public methods
  async get(path: string) {
    return this.request(path);
  }

  async post(path: string, body?: any) {
    return this.request(path, {
      method: "POST",
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  }

  // Auth
  async register(email: string, username: string, password: string, displayName?: string) {
    const data = await this.request("/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, username, password, display_name: displayName || null }),
    });
    this.setToken(data.access_token);
    if (data.refresh_token) this.setRefreshToken(data.refresh_token);
    return data;
  }

  async login(email: string, password: string) {
    const data = await this.request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    this.setToken(data.access_token);
    if (data.refresh_token) this.setRefreshToken(data.refresh_token);
    return data;
  }

  async loginWithGoogle(credential: string) {
    const data = await this.request("/auth/google", {
      method: "POST",
      body: JSON.stringify({ credential }),
    });
    this.setToken(data.access_token);
    if (data.refresh_token) this.setRefreshToken(data.refresh_token);
    return data;
  }

  // User
  async getMe() {
    return this.request("/users/me", {}, { cacheTtlMs: 60_000 });
  }

  // Spotify
  async spotifyConnect() {
    return this.request("/spotify/connect", {}, { skipCache: true });
  }

  async spotifySearch(q: string, type = "track", limit = 10, offset = 0) {
    return this.request(`/spotify/search?q=${encodeURIComponent(q)}&type=${type}&limit=${limit}&offset=${offset}`, {}, { cacheTtlMs: 10_000 });
  }

  async spotifyTrack(spotifyId: string) {
    return this.request(`/spotify/track/${spotifyId}`, {}, { skipCache: true });
  }

  async albumTracks(albumId: string) {
    return this.request(`/spotify/album/${albumId}/tracks`, {}, { skipCache: true });
  }

  // Stats
  async topArtists(timeRange = "medium_term", limit = 20) {
    return this.request(`/stats/spotify/top-artists?time_range=${timeRange}&limit=${limit}`, {}, { cacheTtlMs: 60_000 });
  }

  async topTracks(timeRange = "medium_term", limit = 20) {
    return this.request(`/stats/spotify/top-tracks?time_range=${timeRange}&limit=${limit}`, {}, { cacheTtlMs: 60_000 });
  }

  async recentlyPlayed(limit = 50) {
    return this.request(`/stats/spotify/recently-played?limit=${limit}`, {}, { cacheTtlMs: 20_000 });
  }

  async genreProgression() {
    return this.request("/stats/spotify/genre-progression", {}, { cacheTtlMs: 60_000 });
  }

  async tasteProfile() {
    return this.request("/stats/combined/taste-profile", {}, { cacheTtlMs: 60_000 });
  }

  async combinedOverview() {
    return this.request("/stats/combined/overview", {}, { cacheTtlMs: 30_000 });
  }

  // Analysis
  async deepAnalysis(trackId: number) {
    return this.request(`/analysis/track/${trackId}/deep`, {}, { skipCache: true });
  }

  async compareTracksAdvanced(idA: number, idB: number) {
    return this.request(`/analysis/compare/${idA}/${idB}`, {}, { skipCache: true });
  }

  // Recommendations
  async underground(seedTrackId?: number, maxPopularity = 30, limit = 20) {
    const params = new URLSearchParams({ max_popularity: String(maxPopularity), limit: String(limit) });
    if (seedTrackId) params.set("seed_track_id", String(seedTrackId));
    return this.request(`/recommendations/underground?${params}`, {}, { skipCache: true });
  }

  // Ask Music
  async askMusic(query: string) {
    const data = await this.request(`/ask/v2?q=${encodeURIComponent(query)}`, {}, { skipCache: true });
    const query_intelligence = normalizeQueryIntelligenceFromAsk(query, data);
    return { ...data, query_intelligence };
  }

  // Ask Music (deterministic compare path)
  async askMusicCompare(query: string) {
    return this.request(`/ask/music?q=${encodeURIComponent(query)}`, {}, { skipCache: true });
  }

  async audioFeatures(trackId: string) {
    return this.request(`/spotify/audio-features/${trackId}`);
  }

  async audioFeaturesBatch(ids: string[]) {
    return this.request(`/spotify/audio-features-batch?ids=${ids.join(",")}`);
  }

  async playlistDna(playlistId: string) {
    return this.request(`/spotify/playlist/${playlistId}/dna`);
  }

  async artistNetwork(artistId: string) {
    return this.request(`/spotify/artist/${artistId}/network`);
  }

  async searchLyrics(artist: string, title: string) {
    return this.request(`/lyrics/search?artist=${encodeURIComponent(artist)}&title=${encodeURIComponent(title)}`, {}, { cacheTtlMs: 600_000 });
  }

  async artistConcerts(name: string) {
    return this.request(`/concerts/artist?name=${encodeURIComponent(name)}`);
  }

  async googleMusicVenues(location = "Cliffwood, NJ", radiusM = 15000) {
    return this.request(`/concerts/venues?location=${encodeURIComponent(location)}&radius_m=${radiusM}`);
  }

  async ticketmasterEvents(params: { q?: string; city?: string; stateCode?: string; size?: number } = {}) {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.city) qs.set("city", params.city);
    if (params.stateCode) qs.set("state_code", params.stateCode);
    qs.set("size", String(params.size || 20));
    return this.request(`/concerts/events?${qs.toString()}`, {}, { cacheTtlMs: 60_000 });
  }

  async eventIntelligence(params: {
    city?: string;
    stateCode?: string;
    dateWindow?: "tonight" | "this_week" | "this_month" | "any";
    maxDistanceKm?: number;
    genre?: string;
    maxPrice?: number;
    venueSize?: "all" | "small" | "mid" | "large";
    eventType?: "all" | "headline" | "festival" | "small_venue" | "club" | "arena";
    onlyFollowed?: boolean;
    discoveryMode?: "known" | "mix" | "discover";
    q?: string;
    size?: number;
  } = {}) {
    const qs = new URLSearchParams();
    if (params.city) qs.set("city", params.city);
    if (params.stateCode) qs.set("state_code", params.stateCode);
    if (params.dateWindow) qs.set("date_window", params.dateWindow);
    if (params.maxDistanceKm !== undefined) qs.set("max_distance_km", String(params.maxDistanceKm));
    if (params.genre) qs.set("genre", params.genre);
    if (params.maxPrice !== undefined) qs.set("max_price", String(params.maxPrice));
    if (params.venueSize) qs.set("venue_size", params.venueSize);
    if (params.eventType) qs.set("event_type", params.eventType);
    if (params.onlyFollowed !== undefined) qs.set("only_followed", String(params.onlyFollowed));
    if (params.discoveryMode) qs.set("discovery_mode", params.discoveryMode);
    if (params.q) qs.set("q", params.q);
    if (params.size !== undefined) qs.set("size", String(params.size));

    return this.request(`/concerts/intelligence?${qs.toString()}`, {}, { cacheTtlMs: 30_000 });
  }

  async breakoutScan() {
    return this.request("/signals/scan", { method: "POST" });
  }

  async breakoutArtists(genre?: string, limit = 15) {
    const qs = new URLSearchParams();
    if (genre) qs.set("genre", genre);
    qs.set("limit", String(limit));
    return this.request(`/signals/breakout?${qs.toString()}`, {}, { cacheTtlMs: 300_000 });
  }

  async artistMomentum(spotifyId: string) {
    return this.request(`/signals/artist/${spotifyId}/momentum`, {}, { cacheTtlMs: 300_000 });
  }

  async saveTrackToSpotify(trackId: string) {
    return this.request("/spotify/me/save-track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ track_id: trackId }) }, { suppressErrors: true });
  }

  async createSpotifyPlaylist(name: string, description: string, trackUris: string[]) {
    return this.request("/spotify/me/create-playlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, description, track_uris: trackUris }) });
  }

  getDiscoverySignals() {
    return this.request("/ask/discover", {}, { cacheTtlMs: 300_000 });
  }

  // Leaderboard
  async leaderboardFilters() {
    return this.request("/leaderboard/filters", {}, { cacheTtlMs: 60_000 });
  }
  async leaderboardTopArtists(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/leaderboard/top-artists?${qs}`, {}, { cacheTtlMs: 30_000 });
  }
  async leaderboardTopTracks(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/leaderboard/top-tracks?${qs}`, {}, { cacheTtlMs: 30_000 });
  }
  async discoverUploads(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request(`/leaderboard/discover?${qs}`, {}, { cacheTtlMs: 20_000 });
  }

  // Artist Studio
  async artistTracks() {
    return this.request("/artist-studio/tracks", {}, { cacheTtlMs: 20_000 });
  }

  async artistTrackDetail(uploadId: number) {
    return this.request(`/artist-studio/tracks/${uploadId}`, {}, { cacheTtlMs: 20_000 });
  }

  async artistSoundIdentity() {
    return this.request("/artist-studio/sound-identity", {}, { cacheTtlMs: 30_000 });
  }

  async artistPerformance() {
    return this.request("/artist-studio/performance", {}, { cacheTtlMs: 30_000 });
  }

  async uploadTrack(file: File, metadata: { title?: string; artist?: string; genre?: string; release_date?: string; artwork_url?: string; user_id: number }) {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("user_id", String(metadata.user_id));
    if (metadata.title) formData.append("title", metadata.title);
    if (metadata.artist) formData.append("artist", metadata.artist);
    if (metadata.genre) formData.append("genre", metadata.genre);
    if (metadata.release_date) formData.append("release_date", metadata.release_date);
    if (metadata.artwork_url) formData.append("artwork_url", metadata.artwork_url);

    const token = this.getToken();
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(`${API_BASE}/uploads/`, {
      method: "POST",
      headers,
      body: formData,
    });

    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: "Upload failed" }));
      throw new Error(error.detail || "Upload failed");
    }
    this.clearCache();
    return res.json();
  }

  // Profiles
  async getMyProfile() {
    return this.request("/profiles/me", {}, { cacheTtlMs: 20_000 });
  }
  async updateProfile(updates: Record<string, any>) {
    return this.request("/profiles/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
  }
  async uploadProfilePicture(file: File) {
    const formData = new FormData();
    formData.append("file", file);
    const token = this.getToken();
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(`${API_BASE}/profiles/me/picture`, { method: "POST", headers, body: formData });
    if (!res.ok) throw new Error("Upload failed");
    this.clearCache();
    return res.json();
  }
  async getUserProfile(username: string) {
    return this.request(`/profiles/user/${username}`, {}, { cacheTtlMs: 15_000 });
  }
  async searchProfiles(q: string, artistsOnly = false) {
    return this.request(`/profiles/search?q=${encodeURIComponent(q)}&artists_only=${artistsOnly}`, {}, { cacheTtlMs: 10_000 });
  }
  async followUser(userId: number) {
    return this.request(`/profiles/follow/${userId}`, { method: "POST" });
  }
  async unfollowUser(userId: number) {
    return this.request(`/profiles/follow/${userId}`, { method: "DELETE" });
  }
  async getUserFollowers(username: string) {
    return this.request(`/profiles/user/${username}/followers`, {}, { cacheTtlMs: 15_000 });
  }
  async getUserFollowing(username: string) {
    return this.request(`/profiles/user/${username}/following`, {}, { cacheTtlMs: 15_000 });
  }
  async recordStream(uploadId: number, durationListened: number) {
    return this.request("/profiles/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ upload_id: uploadId, duration_listened: durationListened }),
    });
  }
  async getStreamStats(username: string) {
    return this.request(`/profiles/user/${username}/streams`, {}, { cacheTtlMs: 20_000 });
  }

  // Social Graph
  async socialFeed(limit = 30) {
    return this.request(`/social/feed?limit=${limit}`, {}, { skipCache: true });
  }
  async friendRecommendations(limit = 10) {
    return this.request(`/social/recommendations?limit=${limit}`, {}, { cacheTtlMs: 60_000 });
  }
  async mutualTaste(userId: number) {
    return this.request(`/social/mutual/${userId}`, {}, { cacheTtlMs: 30_000 });
  }

  // Dynamic Playlists
  async generatePlaylist(params: { mood?: string; genre?: string; era?: string; seed_artists?: string[]; seed_tracks?: string[]; track_count?: number; description?: string }) {
    return this.request("/playlists/dynamic/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });
  }
  async playlistHistory(limit = 20) {
    return this.request(`/playlists/dynamic/history?limit=${limit}`, {}, { skipCache: true });
  }
  async getGeneratedPlaylist(id: number) {
    return this.request(`/playlists/dynamic/${id}`, {}, { skipCache: true });
  }

  // Notifications
  async getNotifications(limit = 50, unreadOnly = false) {
    return this.request(`/notifications?limit=${limit}&unread_only=${unreadOnly}`, {}, { skipCache: true });
  }
  async getUnreadCount() {
    return this.request("/notifications/unread-count", {}, { skipCache: true });
  }
  async markNotificationRead(id: number) {
    return this.request(`/notifications/${id}/read`, { method: "PATCH" });
  }
  async markAllNotificationsRead() {
    return this.request("/notifications/read-all", { method: "PATCH" });
  }
  async deleteNotification(id: number) {
    return this.request(`/notifications/${id}`, { method: "DELETE" });
  }

  // Integrations
  async integrationsStatus() {
    return this.request("/integrations/status", {}, { cacheTtlMs: 10000, skipCache: true });
  }
  async integrationConnect(provider: string) {
    return this.request(`/integrations/${provider}/connect`, {}, { skipCache: true });
  }
  async disconnectIntegration(provider: string) {
    return this.request(`/integrations/${provider}/disconnect`, { method: "DELETE" }, { skipCache: true });
  }
  async integrationSync(provider: string) {
    return this.request(`/integrations/${provider}/sync`, { method: "POST" }, { skipCache: true });
  }
  async integrationsHealth() {
    return this.request(`/integrations/health`, {}, { skipCache: true });
  }
  async refreshProviderTokens() {
    return this.request(`/integrations/tokens/refresh`, { method: "POST" }, { skipCache: true });
  }
  async appleMusicDevToken() {
    return this.request(`/integrations/apple-music/dev-token`, {}, { skipCache: true });
  }
  async appleMusicConnectWithUserToken(userToken: string) {
    return this.request(`/integrations/apple-music/user-token`, { method: "POST", body: JSON.stringify({ user_token: userToken }) }, { skipCache: true });
  }

  // SoundCloud
  async soundcloudProfile() {
    return this.request("/stats/soundcloud/profile", {}, { cacheTtlMs: 60_000 });
  }
  async soundcloudLikes(limit = 50, offset = 0) {
    return this.request(`/stats/soundcloud/likes?limit=${limit}&offset=${offset}`, {}, { cacheTtlMs: 30_000 });
  }
  async soundcloudTracks(limit = 50, offset = 0) {
    return this.request(`/stats/soundcloud/tracks?limit=${limit}&offset=${offset}`, {}, { cacheTtlMs: 30_000 });
  }
  async soundcloudPlaylists(limit = 50, offset = 0) {
    return this.request(`/stats/soundcloud/playlists?limit=${limit}&offset=${offset}`, {}, { cacheTtlMs: 30_000 });
  }
  async soundcloudFollowers(limit = 50, offset = 0) {
    return this.request(`/stats/soundcloud/followers?limit=${limit}&offset=${offset}`, {}, { cacheTtlMs: 30_000 });
  }
  async soundcloudFollowing(limit = 50, offset = 0) {
    return this.request(`/stats/soundcloud/following?limit=${limit}&offset=${offset}`, {}, { cacheTtlMs: 30_000 });
  }

  // Playlists
  async spotifySyncedPlaylists() {
    return this.request("/playlists/synced/spotify", {}, { skipCache: true });
  }
  async localPlaylists() {
    return this.request("/playlists/local", {}, { skipCache: true });
  }
  async playlistTracks(playlistId: string) {
    return this.request(`/spotify/playlists/${playlistId}/tracks`, {}, { skipCache: true });
  }

  async localPlaylistDetail(playlistId: string | number) {
    return this.request(`/playlists/${playlistId}`, {}, { skipCache: true });
  }

  // -- RAG (Retrieval-Augmented Generation) --
  async ragQuery(query: string, opts?: { doc_types?: string[]; top_k?: number; model?: string; system_prompt?: string; temperature?: number }) {
    return this.request("/rag/query", { method: "POST", body: JSON.stringify({ query, ...opts }) }, { skipCache: true });
  }
  async ragSearch(q: string, opts?: { top_k?: number; doc_types?: string; min_score?: number }) {
    const params = new URLSearchParams({ q });
    if (opts?.top_k) params.set("top_k", String(opts.top_k));
    if (opts?.doc_types) params.set("doc_types", opts.doc_types);
    if (opts?.min_score) params.set("min_score", String(opts.min_score));
    return this.request(`/rag/search?${params}`, {}, { skipCache: true });
  }
  async ragAsk(question: string, context?: string) {
    return this.request("/rag/ask", { method: "POST", body: JSON.stringify({ question, context }) }, { skipCache: true });
  }
  async ragDj(vibe: string, count = 10) {
    return this.request("/rag/dj", { method: "POST", body: JSON.stringify({ vibe, count }) }, { skipCache: true });
  }
  async ragSync() {
    return this.request("/rag/index/sync", { method: "POST" }, { skipCache: true });
  }
  async ragSeedGenres() {
    return this.request("/rag/index/genres", { method: "POST" }, { skipCache: true });
  }
  async ragStats() {
    return this.request("/rag/stats", {}, { skipCache: true });
  }
  async ragIngest(doc_type: string, title: string, content: string, metadata?: any) {
    return this.request("/rag/ingest", { method: "POST", body: JSON.stringify({ doc_type, title, content, metadata }) }, { skipCache: true });
  }

  async removePlaylistItem(playlistId: string | number, itemId: string | number) {
    return this.request(`/playlists/${playlistId}/tracks/${itemId}`, { method: "DELETE" }, { skipCache: true });
  }
  async createLocalPlaylist(payload: { name: string; description?: string; tracks?: any[] }) {
    return this.request("/playlists/local", { method: "POST", body: JSON.stringify(payload) }, { skipCache: true });
  }
  async getPlaylist(id: number) {
    return this.request(`/playlists/${id}`, {}, { skipCache: true });
  }

  async deleteLocalPlaylist(id: number) {
    return this.request(`/playlists/local/${id}`, { method: "DELETE" }, { skipCache: true });
  }
  async addTracksToLocalPlaylist(id: number, tracks: any[]) {
    return this.request(`/playlists/local/${id}/tracks`, { method: "POST", body: JSON.stringify({ tracks }) }, { skipCache: true });
  }
  async addTracksBulk(id: number, tracks: any[]) {
    return this.request(`/playlists/${id}/tracks/bulk`, { method: "POST", body: JSON.stringify({ tracks }) }, { skipCache: true });
  }
  async saveFromResults(payload: { playlist_name?: string; playlist_id?: number | null; create_if_missing?: boolean; source?: string; tracks: any[] }) {
    return this.request(`/playlists/save-from-results`, { method: "POST", body: JSON.stringify(payload) }, { skipCache: true });
  }
  async reorderLocalPlaylist(id: number, order: number[]) {
    return this.request(`/playlists/local/${id}/reorder`, { method: "POST", body: JSON.stringify({ order }) }, { skipCache: true });
  }
  async addPlaylistCollaborator(id: number, username: string, role: "viewer" | "collaborator" = "viewer") {
    return this.request(`/playlists/${id}/collaborators`, { method: "POST", body: JSON.stringify({ username, role }) }, { skipCache: true });
  }
  async sharePlaylist(id: number) {
    return this.request(`/playlists/${id}/share`, { method: "POST" }, { skipCache: true });
  }

  async publicPlaylistSearch(params: { q?: string; mood?: string; genre?: string; popularity?: string; limit?: number } = {}) {
    const qs = new URLSearchParams(params as any).toString();
    return this.request(`/playlists/public/search?${qs}`, {}, { skipCache: true });
  }
  async playlistMatchCheck(id: number, tracks: { title: string; artist?: string }[]) {
    return this.request(`/playlists/${id}/match-check`, { method: "POST", body: JSON.stringify({ tracks }) }, { skipCache: true });
  }

  // Chat
  async startChat(username: string) {
    return this.request("/chat/start", { method: "POST", body: JSON.stringify({ username }) }, { skipCache: true });
  }
  async conversations() {
    return this.request("/chat/conversations", {}, { skipCache: true });
  }
  async conversationMessages(conversationId: number, limit = 50, offset = 0) {
    return this.request(`/chat/conversations/${conversationId}/messages?limit=${limit}&offset=${offset}`, {}, { skipCache: true });
  }
  async markConversationRead(conversationId: number, lastReadMessageId: number) {
    return this.request(`/chat/conversations/${conversationId}/read`, { method: "POST", body: JSON.stringify({ last_read_message_id: lastReadMessageId }) }, { skipCache: true });
  }
  async deleteMessage(messageId: number) {
    return this.request(`/chat/messages/${messageId}/delete`, { method: "POST" }, { skipCache: true });
  }
  async reportMessage(messageId: number) {
    return this.request(`/chat/messages/${messageId}/report`, { method: "POST" }, { skipCache: true });
  }
  async sendMessage(conversationId: number, body: string) {
    return this.request(`/chat/conversations/${conversationId}/messages`, { method: "POST", body: JSON.stringify({ body }) }, { skipCache: true });
  }

  // Artist Albums
  async artistAlbums() {
    return this.request("/artist-studio/albums", {}, { skipCache: true });
  }
  async createArtistAlbum(payload: { title: string; artwork_url?: string; tracks: any[] }) {
    return this.request("/artist-studio/albums", { method: "POST", body: JSON.stringify(payload) }, { skipCache: true });
  }  // Deezer
  async deezerSearch(q: string, type = "track", limit = 20) {
    return this.request(`/deezer/search?q=${encodeURIComponent(q)}&type=${type}&limit=${limit}`, {}, { cacheTtlMs: 20_000 });
  }
  async deezerCharts(limit = 20) {
    return this.request(`/deezer/charts?limit=${limit}`, {}, { cacheTtlMs: 30_000 });
  }
  async deezerChartArtists(limit = 20) {
    return this.request(`/deezer/charts/artists?limit=${limit}`, {}, { cacheTtlMs: 30_000 });
  }
  async deezerGenres() {
    return this.request("/deezer/genres", {}, { cacheTtlMs: 60_000 });
  }
  async deezerGenreTracks(genreId: number) {
    return this.request(`/deezer/genre/${genreId}/tracks`, {}, { cacheTtlMs: 30_000 });
  }
  async deezerArtist(artistId: number) {
    return this.request(`/deezer/artist/${artistId}`, {}, { cacheTtlMs: 30_000 });
  }
  async deezerArtistTop(artistId: number, limit = 10) {
    return this.request(`/deezer/artist/${artistId}/top?limit=${limit}`, {}, { cacheTtlMs: 30_000 });
  }
  async deezerArtistRelated(artistId: number, limit = 20) {
    return this.request(`/deezer/artist/${artistId}/related?limit=${limit}`, {}, { cacheTtlMs: 30_000 });
  }
  async deezerTrack(trackId: number) {
    return this.request(`/deezer/track/${trackId}`, {}, { cacheTtlMs: 30_000 });
  }

  async youtubeSearchPreview(q: string, limit = 5) {
    return this.request(`/youtube/search_preview?q=${encodeURIComponent(q)}&limit=${limit}`, {}, { cacheTtlMs: 60_000 });
  }

  async youtubeTrendingMusic(region = "US", limit = 10) {
    try {
      return await this.request(`/youtube/trending_music?region=${encodeURIComponent(region)}&limit=${limit}`, {}, { cacheTtlMs: 120_000 });
    } catch {
      return { items: [], fallback: true };
    }
  }


  // Artist Profile
  async artistProfile(artistId: string) {
    return this.request(`/spotify/artist/${artistId}/profile`, {}, { cacheTtlMs: 300_000 });
  }

  async shazamAutocomplete(term: string) {
    return this.request(`/api/shazam/autocomplete?term=${encodeURIComponent(term)}`);
  }

  // Shazam Recognition
  async shazamRecognize(audioBlob: Blob) {
    const formData = new FormData();
    formData.append("file", audioBlob, "recording.webm");
    const token = this.getToken();
    const res = await fetch("/api/shazam/recognize", {
      method: "POST",
      headers: token ? { Authorization: "Bearer " + token } : {},
      body: formData,
    });
    if (!res.ok) throw new Error("Recognition failed");
    return res.json();
  }

  // Genius Lyrics
  async geniusSearch(q: string) {
    return this.request(`/genius/search?q=${encodeURIComponent(q)}`, {}, { cacheTtlMs: 300_000 });
  }
  async geniusLyrics(songId: number) {
    return this.request(`/genius/lyrics/${songId}`, {}, { cacheTtlMs: 600_000 });
  }

  // Music Features
  async moodPlaylist(mood: string, limit = 20) {
    return this.request(`/features/mood-playlist?mood=${encodeURIComponent(mood)}&limit=${limit}`);
  }
  async releaseRadar(limit = 20) {
    return this.request(`/features/release-radar?limit=${limit}`, {}, { cacheTtlMs: 300_000 });
  }
  async bpmMatch(trackId: string, limit = 10) {
    return this.request(`/features/bpm-match?track_id=${encodeURIComponent(trackId)}&limit=${limit}`);
  }
  async musicRoast() {
    return this.request(`/features/roast`);
  }
  async songBridge(start: string, end: string) {
    return this.request(`/features/bridge?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`);
  }
  async concertPredict(artist: string, location = "New Jersey") {
    return this.request(`/features/concert-predict?artist=${encodeURIComponent(artist)}&location=${encodeURIComponent(location)}`);
  }
  async playlistSurgery(playlistId: string) {
    return this.request(`/features/playlist-surgery?playlist_id=${encodeURIComponent(playlistId)}`);
  }
  async sampleDetection(track: string, artist = "") {
    return this.request(`/features/samples?track=${encodeURIComponent(track)}&artist=${encodeURIComponent(artist)}`);
  }
  async listeningTimeline() {
    return this.request(`/features/timeline`, {}, { cacheTtlMs: 300_000 });
  }
  async musicQuiz(topic = "general music", difficulty = "medium") {
    return this.request(`/features/quiz?topic=${encodeURIComponent(topic)}&difficulty=${encodeURIComponent(difficulty)}`);
  }
  async tasteMatch() {
    return this.request(`/features/taste-match`, {}, { cacheTtlMs: 120_000 });
  }

  // Behavior Tracking
  async trackEvent(event: { event_type: string; track_id?: string; artist_id?: string; query?: string; metadata?: any }) {
    return this.request("/events/track", { method: "POST", body: JSON.stringify(event) }, { suppressErrors: true }).catch(() => {});
  }

  // Listening History
  async getHistory(params: { page?: number; limit?: number; artist?: string; genre?: string; date_from?: string; date_to?: string; completed_only?: boolean; search?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.page) qs.set("page", String(params.page));
    if (params.limit) qs.set("limit", String(params.limit));
    if (params.artist) qs.set("artist", params.artist);
    if (params.genre) qs.set("genre", params.genre);
    if (params.date_from) qs.set("date_from", params.date_from);
    if (params.date_to) qs.set("date_to", params.date_to);
    if (params.completed_only !== undefined) qs.set("completed_only", String(params.completed_only));
    if (params.search) qs.set("search", params.search);
    return this.request(`/history?${qs}`, {}, { skipCache: true });
  }
  async getHistoryStats(period = "today") {
    return this.request(`/history/stats?period=${period}`, {}, { skipCache: true });
  }
  async getHistoryPatterns() {
    return this.request("/history/patterns", {}, { cacheTtlMs: 60_000 });
  }
  async recordHistoryEvent(event: { event_type: string; track_id?: string; track_title?: string; artist?: string; artwork?: string; duration_listened?: number; track_duration?: number; spotify_id?: string; video_id?: string; genre?: string }) {
    return this.request("/history/events", { method: "POST", body: JSON.stringify(event) }, { suppressErrors: true }).catch(() => {});
  }

  async personalizedRecommendations(limit = 20) {
    return this.request(`/recommendations/personalized?limit=${limit}`, {}, { cacheTtlMs: 60_000 });
  }

  // Onboarding
  async getGoals() {
    return this.request("/onboarding/goals", {}, { cacheTtlMs: 120_000 });
  }

  async getGenreTree() {
    return this.request("/onboarding/genres", {}, { cacheTtlMs: 120_000 });
  }
}

export const api = new ApiClient();







