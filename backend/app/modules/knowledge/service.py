"""Knowledge library rules (PROJECT_OVERVIEW.md §4.2, §7.2).

IT administrators manage documents: upload, describe, set who may read them,
replace them with new versions, and archive them. Anyone may download a
document they are allowed to read (permissions.py); to everyone else it does
not exist. Every change is written to the audit log with what changed, and
permission changes record the audience before and after.
"""

import hashlib
import logging
import uuid
from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.audit import AuditAction, record_audit_event
from app.core.errors import ForbiddenError, NotFoundError, UnprocessableError
from app.core.storage import ObjectStore, StoredObject
from app.modules.identity.models import Department, User, UserRole
from app.modules.identity.principal import Role
from app.modules.identity.service import CurrentUser
from app.modules.knowledge.files import AcceptedFile
from app.modules.knowledge.models import (
    Document,
    DocumentDepartment,
    DocumentRole,
    DocumentStatus,
    DocumentVersion,
    KnowledgeCategory,
    Visibility,
)
from app.modules.knowledge.permissions import is_manager, readable_by

logger = logging.getLogger(__name__)

# Document owners look after IT documentation, so they hold an IT role.
OWNER_ROLES = (Role.IT_TECHNICIAN, Role.IT_ADMINISTRATOR)


class DocumentNotFoundError(NotFoundError):
    code = "document_not_found"

    def __init__(self) -> None:
        super().__init__("There is no such document, or it is not one you can open.")


class InvalidDocumentError(UnprocessableError):
    code = "invalid_document"


@dataclass(frozen=True)
class Named:
    id: uuid.UUID
    name: str


@dataclass(frozen=True)
class VersionView:
    id: uuid.UUID
    number: int
    filename: str
    content_type: str
    size_bytes: int
    sha256: str
    note: str | None
    uploaded_by: Named
    uploaded_at: datetime
    processing_status: str
    processing_error: str | None
    processed_at: datetime | None
    chunk_count: int | None
    embedding_model: str | None
    embedding_error: str | None


@dataclass(frozen=True)
class DocumentView:
    document: Document
    category: Named | None
    owner: Named
    departments: list[Named]
    roles: list[Role]
    current: VersionView
    versions: list[VersionView] = field(default_factory=list)


@dataclass(frozen=True)
class DocumentFields:
    """Metadata and audience. On update, only the names in `fields` were sent."""

    fields: frozenset[str]
    title: str | None = None
    summary: str | None = None
    category_id: uuid.UUID | None = None
    owner_id: uuid.UUID | None = None
    visibility: Visibility | None = None
    department_ids: list[uuid.UUID] | None = None
    roles: list[Role] | None = None
    last_reviewed_on: date | None = None
    next_review_on: date | None = None


def _require_manager(user: CurrentUser) -> None:
    if not is_manager(user):
        raise ForbiddenError()


def _storage_key(document_id: uuid.UUID, number: int) -> str:
    # Random per upload, so a key never reveals or reuses a file name.
    return f"documents/{document_id}/v{number}/{uuid.uuid4()}"


# ---- Reading ----------------------------------------------------------------


async def _versions(
    session: AsyncSession, document_ids: list[uuid.UUID]
) -> dict[uuid.UUID, list[VersionView]]:
    rows = await session.execute(
        select(DocumentVersion, User.id, User.display_name)
        .join(User, User.id == DocumentVersion.uploaded_by_id)
        .where(DocumentVersion.document_id.in_(document_ids))
        .order_by(DocumentVersion.document_id, DocumentVersion.number.desc())
    )
    versions: dict[uuid.UUID, list[VersionView]] = {}
    for version, user_id, user_name in rows:
        versions.setdefault(version.document_id, []).append(
            VersionView(
                id=version.id,
                number=version.number,
                filename=version.filename,
                content_type=version.content_type,
                size_bytes=version.size_bytes,
                sha256=version.sha256,
                note=version.note,
                uploaded_by=Named(user_id, user_name),
                uploaded_at=version.uploaded_at,
                processing_status=version.processing_status,
                processing_error=version.processing_error,
                processed_at=version.processed_at,
                chunk_count=version.chunk_count,
                embedding_model=version.embedding_model,
                embedding_error=version.embedding_error,
            )
        )
    return versions


