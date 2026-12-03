# Test Report — Classic Films

Date: **2 December 2026**, updated **3 December 2026** (direct MP4 player, full watch page, Streaming Availability where-to-watch, search covering Top Movies/Shows, live TMDB search + live detail pages, classics expanded to 100, then a full data refresh).
All results below are from tests actually run on those dates. Nothing in
this file claims a test that was not run.

## Summary

- Static checks (`npm test`): **66 passed, 0 failed** (final run, 3 Dec 2026;
  was 65 before the classics expansion — 1 new check added for it, see §15).
- Local server (`npm start`, Express): all pages, all CSS/JS/data files,
  and `/health` returned **HTTP 200** (9 pages on 2 Dec; 10 pages
  including `/watch.html` on 3 Dec).
- API proxies: TMDB proxy verified **live with a token** (200) and without
  a token (503, as designed); Archive search + metadata verified **live**
  (200). Vercel handler logic verified locally with mocked requests.
- Browser (Playwright + Chromium, desktop 1440×900 and mobile 390×844):
  home renders 46 cards, hero carousel works, detail pages render,
  filters and search work, live Archive search works. No horizontal
  overflow at either width. No JavaScript page errors.
- **Full watch page (3 Dec 2026):** the theatre modal is gone. Classics
  now play on a dedicated full page, `public/watch.html?id=…`, with a
  large native `<video>` streaming the same verified Archive MP4; the
  hero and detail "Watch" buttons link to it. See §11.
- **Direct MP4 player (3 Dec 2026):** all 16 chosen MP4 URLs verified
  live with a Range request (HTTP 206, `video/mp4`); the (now removed)
  theatre opened a native `<video>` with the correct
  `archive.org/download/…` source, 0 iframes. See §10.
- **Streaming Availability where-to-watch (3 Dec 2026):** the stale
  TMDB watch-provider data (baked 2 December 2026) is replaced as the
  primary source by the Streaming Availability API, fetched live per
  title for the US and UAE — 40 of 44 titles have providers, 4
  unreleased titles have none in either source, 0 errors. The detail
  page now shows service, type, quality and price in local currency
  with deep links. See §12.
- **Classics expanded to 100 (3 Dec 2026):** 84 new public-domain films
  harvested from the Archive's `feature_films` collection sorted by
  downloads (1920s–1970s), each with a Range-verified playable MP4;
  96 TMDB-enriched, 4 with no confident TMDB match (Archive thumbnail
  poster, Unrated). Search now covers 144 titles. See §15.
- **Live TMDB search + live detail pages, "View on TMDB" button removed
  (3 Dec 2026):** search asks TMDB live only when the baked catalogue
  has no movie/show match; a detail page for a TMDB id not in the baked
  data fetches its full details, credits and watch providers live and
  renders them on the site. No detail page links out to TMDB any more.
  See §14.
- **Full data refresh (3 Dec 2026):** `tools/fetch-data.js` re-run with
  the TMDB token and RapidAPI key (transient surrogates, env-only).
  Trending movies: Spider-Man: Brand New Day and You Can See Everything
  in, Violent Night 2 and The Hunchback, Soul of Paris out. Trending
  shows: Pride and Prejudice, Tulsa King and MobLand in; One Piece, The
  Remarried Empress and Sweetpea out. Top Movies/Shows unchanged. 41 of
  44 titles have Streaming Availability providers (was 40). All 100
  classics re-verified live; the 4 previously unmatched classics now
  have TMDB matches, so all 100 are TMDB-enriched. See §16.
- **Not verified:** Render deployment, Vercel deployment, and playback of
  a film inside a real user's browser. See "What was NOT verified".

## 1. Static checks — `npm test` (node test/smoke.js)

Run: `npm install` then `npm test`. Final run: **66 passed, 0 failed**
(3 December 2026; 65 before the classics expansion, plus 1 new check — see §15).

| Check | Result |
|---|---|
| All 30 required files exist (pages incl. watch.html, CSS/JS, data, server, api, configs, docs, tests) | PASS |
| `package.json` parses; `start` = `node server.js`, `test` present | PASS |
| `vercel.json` parses | PASS |
| `render.yaml` parses; has `buildCommand: npm install`, `startCommand: npm start`, `healthCheckPath: /health` | PASS |
| `classics.json`: 100 films, each with `archive_id` + embed + (TMDB poster or Archive thumbnail fallback) | PASS |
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
  watch page renders the correct Archive MP4 URL (see §11) and the MP4
  URL returns HTTP 206, but archive.org was unreachable from the headless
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

