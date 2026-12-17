// Reusable HTML builders for RigMile UK calculators, FAQs and SEO snippets.

import { esc, money, fmtDate } from './layout.mjs';
import {
  DEFAULT_CPM,
  PRESETS,
  HMRC_MILEAGE,
  computeCpm,
  computeBreakEven,
  computeLoadProfit,
  computeFuel,
  computeFactoring,
  computeMileageAllowance,
} from './calc.mjs';

/* ---------- form primitives ---------- */

export function fieldHtml({
  formId,
  name,
  label,
  value,
  prefix = '£',
  suffix = '',
  hint = '',
  step = 'any',
  min = '0',
  wide = false,
}) {
  const id = `${formId}-${name}`;
  const wrapClasses = ['input-wrap'];
  if (prefix) wrapClasses.push('has-prefix');
  if (suffix) wrapClasses.push('has-suffix');
  return `<div class="field${wide ? ' wide' : ''}">
        <label for="${esc(id)}">${esc(label)}</label>
        <div class="${wrapClasses.join(' ')}">
          ${prefix ? `<span class="affix" aria-hidden="true">${esc(prefix)}</span>` : ''}
          <input type="number" id="${esc(id)}" name="${esc(name)}" value="${esc(value)}" step="${esc(step)}" min="${esc(min)}" inputmode="decimal" autocomplete="off">
          ${suffix ? `<span class="affix affix-suffix" aria-hidden="true">${esc(suffix)}</span>` : ''}
        </div>
        ${hint ? `<span class="hint">${hint}</span>` : ''}
      </div>`;
}

export function faqHtml(faq, title = 'Frequently asked questions') {
  if (!faq || !faq.length) return '';
  return `<section class="wrap faq" aria-labelledby="faq-heading">
  <h2 id="faq-heading">${esc(title)}</h2>
  ${faq
    .map(
      (f) =>
        `<details><summary>${esc(f.q)}</summary><p>${f.a}</p></details>` // f.a may contain safe HTML links built in-repo
    )
    .join('\n  ')}
</section>`;
}

export function faqLd(faq) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: String(f.a).replace(/<[^>]+>/g, '') },
    })),
  };
}

export function webAppLd({ name, description, url }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name,
    description,
    url,
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Any (web browser)',
    browserRequirements: 'Requires JavaScript for live calculation; example results are shown without it.',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'GBP' },
    inLanguage: 'en-GB',
    publisher: { '@type': 'Organization', name: 'RigMile UK' },
  };
}

export function toolCard({ href, tag, title, desc }) {
  return `<a class="tool-card" href="${href}">
  <span class="tag">${esc(tag)}</span>
  <strong>${esc(title)}</strong>
  <span class="desc">${esc(desc)}</span>
  <span class="go">Open calculator →</span>
</a>`;
}

/* ---------- generic calculator shell ---------- */

function calcShell({ title, topLeft = '', fieldsHtml, resultsHtml, foot = '' }) {
  return `<div class="calc" data-calc-root>
  <div class="calc-top">
    <strong style="font-size:1.02rem">${esc(title)}</strong>
    ${topLeft}
  </div>
  <div class="calc-layout">
    ${fieldsHtml}
    <aside class="results" aria-label="Results">
      ${resultsHtml}
      <div class="error-box" data-error role="alert" hidden></div>
      <div class="verdict" data-verdict aria-live="polite"></div>
      <div class="calc-actions">
        ${foot}
      </div>
      <p class="calc-foot">GBP (£) · UK gallons &amp; miles. Your figures stay in your browser (localStorage) and are never uploaded.</p>
    </aside>
  </div>
</div>`;
}

function outAttr(key, format, sign) {
  return `data-out="${key}"${format ? ` data-format="${format}"` : ''}${sign ? ` data-sign="${sign}"` : ''}`;
}

const outSpan = (key, text, format = 'gbp', sign = '') =>
  `<span ${outAttr(key, format, sign)}>${esc(text)}</span>`;

/* ---------- 1. Cost per mile calculator ---------- */

