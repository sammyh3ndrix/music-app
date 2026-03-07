"""Lightweight regression checks for artist top-tracks routing heuristics."""

from app.routes.ask_music import _extract_artist_top_tracks_target


def run() -> None:
    cases = [
        ("Top Lil Uzi Vert songs to dive into", "lil uzi vert"),
        ("top rage rap songs", None),
    ]

    for query, expected in cases:
        got = _extract_artist_top_tracks_target(query.lower())
        assert got == expected, f"Query={query!r} expected={expected!r} got={got!r}"

    print("artist_top_tracks_routing: OK")


if __name__ == "__main__":
    run()
