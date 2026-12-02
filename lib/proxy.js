/* Shared server-side proxy logic for Classic Films.
   Used by server.js (Render / local Express) and by api/*.js (Vercel
   serverless functions), so both platforms run the same code.
   The TMDB Read Access Token is read from process.env only, is sent as a
   Bearer header to api.themoviedb.org, and is never logged or returned
   to the browser. */
"use strict";

const TMDB_BASE = "https://api.themoviedb.org/3";
const ARCHIVE_BASE = "https://archive.org";

/* Only these TMDB path prefixes may be proxied (read-only catalogue data). */
const TMDB_ALLOWED = [
  "trending/",
  "movie/",
  "tv/",
  "search/",
  "genre/",
  "configuration",
  "discover/",
];

function isAllowedTmdbPath(path) {
  const clean = String(path || "").replace(/^\/+/, "");
  return TMDB_ALLOWED.some((prefix) => clean === prefix.replace(/\/$/, "") || clean.startsWith(prefix));
}

function isSafeArchiveId(id) {
  return /^[A-Za-z0-9._\-]+$/.test(String(id || ""));
}

async function fetchWithTimeout(url, options, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms || 15000);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/* Proxy one TMDB v3 request. Returns { status, body } where body is the
   parsed JSON (or an error object). Throws only on network failure. */
async function tmdbProxy(path, query, token) {
  if (!isAllowedTmdbPath(path)) {
    return { status: 400, body: { error: "tmdb_path_not_allowed", message: "That TMDB path is not proxied by this site." } };
  }
  if (!token) {
    return { status: 503, body: { error: "tmdb_token_not_configured",
      message: "TMDB_READ_ACCESS_TOKEN is not set on the server. The site works from its baked-in data (public/data/*.json); set the token to enable live TMDB lookups." } };
  }
  const clean = String(path).replace(/^\/+/, "");
  const url = TMDB_BASE + "/" + clean + (query ? "?" + query : "");
  const res = await fetchWithTimeout(url, {
    headers: { Accept: "application/json", Authorization: "Bearer " + token },
  });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch (_) { body = { error: "tmdb_bad_response", message: "TMDB returned a non-JSON response." }; }
  return { status: res.status, body };
}

/* Proxy an Internet Archive advancedsearch request. `params` is a plain
   object; q is required, rows is clamped to 1..50. No auth needed. */
async function archiveSearchProxy(params) {
  const q = String((params && params.q) || "").trim();
  if (!q) {
    return { status: 400, body: { error: "missing_q", message: "Query parameter q is required." } };
  }
  let rows = parseInt(params.rows || "12", 10);
  if (!Number.isFinite(rows)) rows = 12;
  rows = Math.max(1, Math.min(50, rows));
  const url = ARCHIVE_BASE + "/advancedsearch.php?" + new URLSearchParams({
    q, "fl[]": "identifier,title,year,mediatype", rows: String(rows), page: "1", output: "json",
  }).toString();
  const res = await fetchWithTimeout(url, { headers: { Accept: "application/json" } });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch (_) { body = { error: "archive_bad_response", message: "archive.org returned a non-JSON response." }; }
  return { status: res.status, body };
}

/* Proxy one Internet Archive metadata request for a single identifier. */
async function archiveMetadataProxy(id) {
  if (!isSafeArchiveId(id)) {
    return { status: 400, body: { error: "bad_identifier", message: "Invalid Archive identifier." } };
  }
  const url = ARCHIVE_BASE + "/metadata/" + encodeURIComponent(id);
  const res = await fetchWithTimeout(url, { headers: { Accept: "application/json" } });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch (_) { body = { error: "archive_bad_response", message: "archive.org returned a non-JSON response." }; }
  return { status: res.status, body };
}

module.exports = { tmdbProxy, archiveSearchProxy, archiveMetadataProxy, isAllowedTmdbPath, isSafeArchiveId };