async def _views(session: AsyncSession, documents: list[Document]) -> list[DocumentView]:
    if not documents:
        return []
    ids = [document.id for document in documents]
    categories = dict(
        (row[0], Named(row[0], row[1]))
        for row in await session.execute(select(KnowledgeCategory.id, KnowledgeCategory.name))
    )
    owners = {
        row[0]: Named(row[0], row[1])
        for row in await session.execute(
            select(User.id, User.display_name).where(User.id.in_({d.owner_id for d in documents}))
        )
    }
    departments: dict[uuid.UUID, list[Named]] = {}
    for doc_id, dep_id, dep_name in await session.execute(
        select(DocumentDepartment.document_id, Department.id, Department.name)
        .join(Department, Department.id == DocumentDepartment.department_id)
        .where(DocumentDepartment.document_id.in_(ids))
        .order_by(Department.name)
    ):
        departments.setdefault(doc_id, []).append(Named(dep_id, dep_name))
    roles: dict[uuid.UUID, list[Role]] = {}
    for doc_id, role in await session.execute(
        select(DocumentRole.document_id, DocumentRole.role)
        .where(DocumentRole.document_id.in_(ids))
        .order_by(DocumentRole.role)
    ):
        roles.setdefault(doc_id, []).append(Role(role))
    versions = await _versions(session, ids)
    return [
        DocumentView(
            document=document,
            category=categories.get(document.category_id) if document.category_id else None,
            owner=owners[document.owner_id],
            departments=departments.get(document.id, []),
            roles=roles.get(document.id, []),
            current=next(v for v in versions[document.id] if v.number == document.current_version),
            versions=versions[document.id],
        )
        for document in documents
    ]


async def list_documents(
    session: AsyncSession, viewer: CurrentUser, *, status: DocumentStatus | None
) -> list[DocumentView]:
    """The library, for IT administrators. Most recently changed first."""
    _require_manager(viewer)
    query = select(Document).order_by(Document.updated_at.desc())
    if status is not None:
        query = query.where(Document.status == status.value)
    return await _views(session, list(await session.scalars(query)))


async def _load(session: AsyncSession, document_id: uuid.UUID, *, lock: bool = False) -> Document:
    query = select(Document).where(Document.id == document_id)
    document = await session.scalar(query.with_for_update() if lock else query)
    if document is None:
        raise DocumentNotFoundError()
    return document


async def get_document(
    session: AsyncSession, viewer: CurrentUser, document_id: uuid.UUID
) -> DocumentView:
    _require_manager(viewer)
    [view] = await _views(session, [await _load(session, document_id)])
    return view


async def read_file(
    session: AsyncSession,
    store: ObjectStore,
    viewer: CurrentUser,
    document_id: uuid.UUID,
    *,
    version: int | None,
) -> tuple[DocumentVersion, StoredObject]:
    """A document's file, for anyone allowed to read it.

    IT administrators may open any version of any document. Everyone else gets
    the current version of an active document they may read; anything else is
    reported as not found, so restricted documents are not disclosed.
    """
    manager = is_manager(viewer)
    if version is not None and not manager:
        raise DocumentNotFoundError()
    query = select(Document).where(Document.id == document_id)
    if not manager:
        query = query.where(readable_by(viewer))
    document = await session.scalar(query)
    if document is None:
        raise DocumentNotFoundError()
    row = await session.scalar(
        select(DocumentVersion).where(
            DocumentVersion.document_id == document.id,
            DocumentVersion.number == (version or document.current_version),
        )
    )
    if row is None:
        raise DocumentNotFoundError()
    return row, await store.get(row.storage_key)


# ---- Writing ----------------------------------------------------------------


async def _check_references(session: AsyncSession, values: DocumentFields) -> None:
    if "category_id" in values.fields and values.category_id is not None:
        if await session.get(KnowledgeCategory, values.category_id) is None:
            raise InvalidDocumentError("That category does not exist.")
    if "owner_id" in values.fields and values.owner_id is not None:
        owner = await session.scalar(
            select(User.id)
            .join(UserRole, UserRole.user_id == User.id)
            .where(User.id == values.owner_id, UserRole.role.in_([r.value for r in OWNER_ROLES]))
            .limit(1)
        )
        if owner is None:
            raise InvalidDocumentError(
                "A document's owner must be IT staff who have signed in at least once."
            )
    if "department_ids" in values.fields and values.department_ids:
        found = set(
            await session.scalars(
                select(Department.id).where(Department.id.in_(values.department_ids))
            )
        )
        if found != set(values.department_ids):
            raise InvalidDocumentError("One of the departments does not exist.")


def _check_dates(last: date | None, upcoming: date | None) -> None:
    if last is not None and upcoming is not None and upcoming < last:
        raise InvalidDocumentError("The next review can't be before the last one.")


async def _audience(session: AsyncSession, document_id: uuid.UUID) -> dict[str, Any]:
    document = await _load(session, document_id)
    departments = sorted(
        await session.scalars(
            select(Department.name)
            .join(DocumentDepartment, DocumentDepartment.department_id == Department.id)
            .where(DocumentDepartment.document_id == document_id)
        )
    )
    roles = sorted(
        await session.scalars(
            select(DocumentRole.role).where(DocumentRole.document_id == document_id)
        )
    )
    return {"visibility": document.visibility, "departments": departments, "roles": roles}