## 10. Direct MP4 player — 3 December 2026

The theatre overlay no longer uses the Internet Archive embed iframe.
It renders a native `<video controls preload="metadata">` element whose
`<source>` is the film's MP4 at `archive.org/download/<id>/<file>`.
Closing (Close button, Escape, or click-outside) pauses the video and
clears its source. If the video errors, a message with a link to the
film's Archive page is shown. The detail-page copy now says the player
is a direct MP4 stream, not an embed. `embed_url` is kept in the data
as fallback reference data only; nothing in the site renders it as a
player any more. `tools/fetch-data.js` re-verifies the same MP4 file on
every future refresh.

Pick rule: main full-film MP4, unless it is over 1 GB and a 512Kb
derivative exists — then the 512Kb file. Charade, Plan 9 and The
Stranger have no smaller full-film MP4, so their large main files are
used. Every URL below was verified live on 3 December 2026 with a
`Range: bytes=0-99` request: **all 16 returned HTTP 206,
`Content-Type: video/mp4`, 100 bytes**.

| Film | MP4 file | Size | Range check |
|---|---|---|---|
| Night of the Living Dead | Night of the Living Dead - (1968).mp4 | 532.8 MB | 206 |
| Nosferatu | dom-6567newnosferatu.mp4 | 554.2 MB | 206 |
| Charade | charade_fhd.mp4 | 3,554.3 MB | 206 |
| His Girl Friday | his_girl_friday_512kb.mp4 | 380.8 MB | 206 |
| Metropolis | Metropolis (1927) GBR Eureka Bluray.mp4 | 840.7 MB | 206 |
| The Cabinet of Dr. Caligari | The Cabinet of Dr. Caligari.mp4 | 98.6 MB | 206 |
| The General | The_General_512kb.mp4 | 279.5 MB | 206 |
| Plan 9 from Outer Space | Plan 9 From Outer Space (1957)/mp4/Plan.9.From.Outer.Space.1957.mp4 | 1,335.2 MB | 206 |
| The Little Shop of Horrors | The.Little.Shop.of.Horrors.60.mp4 | 409.6 MB | 206 |
| Carnival of Souls | Carnival of Souls (1962) Cult Film ｜ Horror, Mystery ｜ Full Length Movie.mp4 | 815.9 MB | 206 |
| Detour | Detour.mp4 | 404.1 MB | 206 |
| D.O.A. | DOA 1950.mp4 | 453.1 MB | 206 |
| The Stranger | The Stranger 1946.mp4 | 1,520.4 MB | 206 |
| Scarlet Street | scarlet street-1945-restored movie-720p-hd.mp4 | 619.1 MB | 206 |
| A Trip to the Moon | TripToTheMoon20Fps.mp4 | 147.2 MB | 206 |
| The Great Train Robbery | TheGreatTrainRobbery.mp4 | 229.5 MB | 206 |

Tests run for this change (3 December 2026):

- `npm test`: **42 passed, 0 failed** (2 new checks: every classic has
  an `archive.org/download/` `mp4_url` + file + size; the theatre uses
  a native `<video>` with `mp4_url`, not an embed iframe).
- `node --check`: `public/js/app.js`, `tools/fetch-data.js`,
  `test/smoke.js` all pass.
- Local server (port 3102): home **200**, `/health` **200**
  `{"status":"ok","tmdb_configured":false}`.
- Headless Chromium (Playwright, 1440×900): home shows 5 play buttons;
  clicking one opens the theatre with a `<video id="theater-video">`
  whose source is
  `https://archive.org/download/night-of-the-living-dead_1968/Night%20of%20the%20Living%20Dead%20-%20%281968%29.mp4`,
  0 iframes in the theatre; Escape closes it and the video element is
  removed. Same source confirmed from the classic detail page. No
  JavaScript page errors (only `ERR_TUNNEL_CONNECTION_FAILED` console
  entries — the known VM limit: headless Chromium cannot reach the
  public internet, so posters/MP4s do not load in the test browser).
- **Not verified:** actual video playback in a real browser (see §8);
  the error-fallback message was coded and its listener wired, but was
  not triggered in the browser test because the video could not load
  in that environment at all.

## 11. Full watch page — 3 December 2026

The theatre modal is gone. Every trace was removed: the `.theater`
markup from all 10 HTML pages, `initTheater` and every
`data-play-classic` trigger from `public/js/app.js`, and the theatre
styles from `public/css/style.css` (replaced by `.watch-player` /
`.watch-page` / `.watch-error` styles). A grep for `theater`,
`initTheater` and `data-play-classic` across `public/`, `test/` and
`tools/` returns nothing.

