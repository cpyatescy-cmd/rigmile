// RigMile UK calculation engine. Pure functions, no DOM, no rounding until display.
// Currency: GBP (£). Fuel: pence per litre (ppl), economy in UK MPG (imperial
// gallon = 4.54609 litres), distances in miles. Formulas are documented in
// /methodology/ and covered by tests/calc.test.mjs.

export const LITRES_PER_UK_GALLON = 4.54609;

const num = (v, name, { min = 0, max = Infinity, allowZero = true } = {}) => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[£$,\s]/g, ''));
  if (!Number.isFinite(n)) throw new Error(`${name} must be a number.`);
  if (n < min || (!allowZero && n === 0) || n > max) {
    throw new Error(`${name} is outside the allowed range.`);
  }
  return n;
};

const pct = (v, name) => num(v, name, { max: 100 });

// --- Defaults & presets ---------------------------------------------------
// Illustrative starting points for UK owner-drivers, NOT benchmarks. Replace
// them with your own quotes and records before making decisions.

export const DEFAULT_CPM = Object.freeze({
  fixed: Object.freeze({
    truckPayment: 1850,
    trailerPayment: 420,
    insurance: 680,
    roadTaxPermits: 140,
    tachographSoftware: 45,
    parkingYard: 180,
    overhead: 180,
  }),
  milesPerMonth: 7500,
  mpg: 8,
  dieselPpl: 184.74,
  maintenancePerMile: 0.28,
  tiresPerMile: 0.12,
  driverPayPerMile: 0.65,
  otherPerMile: 0.05,
  tollsMonthly: 120,
  deadheadPct: 12,
  factoringPct: 3,
  profitTargetPct: 15,
});

export const PRESETS = Object.freeze({
  hgv: {
    label: 'Artic HGV owner-driver',
    ...DEFAULT_CPM,
  },
  rigid: {
    label: 'Rigid lorry (18-tonne)',
    fixed: {
      truckPayment: 1450,
      trailerPayment: 0,
      insurance: 620,
      roadTaxPermits: 120,
      tachographSoftware: 40,
      parkingYard: 150,
      overhead: 160,
    },
    milesPerMonth: 6500,
    mpg: 9.5,
    dieselPpl: 184.74,
    maintenancePerMile: 0.24,
    tiresPerMile: 0.1,
    driverPayPerMile: 0.65,
    otherPerMile: 0.05,
    tollsMonthly: 90,
    deadheadPct: 14,
    factoringPct: 3,
    profitTargetPct: 15,
  },
  van: {
    label: 'Self-employed van courier',
    fixed: {
      truckPayment: 420,
      trailerPayment: 0,
      insurance: 160,
      roadTaxPermits: 30,
      tachographSoftware: 25,
      parkingYard: 40,
      overhead: 70,
    },
    milesPerMonth: 2800,
    mpg: 34,
    dieselPpl: 184.74,
    maintenancePerMile: 0.07,
    tiresPerMile: 0.03,
    driverPayPerMile: 0.55,
    otherPerMile: 0.02,
    tollsMonthly: 25,
    deadheadPct: 18,
    factoringPct: 3,
    profitTargetPct: 15,
  },
});

export const FIXED_LABELS = Object.freeze({
  truckPayment: 'Vehicle finance or lease',
  trailerPayment: 'Trailer finance or lease',
  insurance: 'Insurance',
  roadTaxPermits: 'Road tax, O-licence & permits',
  tachographSoftware: 'Tachograph, telematics & software',
  parkingYard: 'Parking, yard & base',
  overhead: 'Accounting, CPC & other overhead',
});

export const VARIABLE_LABELS = Object.freeze({
  maintenance: 'Maintenance & repairs',
  tires: 'Tyres',
  driverPay: 'Your pay (driver wage)',
  other: 'Other variable costs',
  tolls: 'Tolls & crossings',
});