async def _set_audience(
    session: AsyncSession,
    document_id: uuid.UUID,
    department_ids: list[uuid.UUID],
    roles: list[Role],
) -> None:
    await session.execute(
        delete(DocumentDepartment).where(DocumentDepartment.document_id == document_id)
    )
    await session.execute(delete(DocumentRole).where(DocumentRole.document_id == document_id))
    session.add_all(
        DocumentDepartment(document_id=document_id, department_id=d) for d in set(department_ids)
    )
    session.add_all(DocumentRole(document_id=document_id, role=r.value) for r in set(roles))


def _version(
    document_id: uuid.UUID,
    number: int,
    file: AcceptedFile,
    note: str | None,
    viewer: CurrentUser,
    now: datetime,
) -> DocumentVersion:
    return DocumentVersion(
        document_id=document_id,
        number=number,
        storage_key=_storage_key(document_id, number),
        filename=file.filename,
        content_type=file.content_type,
        size_bytes=len(file.data),
        sha256=hashlib.sha256(file.data).hexdigest(),
        note=note,
        uploaded_by_id=viewer.id,
        uploaded_at=now,
    )


async def _store_then_commit(
    session: AsyncSession, store: ObjectStore, version: DocumentVersion, data: bytes
) -> None:
    """Store the file, then commit the records. A failed commit removes the file."""
    await store.put(version.storage_key, data, version.content_type)
    try:
        await session.commit()
    except Exception:
        await session.rollback()
        try:
            await store.delete(version.storage_key)
        except Exception:  # the original error matters more
            logger.exception("Could not remove orphaned file %s", version.storage_key)
        raise


async def create_document(
    session: AsyncSession,
    store: ObjectStore,
    viewer: CurrentUser,
    values: DocumentFields,
    file: AcceptedFile,
    *,
    note: str | None,
    now: datetime,
) -> tuple[uuid.UUID, uuid.UUID]:
    """Store a new document. Returns its id and its first version's id."""
    _require_manager(viewer)
    await _check_references(session, values)
    _check_dates(values.last_reviewed_on, values.next_review_on)
    document = Document(
        id=uuid.uuid4(),
        title=(values.title or "").strip() or file.filename,
        summary=(values.summary or "").strip() or None,
        category_id=values.category_id,
        owner_id=values.owner_id or viewer.id,
        visibility=(values.visibility or Visibility.EVERYONE).value,
        status=DocumentStatus.ACTIVE.value,
        last_reviewed_on=values.last_reviewed_on,
        next_review_on=values.next_review_on,
        current_version=1,
        created_by_id=viewer.id,
        created_at=now,
        updated_at=now,
    )
    if "owner_id" not in values.fields or values.owner_id is None:
        # The uploader owns it by default, so they must be able to own documents.
        await _check_references(
            session, DocumentFields(fields=frozenset({"owner_id"}), owner_id=viewer.id)
        )
    session.add(document)
    await session.flush()
    await _set_audience(session, document.id, values.department_ids or [], values.roles or [])
    version = _version(document.id, 1, file, note, viewer, now)
    session.add(version)
    await session.flush()
    record_audit_event(
        session,
        action=AuditAction.DOCUMENT_CREATED,
        actor_user_id=viewer.id,
        occurred_at=now,
        target_type="document",
        target_id=str(document.id),
        details={
            "title": document.title,
            "filename": file.filename,
            "sha256": version.sha256,
            "audience": await _audience(session, document.id),
        },
    )
    await _store_then_commit(session, store, version, file.data)
    return document.id, version.id


