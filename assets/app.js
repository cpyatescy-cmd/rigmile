// RigMile UK client-side calculator wiring. Imports the same pure engine used
// by the unit tests and the static build, so browser results and test fixtures
// cannot drift apart. No network calls, no cookies, no tracking.
// Currency: GBP (£). Fuel: pence per litre (ppl), UK MPG, distances in miles.

import {
  PRESETS,
  DEFAULT_CPM,
  HMRC_MILEAGE,
  computeCpm,
  computeBreakEven,
  computeLoadProfit,
  computeFuel,
  computeFactoring,
  computeMileageAllowance,
} from './calc.mjs';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const gbp = (v, digits = 2) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  const sign = n < 0 ? '-' : '';
  return `${sign}£${Math.abs(n).toLocaleString('en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
};

const formatters = {
  gbp: (v) => gbp(v, 2),
  gbp3: (v) => gbp(v, 3),
  gbp0: (v) => gbp(v, 0),
  ppl: (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? `${n.toFixed(2)}p` : '—';
  },
  ppl1: (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? `${n.toFixed(1)}p` : '—';
  },
  num: (v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return '—';
    return Math.round(n).toLocaleString('en-GB');
  },
  num1: (v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return '—';
    return n.toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  },
  pct: (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? `${n.toFixed(1)}%` : '—';
  },
  pct2: (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? `${n.toFixed(2)}%` : '—';
  },
};

function fmt(v, format = 'gbp') {
  return (formatters[format] || formatters.gbp)(v);
}

function getPath(obj, path) {
  return path.split('.').reduce((acc, key) => (acc == null ? undefined : acc[key]), obj);
}

function readFuelLatest() {
  const el = $('#uk-fuel-latest');
  if (!el) return {};
  try {
    return JSON.parse(el.textContent || '{}');
  } catch {
    return {};
  }
}

function nationalDieselPpl() {
  const data = readFuelLatest();
  const p = Number(data.dieselPpl);
  return Number.isFinite(p) && p > 0 ? p : DEFAULT_CPM.dieselPpl;
}

function numFromForm(form, name, fallback = NaN) {
  const el = form.elements[name];
  if (!el) return fallback;
  const raw = String(el.value ?? '').trim().replace(/[£$,\s]/g, '');
  if (raw === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function setField(form, name, value) {
  const el = form.elements[name];
  if (!el) return;
  el.value = value == null ? '' : String(value);
}

function markInvalid(form) {
  let first = null;
  $$('input[type="number"]', form).forEach((input) => {
    const raw = String(input.value ?? '').trim();
    const bad = raw === '' || !Number.isFinite(Number(raw.replace(/[£$,\s]/g, '')));
    if (bad) {
      input.setAttribute('aria-invalid', 'true');
      if (!first) first = input;
    } else {
      input.removeAttribute('aria-invalid');
    }
  });
  return first;
}

function applyOutputs(scope, prefix, result) {
  $$('[data-out]', scope).forEach((el) => {
    const key = el.dataset.out;
    if (!key.startsWith(prefix + '.')) return;
    const path = key.slice(prefix.length + 1);
    const value = getPath(result, path);
    if (value === undefined) return;
    el.textContent = fmt(value, el.dataset.format || 'gbp');
    if (el.dataset.sign === 'profit') {
      const n = Number(value);
      el.classList.toggle('neg', n < 0);
      el.classList.toggle('pos', n > 0);
    }
  });
}

function showError(errorBox, msg) {
  if (!errorBox) return;
  errorBox.textContent = msg;
  errorBox.hidden = false;
}

/* ---------- storage/query helpers ---------- */

function readStored(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStored(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    /* storage disabled — calculator still works */
  }
}

const CPM_NUMERIC_KEYS = [
  'milesPerMonth',
  'mpg',
  'dieselPpl',
  'maintenancePerMile',
  'tiresPerMile',
  'driverPayPerMile',
  'otherPerMile',
  'tollsMonthly',
  'deadheadPct',
  'factoringPct',
  'profitTargetPct',
];

function applyQuery(cpm, params) {
  let touched = false;
  for (const key of Object.keys(DEFAULT_CPM.fixed)) {
    if (params.has('f_' + key)) {
      cpm.fixed[key] = Number(params.get('f_' + key));
      touched = true;
    }
  }
  for (const key of CPM_NUMERIC_KEYS) {
    if (params.has(key)) {
      cpm[key] = Number(params.get(key));
      touched = true;
    }
  }
  return touched;
}

function buildCpmQuery(cpm) {
  const params = new URLSearchParams();
  for (const [key, val] of Object.entries(cpm.fixed || {})) params.set('f_' + key, String(val));
  for (const key of CPM_NUMERIC_KEYS) params.set(key, String(cpm[key]));
  return params;
}

function clonePreset(name, dieselPpl) {
  const base = PRESETS[name] || PRESETS.hgv;
  return {
    ...base,
    fixed: { ...base.fixed },
    dieselPpl: dieselPpl != null ? dieselPpl : base.dieselPpl,
  };
}

/* ---------- cost per mile calculator ---------- */

function readCpmForm(form) {
  const cpm = { fixed: {} };
  for (const key of Object.keys(DEFAULT_CPM.fixed)) cpm.fixed[key] = numFromForm(form, key, NaN);
  for (const key of CPM_NUMERIC_KEYS) cpm[key] = numFromForm(form, key, NaN);
  return cpm;
}

function writeCpmForm(form, cpm) {
  for (const key of Object.keys(DEFAULT_CPM.fixed)) setField(form, key, cpm.fixed ? cpm.fixed[key] : cpm[key]);
  for (const key of CPM_NUMERIC_KEYS) setField(form, key, cpm[key]);
}

function initCpmCalc(form) {
  const calc = form.closest('[data-calc-root]') || form.parentElement;
  const storageKey = form.dataset.storageKey || 'rigmile.cpm.v1';
  const defaultPreset = form.dataset.presetDefault || 'hgv';
  const diesel = nationalDieselPpl();
  const errorBox = $('[data-error]', calc);
  const verdict = $('[data-verdict]', calc);
  const shareBtn = $('[data-share]', calc);
  const resetBtn = $('[data-reset]', calc);
  const presetBtns = $$('[data-preset]', calc);
  let currentPreset = defaultPreset;

  let state = clonePreset(defaultPreset, diesel);

  // Priority: shared URL parameters > saved browser values > preset + latest UK diesel price.
  const params = new URLSearchParams(window.location.search);
  if (applyQuery(state, params)) {
    // state already updated
  } else {
    const stored = readStored(storageKey);
    if (stored && typeof stored === 'object') {
      state = { ...state, ...stored, fixed: { ...state.fixed, ...(stored.fixed || {}) } };
    }
  }

  writeCpmForm(form, state);
  markPreset(presetBtns, currentPreset);

  function markPreset(btns, key) {
    btns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.preset === key ? 'true' : 'false'));
  }

  function render() {
    const input = readCpmForm(form);
    const invalid = $$('input[type="number"]', form).filter((el) => {
      const raw = String(el.value ?? '').trim();
      return raw === '' || !Number.isFinite(Number(raw.replace(/[£$,\s]/g, '')));
    });
    if (invalid.length) {
      invalid.forEach((el) => el.setAttribute('aria-invalid', 'true'));
      showError(errorBox, 'Enter a number in every field. Missing: ' + invalid.map((el) => el.name).join(', ') + '.');
      return;
    }
    $$('input[type="number"]', form).forEach((el) => el.removeAttribute('aria-invalid'));
    try {
      const r = computeCpm(input);
      if (errorBox) errorBox.hidden = true;
      applyOutputs(calc, 'cpm', r);
      if (verdict) {
        verdict.classList.remove('bad');
        verdict.textContent =
          `With ${gbp(r.allInCpm)} all-in cost per mile and ${Number(input.deadheadPct).toFixed(0)}% deadhead, ` +
          `you break even at ${gbp(r.breakEvenPerLoadedMile)} per loaded mile. To keep ` +
          `${Number(input.profitTargetPct).toFixed(0)}% profit after a ${Number(input.factoringPct).toFixed(1)}% factoring fee, ` +
          `quote at least ${gbp(r.minRatePerLoadedMile)} per loaded mile (about ${gbp(Math.round(r.monthlyRevenueTarget))}/month).`;
      }
      writeStored(storageKey, input);
    } catch (err) {
      showError(errorBox, err.message || 'Check your inputs.');
    }
  }

  form.addEventListener('input', render);
  form.addEventListener('change', render);

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      currentPreset = btn.dataset.preset;
      state = clonePreset(currentPreset, diesel);
      writeCpmForm(form, state);
      markPreset(presetBtns, currentPreset);
      render();
    });
  });

  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      currentPreset = defaultPreset;
      state = clonePreset(defaultPreset, diesel);
      writeCpmForm(form, state);
      markPreset(presetBtns, currentPreset);
      render();
    });
  }

  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      const input = readCpmForm(form);
      const query = buildCpmQuery(input).toString();
      const url = `${window.location.origin}${window.location.pathname}?${query}#calculator`;
      try {
        history.replaceState(null, '', `?${query}#calculator`);
      } catch {
        /* ignore */
      }
      let ok = false;
      try {
        await navigator.clipboard.writeText(url);
        ok = true;
      } catch {
        ok = false;
      }
      const original = shareBtn.textContent;
      shareBtn.textContent = ok ? 'Link copied!' : 'Link is in the address bar';
      setTimeout(() => {
        shareBtn.textContent = original;
      }, 1800);
    });
  }

  render();
}

