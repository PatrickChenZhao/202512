/**
 * NZ logic:
 * - Primary income: progressive individual tax rates (M-style annual income tax logic)
 * - Secondary income: a flat secondary tax rate based on estimated TOTAL annual income
 *   and corresponding secondary tax code (SB/S/SH/ST/SA) per IRD guidance.
 *
 * Note: This does NOT include ACC earners' levy, student loan, KiwiSaver, IETC, etc.
 */

// Main (individual) tax brackets shown on IRD pages (current structure: 15,600 / 53,500 / 78,100 / 180,000).
const NZ_MAIN_BRACKETS = [
  { from: 0, to: 15600, rate: 0.105 },
  { from: 15600, to: 53500, rate: 0.175 },
  { from: 53500, to: 78100, rate: 0.30 },
  { from: 78100, to: 180000, rate: 0.33 },
  { from: 180000, to: Infinity, rate: 0.39 },
];

// -----------------------------
// China (CN) simplified tax (annual comprehensive income)
// -----------------------------
const CN_STANDARD_DEDUCTION = 60000;

const CN_BRACKETS = [
  { from: 0, to: 36000, rate: 0.03 },
  { from: 36000, to: 144000, rate: 0.10 },
  { from: 144000, to: 300000, rate: 0.20 },
  { from: 300000, to: 420000, rate: 0.25 },
  { from: 420000, to: 660000, rate: 0.30 },
  { from: 660000, to: 960000, rate: 0.35 },
  { from: 960000, to: Infinity, rate: 0.45 },
];

// Secondary tax codes/rates by estimated TOTAL annual income (before ACC levies).
const NZ_SECONDARY_TABLE = [
  { maxTotal: 15600, code: "SB", rate: 0.105 },
  { maxTotal: 53500, code: "S",  rate: 0.175 },
  { maxTotal: 78100, code: "SH", rate: 0.30 },
  { maxTotal: 180000, code: "ST", rate: 0.33 },
  { maxTotal: Infinity, code: "SA", rate: 0.39 },
];

const form = document.getElementById("taxForm");
const resultBox = document.getElementById("result");

const countryEl = document.getElementById("country");
const jobsEl = document.getElementById("jobs");
const jobsWrap = document.getElementById("jobsWrap");

// Panels (used to show different result subsets per country)
const incomePanel = document.getElementById("incomePanel");
const taxPanel = document.getElementById("taxPanel");

// China inputs
const chinaFields = document.getElementById("chinaFields");
const cnIncomeEl = document.getElementById("cnIncome");
const cnHasDeductionEl = document.getElementById("cnHasDeduction");
const cnMonthlyDeductionWrap = document.getElementById("cnMonthlyDeductionWrap");
const cnMonthlyDeductionEl = document.getElementById("cnMonthlyDeduction");

const incomeOneWrap = document.getElementById("incomeOneWrap");
const incomeTwoWrap = document.getElementById("incomeTwoWrap");

const incomeOneEl = document.getElementById("incomeOne");
const incomePrimaryEl = document.getElementById("incomePrimary");
const incomeSecondaryEl = document.getElementById("incomeSecondary");

// Result elements
const rModePill = document.getElementById("rModePill");

const rowPrimary = document.getElementById("rowPrimary");
const rowSecondary = document.getElementById("rowSecondary");
const rPrimaryIncome = document.getElementById("rPrimaryIncome");
const rSecondaryIncome = document.getElementById("rSecondaryIncome");

const rIncome = document.getElementById("rIncome");

// China result rows
const rowChinaGross = document.getElementById("rowChinaGross");
const rowChinaDeduction = document.getElementById("rowChinaDeduction");
const rowChinaTaxable = document.getElementById("rowChinaTaxable");
const rChinaGross = document.getElementById("rChinaGross");
const rChinaDeduction = document.getElementById("rChinaDeduction");
const rChinaTaxable = document.getElementById("rChinaTaxable");

const rNote = document.getElementById("rNote");

const rowPrimaryTax = document.getElementById("rowPrimaryTax");
const rowSecondaryTax = document.getElementById("rowSecondaryTax");
const rPrimaryTax = document.getElementById("rPrimaryTax");
const rSecondaryTax = document.getElementById("rSecondaryTax");
const rSecondaryCode = document.getElementById("rSecondaryCode");
const rSecondaryRateText = document.getElementById("rSecondaryRateText");

const rTax = document.getElementById("rTax");
const rRate = document.getElementById("rRate");
const rNet = document.getElementById("rNet");

const rBreakdownPrimary = document.getElementById("rBreakdownPrimary");
const rBreakdownSecondary = document.getElementById("rBreakdownSecondary");
const breakdownSecondaryCol = document.getElementById("breakdownSecondaryCol");

