#!/usr/bin/env node
// Fetches the UK Government "Weekly road fuel prices" CSV (DESNZ, published on
// GOV.UK under the Open Government Licence v3.0) and writes
// data/uk-fuel-prices.json for the RigMile UK site.
//
// Zero dependencies. The GOV.UK Content API is used to discover the current
// CSV attachment URL, because asset URLs change with every weekly release.
//
// Usage:
//   node scripts/fetch-uk-fuel.mjs                 # fetch live, write JSON
//   node scripts/fetch-uk-fuel.mjs --from-file x  # parse a local CSV (testing)
//   node scripts/fetch-uk-fuel.mjs --dry-run       # fetch and validate, don't write

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_PATH = path.join(ROOT, 'data', 'uk-fuel-prices.json');
const args = process.argv.slice(2);
const fromFileIdx = args.indexOf('--from-file');
const fromFile = fromFileIdx >= 0 ? args[fromFileIdx + 1] : null;
const dryRun = args.includes('--dry-run');

const SOURCE_PAGE = 'https://www.gov.uk/government/statistics/weekly-road-fuel-prices';
const CONTENT_API = 'https://www.gov.uk/api/content/government/statistics/weekly-road-fuel-prices';

const round2 = (n) => Math.round(n * 100) / 100;
const toIso = (ddmmyyyy) => {
  const m = String(ddmmyyyy).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const dd = m[1].padStart(2, '0');
  const mm = m[2].padStart(2, '0');
  return `${m[3]}-${mm}-${dd}`;
};
const addDays = (iso, days) => new Date(Date.parse(iso + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
const dayDiff = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 86400000);
const ukDate = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);

export function parseCsv(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length < 2) throw new Error('CSV: not enough rows.');
  const header = lines[0].split(',').map((h) => h.trim());
  // Expect: Date, ULSP pump ppl, ULSD pump ppl, ULSP duty ppl, ULSD duty ppl, ULSP VAT %, ULSD VAT %
  if (!/^date$/i.test(header[0])) throw new Error('CSV: unexpected header: ' + header[0]);
  if (header.length < 7) throw new Error('CSV: expected 7 columns, got ' + header.length);
  const rows = [];
  for (const line of lines.slice(1)) {
    const parts = line.split(',').map((c) => c.trim());
    const date = toIso(parts[0]);
    if (!date) continue;
    const nums = parts.slice(1, 7).map((x) => Number(x));
    if (nums.some((n) => !Number.isFinite(n))) continue;
    const [petrolPpl, dieselPpl, petrolDutyPpl, dieselDutyPpl, petrolVatPct, dieselVatPct] = nums;
    rows.push({ date, petrolPpl, dieselPpl, petrolDutyPpl, dieselDutyPpl, petrolVatPct, dieselVatPct });
  }
  rows.sort((a, b) => (a.date < b.date ? -1 : 1));
  // De-duplicate dates, keeping the last occurrence
  const dedup = [];
  for (const r of rows) {
    if (dedup.length && dedup[dedup.length - 1].date === r.date) dedup[dedup.length - 1] = r;
    else dedup.push(r);
  }
  return dedup;
}

function summarize(rows) {
  return {
    date: rows.date,
    dieselPpl: round2(rows.dieselPpl),
    petrolPpl: round2(rows.petrolPpl),
    dieselDutyPpl: round2(rows.dieselDutyPpl),
    dieselVatPct: Number(rows.dieselVatPct),
    petrolDutyPpl: round2(rows.petrolDutyPpl),
    petrolVatPct: Number(rows.petrolVatPct),
  };
}

