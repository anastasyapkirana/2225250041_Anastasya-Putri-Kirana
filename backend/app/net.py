"""Alamat IP klien untuk pembatas permintaan."""

from __future__ import annotations

from fastapi import Request

from . import config


def client_ip(request: Request) -> str:
    """IP siswa. Di Vercel semua permintaan lewat proxy, jadi IP asli ada di header dari Vercel."""
    if config.ON_VERCEL:
        real = request.headers.get("x-real-ip") or request.headers.get("x-forwarded-for", "").split(",")[0]
        if real.strip():
            return real.strip()
    return request.client.host if request.client else "unknown"
