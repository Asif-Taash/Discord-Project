# Frontend - Pulse Community

## Stack

- Next.js (App Router)
- TypeScript
- Tailwind CSS v4
- Zustand
- TanStack Query
- Framer Motion
- WebSocket + WebRTC hooks

## Folder Architecture

- src/app
- src/components
- src/features
- src/hooks
- src/lib
- src/store
- src/types
- src/styles

## Run

1. Install dependencies

npm install

2. Create env file

copy .env.example .env.local

3. Start dev server

npm run dev

4. Build for production

npm run build

## Main Routes

- /login
- /register
- /dashboard
- /server/[serverId]
- /channel/[serverId]/[channelId]
- /settings
- /moderation

## Cloudflare Compatibility

Uses NEXT_PUBLIC_API_URL and NEXT_PUBLIC_WS_URL for runtime endpoint configuration.
