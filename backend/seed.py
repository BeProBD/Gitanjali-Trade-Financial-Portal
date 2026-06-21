"""Idempotent seed for master data (Gitanjali Trade)."""
import os
import logging
from datetime import datetime, timezone

from db import branches, companies, users
from models import Branch, BranchCode, Company, UserStored, Role
from auth import hash_password

log = logging.getLogger("seed")


BRANCHES = [
    {"code": BranchCode.DHAKA.value,  "name": "Dhaka Office",  "address": "Dhaka, Bangladesh"},
    {"code": BranchCode.KHULNA.value, "name": "Khulna Office", "address": "Khulna, Bangladesh"},
]

COMPANIES = [
    {"name": "Fly8",                  "slug": "fly8",                  "color": "#2563EB",
     "logo_url": "https://images.unsplash.com/photo-1760037034697-eee0b07ae072?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA0MTJ8MHwxfHNlYXJjaHwzfHxtaW5pbWFsaXN0JTIwdGVjaCUyMGxvZ298ZW58MHx8fHwxNzgxOTUxMzgzfDA&ixlib=rb-4.1.0&q=85&w=400"},
    {"name": "BePro IT",              "slug": "bepro-it",              "color": "#059669",
     "logo_url": "https://images.unsplash.com/photo-1781324121777-4d776675bad8?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA0MTJ8MHwxfHNlYXJjaHw0fHxtaW5pbWFsaXN0JTIwdGVjaCUyMGxvZ298ZW58MHx8fHwxNzgxOTUxMzgzfDA&ixlib=rb-4.1.0&q=85&w=400"},
    {"name": "BePro Training",        "slug": "bepro-training",        "color": "#0EA5E9",
     "logo_url": "https://images.unsplash.com/photo-1760037028517-e5cc6e3ebd3e?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA0MTJ8MHwxfHNlYXJjaHwxfHxtaW5pbWFsaXN0JTIwdGVjaCUyMGxvZ298ZW58MHx8fHwxNzgxOTUxMzgzfDA&ixlib=rb-4.1.0&q=85&w=400"},
    {"name": "BePro Business",        "slug": "bepro-business",        "color": "#1F2937",
     "logo_url": "https://images.unsplash.com/photo-1781312814986-1a907b513059?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA0MTJ8MHwxfHNlYXJjaHwyfHxtaW5pbWFsaXN0JTIwdGVjaCUyMGxvZ298ZW58MHx8fHwxNzgxOTUxMzgzfDA&ixlib=rb-4.1.0&q=85&w=400"},
    {"name": "BePro Jobs",            "slug": "bepro-jobs",            "color": "#9333EA",
     "logo_url": "https://images.pexels.com/photos/19826624/pexels-photo-19826624.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=400&w=400"},
    {"name": "BePro Media",           "slug": "bepro-media",           "color": "#0F172A",
     "logo_url": "https://images.pexels.com/photos/15863000/pexels-photo-15863000.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=400&w=400"},
    {"name": "Priyo Pet",             "slug": "priyo-pet",             "color": "#F59E0B",
     "logo_url": "https://images.unsplash.com/photo-1770210217380-d78a69acdc77?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NTYxODl8MHwxfHNlYXJjaHwzfHxhYnN0cmFjdCUyMGJ1c2luZXNzJTIwbG9nb3xlbnwwfHx8fDE3ODE5NTEzODN8MA&ixlib=rb-4.1.0&q=85&w=400"},
    {"name": "Gitanjali Agro",        "slug": "gitanjali-agro",        "color": "#16A34A",
     "logo_url": "https://images.unsplash.com/photo-1633796212691-0cfba2ab1dab?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NTYxODl8MHwxfHNlYXJjaHwyfHxhYnN0cmFjdCUyMGJ1c2luZXNzJTIwbG9nb3xlbnwwfHx8fDE3ODE5NTEzODN8MA&ixlib=rb-4.1.0&q=85&w=400"},
    {"name": "Startup Grind",         "slug": "startup-grind",         "color": "#111827",
     "logo_url": "https://images.unsplash.com/photo-1633269540827-728aabbb7646?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NTYxODl8MHwxfHNlYXJjaHwxfHxhYnN0cmFjdCUyMGJ1c2luZXNzJTIwbG9nb3xlbnwwfHx8fDE3ODE5NTEzODN8MA&ixlib=rb-4.1.0&q=85&w=400"},
    {"name": "Gitanjali Real Estate", "slug": "gitanjali-real-estate", "color": "#0EA5E9",
     "logo_url": "https://images.pexels.com/photos/31461307/pexels-photo-31461307.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=400&w=400"},
    {"name": "MegaPreneurs",          "slug": "megapreneurs",          "color": "#DC2626",
     "logo_url": "https://images.unsplash.com/photo-1770591134725-02ae54b51756?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NTYxODl8MHwxfHNlYXJjaHw0fHxhYnN0cmFjdCUyMGJ1c2luZXNzJTIwbG9nb3xlbnwwfHx8fDE3ODE5NTEzODN8MA&ixlib=rb-4.1.0&q=85&w=400"},
]


async def seed():
    # Branches ---------------------------------------------------------------
    for b in BRANCHES:
        existing = await branches().find_one({"code": b["code"]})
        if not existing:
            doc = Branch(code=b["code"], name=b["name"], address=b["address"]).model_dump()
            await branches().insert_one(doc)
            log.info(f"Seeded branch: {b['name']}")

    # Companies --------------------------------------------------------------
    for c in COMPANIES:
        existing = await companies().find_one({"slug": c["slug"]})
        if not existing:
            doc = Company(
                name=c["name"], slug=c["slug"], color=c.get("color"),
                logo_url=c.get("logo_url"), description=f"{c['name']} — a Gitanjali Trade company.",
            ).model_dump()
            await companies().insert_one(doc)
            log.info(f"Seeded company: {c['name']}")

    # Indexes ----------------------------------------------------------------
    await users().create_index("email", unique=True)
    await companies().create_index("slug", unique=True)
    await branches().create_index("code", unique=True)
    for col_name in ("earnings", "expenses", "payables", "receivables"):
        col = getattr(__import__("db"), col_name)()
        await col.create_index([("company_id", 1), ("date", -1)])
        await col.create_index([("branch_code", 1), ("date", -1)])

    # Super admin ------------------------------------------------------------
    admin_email = os.environ.get("SEED_ADMIN_EMAIL", "admin@gitanjalitrade.com")
    admin_pw = os.environ.get("SEED_ADMIN_PASSWORD", "Admin@12345")
    existing = await users().find_one({"email": admin_email})
    if not existing:
        admin = UserStored(
            email=admin_email,
            name="Gitanjali Owner",
            role=Role.SUPER_ADMIN,
            password_hash=hash_password(admin_pw),
        )
        await users().insert_one(admin.model_dump())
        log.info(f"Seeded super admin: {admin_email}")
    else:
        log.info(f"Super admin already exists: {admin_email}")
