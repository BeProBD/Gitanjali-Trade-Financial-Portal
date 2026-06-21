"""Dashboard aggregations + branch and company analytics."""
from datetime import datetime, timezone, timedelta
from typing import Optional
from fastapi import APIRouter, Depends, Query

from db import earnings, expenses, payables, receivables, companies, branches
from auth import require_admin, branch_scope_for
from models import UserPublic, PayableStatus, ReceivableStatus


router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


def _scope(user: UserPublic, base: Optional[dict] = None) -> dict:
    q = dict(base or {})
    s = branch_scope_for(user)
    if s:
        q["branch_code"] = s
    return q


async def _sum(col, query: dict, field: str = "amount") -> float:
    pipe = [{"$match": query}, {"$group": {"_id": None, "total": {"$sum": f"${field}"}}}]
    cur = col().aggregate(pipe)
    res = await cur.to_list(1)
    return float(res[0]["total"]) if res else 0.0


@router.get("/summary")
async def summary(
    user: UserPublic = Depends(require_admin),
    company_id: Optional[str] = None,
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
):
    base: dict = {}
    if company_id:
        base["company_id"] = company_id
    if branch_code:
        base["branch_code"] = branch_code
    if date_from or date_to:
        date_q = {}
        if date_from: date_q["$gte"] = date_from
        if date_to: date_q["$lte"] = date_to
        base["date"] = date_q

    base = _scope(user, base)

    total_earnings = await _sum(earnings, base)
    total_expenses = await _sum(expenses, base)
    total_payable  = await _sum(payables, {**base, "status": {"$in": ["pending", "partial", "overdue"]}})
    total_receivable = await _sum(receivables, {**base, "status": {"$in": ["pending", "partial", "overdue"]}})
    net_profit = total_earnings - total_expenses
    cash_flow = total_earnings - total_expenses - total_payable + total_receivable
    profit_margin = (net_profit / total_earnings * 100.0) if total_earnings > 0 else 0.0

    # Monthly growth vs previous comparable window (simple heuristic) -------
    monthly_growth = 0.0
    if not date_from and not date_to:
        now = datetime.now(timezone.utc)
        this_month_prefix = now.strftime("%Y-%m")
        prev_month = (now.replace(day=1) - __import__("datetime").timedelta(days=1)).strftime("%Y-%m")
        this_m = await _sum(earnings, {**base, "date": {"$regex": f"^{this_month_prefix}"}})
        prev_m = await _sum(earnings, {**base, "date": {"$regex": f"^{prev_month}"}})
        if prev_m > 0:
            monthly_growth = ((this_m - prev_m) / prev_m) * 100.0

    counts = {
        "earnings": await earnings().count_documents(base),
        "expenses": await expenses().count_documents(base),
        "payables": await payables().count_documents(base),
        "receivables": await receivables().count_documents(base),
    }
    return {
        "total_earnings": total_earnings,
        "total_expenses": total_expenses,
        "total_payable": total_payable,
        "total_receivable": total_receivable,
        "net_profit": net_profit,
        "cash_flow": cash_flow,
        "profit_margin": round(profit_margin, 2),
        "monthly_growth": round(monthly_growth, 2),
        "counts": counts,
    }


