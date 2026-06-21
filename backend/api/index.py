"""Vercel Python entrypoint — re-exports the FastAPI app from server.py.

Vercel's Python runtime looks for an ASGI/WSGI `app` callable in files under
`api/`. server.py lives one directory up and uses imports relative to the
backend/ root (e.g. `from db import get_client`), so that directory must be
on sys.path before importing it.
"""
import sys
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parent.parent))

from server import app  # noqa: E402