/* ---------- break-even trip calculator ---------- */

function initBreakEvenCalc(form) {
  const calc = form.closest('[data-calc-root]') || form.parentElement;
  const storageKey = form.dataset.storageKey || 'rigmile.breakeven.v1';
  const errorBox = $('[data-error]', calc);
  const verdict = $('[data-verdict]', calc);
  const defaults = {
    costPerMile: 2.63,
    loadedMiles: 300,
    deadheadMiles: 45,
    factoringPct: 3,
    profitTargetPct: 15,
  };
  const names = Object.keys(defaults);
  let state = { ...defaults };
  const params = new URLSearchParams(window.location.search);
  let usedQuery = false;
  names.forEach((k) => {
    if (params.has(k)) {
      state[k] = Number(params.get(k));
      usedQuery = true;
    }
  });
  if (!usedQuery) {
    const stored = readStored(storageKey);
    if (stored) state = { ...state, ...stored };
  }
  names.forEach((k) => setField(form, k, state[k]));

  const render = () => {
    const input = {};
    names.forEach((k) => (input[k] = numFromForm(form, k, NaN)));
    const bad = names.filter((k) => !Number.isFinite(input[k]));
    if (bad.length) {
      markInvalid(form);
      showError(errorBox, 'Enter a number in every field.');
      return;
    }
    $$('input[type="number"]', form).forEach((el) => el.removeAttribute('aria-invalid'));
    try {
      const r = computeBreakEven(input);
      if (errorBox) errorBox.hidden = true;
      applyOutputs(calc, 'be', r);
      if (verdict) {
        verdict.textContent =
          `A ${Math.round(r.totalMiles).toLocaleString('en-GB')}-mile trip costs ${gbp(r.totalCost)}. ` +
          `You break even at ${gbp(r.breakEvenPerLoadedMile)} per loaded mile and should quote at least ` +
          `${gbp(r.minRatePerLoadedMile)}/loaded mile (${gbp(r.revenueTarget)} for the load) ` +
          `to keep ${Number(input.profitTargetPct).toFixed(0)}% after factoring.`;
      }
      writeStored(storageKey, input);
    } catch (err) {
      showError(errorBox, err.message || 'Check your inputs.');
    }
  };
  form.addEventListener('input', render);
  form.addEventListener('change', render);
  render();
}

