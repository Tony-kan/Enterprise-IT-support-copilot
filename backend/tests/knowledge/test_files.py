import pytest

from app.modules.knowledge.files import (
    FileContentMismatchError,
    FileTooLargeError,
    UnsafeFileError,
    UnsupportedFileError,
    UploadRejectedError,
    check_upload,
    safe_filename,
)
from tests.files_support import PDF, docx

MAX = 1024 * 1024


def test_accepts_each_supported_type_by_its_content() -> None:
    assert check_upload("VPN guide.pdf", PDF, max_bytes=MAX).content_type == "application/pdf"
    assert check_upload("guide.DOCX", docx(), max_bytes=MAX).extension == ".docx"
    assert check_upload("notes.txt", "Café opens at 8".encode(), max_bytes=MAX).extension == ".txt"
    assert check_upload("runbook.md", b"\xef\xbb\xbf# Runbook\n", max_bytes=MAX).extension == ".md"


@pytest.mark.parametrize(
    "name", ["setup.exe", "script.js", "page.html", "macro.docm", "archive.zip", "noext"]
)
def test_refuses_types_that_are_not_supported(name: str) -> None:
    with pytest.raises(UnsupportedFileError):
        check_upload(name, b"anything", max_bytes=MAX)


def test_refuses_a_file_named_for_another_type() -> None:
    with pytest.raises(FileContentMismatchError):
        check_upload("guide.pdf", b"MZ\x90\x00 an executable", max_bytes=MAX)
    with pytest.raises(FileContentMismatchError):
        check_upload("guide.docx", PDF, max_bytes=MAX)
    with pytest.raises(FileContentMismatchError):
        check_upload("notes.txt", b"text\x00with a null byte", max_bytes=MAX)
    with pytest.raises(FileContentMismatchError):
        check_upload("notes.txt", "café".encode("latin-1"), max_bytes=MAX)


def test_a_zip_that_is_not_a_word_document_is_refused() -> None:
    with pytest.raises(FileContentMismatchError):
        check_upload("guide.docx", _zip_without_document(), max_bytes=MAX)


def _zip_without_document() -> bytes:
    import io
    import zipfile

    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("readme.txt", "hello")
    return buffer.getvalue()


def test_refuses_macros_and_encryption() -> None:
    with pytest.raises(UnsafeFileError, match="macros"):
        check_upload("guide.docx", docx(extra={"word/vbaProject.bin": b"\x00" * 10}), max_bytes=MAX)
    with pytest.raises(UnsafeFileError, match="Password-protected"):
        check_upload(
            "guide.pdf", PDF.replace(b"trailer <<", b"trailer << /Encrypt 5 0 R"), max_bytes=MAX
        )


def test_refuses_a_word_document_that_expands_too_far() -> None:
    # 50 MB of zeros compresses to a few kilobytes: a zip bomb in miniature.
    bomb = docx(extra={"word/media/padding.bin": b"\x00" * (50 * 1024 * 1024)})

    with pytest.raises(UnsafeFileError):
        check_upload("guide.docx", bomb, max_bytes=MAX)


def test_refuses_empty_and_oversized_files() -> None:
    with pytest.raises(UploadRejectedError, match="empty"):
        check_upload("empty.pdf", b"", max_bytes=MAX)
    with pytest.raises(FileTooLargeError):
        check_upload("big.txt", b"a" * (MAX + 1), max_bytes=MAX)


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("../../etc/passwd.pdf", "passwd.pdf"),
        ("C:\\Users\\kondwani\\VPN guide.pdf", "VPN guide.pdf"),
        ("bad\x00name\x07.pdf", "badname.pdf"),
        ("  spaced   out .pdf ", "spaced out .pdf"),
        ("", "document"),
        (None, "document"),
    ],
)
def test_file_names_lose_paths_and_control_characters(raw: str | None, expected: str) -> None:
    assert safe_filename(raw) == expected


def test_a_long_file_name_keeps_its_extension() -> None:
    name = safe_filename("x" * 300 + ".pdf")

    assert len(name) == 200
    assert name.endswith(".pdf")