export function normalizeCpmInput(input = {}) {
  const src = input || {};
  const fixedSrc = src.fixed || {};
  const fixed = {};
  for (const key of Object.keys(FIXED_LABELS)) {
    fixed[key] = num(fixedSrc[key] ?? 0, FIXED_LABELS[key]);
  }
  return {
    fixed,
    milesPerMonth: num(src.milesPerMonth, 'Miles per month', { allowZero: false }),
    mpg: num(src.mpg, 'Fuel economy (UK MPG)', { allowZero: false, max: 100 }),
    dieselPpl: num(src.dieselPpl ?? 0, 'Diesel price (pence per litre)'),
    maintenancePerMile: num(src.maintenancePerMile ?? 0, 'Maintenance per mile'),
    tiresPerMile: num(src.tiresPerMile ?? 0, 'Tyres per mile'),
    driverPayPerMile: num(src.driverPayPerMile ?? 0, 'Driver pay per mile'),
    otherPerMile: num(src.otherPerMile ?? 0, 'Other variable cost per mile'),
    tollsMonthly: num(src.tollsMonthly ?? 0, 'Monthly tolls'),
    deadheadPct: pct(src.deadheadPct ?? 0, 'Deadhead %'),
    factoringPct: pct(src.factoringPct ?? 0, 'Factoring fee %'),
    profitTargetPct: pct(src.profitTargetPct ?? 0, 'Profit target %'),
  };
}

/** Fuel cost per mile in GBP from pence-per-litre diesel and UK MPG. */
export function fuelCostPerMile(dieselPpl, mpg) {
  const ppl = num(dieselPpl, 'Diesel price (pence per litre)');
  const m = num(mpg, 'Fuel economy (UK MPG)', { allowZero: false, max: 100 });
  return ((ppl / 100) * LITRES_PER_UK_GALLON) / m;
}

// --- 1. Cost per mile & minimum rate --------------------------------------

export function computeCpm(rawInput) {
  const i = normalizeCpmInput(rawInput);
  const rateDenom = 1 - (i.factoringPct + i.profitTargetPct) / 100;
  if (rateDenom <= 0) {
    throw new Error('Factoring fee % plus profit target % must be less than 100%.');
  }

  const monthlyFixed = Object.values(i.fixed).reduce((a, b) => a + b, 0);
  const fixedCpm = monthlyFixed / i.milesPerMonth;
  const fuelCpm = fuelCostPerMile(i.dieselPpl, i.mpg);
  const tollsCpm = i.tollsMonthly / i.milesPerMonth;
  const variableCpm =
    fuelCpm + i.maintenancePerMile + i.tiresPerMile + i.driverPayPerMile + i.otherPerMile + tollsCpm;
  const allInCpm = fixedCpm + variableCpm;

  const monthlyFuel = fuelCpm * i.milesPerMonth;
  const monthlyVariable = variableCpm * i.milesPerMonth;
  const monthlyTotalCost = monthlyFixed + monthlyVariable;

  const loadedMiles = i.milesPerMonth * (1 - i.deadheadPct / 100);
  if (loadedMiles <= 0) throw new Error('Deadhead % must be less than 100%.');

  const breakEvenPerLoadedMile = monthlyTotalCost / loadedMiles;
  const minRatePerLoadedMile = breakEvenPerLoadedMile / rateDenom;
  const monthlyRevenueTarget = minRatePerLoadedMile * loadedMiles;
  const monthlyFactoringFee = monthlyRevenueTarget * (i.factoringPct / 100);
  const monthlyProfit = monthlyRevenueTarget - monthlyFactoringFee - monthlyTotalCost;

  return {
    monthlyFixed,
    monthlyVariable,
    monthlyTotalCost,
    monthlyFuel,
    fixedCpm,
    fuelCpm,
    variableCpm,
    allInCpm,
    totalMiles: i.milesPerMonth,
    loadedMiles,
    deadheadMiles: i.milesPerMonth - loadedMiles,
    breakEvenPerLoadedMile,
    minRatePerLoadedMile,
    monthlyRevenueTarget,
    monthlyFactoringFee,
    monthlyProfit,
    breakdown: {
      fixed: { label: 'Fixed costs', perMile: fixedCpm, monthly: monthlyFixed },
      fuel: { label: 'Fuel (pence/litre × 4.54609 ÷ UK MPG)', perMile: fuelCpm, monthly: monthlyFuel },
      maintenance: {
        label: VARIABLE_LABELS.maintenance,
        perMile: i.maintenancePerMile,
        monthly: i.maintenancePerMile * i.milesPerMonth,
      },
      tires: { label: VARIABLE_LABELS.tires, perMile: i.tiresPerMile, monthly: i.tiresPerMile * i.milesPerMonth },
      driverPay: {
        label: VARIABLE_LABELS.driverPay,
        perMile: i.driverPayPerMile,
        monthly: i.driverPayPerMile * i.milesPerMonth,
      },
      other: { label: VARIABLE_LABELS.other, perMile: i.otherPerMile, monthly: i.otherPerMile * i.milesPerMonth },
      tolls: { label: VARIABLE_LABELS.tolls, perMile: tollsCpm, monthly: i.tollsMonthly },
    },
  };
}

