import time
import json
from datetime import datetime, timedelta, timezone
import jwt
import requests

BASE = "http://127.0.0.1:8000"
SECRET_KEY = "music-platform-super-secret-key-change-me-2026"
ALGO = "HS256"
USER_ID = 1

old_queries = [
    "drake",
    "play drake",
    "more like that",
    "songs like blinding lights",
    "late night drive vibes",
    "rage rap under 200k followers",
    "find r&b artists from atlanta",
    "what key is sicko mode",
    "what bpm is fein",
    "compare drake vs kendrick lamar",
    "compare genres drill vs trap",
    "explicit ratio",
    "what's trending",
    "play something sad but hopeful",
    "artists like sza but more underground",
    "similar to travis scott",
    "this artist but cleaner",
    "show me 2010s pop hits",
    "female indie artists with dreamy vocals",
    "find tracks with heavy bass",
    "songs for gym PR",
    "uk drill with melodic hooks",
    "afrobeats crossover tracks",
    "90s boom bap classics",
    "neo soul like erykah badu",
    "more like this",
    "asdkjhasdkjh",
    "",
    "   ",
    "????????????",
]

new_queries = [
    "play songs like frank ocean but darker",
    "give me songs that sample old soul",
    "who is breaking out right now",
    "new york drill artists under 100k followers",
    "compare tracks sicko mode vs humble",
    "what key is bohemian rhapsody",
    "bpm of one dance",
    "show me artists from chicago",
    "trending afrobeats in nigeria",
    "find underground female rappers",
    "clean versions of explicit rap hits",
    "songs like nights by frank ocean",
    "more like that but faster",
    "more like this but less sad",
    "play summer rooftop vibes",
    "best songs for coding late night",
    "tracks with crazy 808s",
    "similar artists to the weeknd",
    "kendrick lamar top songs",
    "drill vs jersey club",
    "compare artists sza and summer walker",
    "key of blinding lights",
    "tempo of dreams and nightmares",
    "show me underrated rnb 2024",
    "find songs with female vocals and heavy bass",
    "play nostalgic 2000s pop punk",
    "what genre is kaytranada",
    "artists like kaytranada",
    "songs for heartbreak but confident",
    "zzzz non-existent madeup query 12345",
]

queries = old_queries + new_queries


def token_for(uid: int):
    payload = {
        "sub": str(uid),
        "exp": datetime.now(timezone.utc) + timedelta(hours=2),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGO)


def run():
    t = token_for(USER_ID)
    headers = {"Authorization": f"Bearer {t}"}

    out = []
    print(f"Running {len(queries)} edge cases against {BASE}/ask ...")
    for i, q in enumerate(queries, 1):
        started = time.time()
        try:
            r = requests.get(
                f"{BASE}/ask",
                params={"q": q},
                headers=headers,
                timeout=60,
            )
            ms = int((time.time() - started) * 1000)
            item = {
                "#": i,
                "bucket": "old" if i <= len(old_queries) else "new",
                "query": q,
                "status": r.status_code,
                "ms": ms,
            }
            if r.headers.get("content-type", "").startswith("application/json"):
                data = r.json()
                item.update({
                    "intent": data.get("intent"),
                    "confidence": data.get("confidence"),
                    "auto_retried": bool(data.get("auto_retried")),
                    "results": len(data.get("results", []) or []),
                    "similar_artists": len(data.get("similar_artists", []) or []),
                    "has_ai_response": bool(data.get("ai_response")),
                    "answer": (data.get("answer") or "")[:120],
                })
            out.append(item)
            print(f"[{i:02d}] {r.status_code} {ms}ms | retried={item.get('auto_retried', False)} | {item['bucket']} | q={q!r}")
        except Exception as e:
            ms = int((time.time() - started) * 1000)
            item = {
                "#": i,
                "bucket": "old" if i <= len(old_queries) else "new",
                "query": q,
                "status": "ERROR",
                "ms": ms,
                "error": str(e),
            }
            out.append(item)
            print(f"[{i:02d}] ERROR {ms}ms | {item['bucket']} | q={q!r} | {e}")

    ok = [x for x in out if x.get("status") == 200]
    bad = [x for x in out if x.get("status") != 200]
    retried = [x for x in ok if x.get("auto_retried")]

    old = [x for x in out if x["bucket"] == "old"]
    new = [x for x in out if x["bucket"] == "new"]

    def bucket_stats(items):
        if not items:
            return {"total": 0, "ok_200": 0, "avg_ms": 0}
        ok_items = [x for x in items if x.get("status") == 200]
        return {
            "total": len(items),
            "ok_200": len(ok_items),
            "non_200_or_errors": len(items) - len(ok_items),
            "avg_ms": int(sum(x["ms"] for x in items) / len(items)),
            "auto_retried": len([x for x in ok_items if x.get("auto_retried")]),
        }

    summary = {
        "total": len(out),
        "ok_200": len(ok),
        "non_200_or_errors": len(bad),
        "auto_retried_count": len(retried),
        "avg_ms": int(sum(x["ms"] for x in out) / max(1, len(out))),
        "old_bucket": bucket_stats(old),
        "new_bucket": bucket_stats(new),
        "timestamp": datetime.now().isoformat(),
    }

    report = {
        "summary": summary,
        "cases": out,
        "old_queries": old_queries,
        "new_queries": new_queries,
    }

    path = "C:/Users/sammy/music-app/scripts/ask_edge_cases_report_60.json"
    with open(path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    print("\nSUMMARY")
    print(json.dumps(summary, indent=2))
    print(f"\nSaved report: {path}")


if __name__ == "__main__":
    run()
