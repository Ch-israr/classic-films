/* Vercel serverless function — TMDB proxy (catch-all).
   GET /api/tmdb/<path>?<query>  →  api.themoviedb.org/3/<path>
   Same logic as the Express server; see lib/proxy.js. The file name
   [...path].js is Vercel's catch-all route, so /api/tmdb/trending/movie/week
   reaches this handler. */
"use strict";

const { tmdbProxy } = require("../../lib/proxy");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.status(405).json({ error: "method_not_allowed", message: "Only GET is supported." });
    return;
  }
  const url = new URL(req.url, "http://localhost");
  const sub = url.pathname.replace(/^\/api\/tmdb\/?/, "");
  try {
    const result = await tmdbProxy(sub, url.searchParams.toString(), process.env.TMDB_READ_ACCESS_TOKEN || "");
    res.status(result.status).json(result.body);
  } catch (err) {
    res.status(502).json({ error: "tmdb_upstream_error", message: "Could not reach TMDB." });
  }
};
