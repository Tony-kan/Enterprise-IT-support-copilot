"""The fictional library both evaluations ask questions of (docs/evaluation.md).

The documents are `retrieval/corpus/*.md`; who may read each one is stated in
`retrieval/dataset.json`. Both evaluations load them through the production
pipeline (extraction, passages, embeddings) into a database of their own,
which they empty first.
"""

import hashlib
import json
import os
import sys
import uuid
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from alembic import command
from alembic.config import Config
from dotenv import dotenv_values
from sqlalchemy import text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.embeddings import Embedder
from app.core.storage import StoredObject, StoredObjectNotFoundError
from app.modules.identity.models import Department, User
from app.modules.identity.principal import Role
from app.modules.identity.service import CurrentUser, DepartmentRef
from app.modules.ingestion.service import process_version
from app.modules.knowledge.models import (
    Document,
    DocumentDepartment,
    DocumentRole,
    DocumentStatus,
    DocumentVersion,
    ProcessingStatus,
    Visibility,
)

HERE = Path(__file__).parent
BACKEND = HERE.parent
CORPUS = HERE / "retrieval" / "corpus"
# Who may read each document, stated once for both evaluations.
LIBRARY = HERE / "retrieval" / "dataset.json"
CACHE = HERE / "retrieval" / ".cache" / "embeddings.json"


@dataclass(frozen=True)
class Persona:
    department: str
    roles: tuple[str, ...]


@dataclass(frozen=True)
class CorpusDocument:
    key: str
    title: str
    departments: tuple[str, ...] = ()
    roles: tuple[str, ...] = ()

    @property
    def for_everyone(self) -> bool:
        return not self.departments and not self.roles

    def readable_by(self, persona: Persona) -> bool:
        # The dataset's own statement of the rule, to catch the application breaking it.
        return (
            self.for_everyone
            or persona.department in self.departments
            or bool(set(persona.roles) & set(self.roles))
        )


def load_library(path: Path = LIBRARY) -> dict[str, CorpusDocument]:
    raw = json.loads(path.read_text())
    return {
        d["key"]: CorpusDocument(
            d["key"], d["title"], tuple(d.get("departments", ())), tuple(d.get("roles", ()))
        )
        for d in raw["documents"]
    }


# ---- Embeddings, cached ---------------------------------------------------------------


class CachingEmbedder:
    """The configured embedder, remembering every vector it has been given."""

    def __init__(self, inner: Embedder, path: Path = CACHE) -> None:
        self._inner = inner
        self._path = path
        self.model_id = inner.model_id
        self.min_similarity: float | None = inner.min_similarity
        self._cache: dict[str, list[float]] = json.loads(path.read_text()) if path.exists() else {}
        self.calls = 0

    def _key(self, kind: str, text: str) -> str:
        return hashlib.sha256(f"{self.model_id}\0{kind}\0{text}".encode()).hexdigest()

    async def embed_passages(self, texts: list[str]) -> list[list[float]]:
        missing = [t for t in texts if self._key("passage", t) not in self._cache]
        if missing:
            self.calls += 1
            for t, vector in zip(missing, await self._inner.embed_passages(missing), strict=True):
                self._cache[self._key("passage", t)] = vector
        return [self._cache[self._key("passage", t)] for t in texts]

    async def embed_query(self, text: str) -> list[float]:
        key = self._key("query", text)
        if key not in self._cache:
            self.calls += 1
            self._cache[key] = await self._inner.embed_query(text)
        return self._cache[key]

    def save(self) -> None:
        self._path.parent.mkdir(exist_ok=True)
        self._path.write_text(json.dumps(self._cache))


class CorpusStore:
    """The corpus files, served the way document storage would serve them."""

    def __init__(self) -> None:
        self.files: dict[str, bytes] = {}

    async def put(self, key: str, data: bytes, content_type: str) -> None:
        self.files[key] = data

    async def get(self, key: str) -> StoredObject:
        if key not in self.files:
            raise StoredObjectNotFoundError
        return StoredObject(data=self.files[key], content_type="text/markdown")

    async def delete(self, key: str) -> None:
        self.files.pop(key, None)


# ---- The evaluation database ------------------------------------------------------------


