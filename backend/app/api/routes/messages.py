from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import CurrentUserDep, DbDep
from app.models.channel import Channel
from app.models.message import Message, MessageReport
from app.models.server import MemberRole, ServerMember
from app.schemas.message import (
    MessageCreateRequest,
    MessageOut,
    MessageReportRequest,
    MessageUpdateRequest,
)
from app.websocket.manager import chat_manager

router = APIRouter(prefix="/channels/{channel_id}/messages", tags=["messages"])
DELETED_MESSAGE_TEXT = "Bu mesaj silindi"


async def _get_channel_membership(
    db: DbDep, channel_id: str, current_user: CurrentUserDep
) -> tuple[Channel, ServerMember]:
    channel = await db.get(Channel, channel_id)
    if not channel:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Kanal bulunamadi"
        )

    membership = await db.scalar(
        select(ServerMember).where(
            ServerMember.server_id == channel.server_id,
            ServerMember.user_id == current_user.id,
        )
    )
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bu kanalda islem yapamazsin",
        )

    return channel, membership


def _can_delete_message(
    actor_role: MemberRole,
    is_own_message: bool,
    target_role: MemberRole | None,
) -> bool:
    if is_own_message:
        return True

    if actor_role == MemberRole.OWNER:
        return True

    if actor_role == MemberRole.ADMIN:
        return target_role not in [MemberRole.OWNER, MemberRole.ADMIN]

    return False


@router.post("", response_model=MessageOut, status_code=status.HTTP_201_CREATED)
async def create_message(channel_id: str, payload: MessageCreateRequest, db: DbDep, current_user: CurrentUserDep) -> MessageOut:
    channel, _ = await _get_channel_membership(db, channel_id, current_user)

    message = Message(channel_id=channel_id, author_id=current_user.id, content=payload.content)
    db.add(message)
    await db.commit()
    await db.refresh(message)
    message_out = MessageOut.model_validate(message).model_copy(
        update={
            "author_username": current_user.username,
            "author_avatar_url": current_user.avatar_url,
        }
    )

    await chat_manager.broadcast(
        f"chat:{channel.server_id}:{channel_id}",
        {
            "type": "message:new",
            "payload": {
                "id": str(message_out.id),
                "channelId": str(message_out.channel_id),
                "author": {
                    "id": str(message_out.author_id),
                    "username": message_out.author_username or "Unknown",
                    "avatar_url": message_out.author_avatar_url,
                },
                "content": message_out.content,
                "timestamp": message_out.created_at.isoformat(),
            },
        },
    )

    return message_out


@router.get("", response_model=list[MessageOut])
async def list_messages(channel_id: str, db: DbDep, current_user: CurrentUserDep) -> list[MessageOut]:
    _, _ = await _get_channel_membership(db, channel_id, current_user)

    result = await db.scalars(
        select(Message)
        .options(selectinload(Message.author))
        .where(Message.channel_id == channel_id)
        .order_by(Message.created_at.asc())
        .limit(200)
    )
    items = result.all()
    return [
        MessageOut.model_validate(item).model_copy(
            update={
                "author_username": item.author.username if item.author else None,
                "author_avatar_url": item.author.avatar_url if item.author else None,
                "content": DELETED_MESSAGE_TEXT if item.deleted_at else item.content,
            }
        )
        for item in items
    ]


@router.delete("/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_message(channel_id: str, message_id: str, db: DbDep, current_user: CurrentUserDep) -> None:
    channel, current_membership = await _get_channel_membership(db, channel_id, current_user)

    message = await db.get(Message, message_id)
    if not message or str(message.channel_id) != channel_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Mesaj bulunamadi"
        )

    target_membership = await db.scalar(
        select(ServerMember).where(
            ServerMember.server_id == channel.server_id,
            ServerMember.user_id == message.author_id,
        )
    )

    if not _can_delete_message(
        actor_role=current_membership.member_role,
        is_own_message=(message.author_id == current_user.id),
        target_role=target_membership.member_role if target_membership else None,
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bu mesaji silme yetkin yok",
        )

    if message.deleted_at:
        return

    message.deleted_at = datetime.now(UTC)
    message.content = DELETED_MESSAGE_TEXT
    await db.commit()
    await chat_manager.broadcast(
        f"chat:{channel.server_id}:{channel_id}",
        {
            "type": "message:deleted",
            "payload": {
                "id": str(message.id),
                "channelId": str(channel_id),
                "content": DELETED_MESSAGE_TEXT,
                "deletedAt": message.deleted_at.isoformat(),
            },
        },
    )


@router.patch("/{message_id}", response_model=MessageOut)
async def update_message(
    channel_id: str,
    message_id: str,
    payload: MessageUpdateRequest,
    db: DbDep,
    current_user: CurrentUserDep,
) -> MessageOut:
    channel, _ = await _get_channel_membership(db, channel_id, current_user)

    message = await db.get(Message, message_id)
    if not message or str(message.channel_id) != channel_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Mesaj bulunamadi"
        )

    if message.author_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Sadece kendi mesajini guncelleyebilirsin",
        )

    if message.deleted_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Silinmis mesaj guncellenemez",
        )

    message.content = payload.content
    message.edited_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(message)

    message_out = MessageOut.model_validate(message).model_copy(
        update={
            "author_username": current_user.username,
            "author_avatar_url": current_user.avatar_url,
        }
    )

    await chat_manager.broadcast(
        f"chat:{channel.server_id}:{channel_id}",
        {
            "type": "message:updated",
            "payload": {
                "id": str(message_out.id),
                "channelId": str(message_out.channel_id),
                "content": message_out.content,
                "editedAt": message_out.edited_at.isoformat()
                if message_out.edited_at
                else None,
            },
        },
    )

    return message_out


@router.post("/{message_id}/report", status_code=status.HTTP_201_CREATED)
async def report_message(
    channel_id: str,
    message_id: str,
    payload: MessageReportRequest,
    db: DbDep,
    current_user: CurrentUserDep,
) -> dict[str, str]:
    _ = channel_id
    report = MessageReport(message_id=message_id, reporter_id=current_user.id, reason=payload.reason)
    db.add(report)
    await db.commit()
    return {"status": "reported"}
