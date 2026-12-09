"""Request id, structured access log, security headers, in-memory rate limiting and Prometheus-style metrics."""
import json
import logging
import time
from collections import defaultdict, deque
from uuid import uuid4

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from .config import get_settings

log = logging.getLogger("nammafix.access")
BUCKETS = (0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5)


class Metrics:
    def __init__(self) -> None:
        self.count: dict[tuple[str, str, int], int] = defaultdict(int)
        self.hist: dict[str, list[int]] = defaultdict(lambda: [0] * (len(BUCKETS) + 1))
        self.sum: dict[str, float] = defaultdict(float)

    def observe(self, method: str, route: str, status: int, secs: float) -> None:
        self.count[(method, route, status)] += 1
        h = self.hist[route]
        for i, b in enumerate(BUCKETS):
            if secs <= b:
                h[i] += 1
        h[-1] += 1
        self.sum[route] += secs

    def render(self) -> str:
        out = ["# TYPE nammafix_http_requests_total counter"]
        for (m, r, s), n in sorted(self.count.items()):
            out.append(f'nammafix_http_requests_total{{method="{m}",route="{r}",status="{s}"}} {n}')
        out.append("# TYPE nammafix_http_request_seconds histogram")
        for r, h in sorted(self.hist.items()):
            for i, b in enumerate(BUCKETS):
                out.append(f'nammafix_http_request_seconds_bucket{{route="{r}",le="{b}"}} {h[i]}')
            out.append(f'nammafix_http_request_seconds_bucket{{route="{r}",le="+Inf"}} {h[-1]}')
            out.append(f'nammafix_http_request_seconds_sum{{route="{r}"}} {self.sum[r]:.6f}')
            out.append(f'nammafix_http_request_seconds_count{{route="{r}"}} {h[-1]}')
        return "\n".join(out) + "\n"


metrics = Metrics()


class RateLimiter:
    """Sliding window per client+bucket. Single-process; use a shared store (Redis) if you run several replicas."""
    def __init__(self) -> None:
        self.hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str, limit: int, window: float = 60.0) -> tuple[bool, int]:
        now = time.monotonic(); q = self.hits[key]
        while q and now - q[0] > window:
            q.popleft()
        if len(q) >= limit:
            return False, int(window - (now - q[0])) + 1
        q.append(now)
        return True, 0


limiter = RateLimiter()


class Core(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):  # noqa: ANN001, ANN201
        s = get_settings()
        rid = request.headers.get("x-request-id") or uuid4().hex[:16]
        request.state.request_id = rid
        t0 = time.perf_counter()
        path = request.url.path
        if path not in ("/health", "/ready", "/metrics") and request.method != "OPTIONS":
            ip = request.client.host if request.client else "?"
            auth_path = path.startswith("/api/v1/auth/")
            ok, retry = limiter.allow(f"{ip}:{'auth' if auth_path else 'api'}", s.auth_rate_limit_per_min if auth_path else s.rate_limit_per_min)
            if not ok:
                return JSONResponse({"error": {"code": "rate_limited", "message": "Too many requests. Please slow down.", "details": None, "request_id": rid}}, status_code=429, headers={"Retry-After": str(retry), "X-Request-ID": rid})
        response: Response = await call_next(request)
        dt = time.perf_counter() - t0
        route = getattr(request.scope.get("route"), "path", path)
        metrics.observe(request.method, route, response.status_code, dt)
        response.headers["X-Request-ID"] = rid
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["Cache-Control"] = response.headers.get("Cache-Control", "no-store")
        if s.env == "production":
            response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains"
        log.info(json.dumps({"rid": rid, "method": request.method, "path": path, "status": response.status_code, "ms": round(dt * 1000, 1), "user": getattr(request.state, "user_id", None)}))
        return response
