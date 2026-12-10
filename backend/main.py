"""PsycheAI Phase-I local prototype API.

This demo includes local account login, per-user persistence, lexical resource
retrieval and retrieval-augmented template replies. It has no trained LLM,
clinical classifier, crisis detector or production-grade security controls.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from fastapi import Depends, FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parent
DB_PATH = Path(os.environ.get("PSYCHEAI_DB_PATH", str(ROOT / "psycheai.db")))
KB_PATH = ROOT / "knowledge_base.json"
PBKDF2_ROUNDS = 310_000
TOKEN_DAYS = 7

app = FastAPI(
    title="PsycheAI Phase-I Prototype API",
    description="Local demonstration API for login, user memory, mood history, dashboard, and retrieval-augmented chat.",
    version="0.3.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def connect():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def initialize_database() -> None:
    with connect() as db:
        db.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT NOT NULL UNIQUE COLLATE NOCASE,
                salt TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS auth_tokens (
                token_hash TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS moods (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                mood TEXT NOT NULL,
                note TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS memories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                text TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS chat_sessions (
                id TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                title TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
                content TEXT NOT NULL,
                sources_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_moods_user ON moods(user_id, created_at);
            CREATE INDEX IF NOT EXISTS idx_memories_user ON memories(user_id, created_at);
            CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id, id);
            """
        )


initialize_database()


def load_knowledge_base() -> list[dict]:
    try:
        return json.loads(KB_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return []


KNOWLEDGE_BASE = load_knowledge_base()
WORD_RE = re.compile(r"[a-z0-9']+", re.IGNORECASE)
STOPWORDS = {
    "about", "after", "again", "also", "and", "are", "been", "being", "but", "can", "could",
    "did", "does", "for", "from", "had", "has", "have", "her", "here", "him", "his", "how",
    "into", "just", "like", "more", "most", "myself", "our", "out", "over", "please", "same",
    "some", "that", "them", "then", "there", "these", "they", "this", "those", "through", "too",
    "under", "very", "was", "were", "what", "when", "where", "which", "while", "who", "will",
    "with", "would", "you", "your", "i", "me", "my", "a", "an", "the", "to", "of", "in", "on",
    "it", "is", "am", "be", "do", "im", "ive", "dont", "didnt", "cant", "cannot", "today",
}


def terms(value: str) -> set[str]:
    return {word.lower().strip("'") for word in WORD_RE.findall(value) if len(word) > 2 and word.lower() not in STOPWORDS}


def retrieve_resources(query: str, limit: int = 3) -> list[dict]:
    query_terms = terms(query)
    ranked = []
    for resource in KNOWLEDGE_BASE:
        searchable = " ".join([resource.get("title", ""), resource.get("category", ""), resource.get("text", ""), " ".join(resource.get("tags", []))])
        overlap = query_terms & terms(searchable)
        if overlap:
            ranked.append((len(overlap), resource))
    ranked.sort(key=lambda item: item[0], reverse=True)
    if not ranked and KNOWLEDGE_BASE:
        return [KNOWLEDGE_BASE[0]]
    return [item[1] for item in ranked[:limit]]


def password_digest(password: str, salt: bytes) -> str:
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ROUNDS).hex()


def public_user(row: sqlite3.Row) -> dict:
    return {"id": row["id"], "username": row["username"], "created_at": row["created_at"]}


