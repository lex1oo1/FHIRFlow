import json
from typing import Any

SSE_HEADERS: dict[str, str] = {
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}
SSE_HEARTBEAT = ": keep-alive\n\n"


def format_sse(event: str, data: dict[str, Any]) -> str:
    """Formats a single Server-Sent Event frame with JSON payload."""
    return f"event: {event}\ndata: {json.dumps(data, default=str)}\n\n"
