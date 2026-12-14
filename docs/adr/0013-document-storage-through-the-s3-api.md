# 0013. Document storage through the S3 API, SeaweedFS locally

- **Status:** Accepted
- **Date:** 2026-12-14

## Context

The knowledge library (PROJECT_OVERVIEW.md §4.2, §7.2, §7.3) stores the
original documents people upload: PDF, Word and text files. The ingestion
pipeline (§7.3) starts from them, so they must be kept as uploaded.

§12 proposed MinIO. MinIO no longer publishes its community image publicly
(infrastructure/README.md), so local development needed another
S3-compatible server. A deployment may already have object storage: AWS S3,
Cloudflare R2, Ceph, or an on-premises appliance.

## Decision

- **The backend stores files through the S3 API** and nothing else, behind
  a small `ObjectStore` interface (`backend/app/core/storage.py`: put, get,
  delete).
  - The client is boto3, run in a worker thread because it is synchronous.
  - Path-style URLs are used, since every S3-compatible service accepts them.
- **Locally, SeaweedFS** (Apache-2.0, image `chrislusf/seaweedfs`) runs in
  `docker-compose.yml`.
  - Its S3 credentials come from the root `.env` and are written to its
    config file when the container starts.
  - The backend creates the bucket on first use only when
    `S3_CREATE_BUCKET=true`, which is meant for local development.
- **Configuration:** `S3_ENDPOINT_URL`, `S3_REGION`, `S3_BUCKET`,
  `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`. Without `S3_BUCKET`, document
  storage is off, and the knowledge routes answer 503 `storage_unavailable`
  rather than failing in a less obvious way.
- **Object keys** are `documents/{document id}/v{n}/{random uuid}`. A key
  never contains or reuses a file name. The original name is kept in the
  database and sent back in `Content-Disposition` on download.
- **Database and file stay together.** A file is stored first, and the
  database records are committed after it. If the commit fails, the stored
  file is deleted again. A storage failure stores nothing.
- **Tests never need a storage service.** They use an in-memory store, plus
  one that is always down to test failures.

## Consequences

- Moving from SeaweedFS to a managed service is a configuration change.
- Files are read whole into memory, up to `UPLOAD_MAX_BYTES` (25 MB by
  default), on upload and on download. Larger files would need streaming
  and presigned URLs.
- `S3ObjectStore` itself is exercised against SeaweedFS by hand and in the
  end-to-end check, not in CI. CI runs no storage service.
- Uploads are checked by content before they are stored (§7.3: PDF, DOCX,
  TXT, MD only). Encrypted files, Word macros and zip bombs are refused.
  This is not virus scanning: a scanner such as ClamAV is still open.
- Archived documents keep their files, for the record and for answers
  already given. Deleting files belongs with a retention policy, which has
  not been decided.
