"""Skema Pydantic untuk konten dan data penelitian."""

from __future__ import annotations

import re
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

TAG_RE = re.compile(r"<[^>]+>")
CONCEPT_MAX_WORDS = 60
HOOK_MAX_WORDS = 40


def word_count(html: str) -> int:
    return len(TAG_RE.sub(" ", html).split())


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ---------- Konten: modul ----------


class HookStep(_Strict):
    kind: Literal["hook"]
    title: str
    text: str
    visual: str | None = None
    reveal: str | None = None

    @field_validator("text")
    @classmethod
    def _short(cls, v: str) -> str:
        if word_count(v) > HOOK_MAX_WORDS:
            raise ValueError(f"Teks pemantik > {HOOK_MAX_WORDS} kata")
        return v


class ConceptStep(_Strict):
    kind: Literal["concept"]
    title: str
    text: str
    visual: str | None = None

    @field_validator("text")
    @classmethod
    def _short(cls, v: str) -> str:
        if word_count(v) > CONCEPT_MAX_WORDS:
            raise ValueError(f"Teks konsep {word_count(v)} kata (> {CONCEPT_MAX_WORDS})")
        return v


class ExampleStep(_Strict):
    kind: Literal["example"]
    title: str
    problem: str
    steps: list[str] = Field(min_length=1)
    visual: str | None = None


class FadedStep(_Strict):
    kind: Literal["faded"]
    title: str
    problem: str
    steps: list[str] = Field(min_length=1)


class Discussion(_Strict):
    """Pembahasan setelah soal selesai: ilustrasi (opsional) + langkah."""

    visual: str | None = None
    steps: list[str] = Field(min_length=1)


class ExplainOption(_Strict):
    text: str
    correct: bool
    why: str


class ExplainStep(_Strict):
    kind: Literal["explain"]
    title: str
    question: str
    visual: str | None = None
    options: list[ExplainOption] = Field(min_length=2)
    discussion: Discussion | None = None


class PracticeStep(_Strict):
    kind: Literal["practice"]
    title: str
    templates: list[str] = Field(min_length=1)
    count: int = Field(ge=1, le=20)


class Choice(_Strict):
    question: str | None = None
    options: list[str] = Field(min_length=2)
    answer: int
    hint: str | None = None
    explanation: str | None = None


class StoryStep(_Strict):
    kind: Literal["story"]
    id: str
    title: str
    context: str
    text: str
    visual: str | None = None
    known: Choice
    asked: Choice
    model: dict[str, float]
    target: Literal["un", "n"]
    expected: float
    unit: str
    money: bool = False
    interpret: Choice
    reason: Choice | None = None
    discussion: Discussion | None = None


class McqStep(_Strict):
    kind: Literal["mcq"]
    title: str
    context: str | None = None
    question: str
    visual: str | None = None
    options: list[str] = Field(min_length=2)
    answer: int
    explanation: str
    discussion: Discussion | None = None


class QuizItem(_Strict):
    type: Literal["numeric", "mcq"]
    prompt: str
    answer: float
    options: list[str] | None = None
    explanation: str | None = None
    indicator: str | None = None


class QuizStep(_Strict):
    kind: Literal["quiz"]
    title: str
    items: list[QuizItem] = Field(min_length=1)


Step = Annotated[
    HookStep | ConceptStep | ExampleStep | FadedStep | ExplainStep | PracticeStep | StoryStep | McqStep | QuizStep,
    Field(discriminator="kind"),
]


class Module(_Strict):
    id: str
    title: str
    goal: str
    steps: list[Step] = Field(min_length=1)


class ManifestModule(_Strict):
    id: str
    order: int
    title: str
    subtitle: str
    minutes: int
    file: str


class Manifest(_Strict):
    version: str
    modules: list[ManifestModule]
    templates: str
    misconceptions: str
    challenge: str
    tests: str
    surveys: str
    rmt: str


# ---------- Konten: template soal ----------


class TemplateField(_Strict):
    key: str
    label: str
    answer: str
    type: Literal["number", "choice"] = "number"
    options: list[str] | None = None
    misconceptions: list[str] = []
    chip: Literal["a", "b", "n"] | None = None


class QuestionTemplate(_Strict):
    topic: str
    title: str
    params: dict[str, tuple[int, int]]
    exclude: dict[str, list[int]] = {}
    constraints: list[str] = []
    seq: str | None = None
    derived: dict[str, str] = {}
    prompt: str
    fields: list[TemplateField] = Field(min_length=1)
    hints: list[str] = Field(min_length=3, max_length=3)
    solution: list[str] = Field(min_length=1)
    check: bool = False
    visual: str | None = None


class Misconception(_Strict):
    msg: str
    expr: str | None = None
    near: bool = False


# ---------- Data penelitian ----------