What replaced it — `public/watch.html` (`data-page="watch"`, same
header/footer/nav as the other pages) with `initWatch` in
`public/js/app.js`:

- Reads `?id=classic-01` from the URL, finds the classic in the baked
  `public/data/classics.json`, and renders a large native
  `<video id="watch-video" controls autoplay playsinline
  preload="metadata">` whose `<source>` is the film's verified
  `archive.org/download/…` `mp4_url`, with the backdrop as poster.
- Below the player: title, year, rating, runtime, genres, overview,
  director, cast, collection, source and TMDB rows; links back to the
  film's detail page and the home page, plus "Open on Internet Archive".
- A "More classics" rail shows the other 15 films.
- A missing or unknown `?id=` shows "That film was not found" with a
  home link (no player rendered).
- If the video/source errors, a fallback message with a link to the
  film's Archive page is shown.
- The hero "Watch free" button and the detail page's "Watch the full
  film — free" button are now plain links to `/watch.html?id=…`. The
  detail page keeps its "View on Internet Archive" link.

Tests run for this change (3 December 2026):

- `npm test`: **46 passed, 0 failed** (4 new checks: the watch page
  uses a native `<video>` with `mp4_url` and no embed iframe; no
  theatre modal remains; hero + detail link to `/watch.html?id=`;
  `watch.html` is a full page with header/footer and `watch-root` /
  `watch-more`).
- `node --check`: `public/js/app.js` and `test/smoke.js` pass.
- Local server (port 3103): `/` **200**, `/watch.html` **200**,
  `/watch.html?id=classic-01` **200**, `/watch.html?id=nope` **200**,
  `/detail.html` **200**, `/health` **200**.
- Headless Chromium (Playwright, 1440×900): `/watch.html?id=classic-01`
  shows `<video id="watch-video">` with `controls` + `autoplay` and
  source
  `https://archive.org/download/night-of-the-living-dead_1968/Night%20of%20the%20Living%20Dead%20-%20%281968%29.mp4`,
  title "Night of the Living Dead", document title
  "Night of the Living Dead (1968) — Watch free — Classic Films",
  15 cards in the "More classics" rail, and no `.theater` element.
  `/watch.html?id=nope` shows the not-found message with a home link.
  Clicking "Watch free" on the home page navigates to
  `http://localhost:3103/watch.html?id=classic-01` (a real page
  navigation, not a modal) and the same MP4 source is present there.
  The classic detail page's watch button links to
  `/watch.html?id=classic-01`. **0 JavaScript page errors.**
- The error fallback was observed working in the test browser: because
  headless Chromium in this VM cannot reach archive.org, the video
  source errored and the "could not be loaded … Watch it on archive.org
  instead" message became visible — the fallback is wired and fires.
- **Not verified:** actual video playback in a real browser (see §8);
  the video could not load at all in the headless test browser, so
  playback was not observed. The parent should play *Night of the
  Living Dead* on the deployed site.
- Note: the §6 rows "Watch free (hero) opens theatre" and "Theatre
  close button" describe the 2 December build and are superseded by
  this section — the theatre no longer exists.

## 12. Streaming Availability where-to-watch — 3 December 2026

The where-to-watch data baked on 2 December 2026 came from TMDB watch
providers: a flat list of streaming services per country, no rent/buy
prices, no deep links, no quality. It is replaced as the primary source
by the Streaming Availability API (Movie of the Night, via RapidAPI),
using the already-connected connector `custom.streaming-availability`
(RapidAPI key in secure storage, never in a file).

What was fetched, live, on 3 December 2026 (script in `/tmp/fetch_sa.py`,
same pattern as the connector test helper
`~/workspace/custom-connectors/custom.streaming-availability/bin/test_streaming_availability.py`):

- Get Show for each of the 44 unique catalogue titles (12 trending
  movies + 12 trending shows + 10 top movies + 10 top shows), once for
  `country=us` and once for `country=ae` — **88 calls, 0 errors, 0
  retries needed**, well inside the free Basic plan's 1,000/month limit.
- Result: **40 of 44 titles have Streaming Availability providers**
  (40 in the US, 27 in the UAE; 158 options US + 40 AE in total).
  **4 titles have none in either source** — Avengers: Doomsday
  (movie/1003596), Violent Night 2 (movie/1078446), Dune: Part Three
  (movie/1170608), Hexed (movie/1538497) — all unreleased, and all had
  empty TMDB providers too, so **no title needed the TMDB fallback**
  (`providers_source` is `"streaming-availability"` for 40 titles,
  `"none"` for 4, `"tmdb"` for 0).
