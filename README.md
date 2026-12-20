# Dreamly5 JioTV EPG — Cloudflare Pages + React/Vite

## Deploy to Cloudflare Pages
1. Upload this project to a GitHub repository.
2. In Cloudflare Dashboard, open Workers & Pages → Create → Pages → Connect to Git.
3. Set build command to `npm run build`.
4. Set build output directory to `dist`.
5. Set root directory to `/` (repository root).
6. Deploy. The `functions/` directory must remain at the repository root, beside `src/` and `dist/`.
7. After deployment, test `/api/health`, then `/api/epg/channels`.

Cloudflare Pages automatically deploys files under `functions/` as Pages Functions. Do not move `functions/` inside `dist/`.

## Local development
```bash
npm install
npm run dev
```
This starts Vite only; API routes are not emulated by the Vite dev server. For local Pages Functions testing:
```bash
npm run pages:dev
```
This builds the app then starts Wrangler Pages dev. Use the local URL printed by Wrangler.

## API
- `GET /api/health`
- `GET /api/epg/channels`
- `GET /api/epg/:channelId`
- `GET /api/epg/:channelId?date=YYYY-MM-DD`
- `GET /api/epg/:channelId/now`
- `GET /api/epg/:channelId/next`

## Upstream note
JioTV endpoints are not a guaranteed public API. They can change or reject requests, and the exact JSON schema may differ. This project includes defensive parsing for common field names, but successful deployment does not guarantee the upstream JioTV service will authorize the request or return the expected schema. If `/api/epg/channels` returns 502, inspect its JSON error and verify the live JioTV endpoint/response. Do not put private tokens or credentials in frontend code.


## Daily automatic EPG update (Cloudflare R2 + Cron Worker)

This project includes a separate Cloudflare Worker that downloads the community JioTV XMLTV gzip feed once every day and stores the latest file in the same R2 bucket used by Pages Functions. The scheduled trigger is `30 2 * * *` (02:30 UTC / 08:00 India Standard Time). It validates the download before replacing the cached file. The EPG API checks the cached XMLTV first and falls back to the JioTV JSON endpoint when no matching XMLTV channel is found.

### One-time Cloudflare setup

1. Create the R2 bucket: `npx wrangler r2 bucket create dreamly5-epg-cache`.
2. Deploy the Pages site with the R2 binding in the root `wrangler.toml` (`EPG_BUCKET` → `dreamly5-epg-cache`). If using the dashboard, add an R2 binding named `EPG_BUCKET` to the Pages project and select this bucket.
3. Deploy the scheduled Worker: `npm run deploy:updater`. It uses `epg-cron/wrangler.toml` and the same R2 bucket.
4. Set a secret for the optional manual refresh endpoint: `npx wrangler secret put CRON_SECRET --config epg-cron/wrangler.toml`. Enter a long random value.
5. Run the first refresh manually: `curl -X POST https://YOUR-WORKER.YOUR-SUBDOMAIN.workers.dev/refresh -H "Authorization: Bearer YOUR_CRON_SECRET"`. Or wait for the next daily scheduled run.
6. Check `GET /api/epg/xmltv-status` on the Pages site to see the latest refresh timestamp and status.

### Notes

- The updater runs daily at 08:00 IST. Cloudflare Cron schedules use UTC.
- `https://avkb.short.gy/jioepg.xml.gz` is a community-maintained feed, not an official JioTV service. Availability, channel IDs, freshness and reuse permissions can change.
- XMLTV channel IDs must match the JioTV channel ID (or end with the same numeric ID) for the cached XMLTV schedule to be used. Otherwise the API falls back to the existing JioTV per-channel endpoint.
- A successful Worker deployment does not guarantee the upstream feed is reachable. Check Worker logs and `/api/epg/xmltv-status`.
- R2 binding name must be exactly `EPG_BUCKET` in both the Pages project and the scheduled Worker.
