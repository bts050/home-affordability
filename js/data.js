/*
 * Reference data for the affordability calculator.
 * EVERY number in this file is an estimate or a dated figure. Re-verify before launch.
 */
(function (root) {
  'use strict';

  // Effective property tax rate on owner-occupied homes (% of home value per year).
  // Source: NAHB analysis of U.S. Census Bureau 2024 ACS 1-year estimates
  // (aggregate real estate taxes paid / aggregate owner-occupied home value), as republished at
  // https://equityapp.crosscountrymortgage.com/content/property-taxes-by-state and summarized at
  // https://eyeonhousing.org/2025/11/property-taxes-by-state-2024/ . Retrieved 2026-12-05.
  // Checked 2026-12-09: all 51 match the CrossCountry table except Vermont, which that table prints as
  // $13 per $1,000; its own top-10 list (and NAHB's ranking) give $13.99, which also fits our VT county data.
  var PROPERTY_TAX_PCT = {
    AL: 0.372, AK: 0.900, AZ: 0.426, AR: 0.541, CA: 0.693, CO: 0.519, CT: 1.355, DE: 0.513,
    DC: 0.632, FL: 0.760, GA: 0.767, HI: 0.308, ID: 0.433, IL: 1.793, IN: 0.756, IA: 1.249,
    KS: 1.201, KY: 0.723, LA: 0.557, ME: 0.903, MD: 0.902, MA: 0.948, MI: 1.129, MN: 0.987,
    MS: 0.541, MO: 0.849, MT: 0.592, NE: 1.379, NV: 0.504, NH: 1.350, NJ: 1.675, NM: 0.610,
    NY: 1.227, NC: 0.624, ND: 0.941, OH: 1.276, OK: 0.780, OR: 0.789, PA: 1.137, RI: 0.997,
    SC: 0.438, SD: 0.998, TN: 0.462, TX: 1.245, UT: 0.452, VT: 1.399, VA: 0.754, WA: 0.737,
    WV: 0.483, WI: 1.188, WY: 0.582
  };

  // Average annual homeowners insurance premium for $400,000 of dwelling coverage.
  // Source: NerdWallet, "The Average Home Insurance Cost in the U.S." (updated 2026-05-06),
  // https://www.nerdwallet.com/article/insurance/average-homeowners-insurance-cost . Retrieved 2026-12-05;
  // re-checked 2026-12-09, all 51 match the page (still dated May 6, 2026).
  // We convert to a % of purchase price (premium / 400,000). That is a rough proxy: premiums track
  // rebuild cost, not land value, so this overstates insurance in high-land-cost areas.
  var INSURANCE_ANNUAL_AT_400K = {
    AL: 4285, AK: 1385, AZ: 3415, AR: 4955, CA: 1820, CO: 3910, CT: 2135, DE: 1365, DC: 1645,
    FL: 2845, GA: 3225, HI: 900, ID: 2195, IL: 3240, IN: 2985, IA: 3765, KS: 5455, KY: 3795,
    LA: 2020, ME: 1525, MD: 2375, MA: 1645, MI: 2415, MN: 3615, MS: 4445, MO: 3805, MT: 3765,
    NE: 6015, NV: 1635, NH: 1500, NJ: 1480, NM: 2800, NY: 1710, NC: 3025, ND: 3510, OH: 2080,
    OK: 7255, OR: 1705, PA: 1720, RI: 2230, SC: 3205, SD: 3965, TN: 4220, TX: 4915, UT: 1810,
    VT: 1170, VA: 2265, WA: 1880, WV: 2465, WI: 2175, WY: 1805
  };

  // 2026 state individual income tax, SINGLE filer: d = standard deduction + personal exemption ($),
  // b = brackets [income over, rate %]. Exemption/dependent CREDITS are ignored (small).
  // Source: Tax Foundation, "State Individual Income Tax Rates and Brackets, 2026" (as of Jan 1, 2026),
  // https://taxfoundation.org/data/all/state/state-income-tax-rates-2026/ . Retrieved 2026-12-09.
  // Married filing jointly: thresholds and deductions are doubled. That is exact for some states
  // (AL, CT, HI, KS, MT, OR) and a close approximation for middle incomes elsewhere.
  // Simplifications: CT's $15,000 exemption phases out by ~$44k, so it's left out; UT's taxpayer
  // credit phases out quickly, so it's left out too. Washington taxes only capital gains: 0 here.
  var NONE = { d: 0, b: [[0, 0]] };
  var STATE_TAX_2026 = {
    AL: { d: 4500, b: [[0, 2], [500, 4], [3000, 5]] },
    AK: NONE,
    AZ: { d: 8350, b: [[0, 2.5]] },
    AR: { d: 2470, b: [[0, 2], [4600, 3.9]] },
    CA: { d: 5540, b: [[0, 1], [11079, 2], [26264, 4], [41452, 6], [57542, 8], [72724, 9.3], [371479, 10.3], [445771, 11.3], [742953, 12.3], [1000000, 13.3]] },
    CO: { d: 16100, b: [[0, 4.4]] },
    CT: { d: 0, b: [[0, 2], [10000, 4.5], [50000, 5.5], [100000, 6], [200000, 6.5], [250000, 6.9], [500000, 6.99]] },
    DE: { d: 3250, b: [[0, 0], [2000, 2.2], [5000, 3.9], [10000, 4.8], [20000, 5.2], [25000, 5.55], [60000, 6.6]] },
    DC: { d: 16100, b: [[0, 4], [10000, 6], [40000, 6.5], [60000, 8.5], [250000, 9.25], [500000, 9.75], [1000000, 10.75]] },
    FL: NONE,
    GA: { d: 12000, b: [[0, 5.19]] },
    HI: { d: 5544, b: [[0, 1.4], [9600, 3.2], [14400, 5.5], [19200, 6.4], [24000, 6.8], [36000, 7.2], [48000, 7.6], [125000, 7.9], [175000, 8.25], [225000, 9], [275000, 10], [325000, 11]] },
    ID: { d: 16100, b: [[0, 0], [4811, 5.3]] },
    IL: { d: 2925, b: [[0, 4.95]] },
    IN: { d: 1000, b: [[0, 2.95]] },
    IA: { d: 16100, b: [[0, 3.8]] },
    KS: { d: 12765, b: [[0, 5.2], [23000, 5.58]] },
    KY: { d: 3360, b: [[0, 3.5]] },
    LA: { d: 12875, b: [[0, 3]] },
    ME: { d: 13650, b: [[0, 5.8], [27399, 6.75], [64849, 7.15]] },
    MD: { d: 6550, b: [[0, 2], [1000, 3], [2000, 4], [3000, 4.75], [100000, 5], [125000, 5.25], [150000, 5.5], [250000, 5.75], [500000, 6.25], [1000000, 6.5]] },
    MA: { d: 4400, b: [[0, 5], [1083150, 9]] },
    MI: { d: 5900, b: [[0, 4.25]] },
    MN: { d: 15300, b: [[0, 5.35], [33310, 6.8], [109430, 7.85], [203150, 9.85]] },
    MS: { d: 8300, b: [[0, 0], [10000, 4]] },
    MO: { d: 16100, b: [[0, 0], [1348, 2], [2696, 2.5], [4044, 3], [5392, 3.5], [6740, 4], [8088, 4.5], [9436, 4.7]] },
    MT: { d: 16100, b: [[0, 4.7], [47500, 5.65]] },
    NE: { d: 8850, b: [[0, 2.46], [4130, 3.51], [24760, 4.55]] },
    NV: NONE,
    NH: NONE,
    NJ: { d: 1000, b: [[0, 1.4], [20000, 1.75], [35000, 3.5], [40000, 5.53], [75000, 6.37], [500000, 8.97], [1000000, 10.75]] },
    NM: { d: 16100, b: [[0, 1.5], [5500, 3.2], [16500, 4.3], [33500, 4.7], [66500, 4.9], [210000, 5.9]] },
    NY: { d: 8000, b: [[0, 3.9], [8500, 4.4], [11700, 5.15], [13900, 5.4], [80650, 5.9], [215400, 6.85], [1077550, 9.65], [5000000, 10.3], [25000000, 10.9]] },
    NC: { d: 12750, b: [[0, 3.99]] },
    ND: { d: 16100, b: [[0, 0], [48475, 1.95], [244825, 2.5]] },
    OH: { d: 2400, b: [[0, 0], [26050, 2.75]] },
    OK: { d: 7350, b: [[0, 0], [3750, 2.5], [4900, 3.5], [7200, 4.5]] },
    OR: { d: 2910, b: [[0, 4.75], [4550, 6.75], [11400, 8.75], [125000, 9.9]] },
    PA: { d: 0, b: [[0, 3.07]] },
    RI: { d: 16450, b: [[0, 3.75], [82050, 4.75], [186450, 5.99]] },
    SC: { d: 8350, b: [[0, 0], [3640, 3], [18230, 6]] },
    SD: NONE,
    TN: NONE,
    TX: NONE,
    UT: { d: 0, b: [[0, 4.5]] },
    VT: { d: 12950, b: [[0, 3.35], [49400, 6.6], [119700, 7.6], [249700, 8.75]] },
    VA: { d: 9680, b: [[0, 2], [3000, 3], [5000, 5], [17000, 5.75]] },
    WA: NONE,
    WV: { d: 2000, b: [[0, 2.22], [10000, 2.96], [25000, 3.33], [40000, 4.44], [60000, 4.82]] },
    WI: { d: 14660, b: [[0, 3.5], [15110, 4.4], [51950, 5.3], [332720, 7.65]] },
    WY: NONE
  };

  // Typical LOCAL income tax (% of wages), only where nearly every resident pays one. Rough.
  // MD: every county levies 2.25-3.3%; IN: every county levies one (Indianapolis 2.02%);
  // PA: local earned income tax, commonly about 1% (Philadelphia 3.75%+ is higher).
  // Source for local rates: Tax Foundation, "Local Income Taxes" (2023), https://taxfoundation.org/local-income-taxes-2023 .
  // Cities with their own tax elsewhere (NYC, Detroit, Columbus, Louisville, Portland...) aren't included:
  // people there should type their own rate.
  var LOCAL_INCOME_TAX_PCT = { MD: 3.0, IN: 1.5, PA: 1.0 };

  // State + typical local income tax in dollars on wages after pre-tax deductions.
  function stateIncomeTax(st, wages, filing) {
    var t = STATE_TAX_2026[st];
    if (!t || !(wages > 0)) return 0;
    var k = filing === 'mfj' ? 2 : 1;
    var taxable = Math.max(0, wages - t.d * k), tax = 0;
    for (var i = 0; i < t.b.length; i++) {
      var lo = t.b[i][0] * k, hi = i + 1 < t.b.length ? t.b[i + 1][0] * k : Infinity;
      if (taxable > lo) tax += (Math.min(taxable, hi) - lo) * t.b[i][1] / 100;
    }
    return tax + wages * (LOCAL_INCOME_TAX_PCT[st] || 0) / 100;
  }
  // The same as an effective % of wages (what the form shows and the estimator uses).
  function stateIncomeTaxPct(st, wages, filing) {
    return wages > 0 ? stateIncomeTax(st, wages, filing) / wages * 100 : 0;
  }

  var STATE_NAMES = {
    AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
    CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia',
    HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas',
    KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts',
    MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
    NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico',
    NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma',
    OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota',
    TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
    WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming'
  };

  // Borrower-paid monthly PMI, annual rate as a share of the loan, by credit score and down payment.
  // Columns: down payment share 3-<5%, 5-<10%, 10-<15%, 15-<20% (below 3% uses the 3% column).
  // Source: Arch Mortgage Insurance rate card (checked 2026-11-17), as reported by The Mortgage Reports,
  // "PMI Rates by Credit Score and Down Payment" (2026-11-24), https://themortgagereports.com/137624/pmi-rates-by-credit-score
  // ESTIMATE: one insurer's standard pricing, not a quote. TODO(verify) before launch.
  var PMI_BY_SCORE = {
    '760+':    [0.0058, 0.0038, 0.0028, 0.0019],
    '740-759': [0.0070, 0.0053, 0.0038, 0.0020],
    '720-739': [0.0087, 0.0066, 0.0046, 0.0023],
    '700-719': [0.0099, 0.0078, 0.0055, 0.0025],
    '680-699': [0.0121, 0.0096, 0.0065, 0.0028],
    '660-679': [0.0154, 0.0128, 0.0090, 0.0038],
    '640-659': [0.0165, 0.0133, 0.0091, 0.0040],
    '620-639': [0.0186, 0.0142, 0.0094, 0.0044]
  };
  var DEFAULT_SCORE = '720-739';
  // Tiers in calc.js format: [[minimum down share, annual rate], ...]
  function pmiTiersFor(score) {
    var r = PMI_BY_SCORE[score] || PMI_BY_SCORE[DEFAULT_SCORE];
    return [[0.15, r[3]], [0.10, r[2]], [0.05, r[1]], [0.03, r[0]]];
  }
  var PMI_TIERS = pmiTiersFor(DEFAULT_SCORE);

  // 2026 federal income tax. Source: IRS, "IRS releases tax inflation adjustments for tax year 2026"
  // (Rev. Proc. 2025-32), https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill
  // Retrieved 2026-12-05; re-checked 2026-12-09, all match. Bracket = [income over, rate].
  var FEDERAL_2026 = {
    single: {
      standardDeduction: 16100,
      brackets: [[0, 0.10], [12400, 0.12], [50400, 0.22], [105700, 0.24], [201775, 0.32], [256225, 0.35], [640600, 0.37]]
    },
    mfj: {
      standardDeduction: 32200,
      brackets: [[0, 0.10], [24800, 0.12], [100800, 0.22], [211400, 0.24], [403550, 0.32], [512450, 0.35], [768700, 0.37]]
    }
  };

  // Payroll taxes 2026. Social Security wage base $184,500: SSA 2026 COLA fact sheet,
  // https://www.ssa.gov/OACT/COLA/cbbdet.html . Additional Medicare 0.9% thresholds are statutory (not indexed).
  var PAYROLL_2026 = {
    ssRate: 0.062, ssWageBase: 184500, medicareRate: 0.0145,
    addlMedicareRate: 0.009, addlMedicareThreshold: { single: 200000, mfj: 250000 }
  };

  // ZIP -> state by 3-digit prefix ranges (USPS). Coarse; only used to pick a state.
  var ZIP3_RANGES = [
    [5, 5, 'NY'], [6, 9, 'PR'], [10, 27, 'MA'], [28, 29, 'RI'], [30, 38, 'NH'], [39, 49, 'ME'],
    [50, 59, 'VT'], [60, 69, 'CT'], [70, 89, 'NJ'], [100, 149, 'NY'], [150, 196, 'PA'],
    [197, 199, 'DE'], [200, 205, 'DC'], [206, 219, 'MD'], [220, 246, 'VA'], [247, 268, 'WV'],
    [270, 289, 'NC'], [290, 299, 'SC'], [300, 319, 'GA'], [320, 349, 'FL'], [350, 369, 'AL'],
    [370, 385, 'TN'], [386, 397, 'MS'], [398, 399, 'GA'], [400, 427, 'KY'], [430, 459, 'OH'],
    [460, 479, 'IN'], [480, 499, 'MI'], [500, 528, 'IA'], [530, 549, 'WI'], [550, 567, 'MN'],
    [569, 569, 'DC'], [570, 577, 'SD'], [580, 588, 'ND'], [590, 599, 'MT'], [600, 629, 'IL'],
    [630, 658, 'MO'], [660, 679, 'KS'], [680, 693, 'NE'], [700, 715, 'LA'], [716, 729, 'AR'],
    [730, 749, 'OK'], [750, 799, 'TX'], [800, 816, 'CO'], [820, 831, 'WY'], [832, 838, 'ID'],
    [840, 847, 'UT'], [850, 865, 'AZ'], [870, 884, 'NM'], [885, 885, 'TX'], [889, 898, 'NV'],
    [900, 961, 'CA'], [967, 968, 'HI'], [970, 979, 'OR'], [980, 994, 'WA'], [995, 999, 'AK']
  ];

  function zipToState(zip) {
    var digits = String(zip || '').replace(/\D/g, '');
    if (digits.length < 3) return null;
    var p = parseInt(digits.slice(0, 3), 10);
    for (var i = 0; i < ZIP3_RANGES.length; i++) {
      var r = ZIP3_RANGES[i];
      if (p >= r[0] && p <= r[1]) return STATE_NAMES[r[2]] ? r[2] : null;
    }
    return null;
  }

  var AffordData = {
    PROPERTY_TAX_PCT: PROPERTY_TAX_PCT,
    INSURANCE_ANNUAL_AT_400K: INSURANCE_ANNUAL_AT_400K,
    STATE_TAX_2026: STATE_TAX_2026,
    LOCAL_INCOME_TAX_PCT: LOCAL_INCOME_TAX_PCT,
    stateIncomeTax: stateIncomeTax,
    stateIncomeTaxPct: stateIncomeTaxPct,
    STATE_NAMES: STATE_NAMES,
    FEDERAL_2026: FEDERAL_2026,
    PAYROLL_2026: PAYROLL_2026,
    PMI_TIERS: PMI_TIERS,
    PMI_BY_SCORE: PMI_BY_SCORE,
    DEFAULT_SCORE: DEFAULT_SCORE,
    pmiTiersFor: pmiTiersFor,
    zipToState: zipToState,
    insurancePct: function (st) { return INSURANCE_ANNUAL_AT_400K[st] / 400000 * 100; }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = AffordData;
  else root.AffordData = AffordData;
})(this);
