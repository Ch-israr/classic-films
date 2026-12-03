/* Vercel serverless functions — Internet Archive proxy (single entry point).
   GET /api/archive/search?q=...&rows=12   → archive.org advancedsearch
   GET /api/archive/metadata/:id           → archive.org/metadata/:id
   Same logic as the Express server; see lib/proxy.js. No auth needed.
   This is a single file (api/archive.js) instead of a catch-all
   [...path].js: on this project the catch-all only matched
   single-segment paths, so /api/archive/metadata/<id> returned
   Vercel's plain-text 404. vercel.json rewrites /api/archive/(.*)
   to this function, and Vercel passes the original request URL
   through, so the sub-path is parsed from req.url below. As a
   fallback, a rewritten request that arrives with a bare
   /api/archive URL also carries the sub-path in a ?path= query
   parameter or in a Vercel rewrite header. */
"use strict";

const { archiveSearchProxy, archiveMetadataProxy } = require("../lib/proxy");

function extractPath(req) {
  const url = new URL(req.url, "http://localhost");
  let path = url.pathname.replace(/^\/api\/archive\/?/, "");
  if (!path) {
    path = url.searchParams.get("path") || "";
    if (!path) {
      const headers = req.headers || {};
      const candidate = headers["x-vercel-rewrite"] || headers["x-matched-path"] || headers["x-invoke-path"] || "";
      path = String(candidate).replace(/^\/api\/archive\/?/, "");
    }
  }
  return { path, url };
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.status(405).json({ error: "method_not_allowed", message: "Only GET is supported." });
    return;
  }
  const { path, url } = extractPath(req);
  try {
    if (path === "search") {
      const result = await archiveSearchProxy(Object.fromEntries(url.searchParams));
      res.status(result.status).json(result.body);
      return;
    }
    const meta = path.match(/^metadata\/([^/]+)$/);
    if (meta) {
      const result = await archiveMetadataProxy(meta[1]);
      res.status(result.status).json(result.body);
      return;
    }
    res.status(404).json({ error: "not_found", message: "Unknown Archive endpoint. Use /api/archive/search or /api/archive/metadata/:id." });
  } catch (err) {
    res.status(502).json({ error: "archive_upstream_error", message: "Could not reach archive.org." });
  }
};
