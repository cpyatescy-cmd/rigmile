// Content and page definitions for RigMile UK. All monetary values are GBP (£).
// Diesel prices are pence per litre from the DESNZ Weekly road fuel prices CSV.

import { esc, money, intNum, fmtDate, pct, signed, jsonLd } from './layout.mjs';
import {
  DEFAULT_CPM,
  PRESETS,
  HMRC_MILEAGE,
  fuelCostPerMile,
  computeCpm,
  computeBreakEven,
  computeLoadProfit,
  computeFuel,
  computeFactoring,
  computeMileageAllowance,
} from './calc.mjs';
import * as ui from './ui.mjs';

const presetWithDiesel = (name, dieselPpl) => ({
  ...PRESETS[name],
  fixed: { ...PRESETS[name].fixed },
  dieselPpl,
});

function trailCrumbs(base, trail) {
  const items = [{ label: 'Home', href: '' }, ...trail];
  const html = `<nav class="breadcrumbs wrap" aria-label="Breadcrumb"><ol>${items
    .map((c, i) =>
      i === items.length - 1
        ? `<li aria-current="page">${esc(c.label)}</li>`
        : `<li><a href="${base}${c.href || ''}">${esc(c.label)}</a></li>`
    )
    .join('')}</ol></nav>`;
  const ldCrumbs = trail.slice(0, -1).map((c) => ({ label: c.label, href: c.href || '' }));
  return { breadcrumbHtml: html, breadcrumbs: ldCrumbs };
}

function costTable(r) {
  const rows = ['fixed', 'fuel', 'maintenance', 'tires', 'driverPay', 'other', 'tolls']
    .map(
      (key) =>
        `<tr><td>${esc(r.breakdown[key].label)}</td><td class="num">${money(r.breakdown[key].perMile, 3)}</td><td class="num">${money(
          r.breakdown[key].monthly
        )}</td></tr>`
    )
    .join('\n');
  return `<div class="table-wrap">
  <table>
    <thead><tr><th>Cost bucket</th><th class="num">£ per mile</th><th class="num">£ per month</th></tr></thead>
    <tbody>${rows}</tbody>
    <tfoot><tr><td>All-in cost</td><td class="num">${money(r.allInCpm, 3)}</td><td class="num">${money(r.monthlyTotalCost)}</td></tr></tfoot>
  </table>
</div>`;
}

function deltaPills(fuel) {
  const wk = fuel.changeWeekPpl;
  const yr = fuel.changeYearPpl;
  const cls = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : 'flat');
  const arrow = (v) => (v > 0 ? '▲' : v < 0 ? '▼' : '■');
  return `<span class="delta ${cls(wk)}">${arrow(wk)} ${signed(wk, 2, 'p')} vs last week (${signed(fuel.changeWeekPct, 2, '%')})</span>
  <span class="delta ${cls(yr)}">${arrow(yr)} ${signed(yr, 2, 'p')} vs year ago (${signed(fuel.changeYearPct, 2, '%')})</span>`;
}

function fuelPriceTable(dieselPpl, mpgs = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10, 12, 20, 30, 34, 40]) {
  const rows = mpgs
    .map((m) => {
      const cpm = fuelCostPerMile(dieselPpl, m);
      const label = Number.isInteger(m) ? `${m}.0` : String(m);
      return `<tr><td>${label} MPG</td><td class="num">${money(cpm, 3)}</td><td class="num">${money(cpm * 100)}</td><td class="num">${money(cpm * 1000)}</td></tr>`;
    })
    .join('\n');
  return `<div class="table-wrap">
  <table>
    <thead><tr><th>Fuel economy (UK MPG)</th><th class="num">£ per mile</th><th class="num">£ per 100 miles</th><th class="num">£ per 1,000 miles</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
</div>`;
}

function toolCards(base, includeAll = true) {
  const cards = [
    {
      href: `${base}break-even-rate-calculator/`,
      tag: 'Rate check',
      title: 'Break-even rate calculator',
      desc: 'Turn your cost per mile into the minimum rate per loaded mile for a specific trip, including deadhead, factoring and margin.',
    },
    {
      href: `${base}load-profit-calculator/`,
      tag: 'Load board',
      title: 'Load profit calculator',
      desc: 'Paste in a rate and mileage to see net profit, margin and the break-even rate before you accept a load.',
    },
    {
      href: `${base}fuel-cost-per-mile-calculator/`,
      tag: 'Fuel',
      title: 'Fuel cost per mile calculator',
      desc: 'Convert pence per litre and UK MPG into fuel cost per mile, per 100 miles and per trip.',
    },
    {
      href: `${base}van-courier-cost-per-mile-calculator/`,
      tag: 'Van courier',
      title: 'Van courier cost per mile',
      desc: 'Self-employed courier and delivery driver calculator in GBP, with van finance, insurance, maintenance and fuel.',
    },
    {
      href: `${base}factoring-fee-calculator/`,
      tag: 'Cash flow',
      title: 'Factoring fee calculator',
      desc: 'See what invoice factoring really costs — the fee in pounds and the annualised cost of the advance.',
    },
    {
      href: `${base}hmrc-mileage-allowance-calculator/`,
      tag: 'Tax / HMRC',
      title: 'HMRC mileage allowance calculator',
      desc: 'Work out the 45p / 25p simplified-expenses deduction for business miles in a car or van.',
    },
    {
      href: `${base}uk-diesel-price/`,
      tag: 'UK data',
      title: 'UK diesel price tracker',
      desc: 'Latest average UK diesel and petrol pump prices from GOV.UK, the 2-year trend, duty and VAT split.',
    },
    {
      href: `${base}methodology/`,
      tag: 'Formulas',
      title: 'Methodology & data sources',
      desc: 'Every formula, assumption, preset and source used on RigMile UK, written out so you can audit it.',
    },
  ];
  return cards.slice(0, includeAll ? cards.length : 6).map(ui.toolCard).join('\n');
}

/* ====================================================================== */
/* HOME                                                                    */
/* ====================================================================== */

