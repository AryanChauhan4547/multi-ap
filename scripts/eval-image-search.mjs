#!/usr/bin/env node

const BASE_URL = process.env.EVAL_BASE_URL || "http://localhost:3000";
const ENDPOINT = `${BASE_URL}/api/media/image-search`;

const HEADERS = {
  Referer: `${BASE_URL}/workspace/media`,
  "Sec-Fetch-Site": "same-origin",
  Accept: "application/json",
};

const QUERIES = [
  "Avneet Kaur",
  "Virat Kohli",
  "Eiffel Tower",
  "iPhone 16 Pro",
  "Bengal Tiger",
  "Swiss Alps",
  "Burj Khalifa",
  "Quantum Computer",
  "Michael Jordan",
];

const RESOLUTION_QUERIES = ["Eiffel Tower", "Swiss Alps", "Virat Kohli"];

const AI_ART_RE =
  /\b(ai[- ]?generated|midjourney|dall[- ]?e|stable\s*diffusion|ai\s+art|ai\s+photo|ai\s+image|lexica\.art|civitai|prompthero|nightcafe|playgroundai|deepai)\b/i;

const NEWS_RE =
  /\b(breaking\s+news|latest\s+news|news18|ndtv|timesofindia|hindustantimes|indiatoday|bollywoodlife|pinkvilla|koimoi|republicworld|zeenews|abplive|aajtak|plastic\s+surgery|controversy|rumours|rumors|trolled|netizens|reacts\s+to|viral\s+video|dna\s+india|indianexpress)\b/i;

const SCREENSHOT_RE =
  /\b(screenshot|screen\s*shot|screengrab|screen\s*grab|ytimg\.com|youtube\.com|youtu\.be|tiktok\.com|twitter\.com|x\.com\/)/i;

const AVNEET_FORBIDDEN = [
  { label: "Sidhu", re: /\bsidhu\b/i },
  { label: "Plastic Surgery", re: /plastic\s+surgery/i },
  { label: "Virat Kohli", re: /virat\s+kohli/i },
  { label: "AI", re: /\bai\b/i },
];

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)
  );
  return Math.round(sorted[idx]);
}

function normalizeUrl(img) {
  const raw = (img?.url || img?.fullUrl || img?.id || "").trim();
  try {
    const u = new URL(raw);
    return `${u.origin}${u.pathname}`.toLowerCase();
  } catch {
    return raw.toLowerCase();
  }
}

function normalizeTitle(img) {
  return (img?.title || "").trim().toLowerCase().replace(/\s+/g, " ");
}

