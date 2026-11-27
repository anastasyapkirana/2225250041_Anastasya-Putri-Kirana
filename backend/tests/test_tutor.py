import json

import pytest
from fastapi.testclient import TestClient

from backend.app import config
from backend.app.routers import tutor as tutor_router
from backend.app.schemas import TutorRequest
from backend.app.services import tutor

BODY = {
    "mode": "mediate",
    "prompt": "Barisan 3, 7, 11, 15, … Tentukan U<sub>10</sub>.",
    "fields": ["U₁₀"],
    "answers": ["39"],
    "student": ["43"],
    "hint_level": 1,
    "attempts": 1,
}


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "DATABASE_PATH", tmp_path / "test.db")
    monkeypatch.setattr(config, "DEEPSEEK_API_KEY", "sk-test")
    monkeypatch.setattr(config, "TUTOR_RATE_LIMIT_PER_MIN", 100)
    monkeypatch.setattr(config, "TUTOR_DAILY_LIMIT", 300)
    tutor_router._hits.clear()
    tutor_router._daily.update(day="", count=0)
    from backend.app.main import app

    with TestClient(app) as c:
        yield c


def _fake(reply: dict | str, seen: list | None = None):
    def call(messages):
        if seen is not None:
            seen.append(messages)
        return reply if isinstance(reply, str) else json.dumps(reply)

    return call


def test_health_reports_ai(client, monkeypatch):
    assert client.get("/api/health").json()["ai"] is True
    monkeypatch.setattr(config, "DEEPSEEK_API_KEY", "")
    assert client.get("/api/health").json()["ai"] is False


def test_disabled_without_key(client, monkeypatch):
    monkeypatch.setattr(config, "DEEPSEEK_API_KEY", "")
    assert client.post("/api/tutor", json=BODY).status_code == 503


def test_mediate_returns_label_and_no_identity(client, monkeypatch):
    seen: list = []
    reply = {"message": "Berapa beda b? Cek selisih 7 dan 3.", "function": "constancy"}
    monkeypatch.setattr(tutor, "_call_deepseek", _fake(reply, seen))
    res = client.post("/api/tutor", json=BODY).json()
    assert res["source"] == "ai"
    assert res["function"] == "constancy"
    assert res["function_name"] == "Konservasi konstansi"
    sent = json.dumps(seen[0], ensure_ascii=False)
    assert "anon" not in sent and "Mediated Learning Experience" in sent


def test_answer_leak_replaced_by_fallback(client, monkeypatch):
    monkeypatch.setattr(tutor, "_call_deepseek", _fake({"message": "Jawabannya 39.", "function": "precision"}))
    res = client.post("/api/tutor", json=BODY).json()
    assert res["source"] == "fallback"
    assert "39" not in res["message"]


def test_numbers_from_prompt_are_not_leaks():
    req = TutorRequest(**{**BODY, "prompt": "Barisan 3, 7, 11. Suku ke-3?", "answers": ["11"]})
    assert not tutor.leaks_answer("Lihat lagi suku 11 di barisan.", req)
    assert tutor.leaks_answer("Hasilnya 1.250", TutorRequest(**{**BODY, "answers": ["1250"]}))


def test_long_reply_trimmed_to_two_sentences(client, monkeypatch):
    long = {"message": "Satu. Dua? Tiga! Empat.", "function": "bukan-id"}
    monkeypatch.setattr(tutor, "_call_deepseek", _fake(long))
    res = client.post("/api/tutor", json=BODY).json()
    assert res["message"] == "Satu. Dua?"
    assert res["function"] is None


def test_network_error_gives_fallback(client, monkeypatch):
    def boom(_):
        raise tutor.TutorUnavailable("timeout")

    monkeypatch.setattr(tutor, "_call_deepseek", boom)
    res = client.post("/api/tutor", json=BODY)
    assert res.status_code == 200 and res.json()["source"] == "fallback"


