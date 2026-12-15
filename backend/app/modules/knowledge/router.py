import uuid
from datetime import UTC, date, datetime
from typing import Annotated, Any
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, Form, Query, Request, Response, UploadFile, status

from app.core.config import Settings
from app.core.errors import Problem
from app.core.storage import ObjectStore, StorageUnavailableError
from app.db.session import SessionDep
from app.modules.identity.dependencies import CurrentUserDep, require_any_role
from app.modules.identity.principal import Role
from app.modules.identity.service import CurrentUser
from app.modules.ingestion.queue import ProcessingQueue, start_processing
from app.modules.ingestion.service import mark_queued
from app.modules.knowledge import service
from app.modules.knowledge.files import AcceptedFile, check_upload
from app.modules.knowledge.models import DocumentStatus, Visibility
from app.modules.knowledge.permissions import MANAGER_ROLES
from app.modules.knowledge.schemas import (
    DocumentDetail,
    DocumentList,
    DocumentOut,
    DocumentUpdate,
    LibraryOptionsOut,
)

router = APIRouter(prefix="/knowledge", tags=["knowledge"])

Manager = Annotated[CurrentUser, Depends(require_any_role(*MANAGER_ROLES))]

ERRORS: dict[int | str, dict[str, Any]] = {
    401: {"model": Problem, "description": "No valid access token"},
    403: {"model": Problem, "description": "Only IT administrators manage the library"},
    503: {"model": Problem, "description": "Document storage is not configured or unreachable"},
}
DOCUMENT_ERRORS: dict[int | str, dict[str, Any]] = {
    **ERRORS,
    404: {"model": Problem, "description": "No such document, or not one the caller may open"},
}
UPLOAD_ERRORS: dict[int | str, dict[str, Any]] = {
    **DOCUMENT_ERRORS,
    413: {"model": Problem, "description": "The file is larger than allowed"},
    422: {
        "model": Problem,
        "description": "The file or the fields were rejected; `detail` says why",
    },
}


def object_store(request: Request) -> ObjectStore:
    store: ObjectStore | None = request.app.state.object_store
    if store is None:
        raise StorageUnavailableError("Document storage is not configured on this server.")
    return store


StoreDep = Annotated[ObjectStore, Depends(object_store)]


def processing_queue(request: Request) -> ProcessingQueue | None:
    queue: ProcessingQueue | None = request.app.state.processing_queue
    return queue


QueueDep = Annotated[ProcessingQueue | None, Depends(processing_queue)]


async def accepted_upload(request: Request, file: UploadFile) -> AcceptedFile:
    settings: Settings = request.app.state.settings
    # One byte past the limit is enough to know a file is too large.
    data = await file.read(settings.upload_max_bytes + 1)
    return check_upload(file.filename, data, max_bytes=settings.upload_max_bytes)


def _now() -> datetime:
    return datetime.now(UTC)


def _today() -> date:
    return _now().date()


async def _detail(session: SessionDep, user: CurrentUser, document_id: uuid.UUID) -> DocumentDetail:
    return DocumentDetail.of(await service.get_document(session, user, document_id), today=_today())


@router.get("/documents", responses=ERRORS)
async def list_documents(
    user: Manager, session: SessionDep, status: DocumentStatus | None = DocumentStatus.ACTIVE
) -> DocumentList:
    """The library: active documents by default, `status=archived` for withdrawn ones."""
    views = await service.list_documents(session, user, status=status)
    return DocumentList(items=[DocumentOut.of(view, today=_today()) for view in views])


@router.post("/documents", status_code=status.HTTP_201_CREATED, responses=UPLOAD_ERRORS)
async def upload_document(
    request: Request,
    user: Manager,
    session: SessionDep,
    store: StoreDep,
    queue: QueueDep,
    file: Annotated[UploadFile, File(description="PDF, DOCX, TXT or MD")],
    title: Annotated[str | None, Form(max_length=200)] = None,
    summary: Annotated[str | None, Form(max_length=1000)] = None,
    category_id: Annotated[uuid.UUID | None, Form()] = None,
    owner_id: Annotated[uuid.UUID | None, Form(description="Defaults to the uploader")] = None,
    visibility: Annotated[Visibility, Form()] = Visibility.EVERYONE,
    department_ids: Annotated[list[uuid.UUID] | None, Form()] = None,
    roles: Annotated[list[Role] | None, Form()] = None,
    last_reviewed_on: Annotated[date | None, Form()] = None,
    next_review_on: Annotated[date | None, Form()] = None,
    note: Annotated[str | None, Form(max_length=500)] = None,
) -> DocumentDetail:
    """Add a document: its first version and who may read it."""
    upload = await accepted_upload(request, file)
    values = service.DocumentFields(
        fields=frozenset(
            {"title", "summary", "category_id", "owner_id", "visibility", "department_ids", "roles"}
        )
        | ({"owner_id"} if owner_id else set()),
        title=title,
        summary=summary,
        category_id=category_id,
        owner_id=owner_id,
        visibility=visibility,
        department_ids=department_ids or [],
        roles=roles or [],
        last_reviewed_on=last_reviewed_on,
        next_review_on=next_review_on,
    )
    document_id, version_id = await service.create_document(
        session, store, user, values, upload, note=note, now=_now()
    )
    await start_processing(session, queue, version_id, now=_now())
    return await _detail(session, user, document_id)


