"""Editorial domain handlers — quick_info, ask (general questions).

Extracted from ask_music.py for modularity.
"""
from fastapi import APIRouter

router = APIRouter()


def handle_general_question(q, user_id, llm_intent, *, ai_answer_fn, save_return_fn):
    """Answer a general music question via AI."""
    ai_answer = ai_answer_fn(q)
    return save_return_fn(user_id, {
        "intent": "ask",
        "answer": ai_answer,
        "confidence": 88,
    }, llm_intent)