function homePage(ctx) {
  const { base, site, fuel } = ctx;
  const dieselPpl = fuel.latest.dieselPpl;
  const values = presetWithDiesel('hgv', dieselPpl);
  const r = computeCpm(values);
  const fuelCpm8 = fuelCostPerMile(dieselPpl, 8);
  const fuelCpm10 = fuelCostPerMile(dieselPpl, 10);
  const latestTxt = fmtDate(fuel.latestDate);

  const faq = [
    {
      q: 'How do I work out my cost per mile in the UK?',
      a: 'Add up every fixed monthly cost (finance, insurance, road tax, O-licence, tachograph, yard and overhead) and divide by the miles you run in a month. Then add your variable costs per mile: fuel, maintenance, tyres, your own pay, tolls and other running costs. Fuel cost per mile is (pence per litre ÷ 100) × 4.54609 ÷ UK MPG. Fixed plus variable gives your all-in cost per mile in pounds.',
    },
    {
      q: 'What is a good rate per mile for an HGV owner-driver in the UK?',
      a: 'There is no universal number — it depends on your finance payments, insurance, fuel economy, empty running and the margin you need. The only reliable answer is your own break-even rate per loaded mile. Start from your all-in cost per mile, divide by the share of miles that are loaded, then gross up for factoring fees and your profit target. RigMile UK does that calculation for you.',
    },
    {
      q: 'Should I include my own wages in cost per mile?',
      a: 'Yes. If your rate only covers the truck, you are working for free. Put a realistic hourly or per-mile wage into the “Your pay” field so every load you quote covers both the vehicle and you. The example preset uses £0.65 per mile as a placeholder — replace it with what you actually need to take home.',
    },
    {
      q: 'How does empty running (deadhead) change my break-even rate?',
      a: 'You pay costs on every mile but only invoice loaded miles. If 12% of your miles are empty, every loaded mile has to carry the cost of the empty ones: break-even per loaded mile = all-in cost per mile ÷ (1 − deadhead %). Higher deadhead means a higher rate per loaded mile for the same total work.',
    },
    {
      q: 'How is fuel cost per mile calculated with pence per litre and UK MPG?',
      a: 'UK MPG uses an imperial gallon of 4.54609 litres. Fuel cost per mile = (diesel price in pence ÷ 100) × 4.54609 ÷ MPG. At 184.74p per litre and 8 MPG, that is £1.05 per mile. Do not use US gallons (3.785 litres) — the numbers will be wrong by about 20%.',
    },
    {
      q: 'Does freight factoring change the rate I need to quote?',
      a: 'Yes. If a factor takes 3% of the invoice, only 97% of your revenue reaches you. To keep a 15% profit margin on top of your costs, your minimum rate per loaded mile is break-even ÷ (1 − 0.03 − 0.15). Check the fee in pounds and its annualised cost with our factoring calculator before you sign a contract.',
    },
  ];

  const bodyHtml = `<section class="hero">
  <div class="wrap hero-grid">
    <div>
      <p class="eyebrow">Free UK owner-driver calculators · Updated weekly</p>
      <h1>HGV cost per mile calculator (UK)</h1>
      <p class="lede">Work out what your lorry, van or courier business really costs to run in pounds per mile — then turn that into the minimum rate you should quote per loaded mile. Built for UK owner-drivers, with the latest GOV.UK diesel price built in.</p>
      <ul class="hero-points">
        <li>True cost per mile in GBP: finance, insurance, road tax, fuel, maintenance, tyres, your pay and tolls.</li>
        <li>Break-even and minimum rate per loaded mile, with deadhead, factoring fees and profit target included.</li>
        <li>UK diesel price prefilled from the latest weekly DESNZ release: <strong>${dieselPpl.toFixed(2)}p per litre</strong> (week ending ${esc(latestTxt)}).</li>
        <li>Free, no signup, mobile-friendly. Your numbers stay in your browser and are never uploaded.</li>
      </ul>
    </div>
    <aside class="hero-card" aria-label="Latest UK diesel price">
      <h2>Latest UK average diesel price</h2>
      <div class="stat-big">${dieselPpl.toFixed(2)}p <small>/ litre</small></div>
      <div style="margin-top:6px">${deltaPills(fuel)}</div>
      <div class="stat-sub" style="margin-top:10px">Week ending ${esc(latestTxt)} · DESNZ Weekly road fuel prices (GOV.UK). Petrol: ${fuel.latest.petrolPpl.toFixed(2)}p/l.</div>
      <div class="mini-grid">
        <div class="mini"><div class="k">At 8 UK MPG</div><div class="v">${money(fuelCpm8, 3)}/mi</div></div>
        <div class="mini"><div class="k">At 10 UK MPG</div><div class="v">${money(fuelCpm10, 3)}/mi</div></div>
        <div class="mini"><div class="k">52-week average</div><div class="v">${fuel.stats52.avgDieselPpl.toFixed(2)}p/l</div></div>
        <div class="mini"><div class="k">52-week range</div><div class="v">${fuel.stats52.minDieselPpl.toFixed(1)}–${fuel.stats52.maxDieselPpl.toFixed(1)}p</div></div>
      </div>
      <p style="margin:14px 0 0;font-size:0.9rem"><a href="${base}uk-diesel-price/">See the UK diesel price history and fuel cost tables →</a></p>
    </aside>
  </div>
</section>

<section class="wrap" id="calculator" style="padding-top:6px">
  <h2 style="margin-top:10px">Calculate your cost per mile and minimum rate</h2>
  <p style="color:var(--muted);max-width:72ch">Start from an example preset, then replace every figure with your own. Results update as you type. Diesel is in pence per litre and fuel economy in UK MPG.</p>
  ${ui.cpmFormHtml({
    values,
    presetDefault: 'hgv',
    presetButtons: ['hgv', 'rigid', 'van'],
    storageKey: 'rigmile.cpm.v1',
    diesel: fuel.latest,
  })}
</section>

<section class="wrap">
  <h2>Free calculators for UK drivers and owner-operators</h2>
  <div class="tool-grid">
    ${toolCards(base)}
  </div>
</section>

<section class="wrap prose">
  <h2>How to calculate cost per mile for your HGV</h2>
  <p>Cost per mile is your total monthly operating cost divided by the miles you run. The trick is to split costs that happen every month whether the wheels turn or not (fixed) from costs that rise with every mile (variable).</p>
  <div class="formula">Fixed cost per mile = total fixed monthly costs ÷ total miles per month
Fuel cost per mile = (diesel pence per litre ÷ 100) × 4.54609 ÷ UK MPG
Variable cost per mile = fuel + maintenance + tyres + your pay + other + (tolls ÷ miles)
All-in cost per mile = fixed cost per mile + variable cost per mile
Break-even per loaded mile = all-in cost per mile ÷ (1 − deadhead %)
Minimum rate per loaded mile = break-even ÷ (1 − factoring % − profit target %)</div>
  <p>Work through it in four steps:</p>
  <ol>
    <li><strong>List your fixed monthly costs.</strong> Finance or lease payments on the truck and trailer, insurance, road tax, O-licence and plates, tachograph analysis or telematics, yard or parking, accounting, CPC training and any dispatch or admin fees.</li>
    <li><strong>Add your running costs.</strong> Fuel from pence per litre and UK MPG, plus realistic maintenance and tyre reserves per mile, your own pay, any other variable costs and monthly tolls spread over your miles.</li>
    <li><strong>Divide by the miles you actually run.</strong> Use total miles including empty running. The more miles you spread fixed costs over, the lower your fixed cost per mile — but only if the work is really there.</li>
    <li><strong>Convert to a loaded-mile rate.</strong> Divide by the share of miles that are loaded, then gross up for factoring fees and the profit you want to keep.</li>
  </ol>

  <h2>Worked example: UK artic owner-driver at 7,500 miles a month</h2>
  <p>The numbers below come from the default example preset with diesel at <strong>${dieselPpl.toFixed(2)}p per litre</strong> and <strong>8 UK MPG</strong>. They are illustrative starting points, not industry benchmarks — replace them with your own figures.</p>
  ${costTable(r)}
  <p>At ${money(r.allInCpm, 3)} all-in cost per mile, running 7,500 miles a month costs about <strong>${money(r.monthlyTotalCost)}</strong>. With 12% empty running, 6,600 miles are loaded, so the break-even rate is <strong>${money(
    r.breakEvenPerLoadedMile,
    2
  )}</strong> per loaded mile. Add a 3% factoring fee and a 15% profit target and the minimum quote is <strong>${money(
    r.minRatePerLoadedMile,
    2
  )}</strong> per loaded mile — roughly <strong>${money(r.monthlyRevenueTarget, 0)}</strong> of revenue a month to leave <strong>${money(
    r.monthlyProfit,
    0
  )}</strong> profit after factoring.</p>
  <div class="callout"><strong>Remember:</strong> the example includes £1,850 a month for truck finance, £680 insurance, £0.65 per mile for your own pay and £120 of tolls. If your finance is lower because the truck is paid off, or your insurance is higher because you are a new operator, change the numbers — the answer is only as good as your inputs.</div>

  <h2>Why deadhead, factoring and profit belong in your rate</h2>
  <p>Quoting your all-in cost per mile is the fastest way to lose money. Three things sit between cost and cash:</p>
  <ul>
    <li><strong>Empty running.</strong> A load that pays £3.00 a mile over 300 loaded miles looks fine until you drive 60 miles empty to collect it. You paid costs on 360 miles but only invoiced 300.</li>
    <li><strong>Factoring fees.</strong> A 3% factor fee comes off the top of gross revenue after you have already paid the costs. On a £10,000 invoice that is £300 — an annualised cost of about 40% on a 30-day, 90% advance.</li>
    <li><strong>Profit.</strong> Profit is what replaces the truck, covers quiet weeks, pays your tax bill and pays you for the risk. Treat it as a cost of doing business and build it into every quote.</li>
  </ul>
  <p>Use the <a href="${base}break-even-rate-calculator/">break-even rate calculator</a> for a specific trip and the <a href="${base}load-profit-calculator/">load profit calculator</a> to check an offer from a broker or customer before you accept it.</p>

  <h2>What to include in each cost bucket</h2>
  <div class="two-col">
    <div class="card">
      <h3>Fixed monthly costs</h3>
      <ul>
        <li>Truck and trailer finance or lease payments</li>
        <li>Insurance (goods in transit, liability, vehicle)</li>
        <li>Road tax, O-licence fees and plates</li>
        <li>Tachograph analysis, telematics and software</li>
        <li>Yard, parking or operating base</li>
        <li>Accounting, CPC, dispatch and admin overhead</li>
      </ul>
    </div>
    <div class="card">
      <h3>Running costs per mile</h3>
      <ul>
        <li>Fuel: pence per litre × 4.54609 ÷ UK MPG</li>
        <li>Maintenance and repairs reserve</li>
        <li>Tyres reserve</li>
        <li>Your own pay or driver wage</li>
        <li>Tolls and crossings, spread over monthly miles</li>
        <li>Other variable costs: AdBlue, consumables, cleaning</li>
      </ul>
    </div>
  </div>

  <h2>UK diesel prices and your fuel cost</h2>
  <p>The UK average pump price for diesel was <strong>${dieselPpl.toFixed(2)}p per litre</strong> in the week ending ${esc(latestTxt)}, according to the latest DESNZ weekly release. Fuel is usually the largest single running cost for an HGV, so a few pence per litre matters: every 10p/litre change moves an 8 MPG truck by about 5.7p per mile. Our <a href="${base}uk-diesel-price/">UK diesel price tracker</a> shows the weekly history, the duty and VAT split, and a fuel cost per mile table at today’s price.</p>
  <p>For a self-employed courier or van driver, switch the preset to <strong>Self-employed van courier</strong> above or open the <a href="${base}van-courier-cost-per-mile-calculator/">van courier cost per mile calculator</a>. Sole traders and partnerships using their own car or van for business can also check the <a href="${base}hmrc-mileage-allowance-calculator/">HMRC mileage allowance calculator</a> (45p for the first 10,000 miles, 25p after).</p>
</section>

${ui.faqHtml(faq)}`;

  return {
    path: '',
    navKey: 'cpm',
    title: 'HGV Cost Per Mile Calculator UK — Free Owner-Driver Tool',
    titleFull: `HGV Cost Per Mile Calculator UK (GBP) | ${site.name}`,
    description:
      'Free UK trucking cost per mile calculator in GBP. Work out your HGV owner-driver cost per mile, break-even rate and minimum rate per loaded mile with live UK diesel prices.',
    h1: 'HGV cost per mile calculator (UK)',
    breadcrumbHtml: '',
    breadcrumbs: [],
    bodyHtml,
    jsonLd: [
      ui.webAppLd({
        name: 'RigMile UK — HGV Cost Per Mile Calculator',
        description:
          'Free UK cost per mile, break-even and minimum rate calculator for HGV owner-drivers, in GBP with pence-per-litre diesel and UK MPG.',
        url: `${site.siteUrl}/`,
      }),
      ui.faqLd(faq),
    ],
    adPlacement: 'home-after-calculator',
  };
}

/* ====================================================================== */
/* BREAK-EVEN RATE CALCULATOR                                              */
/* ====================================================================== */

function breakEvenPage(ctx) {
  const { base, site } = ctx;
  const defaults = { costPerMile: 2.63, loadedMiles: 300, deadheadMiles: 45, factoringPct: 3, profitTargetPct: 15 };
  const r = computeBreakEven(defaults);
  const sensitivity = [0, 10, 20, 30]
    .map((d) => {
      const be = defaults.costPerMile / (1 - d / 100);
      const min = be / (1 - 0.03 - 0.15);
      return `<tr><td>${d}%</td><td class="num">${money(be, 3)}</td><td class="num">${money(min, 2)}</td><td class="num">${money(min * 500, 0)}</td></tr>`;
    })
    .join('\n');

  const faq = [
    {
      q: 'What is a break-even rate per loaded mile?',
      a: 'It is the minimum rate you must charge for every loaded mile so that the whole trip — including empty miles, fuel, finance, maintenance and your own pay — costs you nothing. Any rate above it starts to produce a profit.',
    },
    {
      q: 'Why divide by loaded miles instead of total miles?',
      a: 'You pay running costs on every mile, including deadhead, but you only invoice the loaded miles. Dividing the total trip cost by loaded miles spreads the cost of the empty leg across the miles that actually earn money.',
    },
    {
      q: 'How do I add profit and factoring to my break-even rate?',
      a: 'Both come off gross revenue, so divide the break-even rate by (1 − factoring fee % − profit target %). For example, a £3.02 break-even rate with a 3% factoring fee and a 15% profit target becomes £3.02 ÷ 0.82 = £3.69 per loaded mile.',
    },
    {
      q: 'Does this calculator use UK gallons?',
      a: 'Yes. Fuel economy is in UK (imperial) MPG and diesel is entered in pence per litre. The engine converts with 4.54609 litres per imperial gallon. All costs and rates are in GBP (£).',
    },
  ];

  const tc = trailCrumbs(base, [{ label: 'Home', href: '' }, { label: 'Break-even rate calculator' }]);
  const bodyHtml = `<div class="wrap page-head">
  <p class="eyebrow">Rate check</p>
  <h1>Break-even rate calculator for UK haulage loads</h1>
  <p class="lede">Find the lowest rate per loaded mile you can accept for a specific trip without losing money — then add factoring fees and your profit target to get the number to quote.</p>
</div>
<section class="wrap">${ui.breakEvenFormHtml(ctx.fuel.latest)}</section>
<section class="wrap prose">
  <h2>What the break-even rate per loaded mile means</h2>
  <p>Every trip has two kinds of miles: the loaded miles you invoice and the empty (deadhead) miles you drive to collect or get home. Your truck spends money on both. Break-even per loaded mile divides the total cost of the trip — all miles, all costs — by the loaded miles only.</p>
  <div class="formula">Total miles = loaded miles + deadhead miles
Trip cost = your all-in cost per mile × total miles
Break-even per loaded mile = trip cost ÷ loaded miles
Minimum rate to quote = break-even ÷ (1 − factoring % − profit target %)</div>
  <p>The default example uses an all-in cost of ${money(defaults.costPerMile)} per mile, ${defaults.loadedMiles} loaded miles and ${defaults.deadheadMiles} empty miles. That is ${intNum(
    r.totalMiles
  )} miles at a total cost of ${money(r.totalCost)}, so you break even at <strong>${money(r.breakEvenPerLoadedMile)}</strong> per loaded mile. With a ${defaults.factoringPct}% factoring fee and a ${defaults.profitTargetPct}% profit target, the minimum quote is <strong>${money(
    r.minRatePerLoadedMile
  )}</strong> per loaded mile — <strong>${money(r.revenueTarget)}</strong> for the load, leaving <strong>${money(r.profitAtTarget)}</strong> profit after factoring.</p>

  <h2>How deadhead affects the rate you need (£2.63 cost per mile)</h2>
  <p>Assuming a ${money(defaults.costPerMile)} all-in cost per mile on a 500-loaded-mile trip, here is how empty running pushes up the rate you need to quote. Same truck, same costs — only the deadhead percentage changes.</p>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Deadhead %</th><th class="num">Break-even / loaded mile</th><th class="num">Min rate (3% factoring, 15% profit)</th><th class="num">Revenue for 500 loaded miles</th></tr></thead>
      <tbody>${sensitivity}</tbody>
    </table>
  </div>
  <p>Find your own cost per mile first with the <a href="${base}">HGV cost per mile calculator</a>, then come back here with that figure. If you are checking a specific offer, the <a href="${base}load-profit-calculator/">load profit calculator</a> shows the net profit in pounds after costs and factoring.</p>
  <div class="callout"><strong>Tip:</strong> when a broker quotes a rate “per loaded mile”, check the empty miles to collection and the return leg before you accept. A rate that looks strong on a short loaded leg can fall below break-even once deadhead is included.</div>
</section>
${ui.faqHtml(faq)}`;

  return {
    path: 'break-even-rate-calculator',
    navKey: 'loadprofit',
    title: 'Break-Even Rate Calculator for Trucking Loads (UK)',
    titleFull: `Break-Even Rate Calculator for Trucking Loads (UK) | ${site.name}`,
    description:
      'Free UK break-even rate calculator for haulage loads. Work out your break-even and minimum rate per loaded mile with empty running, factoring fees and profit target in GBP.',
    h1: 'Break-even rate calculator for UK haulage loads',
    breadcrumbHtml: tc.breadcrumbHtml,
    breadcrumbs: tc.breadcrumbs,
    breadcrumbLabel: 'Break-even rate calculator',
    bodyHtml,
    jsonLd: [
      ui.webAppLd({
        name: 'RigMile UK — Break-Even Rate Calculator',
        description: 'Break-even and minimum rate per loaded mile calculator for UK haulage loads, in GBP.',
        url: `${site.siteUrl}/break-even-rate-calculator/`,
      }),
      ui.faqLd(faq),
    ],
  };
}

