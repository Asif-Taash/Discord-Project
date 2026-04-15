from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import and_, case, func, or_, select

from app.api.deps import CurrentUserDep, DbDep
from app.models.category import Category
from app.models.channel import Channel
from app.models.server import MemberRole, Server, ServerMember
from app.models.user import User
from app.schemas.server import (
    ServerCreateRequest,
    ServerDetailOut,
    ServerMemberOut,
    ServerMemberWithUserOut,
    ServerOut,
    ServerUpdateRequest,
    SetMemberRoleRequest,
)
from app.websocket.manager import server_event_manager
from app.websocket.routes import presence_counts

router = APIRouter(prefix="/servers", tags=["servers"])
MAX_SERVERS_PER_USER = 10


async def _user_server_count(db: DbDep, user_id) -> int:
    count = await db.scalar(
        select(func.count())
        .select_from(ServerMember)
        .where(ServerMember.user_id == user_id)
    )
    return int(count or 0)


async def _check_member_role(
    db: DbDep, server_id: str, user_id, required_role: str = None
) -> MemberRole:
    """Get member's role and optionally validate they have required permission"""
    membership = await db.scalar(
        select(ServerMember).where(
            and_(
                ServerMember.server_id == server_id,
                ServerMember.user_id == user_id,
            )
        )
    )
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bu sunucuda uye degilsin.",
        )

    if required_role and membership.member_role.value not in [
        MemberRole.OWNER.value,
        required_role,
    ]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bu islemi yapma yetkiniz yok.",
        )

    return membership.member_role


@router.post("", response_model=ServerOut, status_code=status.HTTP_201_CREATED)
async def create_server(
    payload: ServerCreateRequest, db: DbDep, current_user: CurrentUserDep
) -> ServerOut:
    """Create a new server"""
    current_count = await _user_server_count(db, current_user.id)
    if current_count >= MAX_SERVERS_PER_USER:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"En fazla {MAX_SERVERS_PER_USER} sunucuya sahip olabilirsin.",
        )

    server = Server(
        name=payload.name,
        description=payload.description,
        owner_id=current_user.id,
        is_public=payload.is_public,
    )
    db.add(server)
    await db.flush()

    db.add(
        ServerMember(
            server_id=server.id,
            user_id=current_user.id,
            member_role=MemberRole.OWNER,
        )
    )

    default_category = Category(
        server_id=server.id,
        name="Genel",
        position=0,
    )
    db.add(default_category)
    await db.flush()

    db.add_all(
        [
            Channel(
                server_id=server.id,
                category_id=default_category.id,
                name="genel",
                topic="Genel sohbet kanali",
                is_voice=False,
                position=0,
            ),
            Channel(
                server_id=server.id,
                category_id=default_category.id,
                name="genel-sesli",
                topic="Genel sesli kanal",
                is_voice=True,
                position=1,
            ),
        ]
    )

    await db.commit()
    await db.refresh(server)
    return ServerOut.model_validate(server)


@router.get("/public/list", response_model=list[ServerOut])
async def list_public_servers(
    db: DbDep,
    search: Annotated[str | None, Query(min_length=1, max_length=120)] = None,
) -> list[ServerOut]:
    """List all public servers with optional search"""
    query = select(Server).where(Server.is_public == True)

    if search:
        query = query.where(
            or_(
                Server.name.ilike(f"%{search}%"),
                Server.description.ilike(f"%{search}%"),
            )
        )

    query = query.order_by(Server.created_at.desc()).limit(50)
    result = await db.scalars(query)
    return [ServerOut.model_validate(item) for item in result.all()]


@router.get("/{server_id}", response_model=ServerDetailOut)
async def get_server(
    server_id: str, db: DbDep, current_user: CurrentUserDep
) -> ServerDetailOut:
    """Get server details - only works for members"""
    server = await db.get(Server, server_id)
    if not server:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Sunucu bulunamadi"
        )

    await _check_member_role(db, server_id, current_user.id)
    return ServerDetailOut.model_validate(server)


