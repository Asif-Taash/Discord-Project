from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select

from app.api.deps import CurrentUserDep, DbDep
from app.models.channel import Channel
from app.models.server import MemberRole
from app.schemas.server import ChannelCreateRequest, ChannelOut, ChannelUpdateRequest
from app.services.rbac_service import require_server_membership, require_server_role
from app.websocket.manager import server_event_manager

router = APIRouter(prefix="/servers/{server_id}/channels", tags=["channels"])
MAX_CHANNELS_PER_SERVER = 6


@router.post("", response_model=ChannelOut, status_code=status.HTTP_201_CREATED)
async def create_channel(server_id: str, payload: ChannelCreateRequest, db: DbDep, current_user: CurrentUserDep) -> ChannelOut:
    await require_server_role(
        db,
        server_id,
        current_user.id,
        {MemberRole.OWNER, MemberRole.ADMIN},
    )

    current_count = await db.scalar(
        select(func.count())
        .select_from(Channel)
        .where(Channel.server_id == server_id)
    )
    if int(current_count or 0) >= MAX_CHANNELS_PER_SERVER:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Bu sunucuda en fazla {MAX_CHANNELS_PER_SERVER} kanal olusturabilirsin.",
        )

    channel = Channel(
        server_id=server_id,
        category_id=payload.category_id,
        name=payload.name,
        topic=payload.topic,
        is_voice=payload.is_voice,
        position=payload.position,
    )
    db.add(channel)
    await db.commit()
    await db.refresh(channel)
    channel_out = ChannelOut.model_validate(channel)
    await server_event_manager.broadcast(
        f"server-events:{server_id}",
        {
            "type": "channel:created",
            "payload": {
                "server_id": str(server_id),
                "channel": channel_out.model_dump(mode="json"),
            },
        },
    )
    return channel_out


@router.get("", response_model=list[ChannelOut])
async def list_channels(server_id: str, db: DbDep, current_user: CurrentUserDep) -> list[ChannelOut]:
    await require_server_membership(db, server_id, current_user.id)
    result = await db.scalars(select(Channel).where(Channel.server_id == server_id).order_by(Channel.position.asc()))
    return [ChannelOut.model_validate(item) for item in result.all()]


@router.patch("/{channel_id}", response_model=ChannelOut)
async def update_channel(
    server_id: str,
    channel_id: str,
    payload: ChannelUpdateRequest,
    db: DbDep,
    current_user: CurrentUserDep,
) -> ChannelOut:
    await require_server_role(
        db,
        server_id,
        current_user.id,
        {MemberRole.OWNER, MemberRole.ADMIN},
    )

    channel = await db.scalar(
        select(Channel).where(
            Channel.server_id == server_id,
            Channel.id == channel_id,
        )
    )
    if not channel:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kanal bulunamadi",
        )

    if "name" in payload.model_fields_set and payload.name is not None:
        channel.name = payload.name

    if "category_id" in payload.model_fields_set:
        channel.category_id = payload.category_id

    await db.commit()
    await db.refresh(channel)
    channel_out = ChannelOut.model_validate(channel)
    await server_event_manager.broadcast(
        f"server-events:{server_id}",
        {
            "type": "channel:updated",
            "payload": {
                "server_id": str(server_id),
                "channel": channel_out.model_dump(mode="json"),
            },
        },
    )
    return channel_out


@router.delete("/{channel_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_channel(
    server_id: str,
    channel_id: str,
    db: DbDep,
    current_user: CurrentUserDep,
) -> None:
    await require_server_role(
        db,
        server_id,
        current_user.id,
        {MemberRole.OWNER, MemberRole.ADMIN},
    )

    channel = await db.scalar(
        select(Channel).where(
            Channel.server_id == server_id,
            Channel.id == channel_id,
        )
    )
    if not channel:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kanal bulunamadi",
        )

    await db.delete(channel)
    await db.commit()
    await server_event_manager.broadcast(
        f"server-events:{server_id}",
        {
            "type": "channel:deleted",
            "payload": {
                "server_id": str(server_id),
                "channel_id": str(channel_id),
            },
        },
    )