/* ====================================================================== */
/* LOAD PROFIT CALCULATOR                                                  */
/* ====================================================================== */

function loadProfitPage(ctx) {
  const { base, site } = ctx;
  const defaults = {
    payMode: 'rate',
    ratePerLoadedMile: 3.25,
    totalPay: 975,
    loadedMiles: 300,
    deadheadMiles: 45,
    costPerMile: 2.63,
    factoringPct: 3,
  };
  const r = computeLoadProfit(defaults);
  const rates = [2.75, 3.0, 3.25, 3.5, 3.75, 4.0]
    .map((rate) => {
      const x = computeLoadProfit({ ...defaults, ratePerLoadedMile: rate });
      return `<tr><td>${money(rate)}</td><td class="num">${money(x.revenue)}</td><td class="num">${money(x.netProfit)}</td><td class="num">${money(x.profitPerLoadedMile)}</td><td class="num">${pct(
        x.marginPct
      )}</td></tr>`;
    })
    .join('\n');

  const faq = [
    {
      q: 'How do I calculate profit on a trucking load?',
      a: 'Multiply your all-in cost per mile by the total miles for the load, including deadhead. Subtract that cost and any factoring fee from the gross revenue. What is left is net profit. Divide net profit by loaded miles to see profit per loaded mile, and by revenue to see your margin.',
    },
    {
      q: 'Why does my profit look small on a good rate per mile?',
      a: 'Empty miles and factoring fees are the usual reasons. In the example on this page a £3.25 rate on 300 loaded miles becomes only a few pounds of profit once 45 deadhead miles, £2.63 per mile of costs and a 3% factoring fee are counted. Always check the load on total miles, not just the headline loaded-mile rate.',
    },
    {
      q: 'Can I enter a fixed price for the whole load?',
      a: 'Yes. Change “How is the load priced?” to “Fixed total pay for the load” and enter the total pounds offered. The calculator converts it to revenue and compares it with your cost on all miles.',
    },
    {
      q: 'Does the calculator include waiting time or extra stops?',
      a: 'Not automatically. If a load includes long waiting time, additional stops or unloading labour, add an allowance to your cost per mile or treat it as a separate cost before deciding. The calculator prices distance, fuel, deadhead and factoring.',
    },
  ];

  const tc = trailCrumbs(base, [{ label: 'Home', href: '' }, { label: 'Load profit calculator' }]);
  const bodyHtml = `<div class="wrap page-head">
  <p class="eyebrow">Load board check</p>
  <h1>Trucking load profit calculator (UK)</h1>
  <p class="lede">Check a load before you accept it. Enter the rate, loaded and empty miles, your cost per mile and any factoring fee to see net profit in pounds, margin and profit per loaded mile.</p>
</div>
<section class="wrap">${ui.loadProfitFormHtml()}</section>
<section class="wrap prose">
  <h2>How to check a load in 30 seconds</h2>
  <ol>
    <li>Enter the offered rate per loaded mile, or switch to a fixed total price for the load.</li>
    <li>Add the loaded miles and the empty miles to collection and from delivery.</li>
    <li>Enter your all-in cost per mile — press <strong>Use my saved cost per mile</strong> to pull it from the <a href="${base}">cost per mile calculator</a> on this device.</li>
    <li>Add your factoring fee if you factor invoices. The net profit figure turns red when a load loses money.</li>
  </ol>
  <div class="formula">Revenue = rate per loaded mile × loaded miles  (or fixed total pay)
Total miles = loaded miles + deadhead miles
Operating cost = your cost per mile × total miles
Net profit = revenue − operating cost − factoring fee
Break-even rate per loaded mile = operating cost ÷ (loaded miles × (1 − factoring %))</div>

  <h2>Worked example: is a £3.25 rate worth taking?</h2>
  <p>In the default example the load pays £3.25 per loaded mile over 300 loaded miles, with 45 empty miles, a cost of ${money(defaults.costPerMile)} per mile and a ${defaults.factoringPct}% factoring fee. Revenue is <strong>${money(
    r.revenue
  )}</strong>, operating cost on ${intNum(r.totalMiles)} miles is <strong>${money(r.totalCost)}</strong> and factoring takes <strong>${money(
    r.factoringFee
  )}</strong>. Net profit is <strong>${money(r.netProfit)}</strong> — a margin of ${pct(r.marginPct)} — and the break-even rate on this lane is <strong>${money(
    r.breakEvenRatePerLoadedMile
  )}</strong> per loaded mile.</p>
  <p>Same load, different rates:</p>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Rate / loaded mile</th><th class="num">Revenue</th><th class="num">Net profit</th><th class="num">Profit / loaded mile</th><th class="num">Margin</th></tr></thead>
      <tbody>
${rates}
      </tbody>
    </table>
  </div>
  <p>This is why a load can look healthy at £3.25 per loaded mile and still barely pay for itself after empty running and factoring. Know your numbers before you bid, and check the rate against your own <a href="${base}break-even-rate-calculator/">break-even rate</a>.</p>

  <h2>Red flags to price in before you accept</h2>
  <div class="two-col">
    <div class="card">
      <h3>Distance and time</h3>
      <ul>
        <li>Long empty runs to collection or back from delivery</li>
        <li>Multi-drop loads that add hours but not miles</li>
        <li>Congestion, London zones, ULEZ and tolls</li>
        <li>Tipping or waiting time that keeps the truck earning nothing</li>
      </ul>
    </div>
    <div class="card">
      <h3>Money and paperwork</h3>
      <ul>
        <li>60–90 day payment terms that force you to factor</li>
        <li>Factoring fees and minimum volume charges</li>
        <li>Fuel price swings — diesel is priced weekly and can move quickly</li>
        <li>Damage, demurrage or failed-collection penalties</li>
      </ul>
    </div>
  </div>
</section>
${ui.faqHtml(faq)}`;

  return {
    path: 'load-profit-calculator',
    navKey: 'loadprofit',
    title: 'Trucking Load Profit Calculator UK — Check a Rate Before You Bid',
    titleFull: `Trucking Load Profit Calculator UK (GBP) | ${site.name}`,
    description:
      'Free UK load profit calculator for owner-drivers and hauliers. Enter a rate, loaded and empty miles and cost per mile to see net profit, margin and break-even rate in GBP.',
    h1: 'Trucking load profit calculator (UK)',
    breadcrumbHtml: tc.breadcrumbHtml,
    breadcrumbs: tc.breadcrumbs,
    breadcrumbLabel: 'Load profit calculator',
    bodyHtml,
    jsonLd: [
      ui.webAppLd({
        name: 'RigMile UK — Load Profit Calculator',
        description: 'Check trucking load profit, margin and break-even rate in GBP before accepting a load.',
        url: `${site.siteUrl}/load-profit-calculator/`,
      }),
      ui.faqLd(faq),
    ],
  };
}

/* ====================================================================== */
/* FUEL COST PER MILE CALCULATOR                                           */
/* ====================================================================== */

