from fastapi import APIRouter, Query
from sqlalchemy import select

from app.api.deps import CurrentUserDep, DbDep
from app.models.channel import Channel
from app.models.message import Message
from app.models.server import ServerMember
from app.models.user import User

router = APIRouter(prefix="/search", tags=["search"])


@router.get("")
async def global_search(
    db: DbDep,
    current_user: CurrentUserDep,
    q: str = Query(min_length=2),
    limit: int = Query(default=20, ge=1, le=100),
) -> dict[str, list[dict[str, str]]]:
    users = await db.scalars(select(User).where(User.username.ilike(f"%{q}%")).limit(limit))

    # Only messages from servers the current user is a member of.
    messages = await db.scalars(
        select(Message)
        .join(Channel, Channel.id == Message.channel_id)
        .join(ServerMember, ServerMember.server_id == Channel.server_id)
        .where(
            ServerMember.user_id == current_user.id,
            Message.deleted_at.is_(None),
            Message.content.ilike(f"%{q}%"),
        )
        .order_by(Message.created_at.desc())
        .limit(limit)
    )

    return {
        "users": [{"id": str(user.id), "username": user.username} for user in users.all()],
        "messages": [{"id": str(msg.id), "content": msg.content[:120]} for msg in messages.all()],
    }
