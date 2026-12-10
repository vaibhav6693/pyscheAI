"""Local demo API for PsycheAI. It does not store or transmit data externally."""

import re
from typing import Optional

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(
    title="PsycheAI Demo API",
    description="A local, rules-based prototype API. Not a clinical or emergency service.",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

CRISIS_PATTERNS = [
    re.compile(
        r"\b(kill myself|end my life|take my own life|suicid\w*|self[- ]?harm|"
        r"hurt myself|cut myself|overdose|want to die|don't want to live|"
        r"dont want to live|no reason to live|ending it all|khud ko maarna|"
        r"jeene ka mann nahi|mar jana chahta)\b",
        re.IGNORECASE,
    ),
    re.compile(
        r"\b(i am|i'm|im|i feel|i want to|going to)\b.{0,45}\b"
        r"(hurt myself|kill myself|end it|die|overdose)\b",
        re.IGNORECASE,
    ),
]

# Small illustrative resource catalogue for the prototype; this is not a validated RAG corpus.
RESOURCES = [
    {
        "id": "notice-name-need",
        "title": "Notice · Name · Need",
        "category": "Mindfulness · Reflection",
        "summary": "Notice what is present, name the feeling without judging it, then ask what might help a little.",
    },
    {
        "id": "grounding-54321",
        "title": "Grounding through the senses",
        "category": "Mindfulness · Grounding",
        "summary": "Gently notice things around you through sight, touch, and sound. There is no need to force a feeling to disappear.",
    },
    {
        "id": "small-steps",
        "title": "One small next step",
        "category": "Behavioral activation · Reflection",
        "summary": "Consider one manageable action that could make the next few minutes a little gentler.",
    },
    {
        "id": "thought-reframe",
        "title": "A kinder perspective",
        "category": "CBT · Thought reflection",
        "summary": "Notice a difficult thought and consider what you might say to someone you care about in the same situation.",
    },
    {
        "id": "pause-and-choose",
        "title": "Pause and choose",
        "category": "DBT-inspired · Distress tolerance",
        "summary": "If it feels safe, give yourself a brief pause before deciding what to do next.",
    },
]


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    memory_enabled: bool = False
    recent_mood: Optional[str] = None


class ChatResponse(BaseModel):
    crisis: bool
    response: str
    technique: Optional[str] = None
    resource_title: Optional[str] = None
    mode: str = "rules-based-demo"


def is_crisis_message(message: str) -> bool:
    return any(pattern.search(message) for pattern in CRISIS_PATTERNS)


def choose_resource(message: str) -> tuple[dict, str]:
    text = message.casefold()
    if any(word in text for word in ("anx", "worr", "panic", "overwhelm", "stress", "tense", "nervous", "ghabra")):
        return RESOURCES[1], (
            "That sounds like a lot to carry at once. If it feels okay, pause and notice one thing you can see, "
            "one thing you can feel beneath your hands, and one sound around you. You don’t have to make the feeling disappear."
        )
    if any(word in text for word in ("sad", "lonely", "low", "tired", "empty", "down", "hopeless", "udaas")):
        return RESOURCES[2], (
            "I’m sorry this feels heavy. You don’t need to solve it all at once. Is there one small thing that might "
            "make the next few minutes a little gentler—water, a bit of fresh air, or reaching out to someone you trust?"
        )
    if any(word in text for word in ("angry", "frustrat", "conflict", "argument", "upset")):
        return RESOURCES[4], (
            "It makes sense that this could stir up a lot. If you can, give yourself a little space before deciding "
            "what to do. What do you most need right now: to feel heard, to set a boundary, or simply to let the feeling settle?"
        )
    if any(word in text for word in ("should", "failure", "can't", "cannot", "always", "never", "stupid", "worthless")):
        return RESOURCES[3], (
            "That sounds like a painful thought to sit with. A thought can feel very convincing and still be only one "
            "part of the picture. What might you say to someone you care about if they were having this thought?"
        )
    return RESOURCES[0], (
        "Thank you for sharing that with me. It can take a lot to put a feeling into words. Would it help to gently "
        "name what feels hardest about this moment?"
    )


@app.get("/api/health")
def health():
    return {"status": "ok", "mode": "rules-based-demo", "storage": "none"}


@app.get("/api/resources")
def get_resources():
    return {"mode": "static-demo-catalogue", "resources": RESOURCES}


@app.post("/api/chat", response_model=ChatResponse)
def chat(request: ChatRequest):
    if is_crisis_message(request.message):
        return ChatResponse(
            crisis=True,
            response="",
            mode="rules-based-demo",
        )

    resource, response = choose_resource(request.message)
    if request.memory_enabled and request.recent_mood:
        mood_labels = {
            "low": "a little low",
            "uneasy": "uneasy",
            "okay": "somewhere in between",
            "good": "doing alright",
            "bright": "a little brighter",
        }
        label = mood_labels.get(request.recent_mood)
        if label:
            response += f" You’ve also been checking in with yourself ({label}); we can take this at your pace."

    response += f"\n\nA gentle idea: {resource['title']}. This is a general reflection tool, not clinical advice."
    return ChatResponse(
        crisis=False,
        response=response,
        technique=resource["category"],
        resource_title=resource["title"],
    )

