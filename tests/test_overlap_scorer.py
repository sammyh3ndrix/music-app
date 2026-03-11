from app.services.overlap_scorer import score_album_overlap


def _album(**kwargs):
    base = {
        "related_artist_ids": [],
        "related_artists": [],
        "featured_artist_ids": [],
        "featured_artists": [],
        "genres": [],
        "collab_neighborhood": [],
    }
    base.update(kwargs)
    return base


def test_heroes_and_villains_vs_utopia_not_zero():
    a = _album(
        related_artist_ids=["travis", "future", "young-thug", "gunna"],
        related_artists=["Travis Scott", "Future", "Young Thug", "Gunna"],
        featured_artist_ids=["travis", "future", "young-thug", "don-toliver"],
        genres=["trap", "southern hip hop", "hip hop"],
        collab_neighborhood=["Metro Boomin", "21 Savage", "NAV", "Quavo"],
    )
    b = _album(
        related_artist_ids=["future", "young-thug", "drake", "metro"],
        related_artists=["Future", "Young Thug", "Drake", "Metro Boomin"],
        featured_artist_ids=["future", "drake", "sza", "the-weeknd"],
        genres=["trap", "hip hop", "psychedelic trap"],
        collab_neighborhood=["Travis Scott", "Metro Boomin", "21 Savage", "Don Toliver"],
    )

    result = score_album_overlap(a, b)
    assert result["score"] >= 30
    assert result["confidence_label"] in {"medium", "high"}


def test_astroworld_vs_utopia_high_overlap():
    a = _album(
        related_artist_ids=["future", "thug", "drake", "weeknd", "metro"],
        featured_artist_ids=["drake", "weeknd", "frank", "takeoff", "21"],
        genres=["hip hop", "trap", "southern hip hop"],
        collab_neighborhood=["Don Toliver", "Metro Boomin", "Sheck Wes", "NAV"],
    )
    b = _album(
        related_artist_ids=["future", "thug", "drake", "weeknd", "metro"],
        featured_artist_ids=["drake", "weeknd", "sza", "21", "beyonce"],
        genres=["hip hop", "trap", "psychedelic trap"],
        collab_neighborhood=["Don Toliver", "Metro Boomin", "Sheck Wes", "NAV"],
    )

    result = score_album_overlap(a, b)
    assert result["score"] >= 60
    assert result["confidence_label"] == "high"


def test_rap_pair_with_sparse_data_gets_floor_not_false_zero():
    a = _album(
        related_artist_ids=["future"],
        featured_artist_ids=["drake"],
        genres=["hip hop"],
    )
    b = _album(
        related_artist_ids=["metro"],
        featured_artist_ids=["future"],
        genres=["trap", "hip hop"],
    )

    result = score_album_overlap(a, b)
    assert result["score"] >= 12
    assert result["confidence_label"] in {"low", "medium"}
