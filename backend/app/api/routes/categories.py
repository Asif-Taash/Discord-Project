from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select

from app.api.deps import CurrentUserDep, DbDep
from app.models.server import MemberRole
from app.models.category import Category
from app.schemas.server import CategoryCreateRequest, CategoryOut
from app.services.rbac_service import require_server_membership, require_server_role
from app.websocket.manager import server_event_manager

router = APIRouter(prefix="/servers/{server_id}/categories", tags=["categories"])
MAX_CATEGORIES_PER_SERVER = 6


@router.post("", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
async def create_category(server_id: str, payload: CategoryCreateRequest, db: DbDep, current_user: CurrentUserDep) -> CategoryOut:
    await require_server_role(
        db,
        server_id,
        current_user.id,
        {MemberRole.OWNER, MemberRole.ADMIN},
    )

    current_count = await db.scalar(
        select(func.count())
        .select_from(Category)
        .where(Category.server_id == server_id)
    )
    if int(current_count or 0) >= MAX_CATEGORIES_PER_SERVER:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Bu sunucuda en fazla {MAX_CATEGORIES_PER_SERVER} kategori olusturabilirsin.",
        )

    category = Category(server_id=server_id, name=payload.name, position=payload.position)
    db.add(category)
    await db.commit()
    await db.refresh(category)
    category_out = CategoryOut.model_validate(category)
    await server_event_manager.broadcast(
        f"server-events:{server_id}",
        {
            "type": "category:created",
            "payload": {
                "server_id": str(server_id),
                "category": category_out.model_dump(mode="json"),
            },
        },
    )
    return category_out


@router.get("", response_model=list[CategoryOut])
async def list_categories(server_id: str, db: DbDep, current_user: CurrentUserDep) -> list[CategoryOut]:
    await require_server_membership(db, server_id, current_user.id)
    result = await db.scalars(select(Category).where(Category.server_id == server_id).order_by(Category.position.asc()))
    return [CategoryOut.model_validate(item) for item in result.all()]


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_category(
    server_id: str,
    category_id: str,
    db: DbDep,
    current_user: CurrentUserDep,
) -> None:
    await require_server_role(
        db,
        server_id,
        current_user.id,
        {MemberRole.OWNER, MemberRole.ADMIN},
    )

    category = await db.scalar(
        select(Category).where(
            Category.server_id == server_id,
            Category.id == category_id,
        )
    )

    if not category:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kategori bulunamadi",
        )

    await db.delete(category)
    await db.commit()
    await server_event_manager.broadcast(
        f"server-events:{server_id}",
        {
            "type": "category:deleted",
            "payload": {
                "server_id": str(server_id),
                "category_id": str(category_id),
            },
        },
    )
