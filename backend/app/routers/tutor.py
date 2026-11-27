"""Mediator RMT dan Tanya AI (DeepSeek). API key tetap di server, tidak pernah ke browser."""

from __future__ import annotations

import logging
import threading
import time
from collections import defaultdict, deque
from datetime import date

from fastapi import APIRouter, HTTPException, Request

from .. import config
from ..schemas import ChatRequest, TutorReply, TutorRequest
from ..services import tutor

router = APIRouter(prefix="/api", tags=["tutor"])
log = logging.getLogger(__name__)

_hits: dict[str, deque[float]] = defaultdict(deque)
_daily = {"day": "", "count": 0}
_lock = threading.Lock()


def _rate_limit(request: Request) -> None:
    ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    window = _hits[ip]
    while window and now - window[0] > 60:
        window.popleft()
    if len(window) >= config.TUTOR_RATE_LIMIT_PER_MIN:
        raise HTTPException(status_code=429, detail="Terlalu sering bertanya. Tunggu sebentar.")
    window.append(now)


def _take_daily() -> bool:
    """Ambil satu jatah harian (semua siswa). False jika kuota hari ini habis."""
    if config.TUTOR_DAILY_LIMIT <= 0:
        return True
    today = date.today().isoformat()
    with _lock:
        if _daily["day"] != today:
            _daily["day"], _daily["count"] = today, 0
        if _daily["count"] >= config.TUTOR_DAILY_LIMIT:
            return False
        _daily["count"] += 1
        return True


def _guard(request: Request) -> None:
    if not tutor.enabled():
        raise HTTPException(status_code=503, detail="Mediator AI belum diaktifkan di server")
    _rate_limit(request)


@router.post("/tutor", response_model=TutorReply)
def ask_tutor(req: TutorRequest, request: Request) -> TutorReply:
    if req.mode == "reflect" and not (req.explanation or "").strip():
        raise HTTPException(status_code=422, detail="Penjelasan kosong")
    _guard(request)
    if not _take_daily():
        return tutor.quota_reply()
    try:
        return tutor.ask(req)
    except tutor.TutorUnavailable as exc:
        log.warning("DeepSeek gagal: %s", exc)
        return tutor.fallback(req)


@router.post("/tutor/chat", response_model=TutorReply)
def chat_tutor(req: ChatRequest, request: Request) -> TutorReply:
    _guard(request)
    if not _take_daily():
        return tutor.quota_reply()
    try:
        return tutor.chat(req)
    except tutor.TutorUnavailable as exc:
        log.warning("DeepSeek gagal (chat): %s", exc)
        return tutor.chat_fallback()