async function fetchSearch(query, { page = 1, size } = {}) {
  const params = new URLSearchParams({ q: query, page: String(page) });
  if (size) params.set("size", size);
  const url = `${ENDPOINT}?${params.toString()}`;
  const start = performance.now();
  const res = await fetch(url, { headers: HEADERS });
  const elapsedMs = Math.round(performance.now() - start);
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status} for ${url}: ${body.slice(0, 200)}`);
  }
  const data = await res.json();
  const images = Array.isArray(data?.images) ? data.images : [];
  return { images, elapsedMs, raw: data };
}

function analyzeWithinPageDuplicates(images) {
  const seenUrls = new Set();
  const seenTitles = new Set();
  let dupUrls = 0;
  let dupTitles = 0;

  for (const img of images) {
    const u = normalizeUrl(img);
    if (u) {
      if (seenUrls.has(u)) dupUrls++;
      else seenUrls.add(u);
    }
    const t = normalizeTitle(img);
    if (t) {
      if (seenTitles.has(t)) dupTitles++;
      else seenTitles.add(t);
    }
  }

  return { dupUrls, dupTitles, total: images.length };
}

function analyzeLeaks(query, images) {
  let aiArt = 0;
  let news = 0;
  let screenshot = 0;
  let wrongPerson = 0;
  let anyLeak = 0;
  const avneetForbiddenHits = [];

  for (const img of images) {
    const haystack = [img?.title, img?.url, img?.source, img?.domain]
      .filter(Boolean)
      .join(" ");

    const isAi = AI_ART_RE.test(haystack);
    const isNews = NEWS_RE.test(haystack);
    const isScreenshot = SCREENSHOT_RE.test(haystack);
    let isWrongPerson = false;

    if (query.toLowerCase() === "avneet kaur") {
      const matched = AVNEET_FORBIDDEN.filter((f) => f.re.test(haystack)).map(
        (f) => f.label
      );
      if (matched.length > 0) {
        isWrongPerson = true;
        avneetForbiddenHits.push({
          matched,
          title: img?.title || "",
          domain: img?.domain || "",
          url: img?.url || "",
        });
      }
    }

    if (isAi) aiArt++;
    if (isNews) news++;
    if (isScreenshot) screenshot++;
    if (isWrongPerson) wrongPerson++;
    if (isAi || isNews || isScreenshot || isWrongPerson) anyLeak++;
  }

  return {
    total: images.length,
    aiArt,
    news,
    screenshot,
    wrongPerson,
    anyLeak,
    avneetForbiddenHits,
  };
}

async function runResolutionEval() {
  const results = {};
  for (const size of ["720p", "1080p"]) {
    const minThreshold = size === "720p" ? 720 : 1080;
    let total = 0;
    let withDims = 0;
    let passLongEdge = 0;
    let passShortEdge = 0;

    for (const q of RESOLUTION_QUERIES) {
      const { images } = await fetchSearch(q, { page: 1, size });
      for (const img of images) {
        total++;
        const w = Number(img?.width) || 0;
        const h = Number(img?.height) || 0;
        if (w > 0 && h > 0) {
          withDims++;
          if (Math.max(w, h) >= minThreshold) passLongEdge++;
          if (Math.min(w, h) >= minThreshold) passShortEdge++;
        }
      }
    }

    results[size] = {
      queriesTested: RESOLUTION_QUERIES.length,
      totalImages: total,
      imagesWithDimensions: withDims,
      longEdgeAccuracy:
        withDims > 0 ? Number((passLongEdge / withDims).toFixed(4)) : 0,
      shortEdgeAccuracy:
        withDims > 0 ? Number((passShortEdge / withDims).toFixed(4)) : 0,
    };
  }
  return results;
}

async function main() {
  const coldLatencies = [];
  const cachedLatencies = [];
  const perQuery = [];

  let totalPage1 = 0;
  let totalPage2 = 0;
  let totalCrossPageDups = 0;
  let totalWithinDupUrls = 0;
  let totalWithinDupTitles = 0;
  let totalWithinItems = 0;

  let totalLeakItems = 0;
  let totalAiArt = 0;
  let totalNews = 0;
  let totalScreenshot = 0;
  let totalWrongPerson = 0;
  let totalAnyLeak = 0;
  let avneetCheck = { forbiddenHitCount: 0, hits: [] };

  for (const query of QUERIES) {
    // 1. Cold Page 1
    const p1Cold = await fetchSearch(query, { page: 1 });
    coldLatencies.push(p1Cold.elapsedMs);

    // 2. Cached Page 1
    const p1Cached = await fetchSearch(query, { page: 1 });
    cachedLatencies.push(p1Cached.elapsedMs);

    // 3. Page 2
    const p2 = await fetchSearch(query, { page: 2 });

    const p1Urls = new Set(p1Cold.images.map(normalizeUrl).filter(Boolean));
    let crossPageDups = 0;
    for (const img of p2.images) {
      const u = normalizeUrl(img);
      if (u && p1Urls.has(u)) crossPageDups++;
    }

    const p1Within = analyzeWithinPageDuplicates(p1Cold.images);
    const p2Within = analyzeWithinPageDuplicates(p2.images);

    totalPage1 += p1Cold.images.length;
    totalPage2 += p2.images.length;
    totalCrossPageDups += crossPageDups;
    totalWithinDupUrls += p1Within.dupUrls + p2Within.dupUrls;
    totalWithinDupTitles += p1Within.dupTitles + p2Within.dupTitles;
    totalWithinItems += p1Within.total + p2Within.total;

    const leaks = analyzeLeaks(query, p1Cold.images);
    totalLeakItems += leaks.total;
    totalAiArt += leaks.aiArt;
    totalNews += leaks.news;
    totalScreenshot += leaks.screenshot;
    totalWrongPerson += leaks.wrongPerson;
    totalAnyLeak += leaks.anyLeak;

    if (query.toLowerCase() === "avneet kaur") {
      avneetCheck = {
        forbiddenHitCount: leaks.avneetForbiddenHits.length,
        hits: leaks.avneetForbiddenHits.slice(0, 10),
      };
    }

    perQuery.push({
      query,
      coldMs: p1Cold.elapsedMs,
      cachedMs: p1Cached.elapsedMs,
      page1Count: p1Cold.images.length,
      page2Count: p2.images.length,
      crossPageDuplicates: crossPageDups,
      withinPageDupUrls: p1Within.dupUrls + p2Within.dupUrls,
      withinPageDupTitles: p1Within.dupTitles + p2Within.dupTitles,
      leaks: {
        aiArt: leaks.aiArt,
        news: leaks.news,
        screenshot: leaks.screenshot,
        wrongPerson: leaks.wrongPerson,
        anyLeak: leaks.anyLeak,
      },
    });
  }

  const resolutionFilter = await runResolutionEval();

  const summary = {
    timestamp: new Date().toISOString(),
    endpoint: ENDPOINT,
    datasetSize: QUERIES.length,
    latencyMs: {
      coldAvg: Math.round(
        coldLatencies.reduce((a, b) => a + b, 0) / coldLatencies.length
      ),
      coldP50: percentile(coldLatencies, 50),
      coldP95: percentile(coldLatencies, 95),
      cachedAvg: Math.round(
        cachedLatencies.reduce((a, b) => a + b, 0) / cachedLatencies.length
      ),
      cachedP50: percentile(cachedLatencies, 50),
      cachedP95: percentile(cachedLatencies, 95),
    },
    pagination: {
      avgPage1Count: Number((totalPage1 / QUERIES.length).toFixed(2)),
      avgPage2Count: Number((totalPage2 / QUERIES.length).toFixed(2)),
      totalPage1,
      totalPage2,
      totalCrossPageDuplicates: totalCrossPageDups,
      crossPageDuplicateRate:
        totalPage2 > 0
          ? Number((totalCrossPageDups / totalPage2).toFixed(4))
          : 0,
    },
    withinPageDuplicates: {
      totalItemsChecked: totalWithinItems,
      duplicateUrls: totalWithinDupUrls,
      duplicateUrlRate:
        totalWithinItems > 0
          ? Number((totalWithinDupUrls / totalWithinItems).toFixed(4))
          : 0,
      duplicateTitles: totalWithinDupTitles,
      duplicateTitleRate:
        totalWithinItems > 0
          ? Number((totalWithinDupTitles / totalWithinItems).toFixed(4))
          : 0,
    },
    qualityLeaks: {
      totalPage1Items: totalLeakItems,
      aiArtCount: totalAiArt,
      newsCount: totalNews,
      screenshotCount: totalScreenshot,
      wrongPersonCount: totalWrongPerson,
      anyLeakCount: totalAnyLeak,
      overallLeakRate:
        totalLeakItems > 0
          ? Number((totalAnyLeak / totalLeakItems).toFixed(4))
          : 0,
      avneetKaurForbiddenCheck: avneetCheck,
    },
    resolutionFilter,
    perQuery,
  };

  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error("Evaluation failed:", err);
  process.exit(1);
});
