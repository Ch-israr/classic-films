/* Classic Films — small Express server (Render / local).
   Serves the static site from public/ and proxies TMDB + Internet Archive
   server-side so the TMDB token never reaches the browser.
   Works with NO TMDB token: the site then uses its baked-in data and the
   TMDB proxy answers 503 (see lib/proxy.js). */
"use strict";

const path = require("path");
const express = require("express");
const { tmdbProxy, archiveSearchProxy, archiveMetadataProxy } = require("./lib/proxy");

const app = express();
const PORT = parseInt(process.env.PORT || "3000", 10);
const TMDB_TOKEN = process.env.TMDB_READ_ACCESS_TOKEN || "";

app.disable("x-powered-by");

/* Basic security headers (static site; no inline scripts are used). */
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

app.get("/health", (req, res) => {
  res.json({ status: "ok", tmdb_configured: Boolean(TMDB_TOKEN) });
});

/* TMDB proxy: GET /api/tmdb/<path>?<query> */
app.get("/api/tmdb/*", async (req, res) => {
  try {
    const sub = req.params[0] || "";
    const query = new URLSearchParams(req.query).toString();
    const result = await tmdbProxy(sub, query, TMDB_TOKEN);
    res.status(result.status).json(result.body);
  } catch (err) {
    res.status(502).json({ error: "tmdb_upstream_error", message: "Could not reach TMDB." });
  }
});

/* Archive search: GET /api/archive/search?q=...&rows=12 */
app.get("/api/archive/search", async (req, res) => {
  try {
    const result = await archiveSearchProxy(req.query);
    res.status(result.status).json(result.body);
  } catch (err) {
    res.status(502).json({ error: "archive_upstream_error", message: "Could not reach archive.org." });
  }
});

/* Archive metadata: GET /api/archive/metadata/:id */
app.get("/api/archive/metadata/:id", async (req, res) => {
  try {
    const result = await archiveMetadataProxy(req.params.id);
    res.status(result.status).json(result.body);
  } catch (err) {
    res.status(502).json({ error: "archive_upstream_error", message: "Could not reach archive.org." });
  }
});

app.use(express.static(path.join(__dirname, "public"), { maxAge: "1h" }));

/* Anything else: plain 404 with a way home (all real pages are files). */
app.use((req, res) => {
  res.status(404).send(
    "<!DOCTYPE html><title>Not found — Classic Films</title>" +
    "<body style='background:#0b0e14;color:#eef1f6;font-family:sans-serif;padding:40px'>" +
    "<h1>Page not found</h1><p>That page does not exist on Classic Films.</p>" +
    "<p><a style='color:#8fb4ff' href='/'>Back to the home page</a></p></body>"
  );
});

app.listen(PORT, () => {
  console.log(`Classic Films listening on port ${PORT} (TMDB ${TMDB_TOKEN ? "configured" : "not configured — baked data only"})`);
});