def test_reflect_needs_explanation(client, monkeypatch):
    reply = {"message": "Buktimu jelas. Bagaimana jika b negatif?", "function": "logical_evidence"}
    monkeypatch.setattr(tutor, "_call_deepseek", _fake(reply))
    assert client.post("/api/tutor", json={**BODY, "mode": "reflect"}).status_code == 422
    res = client.post("/api/tutor", json={**BODY, "mode": "reflect", "explanation": "b = 4, jadi 3 + 9×4"}).json()
    assert res["source"] == "ai" and res["function"] == "logical_evidence"


def test_rate_limit(client, monkeypatch):
    monkeypatch.setattr(config, "TUTOR_RATE_LIMIT_PER_MIN", 2)
    monkeypatch.setattr(tutor, "_call_deepseek", _fake({"message": "Coba lagi.", "function": "precision"}))
    codes = [client.post("/api/tutor", json=BODY).status_code for _ in range(3)]
    assert codes == [200, 200, 429]


def test_tutor_event_type_accepted(client):
    ev = {"client_id": "c" * 12, "anon_id": "a1b2c3d4e5f60718", "type": "tutor", "client_ts": "2026-11-27T10:00:00Z"}
    assert client.post("/api/events", json={"events": [ev]}).status_code == 200


CHAT = {"messages": [{"role": "user", "content": "Kenapa di rumus ada (n − 1)?"}]}


def test_chat_basic(client, monkeypatch):
    seen: list = []
    reply = {"message": "Coba hitung: dari U₁ ke U₃ ada berapa lompatan b?", "function": "unit_functional"}
    monkeypatch.setattr(tutor, "_call_deepseek", _fake(reply, seen))
    res = client.post("/api/tutor/chat", json=CHAT).json()
    assert res["source"] == "ai" and res["function"] == "unit_functional"
    assert seen[0][0]["role"] == "system" and "BELAJAR MANDIRI" in seen[0][0]["content"]
    assert seen[0][-1] == {"role": "user", "content": "Kenapa di rumus ada (n − 1)?"}


def test_chat_context_blocks_answer_leak(client, monkeypatch):
    monkeypatch.setattr(tutor, "_call_deepseek", _fake({"message": "U₁₀ = 39.", "function": "precision"}))
    ctx = {"prompt": BODY["prompt"], "fields": ["U₁₀"], "answers": ["39"], "student": [""]}
    res = client.post("/api/tutor/chat", json={**CHAT, "context": ctx}).json()
    assert res["source"] == "fallback" and "39" not in res["message"]


def test_chat_last_message_must_be_user(client):
    body = {"messages": [{"role": "user", "content": "hai"}, {"role": "assistant", "content": "halo"}]}
    assert client.post("/api/tutor/chat", json=body).status_code == 422


def test_daily_quota(client, monkeypatch):
    monkeypatch.setattr(config, "TUTOR_DAILY_LIMIT", 2)
    monkeypatch.setattr(tutor, "_call_deepseek", _fake({"message": "Coba lagi.", "function": "precision"}))
    sources = [client.post("/api/tutor/chat", json=CHAT).json()["source"] for _ in range(2)]
    last = client.post("/api/tutor", json=BODY).json()
    assert sources == ["ai", "ai"]
    assert last["source"] == "fallback" and "Kuota" in last["message"]


def test_chat_with_photo_sends_image_part(client, monkeypatch):
    seen: list = []
    monkeypatch.setattr(
        tutor, "_call_deepseek", _fake({"message": "Aku membaca 3, 7, 11.", "function": "labeling"}, seen)
    )
    img = "data:image/jpeg;base64,/9j/4AAQSkZJRg=="
    res = client.post("/api/tutor/chat", json={**CHAT, "image": img})
    assert res.status_code == 200
    last = seen[0][-1]["content"]
    assert last[0]["type"] == "text" and last[1]["image_url"]["url"] == img


def test_chat_rejects_non_image_data(client):
    bad = {**CHAT, "image": "data:text/html;base64,PHNjcmlwdD4="}
    assert client.post("/api/tutor/chat", json=bad).status_code == 422
