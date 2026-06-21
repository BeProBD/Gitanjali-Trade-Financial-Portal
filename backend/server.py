"""Main FastAPI app — Gitanjali Trade Accounting Portal."""
import os
import logging
from pathlib import Path
from contextlib import asynccontextmanager

from fastapi import FastAPI
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

# Import after env loaded ----------------------------------------------------
from db import get_client  # noqa: E402
from cloudinary_utils import init_cloudinary  # noqa: E402
from seed import seed  # noqa: E402
from routes.auth_routes import router as auth_router  # noqa: E402
from routes.users_routes import router as users_router  # noqa: E402
from routes.companies_routes import router as companies_router  # noqa: E402
from routes.transactions_routes import router as transactions_router  # noqa: E402
from routes.dashboard_routes import router as dashboard_router  # noqa: E402
from routes.misc_routes import router as misc_router  # noqa: E402
from routes.fx_routes import router as fx_router  # noqa: E402
from routes.assets_routes import router as assets_router  # noqa: E402
from routes.liabilities_routes import router as liabilities_router  # noqa: E402
from routes.correction_routes import router as correction_router  # noqa: E402
from routes.import_export_routes import router as import_export_router  # noqa: E402
from routes.documents_routes import router as documents_router  # noqa: E402


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger("gitanjali")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_cloudinary()
    try:
        await seed()
        logger.info("Master data seed complete.")
    except Exception as e:
        logger.exception("Seeding failed: %s", e)
    yield
    get_client().close()


app = FastAPI(
    title="Gitanjali Trade Accounting Portal",
    version="1.0.0",
    lifespan=lifespan,
)

# Routers --------------------------------------------------------------------
app.include_router(auth_router)
app.include_router(users_router)
app.include_router(companies_router)
# IMPORTANT: import_export must register BEFORE transactions_router so that
# specific paths like /api/earnings/export.xlsx and /api/earnings/import are
# matched before the catch-all /api/earnings/{item_id} pattern.
app.include_router(import_export_router)
app.include_router(transactions_router)
app.include_router(dashboard_router)
app.include_router(misc_router)
app.include_router(fx_router)
app.include_router(assets_router)
app.include_router(liabilities_router)
app.include_router(correction_router)
app.include_router(documents_router)


# Health ---------------------------------------------------------------------
@app.get("/api/")
async def root():
    return {
        "service": "gitanjali-trade-accounting-portal",
        "status": "ok",
        "version": "1.0.0",
    }


@app.get("/api/health")
async def health():
    return {"ok": True}


# CORS -----------------------------------------------------------------------
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)
