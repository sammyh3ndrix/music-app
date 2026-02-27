"use client";

import { useEffect, useState, useRef } from "react";
import WebGLBackground from "@/components/WebGLBackground";
import Link from "next/link";

const FEATURES = [
  {
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 18V5l12-2v13"/>
        <circle cx="6" cy="18" r="3"/>
        <circle cx="18" cy="16" r="3"/>
      </svg>
    ),
    title: "Listen",
    desc: "Discover music uploaded by artists",
    href: "/listen",
  },
  {
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2a4 4 0 0 1 4 4c0 1.5-.8 2.8-2 3.5L14 12H10l0-2.5A4 4 0 0 1 12 2z"/>
        <path d="M10 12h4v2a2 2 0 0 1-4 0v-2z"/>
        <circle cx="12" cy="18" r="1"/>
        <path d="M12 15v2"/>
      </svg>
    ),
    title: "AI Search",
    desc: "Natural language music queries",
    href: "/search",
  },

  {
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>
      </svg>
    ),
    title: "Underground Discovery",
    desc: "Find hidden gems before they blow up",
    href: "/underground",
  },
  {
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
      </svg>
    ),
    title: "Audio Stats",
    desc: "Cross-platform insights and trends",
    href: "/stats",
  },
  {
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
      </svg>
    ),
    title: "Platform Sync",
    desc: "Spotify, Apple Music, and more",
    href: "/sync",
  },
  {
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 3h5v5"/>
        <path d="M8 3H3v5"/>
        <path d="M21 3l-7 7"/>
        <path d="M3 3l7 7"/>
        <path d="M16 21h5v-5"/>
        <path d="M8 21H3v-5"/>
        <path d="M21 21l-7-7"/>
        <path d="M3 21l7-7"/>
      </svg>
    ),
    title: "Compare",
    desc: "Side-by-side track analysis",
    href: "/compare",
  },
];

const CENTER_WORDS = [
  "Explore", "Discover", "Uncover", "Dive In", "Listen",
  "Analyze", "Search", "Vibe", "Feel", "Decode",
  "Unlock", "Dig Deep", "Curate", "Immerse", "Wander",
];

const DAILY_ARTIST_POOLS = [
  ["Drake", "The Weeknd", "Future", "SZA", "Travis Scott"],
  ["Kendrick Lamar", "J. Cole", "Tyler, The Creator", "Frank Ocean", "Brent Faiyaz"],
  ["Playboi Carti", "Yeat", "Ken Carson", "Destroy Lonely", "SoFaygo"],
  ["Burna Boy", "Tems", "Wizkid", "Asake", "Rema"],
  ["Bad Bunny", "Feid", "Karol G", "Rauw Alejandro", "Myke Towers"],
  ["Doja Cat", "Ariana Grande", "Billie Eilish", "Sabrina Carpenter", "Olivia Rodrigo"],
  ["Metro Boomin", "21 Savage", "Gunna", "Lil Baby", "Don Toliver"],
];
type DailyPick = {
  id: string;
  artist: string;
  track: string;
  genre: string;
  artwork: string;
  reason: string;
};

const PICK_TRACKS = ["Headlines", "Nights", "After Hours", "Snooze", "Runnin", "All The Stars"];
const PICK_GENRES = ["Hip-Hop", "R&B", "Afrobeats", "Alt Rap", "Trap Soul", "Pop"];
const PICK_ARTWORKS = [
  "https://picsum.photos/seed/daily1/240/240",
  "https://picsum.photos/seed/daily2/240/240",
  "https://picsum.photos/seed/daily3/240/240",
  "https://picsum.photos/seed/daily4/240/240",
  "https://picsum.photos/seed/daily5/240/240",
  "https://picsum.photos/seed/daily6/240/240",
];

const buildDailyPicks = (artists: string[]): DailyPick[] =>
  artists.slice(0, 6).map((artist, i, arr) => ({
    id: `${artist}-${i}`,
    artist,
    track: PICK_TRACKS[i % PICK_TRACKS.length],
    genre: PICK_GENRES[i % PICK_GENRES.length],
    artwork: PICK_ARTWORKS[i % PICK_ARTWORKS.length],
    reason: `Recommended because you've been listening to ${arr[(i + 1) % arr.length]} and ${arr[(i + 2) % arr.length]}.`,
  }));

