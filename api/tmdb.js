/* Vercel serverless function — TMDB proxy (single entry point).
   GET /api/tmdb/<path>?<query>  →  api.themoviedb.org/3/<path>
   Same logic as the Express server; see lib/proxy.js. This is a single
   file (api/tmdb.js) instead of a catch-all [...path].js: on this project
   the catch-all only matched single-segment paths, so multi-segment
   calls such as /api/tmdb/movie/27205 and /api/tmdb/search/movie
   returned Vercel's plain-text 404. vercel.json rewrites
   /api/tmdb/(.*) to this function, and Vercel passes the original
   request URL through, so the sub-path is parsed from req.url below.
   As a fallback, a rewritten request that arrives with a bare
   /api/tmdb URL also carries the sub-path in a ?path= query parameter
   or in a Vercel rewrite header. */
"use strict";

const { tmdbProxy } = require("../lib/proxy");

function extractSub(req) {
  const url = new URL(req.url, "http://localhost");
  let sub = url.pathname.replace(/^\/api\/tmdb\/?/, "");
  if (!sub) {
    sub = url.searchParams.get("path") || "";
    if (!sub) {
      const headers = req.headers || {};
      const candidate = headers["x-vercel-rewrite"] || headers["x-matched-path"] || headers["x-invoke-path"] || "";
      sub = String(candidate).replace(/^\/api\/tmdb\/?/, "");
    }
  }
  return { sub, query: url.searchParams.toString() };
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.status(405).json({ error: "method_not_allowed", message: "Only GET is supported." });
    return;
  }
  const { sub, query } = extractSub(req);
  try {
    const result = await tmdbProxy(sub, query, process.env.TMDB_READ_ACCESS_TOKEN || "");
    res.status(result.status).json(result.body);
  } catch (err) {
    res.status(502).json({ error: "tmdb_upstream_error", message: "Could not reach TMDB." });
  }
};