/* ---------- load profit calculator ---------- */

function initLoadProfitCalc(form) {
  const calc = form.closest('[data-calc-root]') || form.parentElement;
  const storageKey = form.dataset.storageKey || 'rigmile.loadprofit.v1';
  const errorBox = $('[data-error]', calc);
  const verdict = $('[data-verdict]', calc);
  const defaults = {
    payMode: 'rate',
    ratePerLoadedMile: 3.25,
    totalPay: 975,
    loadedMiles: 300,
    deadheadMiles: 45,
    costPerMile: 2.63,
    factoringPct: 3,
  };
  const numericNames = ['ratePerLoadedMile', 'totalPay', 'loadedMiles', 'deadheadMiles', 'costPerMile', 'factoringPct'];

  const stored = readStored(storageKey);
  const state = { ...defaults, ...(stored && typeof stored === 'object' ? stored : {}) };
  setField(form, 'payMode', state.payMode === 'total' ? 'total' : 'rate');
  numericNames.forEach((k) => setField(form, k, state[k]));

  const useCpmBtn = $('[data-use-cpm]', calc);

  function syncPayMode() {
    const mode = form.elements.payMode.value === 'total' ? 'total' : 'rate';
    $$('[data-pay-mode]', form).forEach((wrap) => {
      const show = wrap.dataset.payMode === mode;
      wrap.hidden = !show;
      $$('input', wrap).forEach((inp) => {
        inp.disabled = !show;
      });
    });
  }

  const render = () => {
    syncPayMode();
    const payMode = form.elements.payMode.value === 'total' ? 'total' : 'rate';
    const input = { payMode };
    numericNames.forEach((k) => {
      if (payMode === 'total' && k === 'ratePerLoadedMile') return;
      if (payMode === 'rate' && k === 'totalPay') return;
      input[k] = numFromForm(form, k, NaN);
    });
    const numericBad = Object.values(input).some((v) => typeof v === 'number' && !Number.isFinite(v));
    if (numericBad) {
      showError(errorBox, 'Enter a number in every active field.');
      return;
    }
    try {
      const r = computeLoadProfit(input);
      if (errorBox) errorBox.hidden = true;
      applyOutputs(calc, 'lp', r);
      if (verdict) {
        verdict.classList.toggle('bad', !r.profitable);
        if (r.profitable) {
          verdict.textContent =
            `This load nets ${gbp(r.netProfit)} (${r.marginPct.toFixed(1)}% margin) after ` +
            `${gbp(r.factoringFee)} in factoring fees and ${gbp(r.totalCost)} in operating cost. ` +
            `Your break-even rate on this lane is ${gbp(r.breakEvenRatePerLoadedMile)} per loaded mile.`;
        } else {
          verdict.textContent =
            `This load loses ${gbp(Math.abs(r.netProfit))}. You need at least ` +
            `${gbp(r.breakEvenRatePerLoadedMile)} per loaded mile to cover ${gbp(r.totalCost)} in costs` +
            (r.factoringFee > 0 ? ` plus factoring.` : `.`);
        }
      }
      writeStored(storageKey, input);
    } catch (err) {
      showError(errorBox, err.message || 'Check your inputs.');
    }
  };

  if (useCpmBtn) {
    useCpmBtn.addEventListener('click', () => {
      const saved = readStored('rigmile.cpm.v1') || clonePreset('hgv', nationalDieselPpl());
      try {
        const r = computeCpm(saved);
        setField(form, 'costPerMile', r.allInCpm.toFixed(3));
        if (saved.factoringPct != null) setField(form, 'factoringPct', saved.factoringPct);
        render();
      } catch {
        /* ignore invalid saved state */
      }
    });
  }

  form.addEventListener('input', render);
  form.addEventListener('change', render);
  render();
}

