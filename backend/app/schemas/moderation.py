from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class BanRequest(BaseModel):
    user_id: UUID
    reason: str | None = Field(default=None, max_length=255)
    expires_at: datetime | None = None


class MuteRequest(BaseModel):
    user_id: UUID
    reason: str | None = Field(default=None, max_length=255)
    expires_at: datetime | None = None


class BanOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    server_id: UUID
    user_id: UUID
    reason: str | None


class MuteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    server_id: UUID
    user_id: UUID
    reason: str | None