@router.get("/trend")
async def trend(
    user: UserPublic = Depends(require_admin),
    company_id: Optional[str] = None,
    branch_code: Optional[str] = None,
    months: int = Query(12, ge=1, le=36),
):
    """Returns monthly revenue/expense/profit series for the last N months."""
    base: dict = _scope(user, {})
    if company_id:
        base["company_id"] = company_id
    if branch_code:
        base["branch_code"] = branch_code

    # Build last N months keys
    now = datetime.now(timezone.utc)
    keys = []
    y, m = now.year, now.month
    for _ in range(months):
        keys.append(f"{y:04d}-{m:02d}")
        m -= 1
        if m == 0:
            m = 12
            y -= 1
    keys = list(reversed(keys))

    async def _by_month(col):
        pipe = [
            {"$match": base},
            {"$group": {
                "_id": {"$substr": ["$date", 0, 7]},
                "total": {"$sum": "$amount"},
            }},
        ]
        out = {}
        async for row in col().aggregate(pipe):
            out[row["_id"]] = float(row["total"])
        return out

    rev_by_month = await _by_month(earnings)
    exp_by_month = await _by_month(expenses)
    series = []
    for k in keys:
        rev = rev_by_month.get(k, 0.0)
        exp = exp_by_month.get(k, 0.0)
        series.append({
            "month": k,
            "revenue": rev,
            "expense": exp,
            "profit": rev - exp,
        })
    return {"series": series}


@router.get("/by-company")
async def by_company(user: UserPublic = Depends(require_admin)):
    """KPIs per company — used to populate the Companies grid."""
    base = _scope(user, {})
    companies_docs = await companies().find({}, {"_id": 0}).sort("name", 1).to_list(500)

    out = []
    for c in companies_docs:
        q = {**base, "company_id": c["id"]}
        rev = await _sum(earnings, q)
        exp = await _sum(expenses, q)
        pay = await _sum(payables, {**q, "status": {"$in": ["pending", "partial", "overdue"]}})
        rec = await _sum(receivables, {**q, "status": {"$in": ["pending", "partial", "overdue"]}})
        out.append({
            "company": c,
            "total_earnings": rev,
            "total_expenses": exp,
            "total_payable": pay,
            "total_receivable": rec,
            "net_profit": rev - exp,
            "profit_margin": round((rev - exp) / rev * 100, 2) if rev > 0 else 0.0,
        })
    return {"companies": out}


@router.get("/by-branch")
async def by_branch(user: UserPublic = Depends(require_admin),
                    company_id: Optional[str] = None):
    """KPIs per branch — used to populate the Branch Comparison page."""
    branch_docs = await branches().find({}, {"_id": 0}).to_list(50)
    scope = branch_scope_for(user)
    if scope:
        branch_docs = [b for b in branch_docs if b["code"] == scope]
    out = []
    for b in branch_docs:
        q = {"branch_code": b["code"]}
        if company_id:
            q["company_id"] = company_id
        rev = await _sum(earnings, q)
        exp = await _sum(expenses, q)
        pay = await _sum(payables, {**q, "status": {"$in": ["pending", "partial", "overdue"]}})
        rec = await _sum(receivables, {**q, "status": {"$in": ["pending", "partial", "overdue"]}})
        # Expense breakdown by category
        cat_pipe = [{"$match": q},
                    {"$group": {"_id": "$category", "total": {"$sum": "$amount"}}}]
        breakdown = []
        async for row in expenses().aggregate(cat_pipe):
            breakdown.append({"category": row["_id"] or "Other", "total": float(row["total"])})
        out.append({
            "branch": b,
            "total_earnings": rev,
            "total_expenses": exp,
            "total_payable": pay,
            "total_receivable": rec,
            "net_profit": rev - exp,
            "expense_breakdown": breakdown,
        })
    return {"branches": out}


@router.get("/expense-categories")
async def expense_categories(user: UserPublic = Depends(require_admin),
                             company_id: Optional[str] = None,
                             branch_code: Optional[str] = None):
    q = _scope(user, {})
    if company_id: q["company_id"] = company_id
    if branch_code: q["branch_code"] = branch_code
    pipe = [{"$match": q},
            {"$group": {"_id": "$category", "total": {"$sum": "$amount"}, "count": {"$sum": 1}}},
            {"$sort": {"total": -1}}]
    out = []
    async for row in expenses().aggregate(pipe):
        out.append({"category": row["_id"] or "Other",
                    "total": float(row["total"]),
                    "count": int(row["count"])})
    return {"categories": out}
