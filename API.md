# API Integration Documentation — Classic Films

Separate from the README. This file documents every API / external service
the site uses, how each is integrated, and how to replace it.

The site uses exactly two external services:

1. **TMDB** — catalogue data (titles, posters, ratings, overviews, watch providers).
2. **Internet Archive** — the films themselves (public-domain video) and live search.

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
  stream/rent/sell a title, per country).
- Poster/backdrop **paths only** — full image URLs are built from the
  configuration endpoint: `https://image.tmdb.org/t/p/w500/<poster_path>`.
- **It provides no video.** A TMDB-only site is a catalogue, not a player.

### How it is integrated

- **Baked data (primary):** `tools/fetch-data.js` fetches trending movies/TV,
  top-rated movies/TV, and details/credits for the 16 classics, and writes
  `public/data/classics.json`, `public/data/trending.json`, `public/data/top.json`
  (fetched 2 December 2026). The front end (`public/js/app.js`) reads these
  files; the site works fully without any live API call.
- **Live proxy (optional):** `GET /api/tmdb/<path>` is proxied server-side
  by `server.js` (Render/local, via `lib/proxy.js`) and by
  `api/tmdb/[...path].js` (Vercel). The token is sent as a Bearer header
  from the server only and never reaches the browser. The live Archive
  search on the home/search pages uses `/api/archive/*`, not TMDB.
- **Attribution:** every page footer carries "This product uses the TMDB API
  but is not endorsed or certified by TMDB" with a link to themoviedb.org,
  as TMDB's terms require. Posters are hotlinked from `image.tmdb.org`.

### Endpoints used

Base: `https://api.themoviedb.org/3` (all GET).

| Endpoint | Used for |
|---|---|
| `/configuration` | Image base URL (`https://image.tmdb.org/t/p/`) |
| `/trending/movie/week`, `/trending/tv/week` | Latest updates / recently updated rows |
| `/movie/top_rated`, `/tv/top_rated` | Top 10 movies / shows |
| `/movie/popular`, `/movie/now_playing` | (available via proxy; not baked in this release) |
| `/movie/{id}`, `/tv/{id}` | Details: runtime, overview, genres, poster |
| `/movie/{id}/credits` | Director + cast for classics |
| `/movie/{id}/watch/providers`, `/tv/{id}/watch/providers` | Where-to-watch (US + AE) |
| `/search/movie` | Finding a classic's TMDB id by title + year |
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

- **Watchmode** (`https://api.watchmode.com/`, docs at the same host) is
  the closest replacement for the where-to-watch part: it returns streaming
  availability for 436 services in 54 countries, maps titles by IMDb/TMDB
  id, and has a free Developer plan (2,500 credits/month, non-commercial,
  attribution). It also returns title metadata, but its catalogue is
  smaller than TMDB's for posters/ratings. Swap: replace the
  `/movie/{id}/watch/providers` calls in `tools/fetch-data.js` and
  `lib/proxy.js` with Watchmode `/v1/title/{id}/sources/?apiKey=…&regions=US,AE`
  (key as `apiKey` query parameter, server-side only), and keep TMDB — or
  use Watchmode's `/v1/search/` — for metadata. Watchmode's paid plans
  start at $349/month and include commercial use.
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

## 2. Internet Archive (archive.org)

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

- **The 16 classics** are baked into `public/data/classics.json` with
  their verified `archive_id`, `archive_url`, and `embed_url`. The theatre
  player (`public/js/app.js`, `initTheater`) opens an iframe to the
  Archive embed URL. No video file is ever copied to this repo or server.
- **Live search** (home + search pages) calls `GET /api/archive/search`,
  proxied server-side by `server.js` / `api/archive/[...path].js` to
  `advancedsearch.php?q=collection:feature_films AND mediatype:movies …`.
  If the live search fails, the page falls back to searching the baked
  classics only and says so.
- **Verification:** on 2 December 2026 every identifier was checked live
  against `/metadata/{id}` — each returned `mediatype: "movies"` and at
  least one playable MP4 file. `tools/fetch-data.js` re-runs this check
  on every refresh and aborts if any identifier fails.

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
