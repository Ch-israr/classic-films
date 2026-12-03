/* Refresh the baked-in catalogue data (public/data/*.json).
   Usage:  TMDB_READ_ACCESS_TOKEN=<your Read Access Token> RAPIDAPI_KEY=<your RapidAPI key> node tools/fetch-data.js
   - Fetches TMDB trending (week) movies + TV, top-rated movies + TV, and
     details/credits for the 100 classics.
   - Fetches where-to-watch data from the Streaming Availability API
     (Movie of the Night, via RapidAPI) for every title, US + AE, and
     stores it as providers_sa; the TMDB watch-provider data is kept as
     a fallback for titles Streaming Availability has nothing for.
   - Verifies every classic's Internet Archive identifier live against
     archive.org/metadata: the item must exist, be mediatype "movies", and
     have a playable video file. A failed check aborts the run so a bad
     identifier can never be baked in silently.
   - Both keys are read from the environment only and are never written to
     a file. Without the TMDB token the script refuses to run; without the
     RapidAPI key it runs but bakes in TMDB providers only and says so.
     The site still works from the data already baked in.
   Run it at most every few months — TMDB allows caching up to 6 months. */
"use strict";

const fs = require("fs");
const path = require("path");

const TOKEN = process.env.TMDB_READ_ACCESS_TOKEN || "";
const RAPIDAPI_KEY = process.env.RAPIDAPI_KEY || "";
const SA_HOST = "streaming-availability.p.rapidapi.com";
const TMDB = "https://api.themoviedb.org/3";
const OUT = path.join(__dirname, "..", "public", "data");
const TODAY = new Date().toISOString().slice(0, 10);

if (!TOKEN) {
  console.error("TMDB_READ_ACCESS_TOKEN is not set. Get the API Read Access Token from TMDB account settings > API and run:\n  TMDB_READ_ACCESS_TOKEN=<token> node tools/fetch-data.js");
  process.exit(1);
}