export function cpmFormHtml({
  formId = 'cpm',
  values,
  presetDefault = 'hgv',
  presetButtons = ['hgv', 'rigid', 'van'],
  storageKey = 'rigmile.cpm.v1',
  diesel,
  previewNote = '',
}) {
  let r;
  try {
    r = computeCpm(values);
  } catch {
    r = computeCpm(DEFAULT_CPM);
  }
  const v = values;
  const dieselDate = diesel ? fmtDate(diesel.latestDate || diesel.date) : '';
  const presetHtml = presetButtons.length
    ? `<div class="presets" role="group" aria-label="Example presets">
      ${presetButtons
        .map(
          (k) =>
            `<button type="button" class="preset-btn" data-preset="${esc(k)}" aria-pressed="${k === presetDefault ? 'true' : 'false'}">${esc(
              PRESETS[k].label
            )}</button>`
        )
        .join('\n      ')}
    </div>`
    : '';

  const fixedFields = Object.keys(DEFAULT_CPM.fixed)
    .map((key) =>
      fieldHtml({
        formId,
        name: key,
        label: {
          truckPayment: 'Vehicle finance or lease',
          trailerPayment: 'Trailer finance or lease',
          insurance: 'Insurance',
          roadTaxPermits: 'Road tax, O-licence & permits',
          tachographSoftware: 'Tachograph, telematics & software',
          parkingYard: 'Parking, yard & base',
          overhead: 'Accounting, CPC & other overhead',
        }[key],
        value: v.fixed[key],
        prefix: '£',
        suffix: '/mo',
      })
    )
    .join('\n      ');

  const fieldsHtml = `<form data-calc="${formId === 'cpm' ? 'cpm' : 'cpm'}" data-storage-key="${esc(storageKey)}" data-preset-default="${esc(
    presetDefault
  )}" novalidate>
    <fieldset class="fieldset">
      <legend>Fixed monthly costs</legend>
      <div class="fields">
      ${fixedFields}
      </div>
    </fieldset>
    <fieldset class="fieldset">
      <legend>Miles, fuel &amp; UK diesel price</legend>
      <div class="fields three">
        ${fieldHtml({
          formId,
          name: 'milesPerMonth',
          label: 'Total miles per month',
          value: v.milesPerMonth,
          prefix: '',
          suffix: 'mi',
          hint: 'Include empty running',
        })}
        ${fieldHtml({
          formId,
          name: 'mpg',
          label: 'Fuel economy',
          value: v.mpg,
          prefix: '',
          suffix: 'MPG',
          hint: 'UK (imperial) MPG',
        })}
        ${fieldHtml({
          formId,
          name: 'dieselPpl',
          label: 'Diesel price',
          value: v.dieselPpl,
          prefix: '',
          suffix: 'p/l',
          step: '0.01',
          hint: diesel ? `UK avg ${diesel.dieselPpl.toFixed(2)}p/l (w/e ${esc(dieselDate)})` : 'pence per litre',
        })}
      </div>
    </fieldset>
    <fieldset class="fieldset">
      <legend>Running costs per mile</legend>
      <div class="fields three">
        ${fieldHtml({ formId, name: 'maintenancePerMile', label: 'Maintenance & repairs', value: v.maintenancePerMile, prefix: '£', suffix: '/mi' })}
        ${fieldHtml({ formId, name: 'tiresPerMile', label: 'Tyres', value: v.tiresPerMile, prefix: '£', suffix: '/mi' })}
        ${fieldHtml({ formId, name: 'driverPayPerMile', label: 'Your pay (wage)', value: v.driverPayPerMile, prefix: '£', suffix: '/mi' })}
        ${fieldHtml({ formId, name: 'otherPerMile', label: 'Other variable costs', value: v.otherPerMile, prefix: '£', suffix: '/mi' })}
        ${fieldHtml({ formId, name: 'tollsMonthly', label: 'Tolls & crossings', value: v.tollsMonthly, prefix: '£', suffix: '/mo' })}
      </div>
    </fieldset>
    <fieldset class="fieldset">
      <legend>Deadhead, factoring &amp; profit</legend>
      <div class="fields three">
        ${fieldHtml({ formId, name: 'deadheadPct', label: 'Empty running (deadhead)', value: v.deadheadPct, prefix: '', suffix: '%' })}
        ${fieldHtml({ formId, name: 'factoringPct', label: 'Factoring fee', value: v.factoringPct, prefix: '', suffix: '%' })}
        ${fieldHtml({ formId, name: 'profitTargetPct', label: 'Profit target', value: v.profitTargetPct, prefix: '', suffix: '%' })}
      </div>
    </fieldset>
  </form>`;

  const breakdownRows = ['fixed', 'fuel', 'maintenance', 'tires', 'driverPay', 'other', 'tolls']
    .map((key) => {
      const row = r.breakdown[key];
      return `<tr>
          <td>${esc(row.label)}</td>
          <td class="num">${outSpan(`cpm.breakdown.${key}.perMile`, money(row.perMile, 3), 'gbp3')}</td>
          <td class="num">${outSpan(`cpm.breakdown.${key}.monthly`, money(row.monthly))}</td>
        </tr>`;
    })
    .join('\n        ');

  const resultsHtml = `<h2>Your results</h2>
      <div class="result-hero">
        <div class="label">Minimum rate to quote per loaded mile</div>
        <div class="value">${outSpan('cpm.minRatePerLoadedMile', money(r.minRatePerLoadedMile))}</div>
      </div>
      <div class="result-grid">
        <div class="result"><div class="label">All-in cost per mile</div><div class="value">${outSpan('cpm.allInCpm', money(r.allInCpm, 3), 'gbp3')}</div></div>
        <div class="result"><div class="label">Break-even / loaded mile</div><div class="value">${outSpan('cpm.breakEvenPerLoadedMile', money(r.breakEvenPerLoadedMile, 3), 'gbp3')}</div></div>
        <div class="result"><div class="label">Fixed cost / mile</div><div class="value">${outSpan('cpm.fixedCpm', money(r.fixedCpm, 3), 'gbp3')}</div></div>
        <div class="result"><div class="label">Variable cost / mile</div><div class="value">${outSpan('cpm.variableCpm', money(r.variableCpm, 3), 'gbp3')}</div></div>
        <div class="result"><div class="label">Fuel cost / mile</div><div class="value">${outSpan('cpm.fuelCpm', money(r.fuelCpm, 3), 'gbp3')}</div></div>
        <div class="result"><div class="label">Loaded miles / month</div><div class="value">${outSpan('cpm.loadedMiles', Math.round(r.loadedMiles).toLocaleString('en-GB'), 'num')}</div></div>
        <div class="result"><div class="label">Total monthly cost</div><div class="value">${outSpan('cpm.monthlyTotalCost', money(r.monthlyTotalCost))}</div></div>
        <div class="result"><div class="label">Revenue target / month</div><div class="value">${outSpan('cpm.monthlyRevenueTarget', money(r.monthlyRevenueTarget), 'gbp')}</div></div>
        <div class="result"><div class="label">Profit at target / month</div><div class="value">${outSpan('cpm.monthlyProfit', money(r.monthlyProfit), 'gbp', 'profit')}</div></div>
        <div class="result"><div class="label">Factoring fee / month</div><div class="value">${outSpan('cpm.monthlyFactoringFee', money(r.monthlyFactoringFee))}</div></div>
      </div>
      <div class="table-wrap compact" style="margin-top:14px">
        <table>
          <thead><tr><th>Cost bucket</th><th class="num">£ / mile</th><th class="num">£ / month</th></tr></thead>
          <tbody>
        ${breakdownRows}
          </tbody>
          <tfoot><tr><td>All-in cost</td><td class="num">${outSpan('cpm.allInCpm', money(r.allInCpm, 3), 'gbp3')}</td><td class="num">${outSpan('cpm.monthlyTotalCost', money(r.monthlyTotalCost))}</td></tr></tfoot>
        </table>
      </div>
      ${previewNote}`;

  const foot = `<button type="button" class="btn btn-primary" data-share>Copy share link</button>
        <button type="button" class="btn" data-reset>Reset to example</button>`;

  return calcShell({
    title: 'Cost per mile & minimum rate calculator',
    topLeft: presetHtml,
    fieldsHtml,
    resultsHtml,
    foot,
  });
}

