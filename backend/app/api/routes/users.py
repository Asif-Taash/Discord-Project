from pathlib import Path
from uuid import uuid4
from urllib.parse import urlparse

from fastapi import APIRouter, HTTPException, status
from fastapi import File, Request, UploadFile
from sqlalchemy import select

from app.api.deps import CurrentUserDep, DbDep
from app.core.security import hash_password, verify_password
from app.models.server import ServerMember
from app.models.user import User
from app.schemas.auth import RegisterRequest
from app.schemas.user import UserOut, UserPasswordUpdateRequest, UserUpdateRequest
from app.services.auth_service import register_user
from app.websocket.manager import server_event_manager

router = APIRouter(prefix="/users", tags=["users"])

ALLOWED_AVATAR_MIME_TYPES = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
}
MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024
AVATAR_DIR = Path(__file__).resolve().parents[3] / "media" / "avatars"


def _remove_previous_avatar_if_local(previous_avatar_url: str | None) -> None:
    if not previous_avatar_url:
        return

    parsed_path = urlparse(previous_avatar_url).path
    if not parsed_path.startswith("/media/avatars/"):
        return

    previous_file = Path(__file__).resolve().parents[3] / parsed_path.lstrip("/")
    if previous_file.exists():
        previous_file.unlink(missing_ok=True)


async def _broadcast_member_profile_updated(db: DbDep, current_user: CurrentUserDep) -> None:
    server_ids = (
        await db.scalars(
            select(ServerMember.server_id).where(ServerMember.user_id == current_user.id)
        )
    ).all()

    for server_id in server_ids:
        await server_event_manager.broadcast(
            f"server-events:{server_id}",
            {
                "type": "member:profile_updated",
                "payload": {
                    "server_id": str(server_id),
                    "user": {
                        "id": str(current_user.id),
                        "username": current_user.username,
                        "avatar_url": current_user.avatar_url,
                    },
                },
            },
        )


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
async def create_user(payload: RegisterRequest, db: DbDep) -> UserOut:
    user = await register_user(payload, db)
    return UserOut.model_validate(user)


@router.get("/me", response_model=UserOut)
async def get_me(current_user: CurrentUserDep) -> UserOut:
    return UserOut.model_validate(current_user)


@router.patch("/me", response_model=UserOut)
async def update_me(payload: UserUpdateRequest, db: DbDep, current_user: CurrentUserDep) -> UserOut:
    if payload.username:
        next_username = payload.username.strip()
        if next_username != current_user.username:
            username_exists = await db.scalar(
                select(User.id).where(
                    User.username == next_username,
                    User.id != current_user.id,
                )
            )
            if username_exists:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Bu kullanici adi zaten kullaniliyor.",
                )

        current_user.username = next_username

    if payload.avatar_url is not None:
        current_user.avatar_url = payload.avatar_url.strip() or None

    if payload.banner_url is not None:
        current_user.banner_url = payload.banner_url.strip() or None

    if payload.accent_color is not None:
        next_color = payload.accent_color.strip() or None
        current_user.accent_color = next_color

    await db.commit()
    await db.refresh(current_user)
    await _broadcast_member_profile_updated(db, current_user)
    return UserOut.model_validate(current_user)


@router.post("/me/avatar")
async def upload_my_avatar(
    request: Request,
    db: DbDep,
    current_user: CurrentUserDep,
    file: UploadFile = File(...),
) -> dict[str, str]:
    extension = ALLOWED_AVATAR_MIME_TYPES.get(file.content_type or "")
    if extension is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Sadece JPG, PNG, WEBP veya GIF formatinda avatar yukleyebilirsin.",
        )

    content = await file.read(MAX_AVATAR_SIZE_BYTES + 1)
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bos dosya yuklenemez.",
        )

    if len(content) > MAX_AVATAR_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Avatar boyutu en fazla 5MB olabilir.",
        )

    AVATAR_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{current_user.id}_{uuid4().hex}.{extension}"
    saved_file = AVATAR_DIR / filename
    saved_file.write_bytes(content)

    previous_avatar_url = current_user.avatar_url
    avatar_url = f"{str(request.base_url).rstrip('/')}/media/avatars/{filename}"
    current_user.avatar_url = avatar_url
    await db.commit()
    await db.refresh(current_user)

    await _broadcast_member_profile_updated(db, current_user)

    _remove_previous_avatar_if_local(previous_avatar_url)

    return {"avatar_url": avatar_url}


@router.post("/me/password", status_code=status.HTTP_204_NO_CONTENT)
async def update_my_password(
    payload: UserPasswordUpdateRequest,
    db: DbDep,
    current_user: CurrentUserDep,
) -> None:
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mevcut sifren hatali.",
        )

    if payload.current_password == payload.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Yeni sifre mevcut sifre ile ayni olamaz.",
        )

    current_user.password_hash = hash_password(payload.new_password)
    await db.commit()


@router.delete("/me")
async def delete_me(db: DbDep, current_user: CurrentUserDep) -> dict[str, str]:
    # Hard-delete account so user and related rows are removed from the database.
    await db.delete(current_user)
    await db.commit()
    return {"detail": "Account deleted successfully"}
