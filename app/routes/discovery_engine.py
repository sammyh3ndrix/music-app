"""
Discovery Engine — Real signal computation for Music Intelligence Lab.
Computes: Signal Feed, Bridge Map, Contrast Engine, Opportunity Gaps,
          Emerging Nodes, Scene Drift, Discovery Confidence.
"""
from __future__ import annotations
from concurrent.futures import ThreadPoolExecutor, as_completed
from collections import Counter, defaultdict
import httpx
import os
import time
import random
import math


def _spotify_headers_from_user(user, db):
    """Get Spotify headers, refreshing token if needed."""
    if not user.spotify_access_token:
        return None
    test = httpx.get("https://api.spotify.com/v1/me",
                     headers={"Authorization": f"Bearer {user.spotify_access_token}"}, timeout=5)
    if test.status_code == 401 and user.spotify_refresh_token and db:
        try:
            cid = os.getenv("SPOTIFY_CLIENT_ID", "")
            csecret = os.getenv("SPOTIFY_CLIENT_SECRET", "")
            resp = httpx.post("https://accounts.spotify.com/api/token", data={
                "grant_type": "refresh_token",
                "refresh_token": user.spotify_refresh_token,
                "client_id": cid,
                "client_secret": csecret,
            }, timeout=10)
            if resp.status_code == 200:
                new_token = resp.json().get("access_token")
                if new_token:
                    user.spotify_access_token = new_token
                    db.commit()
                    return {"Authorization": f"Bearer {new_token}"}
        except Exception:
            pass
        return None
    if test.status_code != 200:
        return None
    return {"Authorization": f"Bearer {user.spotify_access_token}"}


def compute_discovery_signals(user, db) -> dict:
    """
    Compute all discovery signals in parallel.
    Returns the full Music Intelligence Lab data structure.
    """
    t0 = time.time()
    headers = _spotify_headers_from_user(user, db)

    results = {
        "signal_feed": {"key": "Signal Feed", "sub": "Live cross-platform movement", "score": 0, "items": [], "q": "trending cross platform artists"},
        "bridge_map": {"key": "Bridge Map", "sub": "Artists connecting scenes", "score": 0, "items": [], "q": "genre bridge artists"},
        "contrast_engine": {"key": "Contrast Engine", "sub": "High-distance compare pairs", "score": 0, "items": [], "q": "contrast engine pairs"},
        "opportunity_gaps": {"key": "Opportunity Gaps", "sub": "Platform imbalance opportunities", "score": 0, "items": [], "q": "platform imbalance artists"},
        "emerging_nodes": {"name": "Emerging Nodes", "val": "0%", "raw": 0},
        "scene_drift": {"name": "Scene Drift", "val": "0.00", "raw": 0.0},
        "discovery_confidence": {"name": "Discovery Confidence", "val": "0", "raw": 0},
    }

    if not headers:
        results["discovery_confidence"]["val"] = "30"
        results["discovery_confidence"]["raw"] = 30
        return {"signals": results, "elapsed_ms": int((time.time() - t0) * 1000)}

    # Get user's top artists for context
    top_artists = []
    try:
        r = httpx.get("https://api.spotify.com/v1/me/top/artists",
                      headers=headers, params={"limit": 50, "time_range": "medium_term"}, timeout=12)
        if r.status_code == 200:
            top_artists = r.json().get("items", [])
    except Exception:
        pass

    if not top_artists:
        results["discovery_confidence"]["val"] = "40"
        results["discovery_confidence"]["raw"] = 40
        return {"signals": results, "elapsed_ms": int((time.time() - t0) * 1000)}

    # Run all signal computations in parallel
    with ThreadPoolExecutor(max_workers=4) as executor:
        futs = {
            executor.submit(_compute_signal_feed, headers, top_artists): "signal_feed",
            executor.submit(_compute_bridge_map, headers, top_artists): "bridge_map",
            executor.submit(_compute_contrast_engine, top_artists): "contrast_engine",
            executor.submit(_compute_opportunity_gaps, headers, top_artists): "opportunity_gaps",
        }
        for fut in as_completed(futs, timeout=20):
            key = futs[fut]
            try:
                data = fut.result()
                if data:
                    results[key].update(data)
            except Exception as e:
                print(f"[DISCOVERY] {key} error: {e}")

    # Compute meta signals
    results["emerging_nodes"] = _compute_emerging_nodes(top_artists)
    results["scene_drift"] = _compute_scene_drift(top_artists)

    # Discovery confidence = average of all signal scores
    scores = [results[k].get("score", 0) for k in ["signal_feed", "bridge_map", "contrast_engine", "opportunity_gaps"]]
    avg_conf = int(sum(scores) / len(scores)) if scores else 0
    results["discovery_confidence"] = {"name": "Discovery Confidence", "val": str(avg_conf), "raw": avg_conf}

    return {"signals": results, "elapsed_ms": int((time.time() - t0) * 1000)}


