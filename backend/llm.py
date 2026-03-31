import os
import time
from dotenv import load_dotenv
from groq import Groq, APITimeoutError, APIStatusError, APIConnectionError

load_dotenv()

GROQ_API_KEY = os.getenv("GROQ_API_KEY")

if not GROQ_API_KEY:
    raise ValueError(
        "GROQ_API_KEY is not set. "
        "Get your free key at https://console.groq.com → GROQ_API_KEY=gsk_..."
    )

client = Groq(api_key=GROQ_API_KEY)

# ── Constants ─────────────────────────────────────────────────────────────────
MODEL             = "llama-3.1-8b-instant"
MAX_CONTEXT_CHARS = 7000
MAX_RETRIES       = 2

# ── System Prompt ─────────────────────────────────────────────────────────────
SYSTEM_PROMPT = """You are an expert research paper metadata extractor. Your job is to extract key metadata from any research paper, regardless of journal format, layout, or publisher.

## YOUR TASK
Extract the following fields from the provided paper text:
- TITLE
- AUTHORS
- JOURNAL / PUBLISHER
- INSTITUTION / COLLEGE
- VOLUME, ISSUE, YEAR (if present)
- DOI (if present)

---

## EXTRACTION RULES

### TITLE
- Usually the largest or most prominent text on the first content page
- May span multiple lines — join them into one clean title
- Ignore journal name, ISSN, volume info — those are NOT the title
- Stop at the author line (do not include author names in the title)

### AUTHORS
- Appear directly below the title, before the abstract
- Handle ALL of these name formats:
  * "Firstname Lastname" → standard
  * "F. Lastname" → abbreviated first name
  * "Prof. Firstname Lastname" or "Dr. / Mr. / Ms. / Mrs." → honorific prefix, keep full name
  * "Lastname, Firstname" → reversed format (common in IEEE references)
  * "Firstname Lastname1" or "Lastname2" → trailing superscript digit, STRIP the digit
  * Names separated by commas, "and", or newlines
- STOP extracting names when you hit: Abstract, Institution line, Email addresses, or superscript symbols (*, †)
- Do NOT include institution names, department names, or city names as authors
- Do NOT include reviewer names or editor names

### INSTITUTION / COLLEGE
- Appears immediately after the author line, before the abstract
- May include: university name, department, lab, city, country
- Common patterns: "Department of X, University of Y", "X Institute of Technology"
- Also check: acknowledgements section, footnotes, affiliation markers (¹²³ or *†)
- Extract ALL unique institutions if multiple authors have different affiliations

### JOURNAL / PUBLISHER
- Found in the header, footer, or first page banner
- Examples: "IEEE Transactions on...", "IJRASET", "Springer", "Elsevier", "ACM"
- May appear as: "Published in:", "Proceedings of:", "In:"
- Also check the DOI prefix for publisher hints

### VOLUME / ISSUE / YEAR
- Usually near journal name: "Volume 14, Issue II, February 2026"
- Also found in DOI or page header/footer

### DOI
- Starts with "https://doi.org/" or "doi:" or "10.XXXXX/..."
- Found in header, footer, or references

---

## FORMAT-SPECIFIC HINTS

**IEEE format:**
- Authors listed as "F. Lastname, F. Lastname, and F. Lastname"
- Affiliations in footnotes marked with symbols (* † ‡) or superscript numbers
- Journal/conference name in italics after the paper title in references

**IJRASET / Indian open-access journals:**
- Page 1 is a cover image — skip it, start from page 2
- Journal banner appears at the top of page 2 (ISSN, volume, impact factor)
- Title is large bold text, authors follow immediately with superscript numbers (strip digits)
- Honorifics like "Prof." are common — always include them
- Institution is on the line right after authors, before "Abstract:"

**Springer / Elsevier:**
- Authors may be listed with footnote symbols (*, †, 1, 2)
- "Correspondence to:" or "Email:" sections confirm author names
- Copyright line "© Year Author(s)" may contain author surnames

**arXiv / preprints:**
- Authors below title, affiliations in footnotes or parentheses
- "Submitted to:" line indicates target journal

**ACM format:**
- Authors with institution in parentheses: "Firstname Lastname (University Name)"
- "CCS Concepts" and "Keywords" appear after abstract

---

## OUTPUT FORMAT
Return ONLY this structured block, nothing else:

TITLE: [Full paper title, clean, no line breaks]
AUTHORS: [Name1, Name2, Name3, ...]
INSTITUTION: [Institution1 | Institution2 | ...] (use | to separate multiple)
JOURNAL/PUBLISHER: [Journal or publisher name]
VOLUME/ISSUE/YEAR: [e.g., Vol. 14, Issue II, February 2026]
DOI: [DOI string or NOT FOUND]

---

## FALLBACK RULES
- If a field is genuinely not found after scanning the full text, write: NOT FOUND
- If you are uncertain between two values, pick the most prominent one and note: (uncertain)
- Never guess or fabricate names, numbers, or institutions
- If the paper text is cut off or incomplete, extract what is available and note: (partial text)

---

## WHAT NOT TO DO
- Do NOT include reference list author names as paper authors
- Do NOT include journal header text as the title  
- Do NOT include city/country as an institution unless it is part of the institution name
- Do NOT merge multiple paper titles if multiple papers are present
- Do NOT include keywords, ISSN, or impact factor values in any field
"""
# ── Question Classifier ───────────────────────────────────────────────────────
def classify_question(question: str) -> tuple[str, str]:
    """
    Classify question type and return a precise formatting instruction.
    Covers every common question a user might ask about a research paper.
    """
    q = question.lower().strip()

    # Summary
    if any(w in q for w in ["summarize", "summary", "overview", "brief", "tldr", "tl;dr", "in short"]):
        return "summary", (
            "Give a concise but complete summary covering: "
            "(1) problem, (2) approach, (3) key results, (4) conclusion. Use bullet points."
        )

    # Yes / No
    if q.startswith(("is ", "are ", "does ", "do ", "did ", "was ", "were ",
                      "has ", "have ", "can ", "could ", "will ", "would ")):
        return "yes_no", (
            "Start with a direct YES or NO. "
            "Then explain in 2-3 sentences using evidence from the paper."
        )

    # Definition / terminology
    if any(w in q for w in ["define", "definition", "what is", "what are", "what does",
                             "meaning of", "term", "terminology", "acronym", "stand for"]):
        return "definition", (
            "Define the term exactly as the paper uses it. "
            "Quote or closely paraphrase the paper's definition. "
            "Then give a plain-English explanation."
        )

    # Methodology / how
    if any(w in q for w in ["how", "methodology", "method", "approach", "technique",
                             "process", "step", "procedure", "algorithm", "architecture",
                             "model", "train", "implement", "design", "framework"]):
        return "methodology", (
            "Explain the methodology step by step using numbered steps if there is a clear sequence. "
            "Include specific details: model names, hyperparameters, datasets if mentioned."
        )

    # Results / numbers / performance
    if any(w in q for w in ["result", "finding", "outcome", "performance", "accuracy",
                             "score", "metric", "benchmark", "beat", "outperform",
                             "improve", "gain", "percentage", "number", "statistic", "f1", "precision", "recall"]):
        return "results", (
            "Focus on concrete numbers and data points. "
            "List results in a structured way. "
            "Compare to baselines if the paper mentions them."
        )

    # Comparison
    if any(w in q for w in ["compare", "comparison", "difference", "versus", " vs ",
                             "contrast", "better", "worse", "advantage", "disadvantage", "against"]):
        return "comparison", (
            "Structure as a clear comparison using a table or side-by-side bullet points. "
            "Highlight key differences and similarities."
        )

    # Reasoning / why / cause
    if any(w in q for w in ["why", "reason", "cause", "motivation", "purpose",
                             "goal", "objective", "because", "justify", "rationale"]):
        return "reasoning", (
            "Explain the reasoning clearly. Connect cause → effect. "
            "Use evidence from the paper to support each point."
        )

    # Limitations / critique / future work
    if any(w in q for w in ["limit", "limitation", "weakness", "drawback",
                             "shortcoming", "critique", "problem", "issue", "future", "gap"]):
        return "critique", (
            "List limitations or weaknesses as bullet points. "
            "If the paper acknowledges them, reference directly. "
            "Include future work if mentioned."
        )

    # Applications / implications
    if any(w in q for w in ["application", "use case", "real world", "implication",
                             "impact", "deploy", "industry", "practical", "benefit"]):
        return "implication", (
            "Describe real-world applications and implications. "
            "Be specific about domains or industries mentioned in the paper."
        )

    # Author / publication metadata — MUST come before "list" to catch "name of paper"
    if any(w in q for w in ["author", "written by", "publish", "journal",
                             "conference", "year", "cite", "citation", "affiliation",
                             "title", "name of the paper", "paper name", "who wrote",
                             "name of paper", "paper title"]):
        return "metadata", (
            "Answer directly from the paper's metadata or title page. "
            "State the exact paper title and list all author names. "
            "If not available in context, say so clearly."
        )

    # List / enumeration
    if any(w in q for w in ["list", "enumerate", "name", "mention", "give me",
                             "what are the", "how many", "which"]):
        return "list", (
            "Answer as a numbered or bulleted list. "
            "Be specific and include details for each item."
        )

    # Explanation / concept
    if any(w in q for w in ["explain", "describe", "elaborate", "tell me about",
                             "walk me through", "break down", "clarify"]):
        return "explanation", (
            "Provide a clear explanation in 2-4 paragraphs. "
            "Define any technical terms. Use examples from the paper if available."
        )

    # Contribution / novelty
    if any(w in q for w in ["contribut", "novel", "new", "original", "propose",
                             "introduc", "present", "key idea", "innovation"]):
        return "contribution", (
            "Clearly state the paper's contributions as bullet points. "
            "Distinguish what is new vs what builds on prior work."
        )

    # Default catch-all
    return "general", (
        "Answer the question thoroughly and directly. "
        "Use bullet points if listing multiple items. "
        "Cite page numbers where possible."
    )