/* ---------- fuel cost calculator ---------- */

function initFuelCalc(form) {
  const calc = form.closest('[data-calc-root]') || form.parentElement;
  const storageKey = form.dataset.storageKey || 'rigmile.fuel.v1';
  const errorBox = $('[data-error]', calc);
  const verdict = $('[data-verdict]', calc);
  const defaults = { dieselPpl: nationalDieselPpl(), mpg: 8, monthlyMiles: 7500 };
  const names = ['dieselPpl', 'mpg', 'monthlyMiles'];
  const stored = readStored(storageKey);
  const state = { ...defaults, ...(stored && typeof stored === 'object' ? stored : {}) };
  names.forEach((k) => setField(form, k, state[k]));

  const render = () => {
    const input = {};
    names.forEach((k) => (input[k] = numFromForm(form, k, NaN)));
    if (names.some((k) => !Number.isFinite(input[k]))) {
      showError(errorBox, 'Enter a number in every field.');
      return;
    }
    try {
      const r = computeFuel({ dieselPpl: input.dieselPpl, mpg: input.mpg, miles: input.monthlyMiles });
      if (errorBox) errorBox.hidden = true;
      applyOutputs(calc, 'fuel', r);
      if (verdict) {
        verdict.textContent =
          `At ${r.dieselPpl.toFixed(2)}p/litre and ${Number(input.mpg).toFixed(1)} UK MPG, fuel costs ` +
          `${gbp(r.fuelCpm, 3)} per mile — ${gbp(r.costPer100Miles)} every 100 miles and ` +
          `${gbp(r.tripCost)} for ${Math.round(input.monthlyMiles).toLocaleString('en-GB')} miles ` +
          `(${Math.round(r.tripLitres).toLocaleString('en-GB')} litres).`;
      }
      writeStored(storageKey, input);
    } catch (err) {
      showError(errorBox, err.message || 'Check your inputs.');
    }
  };
  form.addEventListener('input', render);
  form.addEventListener('change', render);
  render();
}

/* ---------- factoring calculator ---------- */

