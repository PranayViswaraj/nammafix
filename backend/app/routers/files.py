"""Private file storage for booking photos, support attachments and technician documents.
Files live on disk (or a mounted volume). Uploads are restricted to the caller's own folder and to JPG/PNG/PDF; reads need a
short-lived signed link, issued only to the owner, an admin, or (for job photos) the assigned technician."""
from __future__ import annotations

import hashlib
import hmac
import time
from pathlib import Path

from fastapi.concurrency import run_in_threadpool
from fastapi import APIRouter, Depends, File, Form, Request, UploadFile
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel

from ..config import get_settings
from ..db import fetch_one, owner
from ..deps import Principal, current_user
from ..errors import ApiError

router = APIRouter(prefix="/files", tags=["Files"])
BUCKETS = {"booking-photos", "support-attachments", "technician-docs"}
MAGIC = {b"\xff\xd8\xff": "jpg", b"\x89PNG": "png", b"%PDF": "pdf"}


def _root() -> Path:
    return Path(get_settings().storage_dir).resolve()


def _check(bucket: str, path: str) -> None:
    """Pure string validation (no disk access, so it works on read-only serverless hosts)."""
    if bucket not in BUCKETS or ".." in path or path.startswith("/") or "\\" in path or len(path) > 200 or "\x00" in path:
        raise ApiError(400, "bad_request", "Invalid file path")


def _safe(bucket: str, path: str) -> Path:
    """Disk backend only: resolved location, guaranteed to stay inside the storage root."""
    _check(bucket, path)
    full = (_root() / bucket / path).resolve()
    if _root() not in full.parents:
        raise ApiError(400, "bad_request", "Invalid file path")
    return full


def _s3():
    import boto3
    from botocore.config import Config
    c = get_settings()
    return boto3.client("s3", region_name=c.s3_region, endpoint_url=c.s3_endpoint_url or None, aws_access_key_id=c.s3_access_key_id or None,
                        aws_secret_access_key=c.s3_secret_access_key or None, config=Config(s3={"addressing_style": "path"}, signature_version="s3v4"))


def _sig(bucket: str, path: str, exp: int) -> str:
    return hmac.new(get_settings().jwt_secret.encode(), f"{bucket}|{path}|{exp}".encode(), hashlib.sha256).hexdigest()


@router.post("/upload", status_code=201, summary="Upload a file into your own folder")
async def upload(bucket: str = Form(...), path: str = Form(...), file: UploadFile = File(...), u: Principal = Depends(current_user)) -> dict:
    if not path.startswith(f"{u.id}/"):
        raise ApiError(403, "forbidden", "You can only upload into your own folder.")
    _check(bucket, path)
    on_disk = get_settings().storage_backend != "db" and not get_settings().s3_bucket
    dest = _safe(bucket, path) if on_disk else None
    data = await file.read(get_settings().max_upload_mb * 1024 * 1024 + 1)
    if len(data) > get_settings().max_upload_mb * 1024 * 1024:
        raise ApiError(413, "too_large", f"Files must be under {get_settings().max_upload_mb} MB.")
    kind = next((v for k, v in MAGIC.items() if data.startswith(k)), None)  # content sniffing, not the client's claim
    if kind is None or (bucket == "booking-photos" and kind == "pdf"):
        raise ApiError(415, "unsupported_type", "Only JPG, PNG or PDF files are accepted.")
    if get_settings().s3_bucket:
        await run_in_threadpool(lambda: _s3().put_object(Bucket=get_settings().s3_bucket, Key=f"{bucket}/{path}", Body=data, ContentType={"jpg": "image/jpeg", "png": "image/png", "pdf": "application/pdf"}[kind]))
    elif get_settings().storage_backend == "db":
        ctype = {"jpg": "image/jpeg", "png": "image/png", "pdf": "application/pdf"}[kind]
        async with owner() as c:
            await c.execute("insert into public.app_files (bucket, path, content_type, size_bytes, data) values (%s,%s,%s,%s,%s) on conflict (bucket, path) do update set data = excluded.data, content_type = excluded.content_type, size_bytes = excluded.size_bytes",
                            (bucket, path, ctype, len(data), data))
    else:
        dest.parent.mkdir(parents=True, exist_ok=True); dest.write_bytes(data)
    return {"path": path, "size": len(data)}


class SignIn(BaseModel):
    bucket: str
    paths: list[str]
    ttl: int = 300


@router.post("/sign", summary="Get short-lived download links for files you may read")
async def sign(b: SignIn, request: Request, u: Principal = Depends(current_user)) -> dict:
    out = []
    for p in b.paths[:20]:
        _check(b.bucket, p)
        ok = p.startswith(f"{u.id}/") or u.has("ADMIN")
        if not ok and b.bucket == "booking-photos" and u.has("TECHNICIAN"):  # RLS decides whether this technician can see that booking
            ok = bool(await fetch_one(u.id, "select 1 as x from public.bookings where %s = any(photo_paths) limit 1", (p,)))
        if not ok:
            out.append({"path": p, "url": None}); continue
        exp = int(time.time()) + min(max(b.ttl, 30), 900)
        if get_settings().s3_bucket:  # short-lived presigned link straight to private object storage
            url = await run_in_threadpool(lambda: _s3().generate_presigned_url("get_object", Params={"Bucket": get_settings().s3_bucket, "Key": f"{b.bucket}/{p}"}, ExpiresIn=min(max(b.ttl, 30), 900)))
            out.append({"path": p, "url": url}); continue
        out.append({"path": p, "url": f"{str(request.base_url).rstrip('/')}/api/v1/files/raw?bucket={b.bucket}&path={p}&exp={exp}&sig={_sig(b.bucket, p, exp)}"})
    return {"data": out}


@router.get("/raw", include_in_schema=False)
async def raw(bucket: str, path: str, exp: int, sig: str):
    if exp < time.time() or not hmac.compare_digest(sig, _sig(bucket, path, exp)):
        raise ApiError(403, "forbidden", "This link has expired.")
    hdr = {"Cache-Control": "private, max-age=60", "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff"}
    if get_settings().storage_backend == "db":
        _check(bucket, path)
        async with owner() as c:
            row = await (await c.execute("select content_type, data from public.app_files where bucket = %s and path = %s", (bucket, path))).fetchone()
        if not row:
            raise ApiError(404, "not_found", "File not found.")
        return Response(bytes(row["data"]), media_type=row["content_type"], headers=hdr)
    f = _safe(bucket, path)
    if not f.is_file():
        raise ApiError(404, "not_found", "File not found.")
    return FileResponse(f, headers=hdr)
