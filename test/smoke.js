/* Smoke tests for Classic Films (run with `npm test`).
   Static checks only — no network, no server needed:
   - every required file exists
   - package.json / vercel.json / render.yaml parse
   - all JSON data files parse and hold the expected counts
   - every classic has a verified Archive identifier + TMDB poster
   - every page links only to pages that exist (internal hrefs)
   - no secret-looking values (eyJ tokens, api keys) anywhere in the repo
   Exit 0 = all pass, 1 = a failure. */
"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
let failures = 0;
let passes = 0;

function check(name, ok, detail) {
  if (ok) { passes++; console.log("PASS " + name); }
  else { failures++; console.log("FAIL " + name + (detail ? " — " + detail : "")); }
}

function read(rel) { return fs.readFileSync(path.join(ROOT, rel), "utf8"); }
function exists(rel) { return fs.existsSync(path.join(ROOT, rel)); }

/* --- required files --- */
const required = [
  "package.json", "server.js", "vercel.json", "render.yaml",
  ".env.example", ".gitignore", "README.md", "API.md", "TEST-REPORT.md",
  "lib/proxy.js",
  "tools/fetch-data.js",
  "api/tmdb.js", "api/archive.js",
  "public/index.html", "public/movies.html", "public/series.html",
  "public/search.html", "public/detail.html", "public/watch.html", "public/dmca.html",
  "public/privacy.html", "public/terms.html", "public/about.html",
  "public/css/style.css", "public/js/app.js",
  "public/data/classics.json", "public/data/trending.json",
  "public/data/top.json", "public/data/meta.json",
];
required.forEach((f) => check("file exists: " + f, exists(f)));

/* --- configs parse --- */
let pkg;
try { pkg = JSON.parse(read("package.json")); check("package.json parses", true); }
catch (e) { check("package.json parses", false, e.message); }
try { JSON.parse(read("vercel.json")); check("vercel.json parses", true); }
catch (e) { check("vercel.json parses", false, e.message); }
try {
  const vercel = JSON.parse(read("vercel.json"));
  const rewrites = vercel.rewrites || [];
  check("vercel.json rewrites /api/tmdb/(.*) to /api/tmdb",
    rewrites.some((r) => r.source === "/api/tmdb/(.*)" && r.destination === "/api/tmdb"));
  check("vercel.json rewrites /api/archive/(.*) to /api/archive",
    rewrites.some((r) => r.source === "/api/archive/(.*)" && r.destination === "/api/archive"));
} catch (e) { check("vercel.json rewrites readable", false, e.message); }
check("no catch-all [...path].js API files remain (single entry points only)",
  !exists("api/tmdb/[...path].js") && !exists("api/archive/[...path].js"));
check("Vercel API entry points parse the sub-path from req.url",
  read("api/tmdb.js").includes("req.url") && read("api/archive.js").includes("req.url"));
try {
  const yaml = read("render.yaml");
  check("render.yaml has build/start commands",
    yaml.includes("buildCommand: npm install") && yaml.includes("startCommand: npm start") && yaml.includes("healthCheckPath: /health"));
} catch (e) { check("render.yaml readable", false, e.message); }
check("package.json has start + test scripts",
  !!(pkg && pkg.scripts && pkg.scripts.start === "node server.js" && pkg.scripts.test));

