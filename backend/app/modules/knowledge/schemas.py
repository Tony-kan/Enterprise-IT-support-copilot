import uuid
from datetime import date, datetime

from pydantic import BaseModel, Field

from app.modules.identity.principal import Role
from app.modules.knowledge.models import DocumentStatus, ProcessingStatus, Visibility
from app.modules.knowledge.service import DocumentView, LibraryOptions, Named, VersionView


class NamedOut(BaseModel):
    id: uuid.UUID
    name: str

    @classmethod
    def of(cls, named: Named) -> "NamedOut":
        return cls(id=named.id, name=named.name)


class VersionOut(BaseModel):
    number: int
    filename: str
    content_type: str
    size_bytes: int
    sha256: str
    note: str | None
    uploaded_by: NamedOut
    uploaded_at: datetime
    # Processing for search (§7.3). `processing_error` says why it failed.
    processing_status: ProcessingStatus
    processing_error: str | None
    processed_at: datetime | None
    chunk_count: int | None
    # Search by meaning (docs/adr/0015): the model its passages were embedded
    # with, or null and `embedding_error` saying why it is found by keyword only.
    embedding_model: str | None
    embedding_error: str | None

    @classmethod
    def of(cls, version: VersionView) -> "VersionOut":
        return cls(
            number=version.number,
            filename=version.filename,
            content_type=version.content_type,
            size_bytes=version.size_bytes,
            sha256=version.sha256,
            note=version.note,
            uploaded_by=NamedOut.of(version.uploaded_by),
            uploaded_at=version.uploaded_at,
            processing_status=ProcessingStatus(version.processing_status),
            processing_error=version.processing_error,
            processed_at=version.processed_at,
            chunk_count=version.chunk_count,
            embedding_model=version.embedding_model,
            embedding_error=version.embedding_error,
        )


class DocumentOut(BaseModel):
    id: uuid.UUID
    title: str
    summary: str | None
    category: NamedOut | None
    owner: NamedOut
    visibility: Visibility
    departments: list[NamedOut]
    roles: list[Role]
    status: DocumentStatus
    last_reviewed_on: date | None
    next_review_on: date | None
    # The next review date has come: answers should warn it may be out of date (§18.7).
    review_due: bool
    current_version: VersionOut
    created_at: datetime
    updated_at: datetime

    @classmethod
    def of(cls, view: DocumentView, *, today: date) -> "DocumentOut":
        document = view.document
        return cls(
            id=document.id,
            title=document.title,
            summary=document.summary,
            category=NamedOut.of(view.category) if view.category else None,
            owner=NamedOut.of(view.owner),
            visibility=Visibility(document.visibility),
            departments=[NamedOut.of(d) for d in view.departments],
            roles=view.roles,
            status=DocumentStatus(document.status),
            last_reviewed_on=document.last_reviewed_on,
            next_review_on=document.next_review_on,
            review_due=document.next_review_on is not None and document.next_review_on <= today,
            current_version=VersionOut.of(view.current),
            created_at=document.created_at,
            updated_at=document.updated_at,
        )


class DocumentDetail(DocumentOut):
    versions: list[VersionOut]

    @classmethod
    def of(cls, view: DocumentView, *, today: date) -> "DocumentDetail":
        return cls(
            **DocumentOut.of(view, today=today).model_dump(),
            versions=[VersionOut.of(v) for v in view.versions],
        )


class DocumentList(BaseModel):
    items: list[DocumentOut]


class DocumentUpdate(BaseModel):
    """Send only what changes. Lists replace the whole audience list."""

    title: str | None = Field(default=None, max_length=200)
    summary: str | None = Field(default=None, max_length=1000)
    category_id: uuid.UUID | None = None
    owner_id: uuid.UUID | None = None
    visibility: Visibility | None = None
    department_ids: list[uuid.UUID] | None = None
    roles: list[Role] | None = None
    last_reviewed_on: date | None = None
    next_review_on: date | None = None


class LibraryOptionsOut(BaseModel):
    categories: list[NamedOut]
    departments: list[NamedOut]
    owners: list[NamedOut]
    roles: list[Role]

    @classmethod
    def of(cls, options: LibraryOptions) -> "LibraryOptionsOut":
        return cls(
            categories=[NamedOut.of(c) for c in options.categories],
            departments=[NamedOut.of(d) for d in options.departments],
            owners=[NamedOut.of(o) for o in options.owners],
            roles=list(Role),
        )
