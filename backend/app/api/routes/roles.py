from fastapi import APIRouter, status
from sqlalchemy import select

from app.api.deps import CurrentUserDep, DbDep
from app.models.role import Permission, Role
from app.schemas.server import PermissionOut, RoleCreateRequest, RoleOut

router = APIRouter(prefix="/servers/{server_id}/roles", tags=["roles"])


@router.post("", response_model=RoleOut, status_code=status.HTTP_201_CREATED)
async def create_role(server_id: str, payload: RoleCreateRequest, db: DbDep, current_user: CurrentUserDep) -> RoleOut:
    role = Role(server_id=server_id, name=payload.name, color=payload.color)
    db.add(role)
    await db.commit()
    await db.refresh(role)
    return RoleOut.model_validate(role)


@router.get("", response_model=list[RoleOut])
async def list_roles(server_id: str, db: DbDep, current_user: CurrentUserDep) -> list[RoleOut]:
    result = await db.scalars(select(Role).where(Role.server_id == server_id).order_by(Role.created_at.asc()))
    return [RoleOut.model_validate(item) for item in result.all()]


@router.get("/permissions", response_model=list[PermissionOut])
async def list_permissions(db: DbDep, current_user: CurrentUserDep) -> list[PermissionOut]:
    result = await db.scalars(select(Permission).order_by(Permission.id.asc()))
    return [PermissionOut.model_validate(item) for item in result.all()]