async def update_document(
    session: AsyncSession,
    viewer: CurrentUser,
    document_id: uuid.UUID,
    values: DocumentFields,
    *,
    now: datetime,
) -> None:
    """Change metadata and audience. The audit records the audience before and after."""
    _require_manager(viewer)
    document = await _load(session, document_id, lock=True)
    await _check_references(session, values)
    before = await _audience(session, document_id)
    changed: list[str] = []

    def assign(name: str, value: Any) -> None:
        if getattr(document, name) != value:
            setattr(document, name, value)
            changed.append(name)

    if "title" in values.fields:
        title = (values.title or "").strip()
        if not title:
            raise InvalidDocumentError("A document needs a title.")
        assign("title", title)
    if "summary" in values.fields:
        assign("summary", (values.summary or "").strip() or None)
    if "category_id" in values.fields:
        assign("category_id", values.category_id)
    if "owner_id" in values.fields:
        if values.owner_id is None:
            raise InvalidDocumentError("A document needs an owner.")
        assign("owner_id", values.owner_id)
    if "last_reviewed_on" in values.fields:
        assign("last_reviewed_on", values.last_reviewed_on)
    if "next_review_on" in values.fields:
        assign("next_review_on", values.next_review_on)
    _check_dates(document.last_reviewed_on, document.next_review_on)

    if "visibility" in values.fields and values.visibility is not None:
        document.visibility = values.visibility.value
    if "department_ids" in values.fields or "roles" in values.fields:
        current_departments = set(
            await session.scalars(
                select(DocumentDepartment.department_id).where(
                    DocumentDepartment.document_id == document_id
                )
            )
        )
        current_roles = [
            Role(r)
            for r in await session.scalars(
                select(DocumentRole.role).where(DocumentRole.document_id == document_id)
            )
        ]
        await _set_audience(
            session,
            document_id,
            values.department_ids
            if values.department_ids is not None
            else list(current_departments),
            values.roles if values.roles is not None else current_roles,
        )
    await session.flush()
    after = await _audience(session, document_id)
    details: dict[str, Any] = {"changed": changed}
    if after != before:
        details["audience"] = {"from": before, "to": after}
    if not changed and after == before:
        await session.rollback()
        return
    document.updated_at = now
    record_audit_event(
        session,
        action=AuditAction.DOCUMENT_UPDATED,
        actor_user_id=viewer.id,
        occurred_at=now,
        target_type="document",
        target_id=str(document_id),
        details=details,
    )
    await session.commit()


async def add_version(
    session: AsyncSession,
    store: ObjectStore,
    viewer: CurrentUser,
    document_id: uuid.UUID,
    file: AcceptedFile,
    *,
    note: str | None,
    now: datetime,
) -> uuid.UUID:
    """Replace a document's file; earlier versions are kept. Returns the new version's id."""
    _require_manager(viewer)
    document = await _load(session, document_id, lock=True)
    number = document.current_version + 1
    version = _version(document.id, number, file, note, viewer, now)
    session.add(version)
    document.current_version = number
    document.updated_at = now
    record_audit_event(
        session,
        action=AuditAction.DOCUMENT_VERSION_ADDED,
        actor_user_id=viewer.id,
        occurred_at=now,
        target_type="document",
        target_id=str(document_id),
        details={"version": number, "filename": file.filename, "sha256": version.sha256},
    )
    await session.flush()
    await _store_then_commit(session, store, version, file.data)
    return version.id


async def set_status(
    session: AsyncSession,
    viewer: CurrentUser,
    document_id: uuid.UUID,
    status: DocumentStatus,
    *,
    now: datetime,
) -> None:
    """Archive a document (it stops being readable) or restore it."""
    _require_manager(viewer)
    document = await _load(session, document_id, lock=True)
    if document.status == status.value:
        return
    document.status = status.value
    document.updated_at = now
    record_audit_event(
        session,
        action=AuditAction.DOCUMENT_ARCHIVED
        if status == DocumentStatus.ARCHIVED
        else AuditAction.DOCUMENT_RESTORED,
        actor_user_id=viewer.id,
        occurred_at=now,
        target_type="document",
        target_id=str(document_id),
        details={"title": document.title},
    )
    await session.commit()


async def current_version_id(
    session: AsyncSession, viewer: CurrentUser, document_id: uuid.UUID
) -> uuid.UUID:
    """The version answers come from, for reprocessing."""
    _require_manager(viewer)
    document = await _load(session, document_id)
    version_id = await session.scalar(
        select(DocumentVersion.id).where(
            DocumentVersion.document_id == document_id,
            DocumentVersion.number == document.current_version,
        )
    )
    if version_id is None:
        raise DocumentNotFoundError()
    return version_id


# ---- Options ----------------------------------------------------------------


@dataclass(frozen=True)
class LibraryOptions:
    categories: list[Named]
    departments: list[Named]
    owners: list[Named]


async def library_options(session: AsyncSession, viewer: CurrentUser) -> LibraryOptions:
    """Categories, departments and possible owners. Departments and owners
    appear once someone from them has signed in (ADR 0011)."""
    _require_manager(viewer)
    categories = await session.execute(
        select(KnowledgeCategory.id, KnowledgeCategory.name).order_by(KnowledgeCategory.name)
    )
    departments = await session.execute(
        select(Department.id, Department.name).order_by(Department.name)
    )
    owners = await session.execute(
        select(User.id, User.display_name)
        .where(
            User.id.in_(
                select(UserRole.user_id).where(UserRole.role.in_([r.value for r in OWNER_ROLES]))
            )
        )
        .order_by(User.display_name)
    )
    return LibraryOptions(
        categories=[Named(i, n) for i, n in categories],
        departments=[Named(i, n) for i, n in departments],
        owners=[Named(i, n) for i, n in owners],
    )
