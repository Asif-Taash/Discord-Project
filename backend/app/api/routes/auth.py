import logging
from datetime import UTC, datetime, timedelta
import json
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from fastapi import APIRouter, HTTPException, Query, status
from fastapi.responses import RedirectResponse
from jose import jwt

from app.api.deps import DbDep
from app.core.config import get_settings
from app.core.security import create_access_token, create_refresh_token, decode_token
from app.schemas.auth import (
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TokenPair,
)
from app.schemas.user import UserOut
from app.services.auth_service import (
    create_forgot_password_token,
    login_or_register_google_user,
    login_user,
    register_user,
    reset_password_with_token,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()


def _create_google_state(mode: str) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": "google-oauth",
        "type": "google_oauth_state",
        "mode": mode,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=10)).timestamp()),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def _exchange_google_code(code: str) -> dict:
    form_data = urlencode(
        {
            "code": code,
            "client_id": settings.google_client_id,
            "client_secret": settings.google_client_secret,
            "redirect_uri": settings.google_oauth_redirect_uri,
            "grant_type": "authorization_code",
        }
    ).encode("utf-8")

    request = Request(
        "https://oauth2.googleapis.com/token",
        data=form_data,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )

    with urlopen(request, timeout=10) as response:
        raw = response.read().decode("utf-8")
        return json.loads(raw)


def _fetch_google_userinfo(access_token: str) -> dict:
    request = Request(
        "https://www.googleapis.com/oauth2/v3/userinfo",
        headers={"Authorization": f"Bearer {access_token}"},
        method="GET",
    )

    with urlopen(request, timeout=10) as response:
        raw = response.read().decode("utf-8")
        return json.loads(raw)


def _frontend_callback_url(**params: str) -> str:
    base = settings.frontend_base_url.rstrip("/")
    query = urlencode(params)
    return f"{base}/google/callback?{query}"


def _frontend_login_url(error: str | None = None) -> str:
    base = settings.frontend_base_url.rstrip("/")
    if not error:
        return f"{base}/login"
    return f"{base}/login?{urlencode({'error': error})}"


@router.post("/register", response_model=UserOut, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, db: DbDep) -> UserOut:
    logger.info("POST /auth/register email=%s", payload.email)
    user = await register_user(payload, db)
    return UserOut.model_validate(user)


@router.post("/login", response_model=TokenPair)
async def login(payload: LoginRequest, db: DbDep) -> TokenPair:
    logger.info("POST /auth/login email=%s", payload.email)
    return await login_user(payload, db)


@router.post("/refresh", response_model=TokenPair)
async def refresh_token(payload: RefreshRequest) -> TokenPair:
    try:
        token_payload = decode_token(payload.refresh_token)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc

    if token_payload.get("type") != "refresh":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")

    sub = token_payload.get("sub")
    return TokenPair(access_token=create_access_token(sub), refresh_token=create_refresh_token(sub))


@router.post("/forgot-password", response_model=ForgotPasswordResponse)
async def forgot_password(payload: ForgotPasswordRequest, db: DbDep) -> ForgotPasswordResponse:
    token = await create_forgot_password_token(payload.email, db)
    if token and settings.expose_reset_token_for_dev:
        return ForgotPasswordResponse(detail="If this email exists, reset instructions were generated.", reset_token=token)

    return ForgotPasswordResponse(detail="If this email exists, reset instructions were generated.")


@router.post("/reset-password")
async def reset_password(payload: ResetPasswordRequest, db: DbDep) -> dict[str, str]:
    await reset_password_with_token(payload.token, payload.new_password, db)
    return {"detail": "Password has been reset successfully"}


@router.get("/google/login")
async def google_login(mode: str = Query(default="login")) -> RedirectResponse:
    if not settings.google_client_id or not settings.google_client_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google OAuth ayarlari yapilandirilmamis.",
        )

    normalized_mode = "register" if mode == "register" else "login"
    state = _create_google_state(normalized_mode)

    auth_url = "https://accounts.google.com/o/oauth2/v2/auth"
    query = urlencode(
        {
            "client_id": settings.google_client_id,
            "redirect_uri": settings.google_oauth_redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "access_type": "online",
            "include_granted_scopes": "true",
            "state": state,
            "prompt": "select_account",
        }
    )

    return RedirectResponse(url=f"{auth_url}?{query}", status_code=status.HTTP_302_FOUND)


@router.get("/google/callback")
async def google_callback(
    db: DbDep,
    code: str | None = Query(default=None),
    state: str | None = Query(default=None),
    error: str | None = Query(default=None),
) -> RedirectResponse:
    if error:
        logger.warning("Google callback returned error=%s", error)
        return RedirectResponse(url=_frontend_login_url("google_iptal"), status_code=status.HTTP_302_FOUND)

    if not code or not state:
        return RedirectResponse(url=_frontend_login_url("google_eksik_parametre"), status_code=status.HTTP_302_FOUND)

    try:
        token_payload = decode_token(state)
        if token_payload.get("type") != "google_oauth_state":
            raise ValueError("Invalid oauth state type")

        token_data = _exchange_google_code(code)
        access_token = token_data.get("access_token")
        if not access_token:
            raise ValueError("Google token response does not include access token")

        profile = _fetch_google_userinfo(str(access_token))
        token_pair = await login_or_register_google_user(profile, db)

        return RedirectResponse(
            url=_frontend_callback_url(
                access_token=token_pair.access_token,
                refresh_token=token_pair.refresh_token,
                token_type=token_pair.token_type,
            ),
            status_code=status.HTTP_302_FOUND,
        )
    except (ValueError, HTTPError, URLError, json.JSONDecodeError):
        logger.exception("Google oauth callback failed")
        return RedirectResponse(url=_frontend_login_url("google_giris_basarisiz"), status_code=status.HTTP_302_FOUND)
