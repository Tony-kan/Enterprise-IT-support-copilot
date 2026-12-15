import pytest

from app.modules.ingestion.chunking import chunk
from app.modules.ingestion.extract import ExtractionError, Section, extract
from tests.files_support import WORD_NS, docx, pdf_with_text


def test_reads_pdf_text_page_by_page() -> None:
    sections = extract(
        "guide.pdf", pdf_with_text(["Install the VPN client", "Connect with your work account"])
    )

    assert [(s.page, s.text) for s in sections] == [
        (1, "Install the VPN client"),
        (2, "Connect with your work account"),
    ]


def test_a_pdf_without_text_fails_with_a_reason_about_ocr() -> None:
    with pytest.raises(ExtractionError, match="OCR"):
        extract("scan.pdf", pdf_with_text(["", ""]))


def test_a_broken_pdf_fails_with_a_reason() -> None:
    with pytest.raises(ExtractionError, match="could not be read"):
        extract("broken.pdf", b"%PDF-1.7 this is not really a pdf")


def test_reads_word_paragraphs_under_their_headings() -> None:
    data = docx(
        [
            ("Title", "VPN guide"),
            (None, "Read this first."),
            ("Heading1", "Installing"),
            (None, "Download the client."),
            (None, "Run the installer."),
            ("Heading1", "Connecting"),
            (None, "Sign in with your work account."),
        ]
    )

    sections = extract("guide.docx", data)

    assert [(s.heading, s.text) for s in sections] == [
        ("VPN guide", "Read this first."),
        ("Installing", "Download the client.\nRun the installer."),
        ("Connecting", "Sign in with your work account."),
    ]


def test_word_xml_with_entity_tricks_is_refused() -> None:
    bomb = (
        '<?xml version="1.0"?><!DOCTYPE w [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;">]>'
        f'<w:document xmlns:w="{WORD_NS}"><w:body>'
        "<w:p><w:r><w:t>&b;</w:t></w:r></w:p></w:body></w:document>"
    )

    with pytest.raises(ExtractionError):
        extract("guide.docx", docx(document_xml=bomb))


def test_reads_markdown_headings_and_plain_text() -> None:
    markdown = "# VPN guide\nIntro line.\n\n## Installing\nDownload it.\n"

    assert [(s.heading, s.text) for s in extract("guide.md", markdown.encode())] == [
        ("VPN guide", "Intro line."),
        ("Installing", "Download it."),
    ]
    assert extract("notes.txt", b"  Plain   text\x07 here ")[0].text == "Plain text here"


def test_chunks_stay_under_the_limit_keep_their_heading_and_overlap() -> None:
    sentences = " ".join(
        f"Sentence number {i} explains one more step of the setup." for i in range(60)
    )
    chunks = chunk(
        [Section(text=sentences, heading="Installing", page=3)], max_chars=400, overlap=80
    )

    assert len(chunks) > 3
    assert all(len(c.text) <= 400 for c in chunks)
    assert all(c.heading == "Installing" and c.page == 3 for c in chunks)
    # Each passage starts with the end of the one before it.
    assert chunks[1].text.split("\n")[0] in chunks[0].text


def test_a_passage_never_spans_two_headings() -> None:
    chunks = chunk([Section("Short one.", heading="A"), Section("Short two.", heading="B")])

    assert [(c.heading, c.text) for c in chunks] == [("A", "Short one."), ("B", "Short two.")]