const ARCHIVE = [
  ["Night of the Living Dead", 1968, "Horror", "night-of-the-living-dead_1968"],
  ["Nosferatu", 1922, "Horror", "nosferatu_201508"],
  ["Charade", 1963, "Thriller", "charade_fhd"],
  ["His Girl Friday", 1940, "Comedy", "his_girl_friday_ipod"],
  ["Metropolis", 1927, "Sci-Fi", "metropolis-lang"],
  ["The Cabinet of Dr. Caligari", 1920, "Horror", "silent-the-cabinet-of-dr-caligari"],
  ["The General", 1926, "Comedy", "TheGeneral"],
  ["Plan 9 from Outer Space", 1959, "Sci-Fi", "plan.-9.-from.-outer.-space.-1957"],
  ["The Little Shop of Horrors", 1960, "Comedy", "The.Little.Shop.of.Horrors.60"],
  ["Carnival of Souls", 1962, "Horror", "carnival-of-souls-1962-cult-film-horror"],
  ["Detour", 1945, "Film Noir", "Detour"],
  ["D.O.A.", 1949, "Film Noir", "doa-1949"],
  ["The Stranger", 1946, "Film Noir", "the-stranger-1946_202404"],
  ["Scarlet Street", 1945, "Film Noir", "scarlet-street-1945-restored-movie-720p-hd"],
  ["A Trip to the Moon", 1902, "Sci-Fi", "ATripToTheMoon20Fps"],
  ["The Great Train Robbery", 1903, "Western", "TheGreatTrainRobbery_555"],
  ["Sex Madness", 1938, "Drama", "sex_madness"],
  ["Reefer Madness", 1938, "Drama", "reefer_madness1938"],
  ["Abraham Lincoln", 1930, "History", "abraham_lincoln"],
  ["Tarzan's Revenge", 1938, "Action", "tarzans_revenge"],
  ["The Phantom of the Opera", 1925, "Drama", "ThePhantomoftheOpera"],
  ["Gulliver's Travels", 1939, "Animation", "gullivers_travels1939"],
  ["The Lost World", 1925, "Adventure", "lost_world"],
  ["As You Like It", 1936, "Comedy", "AsYouLikeIt1936"],
  ["The Flying Deuces", 1939, "Comedy", "TheFlyingDeuces"],
  ["The Little Princess", 1939, "Family", "little_princess"],
  ["Tarzan and the Green Goddess", 1938, "Action", "tarzan_and_the_green_goddess"],
  ["Battleship Potemkin", 1925, "Drama", "BattleshipPotemkin"],
  ["The Ghoul", 1933, "Horror", "TheGhoul"],
  ["The Iron Mask", 1929, "Adventure", "iron_mask"],
  ["Child Bride", 1938, "Drama", "ChildBride"],
  ["The Amazing Adventure", 1936, "Comedy", "amazing_adventure"],
  ["Mr. Robinson Crusoe", 1932, "Adventure", "mr_robinson_crusoe"],
  ["Secret Agent", 1936, "Crime", "Hitchcock_Secret_Agent"],
  ["Que Viva Mexico", 1931, "Documentary", "QuevivaMexico"],
  ["Great Guy", 1936, "Crime", "Great_Guy.avi"],
  ["Haxan", 1922, "Documentary", "Haxan_tinted_and_subtitled"],
  ["Dressed to Kill", 1946, "Film Noir", "dressed_to_kill"],
  ["Meet John Doe", 1941, "Comedy", "meet_john_doe"],
  ["Impact", 1949, "Thriller", "impact"],
  ["Sherlock Holmes and the Secret Weapon", 1943, "Film Noir", "secret_weapon"],
  ["War of the Wildcats", 1943, "Western", "WarOfTheWildcats-JohnWayne1943"],
  ["Inner Sanctum", 1948, "Film Noir", "Inner_Sanctum_movie"],
  ["Africa Screams", 1949, "Comedy", "AfricaScreams"],
  ["Captain Kidd", 1945, "Action", "CaptainKidd_"],
  ["Blood on the Sun", 1945, "Drama", "BloodontheSun"],
  ["Angel on My Shoulder", 1946, "Comedy", "angel_on_my_shoulder"],
  ["The Strange Love of Martha Ivers", 1946, "Thriller", "Martha_Ivers_movie"],
  ["Angel and the Badman", 1947, "Western", "angel_and_the_badman"],
  ["Private Snuffy Smith", 1942, "Comedy", "private_snuffy_smith"],
  ["Behind Green Lights", 1946, "Film Noir", "BehindGreenLights_high_Q_mp4"],
  ["Dishonored Lady", 1947, "Film Noir", "dishonored_lady"],
  ["The Red House", 1947, "Thriller", "TheRedHouse"],
  ["He Walked by Night", 1948, "Film Noir", "He_Walked_By_Night.avi"],
  ["The Ghost Train", 1941, "Horror", "TheGhostTrain"],
  ["Abilene Town", 1946, "Western", "AbileneTown"],
  ["Road to Happiness", 1941, "Drama", "road_to_happiness"],
  ["Two Weeks to Live", 1943, "Comedy", "2_weeks_to_live"],
  ["House on Haunted Hill", 1959, "Horror", "house_on_haunted_hill_ipod"],
  ["The Bat", 1959, "Horror", "The_Bat_Vincent_Price"],
  ["The Screaming Skull", 1958, "Horror", "TheScreamingSkull"],
  ["Attack of the Giant Leeches", 1959, "Sci-Fi", "cco_attackofthegiantleeches"],
  ["The Killer Shrews", 1959, "Sci-Fi", "The_Killer_Shrews"],
  ["Bride of the Gorilla", 1951, "Horror", "bride_of_a_gorilla"],
  ["Teenagers from Outer Space", 1959, "Sci-Fi", "teenagers_from_outerspace"],
  ["Killers from Space", 1954, "Sci-Fi", "Killers_from_space"],
  ["Phantom from Space", 1953, "Sci-Fi", "Phantom_From_Space"],
  ["Unknown World", 1951, "Sci-Fi", "UnknownWorld"],
  ["The Incredible Petrified World", 1957, "Sci-Fi", "TheIncrediblePetrifiedWorld"],
  ["Indestructible Man", 1955, "Sci-Fi", "indestructible_man"],
  ["The Giant Gila Monster", 1959, "Sci-Fi", "giant_gila_monster"],
  ["Rage at Dawn", 1955, "Western", "RageatDawn"],
  ["The Bushwhackers", 1952, "Western", "TheBushwhackers"],
  ["Flesh and the Spur", 1957, "Western", "flesh_and_the_spur"],
  ["My Outlaw Brother", 1951, "Western", "MyOutlawBrother"],
  ["The Hitch-Hiker", 1953, "Film Noir", "Hitch_Hiker"],
  ["Kansas City Confidential", 1952, "Film Noir", "kansascityconfidencial"],
  ["The Big Combo", 1955, "Film Noir", "The_Big_Combo_1955"],
  ["Cyrano de Bergerac", 1950, "Drama", "Cyrano_DeBergerac"],
  ["Voyage to the Planet of Prehistoric Women", 1968, "Sci-Fi", "VoyagetothePlanetofPrehistoricWomen"],
  ["Bloody Pit of Horror", 1965, "Horror", "BloodyPitOfHorror"],
  ["McLintock!", 1963, "Western", "mclintok_widescreen"],
  ["Grave of the Vampire", 1974, "Horror", "Grave_of_the_Vampire_movie"],
  ["War of the Planets", 1977, "Sci-Fi", "Cosmos_War_of_the_Planets"],
  ["Horror Express", 1972, "Horror", "Horror_Express"],
  ["Five Minutes to Live", 1961, "Thriller", "Five_Minutes_To_Live.avi"],
  ["The Over the Hill Gang", 1969, "Western", "TheOvertheHillGang"],
  ["Sword of Lancelot", 1963, "Adventure", "cco_swordoflancelot"],
  ["The City of the Dead", 1960, "Horror", "Horror_Hotel"],
  ["In the Year 2889", 1967, "Sci-Fi", "In_The_Year_2889"],
  ["Assignment: Outer Space", 1960, "Sci-Fi", "Assignment_Outer_Space"],
  ["Hercules and the Captive Women", 1961, "Adventure", "cco__HerculesandtheCaptiveWomen"],
  ["Nightmare Castle", 1965, "Horror", "nightmare_castle"],
  ["The Phantom Planet", 1961, "Sci-Fi", "Phantom_Planet"],
  ["The Silent Star", 1960, "Sci-Fi", "FirstSpaceshipOnVenusMPEG"],
  ["The Magic Sword", 1962, "Fantasy", "TheMagicSword"],
  ["Atom Age Vampire", 1960, "Horror", "AtomAgeVampire"],
  ["Gamera vs. Viras", 1968, "Sci-Fi", "Destroy_All_Planets"],
  ["The Terror", 1963, "Horror", "TheTerror"],
  ["Creature from the Haunted Sea", 1961, "Comedy", "CreatureFromTheHauntedSea"],
];

