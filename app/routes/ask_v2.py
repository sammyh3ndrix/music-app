from __future__ import annotations
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
import json

from app.database import get_db
from app.auth import get_current_user
from app.models import User
from app.services.nlp_router import classify_intent
from app.services.query_parser import parse_query
from app.services.search_orchestrator import run_plan

router = APIRouter(prefix="/ask-v2", tags=["ask-v2"])


@router.get("")
async def ask_v2(
    q: str = Query(..., min_length=2),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    intent = classify_intent(q)
    parsed = parse_query(q)
    result = await run_plan(intent, parsed, user=user, db=db)
    # use current bearer token from auth context is not exposed here; run_plan currently calls local API with auth
    # fallback: just return parsed+intent if tool calls fail
    result.setdefault("intent", intent)
    result.setdefault("parsed", parsed)
    return result


@router.get("/stream")
async def ask_v2_stream(
    q: str = Query(..., min_length=2),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    intent = classify_intent(q)
    parsed = parse_query(q)

    async def gen():
        yield f"event: meta\ndata: {json.dumps({'intent': intent, 'constraints': parsed.get('constraints',{})})}\n\n"
        yield f"event: chunk\ndata: {json.dumps({'text':'Analyzing your request...'})}\n\n"
        result = await run_plan(intent, parsed, user=user, db=db)
        yield f"event: result\ndata: {json.dumps(result)}\n\n"
        yield "event: done\ndata: {}\n\n"

    return StreamingResponse(gen(), media_type="text/event-stream")
