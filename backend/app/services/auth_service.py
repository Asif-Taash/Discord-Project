import logging
import re
import secrets

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import create_access_token, create_refresh_token, hash_password, verify_password
from app.models.user import User
from app.schemas.auth import LoginRequest, RegisterRequest, TokenPair

logger = logging.getLogger(__name__)


async def register_user(payload: RegisterRequest, db: AsyncSession) -> User:
    logger.info("Register attempt for email=%s username=%s", payload.email, payload.username)
    email_exists = await db.scalar(select(User.id).where(User.email == payload.email))
    if email_exists:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already exists")

    username_exists = await db.scalar(select(User.id).where(User.username == payload.username))
    if username_exists:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already exists")

    user = User(username=payload.username, email=payload.email, password_hash=hash_password(payload.password))
    db.add(user)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        logger.exception("Register commit failed due to integrity error for email=%s", payload.email)
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="User already exists") from None
    except Exception:
        await db.rollback()
        logger.exception("Register commit failed unexpectedly for email=%s", payload.email)
        raise

    await db.refresh(user)
    logger.info("Register success user_id=%s", user.id)
    return user


async def login_user(payload: LoginRequest, db: AsyncSession) -> TokenPair:
    user = await db.scalar(select(User).where(User.email == payload.email))
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Bu e-posta adresiyle bir hesap bulunamadi.",
        )

    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sifre yanlis. Lutfen tekrar dene.",
        )

    subject = str(user.id)
    return TokenPair(access_token=create_access_token(subject), refresh_token=create_refresh_token(subject))


async def create_forgot_password_token(email: str, db: AsyncSession) -> str | None:
    from app.core.security import create_password_reset_token

    user = await db.scalar(select(User).where(User.email == email))
    if not user:
        logger.info("Forgot password requested for unknown email=%s", email)
        return None

    logger.info("Forgot password token generated for user_id=%s", user.id)
    return create_password_reset_token(str(user.id))


async def reset_password_with_token(token: str, new_password: str, db: AsyncSession) -> None:
    from app.core.security import decode_password_reset_token

    try:
        user_id = decode_password_reset_token(token)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset token") from exc

    user = await db.scalar(select(User).where(User.id == user_id))
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    user.password_hash = hash_password(new_password)
    await db.commit()
    logger.info("Password reset completed for user_id=%s", user.id)


def _normalize_username_candidate(name: str, email: str) -> str:
    base = (name or "").strip() or email.split("@")[0]
    base = re.sub(r"[^a-zA-Z0-9_]", "", base)
    if not base:
        base = "kullanici"

    return base[:24]


async def _build_unique_username(name: str, email: str, db: AsyncSession) -> str:
    candidate = _normalize_username_candidate(name, email)

    for suffix in [""] + [str(i) for i in range(1, 1000)]:
        username = f"{candidate}{suffix}" if suffix else candidate
        exists = await db.scalar(select(User.id).where(User.username == username))
        if not exists:
            return username

    return f"{candidate}{secrets.token_hex(3)}"


async def login_or_register_google_user(profile: dict, db: AsyncSession) -> TokenPair:
    email = str(profile.get("email") or "").strip().lower()
    if not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google hesabi e-posta bilgisi dondurmedi.",
        )

    user = await db.scalar(select(User).where(User.email == email))
    if not user:
        username = await _build_unique_username(
            str(profile.get("name") or ""),
            email,
            db,
        )
        user = User(
            username=username,
            email=email,
            avatar_url=str(profile.get("picture") or "") or None,
            password_hash=hash_password(secrets.token_urlsafe(32)),
        )
        db.add(user)
        try:
            await db.commit()
        except IntegrityError:
            await db.rollback()
            user = await db.scalar(select(User).where(User.email == email))
            if not user:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Google kullanicisi olusturulamadi.",
                ) from None
        else:
            await db.refresh(user)

    if profile.get("picture") and user.avatar_url != profile.get("picture"):
        user.avatar_url = str(profile.get("picture"))
        await db.commit()

    subject = str(user.id)
    return TokenPair(
        access_token=create_access_token(subject),
        refresh_token=create_refresh_token(subject),
    )
