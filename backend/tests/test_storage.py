import pytest
from pydantic import ValidationError

from app.core.storage import S3ObjectStore, create_object_store
from tests.conftest import make_settings

R2 = {
    "s3_endpoint_url": "https://account-id.r2.example",
    "s3_region": "auto",
    "s3_bucket": "itsc-documents",
}


def _options(store: S3ObjectStore) -> dict[str, object]:
    # botocore's stubs do not declare Config's attributes; they are set on it.
    return vars(store._client.meta.config)


def _config(store: S3ObjectStore) -> tuple[object, object]:
    options = _options(store)
    return options["request_checksum_calculation"], options["response_checksum_validation"]


def test_storage_is_off_without_a_bucket() -> None:
    assert create_object_store(make_settings()) is None


def test_checksums_follow_the_boto3_default_unless_configured() -> None:
    store = S3ObjectStore(make_settings(**R2))

    assert _config(store) == ("when_supported", "when_supported")


def test_checksums_can_be_limited_to_where_the_s3_api_requires_them() -> None:
    store = S3ObjectStore(make_settings(**R2, s3_checksums="when_required"))

    assert _config(store) == ("when_required", "when_required")


def test_an_unknown_checksum_setting_is_refused() -> None:
    with pytest.raises(ValidationError, match="s3_checksums"):
        make_settings(**R2, s3_checksums="never")


def test_the_client_uses_the_configured_endpoint_and_path_style_urls() -> None:
    store = S3ObjectStore(make_settings(**R2))

    assert store._client.meta.endpoint_url == "https://account-id.r2.example"
    assert store._client.meta.region_name == "auto"
    assert _options(store)["s3"] == {"addressing_style": "path"}
