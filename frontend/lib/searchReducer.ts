// Search page state reducer - consolidates ~90 useState hooks into one useReducer

export type TypeaheadItem = {
  kind: "text" | "track" | "profile";
  label: string;
  sub?: string;
  image?: string;
  query: string;
  score: number;
  profileId?: string;
  trackId?: string;
  trackTitle?: string;
  trackArtist?: string;
  previewUrl?: string;
};

export type SearchMode = "auto" | "ask" | "tracks" | "artists" | "profiles" | "playlists" | "discover";
export type ScanStage = "idle" | "listening" | "analyzing" | "matched" | "error";

export interface SearchState {
  // Search
  query: string;
  results: any;
  spotifyResults: any[];
  profileResults: any[];
  playlistResults: any[];
  loading: boolean;
  saving: string | null;
  focused: boolean;
  searchMode: SearchMode;
  searchError: string | null;
  searchHistory: string[];
  resultPage: number;

  // Discovery
  discoverySignals: any;
  tasteDNA: any;
  discoveryLoading: boolean;
  socialTrending: any[];
  artistOrigins: any[];
  dailyRecs: any[];
  dailyAlbums: any[];
  dailyArtists: any[];
  trySomethingNew: any[];

  // Feature states
  audioIdFile: File | null;
  audioIdResult: any;
  audioIdLoading: boolean;
  breakoutArtists: any;
  breakoutLoading: boolean;
  moodRecs: any;
  moodLoading: boolean;
  crossTrending: any;
  crossTrendingLoading: boolean;
  trendingPlatformFilter: string;
  lyricsResult: any;
  lyricsLoading: boolean;
  samplesResult: any;
  samplesLoading: boolean;

  // DJ mode
  djMode: boolean;
  djVibe: string;
  djBuilding: boolean;

  // Music map
  showMusicMap: boolean;

  // Typeahead
  typeahead: TypeaheadItem[];
  showTypeahead: boolean;
  typeaheadIndex: number;
  relatedQueries: string[];
  smartFilters: { bpm?: string; energy?: string; key?: string; decade?: string };

  // Playlist builder
  playlistBuilderOpen: boolean;
  playlistQueue: any[];
  queueIndex: number;
  queueAutoplay: boolean;

  // Vault playlists
  vaultPlaylists: any[];
  createPlaylistOpen: boolean;
  newPlaylistName: string;
  newPlaylistPublic: boolean;
  playlistSearch: string;
  playlistSort: "recent" | "az" | "tracks";
  expandedPlaylistId: string | null;
  expandedPlaylistTracks: any[];
  playlistPins: number[];
  dragOverPlaylistId: number | null;

  // Likes
  likedTracks: any[];
  likedAlbums: any[];

  // Telemetry
  telemetryOpen: boolean;
  telemetryStats: { topQueries: Array<{ q: string; count: number }>; topErrors: Array<{ msg: string; count: number }> };

  // Preview & player
  hoverPreviewId: string | null;
  pinnedQueries: string[];
  playingPreview: string | null;
  compareSelection: string[];
  savingTrack: string | null;
  savedTracks: Set<string>;
  creatingPlaylist: boolean;

  // Save-to-playlist modal
  saveToPlaylistOpen: boolean;
  saveTracks: any[];
  savePlaylistMode: "create" | "existing";
  savePlaylistName: string;
  savePlaylistId: number | null;
  saveSubmitting: boolean;
  saveToast: string | null;

  // Player
  currentTrack: { id: string; title: string; artist: string; artwork: string; previewUrl: string; duration: number } | null;
  playerProgress: number;
  playerVolume: number;
  isPlaying: boolean;

  // Theme
  theme: "dark" | "light";

  // Audio features & fallbacks
  audioFeatures: Record<string, any>;
  previewFallbacks: Record<string, { deezerPreview?: string; deezerLink?: string; soundcloudLink?: string }>;

  // Lyrics & concerts
  lyrics: { text: string; loading: boolean } | null;
  concerts: any[] | null;
  nearbyVenues: any[] | null;

  // Albums
  albumHistory: string[];
  shuffleMode: boolean;
  albumAnalysis: any | null;
  albumAnalysisLoading: boolean;
  albumTrackMenu: string | null;
  trackMenu: string | null;

  // YouTube
  youtubePreviews: any[];
  youtubeNowPlaying: any | null;

  // Layout
  libraryOpen: boolean;
  analyticsOpen: boolean;

  // Artist profile
  artistProfile: any;
  artistProfileLoading: boolean;

  // Recording / SoundScan
  isRecording: boolean;
  recordingStatus: string;
  scanModalOpen: boolean;
  scanStage: ScanStage;
  audioLevel: number;
  scanCountdown: number;

  // Suggestions
  suggestionIndex: number;
  suggestionPool: string[];
  activeSuggestions: string[];
  chipFade: boolean;
  similarCarouselIndex: number;
}

