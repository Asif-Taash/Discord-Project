from datetime import UTC, datetime, timedelta
from typing import Any

from jose import JWTError, jwt
from jose.exceptions import ExpiredSignatureError
from passlib.context import CryptContext

from app.core.config import get_settings

pwd_context = CryptContext(schemes=["pbkdf2_sha256"], deprecated="auto")


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    return pwd_context.verify(password, hashed_password)


def _build_token(subject: str, token_type: str, expires_delta: timedelta) -> str:
    settings = get_settings()
    now = datetime.now(UTC)
    payload: dict[str, Any] = {
        "sub": subject,
        "type": token_type,
        "iat": int(now.timestamp()),
        "exp": int((now + expires_delta).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def create_access_token(subject: str) -> str:
    settings = get_settings()
    return _build_token(subject=subject, token_type="access", expires_delta=timedelta(minutes=settings.access_token_expire))


def create_refresh_token(subject: str) -> str:
    settings = get_settings()
    return _build_token(subject=subject, token_type="refresh", expires_delta=timedelta(days=settings.refresh_token_expire_days))


def create_password_reset_token(subject: str) -> str:
    settings = get_settings()
    return _build_token(
        subject=subject,
        token_type="password_reset",
        expires_delta=timedelta(minutes=settings.password_reset_expire_minutes),
    )


def decode_token(token: str) -> dict[str, Any]:
    settings = get_settings()
    try:
        return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    except ExpiredSignatureError as exc:
        raise ValueError("Token has expired") from exc
    except JWTError as exc:
        raise ValueError("Invalid token") from exc


def decode_password_reset_token(token: str) -> str:
    payload = decode_token(token)
    if payload.get("type") != "password_reset":
        raise ValueError("Invalid reset token type")

    sub = payload.get("sub")
    if not sub:
        raise ValueError("Invalid reset token payload")

    return str(sub)
