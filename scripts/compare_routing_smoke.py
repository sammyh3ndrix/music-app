"""Lightweight regression checks for deterministic compare routing."""

from app.routes.ask_music import _extract_compare_mode, _is_explicit_compare_query


def _assert_compare(query: str, expected_mode: str) -> None:
    q = query.lower().strip()
    assert _is_explicit_compare_query(q), f"expected explicit compare match: {query}"
    mode = _extract_compare_mode(q)
    assert mode == expected_mode, f"expected mode={expected_mode}, got={mode} for query={query}"


if __name__ == "__main__":
    _assert_compare("compare artists drake vs kendrick lamar", "artists")
    _assert_compare("compare genres trap vs drill", "genres")
    _assert_compare("compare tracks sicko mode vs humble", "tracks")
    print("compare routing smoke tests passed")