- Stored per title in `public/data/trending.json` and
  `public/data/top.json` as `providers_sa: { US: [...], AE: [...] }`,
  each option `{ service, type, quality, price, link }` (at most 12 per
  country, de-duplicated), plus `providers_source`. The TMDB `providers`
  field is kept unchanged as a fallback. `public/data/meta.json` records
  the 3 December 2026 refresh and the source.

What changed in the site:

- `public/js/app.js` — `providersHTML` renders `providers_sa` first,
  grouped by country (United States, UAE), each option as a linked
  service name with type, quality and price in local currency
  (`price.formatted`, e.g. "18.99 AED"), plus a "Where-to-watch data
  from Streaming Availability, fetched 3 December 2026" line. When
  Streaming Availability has nothing it falls back to the TMDB list
  (with a note saying so); when neither has anything it keeps the
  honest "not currently listed as streaming" message.
- `public/css/style.css` — `.watch-box ul.providers` list styling.
- All 10 HTML pages — footer attribution now reads "Where-to-watch
  data: Streaming Availability, fetched 3 December 2026"; `about.html`
  and `terms.html` also name the source and its attribution requirement.
- `tools/fetch-data.js` — `saProviders`/`saCountry`/`providersSource`
  functions fetch Get Show per title (US + AE) from the RapidAPI host
  with the `RAPIDAPI_KEY` env var (never committed; documented in
  `.env.example` and `API.md`). A 404 or error for one title returns
  `[]` and never aborts the refresh. Top-rated titles now get the same
  treatment as trending titles. Without the key the script still runs
  and bakes in TMDB providers only.
- `API.md` — new §2 for Streaming Availability (why selected,
  endpoints, auth, env vars, rate limits/pricing/limitations, how to
  replace it); TMDB's watch-provider data is now documented as a
  fallback. `README.md` — where-to-watch bullet, `RAPIDAPI_KEY` env
  var, refresh command, commercial-use note.

Tests run for this change (3 December 2026):

- `npm test`: **54 passed, 0 failed** (8 new checks: `providers_sa`
  shape + `providers_source` values for trending and top titles, at
  least 20 trending titles with Streaming Availability providers,
  detail rendering with price/link, TMDB fallback note, footer
  attribution on all 10 pages, `meta.json` refresh record).
- `node --check`: `public/js/app.js`, `tools/fetch-data.js`,
  `test/smoke.js` — all pass.
- Local server (port 3104): `/` **200**, `/detail.html?type=movie&id=238`
  **200**, `/health` **200**.
- Headless Chromium (Playwright, 1440×900): the Godfather detail page
  renders the new provider list — **10 options** (6 US: The Roku
  Channel addon HD, Paramount+ subscription HD, Apple TV buy HD
  4.99 USD, Apple TV rent HD 3.99 USD, Pluto TV free, Apple TV addon
  UHD; 4 UAE: Apple TV buy HD 54.99 AED, Netflix subscription, Apple TV
  buy SD 34.99 AED, Apple TV rent HD 18.99 AED), each service name a
  deep link to the service, plus the "Where-to-watch data from
  Streaming Availability, fetched 3 December 2026" line. The
  Avengers: Doomsday detail page (no providers in either source) shows
  the honest "Not currently listed as streaming … looks unreleased"
  message. **0 JavaScript page errors** (the only console entries were
  resource loads the VM cannot reach — poster images via
  `image.tmdb.org` and a favicon 404, both pre-existing and unrelated
  to this change).
- **Not verified:** a live Vercel deploy of this change has not been
  run (the parent pushes, Vercel auto-deploys).

## 13. Search covers Top Movies / Top Shows — 3 December 2026

Root cause: `initSearch` in `public/js/app.js` only filtered
`data.classics`, `data.movies` (trending) and `data.shows` (trending).
It never searched `data.topMovies` / `data.topShows`, so 20 titles
visible on the home page — The Godfather, The Shawshank Redemption,
12 Angry Men, Breaking Bad and 16 others — returned "Nothing in the
catalogue matches". The search feature itself worked; it was searching
only 40 of the 60 catalogue titles. (Live browser test on 3 December
2026 confirmed: Nosferatu and Dune returned results, Inception returned
no match because it is not in the catalogue at all.)

What changed:

