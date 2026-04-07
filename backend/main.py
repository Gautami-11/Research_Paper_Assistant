from dotenv import load_dotenv
load_dotenv()

import re

import uuid
from fastapi import FastAPI, UploadFile, File, Form, Body, Depends, HTTPException
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
import fitz  # pymupdf

from services.rag import store_paper, retrieve_chunks, build_context_string
from services.vector_store import delete_namespace
from llm import generate_answer, classify_question
from auth.google_auth import verify_google_token
from auth.jwt_handler import create_token, verify_token
from database.db import SessionLocal
from database.models import User, Chat, Message


# ─── Author Extraction ────────────────────────────────────────────────────────

def extract_authors_from_page(page_text: str) -> list[str]:
    """
    Extract author names from the first page of a research paper.
    Uses multiple heuristics to handle different paper formats.
    """
    if not page_text:
        return []

    lines = [l.strip() for l in page_text.split("\n") if l.strip()]
    authors = []

    # Strategy 1: Look for explicit "Author" / "Authors:" labels
    for i, line in enumerate(lines):
        if re.match(r"^(authors?|by)\s*[:\-]", line, re.IGNORECASE):
            # The author names may be on the same line or following lines
            remainder = re.sub(r"^(authors?|by)\s*[:\-]\s*", "", line, flags=re.IGNORECASE)
            if remainder:
                authors.extend(_split_names(remainder))
            # Also grab the next few lines if they look like names
            for j in range(i + 1, min(i + 6, len(lines))):
                if _looks_like_names(lines[j]):
                    authors.extend(_split_names(lines[j]))
                else:
                    break
            if authors:
                return _clean_authors(authors)

    # Strategy 2: Lines between the title (line 0) and typical section markers
    # In most papers, authors are in the first ~15 lines before abstract/intro
    header_lines = lines[:20]
    for line in header_lines:
        # Skip very short lines, section headings, and lines with too many lowercase words
        if len(line) < 3:
            continue
        if re.match(r"^(abstract|introduction|keywords?|doi|http|©|copyright|\d{4})", line, re.IGNORECASE):
            break
        if _looks_like_names(line):
            authors.extend(_split_names(line))

    return _clean_authors(authors)


def _looks_like_names(text: str) -> bool:
    """Check if a line looks like a list of author names."""
    # Contains common email/affiliation markers -> not a name line
    if re.search(r"(abstract|introduction|@|university|institute|department|keywords)", text, re.IGNORECASE):
        return False
    # Has at least one capitalized word and is relatively short
    words = text.split()
    if len(words) < 1 or len(words) > 30:
        return False
    capitalized = sum(1 for w in words if w[0].isupper())
    # Most author name lines have multiple capitalized words
    return capitalized >= 2 and capitalized / len(words) > 0.4


def _split_names(text: str) -> list[str]:
    """Split a line into individual author names."""
    # Remove superscript markers, *, numbers in superscript positions
    text = re.sub(r"[*]", "", text)
    text = re.sub(r"\b\d{1,2}\b", "", text)  # lone small numbers (affiliations)
    text = re.sub(r"[,;]?\s*and\s+", ",", text, flags=re.IGNORECASE)

    # Split on comma or semicolon
    parts = re.split(r"[,;]\s*", text)
    names = []
    for part in parts:
        part = part.strip()
        if part and len(part) > 2:
            # Each part should look like a name (mostly letters/spaces)
            if re.match(r"^[\w\s.\-']+$", part) and any(c.isupper() for c in part):
                names.append(part.strip())
    return names


def _clean_authors(authors: list[str]) -> list[str]:
    """Deduplicate and clean author list."""
    seen = set()
    cleaned = []
    for a in authors:
        a = a.strip()
        if a and a.lower() not in seen and len(a) > 2:
            seen.add(a.lower())
            cleaned.append(a)
    return cleaned


app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

security = HTTPBearer()


# ─── Dependencies ─────────────────────────────────────────────────────────────

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db),
) -> User:
    token = credentials.credentials
    try:
        payload = verify_token(token)
        email = payload.get("user_id")
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    user = db.query(User).filter(User.email == email).first()
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# ─── Auth ─────────────────────────────────────────────────────────────────────

@app.post("/login")
async def login(
    token: str = Body(..., embed=True),
    db: Session = Depends(get_db),
):
    """Verify Google OAuth token, upsert user, return JWT."""
    try:
        user_info = verify_google_token(token)
    except Exception as e:
        raise HTTPException(status_code=401, detail=str(e))

    email = user_info["email"]

    user = db.query(User).filter(User.email == email).first()
    if not user:
        user = User(
            id=str(uuid.uuid4()),
            email=email,
            name=user_info["name"],
            picture=user_info["picture"],
        )
        db.add(user)
    else:
        user.name    = user_info["name"]
        user.picture = user_info["picture"]

    db.commit()
    db.refresh(user)

    jwt_token = create_token(email)
    return {
        "access_token": jwt_token,
        "user": {
            "id":      user.id,
            "email":   user.email,
            "name":    user.name,
            "picture": user.picture,
        },
    }


# ─── Chats ────────────────────────────────────────────────────────────────────

@app.get("/chats")
def get_chats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return all chats for the logged-in user, newest first."""
    chats = (
        db.query(Chat)
        .filter(Chat.user_id == current_user.id)
        .order_by(Chat.created_at.desc())
        .all()
    )
    return [
        {"id": c.id, "title": c.title, "created_at": str(c.created_at)}
        for c in chats
    ]


@app.post("/chats")
def create_chat(
    title: str = Body("New Chat", embed=True),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a new chat session."""
    chat = Chat(
        id=str(uuid.uuid4()),
        user_id=current_user.id,
        title=title,
    )
    db.add(chat)
    db.commit()
    db.refresh(chat)
    return {"id": chat.id, "title": chat.title, "created_at": str(chat.created_at)}


