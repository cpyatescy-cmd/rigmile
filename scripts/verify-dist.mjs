#!/usr/bin/env node
// Post-build verification for the RigMile UK static site. Zero dependencies.
// Checks structure, SEO basics, JSON-LD, internal links, asset references, GBP
// formatting and that no stale US-market (EIA/USD) content remains.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const info = JSON.parse(fs.readFileSync(path.join(DIST, 'build-info.json'), 'utf8'));
const base = info.basePath;

const errors = [];
const warnings = [];
const fail = (msg) => errors.push(msg);

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

const files = walk(DIST);
const relFiles = new Set(files.map((f) => path.relative(DIST, f).replace(/\\/g, '/')));
const htmlFiles = files.filter((f) => f.endsWith('.html'));
const decode = (s) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

// Required root files
for (const req of ['index.html', '404.html', 'robots.txt', 'sitemap.xml', 'build-info.json', 'assets/styles.css', 'assets/app.js', 'assets/calc.mjs', 'assets/favicon.svg', 'assets/og.svg']) {
  if (!relFiles.has(req)) fail(`Missing required file: ${req}`);
}

if (htmlFiles.length < 10) fail(`Too few HTML pages: ${htmlFiles.length}`);

const titles = new Map();
const descriptions = new Map();
let internalLinksChecked = 0;

for (const file of htmlFiles) {
  const rel = path.relative(DIST, file).replace(/\\/g, '/');
  const html = fs.readFileSync(file, 'utf8');
  const is404 = rel === '404.html';

  // lang + charset + viewport
  if (!/<html lang="en-GB">/.test(html)) fail(`${rel}: missing lang="en-GB"`);
  if (!/<meta charset="utf-8">/i.test(html)) fail(`${rel}: missing charset`);
  if (!/<meta name="viewport"/.test(html)) fail(`${rel}: missing viewport`);

  // title/description/canonical
  const title = (html.match(/<title>([\s\S]*?)<\/title>/) || [])[1];
  if (!title) fail(`${rel}: missing <title>`);
  else {
    const t = decode(title);
    if (t.length < 15 || t.length > 75) warnings.push(`${rel}: title length ${t.length}: ${t}`);
    if (titles.has(t)) fail(`${rel}: duplicate title with ${titles.get(t)}: ${t}`);
    titles.set(t, rel);
  }
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1];
  if (!desc) fail(`${rel}: missing meta description`);
  else {
    const d = decode(desc);
    if (d.length < 70 || d.length > 185) warnings.push(`${rel}: description length ${d.length}`);
    if (descriptions.has(d)) fail(`${rel}: duplicate meta description with ${descriptions.get(d)}`);
    descriptions.set(d, rel);
  }
  const canonical = (html.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
  if (!canonical) fail(`${rel}: missing canonical`);
  else if (!canonical.startsWith('https://')) fail(`${rel}: canonical is not https`);
  if (is404) {
    if (!/<meta name="robots" content="noindex/.test(html)) fail(`${rel}: 404 page must be noindex`);
  } else {
    if (!canonical.endsWith(rel === 'index.html' ? '/' : '/' + rel.replace(/index\.html$/, ''))) {
      fail(`${rel}: canonical mismatch: ${canonical}`);
    }
  }

  // exactly one h1, non-empty
  const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)];
  if (h1s.length !== 1) fail(`${rel}: expected 1 h1, found ${h1s.length}`);
  else if (!h1s[0][1].replace(/<[^>]+>/g, '').trim()) fail(`${rel}: empty h1`);

  // JSON-LD parse
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      JSON.parse(m[1]);
    } catch (e) {
      fail(`${rel}: invalid JSON-LD: ${e.message}`);
    }
  }

  // images/assets referenced exist
  for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const url = decode(m[1]);
    if (url.startsWith('#') || url.startsWith('mailto:') || url.startsWith('tel:')) continue;
    if (/^https?:\/\//i.test(url)) {
      if (/^http:\/\//i.test(url)) fail(`${rel}: insecure external link ${url}`);
      continue;
    }
    let target;
    if (url.startsWith('/')) {
      if (!url.startsWith(base)) {
        fail(`${rel}: root-relative link outside base path ${base}: ${url}`);
        continue;
      }
      target = url.slice(base.length);
    } else {
      // resolve relative to page directory (treat rel as its URL path)
      const pageDir = rel === 'index.html' ? '' : rel.replace(/index\.html$/, '');
      target = path.posix.normalize('/' + pageDir + url).slice(1);
    }
    const clean = target.split('#')[0].split('?')[0];
    if (clean === '') continue; // page itself/dir
    let candidate = clean;
    if (clean.endsWith('/')) candidate = clean + 'index.html';
    if (!relFiles.has(candidate)) {
      // asset or extensionless file
      if (!relFiles.has(clean) && !relFiles.has(clean + '/index.html')) {
        fail(`${rel}: broken internal link ${url} -> ${candidate}`);
      }
    }
    internalLinksChecked++;
  }

  // Market/currency guards: no stale US data, no dollar signs in visible currency context
  if (/\bEIA\b|diesel-prices|per gallon|USD|\$[0-9]/.test(html)) {
    const m = html.match(/\bEIA\b|diesel-prices|per gallon|\$[0-9]/);
    fail(`${rel}: stale US/USD content found: ${m[0]}`);
  }
  // UK signals
  if (!/£|GBP/.test(html)) warnings.push(`${rel}: no £ or GBP found`);
}

// sitemap entries resolve to files
const sitemap = fs.readFileSync(path.join(DIST, 'sitemap.xml'), 'utf8');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (locs.length !== htmlFiles.length - 1) fail(`sitemap has ${locs.length} entries but there are ${htmlFiles.length - 1} indexable pages`);
for (const loc of locs) {
  const u = new URL(loc);
  const p = u.pathname.replace(/^\/rigmile\//, '');
  const candidate = p === '' ? 'index.html' : p.replace(/\/$/, '') + '/index.html';
  if (!relFiles.has(candidate)) fail(`sitemap URL has no file: ${loc}`);
}

// robots.txt sitemap
const robots = fs.readFileSync(path.join(DIST, 'robots.txt'), 'utf8');
if (!robots.includes(`Sitemap: ${info.siteUrl}/sitemap.xml`)) fail('robots.txt missing sitemap URL');

// Data snapshot consistency
const fuel = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'uk-fuel-prices.json'), 'utf8'));
if (info.fuelLatestDate !== fuel.latestDate) fail('build-info fuel date does not match data snapshot');
if (fuel.latest.dieselPpl !== fuel.history[fuel.history.length - 1][1]) fail('latest diesel does not match last history row');
if (!fuel.csvUrl || !fuel.sourcePage.includes('gov.uk')) fail('fuel snapshot missing GOV.UK source URL');

console.log(`Verified ${htmlFiles.length} HTML pages, ${internalLinksChecked} internal links, ${locs.length} sitemap URLs.`);
if (warnings.length) {
  console.log(`\nWarnings (${warnings.length}):`);
  for (const w of warnings) console.log('  - ' + w);
}
if (errors.length) {
  console.error(`\nFAILED with ${errors.length} error(s):`);
  for (const e of errors.slice(0, 60)) console.error('  - ' + e);
  process.exit(1);
}
console.log('All checks passed.');