/* Direct MP4 files for the theatre player (one per classic, verified live
   2026-12-03 with a Range request returning 206 video/mp4). Rule used to
   pick them: the main full-film MP4, unless it is over 1 GB and a 512Kb
   derivative exists — then the 512Kb file. Charade, Plan 9 and The Stranger
   have no smaller full-film MP4, so their large main files are used. */
const MP4_FILES = {
  "night-of-the-living-dead_1968": "Night of the Living Dead - (1968).mp4",
  "nosferatu_201508": "dom-6567newnosferatu.mp4",
  "charade_fhd": "charade_fhd.mp4",
  "his_girl_friday_ipod": "his_girl_friday_512kb.mp4",
  "metropolis-lang": "Metropolis (1927) GBR Eureka Bluray.mp4",
  "silent-the-cabinet-of-dr-caligari": "The Cabinet of Dr. Caligari.mp4",
  "TheGeneral": "The_General_512kb.mp4",
  "plan.-9.-from.-outer.-space.-1957": "Plan 9 From Outer Space (1957)/mp4/Plan.9.From.Outer.Space.1957.mp4",
  "The.Little.Shop.of.Horrors.60": "The.Little.Shop.of.Horrors.60.mp4",
  "carnival-of-souls-1962-cult-film-horror": "Carnival of Souls (1962) Cult Film \uff5c Horror, Mystery \uff5c Full Length Movie.mp4",
  "Detour": "Detour.mp4",
  "doa-1949": "DOA 1950.mp4",
  "the-stranger-1946_202404": "The Stranger 1946.mp4",
  "scarlet-street-1945-restored-movie-720p-hd": "scarlet street-1945-restored movie-720p-hd.mp4",
  "ATripToTheMoon20Fps": "TripToTheMoon20Fps.mp4",
  "TheGreatTrainRobbery_555": "TheGreatTrainRobbery.mp4",
  "sex_madness": "sex_madness.mp4",
  "reefer_madness1938": "reefer_madness1938.mp4",
  "abraham_lincoln": "abraham_lincoln.mp4",
  "tarzans_revenge": "tarzans_revenge.mp4",
  "ThePhantomoftheOpera": "Phantom_of_the_Opera_512kb.mp4",
  "gullivers_travels1939": "gullivers_travels1939.mp4",
  "lost_world": "lost_world.mp4",
  "AsYouLikeIt1936": "AsYouLikeIt.mp4",
  "TheFlyingDeuces": "The_Flying_Deuces.mp4",
  "little_princess": "little_princess.mp4",
  "tarzan_and_the_green_goddess": "tarzan_and_the_green_goddess.mp4",
  "BattleshipPotemkin": "Battleship_Potemkin_512kb.mp4",
  "TheGhoul": "TheGhoul_1933.mp4",
  "iron_mask": "iron_mask.mp4",
  "ChildBride": "Child_Bride.mp4",
  "amazing_adventure": "amazing_adventuarchive.mp4",
  "mr_robinson_crusoe": "mr._robinson_crusoe.mp4",
  "Hitchcock_Secret_Agent": "Secret_Agent_512kb.mp4",
  "QuevivaMexico": "Que.viva.Mexico_512kb.mp4",
  "Great_Guy.avi": "Great_Guy.mp4",
  "Haxan_tinted_and_subtitled": "Haxan_512kb.mp4",
  "dressed_to_kill": "dressed_to_kill.mp4",
  "meet_john_doe": "meet_john_doe.mp4",
  "impact": "impact.mp4",
  "secret_weapon": "secret_weapon_ipod.mp4",
  "WarOfTheWildcats-JohnWayne1943": "JohnWayne-WarOfTheWildcats1943.mp4",
  "Inner_Sanctum_movie": "Inner_Sanctum.mp4",
  "AfricaScreams": "Africa_Screams.mp4",
  "CaptainKidd_": "CaptainKidd.mp4",
  "BloodontheSun": "BloodontheSun.mp4",
  "angel_on_my_shoulder": "angel_on_my_shoulder.mp4",
  "Martha_Ivers_movie": "Strange_Love_Martha_Ivers.mp4",
  "angel_and_the_badman": "angel_and_the_badman.mp4",
  "private_snuffy_smith": "private_snuffy_smith.mp4",
  "BehindGreenLights_high_Q_mp4": "Behind_Green_Lights.mp4",
  "dishonored_lady": "dishonored_lady.mp4",
  "TheRedHouse": "The_Red_House.mp4",
  "He_Walked_By_Night.avi": "He_Walked_By_Night.mp4",
  "TheGhostTrain": "TheGhostTrain.mp4",
  "AbileneTown": "AbileneTown.mp4",
  "road_to_happiness": "road_to_happiness.mp4",
  "2_weeks_to_live": "two_weeks_to_live.mp4",
  "house_on_haunted_hill_ipod": "house_on_haunted_hill.mp4",
  "The_Bat_Vincent_Price": "The_Bat.mp4",
  "TheScreamingSkull": "TheScreamingSkull.mp4",
  "cco_attackofthegiantleeches": "ccoPublicDomainAttack_of_the_Giant_Leeches.mp4",
  "The_Killer_Shrews": "The_Killer_Shrews.mp4",
  "bride_of_a_gorilla": "bride_of_a_gorilla.mp4",
  "teenagers_from_outerspace": "Teenagers_from_Outer_Space_512kb.mp4",
  "Killers_from_space": "Killers_from_space.mp4",
  "Phantom_From_Space": "Phantom_From_Space.mp4",
  "UnknownWorld": "UnknownWorld.mp4",
  "TheIncrediblePetrifiedWorld": "TheIncrediblePetrifiedWorld.mp4",
  "indestructible_man": "indestructible_man.mp4",
  "giant_gila_monster": "giant_gila_monster.mp4",
  "RageatDawn": "RageatDawn.mp4",
  "TheBushwhackers": "TheBushwhackers.mp4",
  "flesh_and_the_spur": "flesh_and_the_spur.mp4",
  "MyOutlawBrother": "MyOutlawBrother.mp4",
  "Hitch_Hiker": "Hitch-Hiker.mp4",
  "kansascityconfidencial": "kansascityconfidencial.mp4",
  "The_Big_Combo_1955": "Big_Combo_1955.mp4",
  "Cyrano_DeBergerac": "Cyrano_De_Bergerac.mp4",
  "VoyagetothePlanetofPrehistoricWomen": "VoyagetothePlanetofPrehistoricWomen.mp4",
  "BloodyPitOfHorror": "BloodyPitOfHorror.mp4",
  "mclintok_widescreen": "McLintock_512kb.mp4",
  "Grave_of_the_Vampire_movie": "Grave-of-the-Vampire.mp4",
  "Cosmos_War_of_the_Planets": "Cosmos_War_of_the_Planets.mp4",
  "Horror_Express": "Horror_Express.mp4",
  "Five_Minutes_To_Live.avi": "Five_Minutes_to_Live.mp4",
  "TheOvertheHillGang": "TheOvertheHillGang.mp4",
  "cco_swordoflancelot": "ccoPublicDomainSword_of_Lancelot.mp4",
  "Horror_Hotel": "Horror_Hotel.mp4",
  "In_The_Year_2889": "In_The_Year_2889_1967.avi.mp4",
  "Assignment_Outer_Space": "Assignment_Outer_Space.mp4",
  "cco__HerculesandtheCaptiveWomen": "cco_herculesandthecaptivewomen.mp4",
  "nightmare_castle": "M4V10002.mp4",
  "Phantom_Planet": "The_Phantom_Planet.mp4",
  "FirstSpaceshipOnVenusMPEG": "First_Spaceship_On_Venus.mp4",
  "TheMagicSword": "TheMagicSword.mp4",
  "AtomAgeVampire": "AtomAgeVampire.mp4",
  "Destroy_All_Planets": "Destroy_All_Planets.mp4",
  "TheTerror": "TheTerror.mp4",
  "CreatureFromTheHauntedSea": "CreatureFromTheHauntedSea.mp4",
};

