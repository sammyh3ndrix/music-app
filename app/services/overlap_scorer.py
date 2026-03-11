from __future__ import annotations

from dataclasses import dataclass
from typing import Any


WEIGHTS = {
    "related_artist_overlap": 0.35,
    "featured_artist_graph_overlap": 0.30,
    "genre_overlap": 0.20,
    "collab_neighborhood_proximity": 0.15,
}


@dataclass
class SignalResult:
    value: float
    weight: float
    weighted: float
    evidence: str
    available: bool = True


def _norm_set(values: list[str] | set[str] | None) -> set[str]:
    if not values:
        return set()
    return {str(v).strip().lower() for v in values if str(v).strip()}


def _jaccard(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    union = a | b
    if not union:
        return 0.0
    return len(a & b) / len(union)


def _confidence_label(value: float) -> str:
    if value >= 0.7:
        return "high"
    if value >= 0.45:
        return "medium"
    return "low"


def score_album_overlap(album_a: dict[str, Any], album_b: dict[str, Any]) -> dict[str, Any]:
    related_a = _norm_set(album_a.get("related_artist_ids") or album_a.get("related_artists") or [])
    related_b = _norm_set(album_b.get("related_artist_ids") or album_b.get("related_artists") or [])

    features_a = _norm_set(album_a.get("featured_artist_ids") or album_a.get("featured_artists") or [])
    features_b = _norm_set(album_b.get("featured_artist_ids") or album_b.get("featured_artists") or [])

    genres_a = _norm_set(album_a.get("genres") or album_a.get("artist_genres") or [])
    genres_b = _norm_set(album_b.get("genres") or album_b.get("artist_genres") or [])

    neighbors_a = _norm_set(album_a.get("collab_neighborhood") or [])
    neighbors_b = _norm_set(album_b.get("collab_neighborhood") or [])

    signals: dict[str, SignalResult] = {}

    rel_available = bool(related_a or related_b)
    rel_score = _jaccard(related_a, related_b) if rel_available else 0.0
    signals["related_artist_overlap"] = SignalResult(
        value=rel_score,
        weight=WEIGHTS["related_artist_overlap"],
        weighted=rel_score * WEIGHTS["related_artist_overlap"],
        evidence=f"Shared related artists: {len(related_a & related_b)}",
        available=rel_available,
    )

    feat_available = bool(features_a or features_b)
    feat_direct = _jaccard(features_a, features_b) if feat_available else 0.0
    feat_neighbor_cross = _jaccard(features_a, related_b | neighbors_b) if feat_available else 0.0
    feat_neighbor_cross = max(feat_neighbor_cross, _jaccard(features_b, related_a | neighbors_a) if feat_available else 0.0)
    feat_score = max(feat_direct, feat_neighbor_cross * 0.85)
    signals["featured_artist_graph_overlap"] = SignalResult(
        value=feat_score,
        weight=WEIGHTS["featured_artist_graph_overlap"],
        weighted=feat_score * WEIGHTS["featured_artist_graph_overlap"],
        evidence=f"Shared/adjacent collaborators: {len(features_a & features_b)} direct",
        available=feat_available,
    )

    genre_available = bool(genres_a or genres_b)
    genre_score = _jaccard(genres_a, genres_b) if genre_available else 0.0
    signals["genre_overlap"] = SignalResult(
        value=genre_score,
        weight=WEIGHTS["genre_overlap"],
        weighted=genre_score * WEIGHTS["genre_overlap"],
        evidence=f"Shared genres: {len(genres_a & genres_b)}",
        available=genre_available,
    )

    collab_available = bool(neighbors_a or neighbors_b or related_a or related_b)
    collab_base_a = neighbors_a | related_a | features_a
    collab_base_b = neighbors_b | related_b | features_b
    collab_score = _jaccard(collab_base_a, collab_base_b) if collab_available else 0.0
    signals["collab_neighborhood_proximity"] = SignalResult(
        value=collab_score,
        weight=WEIGHTS["collab_neighborhood_proximity"],
        weighted=collab_score * WEIGHTS["collab_neighborhood_proximity"],
        evidence=f"Collab neighborhood overlap: {len(collab_base_a & collab_base_b)}",
        available=collab_available,
    )

    available_weight = sum(s.weight for s in signals.values() if s.available)
    raw_weighted = sum(s.weighted for s in signals.values())
    normalized = (raw_weighted / available_weight) if available_weight > 0 else 0.0

    weak_signals = [s for s in signals.values() if s.value >= 0.08]
    if normalized < 0.12 and len(weak_signals) >= 2:
        normalized = 0.12

    score = int(round(max(0.0, min(1.0, normalized)) * 100))

    missing_count = sum(1 for s in signals.values() if not s.available)
    signal_richness = min(
        1.0,
        (
            len(related_a) + len(related_b) + len(features_a) + len(features_b) + len(genres_a) + len(genres_b)
        ) / 40,
    )
    confidence = max(0.2, min(1.0, (1.0 - (missing_count * 0.18)) * (0.55 + 0.45 * signal_richness)))
    if score >= 60 and available_weight >= 0.7 and signal_richness >= 0.45:
        confidence = min(1.0, confidence + 0.12)

    reasons = sorted(
        [
            {
                "signal": k,
                "contribution": round(v.weighted * 100, 2),
                "score": round(v.value * 100, 1),
                "weight": v.weight,
                "evidence": v.evidence,
            }
            for k, v in signals.items()
        ],
        key=lambda x: x["contribution"],
        reverse=True,
    )

    shared_related_names = sorted(list((_norm_set(album_a.get("related_artists") or []) & _norm_set(album_b.get("related_artists") or []))))

    return {
        "score": score,
        "confidence": round(confidence, 2),
        "confidence_label": _confidence_label(confidence),
        "weights": WEIGHTS,
        "signals": {
            k: {
                "score": round(v.value, 4),
                "weight": v.weight,
                "weighted": round(v.weighted, 4),
                "available": v.available,
            }
            for k, v in signals.items()
        },
        "top_reasons": reasons[:4],
        "shared_related_artists": shared_related_names[:12],
    }
