from collections import defaultdict
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from starlette.websockets import WebSocketState

from app.websocket.manager import voice_manager

router = APIRouter(tags=["signaling"])
logger = logging.getLogger(__name__)

voice_room_members: dict[str, dict[str, dict]] = defaultdict(dict)
room_user_sockets: dict[str, dict[str, set[WebSocket]]] = defaultdict(
    lambda: defaultdict(set)
)
socket_identity: dict[WebSocket, tuple[str, str | None]] = {}


def _normalize_event(raw_event: object) -> str:
    event = str(raw_event or "").strip().lower().replace("_", "-")
    aliases = {
        "join": "room-join",
        "leave": "room-leave",
        "toggle-mic": "toggle-mic",
        "toggle-camera": "toggle-camera",
        "ice-candidate": "ice-candidate",
    }
    return aliases.get(event, event)


def _build_member_state(payload: dict) -> dict:
    return {
        "user_id": str(payload.get("user_id") or ""),
        "username": str(payload.get("username") or "Unknown"),
        "is_muted": bool(payload.get("is_muted", True)),
        "is_video_enabled": bool(payload.get("is_video_enabled", False)),
        "is_screen_sharing": bool(payload.get("is_screen_sharing", False)),
    }


async def _safe_send(websocket: WebSocket, payload: dict) -> bool:
    if (
        websocket.client_state == WebSocketState.DISCONNECTED
        or websocket.application_state == WebSocketState.DISCONNECTED
    ):
        return False
    try:
        await websocket.send_json(payload)
        return True
    except Exception:
        return False


async def _broadcast_room_state(room: str) -> None:
    payload = {
        "event": "room_state",
        "members": list(voice_room_members.get(room, {}).values()),
    }
    for websocket in list(voice_manager.rooms.get(room, set())):
        await _safe_send(websocket, payload)


def _register_user_socket(room: str, user_id: str, websocket: WebSocket) -> None:
    room_user_sockets[room][user_id].add(websocket)
    socket_identity[websocket] = (room, user_id)


async def _remove_user_from_room(room: str, user_id: str, *, broadcast_leave: bool) -> None:
    if user_id in room_user_sockets[room]:
        sockets = list(room_user_sockets[room][user_id])
        for socket in sockets:
            socket_identity[socket] = (room, None)
        room_user_sockets[room].pop(user_id, None)

    had_member = voice_room_members[room].pop(user_id, None) is not None
    if broadcast_leave and had_member:
        await voice_manager.broadcast(
            room,
            {
                "event": "room_leave",
                "user_id": user_id,
            },
        )

    if not room_user_sockets[room]:
        room_user_sockets.pop(room, None)
    if not voice_room_members[room]:
        voice_room_members.pop(room, None)


async def _remove_user_from_other_rooms(user_id: str, target_room: str) -> list[str]:
    previous_rooms = sorted(
        room
        for room, members in voice_room_members.items()
        if room != target_room and user_id in members
    )

    for previous_room in previous_rooms:
        await _remove_user_from_room(previous_room, user_id, broadcast_leave=True)
        await _broadcast_room_state(previous_room)

    return previous_rooms


async def _send_room_state(websocket: WebSocket, room: str) -> None:
    await _safe_send(
        websocket,
        {
            "event": "room_state",
            "members": list(voice_room_members.get(room, {}).values()),
        },
    )


async def _route_signaling(room: str, websocket: WebSocket, payload: dict) -> None:
    event = _normalize_event(payload.get("event"))
    target_user_id = str(payload.get("target_user_id") or "")
    source_user_id = str(payload.get("user_id") or "")

    normalized_payload = {
        **payload,
        "event": "ice_candidate" if event == "ice-candidate" else event.replace("-", "_"),
    }
    if source_user_id:
        normalized_payload["user_id"] = source_user_id

    if target_user_id and target_user_id in room_user_sockets[room]:
        delivered = False
        for target_socket in list(room_user_sockets[room][target_user_id]):
            if target_socket is websocket:
                continue
            delivered = await _safe_send(target_socket, normalized_payload) or delivered
        if delivered:
            return

    await voice_manager.broadcast(room, normalized_payload)


