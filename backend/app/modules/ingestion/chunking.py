"""Splitting sections into passages small enough to search and cite (§7.3 step 7).

A passage keeps its heading and page, never spans two headings, and breaks at
paragraph, then sentence, then word boundaries. Neighbouring passages share a
little text, so a sentence cut at a boundary can still be found.
"""

import re
from dataclasses import dataclass

from app.modules.ingestion.extract import Section

MAX_CHARS = 1200
OVERLAP_CHARS = 150

SENTENCE_END = re.compile(r"(?<=[.!?])\s+")


@dataclass(frozen=True)
class Chunk:
    text: str
    heading: str | None
    page: int | None


def _pieces(text: str, limit: int) -> list[str]:
    """Paragraphs and sentences no longer than `limit`, cutting words only as a last resort."""
    pieces: list[str] = []
    for paragraph in (p.strip() for p in text.split("\n")):
        if not paragraph:
            continue
        if len(paragraph) <= limit:
            pieces.append(paragraph)
            continue
        for sentence in SENTENCE_END.split(paragraph):
            while len(sentence) > limit:
                cut = sentence.rfind(" ", 0, limit)
                cut = cut if cut > limit // 2 else limit
                pieces.append(sentence[:cut].strip())
                sentence = sentence[cut:].strip()
            if sentence:
                pieces.append(sentence)
    return pieces


def _tail(text: str, size: int) -> str:
    """The last `size` characters of `text`, starting at a word."""
    if len(text) <= size:
        return text
    tail = text[-size:]
    space = tail.find(" ")
    return tail[space + 1 :] if space != -1 else tail


def chunk(
    sections: list[Section], *, max_chars: int = MAX_CHARS, overlap: int = OVERLAP_CHARS
) -> list[Chunk]:
    chunks: list[Chunk] = []
    for section in sections:
        current = ""
        for piece in _pieces(section.text, max_chars - overlap):
            candidate = f"{current}\n{piece}" if current else piece
            if len(candidate) <= max_chars:
                current = candidate
                continue
            chunks.append(Chunk(text=current, heading=section.heading, page=section.page))
            current = f"{_tail(current, overlap)}\n{piece}"
        if current:
            chunks.append(Chunk(text=current, heading=section.heading, page=section.page))
    return chunks
