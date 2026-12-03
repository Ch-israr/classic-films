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
  "api/tmdb/[...path].js", "api/archive/[...path].js",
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
  check("classics.json parses, 16 films", classics.count === 16 && classics.classics.length === 16);
  const bad = classics.classics.filter((c) => !c.archive_id || !c.poster_path || !c.embed_url || !c.tmdb_id);
  check("every classic has archive_id + poster + embed + tmdb_id", bad.length === 0,
    bad.map((c) => c.title).join(", "));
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
} catch (e) { check("trending.json parses", false, e.message); }
try {
  top = JSON.parse(read("public/data/top.json"));
  check("top.json: 10 top movies + 10 top shows",
    top.top_movies.length === 10 && top.top_shows.length === 10);
} catch (e) { check("top.json parses", false, e.message); }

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
