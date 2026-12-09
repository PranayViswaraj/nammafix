"""File storage against an S3-compatible backend (simulated with moto): uploads land in the bucket, links are presigned, rules unchanged."""
import io
import os

import boto3
import pytest
from moto import mock_aws

from app.config import get_settings
from .conftest import make_user


@pytest.fixture()
def s3(monkeypatch):
    with mock_aws():
        monkeypatch.setenv("S3_BUCKET", "nf-test"); monkeypatch.setenv("S3_REGION", "us-east-1")
        monkeypatch.setenv("S3_ACCESS_KEY_ID", "k"); monkeypatch.setenv("S3_SECRET_ACCESS_KEY", "s"); monkeypatch.delenv("S3_ENDPOINT_URL", raising=False)
        get_settings.cache_clear()
        cli = boto3.client("s3", region_name="us-east-1"); cli.create_bucket(Bucket="nf-test")
        yield cli
    get_settings.cache_clear()


def test_upload_and_signed_url_use_object_storage(client, s3):
    u, other = make_user(client, "s3a"), make_user(client, "s3b")
    png = b"\x89PNG\r\n\x1a\n" + b"1" * 40; path = f"{u['id']}/p.png"
    r = client.post("/api/v1/files/upload", headers=u["h"], data={"bucket": "booking-photos", "path": path}, files={"file": ("p.png", io.BytesIO(png), "image/png")})
    assert r.status_code == 201, r.text
    assert s3.get_object(Bucket="nf-test", Key=f"booking-photos/{path}")["Body"].read() == png
    url = client.post("/api/v1/files/sign", headers=u["h"], json={"bucket": "booking-photos", "paths": [path]}).json()["data"][0]["url"]
    assert "nf-test" in url and "X-Amz-Signature" in url and "X-Amz-Expires=" in url
    assert client.post("/api/v1/files/sign", headers=other["h"], json={"bucket": "booking-photos", "paths": [path]}).json()["data"][0]["url"] is None
    assert client.post("/api/v1/files/upload", headers=other["h"], data={"bucket": "booking-photos", "path": path}, files={"file": ("p.png", io.BytesIO(png), "image/png")}).status_code == 403