function fuelPage(ctx) {
  const { base, site, fuel } = ctx;
  const dieselPpl = fuel.latest.dieselPpl;
  const latestTxt = fmtDate(fuel.latestDate);
  const faq = [
    {
      q: 'How do I convert pence per litre to cost per mile?',
      a: 'Multiply the pence-per-litre price by 4.54609 (litres in a UK gallon), divide by your UK MPG to get pence per mile, then divide by 100 to get pounds per mile. For example, 184.74p per litre at 8 MPG is (184.74 × 4.54609 ÷ 8) ÷ 100 = £1.050 per mile.',
    },
    {
      q: 'Should I use UK or US MPG?',
      a: 'Use UK (imperial) MPG for UK vehicles and fuel prices. One UK gallon is 4.54609 litres; a US gallon is about 3.785 litres. If you use a US MPG figure with UK pence-per-litre prices, your fuel cost will be overstated by roughly 20%.',
    },
    {
      q: 'What diesel price should I use in my cost per mile?',
      a: 'Use what you actually pay, including VAT if you cannot reclaim it. If you buy at the pump without a fuel card or discount, the UK average pump price from DESNZ is a reasonable starting point. If you are VAT registered and reclaim VAT, use your net price per litre instead.',
    },
    {
      q: 'Does fuel duty and VAT affect the diesel price?',
      a: 'Yes. The pump price includes a fixed rate of fuel duty per litre (52.95p in the latest release) plus VAT at 20% on the total. The UK diesel price tracker shows the latest estimated split of duty, VAT and the remaining product and retail costs.',
    },
  ];
  const tc = trailCrumbs(base, [{ label: 'Home', href: '' }, { label: 'Fuel cost per mile calculator' }]);
  const bodyHtml = `<div class="wrap page-head">
  <p class="eyebrow">Fuel</p>
  <h1>Fuel cost per mile calculator (UK) — diesel</h1>
  <p class="lede">Convert pence per litre and UK MPG into your real fuel cost per mile in pounds. The latest UK average diesel price (${dieselPpl.toFixed(2)}p per litre, week ending ${esc(
    latestTxt
  )}) is filled in for you.</p>
</div>
<section class="wrap">${ui.fuelFormHtml(fuel)}</section>
<section class="wrap prose">
  <h2>Fuel cost per mile formula</h2>
  <div class="formula">Fuel cost per mile (£) = (diesel pence per litre ÷ 100) × 4.54609 ÷ UK MPG
Fuel cost per 100 miles (£) = fuel cost per mile × 100</div>
  <p>The 4.54609 figure is the number of litres in a UK (imperial) gallon. A lorry that returns 8 UK MPG at ${dieselPpl.toFixed(
    2
  )}p per litre spends about <strong>${money(fuelCostPerMile(dieselPpl, 8))}</strong> per mile on diesel alone. A van at 34 UK MPG spends about <strong>${money(
    fuelCostPerMile(dieselPpl, 34)
  )}</strong> per mile.</p>

  <h2>Fuel cost per mile at the latest UK diesel price</h2>
  <p>Using the UK average pump price of ${dieselPpl.toFixed(2)}p per litre from the week ending ${esc(latestTxt)}:</p>
  ${fuelPriceTable(dieselPpl)}
  <p>These figures are fuel only. To see what your lorry or van costs in total — finance, insurance, maintenance, tyres, wages and tolls — use the <a href="${base}">HGV cost per mile calculator</a> or the <a href="${base}van-courier-cost-per-mile-calculator/">van courier calculator</a>. For weekly UK pump price history, see the <a href="${base}uk-diesel-price/">UK diesel price tracker</a>.</p>

  <h2>Ways to cut your fuel cost per mile</h2>
  <ul>
    <li><strong>Check your real MPG</strong> from fuel receipts and odometer readings over a month, not the dashboard display. A 1 MPG improvement on an 8 MPG truck cuts fuel cost per mile by more than 10%.</li>
    <li><strong>Compare fuel cards and pump prices</strong> on your regular routes. A few pence per litre is worth hundreds of pounds a year on high mileage.</li>
    <li><strong>Plan empty running.</strong> Deadhead miles are fuel you buy with no invoice attached. The <a href="${base}break-even-rate-calculator/">break-even calculator</a> shows the impact.</li>
    <li><strong>Reclaim VAT if you can.</strong> If you are VAT registered, your business bears the net price rather than the VAT-inclusive pump price.</li>
    <li><strong>Keep tyres correctly inflated</strong> and reduce idling. Both are free and show up in real MPG.</li>
  </ul>
  <div class="callout"><strong>VAT and duty:</strong> pump prices in the UK include fuel duty and 20% VAT. DESNZ publishes the average pump price and the duty rate each week. The example here uses the VAT-inclusive pump price; if you can reclaim VAT, enter your net price instead.</div>
</section>
${ui.faqHtml(faq)}`;

  return {
    path: 'fuel-cost-per-mile-calculator',
    navKey: 'fuel',
    title: 'Fuel Cost Per Mile Calculator UK — Pence Per Litre & MPG',
    titleFull: `Fuel Cost Per Mile Calculator UK (Diesel, GBP) | ${site.name}`,
    description:
      'Free UK fuel cost per mile calculator. Convert pence per litre and UK MPG into diesel cost per mile, per 100 miles and per trip in GBP, with the latest UK diesel price.',
    h1: 'Fuel cost per mile calculator (UK) — diesel',
    breadcrumbHtml: tc.breadcrumbHtml,
    breadcrumbs: tc.breadcrumbs,
    breadcrumbLabel: 'Fuel cost per mile calculator',
    bodyHtml,
    jsonLd: [
      ui.webAppLd({
        name: 'RigMile UK — Fuel Cost Per Mile Calculator',
        description: 'Convert UK diesel pence per litre and UK MPG into fuel cost per mile in GBP.',
        url: `${site.siteUrl}/fuel-cost-per-mile-calculator/`,
      }),
      ui.faqLd(faq),
    ],
  };
}

/* ====================================================================== */
/* VAN COURIER CALCULATOR                                                  */
/* ====================================================================== */

function vanPage(ctx) {
  const { base, site, fuel } = ctx;
  const values = presetWithDiesel('van', fuel.latest.dieselPpl);
  const r = computeCpm(values);
  const faq = [
    {
      q: 'How much does it cost to run a van per mile in the UK?',
      a: 'It depends on your van finance or lease, insurance, fuel economy and how many miles you drive. The example preset on this page (a van courier doing 2,800 miles a month at 34 UK MPG) comes to about £1.19 per mile all-in including £0.55 per mile of your own pay. Replace every figure with your own costs — a paid-off van with cheap insurance will be much lower.',
    },
    {
      q: 'What insurance does a self-employed courier need?',
      a: 'Courier and delivery work is normally classed as hire and reward, not social, domestic and pleasure use. You need a policy that explicitly covers carrying goods for payment and the total weight you carry. Check with your insurer before you start — working without the right cover can void your policy.',
    },
    {
      q: 'Should a courier include their own pay in cost per mile?',
      a: 'Yes. Your pay is a real cost of doing the work. Decide the hourly or per-mile income you need, multiply it by the time or miles a job takes, and include it before comparing a courier rate with your costs. Otherwise a “profitable” round is just buying your own wages.',
    },
    {
      q: 'Can I use HMRC simplified expenses for my van?',
      a: 'Sole traders and partnerships using a car or van can usually claim simplified expenses at 45p per mile for the first 10,000 business miles and 25p after, instead of working out actual running costs — but not if you have already claimed capital allowances on the vehicle. Limited companies cannot use simplified expenses. Check the <a href="./../hmrc-mileage-allowance-calculator/">mileage allowance calculator</a> and GOV.UK guidance, or ask your accountant.',
    },
    {
      q: 'How do I price a courier job?',
      a: 'Estimate total miles including collection and return legs, multiply by your all-in cost per mile, add the profit you want and any waiting time, then divide by the miles the customer is paying for. The load profit calculator lets you test a quoted price in seconds.',
    },
  ];
  const tc = trailCrumbs(base, [{ label: 'Home', href: '' }, { label: 'Van courier cost per mile' }]);
  const bodyHtml = `<div class="wrap page-head">
  <p class="eyebrow">Van courier & delivery driver</p>
  <h1>Van courier cost per mile calculator (UK)</h1>
  <p class="lede">Work out what your van really costs per mile as a self-employed courier or delivery driver in the UK — finance, insurance, road tax, maintenance, tyres, fuel and your own pay — then turn it into a minimum rate per loaded mile.</p>
</div>
<section class="wrap">${ui.cpmFormHtml({
    formId: 'van',
    values,
    presetDefault: 'van',
    presetButtons: ['van', 'hgv', 'rigid'],
    storageKey: 'rigmile.van.v1',
    diesel: fuel.latest,
  })}
</section>
<section class="wrap prose">
  <h2>Worked example: self-employed van courier at 2,800 miles a month</h2>
  <p>These are example starting points, not a benchmark. Replace them with your own van payment, insurance quote, MPG and the income you need.</p>
  ${costTable(r)}
  <p>At ${money(r.allInCpm, 3)} all-in cost per mile, 2,800 miles a month costs about <strong>${money(r.monthlyTotalCost)}</strong>. With 18% empty running, 2,296 miles are loaded, so the break-even rate is <strong>${money(
    r.breakEvenPerLoadedMile,
    2
  )}</strong> per loaded mile. Add a 3% factoring fee and a 15% profit target and the minimum quote is <strong>${money(r.minRatePerLoadedMile, 2)}</strong> per loaded mile.</p>

  <h2>What to include in a courier’s cost per mile</h2>
  <div class="two-col">
    <div class="card">
      <h3>Fixed monthly costs</h3>
      <ul>
        <li>Van finance, lease or hire purchase</li>
        <li>Insurance — make sure it covers hire and reward / courier use</li>
        <li>Road tax, MOT and any licences</li>
        <li>Telematics, phone mount, data and software</li>
        <li>Parking, base or overnight security</li>
        <li>Accounting, insurance renewals and admin</li>
      </ul>
    </div>
    <div class="card">
      <h3>Running costs per mile</h3>
      <ul>
        <li>Fuel: pence per litre × 4.54609 ÷ UK MPG</li>
        <li>Maintenance and servicing reserve</li>
        <li>Tyres and brakes reserve</li>
        <li>Your own pay for driving, loading and waiting</li>
        <li>Tolls, congestion and clean air zone charges</li>
        <li>Parcels, sacks, trolleys and other equipment</li>
      </ul>
    </div>
  </div>

  <h2>UK-specific things couriers forget</h2>
  <ul>
    <li><strong>Insurance class.</strong> Ordinary private van insurance usually does not cover carrying goods for payment. Tell your insurer exactly what you carry and how, and budget for the real premium.</li>
    <li><strong>Making Tax Digital and record keeping.</strong> Keep a log of business miles, fuel receipts and expenses. Our <a href="${base}hmrc-mileage-allowance-calculator/">HMRC mileage allowance calculator</a> shows the simplified-expenses alternative (45p first 10,000 miles, 25p after).</li>
    <li><strong>Congestion Charge, ULEZ and Clean Air Zones.</strong> London and other UK cities charge daily; put them in your tolls line and check the vehicle meets the zone’s standards.</li>
    <li><strong>Waiting time.</strong> Multi-drop rounds and warehouse delays eat hours. A per-mile rate alone does not pay for two hours at a loading bay, so build an hourly element into your pricing.</li>
    <li><strong>VAT.</strong> If you are VAT registered, add VAT to your invoices and reclaim VAT on business costs — but check the flat rate or standard scheme rules with your accountant.</li>
  </ul>
  <p>To test a specific courier job, use the <a href="${base}load-profit-calculator/">load profit calculator</a>. For HGV work, switch to the <a href="${base}">HGV cost per mile calculator</a>.</p>
</section>
${ui.faqHtml(faq)}`;

  return {
    path: 'van-courier-cost-per-mile-calculator',
    navKey: 'van',
    title: 'Van Courier Cost Per Mile Calculator UK — Self-Employed Drivers',
    titleFull: `Van Courier Cost Per Mile Calculator UK (GBP) | ${site.name}`,
    description:
      'Free UK van courier cost per mile calculator for self-employed delivery drivers. Work out van running costs in GBP, break-even and minimum rate per loaded mile.',
    h1: 'Van courier cost per mile calculator (UK)',
    breadcrumbHtml: tc.breadcrumbHtml,
    breadcrumbs: tc.breadcrumbs,
    breadcrumbLabel: 'Van courier cost per mile calculator',
    bodyHtml,
    jsonLd: [
      ui.webAppLd({
        name: 'RigMile UK — Van Courier Cost Per Mile Calculator',
        description: 'Cost per mile and minimum rate calculator for UK self-employed van couriers, in GBP.',
        url: `${site.siteUrl}/van-courier-cost-per-mile-calculator/`,
      }),
      ui.faqLd(faq),
    ],
  };
}

/* ====================================================================== */
/* FACTORING FEE CALCULATOR                                                */
/* ====================================================================== */