def issue_token(db: sqlite3.Connection, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    expires = (datetime.now(timezone.utc) + timedelta(days=TOKEN_DAYS)).isoformat()
    db.execute("INSERT INTO auth_tokens(token_hash, user_id, expires_at) VALUES (?, ?, ?)", (token_hash, user_id, expires))
    return token


def get_current_user(authorization: Optional[str] = Header(default=None)) -> sqlite3.Row:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Please sign in to continue.")
    token = authorization.split(" ", 1)[1].strip()
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    with connect() as db:
        row = db.execute(
            "SELECT users.* FROM users JOIN auth_tokens ON users.id = auth_tokens.user_id "
            "WHERE auth_tokens.token_hash = ? AND auth_tokens.expires_at > ?",
            (token_hash, utc_now()),
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Your session expired. Please sign in again.")
    return row


class Credentials(BaseModel):
    username: str = Field(min_length=3, max_length=32, pattern=r"^[A-Za-z0-9_.-]+$")
    password: str = Field(min_length=8, max_length=128)


class MoodInput(BaseModel):
    mood: str = Field(pattern=r"^(low|uneasy|okay|good|bright)$")
    note: str = Field(default="", max_length=1000)


class MemoryInput(BaseModel):
    text: str = Field(min_length=1, max_length=500)


class SessionInput(BaseModel):
    title: str = Field(default="A new conversation", max_length=80)


class MessageInput(BaseModel):
    content: str = Field(min_length=1, max_length=4000)
    use_memory: bool = True


@app.get("/api/health")
def health():
    return {"status": "ok", "prototype": "phase-i", "chat_mode": "retrieval-augmented-template", "crisis_detection": "not_implemented"}


@app.post("/api/auth/register")
def register(credentials: Credentials):
    salt = secrets.token_bytes(16)
    now = utc_now()
    try:
        with connect() as db:
            cursor = db.execute(
                "INSERT INTO users(username, salt, password_hash, created_at) VALUES (?, ?, ?, ?)",
                (credentials.username, salt.hex(), password_digest(credentials.password, salt), now),
            )
            user_id = cursor.lastrowid
            token = issue_token(db, user_id)
            return {"access_token": token, "token_type": "bearer", "user": {"id": user_id, "username": credentials.username, "created_at": now}}
    except sqlite3.IntegrityError as exc:
        raise HTTPException(status_code=409, detail="That username is already taken.") from exc


@app.post("/api/auth/login")
def login(credentials: Credentials):
    with connect() as db:
        user = db.execute("SELECT * FROM users WHERE username = ? COLLATE NOCASE", (credentials.username,)).fetchone()
        if user is None or password_digest(credentials.password, bytes.fromhex(user["salt"])) != user["password_hash"]:
            raise HTTPException(status_code=401, detail="Username or password is incorrect.")
        token = issue_token(db, user["id"])
        return {"access_token": token, "token_type": "bearer", "user": public_user(user)}


@app.get("/api/auth/me")
def me(user: sqlite3.Row = Depends(get_current_user)):
    return {"user": public_user(user)}


@app.post("/api/auth/logout")
def logout(authorization: Optional[str] = Header(default=None)):
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
        with connect() as db:
            db.execute("DELETE FROM auth_tokens WHERE token_hash = ?", (token_hash,))
    return {"ok": True}


@app.delete("/api/auth/account")
def delete_account(user: sqlite3.Row = Depends(get_current_user)):
    with connect() as db:
        db.execute("DELETE FROM users WHERE id = ?", (user["id"],))
    return {"ok": True}


@app.get("/api/resources")
def resources():
    return {"mode": "keyword-ranked-demo-corpus", "resources": KNOWLEDGE_BASE}


@app.get("/api/moods")
def list_moods(user: sqlite3.Row = Depends(get_current_user)):
    with connect() as db:
        rows = db.execute("SELECT id, mood, note, created_at AS date FROM moods WHERE user_id = ? ORDER BY id", (user["id"],)).fetchall()
    return {"items": [dict(row) for row in rows]}


@app.post("/api/moods")
def create_mood(payload: MoodInput, user: sqlite3.Row = Depends(get_current_user)):
    created_at = utc_now()
    with connect() as db:
        cursor = db.execute("INSERT INTO moods(user_id, mood, note, created_at) VALUES (?, ?, ?, ?)", (user["id"], payload.mood, payload.note.strip(), created_at))
        row = db.execute("SELECT id, mood, note, created_at AS date FROM moods WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return dict(row)


@app.delete("/api/moods/{mood_id}")
def delete_mood(mood_id: int, user: sqlite3.Row = Depends(get_current_user)):
    with connect() as db:
        db.execute("DELETE FROM moods WHERE id = ? AND user_id = ?", (mood_id, user["id"]))
    return {"ok": True}


@app.get("/api/memories")
def list_memories(user: sqlite3.Row = Depends(get_current_user)):
    with connect() as db:
        rows = db.execute("SELECT id, text, created_at FROM memories WHERE user_id = ? ORDER BY id DESC", (user["id"],)).fetchall()
    return {"items": [dict(row) for row in rows]}


@app.post("/api/memories")
def create_memory(payload: MemoryInput, user: sqlite3.Row = Depends(get_current_user)):
    created_at = utc_now()
    with connect() as db:
        cursor = db.execute("INSERT INTO memories(user_id, text, created_at) VALUES (?, ?, ?)", (user["id"], payload.text.strip(), created_at))
        row = db.execute("SELECT id, text, created_at FROM memories WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return dict(row)


@app.delete("/api/memories/{memory_id}")
def delete_memory(memory_id: int, user: sqlite3.Row = Depends(get_current_user)):
    with connect() as db:
        db.execute("DELETE FROM memories WHERE id = ? AND user_id = ?", (memory_id, user["id"]))
    return {"ok": True}


@app.get("/api/chat/sessions")
def list_sessions(user: sqlite3.Row = Depends(get_current_user)):
    with connect() as db:
        rows = db.execute(
            "SELECT chat_sessions.id, chat_sessions.title, chat_sessions.created_at, chat_sessions.updated_at, "
            "COUNT(messages.id) AS message_count FROM chat_sessions LEFT JOIN messages ON messages.session_id = chat_sessions.id "
            "WHERE chat_sessions.user_id = ? GROUP BY chat_sessions.id ORDER BY chat_sessions.updated_at DESC",
            (user["id"],),
        ).fetchall()
    return {"items": [dict(row) for row in rows]}


@app.post("/api/chat/sessions")
def create_session(payload: SessionInput, user: sqlite3.Row = Depends(get_current_user)):
    session_id = str(uuid.uuid4())
    created_at = utc_now()
    with connect() as db:
        db.execute("INSERT INTO chat_sessions(id, user_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)", (session_id, user["id"], payload.title.strip() or "A new conversation", created_at, created_at))
    return {"id": session_id, "title": payload.title.strip() or "A new conversation", "created_at": created_at, "updated_at": created_at, "message_count": 0}


def owned_session(session_id: str, user_id: int) -> sqlite3.Row:
    with connect() as db:
        row = db.execute("SELECT * FROM chat_sessions WHERE id = ? AND user_id = ?", (session_id, user_id)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return row


@app.get("/api/chat/sessions/{session_id}/messages")
def get_messages(session_id: str, user: sqlite3.Row = Depends(get_current_user)):
    owned_session(session_id, user["id"])
    with connect() as db:
        rows = db.execute("SELECT id, role, content, sources_json, created_at AS time FROM messages WHERE session_id = ? AND user_id = ? ORDER BY id", (session_id, user["id"])).fetchall()
    return {"items": [{**dict(row), "sources": json.loads(row["sources_json"])} for row in rows]}


def save_message(db: sqlite3.Connection, session_id: str, user_id: int, role: str, content: str, sources: list[dict] | None = None) -> dict:
    created_at = utc_now()
    encoded_sources = json.dumps(sources or [], ensure_ascii=False)
    cursor = db.execute("INSERT INTO messages(session_id, user_id, role, content, sources_json, created_at) VALUES (?, ?, ?, ?, ?, ?)", (session_id, user_id, role, content, encoded_sources, created_at))
    return {"id": cursor.lastrowid, "role": role, "content": content, "sources": sources or [], "time": created_at}


@app.post("/api/chat/sessions/{session_id}/messages")
def send_message(session_id: str, payload: MessageInput, user: sqlite3.Row = Depends(get_current_user)):
    session = owned_session(session_id, user["id"])
    content = payload.content.strip()
    if not content:
        raise HTTPException(status_code=422, detail="Message cannot be empty.")
    matched = retrieve_resources(content)
    sources = [{"id": item["id"], "title": item["title"], "category": item["category"], "text": item["text"], "source": item["source"]} for item in matched]

    memory_used = False
    if payload.use_memory:
        query_terms = terms(content)
        with connect() as db:
            saved = db.execute("SELECT text FROM memories WHERE user_id = ? ORDER BY id DESC LIMIT 30", (user["id"],)).fetchall()
            recent = db.execute("SELECT content FROM messages WHERE user_id = ? AND role = 'user' ORDER BY id DESC LIMIT 5", (user["id"],)).fetchall()
        memory_used = any(query_terms & terms(row["text"]) for row in saved) or any(query_terms & terms(row["content"]) for row in recent)

    # Deterministic response composition keeps demo claims explicit; no LLM is called.
    first = "Thanks for sharing what’s on your mind."
    response = f"{first} Here is a reflection resource that may be relevant: {sources[0]['text']}"
    if memory_used:
        response += " I also found a related note or earlier conversation you chose to save."
    response += "\n\nThis is a general reflection prompt, not diagnosis or treatment."
    assistant = {"role": "assistant", "content": response, "sources": sources, "time": utc_now()}

    with connect() as db:
        user_message = save_message(db, session_id, user["id"], "user", content)
        assistant = save_message(db, session_id, user["id"], "assistant", response, sources)
        updated_at = utc_now()
        title = session["title"]
        if title == "A new conversation":
            title = content[:56] + ("…" if len(content) > 56 else "")
        db.execute("UPDATE chat_sessions SET title = ?, updated_at = ? WHERE id = ? AND user_id = ?", (title, updated_at, session_id, user["id"]))
    return {"user_message": user_message, "assistant_message": assistant, "memory_used": memory_used, "mode": "retrieval-augmented-template"}


@app.get("/api/dashboard")
def dashboard(user: sqlite3.Row = Depends(get_current_user)):
    with connect() as db:
        mood_count = db.execute("SELECT COUNT(*) AS n FROM moods WHERE user_id = ?", (user["id"],)).fetchone()["n"]
        session_count = db.execute("SELECT COUNT(*) AS n FROM chat_sessions WHERE user_id = ?", (user["id"],)).fetchone()["n"]
        last_mood = db.execute("SELECT mood, created_at FROM moods WHERE user_id = ? ORDER BY id DESC LIMIT 1", (user["id"],)).fetchone()
        recent_moods = db.execute("SELECT id, mood, note, created_at AS date FROM moods WHERE user_id = ? ORDER BY id DESC LIMIT 7", (user["id"],)).fetchall()
    return {
        "mood_count": mood_count,
        "session_count": session_count,
        "last_mood": dict(last_mood) if last_mood else None,
        "recent_moods": [dict(row) for row in reversed(recent_moods)],
    }

