# Apex Chat

A full-stack, real-time messaging web app inspired by WhatsApp Web, built with **React**, **Vite**, **Express**, **Socket.IO**, **SQLite (`node:sqlite`)**, and **WebRTC**.

## Features

- **Real-Time Backend & Persistence**: Node.js + Express + Socket.IO server backed by Node 22 built-in SQLite (`server/data/apex-chat.sqlite`). Supports real-time message delivery, typing indicators, read receipts, online/last-seen presence, reactions, edits, deletes, starring, polls, statuses, and call logs.
- **Authentication & Multi-User Accounts**: Register or sign in with **email or phone number** and password (salted `scrypt` hashing + HMAC-SHA256 JWT tokens).
- **Live WebRTC Voice & Video Calling**: Peer-to-peer `RTCPeerConnection` calls with Socket.IO signaling (`offer`/`answer`/`ICE`), incoming call Answer/Decline UI, real mute & camera track toggles, and graceful fallback when camera/mic devices are unavailable.
- **Push Notifications**: Service Worker (`public/sw.js`) + browser `Notification` API integration for background messages and incoming calls, toggleable inside Settings.
- **Full Messaging UI**: Direct & group chats, search, filter pills, photo attachments with lightbox, voice note recording/waveform playback, document cards, interactive polls, Classic Light & Midnight Dark modes, and 6 wallpaper presets.

## Quick Start (Full-Stack)

Requires **Node.js 22+**.

```bash
npm install
npm run build
npm start
```

Open `http://localhost:3001`.

### Development Mode

Run the backend and Vite dev server (with `/api` and `/socket.io` proxy) in two terminals:

```bash
npm run server
npm run dev
```

### Demo Accounts

All seeded demo accounts use password **`password123`**:
- `amara@apexchat.dev` (Amara Okafor)
- `tunde@apexchat.dev` (Tunde Adeyemi)
- `elena@apexchat.dev` (Elena Rostova)
- `maya@apexchat.dev` (Maya Lin)

Open two browser tabs, sign in as two different accounts, and test live chat, typing indicators, read receipts, polls, and WebRTC calls.

## Environment Variables

- `PORT` — Server port (default: `3001`)
- `JWT_SECRET` — Secret used to sign auth tokens (recommended for production)
- `APEX_DB_PATH` — Custom path for the SQLite database file

## Deployment Notes

- **Cloudflare Pages (frontend static)**: Build command `npm run build`, output directory `dist`. Point `/api` and `/socket.io` to your hosted Node/Socket.IO backend.
- **Full-stack Node host** (Fly.io, Render, Railway, VPS): Run `npm run build && npm start` with a persistent volume for `server/data/`.
