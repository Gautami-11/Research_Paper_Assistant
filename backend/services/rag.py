import re
from services.vector_store import add_records, query_records


# ── Section Detection ─────────────────────────────────────────────────────────
SECTION_KEYWORDS = {
    "ABSTRACT":     ["abstract"],
    "INTRODUCTION": ["introduction"],
    "METHODS":      ["method", "approach", "methodology", "materials", "experiment", "setup"],
    "RESULTS":      ["result", "evaluation", "findings", "performance", "benchmark"],
    "DISCUSSION":   ["discussion", "analysis", "ablation"],
    "CONCLUSION":   ["conclusion", "summary", "future work"],
    "REFERENCES":   ["references", "bibliography"],
    "TITLE":        ["school of engineering", "university", "institute", "department", "college"],
}

# Maps question type → which sections to search first (targeted retrieval)
QUESTION_SECTION_HINTS = {
    "summary":      ["ABSTRACT", "INTRODUCTION", "CONCLUSION"],
    "methodology":  ["METHODS", "INTRODUCTION"],
    "results":      ["RESULTS", "DISCUSSION"],
    "comparison":   ["RESULTS", "DISCUSSION", "INTRODUCTION"],
    "critique":     ["DISCUSSION", "CONCLUSION"],
    "contribution": ["ABSTRACT", "INTRODUCTION", "CONCLUSION"],
    "implication":  ["DISCUSSION", "CONCLUSION"],
    "metadata":     ["TITLE", "ABSTRACT"],
    # These need full search — no section hint
    "yes_no":       None,
    "definition":   None,
    "reasoning":    None,
    "explanation":  None,
    "list":         None,
    "general":      None,
}


def detect_section(text: str) -> str:
    """Detect which paper section a chunk belongs to."""
    text_lower = text[:200].lower()
    for sec, keys in SECTION_KEYWORDS.items():
        for k in keys:
            if k in text_lower:
                return sec
    return "CONTENT"


# ── Text Processing ───────────────────────────────────────────────────────────
def clean_text(text: str) -> str:
    """Collapse whitespace and strip."""
    text = re.sub(r'\s+', ' ', text)
    return text.strip()