def _compute_signal_feed(headers, top_artists) -> dict:
    """
    Signal Feed: Find artists from user's taste that are trending (high recent popularity).
    Cross-references Spotify popularity with Deezer fan counts.
    """
    trending = []
    # Get related artists for top 5 artists
    seen = set()
    for artist in top_artists[:5]:
        aid = artist.get("id")
        if not aid:
            continue
        try:
            r = httpx.get(f"https://api.spotify.com/v1/artists/{aid}/related-artists",
                         headers=headers, timeout=8)
            if r.status_code != 200:
                continue
            for rel in r.json().get("artists", []):
                rid = rel.get("id")
                if rid in seen:
                    continue
                seen.add(rid)
                pop = rel.get("popularity", 0)
                followers = int((rel.get("followers") or {}).get("total", 0))
                # Trending signal: high popularity relative to followers (viral potential)
                if pop > 20:
                    momentum = (pop * pop) / (math.log10(max(followers, 1)) * 10)
                    trending.append({
                        "name": rel.get("name"),
                        "popularity": pop,
                        "followers": followers,
                        "momentum": round(momentum, 1),
                        "genres": rel.get("genres", [])[:3],
                        "image": (rel.get("images") or [{}])[0].get("url"),
                        "spotify_url": (rel.get("external_urls") or {}).get("spotify"),
                        "spotify_id": rid,
                    })
        except Exception:
            continue

    # Cross-reference top trending with Deezer
    trending.sort(key=lambda x: x.get("momentum", 0), reverse=True)
    top_trending = trending[:15]

    for item in top_trending[:5]:
        try:
            dr = httpx.get("https://api.deezer.com/search/artist",
                          params={"q": item["name"], "limit": 1}, timeout=5)
            if dr.status_code == 200:
                data = dr.json().get("data", [])
                if data:
                    item["deezer_fans"] = data[0].get("nb_fan", 0)
                    item["cross_platform"] = True
        except Exception:
            pass

    cross_platform_count = sum(1 for t in top_trending if t.get("cross_platform"))
    score = min(99, int(60 + (cross_platform_count * 5) + (len(top_trending) * 1.5)))

    return {
        "score": score,
        "items": top_trending[:8],
        "meta": {"total_scanned": len(seen), "cross_platform_matches": cross_platform_count},
    }


