from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, details: object | None = None):
        self.status, self.code, self.message, self.details = status, code, message, details


def body(code: str, message: str, request: Request, details: object | None = None) -> dict:
    return {"error": {"code": code, "message": message, "details": details, "request_id": getattr(request.state, "request_id", None)}}


def install(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def _api(request: Request, e: ApiError):  # noqa: ANN202
        return JSONResponse(body(e.code, e.message, request, e.details), status_code=e.status)

    @app.exception_handler(RequestValidationError)
    async def _val(request: Request, e: RequestValidationError):  # noqa: ANN202
        fields = [{"field": ".".join(str(p) for p in x["loc"][1:]), "message": x["msg"]} for x in e.errors()]
        return JSONResponse(body("validation_error", "Some fields are invalid.", request, fields), status_code=422)

    @app.exception_handler(Exception)
    async def _any(request: Request, e: Exception):  # noqa: ANN202
        import logging
        logging.getLogger("nammafix").exception("unhandled error request_id=%s", getattr(request.state, "request_id", None))
        return JSONResponse(body("internal_error", "Something went wrong on our side.", request), status_code=500)
