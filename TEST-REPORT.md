# Test Report — Classic Films

Date: **2 December 2026**. All results below are from tests actually run
on this date. Nothing in this file claims a test that was not run.

## Summary

- Static checks (`npm test`): **40 passed, 0 failed** (final run).
- Local server (`npm start`, Express on port 3101): all 9 pages, all CSS/JS/
  data files, and `/health` returned **HTTP 200**.
- API proxies: TMDB proxy verified **live with a token** (200) and without
  a token (503, as designed); Archive search + metadata verified **live**
  (200). Vercel handler logic verified locally with mocked requests.
- Browser (Playwright + Chromium, desktop 1440×900 and mobile 390×844):
  home renders 46 cards, hero carousel + theatre player work, detail
  pages render, filters and search work, live Archive search works.
  No horizontal overflow at either width. No JavaScript page errors.
- **Not verified:** Render deployment, Vercel deployment, and playback of
  a film inside a real user's browser. See "What was NOT verified".

## 1. Static checks — `npm test` (node test/smoke.js)

Run: `npm install` then `npm test`. Final run: **40 passed, 0 failed**.

| Check | Result |
|---|---|
| All 29 required files exist (pages, CSS/JS, data, server, api, configs, docs, tests) | PASS |
| `package.json` parses; `start` = `node server.js`, `test` present | PASS |
| `vercel.json` parses | PASS |
| `render.yaml` parses; has `buildCommand: npm install`, `startCommand: npm start`, `healthCheckPath: /health` | PASS |
| `classics.json`: 16 films, each with `archive_id` + poster + embed + `tmdb_id` | PASS |
| Every classic embed URL is `https://archive.org/embed/…` | PASS |
| `trending.json`: 12 movies + 12 shows; no download/piracy fields | PASS |
| `top.json`: 10 top movies + 10 top shows | PASS |
| All internal page links resolve to real files | PASS |
| No secret-looking values anywhere in the repo (token scan) | PASS |

Two failures found during testing and fixed before the final run: the
smoke test's piracy-field pattern matched the word "magnetic" in a film
overview, and its secret pattern matched across a newline in `.env.example`.
Both patterns were corrected; the underlying files were clean.

## 2. Syntax + config validation

| Check | Result |
|---|---|
| `node --check` on `server.js`, `lib/proxy.js`, `api/tmdb/[...path].js`, `api/archive/[...path].js`, `public/js/app.js`, `tools/fetch-data.js`, `test/smoke.js` | PASS, all 7 files |
| `package.json`, `vercel.json`, `public/data/*.json` parse as JSON | PASS |
| `render.yaml` parses as YAML (service `classic-films`, build `npm install`, start `npm start`) | PASS |
| `npm install` (express 4.21.2) | PASS, no errors |

## 3. Local server runtime — Express, no token

Run: `PORT=3101 node server.js`, then `curl` each URL.

| URL | Result |
|---|---|
| `/`, `/movies.html`, `/series.html`, `/search.html`, `/detail.html`, `/detail.html?type=classic&id=classic-01`, `/detail.html?type=movie&id=1480665`, `/dmca.html`, `/privacy.html`, `/terms.html`, `/about.html` | 200 (all) |
| `/css/style.css`, `/js/app.js`, `/data/classics.json`, `/data/trending.json`, `/data/top.json` | 200 (all) |
| `/health` | 200 `{"status":"ok","tmdb_configured":false}` |
| `/api/tmdb/trending/movie/week` (no token) | **503** `tmdb_token_not_configured` — as designed; site uses baked data |
| `/api/tmdb/evil/path` | **400** `tmdb_path_not_allowed` |
| `/api/archive/search?q=…Nosferatu…&rows=3` | **200**, live Archive results (numFound 10) |
| `/api/archive/metadata/nosferatu_201508` | **200**, `mediatype: movies`, playable MP4 present |
| `/api/archive/search` (no `q`) | **400** |
| `/api/archive/metadata/bad id!` | **400** |
| `/nope.html` | **404** with a link home |

## 4. TMDB proxy — live, with a token

The TMDB Read Access Token was supplied through the registered
`custom.tmdb` connector (surrogate, Bearer) and used transiently as the
server's `TMDB_READ_ACCESS_TOKEN` for this test only. It was never written
to any file.

| Check | Result |
|---|---|
| `/health` with token | 200 `{"status":"ok","tmdb_configured":true}` |
| `/api/tmdb/trending/movie/week` | **200**, live results (first: "The Man with the Bag") |
| `/api/tmdb/movie/27205` | **200**, Inception (budget 160,000,000, genres Action/Science Fiction/Crime) |

## 5. Vercel serverless handlers — local logic test

The handlers in `api/tmdb/[...path].js` and `api/archive/[...path].js`
were invoked in Node with mocked request/response objects (the Vercel
runtime itself was not run — see §8).

