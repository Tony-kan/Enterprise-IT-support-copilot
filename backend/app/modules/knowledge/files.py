"""Checks on uploaded documents before they are stored (PROJECT_OVERVIEW.md §7.3).

An upload is accepted only when its content matches its extension, so a
renamed executable is not stored as a "PDF". These checks keep obviously
unsafe or unreadable files out; they are not a virus scan.
"""

import io
import re
import unicodedata
import zipfile
from dataclasses import dataclass
from http import HTTPStatus
from pathlib import PurePosixPath, PureWindowsPath

from app.core.errors import AppError, UnprocessableError


class UploadRejectedError(UnprocessableError):
    code = "upload_rejected"


class UnsupportedFileError(UploadRejectedError):
    code = "unsupported_file_type"


class FileContentMismatchError(UploadRejectedError):
    code = "file_content_mismatch"


class UnsafeFileError(UploadRejectedError):
    code = "unsafe_file"


class FileTooLargeError(AppError):
    status_code = HTTPStatus.REQUEST_ENTITY_TOO_LARGE
    code = "file_too_large"


@dataclass(frozen=True)
class AcceptedFile:
    filename: str
    extension: str
    content_type: str
    data: bytes


# What may be uploaded. Each type is checked by its content, not its name.
CONTENT_TYPES = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
}

# Limits for DOCX, which is a zip archive: a small file can expand enormously.
DOCX_MAX_EXPANDED_BYTES = 200 * 1024 * 1024
DOCX_MAX_ENTRIES = 5000
DOCX_MAX_RATIO = 200

FILENAME_LENGTH = 200


def safe_filename(raw: str | None) -> str:
    """The name to keep: no folders, no control characters, a sensible length."""
    name = PureWindowsPath(PurePosixPath(raw or "").name).name
    name = "".join(
        ch for ch in unicodedata.normalize("NFC", name) if unicodedata.category(ch)[0] != "C"
    )
    name = re.sub(r"\s+", " ", name).strip().strip(".")
    if len(name) > FILENAME_LENGTH:
        stem, dot, ext = name.rpartition(".")
        name = f"{stem[: FILENAME_LENGTH - len(ext) - 1]}.{ext}" if dot else name[:FILENAME_LENGTH]
    return name or "document"


def _check_pdf(data: bytes) -> None:
    # The header may follow a little junk, but must come early.
    if b"%PDF-" not in data[:1024]:
        raise FileContentMismatchError("This file is named .pdf but is not a PDF.")
    if b"/Encrypt" in data:
        raise UnsafeFileError("Password-protected PDFs can't be used. Upload an unprotected copy.")


def _check_docx(data: bytes) -> None:
    try:
        archive = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile as exc:
        raise FileContentMismatchError(
            "This file is named .docx but is not a Word document."
        ) from exc
    with archive:
        entries = archive.infolist()
        names = {entry.filename for entry in entries}
        if "[Content_Types].xml" not in names or "word/document.xml" not in names:
            raise FileContentMismatchError("This file is named .docx but is not a Word document.")
        if any(entry.flag_bits & 0x1 for entry in entries):
            raise UnsafeFileError("Password-protected Word documents can't be used.")
        if any(name.lower().endswith("vbaproject.bin") for name in names):
            raise UnsafeFileError(
                "Word documents with macros can't be used. Save it as a plain .docx."
            )
        expanded = sum(entry.file_size for entry in entries)
        if len(entries) > DOCX_MAX_ENTRIES or expanded > DOCX_MAX_EXPANDED_BYTES:
            raise UnsafeFileError("This Word document expands to more than can be accepted.")
        if expanded > DOCX_MAX_RATIO * max(len(data), 1):
            raise UnsafeFileError("This Word document is compressed suspiciously far.")


def _check_text(data: bytes) -> None:
    if b"\x00" in data:
        raise FileContentMismatchError("This file is named as text but contains binary data.")
    try:
        data.removeprefix(b"\xef\xbb\xbf").decode("utf-8")
    except UnicodeDecodeError as exc:
        raise FileContentMismatchError("Text files must be UTF-8.") from exc


CHECKS = {".pdf": _check_pdf, ".docx": _check_docx, ".txt": _check_text, ".md": _check_text}


def check_upload(filename: str | None, data: bytes, *, max_bytes: int) -> AcceptedFile:
    """Accept an upload or explain, in words the uploader can act on, why not."""
    name = safe_filename(filename)
    extension = PurePosixPath(name).suffix.lower()
    if extension not in CONTENT_TYPES:
        allowed = ", ".join(sorted(ext.lstrip(".").upper() for ext in CONTENT_TYPES))
        raise UnsupportedFileError(f"Only {allowed} files can be uploaded.")
    if not data:
        raise UploadRejectedError("The file is empty.")
    if len(data) > max_bytes:
        raise FileTooLargeError(f"Files can be at most {max_bytes // (1024 * 1024)} MB.")
    CHECKS[extension](data)
    return AcceptedFile(
        filename=name, extension=extension, content_type=CONTENT_TYPES[extension], data=data
    )
