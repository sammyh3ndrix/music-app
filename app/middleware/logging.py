"""Structured logging middleware — JSON request/response logs with timing."""
import time
import uuid
import json
import sys
import traceback
import logging
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response, JSONResponse

logger = logging.getLogger("music_platform")


def setup_structured_logging():
    """Configure JSON structured logging."""
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(StructuredFormatter())
    logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    return logger


class StructuredFormatter(logging.Formatter):
    def format(self, record):
        log_data = {
            "timestamp": self.formatTime(record),
            "level": record.levelname,
            "message": record.getMessage(),
        }
        # Merge extra fields
        if hasattr(record, "extra_data"):
            log_data.update(record.extra_data)
        return json.dumps(log_data, default=str)


def structured_log(level: str, message: str, **kwargs):
    """Emit a structured log entry."""
    record = logger.makeRecord(
        name=logger.name, level=getattr(logging, level.upper(), logging.INFO),
        fn="", lno=0, msg=message, args=(), exc_info=None,
    )
    record.extra_data = kwargs
    logger.handle(record)


class RequestLoggingMiddleware(BaseHTTPMiddleware):
    """Log every request with method, path, status, and duration."""

    SKIP_PATHS = {"/health", "/docs", "/openapi.json", "/favicon.ico"}

    async def dispatch(self, request: Request, call_next):
        if request.url.path in self.SKIP_PATHS:
            return await call_next(request)

        request_id = str(uuid.uuid4())[:8]
        start = time.time()

        try:
            response = await call_next(request)
            duration_ms = round((time.time() - start) * 1000, 1)

            log_level = "WARNING" if response.status_code >= 400 else "INFO"
            structured_log(
                log_level, "request",
                request_id=request_id,
                method=request.method,
                path=request.url.path,
                status=response.status_code,
                duration_ms=duration_ms,
                query=str(request.query_params) if request.query_params else None,
            )
            response.headers["X-Request-ID"] = request_id
            return response

        except Exception as exc:
            duration_ms = round((time.time() - start) * 1000, 1)
            structured_log(
                "ERROR", "unhandled_exception",
                request_id=request_id,
                method=request.method,
                path=request.url.path,
                duration_ms=duration_ms,
                error=str(exc),
                traceback=traceback.format_exc()[-500:],
            )
            return JSONResponse(
                status_code=500,
                content={"detail": "Internal server error", "request_id": request_id},
            )


class ErrorTrackingMiddleware(BaseHTTPMiddleware):
    """Track error rates and recent errors for monitoring."""

    def __init__(self, app, max_recent: int = 100):
        super().__init__(app)
        self.error_counts: dict[int, int] = {}
        self.recent_errors: list[dict] = []
        self.max_recent = max_recent
        self.total_requests = 0

    async def dispatch(self, request: Request, call_next):
        self.total_requests += 1
        try:
            response = await call_next(request)
            if response.status_code >= 400:
                self.error_counts[response.status_code] = self.error_counts.get(response.status_code, 0) + 1
                if response.status_code >= 500:
                    self.recent_errors.append({
                        "timestamp": time.time(),
                        "method": request.method,
                        "path": request.url.path,
                        "status": response.status_code,
                    })
                    if len(self.recent_errors) > self.max_recent:
                        self.recent_errors = self.recent_errors[-self.max_recent:]
            return response
        except Exception as exc:
            self.error_counts[500] = self.error_counts.get(500, 0) + 1
            self.recent_errors.append({
                "timestamp": time.time(),
                "method": request.method,
                "path": request.url.path,
                "status": 500,
                "error": str(exc)[:200],
            })
            raise


# Singleton for accessing error stats
_error_tracker: ErrorTrackingMiddleware | None = None


def get_error_tracker() -> ErrorTrackingMiddleware | None:
    return _error_tracker


def set_error_tracker(tracker: ErrorTrackingMiddleware):
    global _error_tracker
    _error_tracker = tracker