EventType = Literal[
    "app_open",
    "step_view",
    "answer",
    "hint",
    "check_calc",
    "practice_done",
    "story_step",
    "quiz_done",
    "module_done",
    "challenge_done",
    "test_done",
    "install",
    "tutor",
]

ANON_RE = r"^[a-z0-9]{8,32}$"


class Participant(_Strict):
    anon_id: str = Field(pattern=ANON_RE)
    class_code: str = Field(min_length=1, max_length=32)
    app_version: str | None = Field(default=None, max_length=32)


class Event(_Strict):
    client_id: str = Field(min_length=8, max_length=64)
    anon_id: str = Field(pattern=ANON_RE)
    type: EventType
    module_id: str | None = Field(default=None, max_length=16)
    item_id: str | None = Field(default=None, max_length=64)
    payload: dict[str, Any] = {}
    client_ts: str = Field(max_length=40)


class EventBatch(_Strict):
    events: list[Event] = Field(max_length=200)


class Survey(_Strict):
    client_id: str = Field(min_length=8, max_length=64)
    anon_id: str = Field(pattern=ANON_RE)
    kind: Literal["mental_effort", "cl_questionnaire", "practicality"]
    module_id: str | None = Field(default=None, max_length=16)
    answers: dict[str, float]
    client_ts: str = Field(max_length=40)


# ---------- Model RMT dan Mediator AI ----------


class RmtFunction(_Strict):
    id: str = Field(pattern=r"^[a-z_]+$")
    level: Literal[1, 2, 3]
    name: str
    def_: str = Field(alias="def")


class RmtGuide(_Strict):
    source: str
    labels: dict[str, str]
    fallback: dict[Literal["mediate", "reflect", "chat", "quota"], str]
    chips: list[str] = Field(min_length=1, max_length=6)
    ai_group_suffix: str = Field(pattern=r"^-[A-Z0-9]+$")
    knowledge_extra: list[str] = []
    functions: list[RmtFunction] = Field(min_length=1)


class TutorRequest(_Strict):
    """Permintaan ke Mediator RMT. Sengaja tanpa identitas siswa."""

    mode: Literal["mediate", "reflect"]
    prompt: str = Field(min_length=1, max_length=1500)
    fields: list[str] = Field(default=[], max_length=6)
    answers: list[str] = Field(default=[], max_length=6)
    student: list[str] = Field(default=[], max_length=6)
    hint_level: int = Field(default=0, ge=0, le=3)
    attempts: int = Field(default=0, ge=0, le=50)
    explanation: str | None = Field(default=None, max_length=600)

    @field_validator("fields", "answers", "student")
    @classmethod
    def _short_items(cls, v: list[str]) -> list[str]:
        return [str(x)[:80] for x in v]


IMAGE_MAX_CHARS = 2_000_000  # ± 1,5 MB gambar setelah base64


class ChatMessage(_Strict):
    role: Literal["user", "assistant"]
    # Balasan Pip (langkah demi langkah) bisa lebih panjang dari pesan siswa.
    content: str = Field(min_length=1, max_length=1500)


class ChatContext(_Strict):
    """Soal yang sedang dibahas (opsional). Kunci jawaban dipakai hanya untuk mencegah bocor."""

    prompt: str = Field(min_length=1, max_length=1500)
    fields: list[str] = Field(default=[], max_length=6)
    answers: list[str] = Field(default=[], max_length=6)
    student: list[str] = Field(default=[], max_length=6)

    @field_validator("fields", "answers", "student")
    @classmethod
    def _short_items(cls, v: list[str]) -> list[str]:
        return [str(x)[:80] for x in v]


class ChatRequest(_Strict):
    """Percakapan Tanya AI. Tanpa identitas siswa."""

    messages: list[ChatMessage] = Field(min_length=1, max_length=12)
    context: ChatContext | None = None
    # True = siswa menekan "Lihat pembahasan lengkap": boleh sampai jawaban akhir.
    full: bool = False
    # Foto catatan (opsional) untuk pesan terakhir. Diperkecil di HP; tidak disimpan di server.
    image: str | None = Field(
        default=None, max_length=IMAGE_MAX_CHARS, pattern=r"^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$"
    )

    @field_validator("messages")
    @classmethod
    def _last_from_user(cls, v: list[ChatMessage]) -> list[ChatMessage]:
        if v[-1].role != "user":
            raise ValueError("Pesan terakhir harus dari siswa")
        return v


class TutorReply(BaseModel):
    message: str
    function: str | None = None
    function_name: str | None = None
    # Jenis balasan chat: soal (langkah, langkah terakhir dikosongkan) memunculkan tombol pembahasan lengkap.
    kind: Literal["konsep", "soal", "lengkap", "lain"] | None = None
    source: Literal["ai", "fallback"]
