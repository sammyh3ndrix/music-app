"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

const SEED_TRACKS = [
  { id: "1", title: "Blinding Lights", artist: "The Weeknd", genre: "pop" },
  { id: "2", title: "HUMBLE.", artist: "Kendrick Lamar", genre: "hip-hop" },
  { id: "3", title: "Bohemian Rhapsody", artist: "Queen", genre: "rock" },
  { id: "4", title: "Bad Guy", artist: "Billie Eilish", genre: "pop" },
  { id: "5", title: "Sicko Mode", artist: "Travis Scott", genre: "hip-hop" },
  { id: "6", title: "Stairway to Heaven", artist: "Led Zeppelin", genre: "rock" },
  { id: "7", title: "Shape of You", artist: "Ed Sheeran", genre: "pop" },
  { id: "8", title: "Money Trees", artist: "Kendrick Lamar", genre: "hip-hop" },
  { id: "9", title: "Lose Yourself", artist: "Eminem", genre: "hip-hop" },
  { id: "10", title: "Nights", artist: "Frank Ocean", genre: "r&b" },
  { id: "11", title: "XO Tour Llif3", artist: "Lil Uzi Vert", genre: "hip-hop" },
  { id: "12", title: "redrum", artist: "21 Savage", genre: "hip-hop" },
  { id: "13", title: "Levitating", artist: "Dua Lipa", genre: "pop" },
  { id: "14", title: "Essence", artist: "Wizkid", genre: "afrobeats" },
  { id: "15", title: "Get Lucky", artist: "Daft Punk", genre: "electronic" },
  { id: "16", title: "Take Five", artist: "Dave Brubeck", genre: "jazz" },
  { id: "17", title: "Jolene", artist: "Dolly Parton", genre: "country" },
  { id: "18", title: "Despacito", artist: "Luis Fonsi", genre: "latin" },
  { id: "19", title: "No Woman No Cry", artist: "Bob Marley", genre: "reggae" },
  { id: "20", title: "Smells Like Teen Spirit", artist: "Nirvana", genre: "rock" },
];