/* --- data files --- */
let classics, trending, top;
try {
  classics = JSON.parse(read("public/data/classics.json"));
  check("classics.json parses, 100 films", classics.count === 100 && classics.classics.length === 100);
  const bad = classics.classics.filter((c) => !c.archive_id || !c.embed_url || (!c.poster_path && !c.archive_id) || (!c.tmdb_id && c.poster_path));
  check("every classic has archive_id + embed + (TMDB poster or Archive thumbnail fallback)", bad.length === 0,
    bad.map((c) => c.title).join(", "));
  const noTmdb = classics.classics.filter((c) => !c.tmdb_id);
  check("classics without a TMDB match have rating 0 and an Archive thumbnail fallback",
    noTmdb.every((c) => c.rating === 0 && !c.poster_path), noTmdb.map((c) => c.title).join(", "));
  const noMp4Note = classics.classics.filter((c) => !c.embed_url.startsWith("https://archive.org/embed/"));
  check("every classic embed is an archive.org embed", noMp4Note.length === 0);
  const noMp4 = classics.classics.filter((c) => !c.mp4_url || !c.mp4_url.startsWith("https://archive.org/download/") || !c.mp4_file || !c.mp4_size_bytes);
  check("every classic has a direct archive.org/download mp4_url + file + size", noMp4.length === 0,
    noMp4.map((c) => c.title).join(", "));
  const appJs = read("public/js/app.js");
  check("watch page uses a native <video> with mp4_url, not an embed iframe",
    appJs.includes("initWatch") && appJs.includes("<video") && appJs.includes("c.mp4_url") && !appJs.includes("archive.org/embed") && !appJs.includes("<iframe"));
  check("no theatre modal remains (no data-play-classic / initTheater / theatre markup)",
    !appJs.includes("data-play-classic") && !appJs.includes("initTheater") && !appJs.includes("theater") &&
    !read("public/index.html").includes('id="theater"') && !read("public/detail.html").includes('id="theater"'));
  check("watch page links from hero + detail point to /watch.html?id=",
    (appJs.match(/\/watch\.html\?id=/g) || []).length >= 2);
  const watchHtml = read("public/watch.html");
  check("watch.html exists as a full page (data-page=watch, watch-root, watch-more, same header/footer)",
    watchHtml.includes('data-page="watch"') && watchHtml.includes('id="watch-root"') && watchHtml.includes('id="watch-more"') &&
    watchHtml.includes('class="site-header"') && watchHtml.includes('class="site-footer"'));
} catch (e) { check("classics.json parses", false, e.message); }
try {
  trending = JSON.parse(read("public/data/trending.json"));
  check("trending.json: 12 movies + 12 shows",
    trending.movies.length === 12 && trending.shows.length === 12);
  check("trending titles have no download/piracy fields",
    !JSON.stringify(trending).match(/\btorrent\b|\bmagnet\b|download_url|watch_url|embed_url|[^a-z]magnet:/i));
  const allTrending = [...trending.movies, ...trending.shows];
  const badSa = allTrending.filter((t) => !t.providers_sa || !Array.isArray(t.providers_sa.US) || !Array.isArray(t.providers_sa.AE) ||
    ![...t.providers_sa.US, ...t.providers_sa.AE].every((o) => o.service && o.type && "quality" in o && "price" in o && "link" in o));
  check("every trending title has providers_sa {US, AE} with service/type/quality/price/link options",
    badSa.length === 0, badSa.map((t) => t.title).join(", "));
  const badSrc = allTrending.filter((t) => !["streaming-availability", "tmdb", "none"].includes(t.providers_source));
  check("every trending title has a providers_source of streaming-availability/tmdb/none",
    badSrc.length === 0, badSrc.map((t) => t.title).join(", "));
  const saCount = allTrending.filter((t) => t.providers_source === "streaming-availability").length;
  check("at least 20 trending titles have Streaming Availability providers", saCount >= 20, "got " + saCount);
} catch (e) { check("trending.json parses", false, e.message); }
try {
  top = JSON.parse(read("public/data/top.json"));
  check("top.json: 10 top movies + 10 top shows",
    top.top_movies.length === 10 && top.top_shows.length === 10);
  const allTop = [...top.top_movies, ...top.top_shows];
  const badTop = allTop.filter((t) => !t.providers_sa || !Array.isArray(t.providers_sa.US) || !Array.isArray(t.providers_sa.AE) ||
    !["streaming-availability", "tmdb", "none"].includes(t.providers_source));
  check("every top title has providers_sa + providers_source", badTop.length === 0,
    badTop.map((t) => t.title).join(", "));
} catch (e) { check("top.json parses", false, e.message); }

/* --- search covers the full catalogue (trending + top + classics) --- */
try {
  const appJs = read("public/js/app.js");
  check("initSearch merges topMovies/topShows into the search set, de-duplicated by tmdb_id",
    appJs.includes("data.movies.concat(data.topMovies") && appJs.includes("data.shows.concat(data.topShows") &&
    appJs.includes("mergeUnique"));
  const seen = new Set();
  let unique = 0;
  [...trending.movies, ...trending.shows, ...top.top_movies, ...top.top_shows].forEach((t) => {
    if (!seen.has(t.tmdb_id)) { seen.add(t.tmdb_id); unique++; }
  });
  check("search covers 144 titles: 100 classics + 44 unique trending/top titles",
    classics.classics.length === 100 && unique === 44, "unique trending/top: " + unique);
  const topOnly = [...top.top_movies, ...top.top_shows].filter((t) =>
    ![...trending.movies, ...trending.shows].some((x) => x.tmdb_id === t.tmdb_id));
  check("top-only titles exist and are now searchable (e.g. The Godfather, Breaking Bad)",
    topOnly.length > 0 && topOnly.some((t) => t.title === "The Godfather") &&
    topOnly.some((t) => t.title === "Breaking Bad"), "top-only: " + topOnly.length);
  const allTitles = [...classics.classics.map((c) => c.title),
    ...trending.movies, ...trending.shows, ...top.top_movies, ...top.top_shows].map((t) => typeof t === "string" ? t : t.title);
  check("Inception is not in the baked catalogue (live TMDB search is what finds it)",
    !allTitles.some((t) => (t || "").toLowerCase() === "inception"));
} catch (e) { check("search coverage checks", false, e.message); }

