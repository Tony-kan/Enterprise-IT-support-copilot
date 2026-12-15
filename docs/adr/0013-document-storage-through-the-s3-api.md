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
  - `S3_CHECKSUMS` is `when_supported` (boto3's default) or
    `when_required`. Since boto3 1.36, requests carry integrity checksums
    that some S3-compatible services refuse. `when_required` sends them
    only where the S3 API demands one.
- **Object keys** are `documents/{document id}/v{n}/{random uuid}`. A key
  never contains or reuses a file name. The original name is kept in the
  database and sent back in `Content-Disposition` on download.
- **Database and file stay together.** A file is stored first, and the
  database records are committed after it. If the commit fails, the stored
  file is deleted again. A storage failure stores nothing.
- **Tests never need a storage service.** They use an in-memory store, plus
  one that is always down to test failures.

## Deployment option: Cloudflare R2

*Added 2026-12-15.* Cloudflare R2 is the documented hosted option for a
deployment that does not run its own storage. It was chosen over other free
tiers (Backblaze B2, Tigris, Oracle Cloud) because its free tier includes
10 GB of Standard storage and 1 million writes and 10 million reads a month,
and because it charges nothing for data downloaded from it. A knowledge
library within the 25 MB upload limit fits that easily. Figures are from
Cloudflare's R2 pricing page on this date and can change.

- **Settings:**
  - `S3_ENDPOINT_URL=https://<account-id>.r2.cloudflarestorage.com` and
    `S3_REGION=auto`;
  - the bucket is created in the Cloudflare dashboard, with
    `S3_CREATE_BUCKET=false`;
  - the keys are those of an R2 API token limited to that bucket;
  - `S3_CHECKSUMS=when_required`, because Cloudflare's boto3 guide reports
    that boto3's newer default checksums do not work with R2.
  - `backend/.env.example` carries these as commented placeholders.
- **Not yet verified against R2.** Path-style addressing and the checksum
  setting are taken from Cloudflare's documentation. Before relying on R2,
  upload, download and process one document against a real bucket.
- **Documents leave the organization's own infrastructure.** The library
  holds internal IT documents. Storing them with Cloudflare is the
  organization's decision to make for each deployment.
- **Local development and CI are unchanged.** SeaweedFS stays in
  `docker-compose.yml`. R2 is for a deployed instance.
- Self-hosted alternatives to SeaweedFS were reviewed on the same date and
  none replaces it:
  - Garage (AGPLv3) targets small clusters across several sites;
  - RustFS is young;
  - Ceph RGW is far heavier than one document library needs;
  - MinIO's community edition is archived and receives no security fixes.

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