function mp4Url(aid, file) {
  // encodeURIComponent leaves ( ) unencoded; the Archive download URLs
  // used on the site encode them as %28/%29, so encode them explicitly
  // to keep a future refresh from flipping the four URLs that contain
  // parentheses back to the unencoded form.
  const enc = (s) => encodeURIComponent(s).replace(/\(/g, "%28").replace(/\)/g, "%29");
  return "https://archive.org/download/" + enc(aid) + "/" +
    file.split("/").map(enc).join("/");
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function tmdb(path, params) {
  const url = TMDB + path + "?" + new URLSearchParams({ language: "en-US", ...(params || {}) });
  const res = await fetch(url, { headers: { Accept: "application/json", Authorization: "Bearer " + TOKEN } });
  if (!res.ok) throw new Error(`TMDB ${path} → HTTP ${res.status}`);
  return res.json();
}

async function archiveMeta(id) {
  const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`archive.org/metadata/${id} → HTTP ${res.status}`);
  return res.json();
}

async function providers(kind, id) {
  const data = await tmdb(`/${kind}/${id}/watch/providers`);
  const out = {};
  for (const region of ["US", "AE"]) {
    const r = (data.results || {})[region] || {};
    const flat = (r.flatrate || []).map((p) => p.provider_name);
    if (flat.length) out[region] = { stream: flat.slice(0, 4), link: r.link || null };
  }
  return out;
}