const GENRES = [
  { id: "hip-hop", label: "Hip-Hop", color: "from-orange-500 to-red-600" },
  { id: "pop", label: "Pop", color: "from-pink-500 to-purple-600" },
  { id: "rock", label: "Rock", color: "from-red-600 to-gray-700" },
  { id: "r&b", label: "R&B", color: "from-purple-500 to-indigo-600" },
  { id: "electronic", label: "Electronic", color: "from-cyan-500 to-blue-600" },
  { id: "jazz", label: "Jazz", color: "from-amber-500 to-yellow-600" },
  { id: "country", label: "Country", color: "from-yellow-600 to-orange-700" },
  { id: "latin", label: "Latin", color: "from-green-500 to-teal-600" },
  { id: "afrobeats", label: "Afrobeats", color: "from-emerald-500 to-green-700" },
  { id: "reggae", label: "Reggae", color: "from-green-600 to-yellow-500" },
  { id: "classical", label: "Classical", color: "from-gray-400 to-slate-600" },
  { id: "metal", label: "Metal", color: "from-gray-700 to-black" },
  { id: "indie", label: "Indie", color: "from-teal-400 to-emerald-600" },
  { id: "k-pop", label: "K-Pop", color: "from-rose-400 to-pink-600" },
  { id: "folk", label: "Folk", color: "from-amber-600 to-stone-600" },
];

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [selectedTracks, setSelectedTracks] = useState<string[]>([]);
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [completing, setCompleting] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && localStorage.getItem("onboarding_complete") === "true") {
      router.replace("/search");
    }
  }, [router]);

  const toggleTrack = (id: string) => {
    setSelectedTracks((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : prev.length < 10 ? [...prev, id] : prev
    );
  };

  const toggleGenre = (id: string) => {
    setSelectedGenres((prev) =>
      prev.includes(id) ? prev.filter((g) => g !== id) : prev.length < 5 ? [...prev, id] : prev
    );
  };

  const handleComplete = async () => {
    setCompleting(true);
    try {
      await api.post("/onboarding/complete", {
        seed_tracks: selectedTracks,
        seed_genres: selectedGenres,
      });
    } catch {}
    localStorage.setItem("onboarding_complete", "true");
    router.push("/search");
  };

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-white flex items-center justify-center p-4">
      <div className="max-w-2xl w-full">
        {/* Progress bar */}
        <div className="flex gap-1.5 mb-8">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className={`h-1 flex-1 rounded-full transition-all duration-500 ${
                i <= step ? "bg-purple-500" : "bg-white/10"
              }`}
            />
          ))}
        </div>

        {/* Step 0: Welcome */}
        <div className={`transition-all duration-500 ${step === 0 ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 hidden"}`}>
          <h1 className="text-4xl font-bold mb-4 bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
            Welcome to Music Platform
          </h1>
          <p className="text-lg text-white/60 mb-2">Your personal music intelligence engine.</p>
          <ul className="space-y-3 my-8 text-white/70">
            <li className="flex items-center gap-3"><span className="w-8 h-8 rounded-full bg-purple-500/20 flex items-center justify-center text-purple-400 text-sm font-bold">1</span> Search any song, artist, or vibe with AI</li>
            <li className="flex items-center gap-3"><span className="w-8 h-8 rounded-full bg-purple-500/20 flex items-center justify-center text-purple-400 text-sm font-bold">2</span> Get deep analysis on any track</li>
            <li className="flex items-center gap-3"><span className="w-8 h-8 rounded-full bg-purple-500/20 flex items-center justify-center text-purple-400 text-sm font-bold">3</span> Discover underground artists before they blow up</li>
          </ul>
          <button onClick={() => setStep(1)} className="w-full py-3 bg-purple-600 hover:bg-purple-500 rounded-xl font-semibold transition-colors">
            Get Started
          </button>
        </div>

        {/* Step 1: Spotify connect */}
        <div className={`transition-all duration-500 ${step === 1 ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 hidden"}`}>
          <h2 className="text-2xl font-bold mb-2">Connect Your Music</h2>
          <p className="text-white/50 mb-8">Link Spotify for personalized recommendations and stats.</p>
          <button
            onClick={async () => {
              try { await api.spotifyConnect(); } catch {}
              setStep(2);
            }}
            className="w-full py-3 bg-green-600 hover:bg-green-500 rounded-xl font-semibold mb-3 transition-colors"
          >
            Connect Spotify
          </button>
          <button onClick={() => setStep(2)} className="w-full py-3 bg-white/5 hover:bg-white/10 rounded-xl text-white/60 transition-colors">
            Skip for now
          </button>
        </div>

        {/* Step 2: Track selection */}
        <div className={`transition-all duration-500 ${step === 2 ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 hidden"}`}>
          <h2 className="text-2xl font-bold mb-1">Pick songs you like</h2>
          <p className="text-white/50 mb-6">Select 5-10 tracks to help us understand your taste.</p>
          <div className="grid grid-cols-2 gap-2 max-h-[400px] overflow-y-auto pr-2">
            {SEED_TRACKS.map((t) => (
              <button
                key={t.id}
                onClick={() => toggleTrack(t.id)}
                className={`text-left p-3 rounded-lg border transition-all ${
                  selectedTracks.includes(t.id)
                    ? "border-purple-500 bg-purple-500/15"
                    : "border-white/10 bg-white/5 hover:bg-white/10"
                }`}
              >
                <div className="font-medium text-sm truncate">{t.title}</div>
                <div className="text-xs text-white/40">{t.artist}</div>
              </button>
            ))}
          </div>
          <div className="flex gap-3 mt-6">
            <button onClick={() => setStep(1)} className="px-6 py-3 bg-white/5 hover:bg-white/10 rounded-xl transition-colors">Back</button>
            <button
              onClick={() => setStep(3)}
              disabled={selectedTracks.length < 3}
              className="flex-1 py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl font-semibold transition-colors"
            >
              Continue ({selectedTracks.length} selected)
            </button>
          </div>
        </div>

        {/* Step 3: Genre selection */}
        <div className={`transition-all duration-500 ${step === 3 ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 hidden"}`}>
          <h2 className="text-2xl font-bold mb-1">Pick your genres</h2>
          <p className="text-white/50 mb-6">Choose 3-5 genres you enjoy most.</p>
          <div className="grid grid-cols-3 gap-3">
            {GENRES.map((g) => (
              <button
                key={g.id}
                onClick={() => toggleGenre(g.id)}
                className={`p-4 rounded-xl text-center font-semibold text-sm transition-all ${
                  selectedGenres.includes(g.id)
                    ? `bg-gradient-to-br ${g.color} shadow-lg scale-105`
                    : "bg-white/5 hover:bg-white/10 text-white/70"
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
          <div className="flex gap-3 mt-6">
            <button onClick={() => setStep(2)} className="px-6 py-3 bg-white/5 hover:bg-white/10 rounded-xl transition-colors">Back</button>
            <button
              onClick={() => setStep(4)}
              disabled={selectedGenres.length < 2}
              className="flex-1 py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl font-semibold transition-colors"
            >
              Continue ({selectedGenres.length} selected)
            </button>
          </div>
        </div>

        {/* Step 4: Summary */}
        <div className={`transition-all duration-500 ${step === 4 ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4 hidden"}`}>
          <div className="text-center mb-8">
            <div className="text-5xl mb-4">&#127911;</div>
            <h2 className="text-3xl font-bold mb-2 bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
              Your taste profile is ready!
            </h2>
            <p className="text-white/50">We&apos;ll use your picks to personalize everything.</p>
          </div>
          <div className="bg-white/5 rounded-xl p-4 mb-4">
            <h3 className="font-semibold text-sm text-white/60 mb-2">Songs ({selectedTracks.length})</h3>
            <div className="flex flex-wrap gap-1.5">
              {selectedTracks.map((id) => {
                const t = SEED_TRACKS.find((s) => s.id === id);
                return t ? (
                  <span key={id} className="px-2 py-1 bg-purple-500/20 text-purple-300 rounded text-xs">{t.title}</span>
                ) : null;
              })}
            </div>
          </div>
          <div className="bg-white/5 rounded-xl p-4 mb-8">
            <h3 className="font-semibold text-sm text-white/60 mb-2">Genres ({selectedGenres.length})</h3>
            <div className="flex flex-wrap gap-1.5">
              {selectedGenres.map((id) => {
                const g = GENRES.find((x) => x.id === id);
                return g ? (
                  <span key={id} className="px-2 py-1 bg-pink-500/20 text-pink-300 rounded text-xs">{g.label}</span>
                ) : null;
              })}
            </div>
          </div>
          <button
            onClick={handleComplete}
            disabled={completing}
            className="w-full py-3 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 rounded-xl font-semibold transition-all disabled:opacity-60"
          >
            {completing ? "Setting up..." : "Start Exploring"}
          </button>
        </div>
      </div>
    </div>
  );
}