/* ---------- 2. Break-even trip calculator ---------- */

export function breakEvenFormHtml(diesel) {
  const defaults = { costPerMile: 2.63, loadedMiles: 300, deadheadMiles: 45, factoringPct: 3, profitTargetPct: 15 };
  const r = computeBreakEven(defaults);
  const fieldsHtml = `<form data-calc="breakeven" novalidate>
    <fieldset class="fieldset">
      <legend>The trip</legend>
      <div class="fields">
        ${fieldHtml({ formId: 'be', name: 'costPerMile', label: 'Your all-in cost per mile', value: defaults.costPerMile, prefix: '£', suffix: '/mi', hint: 'From the cost per mile calculator', step: '0.01' })}
        ${fieldHtml({ formId: 'be', name: 'loadedMiles', label: 'Loaded (paid) miles', value: defaults.loadedMiles, prefix: '', suffix: 'mi' })}
        ${fieldHtml({ formId: 'be', name: 'deadheadMiles', label: 'Empty / deadhead miles', value: defaults.deadheadMiles, prefix: '', suffix: 'mi' })}
      </div>
    </fieldset>
    <fieldset class="fieldset">
      <legend>Factoring &amp; margin</legend>
      <div class="fields">
        ${fieldHtml({ formId: 'be', name: 'factoringPct', label: 'Factoring fee', value: defaults.factoringPct, prefix: '', suffix: '%' })}
        ${fieldHtml({ formId: 'be', name: 'profitTargetPct', label: 'Profit target', value: defaults.profitTargetPct, prefix: '', suffix: '%' })}
      </div>
    </fieldset>
  </form>`;
  const resultsHtml = `<h2>Load rate check</h2>
      <div class="result-hero">
        <div class="label">Minimum rate per loaded mile</div>
        <div class="value">${outSpan('be.minRatePerLoadedMile', money(r.minRatePerLoadedMile))}</div>
      </div>
      <div class="result-grid">
        <div class="result"><div class="label">Break-even / loaded mile</div><div class="value">${outSpan('be.breakEvenPerLoadedMile', money(r.breakEvenPerLoadedMile, 3), 'gbp3')}</div></div>
        <div class="result"><div class="label">Total trip cost</div><div class="value">${outSpan('be.totalCost', money(r.totalCost))}</div></div>
        <div class="result"><div class="label">Total miles</div><div class="value">${outSpan('be.totalMiles', Math.round(r.totalMiles).toLocaleString('en-GB'), 'num')}</div></div>
        <div class="result"><div class="label">Revenue target for load</div><div class="value">${outSpan('be.revenueTarget', money(r.revenueTarget))}</div></div>
        <div class="result"><div class="label">Factoring fee at target</div><div class="value">${outSpan('be.factoringFee', money(r.factoringFee))}</div></div>
        <div class="result"><div class="label">Profit at target</div><div class="value">${outSpan('be.profitAtTarget', money(r.profitAtTarget), 'gbp', 'profit')}</div></div>
      </div>`;
  return calcShell({
    title: 'Break-even rate calculator',
    fieldsHtml,
    resultsHtml,
    foot: '',
    note: diesel,
  });
}

