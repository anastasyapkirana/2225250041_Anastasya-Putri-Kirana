"""File statis dengan ETag dari isi file.

ETag bawaan Starlette = waktu ubah + ukuran file. Di Vercel semua file bertanggal sama, sehingga file yang isinya
berubah tetapi ukurannya sama (mis. sw.js 'lb-v1.11.10' → 'lb-v1.11.11') tetap mendapat ETag lama. Browser lalu
menerima 304 "tidak berubah" dan aplikasi di HP tidak pernah memperbarui diri.
"""

from __future__ import annotations

import hashlib
import os
from functools import lru_cache

from starlette.datastructures import Headers
from starlette.responses import FileResponse, Response
from starlette.staticfiles import NotModifiedResponse, StaticFiles
from starlette.types import Scope


@lru_cache(maxsize=1024)
def content_etag(path: str, mtime_ns: int, size: int) -> str:
    """ETag dari isi file. mtime dan ukuran ikut di kunci cache agar file yang diedit saat development terbaca ulang."""
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            digest.update(chunk)
    return f'"{digest.hexdigest()[:32]}"'


class ContentStaticFiles(StaticFiles):
    def file_response(
        self,
        full_path: str | os.PathLike[str],
        stat_result: os.stat_result,
        scope: Scope,
        status_code: int = 200,
    ) -> Response:
        response = FileResponse(full_path, status_code=status_code, stat_result=stat_result)
        response.headers["etag"] = content_etag(os.fspath(full_path), stat_result.st_mtime_ns, stat_result.st_size)
        # Tanggal file tidak bisa dipercaya (sama semua di Vercel), jadi jangan dipakai untuk 304.
        del response.headers["last-modified"]
        if self.is_not_modified(response.headers, Headers(scope=scope)):
            return NotModifiedResponse(response.headers)
        return response