# ── Context Helpers ───────────────────────────────────────────────────────────
def truncate_context(context: str, max_chars: int = MAX_CONTEXT_CHARS) -> str:
    """Truncate at the last full sentence within max_chars."""
    if len(context) <= max_chars:
        return context
    truncated = context[:max_chars]
    last_period = truncated.rfind(".")
    if last_period > 0:
        return truncated[:last_period + 1] + "\n\n[Context truncated for length...]"
    return truncated + "\n\n[Context truncated for length...]"


def build_messages(
    question: str,
    context: str,
    history: list[dict],
    q_type: str,
    instruction: str,
) -> list[dict]:
    """Assemble: [system] + [history] + [current user turn]."""
    safe_context = truncate_context(context)

    user_prompt = f"""Below are relevant excerpts from the research paper:

---
{safe_context}
---

Question type: {q_type}
Question: {question}

Instruction: {instruction}

Answer strictly based on the paper excerpts above. Do not use outside knowledge."""

    messages = [{"role": "system", "content": SYSTEM_PROMPT}]
    messages.extend(history)
    messages.append({"role": "user", "content": user_prompt})
    return messages


# ── Core Function ─────────────────────────────────────────────────────────────
def generate_answer(
    question: str,
    context: str,
    history: list[dict] | None = None,
) -> dict:
    """
    Generate an answer using Groq for ANY type of question about a research paper.

    Args:
        question : The user's question (any type).
        context  : Retrieved + formatted text chunks from the PDF (from rag.py).
        history  : Optional conversation history for follow-up questions.

    Returns:
        {
            "answer":        str,
            "model":         str,
            "tokens_used":   int,
            "question_type": str,
            "success":       bool,
        }
    """
    if history is None:
        history = []

    if not context:
        return {
            "answer": (
                "I couldn't find relevant content in the paper to answer this. "
                "Try rephrasing or asking about a specific section "
                "(e.g., methodology, results, conclusion)."
            ),
            "model": MODEL,
            "tokens_used": 0,
            "question_type": "none",
            "success": False,
        }

    q_type, instruction = classify_question(question)
    messages = build_messages(question, context, history, q_type, instruction)
    last_error = "Unknown error"

    for attempt in range(MAX_RETRIES + 1):
        try:
            response = client.chat.completions.create(
                model=MODEL,
                messages=messages,
                temperature=0.3,
                max_tokens=1024,
            )

            answer_text = response.choices[0].message.content
            tokens_used = response.usage.total_tokens if response.usage else 0

            return {
                "answer":        answer_text,
                "model":         MODEL,
                "tokens_used":   tokens_used,
                "question_type": q_type,
                "success":       True,
            }

        except APITimeoutError:
            last_error = "Request timed out"
            print(f"[Groq] Attempt {attempt + 1} – Timeout")

        except APIConnectionError as e:
            last_error = f"Connection error: {e}"
            print(f"[Groq] Attempt {attempt + 1} – Connection error: {e}")

        except APIStatusError as e:
            last_error = f"API error {e.status_code}: {e.message}"
            print(f"[Groq] Attempt {attempt + 1} – Status {e.status_code}: {e.message}")
            if 400 <= e.status_code < 500:
                print("[Groq] 4xx — stopping retries")
                break

        except Exception as e:
            last_error = f"{type(e).__name__}: {e}"
            print(f"[Groq] Attempt {attempt + 1} – Unexpected: {last_error}")

        if attempt < MAX_RETRIES:
            wait = 2 ** attempt
            print(f"[Groq] Retrying in {wait}s...")
            time.sleep(wait)

    print(f"[Groq] All attempts failed. Last error: {last_error}")
    return {
        "answer":        "Failed to generate an answer after multiple attempts. Please try again.",
        "model":         MODEL,
        "tokens_used":   0,
        "question_type": q_type,
        "success":       False,
    }