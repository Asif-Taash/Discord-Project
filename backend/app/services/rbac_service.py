from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.server import MemberRole, ServerMember


async def is_server_member(db: AsyncSession, server_id: str, user_id: str) -> bool:
    member = await db.scalar(
        select(ServerMember).where(ServerMember.server_id == server_id, ServerMember.user_id == user_id)
    )
    return member is not None


async def get_server_membership(
    db: AsyncSession,
    server_id: str,
    user_id,
) -> ServerMember | None:
    return await db.scalar(
        select(ServerMember).where(
            ServerMember.server_id == server_id,
            ServerMember.user_id == user_id,
        )
    )


async def require_server_membership(
    db: AsyncSession,
    server_id: str,
    user_id,
) -> ServerMember:
    membership = await get_server_membership(db, server_id, user_id)
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bu sunucuda uye degilsin.",
        )
    return membership


async def require_server_role(
    db: AsyncSession,
    server_id: str,
    user_id,
    allowed_roles: set[MemberRole],
) -> ServerMember:
    membership = await require_server_membership(db, server_id, user_id)
    if membership.member_role not in allowed_roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bu islemi yapma yetkiniz yok.",
        )
    return membership
