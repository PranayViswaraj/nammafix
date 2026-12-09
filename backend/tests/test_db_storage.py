"""Files stored in the database (hosts without a disk): same rules, data survives, wrong signature rejected."""
import io

import pytest

from app.config import get_settings
from .conftest import make_user, sql


@pytest.fixture()
def dbstore(monkeypatch):
    monkeypatch.setenv("STORAGE_BACKEND", "db"); get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_upload_sign_download_from_database(client, dbstore):
    a, b = make_user(client, "dba"), make_user(client, "dbb")
    pdf = b"%PDF-1.4\n" + b"x" * 50; path = f"{a['id']}/d.pdf"
    assert client.post("/api/v1/files/upload", headers=a["h"], data={"bucket": "technician-docs", "path": path}, files={"file": ("d.pdf", io.BytesIO(pdf), "application/pdf")}).status_code == 201
    assert sql("select size_bytes from public.app_files where path = %s", path)[0][0] == len(pdf)
    url = client.post("/api/v1/files/sign", headers=a["h"], json={"bucket": "technician-docs", "paths": [path]}).json()["data"][0]["url"]
    r = client.get(url); assert r.status_code == 200 and r.content == pdf and r.headers["content-type"] == "application/pdf"
    assert client.get(url.replace("sig=", "sig=0")).status_code == 403
    assert client.post("/api/v1/data/query", headers=a["h"], json={"table": "app_files"}).status_code == 404
    assert client.post("/api/v1/files/sign", headers=b["h"], json={"bucket": "technician-docs", "paths": [path]}).json()["data"][0]["url"] is None
