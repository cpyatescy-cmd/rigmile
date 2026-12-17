import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CPM,
  PRESETS,
  LITRES_PER_UK_GALLON,
  computeCpm,
  computeBreakEven,
  computeLoadProfit,
  computeFuel,
  computeFactoring,
  computeMileageAllowance,
  fuelCostPerMile,
  normalizeCpmInput,
} from '../src/calc.mjs';

const close = (actual, expected, eps = 1e-9, msg = '') =>
  assert.ok(Math.abs(actual - expected) <= eps, `${msg} expected ${expected}, got ${actual}`);

test('fuel cost per mile uses UK gallons and pence per litre', () => {
  // £1.8474/litre, 8 UK MPG -> 1.8474 * 4.54609 / 8 = £1.04978.../mile
  close(fuelCostPerMile(184.74, 8), (1.8474 * 4.54609) / 8);
  close(fuelCostPerMile(100, 10), (1 * 4.54609) / 10);
  close(LITRES_PER_UK_GALLON, 4.54609);
});

test('default HGV owner-driver cost per mile matches hand calculation', () => {
  const r = computeCpm(DEFAULT_CPM);
  // Fixed: 1850+420+680+140+45+180+180 = 3495; 3495/7500 = 0.466
  close(r.monthlyFixed, 3495);
  close(r.fixedCpm, 3495 / 7500);
  const fuel = (1.8474 * 4.54609) / 8;
  close(r.fuelCpm, fuel);
  const variable = fuel + 0.28 + 0.12 + 0.65 + 0.05 + 120 / 7500;
  close(r.variableCpm, variable);
  const allIn = 3495 / 7500 + variable;
  close(r.allInCpm, allIn);
  close(r.monthlyTotalCost, allIn * 7500);
  // Loaded miles = 7500 * 0.88 = 6600
  close(r.loadedMiles, 6600);
  close(r.breakEvenPerLoadedMile, (allIn * 7500) / 6600);
  // Minimum rate = break-even / (1 - .03 - .15) = /0.82
  close(r.minRatePerLoadedMile, (allIn * 7500) / 6600 / 0.82);
  close(r.monthlyRevenueTarget, r.minRatePerLoadedMile * 6600);
  // Profit at target must equal 15% of revenue by construction
  close(r.monthlyProfit, r.monthlyRevenueTarget * 0.15, 1e-6);
  close(r.monthlyFactoringFee, r.monthlyRevenueTarget * 0.03, 1e-6);
});

test('breakdown rows sum to all-in cost per mile and monthly total', () => {
  for (const key of Object.keys(PRESETS)) {
    const r = computeCpm(PRESETS[key]);
    const rows = Object.values(r.breakdown);
    close(rows.reduce((s, x) => s + x.perMile, 0), r.allInCpm, 1e-9, key);
    close(rows.reduce((s, x) => s + x.monthly, 0), r.monthlyTotalCost, 1e-6, key);
  }
});

test('presets are valid UK examples and produce positive rates', () => {
  for (const [key, preset] of Object.entries(PRESETS)) {
    const r = computeCpm(preset);
    assert.ok(r.allInCpm > 0.5 && r.allInCpm < 6, `${key} all-in CPM sane`);
    assert.ok(r.minRatePerLoadedMile > r.breakEvenPerLoadedMile, `${key} min rate > break-even`);
  }
  // Van courier should be cheaper per mile than an artic HGV at these examples
  assert.ok(computeCpm(PRESETS.van).allInCpm < computeCpm(PRESETS.hgv).allInCpm);
});

test('zero deadhead and zero factoring/profit yields min rate = all-in CPM', () => {
  const r = computeCpm({
    ...DEFAULT_CPM,
    deadheadPct: 0,
    factoringPct: 0,
    profitTargetPct: 0,
  });
  close(r.breakEvenPerLoadedMile, r.allInCpm, 1e-9);
  close(r.minRatePerLoadedMile, r.allInCpm, 1e-9);
  close(r.monthlyProfit, 0, 1e-6);
});

test('invalid inputs throw clear errors', () => {
  assert.throws(() => computeCpm({ ...DEFAULT_CPM, milesPerMonth: 0 }), /Miles per month/);
  assert.throws(() => computeCpm({ ...DEFAULT_CPM, mpg: 0 }), /UK MPG/);
  assert.throws(() => computeCpm({ ...DEFAULT_CPM, deadheadPct: 100 }), /Deadhead/);
  assert.throws(() => computeCpm({ ...DEFAULT_CPM, factoringPct: 70, profitTargetPct: 40 }), /less than 100/);
  assert.throws(
    () => computeCpm({ ...DEFAULT_CPM, fixed: { ...DEFAULT_CPM.fixed, insurance: -5 } }),
    /Insurance/
  );
  assert.throws(() => normalizeCpmInput({ ...DEFAULT_CPM, dieselPpl: 'abc' }), /Diesel price/);
});

test('break-even trip calculation in GBP', () => {
  // £2.00/mile cost, 500 loaded + 100 deadhead = 600 miles -> cost £1,200.
  // Break-even per loaded mile = 1200 / 500 = £2.40.
  const r = computeBreakEven({
    costPerMile: 2,
    loadedMiles: 500,
    deadheadMiles: 100,
    factoringPct: 3,
    profitTargetPct: 15,
  });
  close(r.totalMiles, 600);
  close(r.totalCost, 1200);
  close(r.breakEvenPerLoadedMile, 2.4);
  close(r.minRatePerLoadedMile, 2.4 / 0.82);
  close(r.profitAtTarget, r.revenueTarget * 0.15, 1e-6);
  assert.throws(() => computeBreakEven({ costPerMile: 2, loadedMiles: 0 }), /Loaded miles/);
});