- `public/js/app.js` — `initSearch` now merges trending + top before
  filtering, de-duplicated by `tmdb_id` (keep first occurrence, same
  pattern as `initListing`): `data.movies.concat(data.topMovies)` and
  `data.shows.concat(data.topShows)`. Search now covers all 60 titles
  (16 classics + 44 unique trending/top). No title was added to the
  catalogue — Inception is still not on the site and still returns no
  match. The sections (Free classics / Movies / TV series), the
  silent/shorts special cases, and the "nothing matches" message with
  the live Archive search fallback are unchanged.
- `test/smoke.js` — 4 new checks: `initSearch` merges topMovies/topShows
  with de-duplication; the catalogue is 16 classics + 44 unique
  trending/top titles; top-only titles include The Godfather and
  Breaking Bad; Inception is not in the catalogue.
- `README.md` — search bullet: the whole 60-title catalogue is searched.
- `TEST-REPORT.md` — this section; summary and §1 counts updated to 58.

Tests run for this change (3 December 2026):

- `npm test`: **58 passed, 0 failed** (4 new search checks).
- `node --check`: `public/js/app.js`, `test/smoke.js` — both pass.
- Local server (port 3105): `/` **200**, `/search.html?q=Godfather` **200**.
- Headless Chromium (Playwright, 1440×900): `search.html?q=Godfather`
  returns 1 card (Movies — The Godfather, ★ 8.7, 1972);
  `?q=Breaking%20Bad` returns 1 card (TV series — Breaking Bad,
  ★ 9.0, 2008); `?q=Nosferatu` still returns 1 card (Free classics —
  Nosferatu, ★ 7.6, 1922, 94 min, FREE TO WATCH); `?q=Inception`
  returns 0 cards with the "Nothing in the catalogue matches" message.
  **0 JavaScript page errors.**
- **Not verified:** a live Vercel deploy of this change has not been
  run (the parent pushes, Vercel auto-deploys).

## 14. Live TMDB search + live detail pages, "View on TMDB" removed — 3 December 2026

Until now the site was baked-only: a title not in the 60-title catalogue
could not be found or opened, and every non-classic detail page had a
"View on TMDB" button sending the visitor away. Now the search page and
the detail page fetch from TMDB live (through the existing server-side
proxy, `/api/tmdb/*`, token never in the browser) and render everything
on the site, and the button is gone.

What changed:

- `public/js/app.js` — `initSearch`: baked results first (all 60 titles).
  Only when the baked search has no movie/show match does it query
  `GET /api/tmdb/search/movie?query=…` and `/api/tmdb/search/tv?query=…`
  (first 12 combined, de-duplicated against the baked catalogue by
  TMDB id) and render them under "From TMDB — live" as normal cards
  linking to the detail page. A per-query token discards stale responses
  if the user types a new query while a live search is in flight. With
  no token the proxy answers 503 and the page falls back silently to the
  baked results + "nothing matches" message. New helpers `tmdbToItem`
  (normalises TMDB search/detail objects into the site's card/detail
  shape) and `tmdbProvidersToBaked` (TMDB watch-provider results into
  service-name lists, no links).