function FeatureCarousel({ features }: { features: any[] }) {
  const [entered, setEntered] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [wordIndex, setWordIndex] = useState(0);
  const [wordFade, setWordFade] = useState(true);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const t1 = setTimeout(() => setEntered(true), 100);
    return () => clearTimeout(t1);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setWordFade(false);
      setTimeout(() => {
        setWordIndex((prev) => (prev + 1) % CENTER_WORDS.length);
        setWordFade(true);
      }, 400);
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let start: number | null = null;
    const animate = (ts: number) => {
      if (!start) start = ts;
      setRotation(((ts - start) / 100) % 360);
      rafRef.current = requestAnimationFrame(animate);
    };
    rafRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  const count = features.length;
  const radius = 340;

  return (
    <div className="relative" style={{ height: "800px", width: "800px", margin: "60px auto 0" }}>
      {features.map((f: any, i: number) => {
        const angle = (360 / count) * i + rotation;
        const rad = (angle * Math.PI) / 180;
        const targetX = Math.cos(rad) * radius;
        const targetY = Math.sin(rad) * radius;

        // Scale based on Y position (items in front appear larger)
        const depthScale = 0.85 + (Math.sin(rad) + 1) * 0.1;
        const depthZ = Math.round((Math.sin(rad) + 1) * 5);

        return (
          <Link
            key={f.title}
            href={f.href}
            className="feature-card absolute"
            style={{
              width: "280px",
              left: "50%",
              top: "50%",
              transform: entered
                ? `translate(calc(-50% + ${targetX}px), calc(-50% + ${targetY}px)) scale(${depthScale})`
                : `translate(calc(-50% + -600px), calc(-50% + -600px)) scale(0.3) rotate(-90deg)`,
              transition: entered
                ? `transform 0.06s linear`
                : `transform 1.2s cubic-bezier(0.16, 1, 0.3, 1) ${i * 0.1}s`,
              opacity: entered ? (0.6 + (Math.sin(rad) + 1) * 0.2) : 0,
              zIndex: depthZ,
              padding: "32px",
              textAlign: "center",
            }}
          >
            <div className="feature-icon mx-auto mb-2" style={{ display: "flex", justifyContent: "center" }}>{f.icon}</div>
            <div className="text-xl font-bold mb-2">{f.title}</div>
            <div className="text-sm" style={{ color: "var(--text-dim)" }}>{f.desc}</div>
          </Link>
        );
      })}
      {/* Center label */}
      <div className="absolute" style={{
        left: "50%", top: "50%",
        transform: "translate(-50%, -50%)",
        textAlign: "center",
        zIndex: 15,
        opacity: entered ? 1 : 0,
        transition: "opacity 1.5s ease 0.8s",
      }}>
        <div className="text-4xl font-bold uppercase tracking-[0.3em] transition-opacity duration-400" style={{ color: "var(--accent)", opacity: wordFade ? 1 : 0 }}>{CENTER_WORDS[wordIndex]}</div>
      </div>
    </div>
  );
}