export const FALLBACK_SUGGESTIONS = [
  "Find underground rap gems", "Analyze Blinding Lights",
  "Compare Drake and Kendrick", "What's my top genre?",
  "Find chill lo-fi beats", "Show me rage rap tracks",
];

export function getInitialState(): SearchState {
  let pinnedQueries: string[] = [];
  if (typeof window !== "undefined") {
    try { pinnedQueries = JSON.parse(localStorage.getItem("pinnedQueries") || "[]"); } catch { pinnedQueries = []; }
  }

  return {
    query: "",
    results: null,
    spotifyResults: [],
    profileResults: [],
    playlistResults: [],
    loading: false,
    saving: null,
    focused: false,
    searchMode: "auto",
    searchError: null,
    searchHistory: (() => { try { return JSON.parse(localStorage.getItem("searchHistory") || "[]").slice(0, 20); } catch { return []; } })(),
    resultPage: 1,

    discoverySignals: null,
    tasteDNA: null,
    discoveryLoading: false,
    socialTrending: [],
    artistOrigins: [],
    dailyRecs: [],
    dailyAlbums: [],
    dailyArtists: [],
    trySomethingNew: [],

    audioIdFile: null,
    audioIdResult: null,
    audioIdLoading: false,
    breakoutArtists: null,
    breakoutLoading: false,
    moodRecs: null,
    moodLoading: false,
    crossTrending: null,
    crossTrendingLoading: false,
    trendingPlatformFilter: "all",
    lyricsResult: null,
    lyricsLoading: false,
    samplesResult: null,
    samplesLoading: false,

    djMode: false,
    djVibe: "",
    djBuilding: false,

    showMusicMap: false,

    typeahead: [],
    showTypeahead: false,
    typeaheadIndex: -1,
    relatedQueries: [],
    smartFilters: {},

    playlistBuilderOpen: false,
    playlistQueue: [],
    queueIndex: 0,
    queueAutoplay: false,

    vaultPlaylists: [],
    createPlaylistOpen: false,
    newPlaylistName: "",
    newPlaylistPublic: false,
    playlistSearch: "",
    playlistSort: "recent",
    expandedPlaylistId: null,
    expandedPlaylistTracks: [],
    playlistPins: [],
    dragOverPlaylistId: null,

    likedTracks: [],
    likedAlbums: [],

    telemetryOpen: false,
    telemetryStats: { topQueries: [], topErrors: [] },

    hoverPreviewId: null,
    pinnedQueries,
    playingPreview: null,
    compareSelection: [],
    savingTrack: null,
    savedTracks: new Set(),
    creatingPlaylist: false,

    saveToPlaylistOpen: false,
    saveTracks: [],
    savePlaylistMode: "create",
    savePlaylistName: "",
    savePlaylistId: null,
    saveSubmitting: false,
    saveToast: null,

    currentTrack: null,
    playerProgress: 0,
    playerVolume: 0.5,
    isPlaying: false,

    theme: "dark",

    audioFeatures: {},
    previewFallbacks: {},

    lyrics: null,
    concerts: null,
    nearbyVenues: null,

    albumHistory: [],
    shuffleMode: false,
    albumAnalysis: null,
    albumAnalysisLoading: false,
    albumTrackMenu: null,
    trackMenu: null,

    youtubePreviews: [],
    youtubeNowPlaying: null,

    libraryOpen: true,
    analyticsOpen: true,

    artistProfile: null,
    artistProfileLoading: false,

    isRecording: false,
    recordingStatus: "",
    scanModalOpen: false,
    scanStage: "idle",
    audioLevel: 0,
    scanCountdown: 0,

    suggestionIndex: 0,
    suggestionPool: FALLBACK_SUGGESTIONS,
    activeSuggestions: FALLBACK_SUGGESTIONS.slice(0, 6),
    chipFade: true,
    similarCarouselIndex: 0,
  };
}

export type SearchAction =
  | { type: "SET_FIELD"; field: keyof SearchState; value: any }
  | { type: "SET_FIELDS"; fields: Partial<SearchState> }
  | { type: "SET_LOADING"; loading: boolean }
  | { type: "SET_RESULTS"; results: any }
  | { type: "SET_ERROR"; error: string | null }
  | { type: "SET_SPOTIFY_RESULTS"; spotifyResults: any[] }
  | { type: "SET_QUERY"; query: string }
  | { type: "SET_MODE"; mode: SearchMode }
  | { type: "SET_TYPEAHEAD"; typeahead: TypeaheadItem[] }
  | { type: "CLEAR_TYPEAHEAD" }
  | { type: "OPEN_ANALYSIS"; results: any; spotifyResults?: any[] }
  | { type: "OPEN_ALBUM"; results: any; spotifyResults: any[]; query: string }
  | { type: "OPEN_ARTIST_PROFILE"; artistProfile: any; loading?: boolean }
  | { type: "RESET_VIEW" }
  | { type: "START_SEARCH"; query: string }
  | { type: "SEARCH_COMPLETE"; results: any; spotifyResults?: any[]; profileResults?: any[]; playlistResults?: any[] }
  | { type: "UPDATE_LIKED_TRACKS"; likedTracks: any[] }
  | { type: "UPDATE_LIKED_ALBUMS"; likedAlbums: any[] }
  | { type: "ADD_SAVED_TRACK"; trackId: string }
  | { type: "UPDATE_PINNED_QUERIES"; pinnedQueries: string[] }
  | { type: "SET_PLAYLIST_QUEUE"; queue: any[]; index?: number; autoplay?: boolean }
  | { type: "TOGGLE_COMPARE"; name: string }
  | { type: "UPDATE_SAVE_TRACKS"; index: number; selected: boolean }
  | { type: "PLAYER_ENDED" }
  ;