// --- 2. Break-even rate for a trip ----------------------------------------

export function computeBreakEven(raw = {}) {
  const costPerMile = num(raw.costPerMile, 'Cost per mile');
  const loadedMiles = num(raw.loadedMiles, 'Loaded miles', { allowZero: false });
  const deadheadMiles = num(raw.deadheadMiles ?? 0, 'Deadhead miles');
  const factoringPct = pct(raw.factoringPct ?? 0, 'Factoring fee %');
  const profitTargetPct = pct(raw.profitTargetPct ?? 0, 'Profit target %');
  const rateDenom = 1 - (factoringPct + profitTargetPct) / 100;
  if (rateDenom <= 0) throw new Error('Factoring fee % plus profit target % must be less than 100%.');

  const totalMiles = loadedMiles + deadheadMiles;
  const totalCost = costPerMile * totalMiles;
  const breakEvenPerLoadedMile = totalCost / loadedMiles;
  const minRatePerLoadedMile = breakEvenPerLoadedMile / rateDenom;
  const revenueTarget = minRatePerLoadedMile * loadedMiles;
  const factoringFee = revenueTarget * (factoringPct / 100);
  const profitAtTarget = revenueTarget - factoringFee - totalCost;

  return {
    totalMiles,
    loadedMiles,
    deadheadMiles,
    costPerTotalMile: breakEvenPerLoadedMile,
    totalCost,
    breakEvenPerLoadedMile,
    minRatePerLoadedMile,
    revenueTarget,
    factoringFee,
    profitAtTarget,
  };
}

// --- 3. Load profit ---------------------------------------------------------

export function computeLoadProfit(raw = {}) {
  const payMode = raw.payMode === 'total' ? 'total' : 'rate';
  const loadedMiles = num(raw.loadedMiles, 'Loaded miles', { allowZero: false });
  const deadheadMiles = num(raw.deadheadMiles ?? 0, 'Deadhead miles');
  const costPerMile = num(raw.costPerMile, 'Cost per mile');
  const factoringPct = pct(raw.factoringPct ?? 0, 'Factoring fee %');
  const revenue =
    payMode === 'total'
      ? num(raw.totalPay, 'Total pay')
      : num(raw.ratePerLoadedMile, 'Rate per loaded mile') * loadedMiles;

  const totalMiles = loadedMiles + deadheadMiles;
  const totalCost = costPerMile * totalMiles;
  const factoringFee = revenue * (factoringPct / 100);
  const netProfit = revenue - factoringFee - totalCost;
  const marginPct = revenue > 0 ? (netProfit / revenue) * 100 : 0;
  const profitPerLoadedMile = netProfit / loadedMiles;
  const profitPerTotalMile = totalMiles > 0 ? netProfit / totalMiles : 0;
  const breakEvenRatePerLoadedMile =
    factoringPct < 100 ? totalCost / (loadedMiles * (1 - factoringPct / 100)) : Infinity;

  return {
    payMode,
    revenue,
    totalMiles,
    totalCost,
    factoringFee,
    netProfit,
    marginPct,
    profitPerLoadedMile,
    profitPerTotalMile,
    breakEvenRatePerLoadedMile,
    grossRatePerTotalMile: totalMiles > 0 ? revenue / totalMiles : 0,
    profitable: netProfit > 0,
  };
}

