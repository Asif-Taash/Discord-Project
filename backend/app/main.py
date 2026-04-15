import asyncio
import sys
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select

from app.api.router import api_router
from app.core.auth_middleware import AuthMiddleware
from app.core.config import get_settings
from app.db.database import AsyncSessionLocal, init_db
from app.models import DEFAULT_PERMISSIONS, Permission
from app.websocket.routes import router as websocket_router
from app.websocket.signaling import router as signaling_router

# Psycopg async on Windows requires selector policy instead of Proactor.
if sys.platform.startswith("win"):
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

settings = get_settings()
MEDIA_ROOT = Path(__file__).resolve().parents[1] / "media"
MEDIA_ROOT.mkdir(parents=True, exist_ok=True)


@asynccontextmanager
async def lifespan(_: FastAPI):
    await init_db()
    async with AsyncSessionLocal() as session:
        existing = {name for name in (await session.scalars(select(Permission.name))).all()}
        for permission in DEFAULT_PERMISSIONS:
            if permission not in existing:
                session.add(Permission(name=permission, description=permission.replace("_", " ").title()))
        await session.commit()
    yield


app = FastAPI(title=settings.app_name, version=settings.app_version, lifespan=lifespan)
app.add_middleware(AuthMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.backend_cors_origins,
    # Support common local/private-network dev origins for mobile testing.
    allow_origin_regex=(
        r"^https?://("
        r"localhost|"
        r"127(?:\.\d{1,3}){3}|"
        r"100(?:\.\d{1,3}){3}|"
        r"10(?:\.\d{1,3}){3}|"
        r"192\.168(?:\.\d{1,3}){2}|"
        r"172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2}|"
        r"[a-z0-9-]+\.tail[a-z0-9]+\.ts\.net"
        r")(:\d+)?$"
    ),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)
app.include_router(websocket_router, prefix="/api")
app.include_router(signaling_router, prefix="/api")
app.mount("/media", StaticFiles(directory=MEDIA_ROOT), name="media")
app.mount("/api/media", StaticFiles(directory=MEDIA_ROOT), name="media_api")


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