export function buildDataset(rows, meta) {
  // Sanity checks: a bad download must never overwrite good data.
  if (rows.length < 300) throw new Error(`CSV unexpectedly short (${rows.length} rows).`);
  for (const r of rows) {
    if (!(r.dieselPpl > 50 && r.dieselPpl < 400)) throw new Error(`Diesel price out of range on ${r.date}: ${r.dieselPpl}`);
    if (!(r.petrolPpl > 50 && r.petrolPpl < 400)) throw new Error(`Petrol price out of range on ${r.date}: ${r.petrolPpl}`);
  }
  const latest = rows[rows.length - 1];
  const previous = rows.length > 1 ? rows[rows.length - 2] : null;
  const yearAgoTarget = addDays(latest.date, -364);
  let yearAgo = null;
  let bestDelta = Infinity;
  for (const r of rows) {
    const delta = Math.abs(dayDiff(r.date, yearAgoTarget));
    if (delta < bestDelta) {
      bestDelta = delta;
      yearAgo = r;
    }
  }
  if (bestDelta > 21) yearAgo = null;

  const todayUk = ukDate(new Date());
  const ageDays = dayDiff(todayUk, latest.date);
  if (ageDays < -2) throw new Error(`Latest date ${latest.date} is in the future relative to ${todayUk}.`);

  const last52 = rows.slice(-52);
  const stats52 = {
    from: last52[0].date,
    to: last52[last52.length - 1].date,
    avgDieselPpl: round2(last52.reduce((s, r) => s + r.dieselPpl, 0) / last52.length),
    minDieselPpl: round2(Math.min(...last52.map((r) => r.dieselPpl))),
    maxDieselPpl: round2(Math.max(...last52.map((r) => r.dieselPpl))),
    avgPetrolPpl: round2(last52.reduce((s, r) => s + r.petrolPpl, 0) / last52.length),
  };
  const first = rows[0];
  const allTime = {
    from: first.date,
    to: latest.date,
    minDieselPpl: round2(Math.min(...rows.map((r) => r.dieselPpl))),
    maxDieselPpl: round2(Math.max(...rows.map((r) => r.dieselPpl))),
    avgDieselPpl: round2(rows.reduce((s, r) => s + r.dieselPpl, 0) / rows.length),
  };

  const changeWeekPpl = previous ? round2(latest.dieselPpl - previous.dieselPpl) : null;
  const changeWeekPct = previous ? round2(((latest.dieselPpl - previous.dieselPpl) / previous.dieselPpl) * 100) : null;
  const changeYearPpl = yearAgo ? round2(latest.dieselPpl - yearAgo.dieselPpl) : null;
  const changeYearPct = yearAgo ? round2(((latest.dieselPpl - yearAgo.dieselPpl) / yearAgo.dieselPpl) * 100) : null;

  return {
    source: 'Department for Energy Security and Net Zero (DESNZ) — Weekly road fuel prices',
    sourcePage: SOURCE_PAGE,
    csvUrl: meta.csvUrl || null,
    license: 'Open Government Licence v3.0',
    attribution: 'Contains public sector information licensed under the Open Government Licence v3.0.',
    units: 'pence per litre (UK retail pump price, including fuel duty and VAT)',
    fetchedAt: meta.fetchedAt,
    publishedAt: meta.publishedAt || null,
    latestDate: latest.date,
    latest: summarize(latest),
    previous: previous ? summarize(previous) : null,
    yearAgo: yearAgo ? summarize(yearAgo) : null,
    changeWeekPpl,
    changeWeekPct,
    changeYearPpl,
    changeYearPct,
    stats52,
    allTime,
    history: rows.map((r) => [
      r.date,
      round2(r.dieselPpl),
      round2(r.petrolPpl),
      round2(r.dieselDutyPpl),
      Number(r.dieselVatPct),
    ]),
  };
}

async function discoverCsv() {
  const res = await fetch(CONTENT_API, {
    headers: { 'user-agent': 'RigMileUK-DataBot/1.0 (weekly GOV.UK road fuel price refresh)' },
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) throw new Error(`GOV.UK content API failed: HTTP ${res.status}`);
  const json = await res.json();
  const attachments = (json.details && json.details.attachments) || [];
  const csvs = attachments.filter(
    (a) => a.content_type === 'text/csv' && a.url && !/2003\s+to\s+2017/i.test(a.title || '')
  );
  if (!csvs.length) throw new Error('No recent CSV attachment found on the GOV.UK page.');
  // Prefer the attachment whose title ends with the latest year.
  csvs.sort((a, b) => {
    const ya = Number(((a.title || '').match(/to\s+(\d{4})/) || [])[1] || 0);
    const yb = Number(((b.title || '').match(/to\s+(\d{4})/) || [])[1] || 0);
    return yb - ya;
  });
  return {
    csvUrl: csvs[0].url,
    title: csvs[0].title,
    publishedAt: json.public_updated_at || null,
  };
}

async function main() {
  const fetchedAt = new Date().toISOString();
  let csvText;
  let csvUrl = null;
  let publishedAt = null;
  if (fromFile) {
    csvText = fs.readFileSync(fromFile, 'utf8');
    console.log(`Parsing local CSV ${fromFile}`);
  } else {
    const meta = await discoverCsv();
    csvUrl = meta.csvUrl;
    publishedAt = meta.publishedAt;
    console.log(`GOV.UK CSV attachment: "${meta.title}" (published ${publishedAt})`);
    const res = await fetch(csvUrl, {
      headers: { 'user-agent': 'RigMileUK-DataBot/1.0 (weekly GOV.UK road fuel price refresh)' },
      signal: AbortSignal.timeout(45000),
    });
    if (!res.ok) throw new Error(`CSV download failed: HTTP ${res.status}`);
    csvText = await res.text();
    console.log(`Downloaded CSV: ${Buffer.byteLength(csvText, 'utf8')} bytes`);
  }

  const rows = parseCsv(csvText);
  const dataset = buildDataset(rows, { fetchedAt, csvUrl, publishedAt });
  const age = dayDiff(ukDate(new Date()), dataset.latestDate);
  if (age > 14) console.warn(`WARNING: latest fuel week (${dataset.latestDate}) is ${age} days old.`);

  console.log(
    `Parsed ${rows.length} weekly rows (${rows[0].date} to ${dataset.latestDate}). ` +
      `Latest UK diesel: ${dataset.latest.dieselPpl.toFixed(2)}p/l ` +
      `(week ${dataset.changeWeekPpl >= 0 ? '+' : ''}${dataset.changeWeekPpl}p, ` +
      `year ${dataset.changeYearPpl >= 0 ? '+' : ''}${dataset.changeYearPpl}p).`
  );

  if (dryRun) {
    console.log('Dry run: nothing written.');
    return;
  }
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  const json = JSON.stringify(dataset);
  const tmp = OUT_PATH + '.tmp';
  fs.writeFileSync(tmp, json + '\n', 'utf8');
  fs.renameSync(tmp, OUT_PATH);
  console.log(`Wrote ${path.relative(ROOT, OUT_PATH)} (${json.length} bytes).`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    console.error('fetch-uk-fuel failed:', err.message);
    process.exit(1);
  });
}