// --- 4. Fuel cost per mile --------------------------------------------------

export function computeFuel(raw = {}) {
  const dieselPpl = num(raw.dieselPpl, 'Diesel price (pence per litre)');
  const mpg = num(raw.mpg, 'Fuel economy (UK MPG)', { allowZero: false, max: 100 });
  const miles = num(raw.miles ?? 0, 'Miles');
  const fuelCpm = fuelCostPerMile(dieselPpl, mpg);
  const gallons = miles / mpg;
  return {
    dieselPpl,
    mpg,
    fuelCpm,
    costPer100Miles: fuelCpm * 100,
    costPer500Miles: fuelCpm * 500,
    costPer1000Miles: fuelCpm * 1000,
    tripCost: fuelCpm * miles,
    tripGallons: gallons,
    tripLitres: gallons * LITRES_PER_UK_GALLON,
    miles,
  };
}

// --- 5. Factoring fee -------------------------------------------------------

export function computeFactoring(raw = {}) {
  const invoiceAmount = num(raw.invoiceAmount, 'Invoice amount');
  const feePct = pct(raw.feePct ?? 0, 'Factor fee %');
  const advancePct = num(raw.advancePct ?? 90, 'Advance rate %', { max: 100 });
  const daysToPay = num(raw.daysToPay ?? 30, 'Days to payment', { allowZero: false });

  const fee = invoiceAmount * (feePct / 100);
  const advance = invoiceAmount * (advancePct / 100);
  const reserve = invoiceAmount - advance - fee;
  const netProceeds = invoiceAmount - fee;
  const annualizedOnAdvancePct = advance > 0 ? (fee / advance) * (365 / daysToPay) * 100 : null;
  const annualizedOnInvoicePct = netProceeds > 0 ? (fee / netProceeds) * (365 / daysToPay) * 100 : null;

  return {
    invoiceAmount,
    feePct,
    advancePct,
    daysToPay,
    fee,
    advance,
    reserve,
    netProceeds,
    annualizedOnAdvancePct,
    annualizedOnInvoicePct,
  };
}

// --- 6. HMRC simplified expenses mileage allowance --------------------------
// Cars and vans only (not motorcycles): 45p per mile for the first 10,000
// business miles in a tax year, 25p per mile thereafter.

export const HMRC_MILEAGE = Object.freeze({
  firstRatePpl: 45,
  afterRatePpl: 25,
  thresholdMiles: 10000,
  taxYear: '2026/27',
  sourceUrl: 'https://www.gov.uk/simplified-expenses-checker',
});

export function computeMileageAllowance(raw = {}) {
  const businessMiles = num(raw.businessMiles, 'Business miles', { allowZero: true });
  const firstRate = num(raw.firstRatePpl ?? HMRC_MILEAGE.firstRatePpl, 'First-tier rate');
  const afterRate = num(raw.afterRatePpl ?? HMRC_MILEAGE.afterRatePpl, 'After-threshold rate');
  const threshold = num(raw.thresholdMiles ?? HMRC_MILEAGE.thresholdMiles, 'Threshold miles');

  const firstMiles = Math.min(businessMiles, threshold);
  const remainingMiles = Math.max(businessMiles - threshold, 0);
  const firstAmount = (firstMiles * firstRate) / 100;
  const remainingAmount = (remainingMiles * afterRate) / 100;
  const totalAllowance = firstAmount + remainingAmount;
  const effectivePpl = businessMiles > 0 ? (totalAllowance / businessMiles) * 100 : 0;

  return {
    businessMiles,
    firstMiles,
    remainingMiles,
    firstAmount,
    remainingAmount,
    totalAllowance,
    effectivePpl,
    taxSavedBasic: totalAllowance * 0.2,
    taxSavedHigher: totalAllowance * 0.4,
  };
}