/* ---------- 3. Load profit calculator ---------- */

export function loadProfitFormHtml() {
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
  const fieldsHtml = `<form data-calc="loadprofit" novalidate>
    <fieldset class="fieldset">
      <legend>The load</legend>
      <div class="fields">
        <div class="field wide">
          <label for="lp-payMode">How is the load priced?</label>
          <select id="lp-payMode" name="payMode">
            <option value="rate" selected>Rate per loaded mile (£/mile)</option>
            <option value="total">Fixed total pay for the load (£)</option>
          </select>
        </div>
        <div class="field" data-pay-mode="rate">
          <label for="lp-ratePerLoadedMile">Rate per loaded mile</label>
          <div class="input-wrap has-prefix"><span class="affix" aria-hidden="true">£</span>
            <input type="number" id="lp-ratePerLoadedMile" name="ratePerLoadedMile" value="${defaults.ratePerLoadedMile}" step="0.01" min="0" inputmode="decimal" autocomplete="off">
            <span class="affix affix-suffix" aria-hidden="true">/mi</span>
          </div>
        </div>
        <div class="field" data-pay-mode="total" hidden>
          <label for="lp-totalPay">Total pay for the load</label>
          <div class="input-wrap has-prefix"><span class="affix" aria-hidden="true">£</span>
            <input type="number" id="lp-totalPay" name="totalPay" value="${defaults.totalPay}" step="0.01" min="0" inputmode="decimal" autocomplete="off" disabled>
          </div>
        </div>
        ${fieldHtml({ formId: 'lp', name: 'loadedMiles', label: 'Loaded (paid) miles', value: defaults.loadedMiles, prefix: '', suffix: 'mi' })}
        ${fieldHtml({ formId: 'lp', name: 'deadheadMiles', label: 'Empty / deadhead miles', value: defaults.deadheadMiles, prefix: '', suffix: 'mi' })}
      </div>
    </fieldset>
    <fieldset class="fieldset">
      <legend>Your costs</legend>
      <div class="fields">
        ${fieldHtml({ formId: 'lp', name: 'costPerMile', label: 'Your all-in cost per mile', value: defaults.costPerMile, prefix: '£', suffix: '/mi', step: '0.01' })}
        ${fieldHtml({ formId: 'lp', name: 'factoringPct', label: 'Factoring fee', value: defaults.factoringPct, prefix: '', suffix: '%' })}
      </div>
    </fieldset>
  </form>`;
  const resultsHtml = `<h2>Load result</h2>
      <div class="result-hero">
        <div class="label">Net profit on this load</div>
        <div class="value">${outSpan('lp.netProfit', money(r.netProfit), 'gbp', 'profit')}</div>
      </div>
      <div class="result-grid">
        <div class="result"><div class="label">Gross revenue</div><div class="value">${outSpan('lp.revenue', money(r.revenue))}</div></div>
        <div class="result"><div class="label">Operating cost</div><div class="value">${outSpan('lp.totalCost', money(r.totalCost))}</div></div>
        <div class="result"><div class="label">Factoring fee</div><div class="value">${outSpan('lp.factoringFee', money(r.factoringFee))}</div></div>
        <div class="result"><div class="label">Break-even / loaded mile</div><div class="value">${outSpan('lp.breakEvenRatePerLoadedMile', money(r.breakEvenRatePerLoadedMile, 3), 'gbp3')}</div></div>
        <div class="result"><div class="label">Profit / loaded mile</div><div class="value">${outSpan('lp.profitPerLoadedMile', money(r.profitPerLoadedMile))}</div></div>
        <div class="result"><div class="label">Profit / total mile</div><div class="value">${outSpan('lp.profitPerTotalMile', money(r.profitPerTotalMile))}</div></div>
        <div class="result"><div class="label">Gross rate / total mile</div><div class="value">${outSpan('lp.grossRatePerTotalMile', money(r.grossRatePerTotalMile, 3), 'gbp3')}</div></div>
        <div class="result"><div class="label">Total miles</div><div class="value">${outSpan('lp.totalMiles', Math.round(r.totalMiles).toLocaleString('en-GB'), 'num')}</div></div>
        <div class="result"><div class="label">Net margin</div><div class="value">${outSpan('lp.marginPct', r.marginPct.toFixed(1) + '%', 'pct')}</div></div>
      </div>`;
  const foot = `<button type="button" class="btn" data-use-cpm>Use my saved cost per mile</button>`;
  return calcShell({ title: 'Load profit calculator', fieldsHtml, resultsHtml, foot });
}