function factoringPage(ctx) {
  const { base, site } = ctx;
  const feeRows = [1.5, 2, 2.5, 3, 4, 5]
    .map((fee) => {
      const x = computeFactoring({ invoiceAmount: 10000, feePct: fee, advancePct: 90, daysToPay: 30 });
      return `<tr><td>${fee.toFixed(1)}%</td><td class="num">${money(x.fee)}</td><td class="num">${money(x.advance)}</td><td class="num">${money(x.reserve)}</td><td class="num">${money(
        x.netProceeds
      )}</td><td class="num">${pct(x.annualizedOnAdvancePct)}</td></tr>`;
    })
    .join('\n');
  const r = computeFactoring({ invoiceAmount: 10000, feePct: 3, advancePct: 90, daysToPay: 30 });

  const faq = [
    {
      q: 'How much does freight factoring cost in the UK?',
      a: 'Fees vary with volume, credit risk and whether the agreement is recourse or non-recourse, but 1.5% to 5% of invoice value is a common range for small hauliers. On a £10,000 invoice, a 3% fee is £300. Always ask for the total cost including admin fees, minimum volume charges and notice periods.',
    },
    {
      q: 'What is the difference between recourse and non-recourse factoring?',
      a: 'With recourse factoring, you still owe the factor if the customer does not pay (for example because of a dispute or insolvency). With non-recourse factoring, the factor takes on the credit risk for covered invoices, usually for a higher fee and with stricter credit checks and exclusions. Read the agreement carefully before signing.',
    },
    {
      q: 'Why is the annualised cost of factoring so high?',
      a: 'A fee that looks small on one invoice is charged every time you factor, so the cost compounds over a year. A 3% fee on a 90% advance paid after 30 days is about 40.6% annualised on the cash advanced. That does not make factoring bad — fast cash can keep a haulier running — but you should price it like any other finance cost.',
    },
    {
      q: 'Can I reclaim VAT on factoring fees?',
      a: 'If you are VAT registered, factoring fees usually carry VAT and you can normally reclaim it as input tax subject to the normal rules. The calculator works in gross pounds — ask your accountant how VAT applies to your specific agreement.',
    },
  ];
  const tc = trailCrumbs(base, [{ label: 'Home', href: '' }, { label: 'Factoring fee calculator' }]);
  const bodyHtml = `<div class="wrap page-head">
  <p class="eyebrow">Cash flow</p>
  <h1>Freight factoring fee calculator (UK)</h1>
  <p class="lede">See what invoice factoring costs in pounds — the fee, the cash advance, the reserve released later, and the annualised cost of the money you actually receive.</p>
</div>
<section class="wrap">${ui.factoringFormHtml()}</section>
<section class="wrap prose">
  <h2>How factoring costs work</h2>
  <p>A factor buys your invoice and advances most of it straight away — commonly 80% to 90%. When your customer pays, the factor releases the reserve, minus its fee. The headline percentage can hide a high cost of money, so look at both the fee in pounds and the annualised rate.</p>
  <div class="formula">Fee = invoice amount × fee %
Cash advance now = invoice amount × advance rate %
Reserve later = invoice amount − advance − fee
Total net proceeds = invoice amount − fee
Annualised cost on advance = (fee ÷ advance) × (365 ÷ days to pay)</div>
  <p>For a ${money(r.invoiceAmount, 0)} invoice at ${r.feePct}% with a ${r.advancePct}% advance and ${r.daysToPay}-day payment terms, the fee is <strong>${money(r.fee)}</strong>. You receive <strong>${money(
    r.advance
  )}</strong> now and <strong>${money(r.reserve)}</strong> later, for net proceeds of <strong>${money(r.netProceeds)}</strong>. That works out at about <strong>${pct(
    r.annualizedOnAdvancePct
  )}</strong> annualised on the advance.</p>

  <h2>Factoring cost on a £10,000 invoice (90% advance, 30 days)</h2>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Fee %</th><th class="num">Fee</th><th class="num">Advance now</th><th class="num">Reserve later</th><th class="num">Net proceeds</th><th class="num">Annualised on advance</th></tr></thead>
      <tbody>
${feeRows}
      </tbody>
    </table>
  </div>
  <p>Use the fee your factor has actually quoted. Then feed it into the <a href="${base}">cost per mile calculator</a> (factoring fee field) so your minimum rate covers it, or check a single load in the <a href="${base}load-profit-calculator/">load profit calculator</a>.</p>

  <h2>Questions to ask before you sign a factoring agreement</h2>
  <ul>
    <li><strong>Recourse or non-recourse?</strong> Who loses if a customer becomes insolvent or disputes an invoice?</li>
    <li><strong>All fees.</strong> Is there an admin fee, minimum monthly volume fee, notice period charge, same-day payment fee or credit-check charge?</li>
    <li><strong>Contract length and exit.</strong> How much notice do you need to give, and is there an early termination fee?</li>
    <li><strong>Customer experience.</strong> Do your customers pay the factor directly? Will the factor chase them, and how does that affect the relationship?</li>
    <li><strong>Alternatives.</strong> Compare the cost with a business overdraft, invoice discounting (where you keep the sales ledger), a short-term loan or simply negotiating shorter payment terms with customers.</li>
  </ul>
  <div class="callout"><strong>Not financial advice.</strong> Factoring is a credit agreement. Check the full terms, compare providers and take professional advice if you are unsure. Rates and fees vary by provider, customer credit rating and invoice volume.</div>
</section>
${ui.faqHtml(faq)}`;

  return {
    path: 'factoring-fee-calculator',
    navKey: 'factoring',
    title: 'Freight Factoring Fee Calculator UK — True Cost of Invoice Finance',
    titleFull: `Freight Factoring Fee Calculator UK (GBP) | ${site.name}`,
    description:
      'Free UK factoring fee calculator for hauliers and couriers. Work out factoring fees, cash advances, reserves and the annualised cost of invoice finance in GBP.',
    h1: 'Freight factoring fee calculator (UK)',
    breadcrumbHtml: tc.breadcrumbHtml,
    breadcrumbs: tc.breadcrumbs,
    breadcrumbLabel: 'Factoring fee calculator',
    bodyHtml,
    jsonLd: [
      ui.webAppLd({
        name: 'RigMile UK — Freight Factoring Fee Calculator',
        description: 'Calculate freight factoring fees, advances, reserves and annualised cost in GBP.',
        url: `${site.siteUrl}/factoring-fee-calculator/`,
      }),
      ui.faqLd(faq),
    ],
  };
}

/* ====================================================================== */
/* HMRC MILEAGE ALLOWANCE CALCULATOR                                       */
/* ====================================================================== */

function mileagePage(ctx) {
  const { base, site } = ctx;
  const examples = [5000, 10000, 12000, 15000, 20000]
    .map((m) => {
      const x = computeMileageAllowance({ businessMiles: m });
      return `<tr><td>${intNum(m)} miles</td><td class="num">${money(x.firstAmount)}</td><td class="num">${money(x.remainingAmount)}</td><td class="num">${money(x.totalAllowance)}</td><td class="num">${x.effectivePpl.toFixed(1)}p</td></tr>`;
    })
    .join('\n');
  const r = computeMileageAllowance({ businessMiles: 12000 });

  const faq = [
    {
      q: 'What is the HMRC mileage rate for 2026/27?',
      a: 'For cars and vans, the HMRC simplified expenses rate is 45p per mile for the first 10,000 business miles in the tax year and 25p per mile after that. Motorcycles are not covered by simplified expenses. The rates have been at this level for several years, but always confirm on GOV.UK before filing.',
    },
    {
      q: 'Can limited company directors use the 45p / 25p rate?',
      a: 'Limited companies cannot use simplified expenses. Instead, a company can pay an employee or director Approved Mileage Allowance Payments (AMAP) of 45p for the first 10,000 business miles and 25p after, usually tax-free and free of National Insurance. If the company pays less than the AMAP rate, the employee may be able to claim tax relief on the difference. Ask your accountant how this applies to your company.',
    },
    {
      q: 'Can I claim simplified expenses if I have claimed capital allowances on my van?',
      a: 'No. You cannot use simplified expenses for a vehicle if you have claimed capital allowances on it, or if you have used simplified expenses and then want to claim capital allowances later. Choose one method — actual running costs or simplified expenses — and keep records that support it.',
    },
    {
      q: 'Do I need to keep a mileage log?',
      a: 'Yes. HMRC expects records that support your claim: date, destination, business purpose and miles for each journey, plus evidence of the vehicle and that the mileage was business. A diary, spreadsheet or mileage app is fine; keep it for at least 5 years after the 31 January submission deadline.',
    },
    {
      q: 'What counts as business miles?',
      a: 'Journeys made wholly and exclusively for your business — visiting customers, suppliers, sites, collecting stock or attending jobs. Ordinary commuting between home and a permanent workplace is not normally allowed. If your home is your base, keep evidence of why a journey is business rather than commuting.',
    },
  ];
  const tc = trailCrumbs(base, [{ label: 'Home', href: '' }, { label: 'HMRC mileage allowance calculator' }]);
  const bodyHtml = `<div class="wrap page-head">
  <p class="eyebrow">Tax year ${HMRC_MILEAGE.taxYear} · UK</p>
  <h1>HMRC mileage allowance calculator (${HMRC_MILEAGE.taxYear})</h1>
  <p class="lede">Work out the simplified-expenses deduction for business miles in a car or van: 45p per mile for the first 10,000 miles, then 25p per mile. Enter your annual business miles to see the total and the effective rate.</p>
</div>
<section class="wrap">${ui.mileageFormHtml()}</section>
<section class="wrap prose">
  <h2>The HMRC simplified expenses rates</h2>
  <div class="formula">First 10,000 business miles × 45p per mile
Every mile above 10,000 × 25p per mile
Total deduction = (min(miles, 10,000) × £0.45) + (max(miles − 10,000, 0) × £0.25)</div>
  <p>In the example, <strong>12,000 business miles</strong> gives 10,000 × 45p = ${money(r.firstAmount)} plus 2,000 × 25p = ${money(r.remainingAmount)}, for a total deduction of <strong>${money(
    r.totalAllowance
  )}</strong>. That averages ${r.effectivePpl.toFixed(1)}p per mile. For a sole trader paying basic-rate income tax at 20%, that deduction reduces income tax by about <strong>${money(
    r.taxSavedBasic
  )}</strong>; at 40%, about <strong>${money(r.taxSavedHigher)}</strong>. Those figures are a rough illustration of income tax only — they ignore National Insurance, other income and allowances.</p>

  <h2>Mileage allowance examples</h2>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Business miles in the tax year</th><th class="num">First 10,000 miles at 45p</th><th class="num">Miles over 10,000 at 25p</th><th class="num">Total deduction</th><th class="num">Effective rate</th></tr></thead>
      <tbody>
${examples}
      </tbody>
    </table>
  </div>

  <h2>Who can use simplified expenses?</h2>
  <ul>
    <li><strong>Sole traders and partnerships</strong> can use simplified expenses for a car or van (not a motorcycle) used for business, unless they have claimed capital allowances on that vehicle. It replaces claiming actual running costs (fuel, servicing, insurance, road tax, repairs) for that vehicle.</li>
    <li><strong>Employees and directors</strong> are usually paid Approved Mileage Allowance Payments (AMAP) by their employer at the same 45p / 25p rates. Limited companies cannot use simplified expenses for corporation tax; they reimburse mileage under AMAP rules.</li>
    <li><strong>Motorcycles</strong> are not covered by simplified expenses — claim actual running costs instead.</li>
    <li><strong>Partners</strong> each have their own 10,000-mile allowance for vehicles they use in the partnership.</li>
  </ul>
  <div class="callout"><strong>Is simplified expenses worth it?</strong> Compare the 45p / 25p total with your actual running costs (including finance, insurance, servicing, tyres and fuel). A high-mileage driver in an older, cheap-to-run van often does better with simplified expenses; a low-mileage driver with a newer vehicle may do better with actual costs. The <a href="${base}van-courier-cost-per-mile-calculator/">van courier cost per mile calculator</a> helps you estimate actual costs. Ask your accountant before choosing.</div>
  <p>Source: HMRC and GOV.UK guidance on simplified expenses and travel for work. Rates shown are for the ${HMRC_MILEAGE.taxYear} tax year (6 April 2026 to 5 April 2027). This page is general information, not tax advice.</p>
</section>
${ui.faqHtml(faq)}`;

  return {
    path: 'hmrc-mileage-allowance-calculator',
    navKey: 'mileage',
    title: `HMRC Mileage Allowance Calculator ${HMRC_MILEAGE.taxYear} — 45p / 25p (UK)`,
    titleFull: `HMRC Mileage Allowance Calculator ${HMRC_MILEAGE.taxYear} (45p / 25p) | ${site.name}`,
    description:
      'Free HMRC mileage allowance calculator for 2026/27. Work out simplified-expenses deductions for business miles in a car or van: 45p for the first 10,000 miles, 25p after.',
    h1: `HMRC mileage allowance calculator (${HMRC_MILEAGE.taxYear})`,
    breadcrumbHtml: tc.breadcrumbHtml,
    breadcrumbs: tc.breadcrumbs,
    breadcrumbLabel: 'HMRC mileage allowance calculator',
    bodyHtml,
    jsonLd: [
      ui.webAppLd({
        name: 'RigMile UK — HMRC Mileage Allowance Calculator',
        description: 'Calculate HMRC simplified-expenses mileage allowances at 45p / 25p for UK cars and vans.',
        url: `${site.siteUrl}/hmrc-mileage-allowance-calculator/`,
      }),
      ui.faqLd(faq),
    ],
  };
}

