"""Companies + Branches CRUD."""
from typing import List
from fastapi import APIRouter, Depends, HTTPException, Request

from db import companies, branches
from models import Company, CompanyCreate, CompanyUpdate, Branch
from auth import require_super_admin, require_any
from audit import log_action


router = APIRouter(tags=["companies"])


# -- Companies ---------------------------------------------------------------
@router.get("/api/companies", response_model=List[Company])
async def list_companies(_=Depends(require_any)):
    docs = await companies().find({}, {"_id": 0}).sort("name", 1).to_list(500)
    return docs


@router.get("/api/companies/{company_id}", response_model=Company)
async def get_company(company_id: str, _=Depends(require_any)):
    doc = await companies().find_one({"$or": [{"id": company_id}, {"slug": company_id}]}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Company not found")
    return doc


@router.post("/api/companies", response_model=Company, status_code=201)
async def create_company(payload: CompanyCreate, request: Request, admin=Depends(require_super_admin)):
    if await companies().find_one({"slug": payload.slug}):
        raise HTTPException(409, "slug already exists")
    company = Company(**payload.model_dump())
    doc = company.model_dump()
    await companies().insert_one(doc)
    doc.pop("_id", None)
    await log_action("create", "company", company.id, admin, request, after=doc,
                     summary=f"Created company {company.name}")
    return doc


@router.patch("/api/companies/{company_id}", response_model=Company)
async def update_company(company_id: str, payload: CompanyUpdate, request: Request,
                         admin=Depends(require_super_admin)):
    before = await companies().find_one({"id": company_id}, {"_id": 0})
    if not before:
        raise HTTPException(404, "Company not found")
    update = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None}
    if update:
        await companies().update_one({"id": company_id}, {"$set": update})
    after = await companies().find_one({"id": company_id}, {"_id": 0})
    await log_action("update", "company", company_id, admin, request, before=before, after=after)
    return after


@router.delete("/api/companies/{company_id}")
async def delete_company(company_id: str, request: Request, admin=Depends(require_super_admin)):
    before = await companies().find_one({"id": company_id}, {"_id": 0})
    if not before:
        raise HTTPException(404, "Company not found")
    await companies().delete_one({"id": company_id})
    await log_action("delete", "company", company_id, admin, request, before=before)
    return {"ok": True}


# -- Branches ----------------------------------------------------------------
@router.get("/api/branches", response_model=List[Branch])
async def list_branches(_=Depends(require_any)):
    docs = await branches().find({}, {"_id": 0}).to_list(50)
    return docs
