import time
import json
from datetime import datetime, timedelta, timezone
import jwt
import requests

BASE = "http://127.0.0.1:8000"
SECRET_KEY = "music-platform-super-secret-key-change-me-2026"
ALGO = "HS256"
USER_ID = 1

queries = [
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
    "asdkjhasdkjh",  # gibberish
    "",              # empty (edge validation)
    "   ",           # whitespace
    "????????????",  # punctuation-only
]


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
                timeout=45,
            )
            ms = int((time.time() - started) * 1000)
            item = {
                "#": i,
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
            print(f"[{i:02d}] {r.status_code} {ms}ms | retried={item.get('auto_retried', False)} | q={q!r}")
        except Exception as e:
            ms = int((time.time() - started) * 1000)
            item = {
                "#": i,
                "query": q,
                "status": "ERROR",
                "ms": ms,
                "error": str(e),
            }
            out.append(item)
            print(f"[{i:02d}] ERROR {ms}ms | q={q!r} | {e}")

    # summary
    ok = [x for x in out if x.get("status") == 200]
    bad = [x for x in out if x.get("status") != 200]
    retried = [x for x in ok if x.get("auto_retried")]

    summary = {
        "total": len(out),
        "ok_200": len(ok),
        "non_200_or_errors": len(bad),
        "auto_retried_count": len(retried),
        "avg_ms": int(sum(x["ms"] for x in out) / max(1, len(out))),
        "timestamp": datetime.now().isoformat(),
    }

    report = {
        "summary": summary,
        "cases": out,
    }

    path = "C:/Users/sammy/music-app/scripts/ask_edge_cases_report.json"
    with open(path, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    print("\nSUMMARY")
    print(json.dumps(summary, indent=2))
    print(f"\nSaved report: {path}")


if __name__ == "__main__":
    run()
