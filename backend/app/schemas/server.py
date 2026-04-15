from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ServerCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=255)
    is_public: bool = Field(default=False)


class ServerUpdateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    is_public: bool


class ServerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    description: str | None
    owner_id: UUID
    is_public: bool
    created_at: datetime


class ServerDetailOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    description: str | None
    owner_id: UUID
    is_public: bool
    created_at: datetime


class ServerMemberOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: UUID
    nickname: str | None
    member_role: str
    joined_at: datetime


class ServerMemberWithUserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: UUID
    username: str
    avatar_url: str | None = None
    nickname: str | None
    member_role: str
    joined_at: datetime


class CategoryCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    position: int = 0


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    server_id: UUID
    name: str
    position: int


class ChannelCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    category_id: UUID | None = None
    topic: str | None = Field(default=None, max_length=255)
    is_voice: bool = False
    position: int = 0


class ChannelUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    category_id: UUID | None = None


class ChannelOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    server_id: UUID
    category_id: UUID | None
    name: str
    topic: str | None
    is_voice: bool
    position: int


class RoleCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=64)
    color: int = 0x5865F2


class RoleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    server_id: UUID
    name: str
    color: int
    is_default: bool


class PermissionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str | None


class SetMemberRoleRequest(BaseModel):
    member_role: str = Field(pattern="^(owner|admin|member)$")