function hideEl(el) {
  if (!el) return;
  el.hidden = true;
  el.style.display = "none";
}
function showEl(el, displayValue = "") {
  if (!el) return;
  el.hidden = false;
  el.style.display = displayValue; // empty string lets CSS decide
}

function setError(fieldName, message) {
  const p = document.querySelector(`[data-error-for="${fieldName}"]`);
  if (p) p.textContent = message || "";
}

function clearErrors() {
  setError("country", "");
  setError("jobs", "");
  setError("incomeOne", "");
  setError("incomePrimary", "");
  setError("incomeSecondary", "");
  setError("cnIncome", "");
  setError("cnHasDeduction", "");
  setError("cnMonthlyDeduction", "");
}

function parseMoney(input) {
  const cleaned = String(input ?? "").trim().replace(/,/g, "");
  if (cleaned === "") return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return num;
}

function formatCurrency(n) {
  return new Intl.NumberFormat("en-NZ", {
    style: "currency",
    currency: "NZD",
    maximumFractionDigits: 2,
  }).format(n);
}

function formatCurrencyCNY(n) {
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    maximumFractionDigits: 2,
  }).format(n);
}

function formatCurrencyByCountry(country, n) {
  return country === "CN" ? formatCurrencyCNY(n) : formatCurrency(n);
}

function formatPercent(n) {
  return `${(n * 100).toFixed(2)}%`;
}

function calcProgressiveTax(income, brackets) {
  let totalTax = 0;
  const rows = [];

  for (const b of brackets) {
    if (income <= b.from) break;
    const taxableInBand = Math.min(income, b.to) - b.from;
    const bandTax = taxableInBand * b.rate;
    totalTax += bandTax;

    rows.push({
      band: `${formatCurrency(b.from)} – ${b.to === Infinity ? "∞" : formatCurrency(b.to)}`,
      rate: b.rate,
      taxable: taxableInBand,
      tax: bandTax,
    });
  }

  return { totalTax, rows };
}

function getSecondaryCodeAndRate(totalIncome) {
  for (const row of NZ_SECONDARY_TABLE) {
    if (totalIncome <= row.maxTotal) return { code: row.code, rate: row.rate };
  }
  return { code: "SA", rate: 0.39 };
}

function renderBreakdown(containerEl, rows) {
  if (!rows.length) {
    containerEl.innerHTML = `<div class="muted">No breakdown available.</div>`;
    return;
  }

  containerEl.innerHTML = rows
    .map((r) => {
      return `
        <div class="breakdown-row">
          <div>
            <div><strong>${r.band}</strong> <span class="muted">(${formatPercent(r.rate)})</span></div>
            <div class="muted">Taxed amount: ${formatCurrency(r.taxable)}</div>
          </div>
          <div><strong>${formatCurrency(r.tax)}</strong></div>
        </div>
      `;
    })
    .join("");
}

function calcProgressiveTaxGeneric(income, brackets) {
  let totalTax = 0;
  const rows = [];

  for (const b of brackets) {
    if (income <= b.from) break;
    const taxableInBand = Math.min(income, b.to) - b.from;
    const bandTax = taxableInBand * b.rate;
    totalTax += bandTax;

    rows.push({
      from: b.from,
      to: b.to,
      rate: b.rate,
      taxable: taxableInBand,
      tax: bandTax,
    });
  }

  return { totalTax, rows };
}

function renderBreakdownGeneric(containerEl, rows, country) {
  if (!rows.length) {
    containerEl.innerHTML = `<div class="muted">No breakdown available.</div>`;
    return;
  }

  const fmt = (n) => formatCurrencyByCountry(country, n);

  containerEl.innerHTML = rows
    .map((r) => {
      const bandLabel = `${fmt(r.from)} – ${r.to === Infinity ? "∞" : fmt(r.to)}`;
      return `
        <div class="breakdown-row">
          <div>
            <div><strong>${bandLabel}</strong> <span class="muted">(${formatPercent(r.rate)})</span></div>
            <div class="muted">Taxed amount: ${fmt(r.taxable)}</div>
          </div>
          <div><strong>${fmt(r.tax)}</strong></div>
        </div>
      `;
    })
    .join("");
}

function updateIncomeUI() {
  const jobs = jobsEl.value;

  if (jobs === "twoPlus") {
    incomeOneWrap.hidden = true;
    incomeTwoWrap.hidden = false;
    incomeOneEl.value = "";
  } else {
    incomeOneWrap.hidden = false;
    incomeTwoWrap.hidden = true;
    incomePrimaryEl.value = "";
    incomeSecondaryEl.value = "";
  }

  resultBox.hidden = true;
  clearErrors();
}

jobsEl.addEventListener("change", updateIncomeUI);
updateIncomeUI();