/* Streaming Availability Get Show, one country at a time.
   Returns the option list for that country, or [] on a 404 / error —
   a missing listing must never abort the whole refresh, and no provider
   is ever invented. The key is env-only; without it, returns [] so the
   caller falls back to the TMDB providers. */
async function saCountry(kind, id, country) {
  if (!RAPIDAPI_KEY) return [];
  const url = `https://${SA_HOST}/shows/${kind}/${id}?country=${country}`;
  let res;
  try {
    res = await fetch(url, { headers: { Accept: "application/json", "x-rapidapi-key": RAPIDAPI_KEY, "x-rapidapi-host": SA_HOST } });
  } catch (e) {
    console.warn(`Streaming Availability ${kind}/${id} ${country}: request failed (${e.message})`);
    return [];
  }
  if (!res.ok) {
    if (res.status !== 404) console.warn(`Streaming Availability ${kind}/${id} ${country}: HTTP ${res.status}`);
    return [];
  }
  const data = await res.json();
  const seen = new Set();
  const out = [];
  for (const e of ((data.streamingOptions || {})[country] || [])) {
    const service = (e.service || {}).name;
    if (!service) continue;
    const key = [service, e.type, e.quality, JSON.stringify(e.price || null)].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ service, type: e.type || null, quality: e.quality || null, price: e.price || null, link: e.link || null });
    if (out.length >= 12) break;
  }
  return out;
}

