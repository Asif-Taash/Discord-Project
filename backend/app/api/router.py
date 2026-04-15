from fastapi import APIRouter

from app.api.routes import auth, categories, channels, messages, moderation, roles, search, servers, users

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(servers.router)
api_router.include_router(categories.router)
api_router.include_router(channels.router)
api_router.include_router(roles.router)
api_router.include_router(messages.router)
api_router.include_router(moderation.router)
api_router.include_router(search.router)