/* ---------- 4. Fuel cost calculator ---------- */

export function fuelFormHtml(diesel) {
  const defaults = { dieselPpl: diesel.latest.dieselPpl, mpg: 8, monthlyMiles: 7500 };
  const r = computeFuel({ dieselPpl: defaults.dieselPpl, mpg: defaults.mpg, miles: defaults.monthlyMiles });
  const fieldsHtml = `<form data-calc="fuel" novalidate>
    <fieldset class="fieldset">
      <legend>Diesel price &amp; economy</legend>
      <div class="fields">
        ${fieldHtml({ formId: 'fuel', name: 'dieselPpl', label: 'Diesel price', value: defaults.dieselPpl, prefix: '', suffix: 'p/l', step: '0.01', hint: `Latest UK average: ${diesel.latest.dieselPpl.toFixed(2)}p/l (w/e ${esc(fmtDate(diesel.latestDate))})` })}
        ${fieldHtml({ formId: 'fuel', name: 'mpg', label: 'Fuel economy (UK MPG)', value: defaults.mpg, prefix: '', suffix: 'MPG', hint: 'UK imperial gallons' })}
        ${fieldHtml({ formId: 'fuel', name: 'monthlyMiles', label: 'Miles to price', value: defaults.monthlyMiles, prefix: '', suffix: 'mi', hint: 'e.g. one month of running', wide: true })}
      </div>
    </fieldset>
  </form>`;
  const resultsHtml = `<h2>Fuel cost</h2>
      <div class="result-hero">
        <div class="label">Fuel cost per mile</div>
        <div class="value">${outSpan('fuel.fuelCpm', money(r.fuelCpm, 3), 'gbp3')}</div>
      </div>
      <div class="result-grid">
        <div class="result"><div class="label">Cost per 100 miles</div><div class="value">${outSpan('fuel.costPer100Miles', money(r.costPer100Miles))}</div></div>
        <div class="result"><div class="label">Cost per 1,000 miles</div><div class="value">${outSpan('fuel.costPer1000Miles', money(r.costPer1000Miles))}</div></div>
        <div class="result"><div class="label">Cost for your mileage</div><div class="value">${outSpan('fuel.tripCost', money(r.tripCost))}</div></div>
        <div class="result"><div class="label">Litres needed</div><div class="value">${outSpan('fuel.tripLitres', Math.round(r.tripLitres).toLocaleString('en-GB') + ' L', 'num')}</div></div>
        <div class="result"><div class="label">UK gallons needed</div><div class="value">${outSpan('fuel.tripGallons', r.tripGallons.toFixed(1), 'num1')}</div></div>
      </div>`;
  return calcShell({ title: 'Fuel cost per mile calculator', fieldsHtml, resultsHtml, foot: '' });
}