@router.patch("/{server_id}", response_model=ServerDetailOut)
async def update_server(
    server_id: str,
    payload: ServerUpdateRequest,
    db: DbDep,
    current_user: CurrentUserDep,
) -> ServerDetailOut:
    """Update server settings (owner only)."""
    server = await db.get(Server, server_id)
    if not server:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Sunucu bulunamadi"
        )

    if server.owner_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bu sunucuyu sadece sahibi guncelleyebilir.",
        )

    server.name = payload.name
    server.is_public = payload.is_public
    await db.commit()
    await db.refresh(server)
    server_out = ServerDetailOut.model_validate(server)
    await server_event_manager.broadcast(
        f"server-events:{server_id}",
        {
            "type": "server:updated",
            "payload": {
                "server_id": server_id,
                "server": server_out.model_dump(mode="json"),
            },
        },
    )
    return server_out


@router.get("", response_model=list[ServerOut])
async def list_servers(
    db: DbDep, current_user: CurrentUserDep
) -> list[ServerOut]:
    """List user's servers"""
    result = await db.scalars(
        select(Server)
        .join(ServerMember, ServerMember.server_id == Server.id)
        .where(ServerMember.user_id == current_user.id)
        .order_by(Server.created_at.desc())
    )
    return [ServerOut.model_validate(item) for item in result.all()]


@router.get("/{server_id}/members", response_model=list[ServerMemberWithUserOut])
async def get_server_members(
    server_id: str, db: DbDep, current_user: CurrentUserDep
) -> list[ServerMemberWithUserOut]:
    """Get all members of a server"""
    await _check_member_role(db, server_id, current_user.id)

    result = await db.scalars(
        select(ServerMember)
        .join(User, User.id == ServerMember.user_id)
        .where(ServerMember.server_id == server_id)
        .order_by(
            case(
                (ServerMember.member_role == MemberRole.OWNER, 1),
                (ServerMember.member_role == MemberRole.ADMIN, 2),
                else_=3,
            ),
            User.username,
        )
    )

    members = result.all()
    response = []
    for member in members:
        user = await db.get(User, member.user_id)
        response.append(
            ServerMemberWithUserOut(
                user_id=member.user_id,
                username=user.username,
                avatar_url=user.avatar_url,
                nickname=member.nickname,
                member_role=member.member_role.value,
                joined_at=member.joined_at,
            )
        )
    return response


@router.get("/{server_id}/presence")
async def get_server_presence(
    server_id: str, db: DbDep, current_user: CurrentUserDep
) -> dict[str, list[str]]:
    await _check_member_role(db, server_id, current_user.id)
    active_user_ids = [user_id for user_id, count in presence_counts.items() if count > 0]
    return {"active_user_ids": active_user_ids}


@router.post("/{server_id}/join", status_code=status.HTTP_204_NO_CONTENT)
async def join_server(
    server_id: str, db: DbDep, current_user: CurrentUserDep
) -> None:
    """Join a public server"""
    server = await db.get(Server, server_id)
    if not server:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Sunucu bulunamadi"
        )

    if not server.is_public:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bu sunucu sadece davetli uyeleri kabul ediyor.",
        )

    exists = await db.scalar(
        select(ServerMember).where(
            ServerMember.server_id == server_id,
            ServerMember.user_id == current_user.id,
        )
    )
    if exists:
        return

    current_count = await _user_server_count(db, current_user.id)
    if current_count >= MAX_SERVERS_PER_USER:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"En fazla {MAX_SERVERS_PER_USER} sunucuya katilabilirsin.",
        )

    db.add(
        ServerMember(
            server_id=server_id,
            user_id=current_user.id,
            member_role=MemberRole.MEMBER,
        )
    )
    await db.commit()
    await server_event_manager.broadcast(
        f"server-events:{server_id}",
        {
            "type": "member:joined",
            "payload": {
                "server_id": server_id,
                "user_id": str(current_user.id),
            },
        },
    )


