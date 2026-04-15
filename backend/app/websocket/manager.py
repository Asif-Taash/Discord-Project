from collections import defaultdict

from fastapi import WebSocket
from starlette.websockets import WebSocketState


class ConnectionManager:
    def __init__(self) -> None:
        self.rooms: dict[str, set[WebSocket]] = defaultdict(set)

    async def connect(self, room: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self.rooms[room].add(websocket)

    def disconnect(self, room: str, websocket: WebSocket) -> None:
        connections = self.rooms.get(room)
        if not connections:
            return

        connections.discard(websocket)
        if not connections:
            self.rooms.pop(room, None)

    async def broadcast(self, room: str, payload: dict) -> None:
        stale_connections: list[WebSocket] = []

        for connection in list(self.rooms.get(room, set())):
            if (
                connection.client_state == WebSocketState.DISCONNECTED
                or connection.application_state == WebSocketState.DISCONNECTED
            ):
                stale_connections.append(connection)
                continue

            try:
                await connection.send_json(payload)
            except RuntimeError:
                stale_connections.append(connection)
            except Exception:
                stale_connections.append(connection)

        for stale_connection in stale_connections:
            self.disconnect(room, stale_connection)


chat_manager = ConnectionManager()
presence_manager = ConnectionManager()
voice_manager = ConnectionManager()
server_event_manager = ConnectionManager()
