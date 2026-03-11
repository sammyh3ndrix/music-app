from fastapi import APIRouter, Depends, HTTPException, Query, Header
from pydantic import BaseModel
from sqlalchemy.orm import Session
from datetime import datetime, timezone
import secrets
import os
import httpx

from app.database import get_db
from app.models import DemoLead

router = APIRouter(prefix="/leads", tags=["leads"])


class DemoLeadIn(BaseModel):
    email: str
    phone_number: str | None = None
    consent_updates: bool = True
    consent_marketing: bool = False
    source: str = "demo_gate"
    utm_source: str | None = None
    utm_campaign: str | None = None


@router.post("/demo-signup")
def demo_signup(payload: DemoLeadIn, db: Session = Depends(get_db)):
    email = (payload.email or "").strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Valid email required")
    existing = db.query(DemoLead).filter(DemoLead.email == email).first()
    phone = (payload.phone_number or "").strip() or None
    now = datetime.now(timezone.utc)

    if existing:
        existing.phone_number = phone
        existing.consent_updates = bool(payload.consent_updates)
        existing.consent_marketing = bool(payload.consent_marketing)
        existing.source = payload.source or existing.source
        existing.utm_source = payload.utm_source
        existing.utm_campaign = payload.utm_campaign
        existing.status = "active"
        existing.last_seen_at = now
        db.commit()
        return {"ok": True, "lead_id": existing.id, "updated": True}

    lead = DemoLead(
        email=email,
        phone_number=phone,
        consent_updates=bool(payload.consent_updates),
        consent_marketing=bool(payload.consent_marketing),
        source=payload.source,
        utm_source=payload.utm_source,
        utm_campaign=payload.utm_campaign,
        unsubscribe_token=secrets.token_urlsafe(24),
        first_seen_at=now,
        last_seen_at=now,
    )
    db.add(lead)
    db.commit()
    db.refresh(lead)
    return {"ok": True, "lead_id": lead.id, "updated": False}


@router.get("/unsubscribe")
def unsubscribe(token: str = Query(...), db: Session = Depends(get_db)):
    lead = db.query(DemoLead).filter(DemoLead.unsubscribe_token == token).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Invalid token")
    lead.status = "unsubscribed"
    lead.consent_updates = False
    lead.last_seen_at = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True, "status": lead.status}


class SendUpdateIn(BaseModel):
    subject: str
    html: str


@router.post("/send-update")
def send_update(payload: SendUpdateIn, x_admin_key: str | None = Header(default=None), db: Session = Depends(get_db)):
    admin_key = os.getenv("LEADS_ADMIN_KEY", "")
    if not admin_key or x_admin_key != admin_key:
        raise HTTPException(status_code=401, detail="Unauthorized")

    resend_key = os.getenv("RESEND_API_KEY", "")
    email_from = os.getenv("EMAIL_FROM", "updates@localhost")
    app_base = os.getenv("APP_BASE_URL", "http://localhost:3000")

    leads = db.query(DemoLead).filter(DemoLead.status == "active", DemoLead.consent_updates == True).all()  # noqa
    if not leads:
        return {"ok": True, "sent": 0}

    if not resend_key:
        raise HTTPException(status_code=400, detail="RESEND_API_KEY missing")

    sent = 0
    for lead in leads:
        unsub = f"{app_base}/api/unsubscribe?token={lead.unsubscribe_token}"
        html = payload.html + f"<hr/><p style='font-size:12px;color:#888'>Unsubscribe: <a href='{unsub}'>{unsub}</a></p>"
        r = httpx.post(
            "https://api.resend.com/emails",
            headers={"Authorization": f"Bearer {resend_key}", "Content-Type": "application/json"},
            json={"from": email_from, "to": [lead.email], "subject": payload.subject, "html": html},
            timeout=20,
        )
        if r.status_code in (200, 201):
            sent += 1
    return {"ok": True, "sent": sent, "total": len(leads)}
