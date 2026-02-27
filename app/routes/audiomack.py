from fastapi import APIRouter
import os
import httpx

router = APIRouter(prefix="/audiomack", tags=["audiomack"])


@router.get("/status")
async def audiomack_status():
    base = "https://api.audiomack.com/v1"
    has_key = bool(os.getenv("AUDIOMACK_CONSUMER_KEY"))
    has_secret = bool(os.getenv("AUDIOMACK_CONSUMER_SECRET"))

    probe = {
        "url": f"{base}/music/trending",
        "reachable": False,
        "status_code": None,
        "note": None,
    }

    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.get(probe["url"])
            probe["status_code"] = r.status_code
            probe["reachable"] = True
            if r.status_code == 200:
                probe["note"] = "Endpoint reachable. Public access appears allowed for this route."
            elif r.status_code in (401, 403):
                probe["note"] = "Endpoint reachable, but auth required/denied (expected without OAuth 1.0a signing)."
            else:
                probe["note"] = f"Endpoint reachable, returned HTTP {r.status_code}."
    except Exception as e:
        probe["note"] = f"Network/probe error: {str(e)}"

    return {
        "api_base": base,
        "credentials": {
            "consumer_key_present": has_key,
            "consumer_secret_present": has_secret,
        },
        "oauth_required": True,
        "probe": probe,
        "next_step": "Add AUDIOMACK_CONSUMER_KEY and AUDIOMACK_CONSUMER_SECRET, then implement OAuth 1.0a signed requests.",
    }