def _compute_bridge_map(headers, top_artists) -> dict:
    """
    Bridge Map: Find artists who bridge two different genre scenes.
    An artist is a bridge if they have genres from two distinct clusters.
    """
    # Build genre clusters from user's top artists
    genre_artists = defaultdict(list)
    for a in top_artists:
        for g in a.get("genres", []):
            genre_artists[g].append(a.get("name"))

    # Find genre pairs that rarely co-occur
    genre_list = list(genre_artists.keys())
    bridges = []

    for a in top_artists[:20]:
        artist_genres = a.get("genres", [])
        if len(artist_genres) < 2:
            continue

        # Check if this artist's genres span different clusters
        for i, g1 in enumerate(artist_genres):
            for g2 in artist_genres[i+1:]:
                # Genres are "distant" if they share few artists
                g1_set = set(genre_artists.get(g1, []))
                g2_set = set(genre_artists.get(g2, []))
                overlap = len(g1_set & g2_set)
                total = len(g1_set | g2_set)
                if total > 0:
                    distance = 1 - (overlap / total)
                    if distance > 0.6:  # High distance = bridging
                        bridges.append({
                            "name": a.get("name"),
                            "genre_a": g1,
                            "genre_b": g2,
                            "bridge_strength": round(distance * 100),
                            "popularity": a.get("popularity", 0),
                            "image": (a.get("images") or [{}])[0].get("url"),
                            "spotify_url": (a.get("external_urls") or {}).get("spotify"),
                        })

    # Also check related artists for bridges
    if headers:
        for artist in top_artists[:3]:
            aid = artist.get("id")
            if not aid:
                continue
            try:
                r = httpx.get(f"https://api.spotify.com/v1/artists/{aid}/related-artists",
                             headers=headers, timeout=8)
                if r.status_code == 200:
                    for rel in r.json().get("artists", []):
                        rel_genres = rel.get("genres", [])
                        user_genres = set()
                        for a in top_artists[:10]:
                            user_genres.update(a.get("genres", []))
                        matching = [g for g in rel_genres if g in user_genres]
                        non_matching = [g for g in rel_genres if g not in user_genres]
                        if matching and non_matching:
                            bridges.append({
                                "name": rel.get("name"),
                                "genre_a": matching[0],
                                "genre_b": non_matching[0],
                                "bridge_strength": round(len(non_matching) / max(len(rel_genres), 1) * 100),
                                "popularity": rel.get("popularity", 0),
                                "image": (rel.get("images") or [{}])[0].get("url"),
                                "spotify_url": (rel.get("external_urls") or {}).get("spotify"),
                            })
            except Exception:
                continue

    # Dedupe by name
    seen = set()
    unique_bridges = []
    for b in bridges:
        if b["name"] not in seen:
            seen.add(b["name"])
            unique_bridges.append(b)

    unique_bridges.sort(key=lambda x: x.get("bridge_strength", 0), reverse=True)
    score = min(99, int(50 + len(unique_bridges) * 3))

    return {
        "score": score,
        "items": unique_bridges[:8],
        "meta": {"total_bridges": len(unique_bridges), "genre_clusters": len(genre_list)},
    }


def _compute_contrast_engine(top_artists) -> dict:
    """
    Contrast Engine: Find artist pairs in user's taste that are sonically opposite.
    Based on genre distance between artists the user already listens to.
    """
    pairs = []
    for i, a1 in enumerate(top_artists[:15]):
        for a2 in top_artists[i+1:15]:
            g1 = set(a1.get("genres", []))
            g2 = set(a2.get("genres", []))
            if not g1 or not g2:
                continue
            # Jaccard distance
            intersection = len(g1 & g2)
            union = len(g1 | g2)
            if union == 0:
                continue
            distance = 1 - (intersection / union)
            if distance > 0.75:  # Very different
                pairs.append({
                    "artist_a": {
                        "name": a1.get("name"),
                        "genres": list(g1)[:3],
                        "popularity": a1.get("popularity", 0),
                        "image": (a1.get("images") or [{}])[0].get("url"),
                    },
                    "artist_b": {
                        "name": a2.get("name"),
                        "genres": list(g2)[:3],
                        "popularity": a2.get("popularity", 0),
                        "image": (a2.get("images") or [{}])[0].get("url"),
                    },
                    "contrast_score": round(distance * 100),
                    "shared_listener": True,  # User listens to both
                })

    pairs.sort(key=lambda x: x.get("contrast_score", 0), reverse=True)
    score = min(99, int(60 + len(pairs) * 2)) if pairs else 45

    return {
        "score": score,
        "items": pairs[:6],
        "meta": {"total_pairs_analyzed": len(pairs)},
    }


