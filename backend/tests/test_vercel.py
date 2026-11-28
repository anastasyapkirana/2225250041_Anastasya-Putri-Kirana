"""Titik masuk Vercel dan IP klien di balik proxy Vercel."""

import importlib
import sys

from fastapi.testclient import TestClient


def test_vercel_entry_serves_app_and_frontend(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_PATH", str(tmp_path / "v.db"))
    monkeypatch.syspath_prepend(".")
    sys.modules.pop("api.index", None)
    entry = importlib.import_module("api.index")
    client = TestClient(entry.app)
    assert client.get("/api/health").json()["status"] == "ok"
    home = client.get("/")
    assert home.status_code == 200 and "<html" in home.text.lower()
    assert client.get("/sw.js").status_code == 200
    assert client.get("/content/manifest.json").status_code == 200


def test_client_ip_uses_vercel_header(monkeypatch):
    from backend.app import config, net

    class Req:
        headers = {"x-real-ip": "203.0.113.7", "x-forwarded-for": "203.0.113.7, 10.0.0.1"}
        client = type("C", (), {"host": "10.0.0.1"})()

    monkeypatch.setattr(config, "ON_VERCEL", True)
    assert net.client_ip(Req()) == "203.0.113.7"
    monkeypatch.setattr(config, "ON_VERCEL", False)
    assert net.client_ip(Req()) == "10.0.0.1"
