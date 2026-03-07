from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
backend = (ROOT / "app" / "routes" / "ask_music.py").read_text(encoding="utf-8")
frontend = (ROOT / "frontend" / "app" / "compare" / "page.tsx").read_text(encoding="utf-8")

# Backend payload contracts for compare intents
assert '"intent": "compare_artists"' in backend, "compare_artists intent missing"
assert '"artist_a": artist_a' in backend and '"artist_b": artist_b' in backend, "artist compare payload missing artist_a/artist_b"

assert '"intent": "compare_genres"' in backend, "compare_genres intent missing"
assert '"genre_intel": intel' in backend, "genre compare payload missing genre_intel"
assert '"data": {' in backend and '"type": "genres"' in backend, "genre compare payload missing data.type=genres"

assert '"intent": "compare_tracks"' in backend, "compare_tracks intent missing"
assert '"tracks": {' in backend, "track compare payload missing tracks map"

# Frontend resiliency expectations
assert 'compareIntent.includes("compare_genre")' in frontend, "frontend compare intent check is too strict for genres"
assert 'compareIntent.includes("compare_track")' in frontend, "frontend compare intent check is too strict for tracks"
assert 'Genre Comparison Summary' in frontend, "genre fallback summary block missing"
assert 'Track Comparison Summary' in frontend, "track fallback summary block missing"
assert 'Comparison Summary' in frontend, "artist fallback summary block missing"
assert 'normalizeHeader' in frontend and 'parseSections' in frontend, "section parsing helper missing"

print("compare_contract_smoke: OK")
