# API Integration Documentation — Classic Films

Separate from the README. This file documents every API / external service
the site uses, how each is integrated, and how to replace it.

The site uses exactly three external services:

1. **TMDB** — catalogue data (titles, posters, ratings, overviews).
2. **Streaming Availability** — where-to-watch data (which services stream/rent/sell a title, per country, with prices and deep links).
3. **Internet Archive** — the films themselves (public-domain video) and live search.

It uses no other API. There is no analytics, no ads service, and no payment
service.

---

## 1. TMDB (The Movie Database)

- **Official documentation:** https://developer.themoviedb.org/docs
- **Getting started:** https://developer.themoviedb.org/docs/getting-started
- **API terms of use:** https://www.themoviedb.org/api-terms-of-use
- **Rate limiting:** https://developer.themoviedb.org/docs/rate-limiting
- **Commercial use:** https://www.themoviedb.org/api-for-business (contact sales@themoviedb.org)

### Why TMDB was selected

It is the largest free movie/TV catalogue API with posters, ratings,
overviews, runtimes, genres and per-country watch-provider data in one
place; it supports the site's six reference languages; and its free tier
was verified working live on 2 December 2026 (12/12 test calls, HTTP 200).
Alternatives evaluated the same day: OMDb (1,000 requests/day free, no
posters/watch providers) and a RapidAPI YTS wrapper (250 requests/month,
rated 3.4, "Not Official", unstable). TMDB was the clear fit.

### What it provides

- Search, movie/TV details, credits, images, trending, popular, top-rated,
  now-playing, genres, discover, and **watch providers** (which services
  stream/rent/sell a title, per country). The watch-provider data is now
  kept only as a **fallback**: the detail page shows Streaming Availability
  data first (see §2) and uses TMDB providers only when Streaming
  Availability has no listing for a title.
- Poster/backdrop **paths only** — full image URLs are built from the
  configuration endpoint: `https://image.tmdb.org/t/p/w500/<poster_path>`.
- **It provides no video.** A TMDB-only site is a catalogue, not a player.

### How it is integrated

- **Baked data (primary):** `tools/fetch-data.js` fetches trending movies/TV,
  top-rated movies/TV, and details/credits for the 100 classics, and writes
  `public/data/classics.json`, `public/data/trending.json`, `public/data/top.json`
  (fetched 3 December 2026). The front end (`public/js/app.js`) reads these
  files; the site works fully without any live API call.
- **Live proxy (optional):** `GET /api/tmdb/<path>` is proxied server-side
  by `server.js` (Render/local, via `lib/proxy.js`) and by
  `api/tmdb/[...path].js` (Vercel). The token is sent as a Bearer header
  from the server only and never reaches the browser. The live Archive
  search on the home/search pages uses `/api/archive/*`, not TMDB.
  The proxy also powers **live TMDB search and live detail pages** —
  see "Live search and live detail pages" below.
- **Attribution:** every page footer carries "This product uses the TMDB API
  but is not endorsed or certified by TMDB" with a link to themoviedb.org,
  as TMDB's terms require. Posters are hotlinked from `image.tmdb.org`.

### Live search and live detail pages

- **Search (`public/js/app.js`, `initSearch`):** baked results are shown
  first (all 60 catalogue titles). Only when the baked search has no
  movie/show match does the page query the live proxy,
  `GET /api/tmdb/search/movie?query=<q>` and
  `GET /api/tmdb/search/tv?query=<q>` (first 12 results combined,
  de-duplicated against the baked catalogue by TMDB id), rendered under
  "From TMDB — live" as normal cards linking to the detail page.
- **Detail (`initDetail` / `renderDetail`):** a
  `detail.html?type=movie|tv&id=<tmdb_id>` not in the baked data is
  fetched live: `GET /api/tmdb/movie|tv/<id>`,
  `/credits` (director + top 10 cast) and `/watch/providers` (US + AE,
  service names only). The full details render on the site — title,
  year, rating, runtime/seasons, genres, overview, poster, director,
  cast, where-to-watch.
