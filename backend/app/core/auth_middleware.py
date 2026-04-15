from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

from app.core.security import decode_token


class AuthMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        # Skip auth checks for WebSocket routes
        if request.url.path.startswith("/api/ws"):
            return await call_next(request)

        auth_header = request.headers.get("Authorization")
        if auth_header and auth_header.startswith("Bearer "):
            token = auth_header.split(" ", maxsplit=1)[1]
            try:
                payload = decode_token(token)
                request.state.user_id = payload.get("sub")
            except ValueError:
                request.state.user_id = None
        else:
            request.state.user_id = None

        return await call_next(request)