export function searchReducer(state: SearchState, action: SearchAction): SearchState {
  switch (action.type) {
    case "SET_FIELD":
      return { ...state, [action.field]: action.value };

    case "SET_FIELDS":
      return { ...state, ...action.fields };

    case "SET_LOADING":
      return { ...state, loading: action.loading };

    case "SET_RESULTS":
      return { ...state, results: action.results };

    case "SET_ERROR":
      return { ...state, searchError: action.error };

    case "SET_SPOTIFY_RESULTS":
      return { ...state, spotifyResults: action.spotifyResults };

    case "SET_QUERY":
      return { ...state, query: action.query };

    case "SET_MODE":
      return {
        ...state,
        searchMode: action.mode,
        typeahead: [],
        showTypeahead: false,
        typeaheadIndex: -1,
      };

    case "SET_TYPEAHEAD":
      return { ...state, typeahead: action.typeahead };

    case "CLEAR_TYPEAHEAD":
      return { ...state, typeahead: [], showTypeahead: false, typeaheadIndex: -1 };

    case "OPEN_ANALYSIS":
      return {
        ...state,
        results: action.results,
        spotifyResults: action.spotifyResults || [],
        artistProfile: null,
        searchError: null,
      };

    case "OPEN_ALBUM":
      return {
        ...state,
        results: action.results,
        spotifyResults: action.spotifyResults,
        query: action.query,
        artistProfile: null,
        albumAnalysis: null,
      };

    case "OPEN_ARTIST_PROFILE":
      return {
        ...state,
        artistProfile: action.artistProfile,
        artistProfileLoading: action.loading ?? false,
        results: null,
        spotifyResults: [],
      };

    case "RESET_VIEW":
      return {
        ...state,
        query: "",
        results: null,
        artistProfile: null,
        searchMode: "auto",
      };

    case "START_SEARCH":
      return {
        ...state,
        query: action.query,
        loading: true,
        results: null,
        artistProfile: null,
        spotifyResults: [],
        similarCarouselIndex: 0,
        searchError: null,
        showTypeahead: false,
        searchHistory: [action.query, ...state.searchHistory.filter(h => h !== action.query)].slice(0, 20),
      };

    case "SEARCH_COMPLETE":
      return {
        ...state,
        loading: false,
        results: action.results ?? state.results,
        spotifyResults: action.spotifyResults ?? state.spotifyResults,
        profileResults: action.profileResults ?? state.profileResults,
        playlistResults: action.playlistResults ?? state.playlistResults,
      };

    case "UPDATE_LIKED_TRACKS":
      return { ...state, likedTracks: action.likedTracks };

    case "UPDATE_LIKED_ALBUMS":
      return { ...state, likedAlbums: action.likedAlbums };

    case "ADD_SAVED_TRACK":
      return { ...state, savedTracks: new Set(state.savedTracks).add(action.trackId) };

    case "UPDATE_PINNED_QUERIES":
      return { ...state, pinnedQueries: action.pinnedQueries };

    case "SET_PLAYLIST_QUEUE":
      return {
        ...state,
        playlistQueue: action.queue,
        queueIndex: action.index ?? 0,
        queueAutoplay: action.autoplay ?? state.queueAutoplay,
      };

    case "TOGGLE_COMPARE": {
      const prev = state.compareSelection;
      let next: string[];
      if (prev.includes(action.name)) {
        next = prev.filter(n => n !== action.name);
      } else if (prev.length >= 2) {
        next = [prev[1], action.name];
      } else {
        next = [...prev, action.name];
      }
      return { ...state, compareSelection: next };
    }

    case "UPDATE_SAVE_TRACKS":
      return {
        ...state,
        saveTracks: state.saveTracks.map((x, ix) => ix === action.index ? { ...x, _selected: action.selected } : x),
      };

    case "PLAYER_ENDED":
      return {
        ...state,
        isPlaying: false,
        playingPreview: null,
        currentTrack: null,
        playerProgress: 0,
      };

    default:
      return state;
  }
}
