"""ETag file statis harus berubah saat isi berubah, walau tanggal dan ukurannya sama (kondisi di Vercel)."""

import os

from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.app.static import ContentStaticFiles, content_etag


def _client(folder):
    app = FastAPI()
    app.mount("/", ContentStaticFiles(directory=folder), name="files")
    return TestClient(app)


def test_same_size_same_date_new_content_gets_new_etag(tmp_path):
    sw = tmp_path / "sw.js"
    sw.write_text("const CACHE_VERSION = 'lb-v1.11.10';")
    os.utime(sw, (1540000000, 1540000000))  # tanggal tetap seperti di Vercel
    client = _client(tmp_path)
    old = client.get("/sw.js")
    assert old.status_code == 200 and "last-modified" not in old.headers

    sw.write_text("const CACHE_VERSION = 'lb-v1.11.11';")  # ukuran sama
    os.utime(sw, (1540000000, 1540000000))
    content_etag.cache_clear()  # deploy baru di Vercel = proses baru, cache kosong
    new = client.get("/sw.js", headers={"If-None-Match": old.headers["etag"]})
    assert new.status_code == 200, "HP harus menerima versi baru, bukan 304"
    assert new.headers["etag"] != old.headers["etag"]
    assert "lb-v1.11.11" in new.text


def test_unchanged_file_still_returns_304(tmp_path):
    (tmp_path / "a.css").write_text("body{}")
    client = _client(tmp_path)
    first = client.get("/a.css")
    again = client.get("/a.css", headers={"If-None-Match": first.headers["etag"]})
    assert again.status_code == 304


def test_old_if_modified_since_does_not_freeze_files(tmp_path):
    (tmp_path / "a.js").write_text("x")
    os.utime(tmp_path / "a.js", (1540000000, 1540000000))
    r = _client(tmp_path).get("/a.js", headers={"If-Modified-Since": "Sat, 20 Oct 2018 01:46:40 GMT"})
    assert r.status_code == 200
