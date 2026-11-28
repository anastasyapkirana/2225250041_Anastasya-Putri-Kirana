"""Konfigurasi dari environment variable (dan file .env opsional di root proyek)."""

import os
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
CONTENT_DIR = ROOT_DIR / "content"
FRONTEND_DIR = ROOT_DIR / "frontend"


def _load_dotenv(path: Path) -> None:
    """Pembaca .env sederhana (KEY=VALUE). Variabel yang sudah ada tidak ditimpa."""
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv(ROOT_DIR / ".env")

APP_VERSION = "1.2.0"
# Vercel mengisi VERCEL=1 saat aplikasi berjalan di sana.
ON_VERCEL = os.environ.get("VERCEL") == "1"
# Situs yang boleh menampilkan Metika di dalam iframe (mis. "https://huggingface.co"). Kosong = tidak ada.
FRAME_ANCESTORS = os.environ.get("FRAME_ANCESTORS", "").strip()
DATABASE_PATH = Path(os.environ.get("DATABASE_PATH", ROOT_DIR / "data" / "app.db"))
ADMIN_TOKEN = os.environ.get("ADMIN_TOKEN", "")
# Batas permintaan POST per IP per menit (perlindungan sederhana).
RATE_LIMIT_PER_MIN = int(os.environ.get("RATE_LIMIT_PER_MIN", "120"))

# Mediator RMT berbasis DeepSeek. Tanpa API key, fitur AI mati dan app tetap jalan.
DEEPSEEK_API_KEY = os.environ.get("DEEPSEEK_API_KEY", "")
DEEPSEEK_BASE_URL = os.environ.get("DEEPSEEK_BASE_URL", "https://api.deepseek.com").rstrip("/")
DEEPSEEK_MODEL = os.environ.get("DEEPSEEK_MODEL", "deepseek-flash")
# Mode berpikir: jawaban lebih tepat sasaran (± 3 detik). Set 0 agar lebih cepat dan hemat (± 1 detik).
DEEPSEEK_THINKING = os.environ.get("DEEPSEEK_THINKING", "1") not in ("0", "false", "False", "")
DEEPSEEK_TIMEOUT = float(os.environ.get("DEEPSEEK_TIMEOUT", "20"))
# Satu kelas di Wi-Fi sekolah sering terlihat sebagai satu IP, jadi batas per menit dibuat longgar.
TUTOR_RATE_LIMIT_PER_MIN = int(os.environ.get("TUTOR_RATE_LIMIT_PER_MIN", "40"))
# Batas total pertanyaan AI per hari (semua siswa) agar saldo DeepSeek aman. 0 = tanpa batas.
TUTOR_DAILY_LIMIT = int(os.environ.get("TUTOR_DAILY_LIMIT", "300"))
