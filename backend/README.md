# Discord Backend (FastAPI + PostgreSQL)

## 1) Setup

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

## 2) Run API

```bash
uvicorn app.main:app --reload
```

Health check:

`GET /health`

## 3) Database tables and Alembic

On a new database the tables are created automatically on first start (`AUTO_CREATE_TABLES=true`).
The Alembic migrations (002-005) only upgrade databases that were created by an older version of the app:

```bash
alembic upgrade head
```

## 4) Docker

```bash
docker build -t discord-backend .
docker run --rm -p 8000:8000 --env-file .env discord-backend
```

## 5) Main endpoint groups

- /api/v1/auth
- /api/v1/users
- /api/v1/servers
- /api/v1/servers/{server_id}/categories
- /api/v1/servers/{server_id}/channels
- /api/v1/servers/{server_id}/roles
- /api/v1/channels/{channel_id}/messages
- /api/v1/servers/{server_id}/moderation
- /api/v1/search

## 6) WebSocket routes

- /ws/servers/{server_id}/channels/{channel_id} (message realtime)
- /ws/presence/{server_id} (presence)
- /ws/voice/{channel_id} (WebRTC signaling: room_join, room_leave, offer, answer, ice_candidate, voice_presence)
