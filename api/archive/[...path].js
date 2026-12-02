/* Vercel serverless functions — Internet Archive proxy (catch-all).
   GET /api/archive/search?q=...&rows=12   → archive.org advancedsearch
   GET /api/archive/metadata/:id           → archive.org/metadata/:id
   Same logic as the Express server; see lib/proxy.js. No auth needed.
   The file name [...path].js is Vercel's catch-all route. */
"use strict";

const { archiveSearchProxy, archiveMetadataProxy } = require("../../lib/proxy");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    res.status(405).json({ error: "method_not_allowed", message: "Only GET is supported." });
    return;
  }
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname.replace(/^\/api\/archive\/?/, "");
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