test('load profit: profitable and unprofitable loads', () => {
  const good = computeLoadProfit({
    payMode: 'rate',
    ratePerLoadedMile: 3.5,
    loadedMiles: 500,
    deadheadMiles: 100,
    costPerMile: 2.4,
    factoringPct: 3,
  });
  close(good.revenue, 1750);
  close(good.totalMiles, 600);
  close(good.totalCost, 1440);
  close(good.factoringFee, 52.5);
  close(good.netProfit, 1750 - 52.5 - 1440);
  close(good.profitPerLoadedMile, (1750 - 52.5 - 1440) / 500);
  close(good.marginPct, ((1750 - 52.5 - 1440) / 1750) * 100);
  assert.equal(good.profitable, true);

  const bad = computeLoadProfit({
    payMode: 'rate',
    ratePerLoadedMile: 2.0,
    loadedMiles: 500,
    deadheadMiles: 100,
    costPerMile: 2.4,
  });
  assert.equal(bad.profitable, false);
  assert.ok(bad.netProfit < 0);

  // Total-pay mode: £1,500 flat for 500 loaded miles = £3.00/loaded mile.
  const flat = computeLoadProfit({
    payMode: 'total',
    totalPay: 1500,
    loadedMiles: 500,
    deadheadMiles: 0,
    costPerMile: 2.0,
  });
  close(flat.revenue, 1500);
  close(flat.grossRatePerTotalMile, 3);
  close(flat.netProfit, 500);
});

test('load profit break-even rate accounts for factoring fee', () => {
  const r = computeLoadProfit({
    payMode: 'rate',
    ratePerLoadedMile: 2.5,
    loadedMiles: 400,
    deadheadMiles: 0,
    costPerMile: 2.0,
    factoringPct: 4,
  });
  // Break-even rate B: B*400*(1-0.04) = 800 -> B = 2.083333...
  close(r.breakEvenRatePerLoadedMile, 800 / (400 * 0.96));
  const zero = computeLoadProfit({
    payMode: 'rate',
    ratePerLoadedMile: r.breakEvenRatePerLoadedMile,
    loadedMiles: 400,
    deadheadMiles: 0,
    costPerMile: 2.0,
    factoringPct: 4,
  });
  close(zero.netProfit, 0, 1e-9);
});

test('fuel cost per mile calculator', () => {
  const r = computeFuel({ dieselPpl: 150, mpg: 10, miles: 250 });
  // £1.50/l, 10 UK MPG -> 1.5*4.54609/10 = £0.6819135/mile
  const cpm = (1.5 * 4.54609) / 10;
  close(r.fuelCpm, cpm);
  close(r.costPer100Miles, cpm * 100);
  close(r.costPer1000Miles, cpm * 1000);
  close(r.tripCost, cpm * 250);
  close(r.tripGallons, 25);
  close(r.tripLitres, 25 * 4.54609);
  assert.throws(() => computeFuel({ dieselPpl: 150, mpg: 0 }), /UK MPG/);
});

test('factoring fee math in GBP', () => {
  const r = computeFactoring({ invoiceAmount: 10000, feePct: 3, advancePct: 90, daysToPay: 30 });
  close(r.fee, 300);
  close(r.advance, 9000);
  close(r.reserve, 700);
  close(r.netProceeds, 9700);
  close(r.annualizedOnAdvancePct, (300 / 9000) * (365 / 30) * 100, 1e-9);
  close(r.annualizedOnInvoicePct, (300 / 9700) * (365 / 30) * 100, 1e-9);
  const full = computeFactoring({ invoiceAmount: 1000, feePct: 2, advancePct: 100, daysToPay: 30 });
  close(full.reserve, -20);
});

test('HMRC mileage allowance: 45p first 10,000 miles, 25p after', () => {
  const a = computeMileageAllowance({ businessMiles: 8000 });
  close(a.firstMiles, 8000);
  close(a.remainingMiles, 0);
  close(a.totalAllowance, 8000 * 0.45);
  close(a.effectivePpl, 45);
  close(a.taxSavedBasic, 8000 * 0.45 * 0.2);
  close(a.taxSavedHigher, 8000 * 0.45 * 0.4);

  const b = computeMileageAllowance({ businessMiles: 12000 });
  close(b.firstMiles, 10000);
  close(b.remainingMiles, 2000);
  close(b.firstAmount, 4500);
  close(b.remainingAmount, 500);
  close(b.totalAllowance, 5000);
  close(b.effectivePpl, (5000 / 12000) * 100);
  // Above 10,000 miles each extra mile is worth 25p
  const c = computeMileageAllowance({ businessMiles: 12001 });
  close(c.totalAllowance, 5000.25);

  const zero = computeMileageAllowance({ businessMiles: 0 });
  close(zero.totalAllowance, 0);
  close(zero.effectivePpl, 0);
  assert.throws(() => computeMileageAllowance({ businessMiles: -1 }), /Business miles/);
});
