/* Classic Films — front-end logic.
   Data: baked JSON in /data (classics, trending, top). Live extras come from
   /api/tmdb/* and /api/archive/* when the server has a TMDB token; the site
   works fully offline of those APIs using the baked data. Live TMDB search
   (search page) and live TMDB detail pages run through the same server-side
   proxy — with no token the proxy answers 503 and the site falls back
   silently to the baked catalogue. Detail pages never link out to TMDB:
   the per-film TMDB button and the TMDB meta-table row were removed. */
(function () {
  "use strict";

  var IMG = "https://image.tmdb.org/t/p/w500";
  var IMG_ORIG = "https://image.tmdb.org/t/p/original";
  var PLACEHOLDER =
    "data:image/svg+xml," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="750"><rect width="100%" height="100%" fill="#202634"/><text x="50%" y="50%" fill="#9aa5b8" font-family="sans-serif" font-size="22" text-anchor="middle">Classic Films</text></svg>'
    );

  var cache = {};

  function fetchJSON(url) {
    if (cache[url]) return Promise.resolve(cache[url]);
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status + " for " + url);
      return r.json();
    }).then(function (d) { cache[url] = d; return d; });
  }

  function loadAll() {
    return Promise.all([
      fetchJSON("/data/classics.json"),
      fetchJSON("/data/trending.json"),
      fetchJSON("/data/top.json"),
    ]).then(function (parts) {
      return { classics: parts[0].classics, movies: parts[1].movies, shows: parts[1].shows,
               topMovies: parts[2].top_movies, topShows: parts[2].top_shows };
    });
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function ratingBadge(rating) {
    if (!rating || rating <= 0) return '<span class="rating none">Unrated</span>';
    return '<span class="rating">&#9733; ' + Number(rating).toFixed(1) + '</span>';
  }

  function poster(posterPath) {
    return posterPath ? IMG + posterPath : PLACEHOLDER;
  }

  /* Classics without a TMDB poster (no confident TMDB match) use the
     Internet Archive thumbnail for their item instead of the placeholder. */
  function classicPoster(c) {
    if (c.poster_path) return IMG + c.poster_path;
    if (c.archive_id) return "https://archive.org/services/img/" + encodeURIComponent(c.archive_id);
    return PLACEHOLDER;
  }

  function detailHref(item, kind) {
    return "/detail.html?type=" + kind + "&id=" + encodeURIComponent(item.tmdb_id != null ? item.tmdb_id : item.id);
  }

  function cardHTML(item, kind) {
    var title = item.title || item.name || "Untitled";
    var year = item.year || "";
    var runtime = item.runtime ? item.runtime + " min" : (item.seasons ? item.seasons + " season" + (item.seasons > 1 ? "s" : "") : "");
    return '<article class="card">' +
      '<a href="' + detailHref(item, kind) + '">' +
      '<img src="' + poster(item.poster_path) + '" alt="Poster for ' + esc(title) + '" loading="lazy">' +
      '<div class="card-body"><h3>' + esc(title) + '</h3>' +
      '<div class="card-meta">' + ratingBadge(item.rating) +
      (year ? "<span>" + esc(year) + "</span>" : "") +
      (runtime ? "<span>" + esc(runtime) + "</span>" : "") +
      "</div></div></a></article>";
  }

  function classicCardHTML(c) {
    return '<article class="card">' +
      '<a href="/detail.html?type=classic&id=' + encodeURIComponent(c.id) + '">' +
      '<img src="' + classicPoster(c) + '" alt="Poster for ' + esc(c.title) + '" loading="lazy">' +
      '<div class="card-body"><h3>' + esc(c.title) + '</h3>' +
      '<div class="card-meta">' + ratingBadge(c.rating) +
      "<span>" + c.year + "</span>" +
      (c.runtime ? "<span>" + c.runtime + " min</span>" : "") +
      '<span class="badge">Free to watch</span>' +
      "</div></div></a></article>";
  }

  function renderInto(el, html) { if (el) el.innerHTML = html; }

  /* Normalise a TMDB API object (search result or full detail) into the
     shape the site's cards and detail page already render. */
  function tmdbToItem(d, kind) {
    return {
      tmdb_id: d.id,
      title: d.title || d.name || "Untitled",
      year: (d.release_date || d.first_air_date || "").slice(0, 4),
      rating: d.vote_average || 0,
      runtime: d.runtime || null,
      seasons: d.number_of_seasons || null,
      genres: (d.genres || []).map(function (g) { return g.name; }),
      overview: d.overview || "",
      poster_path: d.poster_path || null,
      backdrop_path: d.backdrop_path || null,
      director: null,
      cast: [],
      providers: null,
      providers_sa: null,
      providers_source: "tmdb-live",
      live: true,
      kind: kind || "movie"
    };
  }

  /* Convert TMDB /watch/providers results into the baked providers shape
     ({US:{stream,rent,buy}, AE:{...}}) — service names only, no links out
     to TMDB. */
  function tmdbProvidersToBaked(results) {
    var out = {};
    ["US", "AE"].forEach(function (region) {
      var r = (results || {})[region];
      if (!r) return;
      function names(list) { return (list || []).map(function (p) { return p.provider_name; }).filter(Boolean); }
      var stream = names(r.flatrate).concat(names(r.free));
      var entry = {};
      if (stream.length) entry.stream = stream;
      if (names(r.rent).length) entry.rent = names(r.rent);
      if (names(r.buy).length) entry.buy = names(r.buy);
      if (Object.keys(entry).length) out[region] = entry;
    });
    return out;
  }

  /* ---------- Home page ---------- */
  function initHome(data) {
    var hero = document.getElementById("hero-track");
    if (hero) {
      var featured = [data.classics[0], data.classics[4], data.classics[1], data.classics[2], data.classics[5]];
      hero.innerHTML = featured.map(function (c, i) {
        var bg = c.backdrop_path ? IMG_ORIG + c.backdrop_path : poster(c.poster_path);
        return '<div class="hero-slide' + (i === 0 ? " active" : "") + '" style="background-image:url(' + bg + ')">' +
          '<div class="hero-content"><span class="hero-kicker">Tonight&rsquo;s feature &middot; Public domain</span>' +
          "<h1>" + esc(c.title) + "</h1>" +
          '<div class="hero-meta">' + ratingBadge(c.rating) + " &middot; " + c.year +
          (c.runtime ? " &middot; " + c.runtime + " min" : "") + " &middot; " + esc(c.category) + "</div>" +
          "<p>" + esc((c.overview || "").slice(0, 220)) + "</p>" +
          '<div class="hero-actions">' +
          '<a class="btn" href="/watch.html?id=' + encodeURIComponent(c.id) + '">&#9654; Watch free</a>' +
          '<a class="btn btn-ghost" href="/detail.html?type=classic&id=' + encodeURIComponent(c.id) + '">Details</a>' +
          "</div></div></div>";
      }).join("");
      var dots = document.getElementById("hero-dots");
      if (dots) dots.innerHTML = featured.map(function (_, i) {
        return '<button type="button" aria-label="Show slide ' + (i + 1) + '"' + (i === 0 ? ' class="active"' : "") + "></button>";
      }).join("");
      var slides = hero.querySelectorAll(".hero-slide");
      var dotBtns = dots ? dots.querySelectorAll("button") : [];
      var current = 0, timer = null;
      function show(n) {
        current = (n + slides.length) % slides.length;
        slides.forEach(function (s, i) { s.classList.toggle("active", i === current); });
        dotBtns.forEach(function (d, i) { d.classList.toggle("active", i === current); });
      }
      function restart() { if (timer) clearInterval(timer); timer = setInterval(function () { show(current + 1); }, 7000); }
      var prev = document.getElementById("hero-prev"), next = document.getElementById("hero-next");
      if (prev) prev.addEventListener("click", function () { show(current - 1); restart(); });
      if (next) next.addEventListener("click", function () { show(current + 1); restart(); });
      dotBtns.forEach(function (d, i) { d.addEventListener("click", function () { show(i); restart(); }); });
      restart();
    }

    renderInto(document.getElementById("latest-movies"),
      data.movies.slice(0, 6).map(function (m) { return cardHTML(m, "movie"); }).join(""));
    renderInto(document.getElementById("recent-movies"),
      data.movies.map(function (m) { return cardHTML(m, "movie"); }).join(""));
    renderInto(document.getElementById("recent-series"),
      data.shows.map(function (s) { return cardHTML(s, "tv"); }).join(""));
    renderInto(document.getElementById("classics-grid"),
      data.classics.map(classicCardHTML).join(""));
    renderInto(document.getElementById("top-movies"),
      data.topMovies.map(function (m, i) {
        return '<li><span class="rank-num">' + (i + 1) + '</span><img src="' + poster(m.poster_path) + '" alt="" loading="lazy">' +
          '<div><h3><a href="/detail.html?type=movie&id=' + m.tmdb_id + '">' + esc(m.title) + "</a></h3>" +
          '<div class="card-meta">' + ratingBadge(m.rating) + "<span>" + esc(m.year) + "</span></div></div></li>";
      }).join(""));
    renderInto(document.getElementById("top-shows"),
      data.topShows.map(function (s, i) {
        return '<li><span class="rank-num">' + (i + 1) + '</span><img src="' + poster(s.poster_path) + '" alt="" loading="lazy">' +
          '<div><h3><a href="/detail.html?type=tv&id=' + s.tmdb_id + '">' + esc(s.title) + "</a></h3>" +
          '<div class="card-meta">' + ratingBadge(s.rating) + "<span>" + esc(s.year) + "</span></div></div></li>";
      }).join(""));
  }

  /* ---------- Movies / Series listing pages ---------- */
  function initListing(data, kind) {
    var items = kind === "movie" ? data.movies.concat(data.topMovies.map(function (m) {
      return { tmdb_id: m.tmdb_id, title: m.title, year: m.year, rating: m.rating, poster_path: m.poster_path, kind: "movie" };
    })) : data.shows.concat(data.topShows.map(function (s) {
      return { tmdb_id: s.tmdb_id, title: s.title, year: s.year, rating: s.rating, poster_path: s.poster_path, kind: "tv" };
    }));
    // De-duplicate by tmdb_id, keep first occurrence.
    var seen = {}, uniq = [];
    items.forEach(function (it) { if (!seen[it.tmdb_id]) { seen[it.tmdb_id] = true; uniq.push(it); } });
    items = uniq;

    var grid = document.getElementById("listing-grid");
    var count = document.getElementById("listing-count");
    var genreSel = document.getElementById("filter-genre");
    var yearSel = document.getElementById("filter-year");
    var ratingSel = document.getElementById("filter-rating");
    var sortSel = document.getElementById("filter-sort");

    var genres = {};
    items.forEach(function (it) { (it.genres || []).forEach(function (g) { genres[g] = true; }); });
    if (genreSel) {
      Object.keys(genres).sort().forEach(function (g) {
        var o = document.createElement("option"); o.value = g; o.textContent = g; genreSel.appendChild(o);
      });
    }
    if (yearSel) {
      var years = {};
      items.forEach(function (it) { if (it.year) years[it.year] = true; });
      Object.keys(years).sort().reverse().forEach(function (y) {
        var o = document.createElement("option"); o.value = y; o.textContent = y; yearSel.appendChild(o);
      });
    }

    function apply() {
      var g = genreSel ? genreSel.value : "";
      var y = yearSel ? yearSel.value : "";
      var minR = ratingSel ? parseFloat(ratingSel.value || "0") : 0;
      var sort = sortSel ? sortSel.value : "rating";
      var out = items.filter(function (it) {
        if (g && !(it.genres || []).includes(g)) return false;
        if (y && String(it.year) !== y) return false;
        if (minR && !(it.rating >= minR)) return false;
        return true;
      });
      out.sort(function (a, b) {
        if (sort === "year") return (b.year || "") > (a.year || "") ? 1 : -1;
        if (sort === "title") return (a.title || "").localeCompare(b.title || "");
        return (b.rating || 0) - (a.rating || 0);
      });
      renderInto(grid, out.length ? out.map(function (it) { return cardHTML(it, kind); }).join("")
        : '<p class="empty">No titles match those filters. Try clearing a filter.</p>');
      if (count) count.textContent = out.length + " title" + (out.length === 1 ? "" : "s");
    }
    [genreSel, yearSel, ratingSel, sortSel].forEach(function (el) {
      if (el) el.addEventListener("change", apply);
    });
    // Preset filters from the URL, e.g. /movies.html?genre=Horror
    var params = new URLSearchParams(location.search);
    if (genreSel && params.get("genre")) genreSel.value = params.get("genre");
    if (yearSel && params.get("year")) yearSel.value = params.get("year");
    if (ratingSel && params.get("rating")) ratingSel.value = params.get("rating");
    if (sortSel && params.get("sort")) sortSel.value = params.get("sort");
    apply();
  }

  /* ---------- Search page ---------- */
  function initSearch(data) {
    var params = new URLSearchParams(location.search);
    var q = (params.get("q") || "").trim();
    var input = document.getElementById("search-input");
    var resultsEl = document.getElementById("search-results");
    var heading = document.getElementById("search-heading");
    if (input) input.value = q;
    var liveToken = 0;
    function run(query) {
      var needle = query.toLowerCase();
      if (!needle) {
        renderInto(resultsEl, '<p class="empty">Type a title above — try &ldquo;Nosferatu&rdquo;, &ldquo;Metropolis&rdquo; or &ldquo;Dune&rdquo;.</p>');
        if (heading) heading.textContent = "Search";
        return;
      }
      if (heading) heading.textContent = 'Results for "' + query + '"';
      var classics = data.classics.filter(function (c) {
        if (needle === "silent") return c.year < 1930;
        if (needle === "shorts" || needle === "short") return c.runtime && c.runtime <= 20;
        return (c.title + " " + c.director + " " + c.category).toLowerCase().includes(needle);
      });
      // Search the full catalogue: trending + top, de-duplicated by tmdb_id
      // (same pattern as initListing). Top-only titles such as The Godfather
      // and Breaking Bad were previously invisible to search.
      function mergeUnique(list) {
        var seen = {}, out = [];
        list.forEach(function (it) {
          var key = it.tmdb_id != null ? it.tmdb_id : it.title;
          if (!seen[key]) { seen[key] = true; out.push(it); }
        });
        return out;
      }
      var allMovies = mergeUnique(data.movies.concat(data.topMovies || []));
      var allShows = mergeUnique(data.shows.concat(data.topShows || []));
      var movies = allMovies.filter(function (m) { return (m.title || "").toLowerCase().includes(needle); });
      var shows = allShows.filter(function (s) { return (s.title || "").toLowerCase().includes(needle); });
      var bakedHtml = "";
      if (classics.length) bakedHtml += "<h2>Free classics — watch in full</h2><div class='grid'>" + classics.map(classicCardHTML).join("") + "</div>";
      if (movies.length) bakedHtml += "<h2>Movies</h2><div class='grid'>" + movies.map(function (m) { return cardHTML(m, "movie"); }).join("") + "</div>";
      if (shows.length) bakedHtml += "<h2>TV series</h2><div class='grid'>" + shows.map(function (s) { return cardHTML(s, "tv"); }).join("") + "</div>";
      if (movies.length || shows.length) {
        // The baked catalogue has a match — live TMDB is not needed.
        renderInto(resultsEl, bakedHtml);
        return;
      }
      // No baked movie/show match: ask TMDB live through the server-side
      // proxy. With no token the proxy answers 503 and this falls back
      // silently to the baked results + "nothing matches" message.
      var myToken = ++liveToken;
      renderInto(resultsEl, bakedHtml +
        '<div id="live-results"><p class="muted">Searching TMDB for more titles&hellip;</p></div>');
      var bakedIds = {};
      allMovies.concat(allShows).forEach(function (it) { bakedIds[it.tmdb_id] = true; });
      Promise.all([
        fetchJSON("/api/tmdb/search/movie?query=" + encodeURIComponent(query) + "&language=en-US&page=1").catch(function () { return null; }),
        fetchJSON("/api/tmdb/search/tv?query=" + encodeURIComponent(query) + "&language=en-US&page=1").catch(function () { return null; })
      ]).then(function (parts) {
        if (myToken !== liveToken) return; // superseded by a newer query
        var liveMovies = [], liveShows = [];
        ((parts[0] && parts[0].results) || []).forEach(function (r) {
          if (r && r.id != null && !bakedIds[r.id]) liveMovies.push(tmdbToItem(r, "movie"));
        });
        ((parts[1] && parts[1].results) || []).forEach(function (r) {
          if (r && r.id != null && !bakedIds[r.id]) liveShows.push(tmdbToItem(r, "tv"));
        });
        var live = liveMovies.slice(0, 6).concat(liveShows.slice(0, 6)).slice(0, 12);
        var el = document.getElementById("live-results");
        if (!el) return;
        if (!live.length) {
          el.innerHTML = bakedHtml ? "" : '<p class="empty">Nothing in the catalogue matches "' + esc(query) + '". Try the live Archive search below, or check the spelling.</p>';
          return;
        }
        el.innerHTML = "<h2>From TMDB — live</h2><div class='grid'>" +
          live.map(function (it) { return cardHTML(it, it.kind); }).join("") + "</div>" +
          '<p class="small muted">Live results from TMDB — these titles are not in this site&rsquo;s own catalogue. Open one to see its full details here.</p>';
      });
    }
    if (input) {
      input.addEventListener("input", function () { run(input.value.trim()); });
      var form = document.getElementById("search-form");
      if (form) form.addEventListener("submit", function (e) { e.preventDefault(); run(input.value.trim()); });
    }
    run(q);
  }

  /* ---------- Detail page ---------- */
  function providersHTML(item) {
    var sa = item.providers_sa || {};
    var saRegions = ["US", "AE"].filter(function (r) { return (sa[r] || []).length; });
    if (saRegions.length) {
      var html = "";
      saRegions.forEach(function (region) {
        html += "<p><strong>" + esc(region === "US" ? "United States" : "UAE") + ":</strong></p><ul class=\"providers\">";
        (sa[region] || []).forEach(function (o) {
          var bits = [esc(o.type || "")];
          if (o.quality) bits.push(esc(o.quality.toUpperCase()));
          if (o.price && o.price.formatted) bits.push(esc(o.price.formatted));
          var label = esc(o.service || "Provider");
          var inner = o.link
            ? '<a href="' + esc(o.link) + '" target="_blank" rel="noopener">' + label + "</a>"
            : label;
          html += "<li>" + inner + " — " + bits.filter(Boolean).join(" &middot; ") + "</li>";
        });
        html += "</ul>";
      });
      return html + '<p class="small muted">Where-to-watch data from Streaming Availability, fetched 3 December 2026. Prices and availability change — the service link is the current source.</p>';
    }
    var p = item.providers || {};
    var regions = Object.keys(p);
    if (regions.length) {
      var tmdbHtml = "";
      regions.forEach(function (region) {
        var r = p[region];
        var parts = [];
        var stream = (r.stream || []).join(", ");
        if (stream) parts.push("streaming on " + esc(stream));
        var rent = (r.rent || []).join(", ");
        if (rent) parts.push("rent on " + esc(rent));
        var buy = (r.buy || []).join(", ");
        if (buy) parts.push("buy on " + esc(buy));
        if (!parts.length) parts.push("available");
        tmdbHtml += "<p><strong>" + esc(region === "US" ? "United States" : region === "AE" ? "UAE" : region) + ":</strong> " +
          parts.join("; ") + "</p>";
      });
      return tmdbHtml + '<p class="small muted">Availability from TMDB watch providers. Providers change over time.</p>';
    }
    var unreleased = !item.rating || item.rating <= 0;
    return "<p>" + (unreleased
      ? "Not currently listed as streaming in the US or UAE — this title looks unreleased or cinema-only at the moment, so we are not inventing a provider for it. Check back later."
      : "No streaming provider is listed for the US or UAE in the data we have. It may be available to rent or buy elsewhere — check back later.") + "</p>";
  }

  /* Render a detail page for one title (baked, or live from TMDB).
     Detail pages never link out to TMDB: no per-film TMDB button and
     no TMDB row in the meta table. */
  function renderDetail(data, item, type, isLive) {
    var root = document.getElementById("detail-root");
    if (!root) return;
    var title = item.title;
    document.title = title + " (" + (item.year || "") + ") — Classic Films";
    var isClassic = type === "classic";
    var facts = [ratingBadge(item.rating), item.year,
      item.runtime ? item.runtime + " min" : (item.seasons ? item.seasons + " season" + (item.seasons > 1 ? "s" : "") : ""),
      (item.genres || []).join(", ")].filter(Boolean).join(" &middot; ");
    var html = '<div class="detail"><div>' +
      '<img class="poster" src="' + (isClassic ? classicPoster(item) : poster(item.poster_path)) + '" alt="Poster for ' + esc(title) + '">' +
      "</div><div><h1>" + esc(title) + "</h1>" +
      '<div class="facts">' + facts + "</div>" +
      (item.overview ? '<p class="overview">' + esc(item.overview) + "</p>" : "");
    if (isClassic) {
      html += '<div class="detail-actions">' +
        '<a class="btn" href="/watch.html?id=' + encodeURIComponent(item.id) + '">&#9654; Watch the full film — free</a>' +
        '<a class="btn btn-ghost" href="' + esc(item.archive_url) + '" target="_blank" rel="noopener">View on Internet Archive</a>' +
        "</div>";
    }
    if (isClassic) {
      html += '<div class="watch-box"><h2>Watch it here — free, in full</h2>' +
        "<p>This film is in the public domain in the United States, so it plays in full from the Internet Archive. " +
        "No account, no payment. It plays on its own watch page, as a direct MP4 stream from the Internet Archive, not an embed.</p>" +
        '<p class="small muted">' + esc(item.public_domain_note) + "</p></div>";
    } else {
      html += '<div class="watch-box"><h2>Where to watch</h2><p>This title is under copyright, so it does not play on this site. ' +
        "Here is where it streams, where that is known:</p>" + providersHTML(item) + "</div>";
      if (isLive) {
        html += '<p class="small muted">Live details from TMDB — this title is not in this site&rsquo;s own catalogue.</p>';
      }
    }
    html += '<table class="meta-table"><tbody>' +
      (item.director ? "<tr><th>Director</th><td>" + esc(item.director) + "</td></tr>" : "") +
      (item.cast && item.cast.length ? "<tr><th>Cast</th><td>" + esc(item.cast.join(", ")) + "</td></tr>" : "") +
      (item.category ? "<tr><th>Collection</th><td>" + esc(item.category) + "</td></tr>" : "") +
      (isClassic ? "<tr><th>Source</th><td>Internet Archive — <a href='" + esc(item.archive_url) + "' target='_blank' rel='noopener'>" + esc(item.archive_id) + "</a></td></tr>" : "") +
      "</tbody></table></div></div>";
    root.innerHTML = html;

    if (isClassic) {
      var more = data.classics.filter(function (c) { return c.id !== item.id && c.category === item.category; }).slice(0, 6);
      var moreEl = document.getElementById("more-like");
      if (moreEl && more.length) {
        moreEl.innerHTML = "<h2>More " + esc(item.category) + "</h2><div class='grid'>" + more.map(classicCardHTML).join("") + "</div>";
      }
    }
  }

  function initDetail(data) {
    var params = new URLSearchParams(location.search);
    var type = params.get("type") || "classic";
    var id = params.get("id") || "";
    var root = document.getElementById("detail-root");
    if (!root) return;
    var item = null;
    if (type === "classic") {
      item = data.classics.find(function (c) { return c.id === id; }) || null;
    } else if (type === "movie") {
      item = data.movies.find(function (m) { return String(m.tmdb_id) === id; }) ||
             data.topMovies.find(function (m) { return String(m.tmdb_id) === id; }) || null;
    } else {
      item = data.shows.find(function (s) { return String(s.tmdb_id) === id; }) ||
             data.topShows.find(function (s) { return String(s.tmdb_id) === id; }) || null;
    }
    if (item) { renderDetail(data, item, type, false); return; }
    // Not in the baked catalogue: fetch the full details live from TMDB
    // (details + credits + watch providers, via the server-side proxy).
    // With no token the proxy answers 503 and this falls back gracefully.
    if (type === "classic" || !/^\d+$/.test(id)) {
      root.innerHTML = '<p class="empty">That title was not found in the catalogue. <a href="/">Back to the home page</a>.</p>';
      document.title = "Not found — Classic Films";
      return;
    }
    var kind = type === "tv" ? "tv" : "movie";
    root.innerHTML = '<p class="muted">Loading live details from TMDB&hellip;</p>';
    Promise.all([
      fetchJSON("/api/tmdb/" + kind + "/" + id + "?language=en-US"),
      fetchJSON("/api/tmdb/" + kind + "/" + id + "/credits?language=en-US").catch(function () { return null; }),
      fetchJSON("/api/tmdb/" + kind + "/" + id + "/watch/providers").catch(function () { return null; })
    ]).then(function (parts) {
      var d = parts[0];
      if (!d || d.id == null) throw new Error("no TMDB title");
      var live = tmdbToItem(d, kind);
      var credits = parts[1];
      if (credits) {
        live.cast = (credits.cast || []).slice(0, 10).map(function (c) { return c.name; }).filter(Boolean);
        var dir = (credits.crew || []).filter(function (c) { return c.job === "Director"; })[0];
        if (dir) live.director = dir.name;
      }
      if (parts[2] && parts[2].results) live.providers = tmdbProvidersToBaked(parts[2].results);
      renderDetail(data, live, type, true);
    }).catch(function () {
      root.innerHTML = '<p class="empty">That title was not found in the catalogue, and live details from TMDB are not available right now. Live details need the site&rsquo;s TMDB connection (TMDB_READ_ACCESS_TOKEN set on the server). <a href="/">Back to the home page</a>.</p>';
      document.title = "Not found — Classic Films";
    });
  }

  /* ---------- Live Archive search (decade browser) ---------- */
  function initArchiveSearch(data) {
    var form = document.getElementById("archive-form");
    var input = document.getElementById("archive-input");
    var decade = document.getElementById("archive-decade");
    var out = document.getElementById("archive-results");
    if (!form || !input) return;
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var q = input.value.trim();
      if (!q && !decade.value) { out.innerHTML = '<p class="empty">Enter a title, or pick a decade.</p>'; return; }
      out.innerHTML = "<p class='muted'>Searching the Internet Archive&hellip;</p>";
      var query = "collection:feature_films AND mediatype:movies";
      if (q) query += ' AND title:("' + q.replace(/"/g, "") + '")';
      if (decade.value) query += " AND year:[" + decade.value + " TO " + (parseInt(decade.value, 10) + 9) + "]";
      fetch("/api/archive/search?q=" + encodeURIComponent(query) + "&rows=12")
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (d) {
          var docs = ((d.response || {}).docs) || [];
          if (!docs.length) { out.innerHTML = '<p class="empty">No Archive films matched that search.</p>'; return; }
          out.innerHTML = '<div class="grid">' + docs.map(function (doc) {
            var id = doc.identifier;
            return '<article class="card"><a href="https://archive.org/details/' + encodeURIComponent(id) + '" target="_blank" rel="noopener">' +
              '<img src="https://archive.org/services/img/' + encodeURIComponent(id) + '" alt="Archive item ' + esc(id) + '" loading="lazy" onerror="this.src=\'' + PLACEHOLDER + '\'">' +
              '<div class="card-body"><h3>' + esc(doc.title || id) + "</h3>" +
              '<div class="card-meta"><span>' + esc(doc.year || "") + '</span><span>Internet Archive</span></div></div></a></article>';
          }).join("") + "</div>" +
          '<p class="small muted">Results come live from archive.org. These are Archive items — check each item&rsquo;s own page for its rights before watching.</p>';
        })
        .catch(function () {
          // Fallback: search the baked classics only.
          var needle = q.toLowerCase();
          var hits = data.classics.filter(function (c) {
            return (!needle || c.title.toLowerCase().includes(needle)) &&
              (!decade.value || (c.year >= parseInt(decade.value, 10) && c.year < parseInt(decade.value, 10) + 10));
          });
          out.innerHTML = hits.length
            ? '<p class="small muted">Live Archive search is unavailable right now — showing matching films from this site&rsquo;s own collection instead.</p><div class="grid">' + hits.map(classicCardHTML).join("") + "</div>"
            : '<p class="empty">Live Archive search is unavailable right now, and nothing in this site&rsquo;s own collection matched.</p>';
        });
    });
  }

  /* ---------- Watch page (full page, not a modal) ---------- */
  function initWatch(data) {
    var params = new URLSearchParams(location.search);
    var id = params.get("id") || "";
    var root = document.getElementById("watch-root");
    if (!root) return;
    var c = data.classics.find(function (x) { return x.id === id; }) || null;
    if (!c) {
      document.title = "Film not found — Classic Films";
      root.innerHTML = '<p class="empty">That film was not found. It may have been removed, or the link may be wrong. <a href="/">Back to the home page</a>.</p>';
      return;
    }
    document.title = c.title + " (" + c.year + ") — Watch free — Classic Films";
    var posterUrl = c.backdrop_path ? IMG_ORIG + c.backdrop_path : classicPoster(c);
    var facts = [ratingBadge(c.rating), c.year,
      c.runtime ? c.runtime + " min" : "",
      (c.genres || []).join(", ")].filter(Boolean).join(" &middot; ");
    var html = '<div class="watch-page">' +
      '<div class="watch-player">' +
      '<video id="watch-video" controls autoplay playsinline preload="metadata" poster="' + esc(posterUrl) + '">' +
      '<source src="' + esc(c.mp4_url) + '" type="video/mp4">' +
      "Your browser cannot play this video. <a href='" + esc(c.archive_url) + "' target='_blank' rel='noopener'>Watch it on archive.org instead</a>." +
      "</video></div>" +
      '<p class="watch-error" id="watch-error" hidden>This video could not be loaded from the Internet Archive. <a href="' + esc(c.archive_url) + '" target="_blank" rel="noopener">Watch it on archive.org instead</a>.</p>' +
      "<h1>" + esc(c.title) + "</h1>" +
      '<div class="facts">' + facts + "</div>" +
      (c.overview ? '<p class="overview">' + esc(c.overview) + "</p>" : "") +
      '<div class="detail-actions">' +
      '<a class="btn btn-ghost" href="/detail.html?type=classic&id=' + encodeURIComponent(c.id) + '">&larr; Back to film details</a>' +
      '<a class="btn btn-ghost" href="/">Back to home</a>' +
      '<a class="btn btn-ghost" href="' + esc(c.archive_url) + '" target="_blank" rel="noopener">Open on Internet Archive</a>' +
      "</div>" +
      '<div class="watch-box"><h2>Free, in full</h2>' +
      "<p>This film is in the public domain in the United States, so it plays in full from the Internet Archive. " +
      "No account, no payment. The player is a direct MP4 stream from the Internet Archive, not an embed.</p>" +
      '<p class="small muted">' + esc(c.public_domain_note) + "</p></div>" +
      '<table class="meta-table"><tbody>' +
      (c.director ? "<tr><th>Director</th><td>" + esc(c.director) + "</td></tr>" : "") +
      (c.cast && c.cast.length ? "<tr><th>Cast</th><td>" + esc(c.cast.join(", ")) + "</td></tr>" : "") +
      (c.category ? "<tr><th>Collection</th><td>" + esc(c.category) + "</td></tr>" : "") +
      "<tr><th>Source</th><td>Internet Archive — <a href='" + esc(c.archive_url) + "' target='_blank' rel='noopener'>" + esc(c.archive_id) + "</a></td></tr>" +
      "</tbody></table></div>";
    root.innerHTML = html;
    var video = document.getElementById("watch-video");
    if (video) {
      video.addEventListener("error", function () {
        var err = document.getElementById("watch-error");
        if (err) err.hidden = false;
      });
      var src = video.querySelector("source");
      if (src) src.addEventListener("error", function () {
        var err = document.getElementById("watch-error");
        if (err) err.hidden = false;
      });
    }
    /* More classics: same category first, capped at 12 — with 100 films
       rendering all 99 others would be a huge page. */
    var sameCat = data.classics.filter(function (x) { return x.id !== c.id && x.category === c.category; });
    var others = data.classics.filter(function (x) { return x.id !== c.id && x.category !== c.category; });
    var more = sameCat.concat(others).slice(0, 12);
    var moreEl = document.getElementById("watch-more");
    if (moreEl && more.length) {
      moreEl.innerHTML = "<h2>More classics</h2><div class='grid'>" + more.map(classicCardHTML).join("") + "</div>";
    }
  }


  /* ---------- Header search + nav ---------- */
  function initChrome() {
    var form = document.getElementById("header-search-form");
    if (form) form.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = document.getElementById("header-search-input").value.trim();
      location.href = "/search.html" + (v ? "?q=" + encodeURIComponent(v) : "");
    });
    var path = location.pathname.replace(/\/$/, "") || "/index.html";
    document.querySelectorAll(".main-nav a").forEach(function (a) {
      var href = a.getAttribute("href");
      if (href === path || (path === "/index.html" && href === "/")) a.classList.add("active");
    });
    var year = document.getElementById("year");
    if (year) year.textContent = new Date().getFullYear();
  }

  document.addEventListener("DOMContentLoaded", function () {
    initChrome();
    var page = document.body.getAttribute("data-page") || "home";
    loadAll().then(function (data) {
      if (page === "home") { initHome(data); initArchiveSearch(data); }
      if (page === "movies") initListing(data, "movie");
      if (page === "series") initListing(data, "tv");
      if (page === "search") { initSearch(data); initArchiveSearch(data); }
      if (page === "detail") initDetail(data);
      if (page === "watch") initWatch(data);
    }).catch(function (err) {
      console.error(err);
      ["latest-movies", "recent-movies", "recent-series", "classics-grid", "listing-grid", "search-results", "detail-root", "watch-root"].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.innerHTML = '<p class="empty">The catalogue data could not be loaded. Please refresh the page.</p>';
      });
    });
  });
})();
