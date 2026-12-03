// app.js - the single-page frontend (no framework, no build step).

const $ = (id) => document.getElementById(id);
const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
});
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// Escape text before putting it in innerHTML so descriptions can't inject HTML.
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

// "2026-11-26" -> "Nov 26, 2026" (parsed manually to avoid timezone shifts).
function fmtDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1].slice(0, 3)} ${d}, ${y}`;
}
// "2026-11" -> "November 2026"
function fmtMonth(ym) {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

// ---------- Theme Management ----------
function initTheme() {
  const saved = localStorage.getItem("theme");
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = saved ? saved === "dark" : prefersDark;
  document.documentElement.classList.toggle("dark", isDark);
}

function toggleTheme() {
  const isDark = document.documentElement.classList.toggle("dark");
  localStorage.setItem("theme", isDark ? "dark" : "light");
  // Refresh charts to update colors
  if (expenses.length) refresh();
}

// Initialize theme immediately to prevent flash
initTheme();

// Listen for system theme changes (only if user hasn't set a preference)
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", (e) => {
  if (!localStorage.getItem("theme")) {
    document.documentElement.classList.toggle("dark", e.matches);
    if (expenses.length) refresh();
  }
});

// ---------- UI Utilities: Toasts & Modals ----------
function toast(detail, title = "Action completed successfully", type = "success") {
  const container = $("toast-container");
  const div = document.createElement("div");
  div.className = `toast ${type === "error" ? "error" : ""}`;

  const icon = type === "error" ? "✕" : "✓";

  div.innerHTML = `
    <div class="toast-icon">${icon}</div>
    <div class="toast-content">
      <p class="toast-title">${esc(title)}</p>
      <p class="toast-detail">${esc(detail)}</p>
    </div>
    <button class="toast-close" aria-label="Close">✕</button>
  `;

  container.appendChild(div);

  const remove = () => {
    div.style.opacity = "0";
    div.style.transform = "translateY(10px)";
    div.style.transition = "0.3s ease";
    setTimeout(() => div.remove(), 300);
  };

  div.querySelector(".toast-close").onclick = remove;
  setTimeout(remove, 5000); // Auto-hide after 5 seconds
}

let modalResolver = null;
function confirmModal(title, desc) {
  $("modal-title").textContent = title;
  $("modal-desc").textContent = desc;
  $("modal-overlay").hidden = false;
  return new Promise((resolve) => {
    modalResolver = resolve;
  });
}

$("modal-confirm").onclick = () => {
  $("modal-overlay").hidden = true;
  if (modalResolver) modalResolver(true);
};
$("modal-cancel").onclick = () => {
  $("modal-overlay").hidden = true;
  if (modalResolver) modalResolver(false);
};

// ---------- Chart Initialization ----------

let catChart = null;
let trendChart = null;

function getChartColors() {
  return {
    accent: getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#0f766e",
    text: getComputedStyle(document.documentElement).getPropertyValue("--text").trim() || "#1d2330",
    muted: getComputedStyle(document.documentElement).getPropertyValue("--muted").trim() || "#667085",
    line: getComputedStyle(document.documentElement).getPropertyValue("--line").trim() || "#e4e7ec",
  };
}

function updateCharts(rep) {
  const colors = getChartColors();
  const palette = [
    "#2dd4bf", "#3b82f6", "#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#ef4444", "#6366f1"
  ];

  // --- Category Pie (Doughnut) Chart ---
  const catData = {
    labels: rep.category.map(r => r.label),
    datasets: [{
      data: rep.category.map(r => r.total),
      backgroundColor: palette,
      borderWidth: 2,
      borderColor: getComputedStyle(document.documentElement).getPropertyValue("--card").trim() || "#fff",
      hoverOffset: 10
    }]
  };

  if (!catChart) {
    catChart = new Chart($("chart-category"), {
      type: "doughnut",
      data: catData,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "bottom", labels: { color: colors.text, usePointStyle: true, padding: 15, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: (item) => ` ${item.label}: ${peso.format(item.raw)}`
            }
          }
        },
        cutout: "65%"
      }
    });
  } else {
    catChart.data = catData;
    catChart.options.plugins.legend.labels.color = colors.text;
    catChart.update();
  }

  // --- Monthly Stock-style Line Chart ---
  const monthlyData = {
    labels: rep.monthly.map(r => fmtMonth(r.label)),
    datasets: [{
      label: "Monthly Spending",
      data: rep.monthly.map(r => r.total),
      borderColor: colors.accent,
      backgroundColor: (context) => {
        const chart = context.chart;
        const {ctx, chartArea} = chart;
        if (!chartArea) return null;
        const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
        gradient.addColorStop(0, colors.accent + "44");
        gradient.addColorStop(1, colors.accent + "00");
        return gradient;
      },
      fill: true,
      tension: 0.4,
      pointRadius: 4,
      pointBackgroundColor: colors.accent,
      pointBorderColor: "#fff",
      pointHoverRadius: 6,
      borderWidth: 3
    }]
  };

  if (!trendChart) {
    trendChart = new Chart($("chart-monthly"), {
      type: "line",
      data: monthlyData,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            mode: "index",
            intersect: false,
            callbacks: {
              label: (item) => ` ${peso.format(item.raw)}`
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: colors.muted, font: { size: 10 } }
          },
          y: {
            beginAtZero: true,
            grid: { color: colors.line, drawTicks: false },
            ticks: {
              color: colors.muted,
              font: { size: 10 },
              callback: (val) => "₱" + val.toLocaleString()
            }
          }
        },
        interaction: { mode: "nearest", axis: "x", intersect: false }
      }
    });
  } else {
    trendChart.data = monthlyData;
    trendChart.options.scales.x.ticks.color = colors.muted;
    trendChart.options.scales.y.ticks.color = colors.muted;
    trendChart.options.scales.y.grid.color = colors.line;
    trendChart.update();
  }
}

// The current filter. Empty string = no limit on that side.
let range = { start: "", end: "" };

function qs() {
  const p = new URLSearchParams();
  if (range.start) p.set("start", range.start);
  if (range.end) p.set("end", range.end);
  const s = p.toString();
  return s ? "?" + s : "";
}

const API_BASE = (
  window.SPENDLOG_API ||
  (window.location.port === "5500" ? "http://localhost:3000" : "")
).replace(/\/$/, "");

async function api(url, options) {
  const res = await fetch(API_BASE + url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

// ---------- rendering ----------
function fillReport(tbodyId, rows, labelFn) {
  const container = $(tbodyId);
  if (!container) return; // For sections replaced by charts
  container.innerHTML = rows.length
    ? rows
        .map(
          (r) =>
            `<tr><td>${esc(labelFn(r.label))}</td><td class="num">${peso.format(r.total)}</td></tr>`,
        )
        .join("")
    : '<tr><td colspan="2" class="empty">No data</td></tr>';
}

const PAGE_SIZE = 5;
let expenses = [];
let page = 1;

// Load saved page from localStorage
function loadSavedPage() {
  const saved = localStorage.getItem("expense-page");
  if (saved) {
    const parsed = parseInt(saved, 10);
    if (!isNaN(parsed) && parsed > 0) {
      page = parsed;
    }
  }
}

function savePage() {
  localStorage.setItem("expense-page", String(page));
}

function renderExpenses() {
  const list = expenses;
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  if (page > pages) page = pages;
  const slice = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  $("exp-count").textContent = `(${list.length})`;
  $("pager").hidden = list.length <= PAGE_SIZE;
  $("pg-current").textContent = page;
  $("pg-total").textContent = pages;
  $("pg-prev").disabled = page <= 1;
  $("pg-next").disabled = page >= pages;

  $("exp-body").innerHTML = slice.length
    ? slice
        .map(
          (e) => `
        <tr>
          <td>${fmtDate(e.date)}</td>
          <td>${esc(e.description)}</td>
          <td>${esc(e.category)}</td>
          <td class="num">${peso.format(e.amount)}</td>
          <td><button class="del" data-id="${e.id}" aria-label="Delete expense">Delete</button></td>
        </tr>`,
        )
        .join("")
    : '<tr><td colspan="5" class="empty">No expenses in this range.</td></tr>';
}

function renderNote() {
  const { start, end } = range;
  $("range-note").textContent =
    start && end
      ? `Showing ${fmtDate(start)} to ${fmtDate(end)} (both included).`
      : start
        ? `Showing ${fmtDate(start)} onward.`
        : end
          ? `Showing everything up to ${fmtDate(end)}.`
          : "Showing all expenses.";
}

async function refresh() {
  const [list, rep] = await Promise.all([
    api("/api/expenses" + qs()),
    api("/api/reports" + qs()),
  ]);
  expenses = list;
  renderExpenses();
  fillReport("rep-daily", rep.daily, fmtDate);
  updateCharts(rep);
  const grandText = peso.format(rep.grandTotal);
  $("grand").textContent = grandText;
  $("exp-tab-grand").textContent = grandText;
  renderNote();
}

// ---------- events ----------
$("expense-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await api("/api/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: $("f-date").value,
        description: $("f-desc").value,
        category: $("f-cat").value,
        amount: $("f-amt").value,
      }),
    });
    $("f-desc").value = "";
    $("f-amt").value = "";
    $("f-cat").value = "";
    $("f-desc").focus();

    toast("Expense added successfully.");

    page = 1;
    savePage();
    await refresh();
  } catch (err) {
    toast(err.message, "Error", "error");
  }
});

// Cancel button - resets form
$("form-cancel").addEventListener("click", () => {
  $("f-desc").value = "";
  $("f-amt").value = "";
  $("f-cat").value = "";
  $("f-desc").focus();
});

$("filter-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const start = $("r-start").value,
    end = $("r-end").value;
  if (start && end && start > end) {
    toast("Start date must not be after end date.", "Invalid Filter", "error");
    return;
  }
  range = { start, end };
  page = 1;
  savePage();
  try {
    await refresh();
    toast("Filters applied successfully.");
  } catch (err) {
    toast(err.message, "Error", "error");
  }
});

$("r-clear").addEventListener("click", async () => {
  $("r-start").value = "";
  $("r-end").value = "";
  range = { start: "", end: "" };
  syncDateLimits();
  page = 1;
  savePage();
  await refresh();
  toast("Filters cleared.");
});

$("exp-body").addEventListener("click", async (e) => {
  const btn = e.target.closest("button.del");
  if (!btn) return;

  const confirmed = await confirmModal(
    "Delete Expense",
    "Are you sure you want to delete this record? This action cannot be undone."
  );
  if (!confirmed) return;

  try {
    await api("/api/expenses/" + btn.dataset.id, { method: "DELETE" });
    await refresh();
    toast("Expense deleted successfully.");
  } catch (err) {
    toast(err.message, "Error", "error");
  }
});

// Amount: whole numbers only, never negative (blocks typing AND pasting).
const amt = $("f-amt");
amt.addEventListener("keydown", (e) => {
  if (["-", "+", "e", "E", ".", ","].includes(e.key)) e.preventDefault();
});
amt.addEventListener("input", () => {
  const clean = amt.value.split(".")[0].replace(/\D/g, "");
  if (clean !== amt.value) amt.value = clean;
});

// Date range: the end picker can't go before the start picker, and vice versa.
function syncDateLimits() {
  $("r-end").min = $("r-start").value || "";
  $("r-start").max = $("r-end").value || "";
}
$("r-start").addEventListener("change", syncDateLimits);
$("r-end").addEventListener("change", syncDateLimits);

// Pagination
$("pg-prev").addEventListener("click", () => {
  if (page > 1) {
    page--;
    savePage();
    renderExpenses();
  }
});
$("pg-next").addEventListener("click", () => {
  page++;
  savePage();
  renderExpenses();
});

// Theme toggle
$("theme-toggle").addEventListener("click", toggleTheme);

// Default the date field to today (local time).
const t = new Date();
$("f-date").value =
  `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;

// Load saved page on startup
loadSavedPage();

refresh().catch((err) => {
  toast(err.message, "Initialization Error", "error");
});