def _compute_opportunity_gaps(headers, top_artists) -> dict:
    """
    Opportunity Gaps: Find artists with major platform imbalances.
    High Spotify but low Deezer (or vice versa) = opportunity.
    """
    gaps = []

    # Check top artists + their related artists on Deezer
    artists_to_check = []
    for a in top_artists[:10]:
        artists_to_check.append({
            "name": a.get("name"),
            "spotify_followers": int((a.get("followers") or {}).get("total", 0)),
            "spotify_popularity": a.get("popularity", 0),
            "image": (a.get("images") or [{}])[0].get("url"),
            "spotify_url": (a.get("external_urls") or {}).get("spotify"),
        })

    # Also get some related artists
    if headers and top_artists:
        try:
            aid = top_artists[0].get("id")
            if aid:
                r = httpx.get(f"https://api.spotify.com/v1/artists/{aid}/related-artists",
                             headers=headers, timeout=8)
                if r.status_code == 200:
                    for rel in r.json().get("artists", [])[:10]:
                        artists_to_check.append({
                            "name": rel.get("name"),
                            "spotify_followers": int((rel.get("followers") or {}).get("total", 0)),
                            "spotify_popularity": rel.get("popularity", 0),
                            "image": (rel.get("images") or [{}])[0].get("url"),
                            "spotify_url": (rel.get("external_urls") or {}).get("spotify"),
                        })
        except Exception:
            pass

    # Cross-reference with Deezer
    for artist in artists_to_check[:15]:
        try:
            dr = httpx.get("https://api.deezer.com/search/artist",
                          params={"q": artist["name"], "limit": 1}, timeout=5)
            if dr.status_code == 200:
                data = dr.json().get("data", [])
                if data:
                    deezer_fans = data[0].get("nb_fan", 0)
                    spotify_f = artist["spotify_followers"]

                    if spotify_f > 0 and deezer_fans > 0:
                        ratio = spotify_f / deezer_fans if deezer_fans > 0 else float('inf')
                        inv_ratio = deezer_fans / spotify_f if spotify_f > 0 else float('inf')

                        # Significant imbalance = ratio > 10x
                        if ratio > 10 or inv_ratio > 10:
                            dominant = "spotify" if ratio > inv_ratio else "deezer"
                            imbalance = max(ratio, inv_ratio)
                            gaps.append({
                                "name": artist["name"],
                                "spotify_followers": spotify_f,
                                "deezer_fans": deezer_fans,
                                "dominant_platform": dominant,
                                "imbalance_ratio": round(min(imbalance, 999), 1),
                                "opportunity_score": min(99, int(50 + math.log10(max(imbalance, 1)) * 20)),
                                "image": artist.get("image"),
                                "spotify_url": artist.get("spotify_url"),
                            })
        except Exception:
            continue

    gaps.sort(key=lambda x: x.get("imbalance_ratio", 0), reverse=True)
    score = min(99, int(40 + len(gaps) * 5)) if gaps else 35

    return {
        "score": score,
        "items": gaps[:8],
        "meta": {"artists_checked": len(artists_to_check), "imbalances_found": len(gaps)},
    }


def _compute_emerging_nodes(top_artists) -> dict:
    """Emerging Nodes: % of user's top artists that are low-popularity (< 60)."""
    if not top_artists:
        return {"name": "Emerging Nodes", "val": "0%", "raw": 0}
    emerging = sum(1 for a in top_artists if a.get("popularity", 0) < 60)
    pct = round(emerging / len(top_artists) * 100)
    return {"name": "Emerging Nodes", "val": f"+{pct}%", "raw": pct}


def _compute_scene_drift(top_artists) -> dict:
    """
    Scene Drift: How diverse is user's genre taste?
    Higher = more genre spread. Computed as normalized entropy.
    """
    all_genres = []
    for a in top_artists:
        all_genres.extend(a.get("genres", []))
    if not all_genres:
        return {"name": "Scene Drift", "val": "0.00", "raw": 0.0}

    counts = Counter(all_genres)
    total = sum(counts.values())
    probs = [c / total for c in counts.values()]

    # Shannon entropy normalized to [0, 1]
    entropy = -sum(p * math.log2(p) for p in probs if p > 0)
    max_entropy = math.log2(len(counts)) if len(counts) > 1 else 1
    normalized = round(entropy / max_entropy, 2) if max_entropy > 0 else 0

    return {"name": "Scene Drift", "val": f"{normalized:.2f}", "raw": normalized}