function initFactoringCalc(form) {
  const calc = form.closest('[data-calc-root]') || form.parentElement;
  const storageKey = form.dataset.storageKey || 'rigmile.factoring.v1';
  const errorBox = $('[data-error]', calc);
  const verdict = $('[data-verdict]', calc);
  const defaults = { invoiceAmount: 10000, feePct: 3, advancePct: 90, daysToPay: 30 };
  const names = Object.keys(defaults);
  const stored = readStored(storageKey);
  const state = { ...defaults, ...(stored && typeof stored === 'object' ? stored : {}) };
  names.forEach((k) => setField(form, k, state[k]));

  const render = () => {
    const input = {};
    names.forEach((k) => (input[k] = numFromForm(form, k, NaN)));
    if (names.some((k) => !Number.isFinite(input[k]))) {
      showError(errorBox, 'Enter a number in every field.');
      return;
    }
    try {
      const r = computeFactoring(input);
      if (errorBox) errorBox.hidden = true;
      applyOutputs(calc, 'fac', r);
      if (verdict) {
        const reserveNote =
          r.reserve >= 0
            ? `You get ${gbp(r.advance)} now and ${gbp(r.reserve)} when the customer pays.`
            : `The ${gbp(Math.abs(r.reserve))} fee is collected separately because the advance rate is ${Number(input.advancePct).toFixed(0)}%.`;
        verdict.textContent =
          `Factoring a ${gbp(r.invoiceAmount)} invoice at ${r.feePct.toFixed(2)}% costs ${gbp(r.fee)}. ${reserveNote} That is about ` +
          `${r.annualizedOnAdvancePct == null ? '—' : r.annualizedOnAdvancePct.toFixed(1) + '%'} annualised on the advance ` +
          `over ${Math.round(r.daysToPay)} days.`;
      }
      writeStored(storageKey, input);
    } catch (err) {
      showError(errorBox, err.message || 'Check your inputs.');
    }
  };
  form.addEventListener('input', render);
  form.addEventListener('change', render);
  render();
}

/* ---------- HMRC mileage allowance calculator ---------- */

function initMileageCalc(form) {
  const calc = form.closest('[data-calc-root]') || form.parentElement;
  const storageKey = form.dataset.storageKey || 'rigmile.mileage.v1';
  const errorBox = $('[data-error]', calc);
  const verdict = $('[data-verdict]', calc);
  const defaults = { businessMiles: 12000 };
  const stored = readStored(storageKey);
  const state = { ...defaults, ...(stored && typeof stored === 'object' ? stored : {}) };
  setField(form, 'businessMiles', state.businessMiles);

  const render = () => {
    const businessMiles = numFromForm(form, 'businessMiles', NaN);
    if (!Number.isFinite(businessMiles)) {
      showError(errorBox, 'Enter your business miles as a number.');
      return;
    }
    try {
      const r = computeMileageAllowance({ businessMiles });
      if (errorBox) errorBox.hidden = true;
      applyOutputs(calc, 'mi', r);
      if (verdict) {
        verdict.textContent =
          `${Math.round(r.businessMiles).toLocaleString('en-GB')} business miles gives a simplified-expenses deduction of ` +
          `${gbp(r.totalAllowance)}: ${Math.round(r.firstMiles).toLocaleString('en-GB')} miles × ${HMRC_MILEAGE.firstRatePpl}p = ${gbp(r.firstAmount)}` +
          (r.remainingMiles > 0
            ? ` plus ${Math.round(r.remainingMiles).toLocaleString('en-GB')} miles × ${HMRC_MILEAGE.afterRatePpl}p = ${gbp(r.remainingAmount)}`
            : '') +
          `. That averages ${r.effectivePpl.toFixed(1)}p per mile.`;
      }
      writeStored(storageKey, { businessMiles });
    } catch (err) {
      showError(errorBox, err.message || 'Check your inputs.');
    }
  };
  form.addEventListener('input', render);
  form.addEventListener('change', render);
  render();
}

/* ---------- boot ---------- */

function boot() {
  $$('form[data-calc="cpm"]').forEach(initCpmCalc);
  $$('form[data-calc="breakeven"]').forEach(initBreakEvenCalc);
  $$('form[data-calc="loadprofit"]').forEach(initLoadProfitCalc);
  $$('form[data-calc="fuel"]').forEach(initFuelCalc);
  $$('form[data-calc="factoring"]').forEach(initFactoringCalc);
  $$('form[data-calc="mileage"]').forEach(initMileageCalc);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
