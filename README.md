# Apex Chat

A real-time, WhatsApp-inspired messaging web app built with **React**, **Vite**, **Supabase** (Auth, Postgres, Storage, Realtime), **WebRTC**, and **Cloudflare Pages**.

No separate Node.js server required.

## Features

- **Real Authentication**: Email + password sign in and account creation with username & display name via **Supabase Auth** (Row-Level Security, zero demo accounts).
- **Real-Time Messaging & Presence**: Instant message sync (`postgres_changes`), typing indicators (Realtime Broadcast), online indicators (Realtime Presence), and read receipts (`mark_read` RPC).
- **Media & Status**: Photo uploads directly to **Supabase Storage** (`chat-media` bucket with signed URLs) and Status updates (`statuses` table).
- **Live WebRTC Voice & Video Calling**: Peer-to-peer `RTCPeerConnection` calls signaled over **Supabase Realtime Broadcast** (`rtc:<userId>`), with incoming Answer/Decline UI, real mute & camera toggles, and optional persistent call logs (`supabase/schema.sql`).
- **Push Notifications**: Service Worker (`public/sw.js`) + browser `Notification` API for background messages and incoming calls.
- **UI Polish**: Classic Light & Midnight Dark modes, 6 wallpaper presets, emoji picker, message search, starred messages, group chats, and responsive mobile split view.

## Setup

### 1. Supabase (one-time)
Run `supabase/schema.sql` in your Supabase dashboard (**SQL Editor → New query → Run**) if you want persistent call logs (`apex_calls`) and the `about` bio column. It is safe and idempotent alongside the existing `pulse-chat` schema.

In **Supabase → Authentication → URL Configuration → Redirect URLs**, add your deployed Cloudflare Pages URL (e.g. `https://apex-chat.pages.dev`).

### 2. Environment Variables
Set in `.env.production` (already configured with the public publishable key) and/or in **Cloudflare Pages → Settings → Environment variables**:

- `VITE_SUPABASE_URL` — Your Supabase project URL
- `VITE_SUPABASE_ANON_KEY` — Your public anon / publishable key (**never** use `service_role` in the browser)

### 3. Local Development
```bash
npm install
npm run dev
```

### 4. Deploy to Cloudflare Pages
Connect **`iniakinpelu2020-oss/apex-chat`** in Cloudflare Dashboard (**Workers & Pages → Create → Pages → Connect to Git**):
- **Framework preset**: `Vite`
- **Build command**: `npm run build`
- **Build output directory**: `dist`

Every push to `main` deploys automatically.