| Check | Result |
|---|---|
| TMDB handler, no token | 503 `tmdb_token_not_configured` |
| TMDB handler, disallowed path | 400 |
| TMDB handler, POST | 405 |
| Archive handler, search "Metropolis" | 200, numFound 6 |
| Archive handler, metadata `TheGeneral` | 200, `mediatype: movies` |
| Archive handler, unknown path | 404 |

## 6. Browser checks — Playwright + Chromium

Desktop viewport 1440×900, mobile 390×844, against the local server.

| Check | Result |
|---|---|
| Home renders | 46 cards, 5 hero slides, 1 active slide |
| No horizontal overflow | `scrollWidth == innerWidth` at 1440 and at 390 |
| Hero next button | advances to the next slide |
| "Watch free" (hero) opens theatre | overlay opens, iframe `src` = `https://archive.org/embed/night-of-the-living-dead_1968` |
| Theatre close button | closes the player |
| Detail page, classic (`classic-01`) | renders; "Watch it here" box present |
| Detail page, TMDB title (`movie 1560520`) | renders; no player, where-to-watch box present |
| Movies listing | 22 cards; filter rating ≥ 8.0 → 11 titles; sort A–Z → first is "12 Angry Men" |
| Search `q=Nosferatu` | 1 result card, heading `Results for "Nosferatu"` |
| Search `q=Silent` | 6 silent-era classic cards |
| Live Archive search "Metropolis" | 6 result cards from archive.org |
| Live Archive search, decade 1920s | 12 result cards |
| JavaScript page errors during all of the above | **0** |

### Known test-environment limitation (not a site bug)

Headless Chromium in this VM cannot reach the public internet
(`ERR_TUNNEL_CONNECTION_FAILED` on `image.tmdb.org` and `archive.org`
from the browser process — a known limitation of headless Chromium
behind this VM's egress proxy). That produced 303 failed image requests
in the browser test and blank poster/backdrop areas in the screenshots.
The URLs themselves are fine: the same poster, backdrop, Archive embed
and Archive metadata URLs were fetched with `curl` from the shell and
all returned **HTTP 200** (poster `w500`: 200, 114,375 bytes; Archive
embed: 200; Archive metadata: 200). In a real browser the posters and
backdrops load normally. The layout was verified to hold with the images
missing (dark card placeholders, no overflow, no errors).

## 7. Data verification (build time, 2 December 2026)

| Check | Result |
|---|---|
| TMDB live fetch (12/12 calls via the registered connector) | All HTTP 200; 16 classics rated, 12 trending movies, 12 trending shows, top 10 + top 10 |
| Archive `advancedsearch` for all 16 classic titles | Hits found for every title |
| Archive `/metadata/{id}` for each chosen identifier | All 16: `mediatype: movies` + at least one playable MP4 file |
| Charade standalone identifier | `charade_fhd` verified (`charade_fhd.mp4`); earlier candidates `Charade` / `Charade_1963` do not exist as items |

Full identifier list: `night-of-the-living-dead_1968`, `nosferatu_201508`,
`charade_fhd`, `his_girl_friday_ipod`, `metropolis-lang`,
`silent-the-cabinet-of-dr-caligari`, `TheGeneral`,
`plan.-9.-from.-outer.-space.-1957`, `The.Little.Shop.of.Horrors.60`,
`carnival-of-souls-1962-cult-film-horror`, `Detour`, `doa-1949`,
`the-stranger-1946_202404`, `scarlet-street-1945-restored-movie-720p-hd`,
`ATripToTheMoon20Fps`, `TheGreatTrainRobbery_555`.

## 8. What was NOT verified

- **Render deployment was not run.** `render.yaml` is validated for
  syntax only (parses; correct build/start/health-check values). The
  service has not been created on Render and the app has not been
  observed running there.
- **Vercel deployment was not run.** `vercel.json` is validated for
  syntax only. The serverless handlers were exercised locally with
  mocked requests (§5), but the Vercel runtime, its routing of the
  `[...path].js` catch-all files, and the deployed site were not tested.
- **Film playback in a real browser was not verified end-to-end.** The
  theatre player opens the correct Archive embed URL and the embed URL
  returns HTTP 200, but archive.org was unreachable from the headless
  test browser (see §6), so actual video playback was not observed.
  The parent should play *Night of the Living Dead* on the deployed
  site and confirm it plays.
- **No real user traffic, load, or SEO checks** were run.
- The DMCA contact address in `public/dmca.html` is still a placeholder
  (`dmca@classicfilms.example`) — it must be replaced with a real,
  monitored address before going live (the page says so on its face).

## 9. Fixes made during testing

1. Smoke-test piracy pattern matched "magnetic" in an overview — pattern
   tightened to whole words.
2. Smoke-test secret pattern matched across a newline in `.env.example` —
   pattern restricted to a single line; the file was clean.
3. Home-page "Thriller" tile said "Charade, and more" though there is
   only one thriller classic — changed to "Charade (1963)".
