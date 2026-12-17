// HTML layout, SEO tags and shared render helpers for RigMile UK.
// Currency: GBP (£). Dates on the site are UK dates; human timestamps use Europe/London.

export const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const money = (n, digits = 2) => {
  if (!Number.isFinite(Number(n))) return '—';
  const v = Number(n);
  const sign = v < 0 ? '-' : '';
  return `${sign}£${Math.abs(v).toLocaleString('en-GB', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
};

export const intNum = (n) => {
  if (!Number.isFinite(Number(n))) return '—';
  return Math.round(Number(n)).toLocaleString('en-GB');
};

export const ppl = (n, digits = 2) => {
  if (!Number.isFinite(Number(n))) return '—';
  const v = Number(n);
  return `${v > 0 && digits < 0 ? '+' : ''}${v.toFixed(Math.abs(digits))}${String(n).includes('%') ? '' : 'p'}`;
};

export const pct = (n, digits = 1) => {
  if (!Number.isFinite(Number(n))) return '—';
  const v = Number(n);
  return `${v.toFixed(digits)}%`;
};

export const signed = (n, digits = 2, unit = '') => {
  if (!Number.isFinite(Number(n))) return '—';
  const v = Number(n);
  return `${v > 0 ? '+' : v < 0 ? '-' : ''}${Math.abs(v).toFixed(digits)}${unit}`;
};

// UK date formatting (dates in the data are week-ending Mondays, YYYY-MM-DD).
export const fmtDate = (iso, { month = 'long' } = {}) => {
  if (!iso) return '—';
  const d = new Date(String(iso).slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return esc(iso);
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', year: 'numeric', month, day: 'numeric' }).format(d);
};

export const fmtDateTimeUk = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return esc(iso);
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZoneName: 'short',
  }).format(d);
};

export const jsonLd = (obj) =>
  `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

/* ---------- monetization slots ---------- */

export function adSlotHtml(site, placement) {
  if (!site.adsenseClient) {
    // No ad client configured yet. Nothing is rendered for visitors while unset;
    // an operator can enable slots from site.config.json without editing templates.
    return `<!-- ad-slot:${esc(placement)} (disabled: set adsenseClient in site.config.json) -->`;
  }
  return `<div class="ad-slot" data-ad-placement="${esc(placement)}">
  <ins class="adsbygoogle" style="display:block" data-ad-client="${esc(site.adsenseClient)}" data-ad-format="auto" data-full-width-responsive="true"></ins>
  <script>(adsbygoogle = window.adsbygoogle || []).push({});</script>
</div>`;
}

export function partnerSectionHtml(partners) {
  const slots = (partners && partners.slots) || [];
  const blocks = [];
  for (const slot of slots) {
    if (!slot.enabled) continue;
    const items = (slot.items || []).filter((it) => /^https:\/\//i.test(String(it.url || '')));
    if (!items.length) continue;
    blocks.push(`<section class="partner-section" aria-labelledby="partner-${esc(slot.id)}">
  <h2 id="partner-${esc(slot.id)}" style="margin-top:0;font-size:1.15rem">${esc(slot.title)}</h2>
  <p style="color:var(--muted);font-size:0.92rem">${esc(slot.description || '')}</p>
  <div class="partner-grid">
    ${items
      .map(
        (it) =>
          `<a class="partner" href="${esc(it.url)}" target="_blank" rel="sponsored nofollow noopener">${esc(it.name)}<small>${esc(it.note || 'Partner link')}</small></a>`
      )
      .join('\n    ')}
  </div>
</section>`);
  }
  return blocks.join('\n');
}

/* ---------- shared nav/footer ---------- */

export const NAV_ITEMS = [
  { key: 'cpm', href: '', label: 'Cost per Mile' },
  { key: 'loadprofit', href: 'load-profit-calculator/', label: 'Load Profit' },
  { key: 'fuel', href: 'fuel-cost-per-mile-calculator/', label: 'Fuel Cost' },
  { key: 'factoring', href: 'factoring-fee-calculator/', label: 'Factoring' },
  { key: 'van', href: 'van-courier-cost-per-mile-calculator/', label: 'Van Courier' },
  { key: 'mileage', href: 'hmrc-mileage-allowance-calculator/', label: 'Mileage' },
  { key: 'diesel', href: 'uk-diesel-price/', label: 'Diesel Price' },
  { key: 'methodology', href: 'methodology/', label: 'Methodology' },
];

export function headerHtml(site, base, activeKey) {
  const links = NAV_ITEMS.map(
    (n) =>
      `<a href="${base}${n.href}"${n.key === activeKey ? ' aria-current="page"' : ''}>${esc(n.label)}</a>`
  ).join('\n      ');
  return `<a class="skip-link" href="#main">Skip to content</a>
<header class="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="${base}" aria-label="${esc(site.name)} home">
      <span class="brand-mark" aria-hidden="true">R</span>
      <span>${esc(site.name)}<small>UK · GBP (£)</small></span>
    </a>
    <nav class="nav" aria-label="Primary">
      ${links}
    </nav>
  </div>
</header>`;
}

export function breadcrumbsHtml(base, crumbs) {
  if (!crumbs || !crumbs.length) return '';
  const items = crumbs
    .map((c, i) => {
      if (i === crumbs.length - 1 || !c.href) return `<li aria-current="page">${esc(c.label)}</li>`;
      return `<li><a href="${base}${c.href}">${esc(c.label)}</a></li>`;
    })
    .join('');
  return `<nav class="breadcrumbs wrap" aria-label="Breadcrumb"><ol>${items}</ol></nav>`;
}

export function footerHtml(site, base, fuelData) {
  const latest = fuelData.latest;
  return `<footer class="site-footer">
  <div class="wrap">
    <div class="footer-grid">
      <div>
        <a class="brand" href="${base}" style="margin-bottom:10px">
          <span class="brand-mark" aria-hidden="true">R</span>
          <span>${esc(site.name)}<small>UK · GBP (£)</small></span>
        </a>
        <p>Free calculators for UK HGV owner-drivers, van couriers and sole traders. No signup, no accounts — your numbers stay in your browser. Prices in GBP (£).</p>
        <p style="font-size:0.82rem">Latest UK diesel: <strong>${esc(latest.dieselPpl.toFixed(2))}p/litre</strong> (week ending ${esc(fmtDate(fuelData.latestDate))}).</p>
      </div>
      <div>
        <h3>Calculators</h3>
        <ul>
          <li><a href="${base}">HGV cost per mile calculator</a></li>
          <li><a href="${base}break-even-rate-calculator/">Break-even rate calculator</a></li>
          <li><a href="${base}load-profit-calculator/">Load profit calculator</a></li>
          <li><a href="${base}fuel-cost-per-mile-calculator/">Fuel cost per mile</a></li>
          <li><a href="${base}van-courier-cost-per-mile-calculator/">Van courier calculator</a></li>
          <li><a href="${base}factoring-fee-calculator/">Factoring fee calculator</a></li>
          <li><a href="${base}hmrc-mileage-allowance-calculator/">HMRC mileage allowance</a></li>
        </ul>
      </div>
      <div>
        <h3>UK fuel data</h3>
        <ul>
          <li><a href="${base}uk-diesel-price/">UK diesel price history</a></li>
          <li><a href="${base}uk-diesel-price/#fuel-cost-table">Fuel cost per mile at today’s price</a></li>
          <li><a href="${base}methodology/#data-sources">Data sources</a></li>
        </ul>
      </div>
      <div>
        <h3>Site</h3>
        <ul>
          <li><a href="${base}methodology/">Methodology &amp; formulas</a></li>
          <li><a href="${base}about/">About</a></li>
          <li><a href="${base}privacy/">Privacy</a></li>
        </ul>
      </div>
    </div>
    <div class="footer-legal">
      <p><strong>Estimates only — not financial, tax or legal advice.</strong> Results depend entirely on the numbers you enter. Default values and presets are illustrative examples, not industry benchmarks. Verify costs against your own records and speak to a qualified accountant before making business decisions.</p>
      <p>Fuel price data: Department for Energy Security and Net Zero (DESNZ), <em>Weekly road fuel prices</em>, published on GOV.UK. Contains public sector information licensed under the Open Government Licence v3.0. Latest week on this build: ${esc(
        fmtDate(fuelData.latestDate)
      )}. RigMile UK is independent and not affiliated with DESNZ, GOV.UK, HMRC or any carrier, broker or factor.</p>
      <p>&copy; ${new Date().getUTCFullYear()} ${esc(site.name)}. Built as a static site — no login, no paywall. Prices in GBP (£), UK time.</p>
    </div>
  </div>
</footer>`;
}

/* ---------- page shell ---------- */

export function renderPage({ site, base, page, partners, ads = true, fuelData }) {
  const canonical =
    page.canonicalOverride || `${site.siteUrl}/${page.path ? page.path + '/' : ''}`.replace(/([^:]\/)\/+/g, '$1');
  const noindex = page.noindex === true;
  const titleFull = page.titleFull || `${page.title} | ${site.name}`;
  const desc = page.description || site.defaultDescription;

  const ld = [];
  if (page.jsonLd) ld.push(...page.jsonLd);
  if (!noindex && page.path !== undefined) {
    const crumbs = [{ name: 'Home', url: `${site.siteUrl}/` }];
    if (page.path) {
      if (page.breadcrumbs) {
        for (const c of page.breadcrumbs) {
          if (c.href) crumbs.push({ name: c.label, url: `${site.siteUrl}/${c.href}` });
        }
      }
      crumbs.push({ name: page.breadcrumbLabel || page.h1 || page.title, url: canonical });
    }
    ld.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((c, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: c.name,
        item: c.url,
      })),
    });
  }

  const analytics = site.analytics || {};
  let analyticsHtml = '';
  if (analytics.provider === 'plausible' && analytics.siteId) {
    analyticsHtml = `<script defer data-domain="${esc(analytics.siteId)}" src="https://plausible.io/js/script.js"></script>`;
  } else if (analytics.provider === 'ga4' && analytics.siteId) {
    analyticsHtml = `<script async src="https://www.googletagmanager.com/gtag/js?id=${esc(analytics.siteId)}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config',${JSON.stringify(
      analytics.siteId
    )});</script>`;
  }
  const adsenseHead = site.adsenseClient
    ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${esc(
        site.adsenseClient
      )}" crossorigin="anonymous"></script>`
    : '';
  const ogImage = `${site.siteUrl}/assets/og.svg`;
  const eiaLatest = {
    dieselPpl: fuelData.latest.dieselPpl,
    petrolPpl: fuelData.latest.petrolPpl,
    latestDate: fuelData.latestDate,
    source: 'DESNZ Weekly road fuel prices (GOV.UK)',
  };

  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titleFull)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(canonical)}">
${noindex ? '<meta name="robots" content="noindex, follow">' : '<meta name="robots" content="index, follow, max-image-preview:large">'}
<meta name="theme-color" content="#0a111d">
<meta property="og:type" content="website">
<meta property="og:locale" content="en_GB">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:title" content="${esc(titleFull)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(ogImage)}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(titleFull)}">
<meta name="twitter:description" content="${esc(desc)}">
<link rel="icon" href="${base}assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${base}assets/styles.css">
${adsenseHead}
${analyticsHtml}
${ld.map(jsonLd).join('\n')}
</head>
<body>
${headerHtml(site, base, page.navKey)}
${page.breadcrumbHtml || ''}
<main id="main">
${page.bodyHtml}
${ads && !page.noAds ? adSlotHtml(site, page.adPlacement || 'footer') : ''}
${ads && !page.noAds ? partnerSectionHtml(partners) : ''}
</main>
${footerHtml(site, base, fuelData)}
<script type="application/json" id="uk-fuel-latest">${JSON.stringify(eiaLatest)}</script>
<script type="module" src="${base}assets/app.js"></script>
</body>
</html>
`;
}
