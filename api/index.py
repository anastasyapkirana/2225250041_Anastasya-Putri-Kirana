"""Titik masuk Vercel: seluruh Metika (API + frontend) berjalan sebagai satu fungsi Python.

Atur DEEPSEEK_API_KEY di Vercel → Project → Settings → Environment Variables.
"""

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
# Disk Vercel hanya bisa ditulis di /tmp (data hilang saat fungsi diganti; data utama penelitian di luar aplikasi).
os.environ.setdefault("DATABASE_PATH", "/tmp/metika.db")

from backend.app.db import init_db  # noqa: E402
from backend.app.main import app  # noqa: E402

# Vercel tidak selalu menjalankan lifespan FastAPI, jadi tabel dibuat di sini.
init_db()

__all__ = ["app"]
