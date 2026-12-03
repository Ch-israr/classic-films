# Classic Films

A legal movie site in a dark streaming layout (hero carousel, latest updates,
recently updated movies and series, genre browsing, detail pages, DMCA page).
Only the **layout** is modelled on a familiar streaming-site pattern — the
content and the model are this site's own, legal ones:

- **100 public-domain classics play in full, free**, from the Internet Archive
  (*Night of the Living Dead*, *Nosferatu*, *Metropolis*, *Charade*,
  *His Girl Friday*, *The General*, and 94 more). The original 16 were
  verified live against `archive.org/metadata` on 2 December 2026; 84 more
  were harvested on 3 December 2026 from the Archive's `feature_films`
  collection sorted by downloads (1920s–1970s, horror, sci-fi, western,
  film noir, comedy and drama), each verified live the same way.
  Each classic plays on its own full watch page (`/watch.html?id=…`)
  with a large native HTML5 `<video>` element streaming the film's MP4
  directly from `archive.org/download/…` (one verified MP4 per film,
  recorded in `public/data/classics.json` as `mp4_url` — see "Watch page"
  below); if the video fails to load, the page shows a link to the film's
  Archive page instead. There is no pop-up/modal player.
- **New movies and series are a TMDB catalogue only.** They never play on
  this site. Each title page shows its rating, overview and runtime, and
  where it streams in the US and UAE — from the Streaming Availability API
  (Movie of the Night, fetched 3 December 2026), with TMDB watch-provider
  data kept as a fallback. Each option shows the service, type
  (subscription / rent / buy / free / add-on), quality and price in local
  currency, with a deep link. Unreleased or cinema-only titles say so
  honestly instead of inventing a provider.
- **No downloads of copyrighted films, no torrents, no piracy links, no
  unlicensed embeds.** Ever.
- **Search covers the whole catalogue** — all 144 titles (100 classics +
  44 unique trending/top movies and series), de-duplicated by TMDB id.
  The Top Movies / Top Shows lists are included, so titles such as The
  Godfather and Breaking Bad are findable, not just the trending ones.
  If the baked catalogue has no movie/show match, the search page asks
  TMDB live (when the server has a TMDB token) and shows up to 12
  results under "From TMDB — live"; opening one fetches its full
  details from TMDB and renders them on the site. Detail pages no
  longer have a "View on TMDB" button — the details live on the site,
  with TMDB attribution kept in the footer.

## Quick start (local)

```bash
npm install
npm start          # serves http://localhost:3000
```

Open http://localhost:3000. The site works with **no API token at all** —
it reads the baked-in catalogue in `public/data/*.json`.

## Environment variables

| Variable | Required? | What it is |
|---|---|---|
| `TMDB_READ_ACCESS_TOKEN` | No | TMDB API Read Access Token (v4 auth) — the long token from TMDB account settings → API. Enables live TMDB lookups through `/api/tmdb/*` and the data refresh script. Without it the site uses baked data and `/api/tmdb/*` answers 503. |
| `RAPIDAPI_KEY` | No | RapidAPI key for the Streaming Availability API (Movie of the Night, free Basic plan: 1,000 requests/month). Used only by `tools/fetch-data.js` to refresh where-to-watch data. Without it the refresh bakes in TMDB watch providers only. |
| `PORT` | No | Port for the Express server (default `3000`). Render injects its own `PORT` — do not set it there. |
| `NODE_ENV` | No | `production` on Render; `development` locally. |

Copy `.env.example` to `.env` for local development. **Never commit `.env`**
and never paste a token into chat, a file, or a log. The short v3 API Key
does **not** work as a Bearer token — use the Read Access Token.

## Project structure