@app.get("/chats/{chat_id}/messages")
def get_messages(
    chat_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return all messages for a chat (oldest first)."""
    chat = db.query(Chat).filter(
        Chat.id == chat_id, Chat.user_id == current_user.id
    ).first()
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found")

    messages = (
        db.query(Message)
        .filter(Message.chat_id == chat_id)
        .order_by(Message.created_at)
        .all()
    )
    return [{"role": m.role, "content": m.content} for m in messages]


@app.delete("/chats/{chat_id}")
def delete_chat(
    chat_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a chat and its messages."""
    chat = db.query(Chat).filter(
        Chat.id == chat_id, Chat.user_id == current_user.id
    ).first()
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found")

    # Delete associated messages
    db.query(Message).filter(Message.chat_id == chat_id).delete()
    # Delete the chat
    db.delete(chat)
    db.commit()

    # Clean up vectors if any
    delete_namespace(chat_id)

    return {"status": "deleted", "chat_id": chat_id}


# ─── PDF Upload ───────────────────────────────────────────────────────────────

@app.post("/upload")
async def upload_pdf(
    file: UploadFile = File(...),
    chat_id: str = Form(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Upload a PDF and index it under the given chat_id."""
    chat = db.query(Chat).filter(
        Chat.id == chat_id, Chat.user_id == current_user.id
    ).first()
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found")

    pdf_bytes = await file.read()
    try:
        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Could not read PDF: {e}")

    pages = []
    for i, page in enumerate(doc):
        try:
            text = page.get_text() or ""
        except Exception:
            text = ""
        pages.append({"page": i + 1, "text": text})

    # ── Extract title ─────────────────────────────────────────────
    title = doc.metadata.get("title", "").strip()

    if not title:
        # Search first 3 pages for a meaningful title (skip cover page)
        for page_data in pages[:3]:
            lines = [
                line.strip()
                for line in page_data["text"].split("\n")
                if len(line.strip()) > 20          # skip short lines like dates
                and not line.strip()[0].isdigit()  # skip lines starting with numbers
            ]
            if lines:
                title = lines[0]
                break

    if not title:
        title = file.filename or "Untitled Paper"

    # ── Extract authors ───────────────────────────────────────────
    authors = extract_authors_from_page(pages[0]["text"] if pages else "")

    doc.close()

    # Update chat title to match the paper
    chat.title = title[:60]
    db.commit()

    store_paper(pages, chat_id, title, authors)

    return {
        "status": "PDF indexed",
        "chat_id": chat_id,
        "title":   title,
    }


# ─── Ask a Question ───────────────────────────────────────────────────────────

class AskRequest(BaseModel):
    question: str
    chat_id:  str
    history:  list[dict] = []   # optional conversation history for follow-ups


@app.post("/ask")
def ask_question(
    body: AskRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Ask any question about the uploaded research paper.
    Automatically detects question type and retrieves the right context.
    Saves Q&A to the database.
    """
    question = body.question.strip()
    chat_id  = body.chat_id
    history  = body.history

    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty")

    # Verify chat belongs to user
    chat = db.query(Chat).filter(
        Chat.id == chat_id, Chat.user_id == current_user.id
    ).first()
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found")

    # Step 1 — classify question type for targeted retrieval
    q_type, _ = classify_question(question)

    # Step 2 — retrieve relevant chunks (section-aware, deduplicated)
    chunks = retrieve_chunks(question, chat_id, question_type=q_type, top_k=10)

    # For metadata queries, always ensure title/author chunks are included
    if q_type == "metadata":
        meta_chunks = retrieve_chunks(
            "paper title authors of this research paper",
            chat_id, question_type="metadata", top_k=5,
        )
        # Merge without duplicates
        existing_texts = {c.get("text", "").strip() for c in chunks}
        for mc in meta_chunks:
            if mc.get("text", "").strip() not in existing_texts:
                chunks.insert(0, mc)  # put metadata at the front

    # Fallback: title/author queries sometimes miss — retry with broader terms
    if not chunks and any(w in question.lower() for w in ["title", "author", "name", "paper", "who wrote"]):
        chunks = retrieve_chunks(
            "paper title authors of this research paper",
            chat_id, question_type="metadata", top_k=5,
        )

    if not chunks:
        answer  = (
            "I couldn't find relevant content in your paper to answer this. "
            "Make sure you've uploaded a PDF to this chat, or try rephrasing your question."
        )
        sources = []
    else:
        # Step 3 — format chunks with [Page N | SECTION] labels
        context = build_context_string(chunks)

        # Step 4 — generate answer with question-type-aware instructions
        result  = generate_answer(question, context, history=history)
        answer  = result["answer"]
        sources = [
            {"page": c.get("page", "?"), "section": c.get("section", ""), "text": c.get("text", "")}
            for c in chunks
        ]

    # Step 5 — persist Q&A to database
    db.add(Message(
        id=str(uuid.uuid4()),
        chat_id=chat_id,
        role="user",
        content=question,
    ))
    db.add(Message(
        id=str(uuid.uuid4()),
        chat_id=chat_id,
        role="assistant",
        content=answer,
    ))
    db.commit()

    return {
        "answer":        answer,
        "question_type": q_type if chunks else "none",
        "sources":       sources,
    }