from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.api.deps import CurrentUserDep, DbDep
from app.models.message import MessageReport
from app.models.moderation import Ban, Mute
from app.models.server import MemberRole, ServerMember
from app.schemas.moderation import BanOut, BanRequest, MuteOut, MuteRequest
from app.services.rbac_service import require_server_membership, require_server_role

router = APIRouter(prefix="/servers/{server_id}/moderation", tags=["moderation"])


@router.post("/ban", response_model=BanOut, status_code=status.HTTP_201_CREATED)
async def ban_member(server_id: str, payload: BanRequest, db: DbDep, current_user: CurrentUserDep) -> BanOut:
    actor_membership = await require_server_role(
        db,
        server_id,
        current_user.id,
        {MemberRole.OWNER, MemberRole.ADMIN},
    )

    if payload.user_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kendini banlayamazsin.",
        )

    target_membership = await require_server_membership(db, server_id, payload.user_id)

    if target_membership.member_role == MemberRole.OWNER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Sunucu sahibini banlayamazsin.",
        )

    if (
        actor_membership.member_role == MemberRole.ADMIN
        and target_membership.member_role != MemberRole.MEMBER
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Adminler sadece normal uyeleri banlayabilir.",
        )

    ban = Ban(
        server_id=server_id,
        user_id=payload.user_id,
        banned_by=current_user.id,
        reason=payload.reason,
        expires_at=payload.expires_at,
    )
    db.add(ban)
    await db.delete(target_membership)
    await db.commit()
    await db.refresh(ban)
    return BanOut.model_validate(ban)


@router.post("/mute", response_model=MuteOut, status_code=status.HTTP_201_CREATED)
async def mute_member(server_id: str, payload: MuteRequest, db: DbDep, current_user: CurrentUserDep) -> MuteOut:
    await require_server_role(
        db,
        server_id,
        current_user.id,
        {MemberRole.OWNER, MemberRole.ADMIN},
    )

    target_membership = await db.scalar(
        select(ServerMember).where(
            ServerMember.server_id == server_id,
            ServerMember.user_id == payload.user_id,
        )
    )
    if not target_membership:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Uye bulunamadi.",
        )

    mute = Mute(
        server_id=server_id,
        user_id=payload.user_id,
        muted_by=current_user.id,
        reason=payload.reason,
        expires_at=payload.expires_at,
    )
    db.add(mute)
    await db.commit()
    await db.refresh(mute)
    return MuteOut.model_validate(mute)


@router.get("/reports")
async def list_reports(server_id: str, db: DbDep, current_user: CurrentUserDep) -> list[dict[str, str]]:
    await require_server_role(
        db,
        server_id,
        current_user.id,
        {MemberRole.OWNER, MemberRole.ADMIN},
    )
    result = await db.scalars(select(MessageReport).order_by(MessageReport.created_at.desc()).limit(100))
    return [{"id": str(item.id), "reason": item.reason, "status": item.status} for item in result.all()]