@router.websocket("/ws/voice/{channel_id}")
async def voice_signaling_socket(channel_id: str, websocket: WebSocket) -> None:
    room = f"voice:{channel_id}"
    await websocket.accept()
    voice_manager.rooms[room].add(websocket)
    socket_identity[websocket] = (room, None)
    await _send_room_state(websocket, room)

    logger.debug("Voice websocket connected", extra={"room": room})

    try:
        while True:
            payload = await websocket.receive_json()
            event = _normalize_event(payload.get("event"))

            if event == "room-join":
                user_id = str(payload.get("user_id") or "")
                if not user_id:
                    continue

                await _remove_user_from_other_rooms(user_id, room)
                voice_room_members[room][user_id] = _build_member_state(payload)
                _register_user_socket(room, user_id, websocket)

                await _broadcast_room_state(room)
                await voice_manager.broadcast(room, {"event": "room_join", **voice_room_members[room][user_id]})
                continue

            if event == "room-leave":
                requested_user_id = str(payload.get("user_id") or "")
                _, identity_user_id = socket_identity.get(websocket, (room, None))
                leave_user_id = requested_user_id or identity_user_id or ""
                if leave_user_id:
                    await _remove_user_from_room(room, leave_user_id, broadcast_leave=True)
                    await _broadcast_room_state(room)
                continue

            if event in {"voice-presence", "toggle-mic", "toggle-camera", "screen-share-start", "screen-share-stop"}:
                user_id = str(payload.get("user_id") or "")
                if user_id and user_id in voice_room_members[room]:
                    member = voice_room_members[room][user_id]

                    if event == "toggle-mic":
                        if "mic_enabled" in payload:
                            member["is_muted"] = not bool(payload.get("mic_enabled"))
                        else:
                            member["is_muted"] = bool(payload.get("is_muted", member["is_muted"]))
                    elif event == "toggle-camera":
                        if "camera_enabled" in payload:
                            member["is_video_enabled"] = bool(payload.get("camera_enabled"))
                        else:
                            member["is_video_enabled"] = bool(
                                payload.get("is_video_enabled", member["is_video_enabled"])
                            )
                    elif event == "screen-share-start":
                        member["is_screen_sharing"] = True
                    elif event == "screen-share-stop":
                        member["is_screen_sharing"] = False
                    else:
                        member["is_muted"] = bool(payload.get("is_muted", member["is_muted"]))
                        member["is_video_enabled"] = bool(
                            payload.get("is_video_enabled", member["is_video_enabled"])
                        )
                        member["is_screen_sharing"] = bool(
                            payload.get("is_screen_sharing", member["is_screen_sharing"])
                        )

                    await voice_manager.broadcast(room, {"event": "voice_presence", **member})
                continue

            if event in {"offer", "answer", "ice-candidate"}:
                await _route_signaling(room, websocket, payload)
                continue

    except WebSocketDisconnect:
        logger.debug("Voice websocket disconnected", extra={"room": room})
    finally:
        identity = socket_identity.pop(websocket, None)
        if identity:
            leave_room, leave_user_id = identity
            if leave_user_id:
                user_sockets = room_user_sockets[leave_room].get(leave_user_id)
                if user_sockets is not None:
                    user_sockets.discard(websocket)
                    if not user_sockets:
                        room_user_sockets[leave_room].pop(leave_user_id, None)
                        voice_room_members[leave_room].pop(leave_user_id, None)
                        await voice_manager.broadcast(
                            leave_room,
                            {
                                "event": "room_leave",
                                "user_id": leave_user_id,
                            },
                        )
                        await _broadcast_room_state(leave_room)

                if not room_user_sockets[leave_room]:
                    room_user_sockets.pop(leave_room, None)
                if not voice_room_members[leave_room]:
                    voice_room_members.pop(leave_room, None)

        voice_manager.disconnect(room, websocket)
