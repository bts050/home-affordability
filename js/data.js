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
  // TODO(verify): pull directly from Census ACS tables B25090 / B25082 before launch.
  var PROPERTY_TAX_PCT = {
    AL: 0.372, AK: 0.900, AZ: 0.426, AR: 0.541, CA: 0.693, CO: 0.519, CT: 1.355, DE: 0.513,
    DC: 0.632, FL: 0.760, GA: 0.767, HI: 0.308, ID: 0.433, IL: 1.793, IN: 0.756, IA: 1.249,
    KS: 1.201, KY: 0.723, LA: 0.557, ME: 0.903, MD: 0.902, MA: 0.948, MI: 1.129, MN: 0.987,
    MS: 0.541, MO: 0.849, MT: 0.592, NE: 1.379, NV: 0.504, NH: 1.350, NJ: 1.675, NM: 0.610,
    NY: 1.227, NC: 0.624, ND: 0.941, OH: 1.276, OK: 0.780, OR: 0.789, PA: 1.137, RI: 0.997,
    SC: 0.438, SD: 0.998, TN: 0.462, TX: 1.245, UT: 0.452, VT: 1.300, VA: 0.754, WA: 0.737,
    WV: 0.483, WI: 1.188, WY: 0.582
  };

  // Average annual homeowners insurance premium for $400,000 of dwelling coverage.
  // Source: NerdWallet, "The Average Home Insurance Cost in the U.S." (updated 2026-05-06),
  // https://www.nerdwallet.com/article/insurance/average-homeowners-insurance-cost . Retrieved 2026-12-05.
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

  // ROUGH flat state (+ typical local) income tax rate, % of wages after pre-tax deductions.
  // Hand-maintained approximation of a middle-income effective rate, NOT the real bracket schedule.
  // TODO(verify): replace with real 2026 state brackets (e.g. https://taxfoundation.org/data/all/state/2026-tax-brackets/).
  var STATE_INCOME_TAX_PCT = {
    AL: 4.0, AK: 0, AZ: 2.5, AR: 3.9, CA: 6.0, CO: 4.4, CT: 5.0, DE: 5.0, DC: 6.0, FL: 0,
    GA: 5.2, HI: 7.0, ID: 5.3, IL: 4.95, IN: 4.0, IA: 3.8, KS: 5.2, KY: 4.0, LA: 3.0, ME: 6.0,
    MD: 7.0, MA: 5.0, MI: 4.25, MN: 6.5, MS: 4.0, MO: 4.7, MT: 5.9, NE: 5.2, NV: 0, NH: 0,
    NJ: 4.5, NM: 4.5, NY: 6.0, NC: 4.0, ND: 1.95, OH: 4.0, OK: 4.75, OR: 8.0, PA: 4.0, RI: 4.75,
    SC: 5.5, SD: 0, TN: 0, TX: 0, UT: 4.5, VT: 6.0, VA: 5.5, WA: 0, WV: 4.8, WI: 5.3, WY: 0
  };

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
  // Retrieved 2026-12-05. Bracket = [income over, rate].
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
    STATE_INCOME_TAX_PCT: STATE_INCOME_TAX_PCT,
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
