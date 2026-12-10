-- Runs once, when the Postgres data volume is first created.
-- Schema changes belong in Alembic migrations; this only makes the pgvector
-- extension available in the development database from the start.
CREATE EXTENSION IF NOT EXISTS vector;
