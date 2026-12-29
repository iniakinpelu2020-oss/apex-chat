# Apex Chat

A full-stack, real-time messaging web app inspired by WhatsApp Web, built with **React**, **Vite**, **Express**, **Socket.IO**, **SQLite (`node:sqlite`)**, and **WebRTC**.

## Features

- **Real-Time Backend & Persistence**: Node.js + Express + Socket.IO server backed by Node 22 built-in SQLite (`server/data/apex-chat.sqlite`). Supports real-time message delivery, typing indicators, read receipts, online/last-seen presence, reactions, edits, deletes (sender-only), starring, polls, statuses, and call logs.
- **Authentication & Multi-User Accounts**: Register or sign in with **email or phone number** and password (salted `scrypt` hashing + HMAC-SHA256 JWT tokens). No demo accounts or pre-seeded data.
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

Open `http://localhost:3001` and create your account using an email address or phone number.

### Development Mode

Run the backend and Vite dev server (with `/api` and `/socket.io` proxy) in two terminals:

```bash
npm run server
npm run dev
```

## Environment Variables

**Backend (`server/`):**
- `PORT` — Server port (default: `3001`)
- `JWT_SECRET` — Secret used to sign auth tokens (required for persistent sessions in production)
- `CLIENT_ORIGIN` — Comma-separated allowed CORS origins (e.g. `https://apex-chat.pages.dev`)
- `APEX_DB_PATH` — Custom path for the SQLite database file

**Frontend (Vite):**
- `VITE_API_URL` — Optional backend base URL when hosting the frontend separately on Cloudflare Pages (e.g. `https://api.yourdomain.com`)

## Deployment Notes

- **Cloudflare Pages (frontend static)**: Build command `npm run build`, output directory `dist`, set `VITE_API_URL` to your hosted backend URL.
- **Full-stack Node host** (Fly.io, Render, Railway, VPS): Set `JWT_SECRET` and `CLIENT_ORIGIN`, run `npm run build && npm start` with a persistent volume for `server/data/`.
