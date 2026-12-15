"""Text from uploaded documents, with the structure search needs (§7.3 steps 4 and 6).

Each format becomes a list of sections: text under its nearest heading, and
for PDFs the page it is on. Nothing here runs a document's content; DOCX XML
is parsed with defusedxml, which refuses entity tricks.

OCR (§7.3 step 5) is not available: a scanned PDF has no text to extract and
fails with a message saying so.
"""

import io
import re
import unicodedata
import zipfile
from dataclasses import dataclass

import pypdf
from defusedxml import ElementTree
from defusedxml.common import DefusedXmlException


@dataclass(frozen=True)
class Section:
    text: str
    heading: str | None = None
    page: int | None = None


class ExtractionError(Exception):
    """The file's text could not be read. `str(error)` is shown to administrators."""


WORD = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
MARKDOWN_HEADING = re.compile(r"^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$")


def clean(text: str) -> str:
    """Normal form, no control characters, single spaces, paragraphs kept."""
    text = unicodedata.normalize("NFKC", text)
    text = "".join(ch for ch in text if ch in "\n\t" or unicodedata.category(ch)[0] != "C")
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


def _pdf(data: bytes) -> list[Section]:
    try:
        reader = pypdf.PdfReader(io.BytesIO(data))
        pages = [
            (number, page.extract_text() or "") for number, page in enumerate(reader.pages, start=1)
        ]
    except (pypdf.errors.PyPdfError, ValueError, KeyError, TypeError) as exc:
        raise ExtractionError(
            "This PDF could not be read. Try saving it again from the original application."
        ) from exc
    return [Section(text=clean(text), page=number) for number, text in pages if clean(text)]


def _docx(data: bytes) -> list[Section]:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            root = ElementTree.fromstring(archive.read("word/document.xml"))
    except (zipfile.BadZipFile, KeyError, ElementTree.ParseError, DefusedXmlException) as exc:
        raise ExtractionError("This Word document could not be read.") from exc
    sections: list[Section] = []
    heading: str | None = None
    body: list[str] = []

    def flush() -> None:
        if body:
            sections.append(Section(text=clean("\n".join(body)), heading=heading))
            body.clear()

    # Paragraphs in document order, table cells included.
    for paragraph in root.iter(f"{WORD}p"):
        text = "".join(node.text or "" for node in paragraph.iter(f"{WORD}t")).strip()
        if not text:
            continue
        style_node = paragraph.find(f"{WORD}pPr/{WORD}pStyle")
        style = style_node.get(f"{WORD}val", "") if style_node is not None else ""
        if style.lower().startswith(("heading", "title")):
            flush()
            heading = clean(text)
        else:
            body.append(text)
    flush()
    return [section for section in sections if section.text]


def _text(data: bytes, *, markdown: bool) -> list[Section]:
    text = data.removeprefix(b"\xef\xbb\xbf").decode("utf-8", errors="replace")
    if not markdown:
        return [Section(text=clean(text))] if clean(text) else []
    sections: list[Section] = []
    heading: str | None = None
    body: list[str] = []
    for line in text.splitlines():
        match = MARKDOWN_HEADING.match(line)
        if match:
            if clean("\n".join(body)):
                sections.append(Section(text=clean("\n".join(body)), heading=heading))
            body = []
            heading = clean(match.group(1))
        else:
            body.append(line)
    if clean("\n".join(body)):
        sections.append(Section(text=clean("\n".join(body)), heading=heading))
    return sections


def extract(filename: str, data: bytes) -> list[Section]:
    """The document's sections. Raises ExtractionError when nothing can be read."""
    name = filename.lower()
    if name.endswith(".pdf"):
        sections = _pdf(data)
    elif name.endswith(".docx"):
        sections = _docx(data)
    elif name.endswith(".md"):
        sections = _text(data, markdown=True)
    elif name.endswith(".txt"):
        sections = _text(data, markdown=False)
    else:
        raise ExtractionError("This file type can't be processed.")
    if not sections:
        raise ExtractionError(
            "No text could be found in this file."
            " If it is a scan, it needs OCR, which is not available yet."
        )
    return sections
