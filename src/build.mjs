#!/usr/bin/env node
// Static site build for RigMile UK. Zero dependencies.
// Usage: node src/build.mjs [--base /rigmile/] [--out dist]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderPage, fmtDate, fmtDateTimeUk } from './layout.mjs';
import { buildPages } from './pages.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const argVal = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};

const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));
const fuel = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'uk-fuel-prices.json'), 'utf8'));
const partnersPath = path.join(ROOT, site.partnersFile || 'data/partners.json');
const partners = fs.existsSync(partnersPath) ? JSON.parse(fs.readFileSync(partnersPath, 'utf8')) : { slots: [] };

const siteUrl = new URL(site.siteUrl);
let base = argVal('--base');
if (!base) {
  base = siteUrl.pathname.endsWith('/') ? siteUrl.pathname : siteUrl.pathname + '/';
  if (base === '//') base = '/';
}
if (!base.startsWith('/')) base = '/' + base;
if (!base.endsWith('/')) base += '/';

const outDir = path.resolve(ROOT, argVal('--out') || 'dist');

// Sanity checks on data before doing anything.
if (!fuel.latest || !Number.isFinite(fuel.latest.dieselPpl) || !Array.isArray(fuel.history) || fuel.history.length < 100) {
  console.error('data/uk-fuel-prices.json looks invalid. Run `npm run fetch:data` first.');
  process.exit(1);
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(path.join(outDir, 'assets'), { recursive: true });

// Copy static assets.
const assetDir = path.join(__dirname, 'assets');
for (const file of ['styles.css', 'app.js', 'favicon.svg', 'og.svg']) {
  fs.copyFileSync(path.join(assetDir, file), path.join(outDir, 'assets', file));
}
fs.copyFileSync(path.join(__dirname, 'calc.mjs'), path.join(outDir, 'assets', 'calc.mjs'));

const ctx = { site, base, fuel, partners };
const pages = buildPages(ctx);
const written = [];

for (const page of pages) {
  const html = renderPage({ site, base, page, partners, ads: true, fuelData: fuel });
  let rel;
  if (page.path === '404') rel = '404.html';
  else if (page.path === '') rel = 'index.html';
  else rel = path.join(page.path, 'index.html');
  const target = path.join(outDir, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, html, 'utf8');
  written.push({ page, rel, bytes: Buffer.byteLength(html, 'utf8') });
}

// sitemap.xml
const canonicalFor = (page) =>
  page.canonicalOverride || `${site.siteUrl}/${page.path ? page.path + '/' : ''}`.replace(/([^:]\/)\/+/g, '$1');
const sitemapPages = written.filter((w) => w.page.path !== '404' && !w.page.noindex);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapPages
  .map(
    (w) =>
      `  <url>\n    <loc>${canonicalFor(w.page)}</loc>\n    <lastmod>${fuel.latestDate}</lastmod>\n    <changefreq>${w.page.path === '' || w.page.path === 'uk-diesel-price' ? 'weekly' : 'monthly'}</changefreq>\n    <priority>${w.page.path === '' ? '1.0' : w.page.path === 'uk-diesel-price' ? '0.8' : '0.7'}</priority>\n  </url>`
  )
  .join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(outDir, 'sitemap.xml'), sitemap, 'utf8');

// robots.txt
fs.writeFileSync(
  path.join(outDir, 'robots.txt'),
  `User-agent: *\nAllow: /\n\nSitemap: ${site.siteUrl}/sitemap.xml\n`,
  'utf8'
);

// CNAME (only when a custom domain is configured)
if (site.customDomain) {
  fs.writeFileSync(path.join(outDir, 'CNAME'), site.customDomain.trim() + '\n', 'utf8');
}

// Build metadata (useful for the dashboard and operational checks)
const builtAt = new Date().toISOString();
const buildInfo = {
  site: site.name,
  siteUrl: site.siteUrl,
  basePath: base,
  builtAt,
  builtAtUk: fmtDateTimeUk(builtAt),
  currency: 'GBP',
  locale: 'en-GB',
  timezone: 'Europe/London',
  fuelDataSource: fuel.source,
  fuelLatestDate: fuel.latestDate,
  fuelLatestDieselPpl: fuel.latest.dieselPpl,
  fuelFetchedAt: fuel.fetchedAt,
  pageCount: written.length,
  pages: written.map((w) => ({ path: w.page.path, file: w.rel.replace(/\\/g, '/'), canonical: canonicalFor(w.page), bytes: w.bytes })),
  monetization: {
    adsenseConfigured: !!site.adsenseClient,
    analyticsConfigured: !!(site.analytics && site.analytics.provider && site.analytics.siteId),
    activePartnerSlots: (partners.slots || []).filter((s) => s.enabled && (s.items || []).some((i) => i.url)).length,
  },
};
fs.writeFileSync(path.join(outDir, 'build-info.json'), JSON.stringify(buildInfo, null, 2) + '\n', 'utf8');

// Simple HTML sitemap for crawlers/users who prefer a list (not linked in nav; optional)
const totalKb = written.reduce((s, w) => s + w.bytes, 0) / 1024;
console.log(`Built ${written.length} pages into ${path.relative(ROOT, outDir)} (${totalKb.toFixed(1)} KB HTML)`);
console.log(`Base path: ${base} · Canonical host: ${site.siteUrl}`);
console.log(`UK fuel week: ${fmtDate(fuel.latestDate)} · Diesel ${fuel.latest.dieselPpl.toFixed(2)}p/l · fetched ${fmtDateTimeUk(fuel.fetchedAt)}`);
console.log(`Monetization: ads=${buildInfo.monetization.adsenseConfigured ? 'on' : 'off'} analytics=${buildInfo.monetization.analyticsConfigured ? 'on' : 'off'} partnerSlots=${buildInfo.monetization.activePartnerSlots}`);