@router.get("/documents/{document_id}", responses=DOCUMENT_ERRORS)
async def read_document(
    document_id: uuid.UUID, user: Manager, session: SessionDep
) -> DocumentDetail:
    """One document with every version."""
    return await _detail(session, user, document_id)


@router.patch("/documents/{document_id}", responses=UPLOAD_ERRORS)
async def update_document(
    document_id: uuid.UUID, body: DocumentUpdate, user: Manager, session: SessionDep
) -> DocumentDetail:
    """Change metadata or who may read it. Send only what changes."""
    values = service.DocumentFields(fields=frozenset(body.model_fields_set), **body.model_dump())
    await service.update_document(session, user, document_id, values, now=_now())
    return await _detail(session, user, document_id)


@router.post(
    "/documents/{document_id}/versions",
    status_code=status.HTTP_201_CREATED,
    responses=UPLOAD_ERRORS,
)
async def upload_version(
    request: Request,
    document_id: uuid.UUID,
    user: Manager,
    session: SessionDep,
    store: StoreDep,
    queue: QueueDep,
    file: Annotated[UploadFile, File(description="PDF, DOCX, TXT or MD")],
    note: Annotated[str | None, Form(max_length=500)] = None,
) -> DocumentDetail:
    """Replace the document's file. Earlier versions are kept."""
    upload = await accepted_upload(request, file)
    version_id = await service.add_version(
        session, store, user, document_id, upload, note=note, now=_now()
    )
    await start_processing(session, queue, version_id, now=_now())
    return await _detail(session, user, document_id)


@router.post("/documents/{document_id}/reprocess", responses=DOCUMENT_ERRORS)
async def reprocess(
    document_id: uuid.UUID, user: Manager, session: SessionDep, queue: QueueDep
) -> DocumentDetail:
    """Process the current version again, e.g. after a failure (§4.2)."""
    version_id = await service.current_version_id(session, user, document_id)
    await mark_queued(session, version_id)
    await start_processing(session, queue, version_id, now=_now())
    return await _detail(session, user, document_id)


@router.post("/documents/{document_id}/archive", responses=DOCUMENT_ERRORS)
async def archive(document_id: uuid.UUID, user: Manager, session: SessionDep) -> DocumentDetail:
    """Withdraw a document: kept for the record, no longer readable or used for answers."""
    await service.set_status(session, user, document_id, DocumentStatus.ARCHIVED, now=_now())
    return await _detail(session, user, document_id)


@router.post("/documents/{document_id}/restore", responses=DOCUMENT_ERRORS)
async def restore(document_id: uuid.UUID, user: Manager, session: SessionDep) -> DocumentDetail:
    """Bring an archived document back."""
    await service.set_status(session, user, document_id, DocumentStatus.ACTIVE, now=_now())
    return await _detail(session, user, document_id)


@router.get(
    "/documents/{document_id}/file",
    response_class=Response,
    responses={
        **DOCUMENT_ERRORS,
        200: {"description": "The file", "content": {"application/octet-stream": {}}},
    },
)
async def download(
    document_id: uuid.UUID,
    user: CurrentUserDep,
    session: SessionDep,
    store: StoreDep,
    version: Annotated[int | None, Query(ge=1, description="IT administrators only")] = None,
) -> Response:
    """The document's file, for anyone allowed to read it; otherwise 404."""
    row, stored = await service.read_file(session, store, user, document_id, version=version)
    ascii_name = row.filename.encode("ascii", "replace").decode().replace('"', "'")
    # RFC 6266: a plain ASCII name for old clients, the exact name for the rest.
    disposition = f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(row.filename)}"
    return Response(
        content=stored.data,
        media_type=row.content_type,
        headers={
            "Content-Disposition": disposition,
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


@router.get("/options", responses=ERRORS)
async def options(user: Manager, session: SessionDep) -> LibraryOptionsOut:
    """Categories, departments, possible owners and roles for the library forms."""
    return LibraryOptionsOut.of(await service.library_options(session, user))