@router.delete("/{server_id}/leave", status_code=status.HTTP_204_NO_CONTENT)
async def leave_server(
    server_id: str, db: DbDep, current_user: CurrentUserDep
) -> None:
    """Leave a server"""
    server = await db.get(Server, server_id)
    if not server:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Sunucu bulunamadi"
        )

    if server.owner_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Sahibi oldugun sunucudan ayrilamazsin.",
        )

    membership = await db.scalar(
        select(ServerMember).where(
            ServerMember.server_id == server_id,
            ServerMember.user_id == current_user.id,
        )
    )
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Bu sunucuda uye degilsin."
        )

    await db.delete(membership)
    await db.commit()
    await server_event_manager.broadcast(
        f"server-events:{server_id}",
        {
            "type": "member:left",
            "payload": {
                "server_id": server_id,
                "user_id": str(current_user.id),
            },
        },
    )


@router.delete("/{server_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_server(
    server_id: str, db: DbDep, current_user: CurrentUserDep
) -> None:
    """Delete a server (owner only)"""
    server = await db.get(Server, server_id)
    if not server:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Sunucu bulunamadi"
        )

    if server.owner_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bu sunucuyu sadece sahibi silebilir.",
        )

    await db.delete(server)
    await db.commit()
    await server_event_manager.broadcast(
        f"server-events:{server_id}",
        {
            "type": "server:deleted",
            "payload": {"server_id": server_id},
        },
    )


@router.post("/{server_id}/members/{user_id}/role", status_code=status.HTTP_204_NO_CONTENT)
async def set_member_role(
    server_id: str,
    user_id: str,
    payload: SetMemberRoleRequest,
    db: DbDep,
    current_user: CurrentUserDep,
) -> None:
    """Set member's role (admin only)"""
    # Check current user is owner
    current_role = await _check_member_role(db, server_id, current_user.id)
    if current_role != MemberRole.OWNER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bu islemi yapma yetkiniz yok.",
        )

    # Prevent self modification
    if user_id == str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kendi rolinizi degistiremezsiniz.",
        )

    # Get target member
    target_member = await db.scalar(
        select(ServerMember).where(
            and_(
                ServerMember.server_id == server_id,
                ServerMember.user_id == user_id,
            )
        )
    )
    if not target_member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Uye bulunamadi"
        )

    # Can't modify owner
    if target_member.member_role == MemberRole.OWNER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Sunucu sahibinin rolunu degistiremezsiniz.",
        )

    target_member.member_role = MemberRole(payload.member_role)
    await db.commit()
    await server_event_manager.broadcast(
        f"server-events:{server_id}",
        {
            "type": "member:role_updated",
            "payload": {
                "server_id": server_id,
                "user_id": str(user_id),
                "member_role": payload.member_role,
            },
        },
    )


@router.delete("/{server_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_member(
    server_id: str,
    user_id: str,
    db: DbDep,
    current_user: CurrentUserDep,
) -> None:
    """Remove member from server (admin only)"""
    # Check current user has permission
    current_role = await _check_member_role(db, server_id, current_user.id)

    target_member = await db.scalar(
        select(ServerMember).where(
            and_(
                ServerMember.server_id == server_id,
                ServerMember.user_id == user_id,
            )
        )
    )
    if not target_member:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Uye bulunamadi"
        )

    # Can't remove owner
    if target_member.member_role == MemberRole.OWNER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Sunucu sahibini sunucudan cikartamazsiniz.",
        )

    # Owner can remove anyone, admin can only remove members
    if current_role == MemberRole.OWNER:
        pass  # Owner can remove anyone
    elif current_role == MemberRole.ADMIN:
        if target_member.member_role != MemberRole.MEMBER:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Adminler sadece normal uyeleri cikartabilir.",
            )
    else:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bu islemi yapma yetkiniz yok.",
        )

    # Can't remove self
    if user_id == str(current_user.id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kendinizi sunucudan cikartamazsiniz.",
        )

    await db.delete(target_member)
    await db.commit()
    await server_event_manager.broadcast(
        f"server-events:{server_id}",
        {
            "type": "member:removed",
            "payload": {
                "server_id": server_id,
                "user_id": str(user_id),
            },
        },
    )

