"""Evaluation runs kept for analytics (PROJECT_OVERVIEW.md §7.9, §15; docs/adr/0020).

The retrieval and answer evaluations run against a database of their own,
which they empty first. With `--record` they also write their summary here, in
the application's database, so administrators see how search and answers
measured without running anything (docs/adr/0022).
"""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import CheckConstraint, DateTime, Integer, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class EvaluationRun(Base):
    __tablename__ = "evaluation_runs"
    __table_args__ = (CheckConstraint("kind IN ('retrieval', 'answers')", name="known_kind"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    kind: Mapped[str] = mapped_column(Text)
    ran_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)
    # The model measured: the embedding model for retrieval, the chat model
    # for answers.
    model: Mapped[str] = mapped_column(Text)
    questions: Mapped[int] = mapped_column(Integer)
    # The cut-off of the @k metrics; retrieval only.
    k: Mapped[int | None] = mapped_column(Integer)
    # Retrieval: the summary of the search the application uses (hybrid, at
    # the configured floor): recall, precision, mrr, ndcg,
    # empty_when_nothing_to_find and leaked. Answers: the summary
    # evaluation/answers/metrics.py writes (generation, agent and web).
    metrics: Mapped[dict[str, Any]] = mapped_column(JSONB)