/* ====================================================================== */
/* UK DIESEL PRICE PAGE                                                    */
/* ====================================================================== */

function sparklineSvg(history, { weeks = 104, id = 'spark' } = {}) {
  const slice = history.slice(-weeks).map((h) => ({ date: h[0], diesel: h[1] }));
  const W = 640;
  const H = 200;
  const left = 44;
  const right = 14;
  const top = 14;
  const bottom = 28;
  let min = Math.min(...slice.map((d) => d.diesel));
  let max = Math.max(...slice.map((d) => d.diesel));
  const pad = (max - min) * 0.12 || 1;
  min -= pad;
  max += pad;
  const x = (i) => left + (i * (W - left - right)) / (slice.length - 1);
  const y = (v) => top + ((max - v) / (max - min)) * (H - top - bottom);
  const pts = slice.map((d, i) => `${x(i).toFixed(1)},${y(d.diesel).toFixed(1)}`).join(' ');
  const area = `M ${x(0).toFixed(1)} ${(H - bottom).toFixed(1)} L ${slice
    .map((d, i) => `${x(i).toFixed(1)} ${y(d.diesel).toFixed(1)}`)
    .join(' L ')} L ${x(slice.length - 1).toFixed(1)} ${(H - bottom).toFixed(1)} Z`;
  const last = slice[slice.length - 1];
  const mid = slice[Math.floor(slice.length / 2)];
  const ticks = [min + pad, (min + max) / 2, max - pad].map((v) => ({ v, y: y(v) }));
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="UK average diesel pump price per litre, weekly, from ${esc(
    slice[0].date
  )} to ${esc(last.date)}">
  <title>UK average diesel price, weekly (${weeks} weeks)</title>
  <defs>
    <linearGradient id="${id}-grad" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stop-color="#f6a821" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#f6a821" stop-opacity="0.02"/>
    </linearGradient>
  </defs>
  ${ticks
    .map(
      (t) =>
        `<line x1="${left}" x2="${W - right}" y1="${t.y.toFixed(1)}" y2="${t.y.toFixed(1)}" stroke="#24344f" stroke-width="1" stroke-dasharray="3 5"/>
  <text x="${left - 7}" y="${(t.y + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#9bacc6" font-family="ui-monospace,Consolas,monospace">${t.v.toFixed(0)}p</text>`
    )
    .join('\n  ')}
  <path d="${area}" fill="url(#${id}-grad)"/>
  <polyline points="${pts}" fill="none" stroke="#f6a821" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
  <circle cx="${x(slice.length - 1).toFixed(1)}" cy="${y(last.diesel).toFixed(1)}" r="5" fill="#ffbe4a" stroke="#0a1220" stroke-width="2"/>
  <text x="${left}" y="${H - 8}" font-size="11" fill="#6f819e" font-family="ui-monospace,Consolas,monospace">${esc(slice[0].date.slice(0, 7))}</text>
  <text x="${(left + (W - left - right) / 2).toFixed(0)}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#6f819e" font-family="ui-monospace,Consolas,monospace">${esc(mid.date.slice(0, 7))}</text>
  <text x="${W - right}" y="${H - 8}" text-anchor="end" font-size="11" fill="#6f819e" font-family="ui-monospace,Consolas,monospace">${esc(last.date.slice(0, 7))}</text>
</svg>`;
}

function dieselPage(ctx) {
  const { base, site, fuel } = ctx;
  const L = fuel.latest;
  const latestTxt = fmtDate(fuel.latestDate);
  const publishedTxt = fmtDate(fuel.publishedAt);
  const vatAmount = L.dieselPpl * (L.dieselVatPct / (100 + L.dieselVatPct));
  const remainder = L.dieselPpl - L.dieselDutyPpl - vatAmount;
  const recent = fuel.history
    .slice(-10)
    .reverse()
    .map((h, i, arr) => {
      const prev = arr[i + 1];
      const change = prev ? h[1] - prev[1] : null;
      const cls = change == null ? 'flat' : change > 0 ? 'up' : change < 0 ? 'down' : 'flat';
      const chTxt = change == null ? '—' : `<span class="delta ${cls}" style="margin:0">${signed(change, 2, 'p')}</span>`;
      return `<tr><td>${esc(fmtDate(h[0]))}</td><td class="num">${h[1].toFixed(2)}p</td><td class="num">${h[2].toFixed(2)}p</td><td class="num">${h[3].toFixed(2)}p</td><td class="num">${chTxt}</td></tr>`;
    })
    .join('\n');
  const faq = [
    {
      q: 'What is the average diesel price in the UK right now?',
      a: `The latest UK average retail pump price published by DESNZ is ${L.dieselPpl.toFixed(2)}p per litre for the week ending ${latestTxt}. That is ${signed(
        fuel.changeWeekPpl,
        2,
        'p'
      )} compared with the previous week and ${signed(fuel.changeYearPpl, 2, 'p')} compared with the same week a year earlier.`,
    },
    {
      q: 'How often are UK road fuel prices updated?',
      a: 'DESNZ publishes average UK retail road fuel prices every week, normally on a Tuesday morning, covering the week ending the preceding Monday. RigMile UK refreshes this data automatically from the GOV.UK CSV attachment each week.',
    },
    {
      q: 'How much of the UK diesel price is tax?',
      a: `The pump price includes fuel duty at ${L.dieselDutyPpl.toFixed(2)}p per litre plus VAT at ${L.dieselVatPct}%. At ${L.dieselPpl.toFixed(
        2
      )}p per litre, the estimated VAT element is about ${vatAmount.toFixed(2)}p, so tax (duty plus VAT) is roughly ${(L.dieselDutyPpl + vatAmount).toFixed(2)}p per litre — about ${(((L.dieselDutyPpl + vatAmount) / L.dieselPpl) * 100).toFixed(0)}% of the price.`,
    },
    {
      q: 'Why is diesel more expensive than petrol?',
      a: 'Diesel and petrol are different refined products with different supply and demand, and diesel has historically carried a slightly different retail margin. In the latest week the UK average diesel price was ' +
        L.dieselPpl.toFixed(2) +
        'p per litre versus ' +
        L.petrolPpl.toFixed(2) +
        'p for petrol.',
    },
    {
      q: 'Are these prices the same across the UK?',
      a: 'No. DESNZ publishes a UK-wide average; forecourt prices vary by region, retailer and motorway services. Use this figure as a national reference and your own receipts or fuel card statements for your cost per mile.',
    },
  ];

  const datasetLd = {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: 'UK weekly road fuel prices — diesel and petrol pump prices',
    description: `Weekly UK average retail pump prices for diesel and petrol in pence per litre, derived from the DESNZ Weekly road fuel prices release. Latest week ending ${fuel.latestDate}.`,
    url: `${site.siteUrl}/uk-diesel-price/`,
    license: 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/',
    isAccessibleForFree: true,
    creator: { '@type': 'GovernmentOrganization', name: 'Department for Energy Security and Net Zero (DESNZ)' },
    temporalCoverage: `${fuel.history[0][0]}/${fuel.latestDate}`,
    spatialCoverage: 'United Kingdom',
    variableMeasured: 'Average retail pump price in pence per litre (diesel and petrol), fuel duty and VAT',
    distribution: [
      {
        '@type': 'DataDownload',
        encodingFormat: 'text/csv',
        contentUrl: fuel.csvUrl || fuel.sourcePage,
      },
    ],
  };

  const tc = trailCrumbs(base, [{ label: 'Home', href: '' }, { label: 'UK diesel price' }]);
  const bodyHtml = `<div class="wrap page-head">
  <p class="eyebrow">UK fuel data · Updated weekly from GOV.UK</p>
  <h1>UK diesel price: ${L.dieselPpl.toFixed(2)}p per litre <span style="color:var(--muted);font-weight:600">(week ending ${esc(latestTxt)})</span></h1>
  <p class="lede">The latest UK average retail pump price for diesel and petrol from the Department for Energy Security and Net Zero (DESNZ) weekly road fuel prices release, published ${esc(
    publishedTxt
  )}. Data is licensed under the Open Government Licence v3.0.</p>
</div>
<section class="wrap">
  <div class="price-hero">
    <div class="price-big">
      <div class="value">${L.dieselPpl.toFixed(2)}p <small>/ litre</small></div>
      <div>${deltaPills(fuel)}</div>
      <div class="meta">Week ending ${esc(latestTxt)} · UK average retail diesel including fuel duty and VAT</div>
      <div class="mini-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        <div class="mini"><div class="k">Petrol (ULSP)</div><div class="v">${L.petrolPpl.toFixed(2)}p/l</div></div>
        <div class="mini"><div class="k">Fuel duty</div><div class="v">${L.dieselDutyPpl.toFixed(2)}p/l</div></div>
        <div class="mini"><div class="k">VAT</div><div class="v">${L.dieselVatPct}%</div></div>
      </div>
    </div>
    <div class="spark-card">
      <h2>UK average diesel price — last 2 years (weekly)</h2>
      ${sparklineSvg(fuel.history, { weeks: 104, id: 'diesel' })}
      <div class="spark-meta"><span>Low ${fuel.stats52.minDieselPpl.toFixed(2)}p</span><span>52-wk avg ${fuel.stats52.avgDieselPpl.toFixed(2)}p</span><span>High ${fuel.stats52.maxDieselPpl.toFixed(2)}p</span></div>
    </div>
  </div>
  <p style="font-size:0.85rem;color:var(--faint);max-width:80ch">Source: <a href="${esc(
    fuel.sourcePage
  )}" rel="noopener" target="_blank">DESNZ Weekly road fuel prices (GOV.UK)</a>. Latest date: ${esc(latestTxt)}; published ${esc(
    publishedTxt
  )}. Contains public sector information licensed under the Open Government Licence v3.0. Full history from ${esc(fmtDate(fuel.history[0][0]))} to ${esc(latestTxt)} using the GOV.UK CSV download.</p>
