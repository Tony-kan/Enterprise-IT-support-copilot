"""Object storage for uploaded files, through the S3 API (docs/adr/0013).

The rest of the backend sees only `ObjectStore`: put, get and delete bytes
under a key. `S3ObjectStore` talks to any S3-compatible service (SeaweedFS
locally; AWS S3, Cloudflare R2, Ceph and others in a deployment) and is
switched between them by configuration alone. boto3 is synchronous, so its
calls run in a worker thread.
"""

import asyncio
import logging
from dataclasses import dataclass
from typing import TYPE_CHECKING, Protocol

import boto3
from botocore.config import Config as BotoConfig
from botocore.exceptions import BotoCoreError, ClientError

from app.core.config import Settings
from app.core.errors import NotFoundError, ServiceUnavailableError

if TYPE_CHECKING:
    from types_boto3_s3 import S3Client

logger = logging.getLogger(__name__)


class StorageUnavailableError(ServiceUnavailableError):
    code = "storage_unavailable"

    def __init__(self, detail: str = "Document storage is unavailable. Try again shortly.") -> None:
        super().__init__(detail)


class StoredObjectNotFoundError(NotFoundError):
    code = "file_not_found"

    def __init__(self) -> None:
        super().__init__("The file could not be found.")


@dataclass(frozen=True)
class StoredObject:
    data: bytes
    content_type: str


class ObjectStore(Protocol):
    async def put(self, key: str, data: bytes, content_type: str) -> None: ...
    async def get(self, key: str) -> StoredObject: ...
    async def delete(self, key: str) -> None: ...


class S3ObjectStore:
    def __init__(self, settings: Settings) -> None:
        if settings.s3_bucket is None:
            raise ValueError("S3_BUCKET is not set")
        self._bucket = settings.s3_bucket
        self._create_bucket = settings.s3_create_bucket
        self._bucket_ready = False
        self._lock = asyncio.Lock()
        self._client: S3Client = boto3.client(
            "s3",
            endpoint_url=settings.s3_endpoint_url,
            region_name=settings.s3_region,
            aws_access_key_id=(
                settings.s3_access_key_id.get_secret_value() if settings.s3_access_key_id else None
            ),
            aws_secret_access_key=(
                settings.s3_secret_access_key.get_secret_value()
                if settings.s3_secret_access_key
                else None
            ),
            config=BotoConfig(
                # Path-style URLs work with every S3-compatible service.
                s3={"addressing_style": "path"},
                request_checksum_calculation=settings.s3_checksums,
                response_checksum_validation=settings.s3_checksums,
                connect_timeout=5,
                read_timeout=30,
                retries={"max_attempts": 3, "mode": "standard"},
            ),
        )

    async def _ensure_bucket(self) -> None:
        if self._bucket_ready or not self._create_bucket:
            return
        async with self._lock:
            if self._bucket_ready:
                return
            try:
                await asyncio.to_thread(self._client.head_bucket, Bucket=self._bucket)
            except ClientError:
                await asyncio.to_thread(self._client.create_bucket, Bucket=self._bucket)
                logger.info("Created storage bucket %s", self._bucket)
            self._bucket_ready = True

    async def put(self, key: str, data: bytes, content_type: str) -> None:
        try:
            await self._ensure_bucket()
            await asyncio.to_thread(
                self._client.put_object,
                Bucket=self._bucket,
                Key=key,
                Body=data,
                ContentType=content_type,
            )
        except (BotoCoreError, ClientError) as exc:
            logger.error("Could not store %s", key, exc_info=exc)
            raise StorageUnavailableError() from exc

    async def get(self, key: str) -> StoredObject:
        try:
            response = await asyncio.to_thread(
                self._client.get_object, Bucket=self._bucket, Key=key
            )
            data = await asyncio.to_thread(response["Body"].read)
        except ClientError as exc:
            if exc.response.get("Error", {}).get("Code") in {"NoSuchKey", "NoSuchBucket", "404"}:
                raise StoredObjectNotFoundError() from exc
            logger.error("Could not read %s", key, exc_info=exc)
            raise StorageUnavailableError() from exc
        except BotoCoreError as exc:
            logger.error("Could not read %s", key, exc_info=exc)
            raise StorageUnavailableError() from exc
        return StoredObject(
            data=data, content_type=response.get("ContentType") or "application/octet-stream"
        )

    async def delete(self, key: str) -> None:
        try:
            await asyncio.to_thread(self._client.delete_object, Bucket=self._bucket, Key=key)
        except (BotoCoreError, ClientError) as exc:
            logger.error("Could not delete %s", key, exc_info=exc)
            raise StorageUnavailableError() from exc


def create_object_store(settings: Settings) -> ObjectStore | None:
    """The configured store, or None when document storage is not set up."""
    return S3ObjectStore(settings) if settings.s3_bucket else None