def chunk_text(text: str, chunk_size: int = 500, overlap: int = 100) -> list[str]:
    """
    Split text into overlapping sentence-aware chunks.
    Breaks at sentence boundaries (. ! ?) where possible.
    """
    chunks = []
    start = 0
    while start < len(text):
        end = start + chunk_size
        if end < len(text):
            last_period   = text.rfind('.', start + chunk_size // 2, end)
            last_question = text.rfind('?', start + chunk_size // 2, end)
            last_exclaim  = text.rfind('!', start + chunk_size // 2, end)
            break_point   = max(last_period, last_question, last_exclaim)
            if break_point > start:
                end = break_point + 1

        chunk = text[start:end].strip()
        if len(chunk) >= 40:
            chunks.append(chunk)

        start = max(start + 1, end - overlap)
    return chunks

def extract_authors(pages: list[dict], llm_client=None) -> list[str]:
    """
    Extract author names from the first 2 pages using an LLM prompt.
    Falls back to regex heuristics if no LLM client is provided.
    """
    import json

    # Grab text from first 2 pages only
    combined_text = ""
    for page in pages[:2]:
        raw = page.get("text", "")
        if raw:
            combined_text += raw[:2000] + "\n"  # cap to avoid token bloat

    if not combined_text.strip():
        return []

    # ── LLM path (preferred) ──────────────────────────────────────────────
    if llm_client:
        prompt = AUTHOR_EXTRACTION_PROMPT.format(text=combined_text)
        try:
            response = llm_client.chat(prompt)  # adapt to your LLM interface
            authors = json.loads(response.strip())
            if isinstance(authors, list):
                return [a.strip() for a in authors if a.strip()]
        except (json.JSONDecodeError, Exception):
            pass  # fall through to heuristic

    # ── Heuristic fallback ────────────────────────────────────────────────
    lines = combined_text.split("\n")
    for line in lines:
        line = line.strip()
        if (
            10 < len(line) < 300
            and re.search(r'[A-Z][a-z]+ [A-Z][a-z]+', line)  # looks like names
            and not any(w in line.lower() for w in
                        ["abstract", "doi", "http", "issn", "©",
                         "university", "department", "institute"])
        ):
            # Strip superscripts/symbols, split on commas or "and"
            cleaned = re.sub(r'[\d\*†‡§¶]+', '', line)
            parts = re.split(r',|\band\b', cleaned)
            names = [p.strip() for p in parts if re.search(r'[A-Z][a-z]', p)]
            if names:
                return names

    return []

# ── Store Paper ───────────────────────────────────────────────────────────────
def store_paper(pages: list[dict], chat_id: str, title: str, authors: list[str] = None) -> int:
    """
    Process a paper's pages into overlapping chunks,
    embed them, and store in Pinecone vector DB.
    Includes dedicated metadata chunks for title and authors.
    """
    records = []

    # Always store title so title/author/metadata queries work
    records.append({
        "text":    f"The title of this research paper is: {title}",
        "section": "TITLE",
        "page":    1,
    })

    # Store authors as a dedicated chunk so author queries are answered accurately
    if authors:
        author_str = ", ".join(authors)
        records.append({
            "text":    f"The authors of this research paper are: {author_str}",
            "section": "TITLE",
            "page":    1,
        })
        # Combined metadata chunk — helps when user asks "paper name and author" together
        records.append({
            "text":    f"Paper title: {title}. Authors: {author_str}. This paper was written by {author_str}.",
            "section": "TITLE",
            "page":    1,
        })

    for page in pages:
        raw_text = page.get("text", "")
        if not raw_text or len(raw_text.strip()) < 20:
            continue

        cleaned = clean_text(raw_text)
        section = detect_section(cleaned)

        # Skip references — adds noise, not useful for Q&A
        if section == "REFERENCES":
            continue

        page_chunks = chunk_text(cleaned, chunk_size=500, overlap=100)
        for chunk in page_chunks:
            records.append({
                "text":    chunk,
                "section": section,
                "page":    page["page"],
            })

    if records:
        add_records(records, namespace=chat_id)

    return len(records)


# ── Retrieve Chunks ───────────────────────────────────────────────────────────
def retrieve_chunks(
    query: str,
    chat_id: str,
    question_type: str = "general",
    top_k: int = 10,
) -> list[dict]:
    """
    Retrieve the most relevant chunks for a query.

    Two-pass strategy:
    1. Section-targeted search (e.g. methodology → METHODS section only)
    2. Broad search across all sections
    Then: deduplicate + sort by page number.
    """
    results = []

    # Pass 1: Section-targeted (faster, more precise for known question types)
    target_sections = QUESTION_SECTION_HINTS.get(question_type)
    if target_sections:
        section_filter = {"section": {"$in": target_sections}}
        targeted = query_records(
            query,
            namespace=chat_id,
            top_k=top_k,
            filter=section_filter,
        )
        results.extend(targeted)

    # Pass 2: Broad search (catches anything missed by section filter)
    broad = query_records(query, namespace=chat_id, top_k=top_k)
    results.extend(broad)

    # Deduplicate by text content
    seen_texts    = set()
    unique_results = []
    for r in results:
        text = r.get("text", "").strip()
        if text and text not in seen_texts:
            seen_texts.add(text)
            unique_results.append(r)

    # Sort by page so context flows in reading order
    unique_results.sort(key=lambda x: x.get("page", 0))

    return unique_results[:top_k]


# ── Format Context for LLM ────────────────────────────────────────────────────
def build_context_string(chunks: list[dict]) -> str:
    """
    Format retrieved chunks into a labelled context string.
    Labels like [Page 3 | RESULTS] let the LLM cite page numbers accurately.
    """
    parts = []
    for chunk in chunks:
        page    = chunk.get("page", "?")
        section = chunk.get("section", "CONTENT")
        text    = chunk.get("text", "").strip()
        if text:
            parts.append(f"[Page {page} | {section}]\n{text}")

    return "\n\n".join(parts)