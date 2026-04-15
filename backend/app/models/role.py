from sqlalchemy import ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin
from app.models.server import member_roles, role_permissions


class Role(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "roles"

    server_id: Mapped[UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("servers.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(64), nullable=False)
    color: Mapped[int] = mapped_column(Integer, default=0x5865F2, nullable=False)
    is_default: Mapped[bool] = mapped_column(default=False, nullable=False)

    server = relationship("Server", back_populates="roles")
    permissions = relationship("Permission", secondary=role_permissions, back_populates="roles")
    members = relationship("ServerMember", secondary=member_roles, back_populates="roles")


class Permission(Base):
    __tablename__ = "permissions"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(String(255), nullable=True)

    roles = relationship("Role", secondary=role_permissions, back_populates="permissions")


DEFAULT_PERMISSIONS = [
    "view_channel",
    "send_message",
    "delete_message",
    "manage_server",
    "manage_roles",
    "ban_member",
    "mute_member",
    "join_voice",
    "share_camera",
    "share_screen",
]
