from fastapi import APIRouter, Query
from sqlalchemy import or_, select

from app.api.deps import CurrentUserDep, DbDep
from app.models.message import Message
from app.models.user import User

router = APIRouter(prefix="/search", tags=["search"])


@router.get("")
async def global_search(
    db: DbDep,
    current_user: CurrentUserDep,
    q: str = Query(min_length=2),
    limit: int = Query(default=20, ge=1, le=100),
) -> dict[str, list[dict[str, str]]]:
    _ = current_user
    users = await db.scalars(
        select(User).where(or_(User.username.ilike(f"%{q}%"), User.email.ilike(f"%{q}%"))).limit(limit)
    )
    messages = await db.scalars(select(Message).where(Message.content.ilike(f"%{q}%")).limit(limit))

    return {
        "users": [{"id": str(user.id), "username": user.username} for user in users.all()],
        "messages": [{"id": str(msg.id), "content": msg.content[:120]} for msg in messages.all()],
    }
