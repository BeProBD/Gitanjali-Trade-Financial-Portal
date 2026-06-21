"""FX rate management — manual rate table + exchangerate.host suggestion."""
import os
import urllib.request
import urllib.parse
import json
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, Query, Request

from db import fx_rates
from models_v2 import FxRate, FxRateCreate
from auth import require_admin, require_any, UserPublic
from audit import log_action


router = APIRouter(prefix="/api/fx", tags=["fx"])
BASE = os.environ.get("BASE_CURRENCY", "BDT")


@router.get("/base")
async def get_base():
    return {"base_currency": BASE}


@router.get("")
async def list_rates(
    _: UserPublic = Depends(require_any),
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    from_currency: Optional[str] = None,
    skip: int = 0,
    limit: int = Query(200, le=1000),
):
    q: dict = {}
    if from_currency:
        q["from_currency"] = from_currency.upper()
    if date_from or date_to:
        d: dict = {}
        if date_from: d["$gte"] = date_from
        if date_to: d["$lte"] = date_to
        q["date"] = d
    total = await fx_rates().count_documents(q)
    items = await fx_rates().find(q, {"_id": 0}).sort("date", -1).skip(skip).limit(limit).to_list(limit)
    return {"total": total, "items": items, "skip": skip, "limit": limit}


@router.post("", status_code=201)
async def create_rate(payload: FxRateCreate, request: Request, admin: UserPublic = Depends(require_admin)):
    fc = payload.from_currency.upper()
    tc = (payload.to_currency or BASE).upper()
    # Upsert by (date, from, to) — last write wins
    existing = await fx_rates().find_one({"date": payload.date, "from_currency": fc, "to_currency": tc})
    rate = FxRate(
        date=payload.date,
        from_currency=fc,
        to_currency=tc,
        rate=float(payload.rate),
        source=payload.source or "manual",
        note=payload.note,
        created_by=admin.id,
    )
    doc = rate.model_dump()
    if existing:
        await fx_rates().update_one({"id": existing["id"]}, {"$set": {**doc, "id": existing["id"], "created_at": existing["created_at"]}})
        doc["id"] = existing["id"]
    else:
        await fx_rates().insert_one(doc)
        doc.pop("_id", None)
    await log_action("upsert", "fx_rate", doc["id"], admin, request, after=doc,
                     summary=f"FX rate {fc}->{tc} on {payload.date} = {payload.rate}")
    return doc


@router.delete("/{rate_id}")
async def delete_rate(rate_id: str, request: Request, admin: UserPublic = Depends(require_admin)):
    before = await fx_rates().find_one({"id": rate_id}, {"_id": 0})
    if not before:
        raise HTTPException(404, "Rate not found")
    await fx_rates().delete_one({"id": rate_id})
    await log_action("delete", "fx_rate", rate_id, admin, request, before=before)
    return {"ok": True}


@router.get("/suggest")
async def suggest_rate(
    from_currency: str = Query(..., min_length=3, max_length=3),
    to_currency: Optional[str] = None,
    date: Optional[str] = None,
    _: UserPublic = Depends(require_any),
):
    """Suggest a rate from exchangerate.host (no key needed). Read-only — does not persist."""
    fc = from_currency.upper()
    tc = (to_currency or BASE).upper()
    date_part = f"/{date}" if date else "/latest"
    url = f"https://api.exchangerate.host{date_part}?base={fc}&symbols={tc}"
    try:
        with urllib.request.urlopen(url, timeout=8) as r:
            data = json.loads(r.read().decode("utf-8"))
        rate = (data.get("rates") or {}).get(tc)
        return {
            "from_currency": fc, "to_currency": tc,
            "date": data.get("date") or date,
            "rate": rate, "source": "exchangerate.host",
            "ok": rate is not None,
        }
    except Exception as e:
        return {"ok": False, "error": str(e), "from_currency": fc, "to_currency": tc}


@router.get("/latest")
async def latest_rate(
    from_currency: str,
    to_currency: Optional[str] = None,
    _: UserPublic = Depends(require_any),
):
    """Return the most recent manual rate for the pair (used by frontend to convert on the fly)."""
    fc = from_currency.upper()
    tc = (to_currency or BASE).upper()
    if fc == tc:
        return {"from_currency": fc, "to_currency": tc, "rate": 1.0, "source": "identity"}
    rec = await fx_rates().find_one(
        {"from_currency": fc, "to_currency": tc}, {"_id": 0}, sort=[("date", -1)],
    )
    if not rec:
        return {"from_currency": fc, "to_currency": tc, "rate": None, "source": None}
    return {"from_currency": fc, "to_currency": tc, "rate": rec["rate"], "date": rec["date"], "source": rec["source"]}