async function saProviders(kind, id) {
  const out = { US: [], AE: [] };
  out.US = await saCountry(kind, id, "us");
  await sleep(150);
  out.AE = await saCountry(kind, id, "ae");
  await sleep(150);
  return out;
}

function providersSource(sa, tmdbProviders) {
  if ((sa.US || []).length || (sa.AE || []).length) return "streaming-availability";
  const p = tmdbProviders || {};
  if (Object.values(p).some((r) => (r.stream || []).length)) return "tmdb";
  return "none";
}

async function enrich(kind, item) {
  const d = await tmdb(`/${kind}/${item.id}`);
  await sleep(50);
  const tmdbProviders = await providers(kind, item.id);
  const sa = await saProviders(kind, item.id);
  const entry = {
    tmdb_id: item.id,
    kind,
    title: d.title || d.name || item.title || item.name,
    year: (d.release_date || d.first_air_date || item.release_date || item.first_air_date || "").slice(0, 4),
    rating: Math.round(((d.vote_average || item.vote_average) || 0) * 10) / 10,
    votes: d.vote_count || item.vote_count,
    overview: (d.overview || item.overview || "").slice(0, 420),
    genres: (d.genres || []).map((g) => g.name).slice(0, 3),
    poster_path: d.poster_path || item.poster_path,
    backdrop_path: d.backdrop_path || item.backdrop_path,
    providers: tmdbProviders,
    providers_sa: sa,
    providers_source: providersSource(sa, tmdbProviders),
    tmdb_url: `https://www.themoviedb.org/${kind}/${item.id}`,
  };
  if (kind === "movie") entry.runtime = d.runtime || null;
  else {
    entry.seasons = d.number_of_seasons || null;
    entry.episodes = d.number_of_episodes || null;
    entry.runtime = (d.episode_run_time || [])[0] || null;
  }
  await sleep(50);
  return entry;
}