/* ---------- 5. Factoring fee calculator ---------- */

export function factoringFormHtml() {
  const defaults = { invoiceAmount: 10000, feePct: 3, advancePct: 90, daysToPay: 30 };
  const r = computeFactoring(defaults);
  const fieldsHtml = `<form data-calc="factoring" novalidate>
    <fieldset class="fieldset">
      <legend>Invoice &amp; terms</legend>
      <div class="fields">
        ${fieldHtml({ formId: 'fac', name: 'invoiceAmount', label: 'Invoice amount', value: defaults.invoiceAmount, prefix: '£', step: '0.01' })}
        ${fieldHtml({ formId: 'fac', name: 'feePct', label: 'Factor fee', value: defaults.feePct, prefix: '', suffix: '%', hint: 'Usually 1–5% of invoice value', step: '0.01' })}
        ${fieldHtml({ formId: 'fac', name: 'advancePct', label: 'Advance rate', value: defaults.advancePct, prefix: '', suffix: '%', hint: 'Typically 80–90% up front' })}
        ${fieldHtml({ formId: 'fac', name: 'daysToPay', label: 'Days until customer pays', value: defaults.daysToPay, prefix: '', suffix: 'days' })}
      </div>
    </fieldset>
  </form>`;
  const resultsHtml = `<h2>Factoring cost</h2>
      <div class="result-hero">
        <div class="label">Factoring fee</div>
        <div class="value">${outSpan('fac.fee', money(r.fee))}</div>
      </div>
      <div class="result-grid">
        <div class="result"><div class="label">Cash advance now</div><div class="value">${outSpan('fac.advance', money(r.advance))}</div></div>
        <div class="result"><div class="label">Reserve released later</div><div class="value">${outSpan('fac.reserve', money(r.reserve))}</div></div>
        <div class="result"><div class="label">Total net proceeds</div><div class="value">${outSpan('fac.netProceeds', money(r.netProceeds))}</div></div>
        <div class="result"><div class="label">Cost of advance (annualised)</div><div class="value">${outSpan('fac.annualizedOnAdvancePct', r.annualizedOnAdvancePct.toFixed(1) + '%', 'pct')}</div></div>
        <div class="result"><div class="label">Cost on invoice (annualised)</div><div class="value">${outSpan('fac.annualizedOnInvoicePct', r.annualizedOnInvoicePct.toFixed(1) + '%', 'pct')}</div></div>
        <div class="result"><div class="label">Invoice value</div><div class="value">${outSpan('fac.invoiceAmount', money(r.invoiceAmount))}</div></div>
      </div>`;
  return calcShell({ title: 'Freight factoring fee calculator', fieldsHtml, resultsHtml, foot: '' });
}