- **Without a token** the proxy answers 503: search falls back silently
  to the baked results + "nothing matches" message, and the detail page
  shows a "not found" message noting that live details need
  `TMDB_READ_ACCESS_TOKEN` on the server. Nothing renders broken.
- **No "View on TMDB" button:** detail pages (and the watch page meta
  table) no longer link out to TMDB for the film itself — the button and
  the TMDB meta-table row were removed, and the TMDB watch-provider
  fallback renders service names only, with no link. TMDB attribution
  stays in every page footer, as the licence requires.
- **Vercel:** set `TMDB_READ_ACCESS_TOKEN` in Project Settings →
  Environment Variables (Production) for live search/detail to work
  live; without it the site stays baked-only.

### Endpoints used

Base: `https://api.themoviedb.org/3` (all GET).

| Endpoint | Used for |
|---|---|
| `/configuration` | Image base URL (`https://image.tmdb.org/t/p/`) |
| `/trending/movie/week`, `/trending/tv/week` | Latest updates / recently updated rows |
| `/movie/top_rated`, `/tv/top_rated` | Top 10 movies / shows |
| `/movie/popular`, `/movie/now_playing` | (available via proxy; not baked in this release) |
| `/movie/{id}`, `/tv/{id}` | Details: runtime, overview, genres, poster — also used for live detail pages for titles not in the baked catalogue |
| `/movie/{id}/credits` | Director + cast for classics — also used for live detail pages |
| `/movie/{id}/watch/providers`, `/tv/{id}/watch/providers` | Where-to-watch (US + AE) — also used for live detail pages (service names only) |
| `/search/movie`, `/search/tv` | Live search on the search page when the baked catalogue has no match (plus finding a classic's TMDB id by title + year) |
| `/genre/movie/list`, `/genre/tv/list` | Genre names |
| `/configuration/languages` | Language list (187 entries) |

The server-side proxy only allows these path prefixes (see
`lib/proxy.js`): `trending/`, `movie/`, `tv/`, `search/`, `genre/`,
`configuration`, `discover/`. Anything else returns HTTP 400.

### Request / response examples

Request (server-side only):

```
GET https://api.themoviedb.org/3/trending/movie/week?language=en-US
Authorization: Bearer <TMDB_READ_ACCESS_TOKEN>
Accept: application/json
```

Response (abridged):

```json
{
  "page": 1,
  "results": [
    {
      "id": 27205,
      "title": "Inception",
      "overview": "Cobb, a skilled thief…",
      "poster_path": "/9gk7adHYeDvHkCSEqAvQNLV5Uge.jpg",
      "backdrop_path": "/s3TBrRGB1iav7gFOCNx3H31MoES.jpg",
      "release_date": "2010-07-15",
      "vote_average": 8.4,
      "vote_count": 38000,
      "genre_ids": [28, 878, 12]
    }
  ],
  "total_pages": 500,
  "total_results": 10000
}
```

Watch providers — `GET /movie/27205/watch/providers`:

```json
{
  "results": {
    "US": {
      "link": "https://www.themoviedb.org/movie/27205-inception/watch?locale=US",
      "flatrate": [{ "provider_name": "Netflix", "provider_id": 8 }]
    },
    "AE": { "link": "https://www.themoviedb.org/movie/27205-inception/watch?locale=AE", "flatrate": [] }
  }
}
```

### Authentication

- **API Read Access Token (v4 auth)** — the long token from TMDB account
  settings → API. Sent as `Authorization: Bearer <token>`.
- The short v3 **API Key** is a different value and does **not** work as a
  Bearer token (verified: it returns HTTP 401 "Invalid API key").
- The token lives in the environment variable `TMDB_READ_ACCESS_TOKEN`
  only. It is never in a file, never in a URL, and never sent to the
  browser. The proxy returns HTTP 503 when it is not set.

### Environment variables

| Variable | Value |
|---|---|
| `TMDB_READ_ACCESS_TOKEN` | API Read Access Token (optional) |
| `PORT` | Server port (Render injects it; default 3000 locally) |

### Rate limits, pricing, limitations

- **Pricing:** free for **non-commercial** use with attribution. Commercial
  use (charging users, ads, driving revenue, ML/AI training on the data)
  needs a separate written agreement and a commercial key — fees may apply.
- **Rate limit:** the old 40-requests-per-10-seconds limit was disabled in
  Dec 2019; TMDB documents upper limits "somewhere in the 40 requests per
  second range" and asks callers to respect HTTP 429 responses. This site
  makes at most a few dozen requests per data refresh, and none per page
  view (baked data), so it is far inside the limit.
- **Caching:** TMDB allows caching for **no longer than 6 months**. The
  baked data is dated 2 December 2026; refresh with `npm run fetch-data`.
- **Other limits:** no selling or sublicensing of API data; no ML/AI
  training on it; no SLA on the free tier.
- **Honesty rule used by this site:** a title with no watch providers and
  a 0.0 rating is shown as unreleased / not currently streaming, never
  assigned an invented provider.

### How to replace TMDB

- **Streaming Availability** (see §2) is the replacement already in
  use for the where-to-watch part, and **Watchmode**
  (`https://api.watchmode.com/`, docs at the same host) is the closest
  alternative to it: it returns streaming availability for 436 services
  in 54 countries, maps titles by IMDb/TMDB id, and has a free Developer
  plan (2,500 credits/month, non-commercial, attribution). It also
  returns title metadata, but its catalogue is smaller than TMDB's for
  posters/ratings. Swap: replace the `/movie/{id}/watch/providers` calls
  in `tools/fetch-data.js` and `lib/proxy.js` with Watchmode
  `/v1/title/{id}/sources/?apiKey=…&regions=US,AE` (key as `apiKey` query
  parameter, server-side only), and keep TMDB — or use Watchmode's
  `/v1/search/` — for metadata. Watchmode's paid plans start at
  $349/month and include commercial use.
- **OMDb** (`https://www.omdbapi.com/`) is a simpler replacement for
  ratings/overviews only (1,000 requests/day free, IMDb/Rotten Tomatoes/
  Metacritic ratings in one call, non-commercial). It has no posters of
  TMDB quality and no watch providers, so the where-to-watch box would
  have to be dropped or replaced with Watchmode.
- In all cases: change only `tools/fetch-data.js` (what is fetched) and
  `lib/proxy.js` (what is proxied); the baked JSON shape in
  `public/data/` and the front end stay the same if you keep the same
  field names.

---

## 2. Streaming Availability (Movie of the Night)

- **Official site:** https://www.movieofthenight.com/
- **Documentation:** https://docs.movieofthenight.com/
- **RapidAPI listing:** https://rapidapi.com/movie-of-the-night-movie-of-the-night-default/api/streaming-availability
- **Direct API base:** https://api.movieofthenight.com/v4 (this site uses the RapidAPI host instead)

### Why Streaming Availability was selected

TMDB's watch-provider data is a flat list of streaming services per
country — no rent/buy prices, no deep links, no quality, and it was going
stale between refreshes. Streaming Availability returns all of that, in
local currency, for 65 countries, and — unlike TMDB and Watchmode's free
plans — it allows **commercial use on every plan, free included**, with
attribution when the data is shown publicly. That matters if the site is
ever monetised. Watchmode (evaluated 2 December 2026) is the closest
alternative: free Developer plan 2,500 credits/month, non-commercial only,
paid from $349/month. Streaming Availability's free plan was verified
working live on 3 December 2026 (6/6 test calls, HTTP 200, via the
connector `custom.streaming-availability`).

### What it provides

- **Get Show** — one movie or series by IMDb id (`tt0068646`) or TMDB id
  (`movie/27205`, `tv/1396`), with title, overview, genres, cast, rating,
  images, and `streamingOptions` keyed by country code. Each option has
  the service, type (`subscription`, `rent`, `buy`, `free`, `addon`),
  video quality, subtitles/audio, a deep link into the service, and a
  price object (`amount`, `currency`, `formatted`) for rent/buy options.
- **Search by title / by filters** — find shows by title, genre, year,
  streaming catalogue and more (used only in testing, not baked in).
- **It provides no video and no playback.** It is where-to-watch only.

### How it is integrated

- **Baked data (primary):** `tools/fetch-data.js` calls Get Show for
  every catalogue title (44 titles: 12 trending movies + 12 trending
  shows + 10 top movies + 10 top shows), once for `country=us` and once
  for `country=ae` — 88 calls per refresh, well inside the free
  1,000/month limit. The result is stored per title in
  `public/data/trending.json` and `public/data/top.json` as
  `providers_sa: { US: [...], AE: [...] }`, each option
  `{ service, type, quality, price, link }`, plus `providers_source`
  (`"streaming-availability"`, `"tmdb"` or `"none"`). The TMDB
  `providers` field is kept unchanged as a fallback. The front end
  (`public/js/app.js`, `providersHTML`) renders the Streaming
  Availability options first, grouped by country, with type, quality and
  price; it falls back to the TMDB list only when Streaming Availability
  has nothing for that title, and says honestly when neither source has
  anything. A 404 or other error for one title never aborts the refresh
  and never invents a provider.
- **Live proxy:** none. There is no `/api/streaming-availability/*`
  proxy — the data is baked in like the TMDB catalogue, so no RapidAPI
  key is ever sent to the browser and no per-visitor call burns the
  monthly quota.
- **Attribution:** every page footer carries "Where-to-watch data:
  Streaming Availability, fetched 3 December 2026", the detail page
  carries the same source line under the provider list, and `public/about.html`
  names the source — as the terms require when data is shown publicly.
- **First refresh:** 3 December 2026. Of the 44 titles, 40 have
  Streaming Availability providers (40 in the US, 27 in the UAE,
  158 options US + 40 AE in total); the 4 without — Avengers: Doomsday,
  Violent Night 2, Dune: Part Three, Hexed — are unreleased titles with
  no providers in either source. No title needed the TMDB fallback.

### Endpoints used

Base (RapidAPI): `https://streaming-availability.p.rapidapi.com` (all GET).

| Endpoint | Used for |
|---|---|
| `/shows/{id}?country=us` | Get Show, US options (`{id}` = `tt…`, `movie/<tmdb_id>` or `tv/<tmdb_id>`) |
| `/shows/{id}?country=ae` | Get Show, UAE options |
| `/shows/search/title?country=us&title=…` | Title search (tested only) |
| `/shows/search/filters?country=us&catalogs=…&show_type=…` | Filter search (tested only) |

### Request / response examples

Request (refresh script only, server-side):

```
GET https://streaming-availability.p.rapidapi.com/shows/movie/27205?country=ae
x-rapidapi-key: <RAPIDAPI_KEY>
x-rapidapi-host: streaming-availability.p.rapidapi.com
Accept: application/json
```

Response (abridged — Inception, UAE):

```json
{
  "title": "Inception",
  "releaseYear": 2010,
  "rating": 86,
  "tmdbId": "movie/27205",
  "imdbId": "tt1375666",
  "streamingOptions": {
    "ae": [
      { "service": { "name": "Apple TV" }, "type": "rent", "quality": "hd",
        "price": { "amount": "18.99", "currency": "AED", "formatted": "18.99 AED" },
        "link": "https://tv.apple.com/ae/movie/inception/…" },
      { "service": { "name": "Apple TV" }, "type": "buy", "quality": "hd",
        "price": { "amount": "54.99", "currency": "AED", "formatted": "54.99 AED" },
        "link": "https://tv.apple.com/ae/movie/inception/…" }
    ]
  }
}
```

### Authentication

- **RapidAPI key** — the user's RapidAPI key, sent as the
  `x-rapidapi-key` header with `x-rapidapi-host:
  streaming-availability.p.rapidapi.com`. The same key works for any
  RapidAPI API the user subscribes to; it is **not** a Movie of the Night
  direct key (the direct API uses an `X-API-Key` header instead and is
  not used here).
- The key lives in the environment variable `RAPIDAPI_KEY` only, read by
  `tools/fetch-data.js`. It is never in a file, never in a URL, and never
  sent to the browser. Without it the refresh script still runs but bakes
  in TMDB providers only and says so.

### Environment variables

| Variable | Value |
|---|---|
| `RAPIDAPI_KEY` | RapidAPI key for Streaming Availability (needed only for the data refresh) |
| `TMDB_READ_ACCESS_TOKEN` | TMDB Read Access Token (see §1) |

### Rate limits, pricing, limitations

- **Pricing (RapidAPI):** free Basic plan **1,000 requests/month, hard
  limit**, 1,000 requests/hour rate limit. Pro $69/month for 25,000,
  Ultra $139 for 100,000, Mega $399 for 1,000,000. No overage fees —
  the quota is a hard stop.
- **Commercial use:** allowed on **every plan, free included**, with
  attribution when the data is shown publicly.
- **Usage by this site:** 88 calls per full refresh (44 titles × 2
  countries). At one refresh every few months this is a small fraction of
  the free quota. There are no per-visitor calls, so the quota cannot be
  burned by traffic.
- **Limitations:** availability and prices change — the baked data goes
  stale between refreshes, so refresh every few months and keep the
  "fetched 3 December 2026" date honest. A title can have options in the
  US and none in the UAE (or vice versa); the page shows each country
  separately. Search endpoints return a plain list for title search but
  an object with `shows`/`hasMore` for filter search — the test helper
  handles both.

### How to replace Streaming Availability

- **Watchmode** (`https://api.watchmode.com/`) is the closest
  replacement for the where-to-watch part: `GET /v1/title/{id}/sources/?apiKey=…&regions=US,AE`
  returns streaming sources by IMDb/TMDB id. Free Developer plan 2,500
  credits/month, non-commercial with attribution; paid from $349/month
  for commercial use. Swap: replace the `saProviders`/`saCountry`
  functions in `tools/fetch-data.js` with Watchmode calls and map its
  source objects into the same `providers_sa` shape
  (`{ service, type, quality, price, link }`); the front end and the
  baked JSON shape stay the same.
- **TMDB watch providers** are already the fallback in this codebase —
  removing Streaming Availability entirely just means deleting the
  `providers_sa` fetch and letting `providersHTML` use `providers`
  (it already does when `providers_sa` is empty).
- In all cases: change only `tools/fetch-data.js` (what is fetched); the
  baked JSON shape and the front end stay the same if you keep the same
  field names.

---

## 3. Internet Archive (archive.org)

- **Official site:** https://archive.org/
- **Advanced Search API:** https://archive.org/advancedsearch.php
  (documented at https://archive.org/services/docs/api/advancedsearch.html)
- **Metadata API:** https://archive.org/metadata/{identifier}
  (documented at https://archive.org/services/docs/api/metadata.html)
- **Embed player:** https://archive.org/embed/{identifier}

### Why the Internet Archive was selected

It is the only source that legally hosts full public-domain feature films
with a free, key-free API and an official embed player. The alternative —
hosting video files ourselves — would mean storing and serving gigabytes
of video and taking on the rights judgement for every title. The Archive
does both, and its items carry their own rights metadata.

### What it provides

- **Advanced Search** — search the `feature_films` collection by title,
  year, mediatype, and more; returns identifiers, titles, years.
- **Metadata** — per-identifier details: title, year, mediatype, and the
  full file list (formats, sizes), which is how a playable video file is
  verified.
- **Embed player** — `https://archive.org/embed/{identifier}` plays the
  film in an iframe on this site. The item page is
  `https://archive.org/details/{identifier}`.

### How it is integrated

- **The 100 classics** are baked into `public/data/classics.json` with
  their verified `archive_id`, `archive_url`, and `embed_url`. The watch
  page (`public/watch.html`, `public/js/app.js`, `initWatch`) plays each
  film as a direct MP4 stream from `archive.org/download/…` (see "Direct
  MP4 player" in the README). No video file is ever copied to this repo
  or server. The 4 classics with no confident TMDB match (Reefer Madness,
  The Amazing Adventure, Grave of the Vampire, In the Year 2889) have
  `poster_path: null` and `rating: 0`; the site shows the Archive
  thumbnail (`archive.org/services/img/<id>`) as their poster and
  "Unrated" instead of inventing a poster or rating.
- **Live search** (home + search pages) calls `GET /api/archive/search`,
  proxied server-side by `server.js` / `api/archive/[...path].js` to
  `advancedsearch.php?q=collection:feature_films AND mediatype:movies …`.
  If the live search fails, the page falls back to searching the baked
  classics only and says so.
- **Verification:** on 2 December 2026 the original 16 identifiers were
  checked live against `/metadata/{id}` — each returned `mediatype:
  "movies"` and at least one playable MP4 file. On 3 December 2026 the
  collection was expanded to 100 the same way: 84 more films harvested
  from `collection:feature_films` sorted by downloads, each Range-verified
  (HTTP 206, video/mp4) on its chosen MP4. `tools/fetch-data.js` re-runs
  this check on every refresh and aborts if any identifier fails.

### Endpoints used

| Endpoint | Used for |
|---|---|
| `GET https://archive.org/advancedsearch.php?q=…&fl[]=identifier&fl[]=title&fl[]=year&fl[]=mediatype&rows=12&output=json` | Live Archive search (feature films) |
| `GET https://archive.org/metadata/{identifier}` | Verifying an identifier + its files |
| `GET https://archive.org/embed/{identifier}` | The in-site player (iframe) |
| `GET https://archive.org/details/{identifier}` | "View on Internet Archive" links |
| `GET https://archive.org/services/img/{identifier}` | Thumbnail for live search results |

### Request / response examples

Advanced search:

```
GET https://archive.org/advancedsearch.php?q=collection%3Afeature_films+AND+mediatype%3Amovies+AND+title%3A%28%22Nosferatu%22%29&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=year&fl%5B%5D=mediatype&rows=5&output=json
```

```json
{
  "response": {
    "numFound": 5,
    "docs": [
      { "identifier": "nosferatu_201508", "title": "Nosferatu", "mediatype": "movies" }
    ]
  }
}
```

Metadata (abridged):

```json
{
  "metadata": { "identifier": "nosferatu_201508", "title": "Nosferatu", "mediatype": "movies" },
  "files": [
    { "name": "dom-6567newnosferatu.mp4", "format": "h.264", "size": "1234567890" }
  ]
}
```

### Authentication

- **None.** The Archive APIs used here are public and key-free. No
  environment variables are needed for the Archive.

### Rate limits, pricing, limitations

- **Pricing:** free. No key, no paid tier for these endpoints.
- **Rate limits:** none published for these read endpoints. The site
  makes at most one search request per user search and one metadata
  request per identifier per refresh; be polite and do not scrape in bulk.
- **Limitations:**
  - Not every Archive item is a clean copy of the film — some are
    colourised re-uploads, double features, or low-quality transfers.
    The 16 chosen identifiers were picked for being the film itself with
    a playable file, and are re-verified on every refresh.
  - Public-domain status can differ by country, and a modern restoration
    or a new score can carry fresh rights. The site states US public-domain
    status and tells the reader to check local law.
  - The embed player depends on archive.org being reachable from the
    visitor's browser. If it is blocked (for example, on some networks),
    the film will not play; the detail page always links to the Archive
    item page as a fallback.
  - Archive search results can include items whose rights are unclear —
    the site links to the item page and tells the reader to check the
    item's own rights, rather than playing search results in-line.

### How to replace the Internet Archive

- **Direct embed, no API:** the only hard dependency is the embed URL
  pattern. Any other host of public-domain video that offers an embed
  player (for example, Wikimedia Commons video, or a self-hosted file
  you have rights to) can replace it by changing `embed_url` /
  `archive_url` in `public/data/classics.json` and the
  `archive.org/embed/` URL in `public/js/app.js`. The live Archive search
  would then need to be removed or pointed at the new source.
- **Self-hosting:** download the Archive MP4 files you have verified as
  public domain, serve them from `public/assets/` with a `<video>` tag,
  and drop the Archive dependency entirely. This costs bandwidth and
  storage, and you take on the rights judgement yourself — keep the
  per-title public-domain notes if you do this.
