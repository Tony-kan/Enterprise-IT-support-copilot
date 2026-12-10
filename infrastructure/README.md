# Infrastructure

Configuration for the local development data services. They are defined in
the root [docker-compose.yml](../docker-compose.yml); files in this folder are
mounted into those containers.

**Status:** services run, but no application code connects to them yet. The
backend gains its database and Redis settings with the first feature that uses
them.

## Services

| Service | Image | Host address | Purpose (planned) |
|---|---|---|---|
| `postgres` | `pgvector/pgvector:1.0.0-pg18` | `127.0.0.1:5434` | Application data, document chunks and embeddings |
| `redis` | `redis:8.8-alpine` | `127.0.0.1:6380` | Celery broker and caching |

Ports are bound to `127.0.0.1` only and can be changed in `.env`.

**Object storage is not included yet.** The specification names MinIO, but
MinIO no longer publishes its community image to Docker Hub, and quay.io now
requires a login. An S3-compatible replacement (for example SeaweedFS, RustFS
or Garage) will be chosen, with an ADR, when document ingestion needs it.

## Usage

From the repository root:

```bash
cp .env.example .env          # first time only
docker compose up -d          # start in the background
docker compose ps             # both services should be "healthy"
docker compose down           # stop, keeping data
docker compose down -v        # stop and delete all data
```

## Layout

```text
infrastructure/
└── postgres/
    └── init/           # SQL run once when the data volume is first created
        └── 01-extensions.sql   # enables pgvector
```

Init scripts run only on an empty volume. After changing one, recreate the
volume with `docker compose down -v`.