```
classic-films/
├── public/                 # static site (served by Express, and by Vercel as-is)
│   ├── index.html          # home: hero carousel, genres, latest, collection, top rated
│   ├── movies.html         # movies listing with genre / year / rating / sort filters
│   ├── series.html         # series listing with the same filters
│   ├── search.html         # catalogue search + live Internet Archive search
│   ├── detail.html         # title detail: watch-page link for classics, where-to-watch for TMDB
│   ├── watch.html          # full watch page: large <video> player + film info + more classics
│   ├── dmca.html  privacy.html  terms.html  about.html
│   ├── css/style.css
│   ├── js/app.js           # rendering, filters, search, carousel, watch page
│   └── data/               # baked catalogue, fetched 2026-12-03
│       ├── classics.json   # 100 public-domain films + verified Archive identifiers
│       ├── trending.json   # 12 trending movies + 12 trending series (TMDB)
│       ├── top.json        # top 10 movies + top 10 series (TMDB)
│       └── meta.json       # fetch date + notes
├── lib/proxy.js            # shared TMDB + Archive proxy logic (both platforms)
├── server.js               # Express server for Render / local
├── api/
│   ├── tmdb/[...path].js    # Vercel serverless TMDB proxy (catch-all)
│   └── archive/[...path].js # Vercel serverless Archive proxy (catch-all)
├── tools/fetch-data.js     # refresh the baked data (needs the TMDB token)
├── test/smoke.js           # static checks run by `npm test`
├── package.json  vercel.json  render.yaml  .env.example  .gitignore
├── README.md  API.md  TEST-REPORT.md
```

## API endpoints (served by this codebase)

| Endpoint | What it does |
|---|---|
| `GET /health` | `{ "status": "ok", "tmdb_configured": true/false }` |
| `GET /api/tmdb/<tmdb-path>?<query>` | Server-side TMDB v3 proxy (Bearer token from env). Only read-only catalogue paths are allowed. 503 when no token is set. |
| `GET /api/archive/search?q=...&rows=12` | Live Internet Archive `advancedsearch` (feature films). No auth. |
| `GET /api/archive/metadata/:id` | Live Internet Archive metadata for one identifier. No auth. |

Full per-API documentation — endpoints, auth, rate limits, pricing,
limitations and how to swap providers — is in **`API.md`** (separate file).

## Refreshing the catalogue data

TMDB allows caching for up to 6 months. To refresh the baked data:

```bash
TMDB_READ_ACCESS_TOKEN=<your Read Access Token> RAPIDAPI_KEY=<your RapidAPI key> npm run fetch-data
```

The script verifies every Archive identifier live first and aborts if any
check fails, then rewrites `public/data/*.json` and updates the fetch date.
Last full refresh: **3 December 2026** — trending reshuffled (Spider-Man:
Brand New Day and You Can See Everything in; Violent Night 2 and The
Hunchback, Soul of Paris out; Pride and Prejudice, Tulsa King and MobLand
in on TV), top lists unchanged, 41 of 44 titles with Streaming
Availability providers, all 100 classics re-verified (see TEST-REPORT §16).
It fetches where-to-watch data from Streaming Availability for every title
(US + AE, 88 calls — well inside the free 1,000/month limit); a title with
no listing in either source is recorded honestly with
`providers_source: "none"`. After refreshing, also update the "fetched
2 December 2026" / "fetched 3 December 2026" wording in the page footers
and detail-page copy if the dates have changed.

## Watch page

Each classic plays on its own full page, `public/watch.html?id=<classic-id>`
(`public/js/app.js`, `initWatch`) — not a pop-up modal. The page has a
large native `<video controls autoplay playsinline preload="metadata">`
element, not an Archive embed iframe, and below it the film's title, year,
rating, runtime, director, cast and overview, links back to the film's
detail page and the home page, a link to the film on the Internet Archive,
and a "More classics" rail with 12 more films (same category first). A missing or unknown
`?id=` shows a "film not found" message with a home link. The hero
"Watch free" button and the detail page's "Watch the full film — free"
button both link to `/watch.html?id=…`. Each classic in
`public/data/classics.json` carries:

- `mp4_url` — e.g. `https://archive.org/download/night-of-the-living-dead_1968/Night%20of%20the%20Living%20Dead%20-%20%281968%29.mp4`
- `mp4_file` — the file name inside the Archive item
- `mp4_size_bytes` / `mp4_size_mb`

