# RigMile UK

Free UK cost-per-mile calculators for HGV owner-drivers, van couriers and sole traders.

- **Market:** United Kingdom
- **Currency:** GBP (£) — fuel in pence per litre (ppl), economy in UK MPG (imperial gallon = 4.54609 L), distances in miles
- **Timezone / locale:** Europe/London, `en-GB`
- **Live site:** https://cpyatescy-cmd.github.io/rigmile/
- **Hosting:** GitHub Pages (free) — static HTML, no backend, no database, no accounts

## Pages (12)

| Page | URL | Purpose |
| --- | --- | --- |
| HGV cost per mile calculator | `/` | Fixed + variable + fuel costs → all-in CPM, break-even and minimum rate per loaded mile. Presets: artic HGV, 18t rigid, van courier. |
| Break-even rate calculator | `/break-even-rate-calculator/` | Trip-level break-even and minimum rate with deadhead, factoring and profit target. |
| Load profit calculator | `/load-profit-calculator/` | Net profit, margin and break-even on an offered load (rate/mile or fixed price). |
| Fuel cost per mile | `/fuel-cost-per-mile-calculator/` | Pence per litre + UK MPG → £/mile, £/100 mi, litres needed. |
| Van courier calculator | `/van-courier-cost-per-mile-calculator/` | Self-employed courier / delivery driver cost per mile in GBP. |
| Factoring fee calculator | `/factoring-fee-calculator/` | Fee, advance, reserve, net proceeds and annualised cost of invoice finance. |
| HMRC mileage allowance | `/hmrc-mileage-allowance-calculator/` | Simplified-expenses deduction: 45p first 10,000 miles, 25p after (tax year 2026/27). |
| UK diesel price tracker | `/uk-diesel-price/` | Weekly DESNZ pump prices, 2-year chart, duty/VAT split, fuel cost tables, recent weeks. |
| Methodology | `/methodology/` | Every formula, data source, limitation and monetization note. |
| About, Privacy, 404 | `/about/`, `/privacy/`, `/404.html` | Trust pages and not-found page. |

## How it works

- `src/calc.mjs` — pure calculation engine (no DOM, no dependencies). Shared by the static build and the browser.
- `src/ui.mjs` — calculator forms and results markup; outputs are pre-rendered server-side so pages are useful without JavaScript.
- `src/pages.mjs` — unique content, FAQs, worked examples, JSON-LD for every page.
- `src/layout.mjs` — HTML shell, SEO tags, header/footer, ad and partner slots.
- `src/build.mjs` — deterministic static site generator → `dist/` (HTML, CSS, JS, `sitemap.xml`, `robots.txt`, `build-info.json`).
- `src/assets/app.js` — progressive enhancement: reads/writes inputs, recomputes with `calc.mjs`, persists to `localStorage`, supports shareable query-string links. No network calls, no cookies, no analytics by default.
- `scripts/fetch-uk-fuel.mjs` — fetches the GOV.UK Content API for the **Weekly road fuel prices** release, picks the current CSV attachment, parses 2018→present weekly diesel/petrol/duty/VAT values, validates them, and writes `data/uk-fuel-prices.json`.
- `scripts/verify-dist.mjs` — post-build checks: titles/meta/canonical/h1, JSON-LD parses, internal links resolve, sitemap matches files, no stale US-market/USD content, GBP/UK signals present.
- `tests/calc.test.mjs` — 12 unit tests with hand-calculated fixtures (`node --test`).

## Data source (UK)

Department for Energy Security and Net Zero (DESNZ), **Weekly road fuel prices**, published on GOV.UK:
https://www.gov.uk/government/statistics/weekly-road-fuel-prices

Licensed under the **Open Government Licence v3.0**. The site credits DESNZ and the OGL on every page that uses the data. No API key, no scraping behind logins, no paid service.

Weekly automation: `.github/workflows/update-fuel-data.yml` runs every Tuesday at 11:00 UTC, refreshes `data/uk-fuel-prices.json`, runs tests and build verification, commits the snapshot and lets `deploy.yml` redeploy. If the download or validation fails, the workflow fails and the existing live data stays untouched.

## Commands

```powershell
npm test            # unit tests (12)
npm run fetch:data  # refresh data/uk-fuel-prices.json from GOV.UK
npm run build       # build static site into dist/
npm run verify      # test + build + verify-dist
npm run preview     # local preview at http://localhost:4173/rigmile/
```

Requires Node.js 18+ (CI uses Node 22). No third-party npm dependencies.

## Deployment

`deploy.yml` runs tests, builds, verifies and publishes `dist/` to the `gh-pages` branch on every push to `main`. GitHub Pages serves `gh-pages` at `/rigmile/` (project site base path is read from `siteUrl` in `site.config.json`; override with `--base` if needed).

## Monetization hooks (ready, not yet active)

No paid accounts exist yet and no revenue has been earned. The hooks below are wired but disabled so nothing fake or misleading is shown to visitors:

- **Display ads:** set `adsenseClient` (e.g. `ca-pub-...`) in `site.config.json`. AdSense script and responsive `<ins class="adsbygoogle">` slots render automatically on calculator and content pages. Requires an approved AdSense account and UK-compliant consent handling before enabling.
- **Affiliate / partner links:** edit `data/partners.json` (`enabled: true`, real `https://` URLs). Links render with `rel="sponsored nofollow noopener"` in dedicated sections. Suggested UK categories: fuel cards, freight factoring, courier/HGV insurance, tachograph/ELD software. Only enable offers you have verified and are approved for.
- **Analytics (optional):** `site.config.json` → `analytics.provider` (`plausible` or `ga4`) and `siteId`. Off by default; update the privacy notice before enabling.

## Editorial & compliance notes

- Estimates only — every page carries a disclaimer; not financial, tax or legal advice.
- Example presets are explicitly labelled as illustrative placeholders, not industry benchmarks.
- HMRC mileage rates are stored in `src/calc.mjs` (`HMRC_MILEAGE`) and should be checked each UK tax year.
- All figures are GBP (£); UK dates and `Europe/London` timestamps. Do not introduce `$`, US gallons or US-market data.