function updateCountryUI() {
  const country = countryEl.value;

  const isNZ = country === "NZ" || country === "";
  const isCN = country === "CN";

  // Show/hide input groups (do NOT change NZ logic)
  if (jobsWrap) jobsWrap.hidden = !isNZ;

  if (isCN) {
    incomeOneWrap.hidden = true;
    incomeTwoWrap.hidden = true;
    if (chinaFields) chinaFields.hidden = false;

    // Reset NZ inputs so they don't interfere
    incomeOneEl.value = "";
    incomePrimaryEl.value = "";
    incomeSecondaryEl.value = "";
  } else {
    if (chinaFields) chinaFields.hidden = true;
    // Let existing NZ job-mode UI decide
    updateIncomeUI();
  }

  resultBox.hidden = true;
  clearErrors();
}

countryEl.addEventListener("change", updateCountryUI);
updateCountryUI();

cnHasDeductionEl?.addEventListener("change", () => {
  const v = cnHasDeductionEl.value;
  cnMonthlyDeductionWrap.hidden = v !== "yes";
  if (v !== "yes") cnMonthlyDeductionEl.value = "";
  resultBox.hidden = true;
  clearErrors();
});

function sanitizeMoneyInput(el) {
  el.addEventListener("input", () => {
    el.value = el.value.replace(/[^\d.,]/g, "");
  });
}
sanitizeMoneyInput(incomeOneEl);
sanitizeMoneyInput(incomePrimaryEl);
sanitizeMoneyInput(incomeSecondaryEl);
if (cnIncomeEl) sanitizeMoneyInput(cnIncomeEl);
if (cnMonthlyDeductionEl) sanitizeMoneyInput(cnMonthlyDeductionEl);