/* ---------- 6. HMRC mileage allowance calculator ---------- */

export function mileageFormHtml() {
  const defaults = { businessMiles: 12000 };
  const r = computeMileageAllowance(defaults);
  const fieldsHtml = `<form data-calc="mileage" novalidate>
    <fieldset class="fieldset">
      <legend>Business miles in the tax year</legend>
      <div class="fields">
        ${fieldHtml({ formId: 'mi', name: 'businessMiles', label: 'Business miles (car or van)', value: defaults.businessMiles, prefix: '', suffix: 'mi', hint: 'Tax year 2026/27 · cars and vans only, not motorcycles', wide: true })}
      </div>
    </fieldset>
  </form>`;
  const resultsHtml = `<h2>Mileage allowance</h2>
      <div class="result-hero">
        <div class="label">Simplified-expenses deduction</div>
        <div class="value">${outSpan('mi.totalAllowance', money(r.totalAllowance))}</div>
      </div>
      <div class="result-grid">
        <div class="result"><div class="label">First ${(10000).toLocaleString('en-GB')} miles × ${HMRC_MILEAGE.firstRatePpl}p</div><div class="value">${outSpan('mi.firstAmount', money(r.firstAmount))}</div></div>
        <div class="result"><div class="label">Miles over 10,000 × ${HMRC_MILEAGE.afterRatePpl}p</div><div class="value">${outSpan('mi.remainingAmount', money(r.remainingAmount))}</div></div>
        <div class="result"><div class="label">Miles at first rate</div><div class="value">${outSpan('mi.firstMiles', Math.round(r.firstMiles).toLocaleString('en-GB'), 'num')}</div></div>
        <div class="result"><div class="label">Miles at lower rate</div><div class="value">${outSpan('mi.remainingMiles', Math.round(r.remainingMiles).toLocaleString('en-GB'), 'num')}</div></div>
        <div class="result"><div class="label">Effective rate per mile</div><div class="value">${outSpan('mi.effectivePpl', r.effectivePpl.toFixed(1) + 'p', 'ppl1')}</div></div>
        <div class="result"><div class="label">Income tax saved at 20%*</div><div class="value">${outSpan('mi.taxSavedBasic', money(r.taxSavedBasic))}</div></div>
        <div class="result"><div class="label">Income tax saved at 40%*</div><div class="value">${outSpan('mi.taxSavedHigher', money(r.taxSavedHigher))}</div></div>
      </div>`;
  return calcShell({ title: 'HMRC mileage allowance calculator', fieldsHtml, resultsHtml, foot: '' });
}