- `public/js/app.js` — `initDetail` / new `renderDetail`: a detail page
  for a TMDB id not in the baked data fetches live
  `GET /api/tmdb/movie|tv/<id>`, `/credits` (director + top 10 cast)
  and `/watch/providers` (US + AE) and renders the full details on the
  site, with a "Live details from TMDB" note. With no token (or a 404)
  it shows a "not found" message noting that live details need
  `TMDB_READ_ACCESS_TOKEN` on the server. Baked titles (including the
  Godfather's Streaming Availability providers) render exactly as before.
- `public/js/app.js` — the "View on TMDB" button is removed from the
  detail page, the TMDB row is removed from the detail and watch-page
  meta tables, and the TMDB watch-provider fallback now renders service
  names only (stream / rent / buy) with no link out. TMDB attribution
  stays in every page footer.
- `test/smoke.js` — 7 new checks: no "View on TMDB" text in `app.js` or
  any HTML page; no `themoviedb.org` link in `app.js`; live search calls
  the proxy and renders a live section, only when the baked search has
  no movie/show match; live detail fetches details + credits + providers
  and renders on-site; graceful fallback without a token; live providers
  normalised to service names only. The old "Inception is not in the
  catalogue" check now says "not in the *baked* catalogue" — Inception
  is what the live search is for.
- `API.md` — new "Live search and live detail pages" subsection in §1,
  endpoints table updated (`/search/tv`, live detail rows).
- `README.md` — search bullet now covers live TMDB search/detail and
  the removed button; Render and Vercel deploy steps note that
  `TMDB_READ_ACCESS_TOKEN` is required for live search/detail.
- `TEST-REPORT.md` — this section; summary and §1 counts updated to 65.

Tests run for this change (3 December 2026):

- `npm test`: **65 passed, 0 failed** (7 new live-TMDB checks).
- `node --check`: `public/js/app.js`, `test/smoke.js` — both pass.
- Local server with a TMDB token (transient surrogate only, never in a
  file; port 3106): `/api/tmdb/search/movie?query=Inception` returns
  Inception (id 27205) live; `/api/tmdb/movie/27205` returns the full
  details; `/api/tmdb/tv/1399` + `/credits` + `/watch/providers` return
  Game of Thrones details, cast and providers; `/health` reports
  `tmdb_configured: true`.
- Headless Chromium (Playwright, 1440×900), with token: `search.html?q=Inception`
  shows a "From TMDB — live" section with an Inception card (★ 8.4, 2010)
  plus other Inception titles; `detail.html?type=movie&id=27205` renders
  Inception on the site (★ 8.4, 2010, 148 min, Action / Science Fiction /
  Crime, full overview, director, Leonardo DiCaprio in the cast,
  where-to-watch: US rent/buy on Amazon Video, Apple TV Store, Google Play
  Movies and more, UAE streaming on Shahid VIP) with no "View on TMDB"
  button and a "Live details from TMDB" note; Godfather detail still
  shows its Streaming Availability providers (Paramount+); `search.html?q=Godfather`
  still returns the baked result with no live section. **0 JavaScript page errors.**
- Headless Chromium, without a token (port 3107, `/health` reports
  `tmdb_configured: false`, proxy answers 503 as designed):
  `search.html?q=Inception` shows "Nothing in the catalogue matches
  'Inception'" with no live section and no error; `detail.html?type=movie&id=27205`
  shows the "not found" message noting live details need
  `TMDB_READ_ACCESS_TOKEN` on the server; Godfather search/detail still
  work from the baked data. **0 JavaScript page errors.**
- **Not verified:** a live Vercel deploy of this change has not been run
  (the parent pushes, Vercel auto-deploys). Live search/detail on the
  deployed site also needs `TMDB_READ_ACCESS_TOKEN` set in Vercel
  (Project Settings → Environment Variables, Production) — without it the
  live site stays baked-only, as verified above.

## 15. Classics expanded to 100 — 3 December 2026

- `public/data/classics.json` — original 16 unchanged and in place
  (classic-01 to classic-16); 84 new films added as classic-17 to
  classic-100, harvested in four batches (1920s–30s, 1940s, 1950s,
  1960s–70s) from the Internet Archive `advancedsearch` API
  (`collection:feature_films AND mediatype:movies`, sorted by downloads
  descending). Decade spread: 1920s 5, 1930s 16, 1940s 21, 1950s 21,
  1960s 18, 1970s 3. Categories: Sci-Fi 16, Horror 13, Comedy 9,
  Film Noir 9, Western 9, Drama 8, Adventure 5, Thriller 4, Action 3,
  Crime 2, Documentary 2, History 1, Animation 1, Family 1, Fantasy 1.
- **Checked vs kept:** batch A checked 60 candidates, kept 21;
  batch B checked 34, kept 21 (13 skipped: 4 duplicates of the
  original 16, 1 duplicate of a kept film, 4 likely still-copyrighted
  studio titles, 2 non-fiction/training films, 2 under 20 min);
  batch C metadata-fetched all 150 rows, kept 21 (129 skipped:
  ~18 duplicates, ~20 clearly still-copyrighted studio films, ~6
  shorts/TV, the rest surplus eligible titles); batch D
  metadata-fetched + Range-verified 57 candidates, kept 21
  (35 not kept, including Death Rides a Horse — only 4 split-part
  MP4s, no full-film file). Every kept film's chosen MP4 was verified
  with a Range request returning HTTP 206 `video/mp4` (batch A/B/C/D
  each verified their own; the parent spot-checked 5 more after the
  merge — all 206, including Sex Madness on its exact file name).
  MP4 pick rule as before: main full-film MP4, unless over 1 GB and a
  512Kb derivative exists, then the 512Kb file.
- **Enrichment:** 96 of the 100 are TMDB-enriched (poster, backdrop,
  rating, votes, overview, genres, director, top-5 cast, runtime).
  4 have no confident TMDB match (title + year within 1 year):
  Reefer Madness, The Amazing Adventure, Grave of the Vampire,
  In the Year 2889 — they keep the Archive title/year, `poster_path:
  null`, `rating: 0`, overview from the Archive description, and the
  site now shows the Archive thumbnail
  (`archive.org/services/img/<id>`) as their poster
  (`classicPoster` in `public/js/app.js`, used by the classic card,
  detail page and watch page) instead of the generic placeholder.
- **Site changes for 100 films:** `public/js/app.js` — `classicPoster`
  fallback above; the watch page "More classics" rail is capped at
  12 (same category first) instead of rendering all 99 other films.
  `tools/fetch-data.js` — the `ARCHIVE` list and `MP4_FILES` map now
  cover all 100 films, so a future data refresh cannot drop the
  collection back to 16. `test/smoke.js` — counts updated (100
  classics; search covers 144 titles: 100 classics + 44 unique
  trending/top) and a new check that the 4 no-TMDB films are rating 0
  with an Archive thumbnail fallback. `public/data/meta.json` —
  fetch date and the 100-film verification note.
- **New titles (84):** Sex Madness, Reefer Madness, Abraham Lincoln,
  Tarzan's Revenge, The Phantom of the Opera, Gulliver's Travels,
  The Lost World, As You Like It, The Flying Deuces, The Little
  Princess, Tarzan and the Green Goddess, Battleship Potemkin,
  The Ghoul, The Iron Mask, Child Bride, The Amazing Adventure,
  Mr. Robinson Crusoe, Secret Agent, Que Viva Mexico, Great Guy,
  Haxan, Dressed to Kill, Meet John Doe, Impact, Sherlock Holmes
  and the Secret Weapon, War of the Wildcats, Inner Sanctum,
  Africa Screams, Captain Kidd, Blood on the Sun, Angel on My
  Shoulder, The Strange Love of Martha Ivers, Angel and the Badman,
  Private Snuffy Smith, Behind Green Lights, Dishonored Lady,
  The Red House, He Walked by Night, The Ghost Train, Abilene Town,
  Road to Happiness, Two Weeks to Live, House on Haunted Hill,
  The Bat, The Screaming Skull, Attack of the Giant Leeches,
  The Killer Shrews, Bride of the Gorilla, Teenagers from Outer
  Space, Killers from Space, Phantom from Space, Unknown World,
  The Incredible Petrified World, Indestructible Man, The Giant
  Gila Monster, Rage at Dawn, The Bushwhackers, Flesh and the Spur,
  My Outlaw Brother, The Hitch-Hiker, Kansas City Confidential,
  The Big Combo, Cyrano de Bergerac, Voyage to the Planet of
  Prehistoric Women, Bloody Pit of Horror, McLintock!, Grave of the
  Vampire, War of the Planets, Horror Express, Five Minutes to Live,
  The Over the Hill Gang, Sword of Lancelot, The City of the Dead,
  In the Year 2889, Assignment: Outer Space, Hercules and the
  Captive Women, Nightmare Castle, The Phantom Planet, The Silent
  Star, The Magic Sword, Atom Age Vampire, Gamera vs. Viras,
  The Terror, Creature from the Haunted Sea.

Tests run for this change (3 December 2026):

- `npm test`: **66 passed, 0 failed** (65 before, +1 new check).
- `node --check`: `public/js/app.js`, `tools/fetch-data.js`,
  `test/smoke.js` — all pass.
- Local server (port 3110): home **200**, served `classics.json`
  count 100, detail and watch pages for a new film **200**.
- Headless Chromium (Playwright, 1440×900), **0 JavaScript page
  errors**: home classics grid shows **100 cards**; detail page for
  classic-38 (Dressed to Kill) renders with a watch link; its watch
  page shows `<video id="watch-video">` with source
  `https://archive.org/download/dressed_to_kill/dressed_to_kill.mp4`
  and a "More classics" rail of **12** cards; Reefer Madness detail
  shows the Archive thumbnail poster
  (`archive.org/services/img/reefer_madness1938`); search for
  "Haunted Hill" returns 1 card.
- **Not verified:** actual video playback in a real browser was not
  observed — headless Chromium in this VM cannot reach the public
  internet (the same MP4 URLs return 206 via shell curl). No GitHub
  push and no deploy were done — the parent pushes, Vercel
  auto-deploys.
- **Flags for the parent (not blockers, from the harvest batches):**
  public-domain status was checked only as membership in the
  Archive's `feature_films` collection plus excluding obvious
  still-copyrighted studio titles — no per-title copyright-renewal
  check was done, and the 1960s–70s batch is inherently riskier
  (Horror Express, The Terror, McLintock! and the Italian peplum
  titles deserve a quick PD sanity check before publishing).
  Child Bride (1938) is an exploitation film about child marriage —
  a well-known public-domain title, but flagged on taste grounds.
  A few titles use their TMDB canonical title where it differs from
  the Archive title (e.g. The Silent Star = First Spaceship on
  Venus, Gamera vs. Viras = Destroy All Planets, War of the
  Wildcats = In Old Oklahoma); Archive titles were kept as display
  titles where the batch noted a difference.

## 16. Full data refresh — 3 December 2026

`tools/fetch-data.js` was re-run in full (TMDB token + RapidAPI key
obtained transiently from the registered connectors `custom.tmdb` and
`custom.streaming-availability` via `dynamic_credentials.py`, passed
only as environment variables to the run, never written to a file).
The run completed with no errors and no retries needed.

What changed vs the previous baked data (2–3 December 2026):

- Trending movies (12): **new** Spider-Man: Brand New Day (★ 8.4) and
  You Can See Everything (★ 8.4); **dropped** Violent Night 2 and The
  Hunchback, Soul of Paris. Order reshuffled (Avengers: Doomsday now
  first). Ratings/votes updated for the returning titles (e.g. The Man
  with the Bag ★ 5.6 → 5.9, 5 votes → 50).
- Trending shows (12): **new** Pride and Prejudice, Tulsa King
  (★ 8.3) and MobLand (★ 8.7); **dropped** One Piece, The Remarried
  Empress and Sweetpea.
- Top Movies / Top Shows (10 + 10): **unchanged titles and order**;
  providers and ratings re-fetched.
- Where-to-watch (Streaming Availability, US + AE): **41 of 44 titles**
  now have providers (was 40 of 44). New totals: trending movies 20 US
  + 7 AE options, trending shows 46 US + 11 AE, top movies 53 US + 16 AE,
  top shows 50 US + 7 AE. The 3 trending movies with none are the
  unreleased Avengers: Doomsday, Dune: Part Three and Hexed; TMDB
  fallback was needed for 0 titles.
- Classics (100): **no title dropped, no title added, same order.**
  All 100 Archive identifiers re-verified live against
  archive.org/metadata (mediatype movies + playable MP4). The 4
  classics that had no confident TMDB match in the expansion
  (Reefer Madness, The Amazing Adventure, Grave of the Vampire, In the
  Year 2889) **now all have TMDB matches** with posters and ratings,
  so all 100 classics are TMDB-enriched. Classic ratings are now
  rounded to 1 decimal place by the refresh script (e.g. Battleship
  Potemkin 7.566 → 7.6), which accounts for the small rating changes
  across the list.
- One fix found during the refresh: the script's `mp4Url` used
  `encodeURIComponent`, which leaves `(` and `)` unencoded, so the
  refresh rewrote 4 MP4 URLs to the unencoded form (Night of the Living
  Dead, Metropolis, Plan 9 from Outer Space, Carnival of Souls). The
  4 URLs were restored to the previously verified `%28`/`%29` form in
  `classics.json`, `mp4Url` in `tools/fetch-data.js` was fixed to
  encode parentheses explicitly, and all 4 restored URLs were
  re-verified with a Range request (HTTP 206, `video/mp4`, 100 bytes).

Tests run for this change (3 December 2026):

- `npm test`: **66 passed, 0 failed**.
- `node --check`: `tools/fetch-data.js`, `public/js/app.js` — pass.
- Local server (port 3111): home **200**, detail and watch pages **200**.
- Headless Chromium (Playwright, 1440×900), **0 JavaScript page
  errors**: home "Latest" rail starts Avengers: Doomsday, The Man with
  the Bag, Dune: Part Three, Whalefall, Street Fighter, Spider-Man:
  Brand New Day; classics grid shows **100 cards**; Spider-Man: Brand
  New Day detail (tmdb 969681) renders ★ 8.4, 145 min, overview, and a
  where-to-watch list with prices (Prime Video buy UHD 19.99 USD,
  Apple TV rent HD 19.99 AED, and more, US + UAE, "fetched 3 December
  2026"); The Godfather detail still shows its Streaming Availability
  providers (Paramount+ subscription, Apple TV rent 3.99 USD); the
  watch page for classic-01 shows `<video id="watch-video">` with the
  restored encoded Night of the Living Dead MP4 URL. The only console
  entries were `ERR_TUNNEL_CONNECTION_FAILED` resource loads — the
  headless Chromium in this VM cannot reach the public internet, the
  same known limitation as before, not a page error.
- **Not verified:** actual video playback in a real browser was not
  observed — headless Chromium in this VM cannot reach archive.org;
  the same MP4 URLs return 206 via shell curl. No GitHub push and no
  deploy were done — the parent pushes, Vercel auto-deploys.