/* --- Streaming Availability attribution + rendering --- */
try {
  const appJs = read("public/js/app.js");
  check("detail page renders providers_sa first with service/type/quality/price/link",
    appJs.includes("providers_sa") && appJs.includes("Streaming Availability, fetched 3 December 2026") &&
    appJs.includes("o.price.formatted") && appJs.includes("class=\\\"providers\\\""));
  check("detail page keeps TMDB providers as fallback (stream/rent/buy, no link out)",
    appJs.includes("Availability from TMDB watch providers") && appJs.includes("rent on") && appJs.includes("buy on"));
  const footerPages = ["index.html", "detail.html", "movies.html", "series.html", "search.html",
    "dmca.html", "about.html", "terms.html", "privacy.html", "watch.html"];
  const noAttr = footerPages.filter((p) => !read("public/" + p).includes("Where-to-watch data: Streaming Availability"));
  check("every page footer carries the Streaming Availability attribution", noAttr.length === 0, noAttr.join(", "));
  const meta = JSON.parse(read("public/data/meta.json"));
  check("meta.json records the 2026-12-03 Streaming Availability refresh",
    meta.fetched === "2026-12-03" && JSON.stringify(meta.notes).includes("Streaming Availability"));
} catch (e) { check("Streaming Availability checks", false, e.message); }

/* --- live TMDB search + detail, no TMDB button --- */
try {
  const appJs = read("public/js/app.js");
  const pages = ["index.html", "movies.html", "series.html", "search.html", "detail.html",
    "watch.html", "dmca.html", "about.html", "terms.html", "privacy.html"];
  check("no \"View on TMDB\" button text remains in app.js or any HTML page",
    !appJs.includes("View on TMDB") && !pages.some((p) => read("public/" + p).includes("View on TMDB")));
  check("app.js has no themoviedb.org link (detail pages do not link out to TMDB)",
    !appJs.includes("themoviedb.org"));
  check("live search queries the TMDB proxy and renders a live section",
    appJs.includes("/api/tmdb/search/movie?query=") && appJs.includes("/api/tmdb/search/tv?query=") &&
    appJs.includes("From TMDB — live") && appJs.includes("tmdbToItem"));
  check("live search only runs when the baked search has no movie/show match",
    appJs.includes("if (movies.length || shows.length)"));
  check("live detail fetches TMDB details + credits + watch providers and renders on-site",
    appJs.includes("/api/tmdb/\" + kind + \"/\" + id") && appJs.includes("/credits?language=en-US") &&
    appJs.includes("/watch/providers") && appJs.includes("Live details from TMDB") &&
    appJs.includes("renderDetail(data, live, type, true)"));
  check("live detail falls back gracefully without a token (503 / failure message)",
    appJs.includes("TMDB_READ_ACCESS_TOKEN set on the server"));
  check("live TMDB providers are normalised to service names only, no links",
    appJs.includes("tmdbProvidersToBaked") && appJs.includes("provider_name"));
} catch (e) { check("live TMDB checks", false, e.message); }

/* --- internal links resolve --- */
const pages = ["index.html", "movies.html", "series.html", "search.html", "detail.html",
  "watch.html", "dmca.html", "privacy.html", "terms.html", "about.html"];
const pageSet = new Set(pages);
let broken = [];
pages.forEach((p) => {
  const html = read("public/" + p);
  const hrefs = [...html.matchAll(/href="(\/[^"#?]*)(?:[?#][^"]*)?"/g)].map((m) => m[1]);
  hrefs.forEach((h) => {
    if (h === "/") return;
    if (h.startsWith("/data/") || h.startsWith("/css/") || h.startsWith("/js/")) return;
    const file = h.replace(/^\//, "");
    if (!pageSet.has(file) && !exists("public/" + file)) broken.push(p + " -> " + h);
  });
});
check("all internal page links resolve", broken.length === 0, broken.join("; "));

/* --- no secrets in the repo --- */
/* Flag real-looking secrets, not "<token>" placeholders or empty values. */
const secretRe = /eyJ[A-Za-z0-9_-]{20,}|api[_-]?key[ \t]*[:=][ \t]*['"][A-Za-z0-9]{16,}['"]|TMDB_READ_ACCESS_TOKEN[ \t]*=[ \t]*(?!<)\S+/i;
let secretFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(js|json|html|css|md|yaml|example)$/.test(entry.name)) {
      const text = fs.readFileSync(full, "utf8");
      // .env.example may name the variable but must not carry a value.
      if (secretRe.test(text)) secretFiles.push(path.relative(ROOT, full));
    }
  }
}
walk(ROOT);
check("no secret-looking values in the repo", secretFiles.length === 0, secretFiles.join(", "));

console.log(`\n${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
