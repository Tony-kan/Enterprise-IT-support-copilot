"""Load an organisation's support teams, ticket categories and knowledge categories.

    python -m app.seed seed/crdg.json

They are organisation data, not product code (PROJECT_OVERVIEW.md §13), so a
deployment brings its own file. Loading is additive and idempotent: names not
yet present are added, and existing ones are left exactly as they are, so a
re-run never undoes what an administrator changed (docs/adr/0020). A team or
category an administrator renamed comes back under its old name if the file
still has it: once administration has started, change the file to match or
stop loading it. Nothing is deleted, because tickets may refer to it.
"""

import asyncio
import json
import sys
from pathlib import Path
from typing import Any

from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.db.session import create_engine, create_session_factory
from app.modules.knowledge.models import KnowledgeCategory
from app.modules.tickets.models import SupportTeam, TicketCategory


class CategorySeed(BaseModel):
    name: str = Field(min_length=1)
    default_team: str | None = None


class SeedFile(BaseModel):
    support_teams: list[str] = []
    ticket_categories: list[CategorySeed] = []
    knowledge_categories: list[str] = []


async def load(session: AsyncSession, data: SeedFile) -> dict[str, int]:
    for name in data.support_teams:
        await session.execute(
            insert(SupportTeam).values(name=name).on_conflict_do_nothing(index_elements=["name"])
        )
    rows = await session.execute(select(SupportTeam.name, SupportTeam.id))
    teams = {name: team_id for name, team_id in rows}
    for category in data.ticket_categories:
        if category.default_team is not None and category.default_team not in teams:
            raise ValueError(
                f"Category {category.name!r} names unknown team {category.default_team!r}"
            )
        team_id = teams.get(category.default_team) if category.default_team else None
        await session.execute(
            insert(TicketCategory)
            .values(name=category.name, default_team_id=team_id)
            .on_conflict_do_nothing(index_elements=["name"])
        )
    for name in data.knowledge_categories:
        await session.execute(
            insert(KnowledgeCategory)
            .values(name=name)
            .on_conflict_do_nothing(index_elements=["name"])
        )
    await session.commit()
    return {
        "support_teams": len(data.support_teams),
        "ticket_categories": len(data.ticket_categories),
        "knowledge_categories": len(data.knowledge_categories),
    }


async def main(data: SeedFile, source: Path) -> None:
    engine = create_engine(get_settings())
    try:
        async with create_session_factory(engine)() as session:
            counts = await load(session, data)
    finally:
        await engine.dispose()
    loaded = ", ".join(f"{count} {name.replace('_', ' ')}" for name, count in counts.items())
    print(f"Loaded from {source}: {loaded}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: python -m app.seed <file.json>")
    source = Path(sys.argv[1])
    raw: Any = json.loads(source.read_text(encoding="utf-8"))
    asyncio.run(main(SeedFile.model_validate(raw), source))