export default function Home() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [savedPickIds, setSavedPickIds] = useState<string[]>([]);

  const dayIndex = new Date().getDay();
  const todaysTopArtists = DAILY_ARTIST_POOLS[dayIndex % DAILY_ARTIST_POOLS.length];
  const dailyPicks = buildDailyPicks(todaysTopArtists);
  const featuredPick = dailyPicks[0] || null;
  useEffect(() => {
    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    setLoggedIn(!!token);
  }, []);

  return (
    <>
      <WebGLBackground />
      <div className="relative min-h-screen flex flex-col noise" style={{ zIndex: 1 }}>
        {/* Navbar */}
        <nav className="landing-nav animate-fade-up">
          <div className="text-base font-semibold tracking-wide" style={{ color: "var(--fg)" }}>
            <span style={{ color: "var(--accent)" }}>â—</span>&nbsp;&nbsp;MUSIC PLATFORM
          </div>
          <div className="flex items-center gap-8">
            <Link href="/artists" className="nav-link">
              For Artists
            </Link>
            {loggedIn ? (
              <>
                <Link href="/dashboard" className="btn-primary-nav">
                  Dashboard
                </Link>
                <button
                  onClick={() => { localStorage.removeItem("token"); setLoggedIn(false); }}
                  className="nav-link"
                  style={{ cursor: "pointer", background: "none", border: "none" }}
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <Link href="/login" className="nav-link">
                  Log In
                </Link>
                <Link href="/register" className="btn-primary-nav">
                  Get Started
                </Link>
              </>
            )}
          </div>
        </nav>

        {/* Hero */}
        <main className="flex-1 flex flex-col items-center justify-center px-8 text-center pb-24 relative">
          <div className="hero-text-backdrop" />

          <div className="relative z-10 flex flex-col items-center">
            {loggedIn ? (
              <>
                <p className="animate-fade-up delay-1 text-lg font-bold tracking-[0.35em] uppercase mb-10" style={{ color: "#c084fc" }}>
                  Welcome Back
                </p>

                <h1 className="animate-fade-up delay-2" style={{ fontSize: "clamp(4rem, 10vw, 8rem)", fontWeight: 700, letterSpacing: "-0.03em", lineHeight: 0.95 }}>
                  <span className="text-white font-bold">Your Music</span>
                  <br />
                  <span className="gradient-text reflective-shiny" style={{ fontSize: "0.85em" }}>awaits.</span>
                </h1>

                <p className="animate-fade-up delay-3 mt-10 text-2xl max-w-2xl leading-relaxed" style={{ color: "rgba(255,255,255,0.55)" }}>
                  Jump back into your dashboard or explore something new.
                </p>

                <div className="animate-fade-up delay-4 mt-14 flex gap-5">
                  <Link href="/dashboard" className="btn-hero-primary" style={{ padding: "18px 40px", fontSize: "18px" }}>
                    Go to Dashboard &rarr;
                  </Link>
                  <Link href="/search" className="btn-hero-ghost" style={{ padding: "18px 40px", fontSize: "18px" }}>
                    Search Music
                  </Link>
                </div>
              </>
            ) : (
              <>
                <p className="animate-fade-up delay-1 text-xs font-semibold tracking-[0.35em] uppercase mb-8" style={{ color: "#c084fc" }}>
                  Discover &middot; Analyze &middot; Compare
                </p>

                <h1 className="animate-fade-up delay-2 hero-heading">
                  <span className="text-white font-bold">Music Intelligence</span>
                  <br />
                  <span className="gradient-text hero-heading-sub">redefined.</span>
                </h1>

                <p className="animate-fade-up delay-3 mt-8 text-base max-w-xl leading-relaxed hero-subtext">
                  Discover hidden patterns in sound. Compare tracks with AI.
                  Analyze tempo, energy, mood, and trends across platforms.
                </p>

                <div className="animate-fade-up delay-4 mt-12 flex gap-4">
                  <Link href="/register" className="btn-hero-primary">
                    Start Exploring &rarr;
                  </Link>
                  <Link href="/login" className="btn-hero-ghost">
                    Sign In
                  </Link>
                </div>

                <div className="animate-fade-up delay-5 mt-10 flex items-center gap-6 flex-wrap justify-center">
                  <span className="social-proof-item">AI-powered insights across 50M+ tracks</span>
                  <span className="social-proof-dot">&middot;</span>
                  <span className="social-proof-item">Built for artists, analysts, and curators</span>
                  <span className="social-proof-dot">&middot;</span>
                  <span className="social-proof-item">Spotify &amp; Apple Music compatible</span>
                </div>
              </>
            )}


            <section className="animate-fade-up delay-5 mt-10 w-full max-w-4xl rounded-3xl p-5 text-left" style={{ background: "linear-gradient(180deg, rgba(18,24,36,0.78), rgba(12,14,18,0.8))", border: "1px solid rgba(255,255,255,0.12)", boxShadow: "0 20px 60px rgba(0,0,0,0.35), 0 0 36px rgba(148,163,184,0.10)" }}>
              <div className="flex items-center justify-between mb-5">
                <p className="text-[11px] font-bold tracking-[0.28em] uppercase" style={{ color: "rgba(226,232,240,0.9)" }}>Daily Picks</p>
                <span className="text-xs px-3 py-1 rounded-full" style={{ color: "rgba(255,255,255,0.65)", border: "1px solid rgba(255,255,255,0.16)", background: "rgba(255,255,255,0.04)" }}>Updated daily</span>
              </div>

              {!dailyPicks.length ? (
                <div className="rounded-2xl p-8 text-center" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)" }}>
                  <p className="text-base font-medium">No recommendations yet—sync a platform to personalize.</p>
                </div>
              ) : (
                <>
                  {featuredPick && (
                    <div className="rounded-2xl p-5 mb-4" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.1)" }}>
                      <div className="flex flex-col sm:flex-row gap-4 sm:items-center">
                        <img src={featuredPick.artwork} alt={featuredPick.artist} className="w-24 h-24 rounded-xl object-cover" style={{ border: "1px solid rgba(255,255,255,0.14)" }} />
                        <div className="flex-1 min-w-0">
                          <p className="text-2xl font-bold truncate">{featuredPick.track}</p>
                          <p className="text-sm mt-1" style={{ color: "rgba(255,255,255,0.72)" }}>{featuredPick.artist}</p>
                          <span className="inline-block mt-2 px-2.5 py-1 rounded-full text-[11px]" style={{ color: "rgba(226,232,240,0.95)", background: "rgba(148,163,184,0.16)", border: "1px solid rgba(148,163,184,0.35)" }}>{featuredPick.genre}</span>
                          <p className="text-xs mt-3" style={{ color: "rgba(255,255,255,0.62)" }}>{featuredPick.reason}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 mt-4">
                        <Link href={`/search?q=${encodeURIComponent(`preview ${featuredPick.track} by ${featuredPick.artist}`)}`} className="px-3 py-2 rounded-xl text-xs font-semibold" style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)" }}>Play Preview</Link>
                        <button onClick={() => setSavedPickIds((prev) => prev.includes(featuredPick.id) ? prev.filter((id) => id !== featuredPick.id) : [...prev, featuredPick.id])} className="px-3 py-2 rounded-xl text-xs font-semibold" style={{ background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.12)" }}>{savedPickIds.includes(featuredPick.id) ? "Added" : "Add to Library"}</button>
                        <Link href={`/search?q=${encodeURIComponent(`who sounds like ${featuredPick.artist}`)}`} className="px-3 py-2 rounded-xl text-xs font-semibold" style={{ background: "rgba(148,163,184,0.16)", border: "1px solid rgba(148,163,184,0.35)", color: "rgba(226,232,240,0.95)" }}>Explore Artist</Link>
                      </div>
                    </div>
                  )}

                  {dailyPicks.length > 1 && (
                    <div className="flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory" style={{ scrollbarWidth: "thin" }}>
                      {dailyPicks.slice(1, 7).map((pick) => (
                        <article key={pick.id} className="snap-start shrink-0 w-[260px] rounded-2xl p-4" style={{ background: "rgba(255,255,255,0.035)", border: "1px solid rgba(255,255,255,0.1)" }}>
                          <div className="flex items-center gap-3 mb-3">
                            <img src={pick.artwork} alt={pick.artist} className="w-14 h-14 rounded-lg object-cover" />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate">{pick.track}</p>
                              <p className="text-xs truncate" style={{ color: "rgba(255,255,255,0.62)" }}>{pick.artist}</p>
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <Link href={`/search?q=${encodeURIComponent(`preview ${pick.track} by ${pick.artist}`)}`} className="text-[11px] px-2.5 py-1.5 rounded-lg" style={{ background: "rgba(255,255,255,0.08)" }}>Play Preview</Link>
                            <Link href={`/search?q=${encodeURIComponent(`who sounds like ${pick.artist}`)}`} className="text-[11px] px-2.5 py-1.5 rounded-lg" style={{ background: "rgba(148,163,184,0.16)", color: "rgba(226,232,240,0.95)", border: "1px solid rgba(148,163,184,0.35)" }}>Explore Artist</Link>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </>
              )}
            </section>
            {/* Features Carousel */}
            <FeatureCarousel features={FEATURES} />
          </div>

          <div className="scroll-cue animate-fade-up delay-5">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.4 }}>
              <path d="M7 13l5 5 5-5"/>
              <path d="M7 6l5 5 5-5"/>
            </svg>
          </div>
        </main>

        <footer className="relative z-10 px-10 py-8 flex items-center justify-between text-xs" style={{ color: "var(--text-dim)", borderTop: "1px solid var(--card-border)" }}>
          <span>&copy; 2026 Music Platform</span>
          <span style={{ opacity: 0.5 }}>Phase 1&ndash;8 Complete</span>
        </footer>
      </div>
    </>
  );
}