The MP4s were picked on 2026-12-03 from each item's live metadata: the
main full-film MP4, unless it is over 1 GB and a 512Kb derivative exists,
in which case the 512Kb file is used. Charade (3,554 MB), Plan 9
(1,335 MB) and The Stranger (1,520 MB) have no smaller full-film MP4, so
their large main files are used. Every chosen URL was verified with a
Range request returning HTTP 206 `video/mp4`. If the video errors, the
watch page shows a fallback link to the film's Archive page.
`tools/fetch-data.js` re-verifies the same MP4 file on every refresh, so
a future data refresh cannot silently drop the player URLs.

| Film | Archive file | Size |
|---|---|---|
| Night of the Living Dead | Night of the Living Dead - (1968).mp4 | 532.8 MB |
| Nosferatu | dom-6567newnosferatu.mp4 | 554.2 MB |
| Charade | charade_fhd.mp4 | 3,554.3 MB |
| His Girl Friday | his_girl_friday_512kb.mp4 | 380.8 MB |
| Metropolis | Metropolis (1927) GBR Eureka Bluray.mp4 | 840.7 MB |
| The Cabinet of Dr. Caligari | The Cabinet of Dr. Caligari.mp4 | 98.6 MB |
| The General | The_General_512kb.mp4 | 279.5 MB |
| Plan 9 from Outer Space | Plan 9 From Outer Space (1957)/mp4/Plan.9.From.Outer.Space.1957.mp4 | 1,335.2 MB |
| The Little Shop of Horrors | The.Little.Shop.of.Horrors.60.mp4 | 409.6 MB |
| Carnival of Souls | Carnival of Souls (1962) Cult Film ｜ Horror, Mystery ｜ Full Length Movie.mp4 | 815.9 MB |
| Detour | Detour.mp4 | 404.1 MB |
| D.O.A. | DOA 1950.mp4 | 453.1 MB |
| The Stranger | The Stranger 1946.mp4 | 1,520.4 MB |
| Scarlet Street | scarlet street-1945-restored movie-720p-hd.mp4 | 619.1 MB |
| A Trip to the Moon | TripToTheMoon20Fps.mp4 | 147.2 MB |
| The Great Train Robbery | TheGreatTrainRobbery.mp4 | 229.5 MB |

## Deploy — Render

1. Push this repo to GitHub.
2. In Render: **New → Web Service → Build and deploy from a Git repository**,
   pick the repo. Render detects `render.yaml` (or use it as a Blueprint:
   **New → Blueprint**, pick the repo).
3. Build command: `npm install`. Start command: `npm start`.
   Health check path: `/health`.
4. Set the environment variable `TMDB_READ_ACCESS_TOKEN` in the Render
   dashboard (optional — the site works without it, but live TMDB search
   and live detail pages need it and fall back gracefully without it).
   Do not put the token in `render.yaml` or in the repo.
5. Deploy. Render assigns the URL; the app listens on Render's injected
   `PORT`.

## Deploy — Vercel

1. Push this repo to GitHub.
2. In Vercel: **Add New → Project → Import** the repo.
3. No build step is needed: `public/` is served as static files and
   `api/` is deployed as serverless functions (see `vercel.json`).
   Framework preset: **Other**.
4. Set the environment variable `TMDB_READ_ACCESS_TOKEN` in the Vercel
   dashboard (Project Settings → Environment Variables, Production).
   Without it the site works from its baked data only; live TMDB search
   and live detail pages need it, and fall back gracefully without it.
5. Deploy. The same codebase serves both platforms; `server.js` is not
   used on Vercel, and the `api/` functions are not used on Render.

## Tests

```bash
npm test        # static checks: files, configs, data, links, secret scan
```

See **`TEST-REPORT.md`** for the actual results of the tests that were run,
including what is **not** verified (notably: Render and Vercel deployments
were not run — only local build/runtime and config syntax were verified).

## Before going live

- **Replace the DMCA contact address** in `public/dmca.html`
  (`dmca@classicfilms.example`) with a real, monitored email address. The
  page says so on its face until it is replaced.
- Confirm the public-domain status of each classic under the law of every
  country you operate in — status is judged here under US law and noted on
  each film's page.
- TMDB's free licence is for **non-commercial** use with attribution
  (attribution is in the footer). Commercial use needs a separate TMDB
  agreement — see `API.md`. Streaming Availability, by contrast, allows
  commercial use on every plan including the free one, with attribution
  (also in the footer).
