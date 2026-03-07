from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User
from app.auth import get_current_user
from app.schemas import OnboardingGoals, OnboardingGenres, UserResponse
from pydantic import BaseModel

router = APIRouter(prefix="/onboarding", tags=["onboarding"])

AVAILABLE_GOALS = [
    "search_new_music",
    "compare_tracks",
    "understand_taste",
    "discover_underground",
    "analyze_audio",
    "create_playlists",
    "view_stats",
    "get_sheet_music",
]

GENRE_TREE = {
    "hip_hop": {
        "name": "Hip Hop",
        "subgenres": {
            "trap": {"name": "Trap", "subgenres": ["hard_trap", "melodic_trap", "phonk"]},
            "boom_bap": {"name": "Boom Bap", "subgenres": ["east_coast", "jazz_rap"]},
            "drill": {"name": "Drill", "subgenres": ["uk_drill", "ny_drill", "chicago_drill"]},
            "lo_fi": {"name": "Lo-Fi Hip Hop", "subgenres": []},
            "conscious": {"name": "Conscious", "subgenres": []},
        },
    },
    "r_and_b": {
        "name": "R&B",
        "subgenres": {
            "contemporary_rnb": {"name": "Contemporary R&B", "subgenres": []},
            "neo_soul": {"name": "Neo Soul", "subgenres": []},
            "alternative_rnb": {"name": "Alternative R&B", "subgenres": []},
        },
    },
    "pop": {
        "name": "Pop",
        "subgenres": {
            "synth_pop": {"name": "Synth Pop", "subgenres": []},
            "indie_pop": {"name": "Indie Pop", "subgenres": []},
            "k_pop": {"name": "K-Pop", "subgenres": []},
            "dance_pop": {"name": "Dance Pop", "subgenres": []},
        },
    },
    "rock": {
        "name": "Rock",
        "subgenres": {
            "alt_rock": {"name": "Alternative Rock", "subgenres": []},
            "indie_rock": {"name": "Indie Rock", "subgenres": []},
            "punk": {"name": "Punk", "subgenres": ["pop_punk", "hardcore", "post_punk"]},
            "metal": {"name": "Metal", "subgenres": ["heavy_metal", "death_metal", "nu_metal"]},
        },
    },
    "electronic": {
        "name": "Electronic",
        "subgenres": {
            "house": {"name": "House", "subgenres": ["deep_house", "tech_house", "progressive_house"]},
            "techno": {"name": "Techno", "subgenres": []},
            "dubstep": {"name": "Dubstep", "subgenres": []},
            "drum_and_bass": {"name": "Drum & Bass", "subgenres": []},
            "edm": {"name": "EDM", "subgenres": []},
        },
    },
    "country": {
        "name": "Country",
        "subgenres": {
            "modern_country": {"name": "Modern Country", "subgenres": []},
            "country_rock": {"name": "Country Rock", "subgenres": []},
            "bluegrass": {"name": "Bluegrass", "subgenres": []},
            "outlaw_country": {"name": "Outlaw Country", "subgenres": []},
        },
    },
    "latin": {
        "name": "Latin",
        "subgenres": {
            "reggaeton": {"name": "Reggaeton", "subgenres": []},
            "latin_trap": {"name": "Latin Trap", "subgenres": []},
            "salsa": {"name": "Salsa", "subgenres": []},
            "bachata": {"name": "Bachata", "subgenres": []},
        },
    },
    "jazz": {
        "name": "Jazz",
        "subgenres": {
            "smooth_jazz": {"name": "Smooth Jazz", "subgenres": []},
            "bebop": {"name": "Bebop", "subgenres": []},
            "fusion": {"name": "Fusion", "subgenres": []},
        },
    },
    "classical": {
        "name": "Classical",
        "subgenres": {
            "orchestral": {"name": "Orchestral", "subgenres": []},
            "chamber": {"name": "Chamber Music", "subgenres": []},
            "contemporary_classical": {"name": "Contemporary", "subgenres": []},
        },
    },
    "reggae": {
        "name": "Reggae",
        "subgenres": {
            "dancehall": {"name": "Dancehall", "subgenres": []},
            "dub": {"name": "Dub", "subgenres": []},
            "roots": {"name": "Roots Reggae", "subgenres": []},
        },
    },
    "afrobeats": {
        "name": "Afrobeats",
        "subgenres": {
            "afro_pop": {"name": "Afro Pop", "subgenres": []},
            "afro_fusion": {"name": "Afro Fusion", "subgenres": []},
            "amapiano": {"name": "Amapiano", "subgenres": []},
        },
    },
}


@router.get("/goals")
def get_available_goals():
    """Get list of available onboarding goals for the user to pick from."""
    return {
        "goals": [
            {"id": "search_new_music", "label": "Search New Music", "icon": "🔍"},
            {"id": "compare_tracks", "label": "Compare Tracks", "icon": "⚖️"},
            {"id": "understand_taste", "label": "Understand My Music Taste", "icon": "🧠"},
            {"id": "discover_underground", "label": "Discover Underground Artists", "icon": "💎"},
            {"id": "analyze_audio", "label": "Analyze Audio", "icon": "📊"},
            {"id": "create_playlists", "label": "Create Playlists", "icon": "📝"},
            {"id": "view_stats", "label": "View My Stats", "icon": "📈"},
            {"id": "get_sheet_music", "label": "Get Sheet Music", "icon": "🎼"},
        ]
    }


@router.post("/goals", response_model=UserResponse)
def set_goals(goals: OnboardingGoals, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.onboarding_goals = goals.goals
    db.commit()
    db.refresh(user)
    return user


@router.get("/genres")
def get_genre_tree():
    """Get the full genre → subgenre → sub-subgenre tree."""
    return {"genres": GENRE_TREE}


@router.post("/genres", response_model=UserResponse)
def set_genres(genres: OnboardingGenres, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.onboarding_genres = genres.genres
    db.commit()
    db.refresh(user)
    return user


class OnboardingComplete(BaseModel):
    seed_tracks: list[str] = []
    seed_genres: list[str] = []


@router.post("/complete")
def complete_onboarding(
    body: OnboardingComplete = OnboardingComplete(),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user.onboarding_complete = True
    if body.seed_genres:
        user.onboarding_genres = {"selected": body.seed_genres}
    db.commit()
    db.refresh(user)
    return {"status": "complete", "user_id": user.id, "seed_tracks": body.seed_tracks, "seed_genres": body.seed_genres}
