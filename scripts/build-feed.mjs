#!/usr/bin/env node
// Buduje site/data/feed.json: CISA KEV + NVD + GitHub Advisory + EPSS.
// Uruchamiany automatycznie przez GitHub Actions co 3 godziny (darmowe dla publicznych repozytoriów).
// Lokalnie: node scripts/build-feed.mjs
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { merge, normNvd, normKev, normGhsa, nvdQueries, applyEpss, URLS } from '../site/assets/js/feed-core.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'site', 'data', 'feed.json');
const SITE_FEED = 'https://hacktest.pl/data/feed.json';   // poprzednia wersja (gdy wszystkie źródła padną)
const UA = 'hacktest.pl-feed/1.0 (+https://hacktest.pl)';
const NVD_KEY = process.env.NVD_API_KEY || '';
const GH_TOKEN = process.env.GITHUB_TOKEN || '';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function getJson(url, headers = {}, timeout = 40000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json', ...headers }, signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

const sources = {};
const all = [];

// 1) CISA KEV
try {
  const d = await getJson(URLS.kevJson);
  const v = (d.vulnerabilities || []).sort((a, b) => String(b.dateAdded).localeCompare(String(a.dateAdded))).slice(0, 50);
  all.push(...v.map(normKev));
  sources.kev = { ok: true, count: v.length };
} catch (e) { sources.kev = { ok: false, error: e.message }; }

// 2) NVD (KEV z 60 dni + krytyczne z 7 dni). Bez klucza limit 5 zapytań / 30 s.
let nvdCount = 0; const nvdErr = [];
for (const [n, url] of nvdQueries().entries()) {
  if (n) await sleep(NVD_KEY ? 800 : 6500);
  try {
    const d = await getJson(url, NVD_KEY ? { apiKey: NVD_KEY } : {});
    const items = (d.vulnerabilities || []).map(v => normNvd(v.cve));
    all.push(...items); nvdCount += items.length;
  } catch (e) { nvdErr.push(e.message); }
}
sources.nvd = { ok: nvdErr.length < 3, count: nvdCount, ...(nvdErr.length ? { error: nvdErr.join('; ') } : {}) };

// 3) GitHub Advisory Database
try {
  const gh = (auth) => getJson(URLS.ghsa, { Accept: 'application/vnd.github+json', ...(auth && GH_TOKEN ? { Authorization: `Bearer ${GH_TOKEN}` } : {}) });
  const d = await gh(true).catch(() => gh(false)); // przy problemie z tokenem — spróbuj anonimowo
  all.push(...d.map(normGhsa));
  sources.ghsa = { ok: true, count: d.length };
} catch (e) { sources.ghsa = { ok: false, error: e.message }; }

let items = merge(all).slice(0, 200);

// 4) EPSS
try {
  const ids = items.map(i => i.id).filter(id => id.startsWith('CVE-'));
  let n = 0;
  for (let i = 0; i < ids.length; i += 80) n += applyEpss(items, (await getJson(URLS.epss + ids.slice(i, i + 80).join(','))).data);
  sources.epss = { ok: n > 0, count: n };
} catch (e) { sources.epss = { ok: false, error: e.message }; }

// Gdy wszystko padło — zachowaj poprzedni feed ze strony, żeby nie publikować pustki.
if (!items.length) {
  try {
    const prev = await getJson(SITE_FEED);
    if (prev.items && prev.items.length) { items = prev.items; sources.fallback = { ok: true, from: prev.generated }; }
  } catch { /* brak poprzedniego */ }
}

const feed = { generated: items.length && !sources.fallback ? new Date().toISOString() : (sources.fallback ? sources.fallback.from : null), sources, count: items.length, items };
await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(feed));
console.log(`feed.json: ${items.length} rekordów`, JSON.stringify(sources));
