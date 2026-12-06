# Pulse Community – Discord-like Chat Platform

A full-stack, real-time community platform inspired by Discord: servers, text channels,
voice channels, roles and moderation, built with **Next.js** and **FastAPI**.

## Features

- **Accounts** – register / log in with e-mail or Google, password reset, profile with avatar and appearance settings
- **Servers** – create public or private servers, invite links, discover public servers
- **Channels** – categories, text channels and voice channels
- **Real-time chat** – messages, typing indicator and online presence over WebSockets
- **Voice** – voice channels with WebRTC (the backend handles signaling: offer / answer / ICE candidates)
- **Roles & permissions** – role-based access control per server
- **Moderation** – moderation tools for server owners and moderators
- **Search** – search across servers and messages

## Tech stack

| Part | Technologies |
|---|---|
| Frontend | Next.js (App Router), React, TypeScript, Tailwind CSS |
| Backend | Python, FastAPI, SQLAlchemy, PostgreSQL |
| Real-time | WebSocket, WebRTC |
| Tooling | Docker, Git |

Developed with Claude Code as an AI coding agent; I defined the features, the architecture and tested the app.

## Project structure

```
backend/    FastAPI app (api/, models/, schemas/, services/, websocket/) + Alembic migrations
frontend/   Next.js app (app/, components/, features/, hooks/, lib/)
```

## Running locally

**Requirements:** Python 3.12, Node.js 20+, PostgreSQL

**Backend**

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env              # then set DATABASE_URL and the secret key
alembic upgrade head
uvicorn app.main:app --reload     # http://localhost:8000  (health check: /health)
```

**Frontend**

```bash
cd frontend
npm install
npm run dev                       # http://localhost:3000
```

More details: [backend/README.md](backend/README.md) · [frontend/README.md](frontend/README.md)