</section>

<section class="wrap prose">
  <h2>What makes up the UK diesel pump price?</h2>
  <p>At ${L.dieselPpl.toFixed(2)}p per litre in the week ending ${esc(latestTxt)}, the estimated split is below. Fuel duty is the fixed rate published by the government; VAT at ${L.dieselVatPct}% is calculated on the total pump price (duty-inclusive), so the VAT figure here is an estimate. The balance covers crude oil and refining, biofuel blending, distribution, retailer costs and margin.</p>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Component</th><th class="num">Pence per litre</th><th class="num">Share of pump price</th></tr></thead>
      <tbody>
        <tr><td>Fuel duty (fixed rate)</td><td class="num">${L.dieselDutyPpl.toFixed(2)}p</td><td class="num">${((L.dieselDutyPpl / L.dieselPpl) * 100).toFixed(1)}%</td></tr>
        <tr><td>VAT (${L.dieselVatPct}% included in pump price, estimated)</td><td class="num">${vatAmount.toFixed(2)}p</td><td class="num">${((vatAmount / L.dieselPpl) * 100).toFixed(1)}%</td></tr>
        <tr><td>Product, biofuel, distribution &amp; retailer margin (balance)</td><td class="num">${remainder.toFixed(2)}p</td><td class="num">${((remainder / L.dieselPpl) * 100).toFixed(1)}%</td></tr>
      </tbody>
      <tfoot><tr><td>Average pump price</td><td class="num">${L.dieselPpl.toFixed(2)}p</td><td class="num">100.0%</td></tr></tfoot>
    </table>
  </div>
  <p style="font-size:0.86rem;color:var(--faint)">VAT estimate = pump price × ${L.dieselVatPct} ÷ ${100 + L.dieselVatPct}. Duty is the ULSD duty rate from the same DESNZ release. Shares may not sum exactly to 100% because of rounding.</p>

  <h2 id="fuel-cost-table">Fuel cost per mile at the latest UK diesel price</h2>
  <p>Use this table to estimate fuel cost per mile at ${L.dieselPpl.toFixed(2)}p per litre. UK MPG uses imperial gallons (4.54609 litres).</p>
  ${fuelPriceTable(L.dieselPpl)}
  <p>To build fuel into your full cost per mile — with finance, insurance, maintenance, tyres, wages and tolls — use the <a href="${base}">HGV cost per mile calculator</a>, the <a href="${base}van-courier-cost-per-mile-calculator/">van courier calculator</a> or the <a href="${base}fuel-cost-per-mile-calculator/">fuel cost per mile calculator</a>.</p>

  <h2>Recent weekly UK road fuel prices</h2>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Week ending</th><th class="num">Diesel (p/l)</th><th class="num">Petrol (p/l)</th><th class="num">Diesel duty (p/l)</th><th class="num">Weekly change</th></tr></thead>
      <tbody>
${recent}
      </tbody>
    </table>
  </div>
  <h2>Price history at a glance</h2>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Period</th><th class="num">Average diesel</th><th class="num">Lowest</th><th class="num">Highest</th></tr></thead>
      <tbody>
        <tr><td>Last 52 weeks (${esc(fmtDate(fuel.stats52.from, { month: 'short' }))} – ${esc(fmtDate(fuel.stats52.to, { month: 'short' }))})</td><td class="num">${fuel.stats52.avgDieselPpl.toFixed(2)}p</td><td class="num">${fuel.stats52.minDieselPpl.toFixed(2)}p</td><td class="num">${fuel.stats52.maxDieselPpl.toFixed(2)}p</td></tr>
        <tr><td>Full series (${esc(fmtDate(fuel.allTime.from, { month: 'short' }))} – ${esc(fmtDate(fuel.allTime.to, { month: 'short' }))})</td><td class="num">${fuel.allTime.avgDieselPpl.toFixed(2)}p</td><td class="num">${fuel.allTime.minDieselPpl.toFixed(2)}p</td><td class="num">${fuel.allTime.maxDieselPpl.toFixed(2)}p</td></tr>
      </tbody>
    </table>
  </div>
  <p>Year-on-year, diesel is ${signed(fuel.changeYearPpl, 2, 'p')} per litre (${signed(fuel.changeYearPct, 2, '%')}) versus the week ending ${esc(
    fmtDate(fuel.yearAgo.date)
  )} (${fuel.yearAgo.dieselPpl.toFixed(2)}p). For an 8 MPG lorry, that change moves fuel cost per mile by about ${money(
    fuelCostPerMile(L.dieselPpl, 8) - fuelCostPerMile(fuel.yearAgo.dieselPpl, 8),
    3
  )} per mile — worth checking against your rates.</p>
</section>
${ui.faqHtml(faq)}`;

  return {
    path: 'uk-diesel-price',
    navKey: 'diesel',
    title: `UK Diesel Price Today: ${L.dieselPpl.toFixed(2)}p/Litre — Weekly History & Charts`,
    titleFull: `UK Diesel Price: ${L.dieselPpl.toFixed(2)}p/Litre (Week Ending ${latestTxt}) | ${site.name}`,
    description: `Latest UK diesel price: ${L.dieselPpl.toFixed(
      2
    )}p/litre (week ending ${latestTxt}). Weekly UK diesel and petrol history, duty and VAT split, and fuel cost per mile tables from GOV.UK.`,
    h1: `UK diesel price: ${L.dieselPpl.toFixed(2)}p per litre`,
    breadcrumbHtml: tc.breadcrumbHtml,
    breadcrumbs: tc.breadcrumbs,
    breadcrumbLabel: 'UK diesel price',
    bodyHtml,
    jsonLd: [datasetLd, ui.faqLd(faq)],
  };
}

/* ====================================================================== */
/* METHODOLOGY / ABOUT / PRIVACY / 404                                     */
/* ====================================================================== */

function methodologyPage(ctx) {
  const { base, site, fuel } = ctx;
  const tc = trailCrumbs(base, [{ label: 'Home', href: '' }, { label: 'Methodology' }]);
  const bodyHtml = `<div class="wrap page-head">
  <p class="eyebrow">Transparent by default</p>
  <h1>Methodology, formulas &amp; data sources</h1>
  <p class="lede">Every calculator on RigMile UK uses a plain formula, documented here so you can check the arithmetic yourself. All money is in GBP (£), fuel prices in pence per litre, fuel economy in UK MPG and distances in miles.</p>
</div>
<section class="wrap prose">
  <h2>Cost per mile &amp; minimum rate</h2>
  <div class="formula">Fixed cost per mile = sum of fixed monthly costs ÷ miles per month
Fuel cost per mile (£) = (diesel pence per litre ÷ 100) × 4.54609 ÷ UK MPG
Tolls cost per mile = monthly tolls ÷ miles per month
Variable cost per mile = fuel + maintenance + tyres + your pay + other + tolls per mile
All-in cost per mile = fixed cost per mile + variable cost per mile
Loaded miles = miles per month × (1 − deadhead % ÷ 100)
Break-even per loaded mile = total monthly cost ÷ loaded miles
Minimum rate per loaded mile = break-even ÷ (1 − (factoring % + profit target %) ÷ 100)
Monthly revenue target = minimum rate × loaded miles
Monthly profit at target = revenue − factoring fee − total monthly cost</div>
  <p>The engine lives in <code>src/calc.mjs</code>. The browser and the static build import the same file, and <code>npm test</code> runs 12 unit tests with hand-calculated fixtures. If factoring % plus profit target % is 100% or more, the calculator returns an error instead of a divide-by-zero or negative rate.</p>

  <h2>Break-even rate for a trip</h2>
  <div class="formula">Total miles = loaded miles + deadhead miles
Total trip cost = cost per mile × total miles
Break-even per loaded mile = total trip cost ÷ loaded miles
Minimum rate = break-even ÷ (1 − (factoring % + profit target %) ÷ 100)
Profit at target = revenue target − factoring fee − total cost</div>

  <h2>Load profit</h2>
  <div class="formula">Revenue = rate per loaded mile × loaded miles   (or fixed total pay)
Total cost = cost per mile × (loaded miles + deadhead miles)
Factoring fee = revenue × factoring % ÷ 100
Net profit = revenue − total cost − factoring fee
Margin % = net profit ÷ revenue × 100
Break-even rate per loaded mile = total cost ÷ (loaded miles × (1 − factoring % ÷ 100))</div>

  <h2>Fuel cost per mile</h2>
  <div class="formula">Fuel cost per mile = (diesel pence per litre ÷ 100) × 4.54609 ÷ UK MPG
Litres used = (miles ÷ UK MPG) × 4.54609</div>
  <p>4.54609 is the number of litres in an imperial (UK) gallon. US gallons (3.78541 litres) are not used anywhere on this site.</p>

  <h2>Factoring fee</h2>
  <div class="formula">Fee = invoice × fee % ÷ 100
Advance now = invoice × advance rate % ÷ 100
Reserve later = invoice − advance − fee
Net proceeds = invoice − fee
Annualised cost on advance = (fee ÷ advance) × (365 ÷ days to pay) × 100</div>
  <p>If the advance rate is 100%, the fee is collected separately and the reserve is shown as negative in the calculator.</p>

  <h2>HMRC mileage allowance (simplified expenses)</h2>
  <div class="formula">First 10,000 business miles × 45p