form.addEventListener("submit", (e) => {
  e.preventDefault();
  clearErrors();

  const country = countryEl.value;
  const jobs = jobsEl.value || "one";

  let ok = true;

  if (!country) {
    setError("country", "Please select a country.");
    ok = false;
  }
  if (!jobsEl.value) {
    setError("jobs", "Please select an option.");
    ok = false;
  }

  if (!ok) {
    resultBox.hidden = true;
    return;
  }

  if (country === "NZ") {
    // -----------------------------
    // NZ logic (UNCHANGED calculations; adjusted display)
    // -----------------------------

    // Compute based on job mode
    let primaryIncome = 0;
    let secondaryIncome = 0;

    if (jobs === "twoPlus") {
      const p = parseMoney(incomePrimaryEl.value);
      const s = parseMoney(incomeSecondaryEl.value);

      if (p === null) { setError("incomePrimary", "Please enter your primary job income."); ok = false; }
      else if (p < 0) { setError("incomePrimary", "Income cannot be negative."); ok = false; }

      if (s === null) { setError("incomeSecondary", "Please enter your secondary job income."); ok = false; }
      else if (s < 0) { setError("incomeSecondary", "Income cannot be negative."); ok = false; }

      if (!ok) { resultBox.hidden = true; return; }

      primaryIncome = p;
      secondaryIncome = s;
    } else {
      const one = parseMoney(incomeOneEl.value);
      if (one === null) { setError("incomeOne", "Please enter your income as a number."); ok = false; }
      else if (one < 0) { setError("incomeOne", "Income cannot be negative."); ok = false; }

      if (!ok) { resultBox.hidden = true; return; }

      primaryIncome = one;
      secondaryIncome = 0;
    }

    const totalIncome = primaryIncome + secondaryIncome;

    // Primary income tax (M-style annual income tax logic)
    const primary = calcProgressiveTax(primaryIncome, NZ_MAIN_BRACKETS);

    // Secondary income tax (flat rate, determined by TOTAL annual income)
    let secondaryTax = 0;
    let secondaryCode = null;
    let secondaryRate = null;

    const sec = getSecondaryCodeAndRate(totalIncome);
    secondaryCode = sec.code;
    secondaryRate = sec.rate;

    if (secondaryIncome > 0) {
      secondaryTax = secondaryIncome * secondaryRate;
    } else {
      secondaryTax = 0;
    }

    const totalTax = primary.totalTax + secondaryTax;
    const net = totalIncome - totalTax;
    const effRate = totalIncome === 0 ? 0 : totalTax / totalIncome;

    // Mode pill
    rModePill.textContent = jobs === "twoPlus" ? "Two+ jobs" : "One job";

    // NZ: show ONLY the 5 items from Tax summary; hide Income summary panel entirely.
    hideEl(incomePanel);
    showEl(taxPanel);

    // Ensure NZ tax summary always has 5 rows visible
    showEl(rowPrimaryTax);
    showEl(rowSecondaryTax);

    rPrimaryTax.textContent = formatCurrency(primary.totalTax);
    rSecondaryTax.textContent = formatCurrency(secondaryTax);
    rSecondaryCode.textContent = secondaryCode || "S";
    rSecondaryRateText.textContent = `(${formatPercent(secondaryRate ?? 0)})`;

    // Make sure China rows are hidden
    hideEl(rowChinaGross);
    hideEl(rowChinaDeduction);
    hideEl(rowChinaTaxable);

    // Hide income rows (panel is hidden anyway)
    hideEl(rowPrimary);
    hideEl(rowSecondary);

    // Totals (computed but only tax summary shown for NZ)
    rIncome.textContent = formatCurrency(totalIncome);
    rTax.textContent = formatCurrency(totalTax);
    rRate.textContent = formatPercent(effRate);
    rNet.textContent = formatCurrency(net);

    // Breakdowns
    renderBreakdown(rBreakdownPrimary, primary.rows);

    if (secondaryIncome > 0) {
      showEl(breakdownSecondaryCol);
      rBreakdownSecondary.innerHTML = `
        <div class="breakdown-row">
          <div>
            <div><strong>${secondaryCode}</strong> <span class="muted">(${formatPercent(secondaryRate)})</span></div>
            <div class="muted">Taxed amount: ${formatCurrency(secondaryIncome)}</div>
          </div>
          <div><strong>${formatCurrency(secondaryTax)}</strong></div>
        </div>
      `;
    } else {
      hideEl(breakdownSecondaryCol);
      rBreakdownSecondary.innerHTML = "";
    }

    if (rNote) {
      rNote.textContent =
        "Note: This shows income tax logic (and secondary tax code rules). It does not include ACC earners’ levy, KiwiSaver, student loan, or tax credits.";
    }

    resultBox.hidden = false;
    return;
  }

  if (country === "CN") {
    // -----------------------------
    // China logic (annual simplified)
    // -----------------------------
    let okCN = true;

    const gross = parseMoney(cnIncomeEl?.value);
    if (gross === null) { setError("cnIncome", "Please enter your income as a number."); okCN = false; }
    else if (gross < 0) { setError("cnIncome", "Income cannot be negative."); okCN = false; }

    const hasDed = cnHasDeductionEl?.value;
    if (!hasDed) { setError("cnHasDeduction", "Please select an option."); okCN = false; }

    let monthlyDed = 0;
    if (hasDed === "yes") {
      const md = parseMoney(cnMonthlyDeductionEl?.value);
      if (md === null) { setError("cnMonthlyDeduction", "Please enter a monthly deduction amount."); okCN = false; }
      else if (md < 0) { setError("cnMonthlyDeduction", "Amount cannot be negative."); okCN = false; }
      else monthlyDed = md;
    }

    if (!okCN) { resultBox.hidden = true; return; }

    const annualSpecialDed = monthlyDed * 12;
    const totalDeductions = CN_STANDARD_DEDUCTION + annualSpecialDed;
    const taxable = Math.max(0, gross - totalDeductions);

    const cn = calcProgressiveTaxGeneric(taxable, CN_BRACKETS);

    const totalTax = cn.totalTax;
    const net = gross - totalTax;
    const effRate = gross === 0 ? 0 : totalTax / gross;

    // Mode pill
    rModePill.textContent = "China";

    // CN: show income panel + tax panel, but ONLY CN-needed rows
    showEl(incomePanel);
    showEl(taxPanel);

    // IMPORTANT: force-hide NZ-only rows (income + tax)
    hideEl(rowPrimary);
    hideEl(rowSecondary);
    hideEl(rowPrimaryTax);
    hideEl(rowSecondaryTax);

    // Hide secondary breakdown column (not relevant)
    hideEl(breakdownSecondaryCol);
    rBreakdownSecondary.innerHTML = "";

    // Show China income rows
    showEl(rowChinaGross, "flex");
    showEl(rowChinaDeduction, "flex");
    showEl(rowChinaTaxable, "flex");

    rChinaGross.textContent = formatCurrencyCNY(gross);
    rChinaDeduction.textContent = formatCurrencyCNY(totalDeductions);
    rChinaTaxable.textContent = formatCurrencyCNY(taxable);

    // Total taxable income (reuse existing slot)
    rIncome.textContent = formatCurrencyCNY(taxable);

    // Tax summary (3 items)
    rTax.textContent = formatCurrencyCNY(totalTax);
    rRate.textContent = formatPercent(effRate);
    rNet.textContent = formatCurrencyCNY(net);

    // Breakdown
    renderBreakdownGeneric(rBreakdownPrimary, cn.rows, "CN");

    if (rNote) {
      rNote.textContent =
        "Note: This is a simplified annual China individual income tax estimate for comprehensive income. It may not include all deductions, exemptions, or special cases.";
    }

    resultBox.hidden = false;
    return;
  }

  setError("country", "Tax table not available for this country yet.");
  resultBox.hidden = true;
});
