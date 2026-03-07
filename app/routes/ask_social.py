"""Social domain handlers — compare, compare_artists, compare_genres.

Extracted from ask_music.py for modularity. The core _handle_comparison
function remains in ask_music.py due to heavy coupling; this module
provides the router entry point and can host new social features.
"""
from fastapi import APIRouter

router = APIRouter()

# The comparison handler is deeply integrated with ask_music.py utilities
# (_fetch_spotify_artist, _fetch_artist_top_tracks, _get_or_build_genre_profile, etc.)
# It's imported and called from ask_music.py directly.
# New social features (follow system, feed) will be added here.
