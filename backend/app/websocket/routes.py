from collections import defaultdict

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from app.core.security import decode_token

from app.websocket.manager import chat_manager, presence_manager, server_event_manager

router = APIRouter(tags=["websocket"])
presence_counts: dict[str, int] = defaultdict(int)


def _mark_presence(user_id: str) -> bool:
    presence_counts[user_id] += 1
    return presence_counts[user_id] == 1


def _unmark_presence(user_id: str) -> bool:
    if user_id not in presence_counts:
        return False

    next_count = presence_counts[user_id] - 1
    if next_count <= 0:
        presence_counts.pop(user_id, None)
        return True

    presence_counts[user_id] = next_count
    return False


async def _broadcast_presence(user_id: str, status: str) -> None:
    for room in list(presence_manager.rooms.keys()):
        if not room.startswith("presence:"):
            continue
        if room == "presence:global":
            continue
        room_server_id = room.split(":", maxsplit=1)[1]
        await presence_manager.broadcast(
            room,
            {
                "type": "presence:update",
                "payload": {
                    "server_id": room_server_id,
                    "user_id": user_id,
                    "status": status,
                },
            },
        )


@router.websocket("/ws/presence")
async def account_presence_socket(
    websocket: WebSocket,
    access_token: str | None = Query(default=None),
) -> None:
    if not access_token:
        await websocket.close(code=1008)
        return

    try:
        payload = decode_token(access_token)
    except ValueError:
        await websocket.close(code=1008)
        return

    user_id = payload.get("sub")
    if not user_id:
        await websocket.close(code=1008)
        return

    room = "presence:global"
    await presence_manager.connect(room, websocket)
    became_active = _mark_presence(str(user_id))
    if became_active:
        await _broadcast_presence(str(user_id), "active")

    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        became_inactive = _unmark_presence(str(user_id))
        if became_inactive:
            await _broadcast_presence(str(user_id), "inactive")
        presence_manager.disconnect(room, websocket)



@router.websocket("/ws/servers/{server_id}/channels/{channel_id}")
async def chat_socket(server_id: str, channel_id: str, websocket: WebSocket) -> None:
    room = f"chat:{server_id}:{channel_id}"
    await chat_manager.connect(room, websocket)
    try:
        while True:
            payload = await websocket.receive_json()
            await chat_manager.broadcast(room, payload)
    except WebSocketDisconnect:
        chat_manager.disconnect(room, websocket)


@router.websocket("/ws/presence/{server_id}")
async def presence_socket(
    server_id: str,
    websocket: WebSocket,
    access_token: str | None = Query(default=None),
) -> None:
    if not access_token:
        await websocket.close(code=1008)
        return

    try:
        payload = decode_token(access_token)
    except ValueError:
        await websocket.close(code=1008)
        return

    user_id = payload.get("sub")
    if not user_id:
        await websocket.close(code=1008)
        return

    room = f"presence:{server_id}"
    await presence_manager.connect(room, websocket)
    became_active = _mark_presence(str(user_id))
    if became_active:
        await _broadcast_presence(str(user_id), "active")

    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        became_inactive = _unmark_presence(str(user_id))
        if became_inactive:
            await _broadcast_presence(str(user_id), "inactive")
        presence_manager.disconnect(room, websocket)


@router.websocket("/ws/servers/{server_id}/events")
async def server_events_socket(server_id: str, websocket: WebSocket) -> None:
    room = f"server-events:{server_id}"
    await server_event_manager.connect(room, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        server_event_manager.disconnect(room, websocket)
