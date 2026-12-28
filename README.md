# Apex Chat

A fast, responsive messaging web app rebuilt with React and Vite, inspired by WhatsApp Web.

## Features

- **Chats & Groups**: Direct and group conversations, live search, filter pills (`All`, `Unread`, `Favorites`, `Groups`), pinned/archived chats, drafts, and row context menus.
- **Rich Messages**: Text with clickable links, jumbo emojis, photo attachments with lightbox preview, voice notes with interactive waveform playback, document cards, and live polls.
- **Interactions**: Quick & full emoji reactions, reply quotes, message editing, starring, forwarding, copying, deletion, read-receipt checkmarks, typing indicators, simulated auto-replies, and subtle Web Audio chimes.
- **Status, Communities & Calls**: Auto-advancing Status viewer & composer, Communities view, Call log, and interactive voice/video Call overlay.
- **Theming & Settings**: Classic Light & Midnight Dark modes, 6 wallpaper presets, profile editing, and `localStorage` persistence.

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```

## Deploy to Cloudflare Pages

- **Framework preset**: Vite
- **Build command**: `npm run build`
- **Build output directory**: `dist`
