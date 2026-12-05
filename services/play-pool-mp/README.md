# Play Pool MP (Phase 8)

Private online multiplayer service. **Server owns GameSession**; browsers are not trusted for settlement.

This copy lives under the **FrontEnd / FrontRangeHub** repo so Render can deploy it with access to `src/components/tenball/session`.

## Local

```bash
cd services/play-pool-mp
npm install
npm run smoke:session
npm run dev              # HTTP + WS on :3091
```

FrontEnd `.env.local`:

```
VITE_PLAY_POOL_MP_URL=http://127.0.0.1:3091
```

## Production (Render)

1. In [Render](https://dashboard.render.com): **New → Web Service**
2. Connect **FRBCAPL/FrontRangeHub**
3. Settings:
   - **Name:** `frph-play-pool-mp`
   - **Root Directory:** *(repo root / leave blank)*
   - **Build Command:** `cd services/play-pool-mp && npm ci`
   - **Start Command:** `cd services/play-pool-mp && npm start`
   - **Health Check Path:** `/health`
4. Env vars:
   - `NODE_ENV=production`
   - `PLAY_POOL_MP_ALLOW_DEV_AUTH=1` (dev tokens until Supabase JWT is wired)
5. Confirm `https://frph-play-pool-mp.onrender.com/health` returns JSON.
6. Rebuild/redeploy the static FrontEnd (`.env.production` already sets `VITE_PLAY_POOL_MP_URL`).

Or apply Blueprint: `render-play-pool-mp.yaml` at the FrontEnd repo root.

Free tier sleeps when idle — the lobby wakes `/health` before opening the WebSocket (first connect can take ~30–60s).

## HTTP / WS

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/health` | no | service + session import status |
| POST | `/rooms` | Bearer | create private room |
| POST | `/rooms/join` | Bearer | join by `code` |
| WS | `/ws?token=dev:user` | query | room channel + command proxy |