def eval_database_url() -> str:
    # The environment first, then backend/.env, like the app's own settings.
    url = os.environ.get("EVAL_DATABASE_URL") or dotenv_values(BACKEND / ".env").get(
        "EVAL_DATABASE_URL"
    )
    if not url:
        sys.exit(
            "Set EVAL_DATABASE_URL, in backend/.env or the environment, to a database for"
            " evaluation only (it is emptied). See docs/evaluation.md."
        )
    # The database is emptied: refuse one that does not say it is for this.
    if "eval" not in (make_url(url).database or ""):
        sys.exit("EVAL_DATABASE_URL must name a database with 'eval' in its name.")
    return url


def migrate(url: str) -> None:
    config = Config(toml_file=str(BACKEND / "pyproject.toml"), ini_section="alembic")
    config.set_main_option("sqlalchemy.url", url)
    try:
        command.upgrade(config, "head")
    except OperationalError as exc:
        name = make_url(url).database
        sys.exit(
            f"Could not open the evaluation database {name!r}: {exc.orig}\n"
            "Create it once with:\n"
            f'  docker compose exec postgres psql -U copilot -d copilot -c "CREATE DATABASE {name}"'
        )


async def load_corpus(
    session: AsyncSession,
    documents: dict[str, CorpusDocument],
    department_names: Iterable[str],
    embedder: Embedder,
) -> dict[uuid.UUID, str]:
    """Empty the database and load every document through processing.

    Returns document id -> corpus key. Departments are created for
    `department_names` and for every department a document is restricted to.
    """
    await session.execute(text("TRUNCATE documents, users, departments, audit_events CASCADE"))
    now = datetime.now(UTC)
    names = set(department_names) | {name for d in documents.values() for name in d.departments}
    departments = {name: Department(name=name) for name in sorted(names)}
    session.add_all(departments.values())
    owner = User(
        issuer="evaluation",
        subject="library-owner",
        username="library-owner",
        display_name="Library owner",
        created_at=now,
        updated_at=now,
        last_seen_at=now,
    )
    session.add(owner)
    await session.flush()

    store = CorpusStore()
    keys: dict[uuid.UUID, str] = {}
    versions: list[uuid.UUID] = []
    for doc in documents.values():
        data = (CORPUS / f"{doc.key}.md").read_bytes()
        storage_key = f"evaluation/{doc.key}"
        await store.put(storage_key, data, "text/markdown")
        document = Document(
            title=doc.title,
            owner_id=owner.id,
            visibility=Visibility.EVERYONE.value
            if doc.for_everyone
            else Visibility.RESTRICTED.value,
            status=DocumentStatus.ACTIVE.value,
            current_version=1,
            created_by_id=owner.id,
            created_at=now,
            updated_at=now,
        )
        session.add(document)
        await session.flush()
        session.add_all(
            DocumentDepartment(document_id=document.id, department_id=departments[name].id)
            for name in doc.departments
        )
        session.add_all(DocumentRole(document_id=document.id, role=role) for role in doc.roles)
        version = DocumentVersion(
            document_id=document.id,
            number=1,
            storage_key=storage_key,
            filename=f"{doc.key}.md",
            content_type="text/markdown",
            size_bytes=len(data),
            sha256=hashlib.sha256(data).hexdigest(),
            uploaded_by_id=owner.id,
            uploaded_at=now,
        )
        session.add(version)
        await session.flush()
        keys[document.id] = doc.key
        versions.append(version.id)
    await session.commit()

    for version_id in versions:
        await process_version(session, store, embedder, version_id, now=now)
        loaded = await session.get(DocumentVersion, version_id)
        if loaded is None:
            sys.exit(f"Version {version_id} disappeared while loading")
        if loaded.processing_status != ProcessingStatus.READY.value:
            sys.exit(f"{loaded.filename} failed processing: {loaded.processing_error}")
        if loaded.embedding_model is None:
            sys.exit(f"{loaded.filename} was not embedded: {loaded.embedding_error}")
    return keys


def viewer(
    name: str,
    persona: Persona,
    departments: dict[str, uuid.UUID],
    *,
    user_id: uuid.UUID | None = None,
    display_name: str | None = None,
) -> CurrentUser:
    return CurrentUser(
        id=user_id or uuid.uuid4(),
        username=name,
        display_name=display_name or name,
        email=None,
        department=DepartmentRef(departments[persona.department], persona.department),
        roles=frozenset(Role(role) for role in persona.roles),
    )