Miles above 10,000 × 25p
Total = first amount + remaining amount
Effective rate = total ÷ business miles × 100 (pence per mile)</div>
  <p>For tax year 2026/27, cars and vans only (not motorcycles). The illustrative tax savings multiply the total by 20% or 40% income tax — they ignore National Insurance, other allowances and other income. This is general information, not tax advice; always check GOV.UK or ask a qualified accountant.</p>

  <h2 id="data-sources">Data sources &amp; automated updates</h2>
  <ul>
    <li><strong>UK road fuel prices:</strong> Department for Energy Security and Net Zero (DESNZ), <a href="${esc(
      fuel.sourcePage
    )}" rel="noopener" target="_blank">Weekly road fuel prices</a> on GOV.UK. Published weekly, typically Tuesday morning, under the <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" rel="noopener" target="_blank">Open Government Licence v3.0</a>. RigMile downloads the latest CSV attachment through the GOV.UK Content API, validates every value, and commits an updated snapshot. Latest week on this build: ${esc(
      fmtDate(fuel.latestDate)
    )} (published ${esc(fmtDate(fuel.publishedAt))}).</li>
    <li><strong>HMRC mileage rates:</strong> GOV.UK guidance on simplified expenses and travel for work. Rates are stored in <code>src/calc.mjs</code> and reviewed when HMRC changes them.</li>
    <li><strong>Example presets:</strong> all starting figures in the calculator are illustrative placeholders written for this site. They are not derived from a survey and are not industry benchmarks. Replace them with your own costs.</li>
  </ul>

  <h2>Limitations</h2>
  <ul>
    <li>Calculators do not include income tax, Corporation Tax, National Insurance, VAT returns or capital allowances unless a specific page says so.</li>
    <li>Depreciation, residual values, insurance no-claims history and repair risk vary by vehicle; use realistic reserves.</li>
    <li>Diesel prices are UK weekly averages; your forecourt or fuel card price may differ.</li>
    <li>Nothing on this site is financial, tax, legal or safety advice. Results are estimates based solely on the numbers you enter.</li>
  </ul>

  <h2>Privacy &amp; monetization</h2>
  <p>All calculations run in your browser. Inputs are saved only in your browser’s localStorage and can be shared through URL query parameters you choose to copy. See the <a href="${base}privacy/">privacy page</a> for details. The site is free to use; if advertising or partner links are enabled in future they will be labelled, and the site configuration in <code>site.config.json</code> and <code>data/partners.json</code> controls them.</p>
</section>`;

  return {
    path: 'methodology',
    navKey: 'methodology',
    title: 'Methodology, Formulas & Data Sources',
    titleFull: `Methodology, Formulas & Data Sources | ${site.name}`,
    description:
      'Every formula behind RigMile UK’s cost per mile, break-even, fuel, factoring and mileage calculators, plus data sources, assumptions and limitations.',
    h1: 'Methodology, formulas & data sources',
    breadcrumbHtml: tc.breadcrumbHtml,
    breadcrumbs: tc.breadcrumbs,
    breadcrumbLabel: 'Methodology',
    bodyHtml,
    jsonLd: [],
  };
}

function aboutPage(ctx) {
  const { base, site, fuel } = ctx;
  const tc = trailCrumbs(base, [{ label: 'Home', href: '' }, { label: 'About' }]);
  const bodyHtml = `<div class="wrap page-head">
  <p class="eyebrow">About ${esc(site.name)}</p>
  <h1>UK cost-per-mile tools that show their working</h1>
  <p class="lede">RigMile UK is a small, free toolkit for owner-drivers, van couriers and sole traders in the United Kingdom who want to know what a mile really costs before they quote a rate.</p>
</div>
<section class="wrap prose">
  <p>Most haulage rate calculators are black boxes, US-only, or buried inside a lead form. RigMile UK is deliberately simple: static pages, an open formula, UK gallons, pence-per-litre diesel and pounds sterling. No account, no email gate, no app to install.</p>
  <h2>What we believe</h2>
  <ul>
    <li><strong>Your numbers stay yours.</strong> Every calculation happens in your browser and is saved locally on your device. Nothing you type is uploaded to us.</li>
    <li><strong>Show the arithmetic.</strong> Every result can be traced to a formula on the <a href="${base}methodology/">methodology page</a>, and the example presets are labelled as examples — not fake “industry averages”.</li>
    <li><strong>Fresh UK data.</strong> The UK diesel price is pulled weekly from the official DESNZ release on GOV.UK, with the date and source printed on every page that uses it. Latest week on this build: ${esc(
      fmtDate(fuel.latestDate)
    )}.</li>
    <li><strong>No dark patterns.</strong> No login walls, no fake urgency, no hidden fees. If ads or partner links are added to cover hosting, they will be clearly labelled and kept away from the results.</li>
  </ul>
  <h2>How it is run</h2>
  <p>RigMile UK is a static site generated from a small open codebase and hosted free on GitHub Pages. A scheduled workflow checks the GOV.UK fuel price release each week, validates it, rebuilds the site and deploys the update. Because there is no backend, there is no user database to lose.</p>
  <h2>Corrections and feedback</h2>
  <p>Spotted a mistake, a stale rate or a formula that could be clearer? Please <a href="${esc(
    site.repoUrl || '#'
  )}/issues" rel="noopener" target="_blank">open an issue on GitHub</a>. Corrections to formulas and sources take priority over new features.</p>
  <div class="callout"><strong>Independence:</strong> RigMile UK is independent and not affiliated with DESNZ, GOV.UK, HMRC, or any carrier, broker, factor or insurer mentioned on the site.</div>
</section>`;

  return {
    path: 'about',
    navKey: 'methodology',
    title: 'About RigMile UK',
    titleFull: `About ${site.name} — Free UK Cost Per Mile Tools`,
    description:
      'About RigMile UK: free, private, UK-focused cost per mile calculators for HGV owner-drivers, van couriers and sole traders, with open formulas and GOV.UK fuel data.',
    h1: 'About RigMile UK',
    breadcrumbHtml: tc.breadcrumbHtml,
    breadcrumbs: tc.breadcrumbs,
    breadcrumbLabel: 'About',
    bodyHtml,
    jsonLd: [],
    noAds: true,
  };
}

function privacyPage(ctx) {
  const { base, site } = ctx;
  const tc = trailCrumbs(base, [{ label: 'Home', href: '' }, { label: 'Privacy' }]);
  const analytics = site.analytics || {};
  const hasAnalytics = !!analytics.provider && !!analytics.siteId;
  const hasAds = !!site.adsenseClient;
  const bodyHtml = `<div class="wrap page-head">
  <p class="eyebrow">Privacy</p>
  <h1>Privacy notice</h1>
  <p class="lede">Short version: RigMile UK does not have accounts, does not ask for your name or email, and does not upload the figures you type into the calculators.</p>
</div>
<section class="wrap prose">
  <h2>Who we are</h2>
  <p>RigMile UK is a static informational website operated from the United Kingdom. For privacy questions or requests, please <a href="${esc(
    site.repoUrl || '#'
  )}/issues" rel="noopener" target="_blank">contact us via GitHub issues</a>.</p>
  <h2>What happens to the numbers you enter</h2>
  <ul>
    <li><strong>Calculators run entirely in your browser.</strong> Inputs are not sent to any server operated by us.</li>
    <li><strong>Local storage.</strong> Your calculator inputs are saved in your browser’s localStorage (keys beginning <code>rigmile.</code>) so the page remembers them on your next visit. You can clear them at any time using your browser’s site-data settings, or press “Reset to example” in a calculator.</li>
    <li><strong>Share links.</strong> If you press “Copy share link”, the current figures are placed in the page URL as query parameters so the link reproduces your result. Only share that link with people you want to see those figures.</li>
  </ul>
  <h2>Hosting and server logs</h2>
  <p>The site is hosted on GitHub Pages. Like most web hosts, GitHub may process technical information such as your IP address, browser type and the pages requested in order to deliver the site and keep it secure. See <a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement" rel="noopener" target="_blank">GitHub’s privacy statement</a> for details. We do not combine those logs with any other data.</p>
  <h2>Cookies, analytics and advertising</h2>
  <p>${
    hasAnalytics || hasAds
      ? `This deployment currently uses ${hasAnalytics ? 'website analytics' : ''}${hasAnalytics && hasAds ? ' and ' : ''}${
          hasAds ? 'advertising (Google AdSense)' : ''
        }. Those third-party services may set cookies or similar technologies and process your IP address. Where required by UK law, a consent banner will ask for your permission before non-essential cookies are set. See the relevant provider’s privacy policy for details.`
      : 'This deployment does not currently load any third-party analytics or advertising scripts, and RigMile UK does not set any cookies of its own. If analytics or advertising are enabled in future, this notice will be updated before they go live and a consent mechanism will be used where UK law requires it.'
  }</p>
  <h2>Partner links</h2>
  <p>${
    ((ctx.partners && ctx.partners.slots) || []).some((s) => s.enabled && (s.items || []).some((i) => i.url))
      ? 'Some outbound links are partner or affiliate links, marked as sponsored. If you click one, the partner site may set cookies and we may earn a commission at no extra cost to you. That never changes the calculator results.'
      : 'No affiliate or partner links are currently active. If partner links are added later they will be clearly labelled, and they will never change the calculator results.'
  }</p>
  <h2>Your rights</h2>
  <p>Under the UK GDPR and the Data Protection Act 2018 you have rights over personal data held about you, including access, rectification and erasure. Because RigMile UK does not collect personal data through the calculators, there is normally nothing for us to look up or erase. If you believe we hold personal data about you, contact us and we will respond within one month. You can also complain to the <a href="https://ico.org.uk/make-a-complaint/" rel="noopener" target="_blank">Information Commissioner’s Office (ICO)</a>.</p>
  <h2>Changes</h2>
  <p>This notice was last updated on ${esc(fmtDate('2026-12-17'))}. Material changes will be reflected here with a new date.</p>
</section>`;

  return {
    path: 'privacy',
    navKey: 'methodology',
    title: 'Privacy Notice',
    titleFull: `Privacy Notice | ${site.name}`,
    description:
      'RigMile UK privacy notice: calculations run in your browser, no accounts, no tracking scripts by default, and how GitHub Pages hosting handles technical logs.',
    h1: 'Privacy notice',
    breadcrumbHtml: tc.breadcrumbHtml,
    breadcrumbs: tc.breadcrumbs,
    breadcrumbLabel: 'Privacy',
    bodyHtml,
    jsonLd: [],
    noAds: true,
  };
}

function notFoundPage(ctx) {
  const { base, site } = ctx;
  const bodyHtml = `<section class="wrap page-head" style="padding-top:64px">
  <p class="eyebrow">404 · Page not found</p>
  <h1>That road doesn’t go anywhere</h1>
  <p class="lede">The page you were looking for has moved or never existed. Try one of these instead:</p>
  <ul style="list-style:none;padding:0;margin:22px 0;display:grid;gap:10px">
    <li><a href="${base}">HGV cost per mile calculator</a></li>
    <li><a href="${base}load-profit-calculator/">Load profit calculator</a></li>
    <li><a href="${base}fuel-cost-per-mile-calculator/">Fuel cost per mile calculator</a></li>
    <li><a href="${base}van-courier-cost-per-mile-calculator/">Van courier cost per mile calculator</a></li>
    <li><a href="${base}uk-diesel-price/">UK diesel price tracker</a></li>
    <li><a href="${base}hmrc-mileage-allowance-calculator/">HMRC mileage allowance calculator</a></li>
  </ul>
</section>`;
  return {
    path: '404',
    navKey: '',
    title: 'Page not found',
    titleFull: `Page not found | ${site.name}`,
    description: 'Page not found on RigMile UK.',
    h1: 'Page not found',
    breadcrumbHtml: '',
    breadcrumbs: [],
    breadcrumbLabel: '404',
    bodyHtml,
    jsonLd: [],
    noindex: true,
    noAds: true,
    canonicalOverride: `${site.siteUrl}/404.html`,
  };
}

export function buildPages(ctx) {
  return [
    homePage(ctx),
    breakEvenPage(ctx),
    loadProfitPage(ctx),
    fuelPage(ctx),
    vanPage(ctx),
    factoringPage(ctx),
    mileagePage(ctx),
    dieselPage(ctx),
    methodologyPage(ctx),
    aboutPage(ctx),
    privacyPage(ctx),
    notFoundPage(ctx),
  ];
}