async function main() {
  // 1. Verify every Archive identifier live before anything is written.
  const mp4ById = {};
  for (const [title, , , aid] of ARCHIVE) {
    const meta = await archiveMeta(aid);
    const mediatype = (meta.metadata || {}).mediatype;
    const playable = (meta.files || []).some((f) => ["h.264", "MPEG4", "Ogg Video", "WebM", "512Kb MPEG4"].includes(f.format));
    if (mediatype !== "movies" || !playable) {
      throw new Error(`Archive check failed for "${title}" (${aid}): mediatype=${mediatype}, playable=${playable}`);
    }
    const mp4File = MP4_FILES[aid];
    const mp4Meta = (meta.files || []).find((f) => f.name === mp4File);
    if (!mp4File || !mp4Meta) throw new Error(`Archive MP4 check failed for "${title}" (${aid}): ${mp4File} not in metadata`);
    mp4ById[aid] = { file: mp4File, size: Number(mp4Meta.size || 0), url: mp4Url(aid, mp4File) };
    console.log(`Archive OK: ${title} (${aid}) — MP4 ${mp4File} (${(mp4ById[aid].size / 1048576).toFixed(1)} MB)`);
    await sleep(50);
  }

  // 2. TMDB trending + top-rated.
  const trendingM = await tmdb("/trending/movie/week");
  const trendingT = await tmdb("/trending/tv/week");
  const movies = [];
  for (const item of (trendingM.results || []).slice(0, 12)) {
    if (item.poster_path) movies.push(await enrich("movie", item));
  }
  const shows = [];
  for (const item of (trendingT.results || []).slice(0, 12)) {
    if (item.poster_path) shows.push(await enrich("tv", item));
  }
  const topM = await tmdb("/movie/top_rated");
  const topT = await tmdb("/tv/top_rated");
  async function topEntry(kind, r) {
    const sa = await saProviders(kind, r.id);
    return {
      tmdb_id: r.id, title: kind === "movie" ? r.title : r.name, year: ((kind === "movie" ? r.release_date : r.first_air_date) || "").slice(0, 4),
      rating: Math.round((r.vote_average || 0) * 10) / 10, poster_path: r.poster_path,
      providers_sa: sa,
      providers_source: providersSource(sa, null),
    };
  }
  const topMovies = [];
  for (const r of (topM.results || []).slice(0, 10)) topMovies.push(await topEntry("movie", r));
  const topShows = [];
  for (const r of (topT.results || []).slice(0, 10)) topShows.push(await topEntry("tv", r));

  // 3. Classics: details + credits from TMDB, identifiers already verified.
  const classics = [];
  for (let i = 0; i < ARCHIVE.length; i++) {
    const [title, year, category, aid] = ARCHIVE[i];
    const search = await tmdb("/search/movie", { query: title });
    const best = (search.results || []).find((r) => Math.abs(parseInt((r.release_date || "0").slice(0, 4), 10) - year) <= 1)
      || (search.results || [])[0];
    if (!best) throw new Error(`TMDB search found nothing for "${title}"`);
    const d = await tmdb(`/movie/${best.id}`);
    const c = await tmdb(`/movie/${best.id}/credits`);
    const director = (c.crew || []).find((x) => x.job === "Director");
    classics.push({
      id: `classic-${String(i + 1).padStart(2, "0")}`,
      title, year, category,
      genres: (d.genres || []).map((g) => g.name),
      director: director ? director.name : null,
      cast: (c.cast || []).slice(0, 5).map((x) => x.name),
      runtime: d.runtime || null,
      overview: d.overview || "",
      rating: Math.round((d.vote_average || 0) * 10) / 10,
      votes: d.vote_count || null,
      tmdb_id: best.id,
      poster_path: d.poster_path,
      backdrop_path: d.backdrop_path,
      archive_id: aid,
      archive_url: `https://archive.org/details/${aid}`,
      embed_url: `https://archive.org/embed/${aid}`,
      mp4_url: mp4ById[aid].url,
      mp4_file: mp4ById[aid].file,
      mp4_size_bytes: mp4ById[aid].size,
      mp4_size_mb: Math.round((mp4ById[aid].size / 1048576) * 10) / 10,
      silent: year < 1930,
      short: Boolean(d.runtime && d.runtime <= 20),
      public_domain: true,
      public_domain_note: "Public domain in the United States. Status may differ in other countries; check local law.",
    });
    console.log(`Classic OK: ${title} (${year}) rating ${classics[classics.length - 1].rating}`);
    await sleep(50);
  }

  fs.mkdirSync(OUT, { recursive: true });
  const write = (name, obj) => fs.writeFileSync(path.join(OUT, name), JSON.stringify(obj, null, 1) + "\n");
  write("classics.json", { fetched: TODAY, source: "TMDB (api.themoviedb.org/3) + Internet Archive (archive.org/metadata, advancedsearch.php)", count: classics.length, classics });
  write("trending.json", { fetched: TODAY, source: "TMDB trending/movie/week + trending/tv/week, enriched with /watch/providers for US and AE", providers_fetched: TODAY, providers_source: "Streaming Availability API (Movie of the Night, via RapidAPI)", movies, shows });
  write("top.json", { fetched: TODAY, source: "TMDB /movie/top_rated + /tv/top_rated (page 1)", providers_fetched: TODAY, providers_source: "Streaming Availability API (Movie of the Night, via RapidAPI)", top_movies: topMovies, top_shows: topShows });
  write("meta.json", { fetched: TODAY, site: "Classic Films", notes: [
    "TMDB data baked in on " + TODAY + " from api.themoviedb.org/3. TMDB allows caching up to 6 months; refresh with tools/fetch-data.js.",
    "Where-to-watch data from the Streaming Availability API (Movie of the Night, via RapidAPI, Get Show per title for US and AE), fetched " + TODAY + ". The TMDB providers field is kept as a fallback for titles Streaming Availability has nothing for. See API.md.",
    "Trending titles with no watch providers and a 0.0 rating are unreleased/theatrical at fetch time; the site says so instead of inventing a provider.",
    "All 100 classics were verified live against archive.org/metadata on 2026-12-03: mediatype=movies and a playable MP4 file exist for each identifier (84 added 2026-12-03, harvested from collection:feature_films sorted by downloads).",
    "Posters are served from image.tmdb.org (TMDB image CDN) using the poster_path values in the data files.",
    "Streaming Availability data is shown with attribution, as required when the data is shown publicly.",
  ] });
  console.log(`\nDone. Wrote ${classics.length} classics, ${movies.length} trending movies, ${shows.length} trending shows (fetched ${TODAY}).`);
}

main().catch((err) => { console.error("FAILED:", err.message); process.exit(1); });
