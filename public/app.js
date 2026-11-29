document.addEventListener('DOMContentLoaded', () => {
  // Automatically connect to Render backend API
  const API_BASE = 'https://spendlog-last.onrender.com/api';

  const expenseForm = document.getElementById('expenseForm');
  const expenseTableBody = document.getElementById('expenseTableBody');
  const categoryReportBody = document.getElementById('categoryReportBody');
  const dailyReportBody = document.getElementById('dailyReportBody');
  const monthlyReportBody = document.getElementById('monthlyReportBody');
  const grandTotalEl = document.getElementById('grandTotal');
  const formError = document.getElementById('formError');

  const filterStart = document.getElementById('filterStart');
  const filterEnd = document.getElementById('filterEnd');
  const applyFilterBtn = document.getElementById('applyFilter');
  const clearFilterBtn = document.getElementById('clearFilter');
  const categoryList = document.getElementById('categoryList');

  let currentStart = '';
  let currentEnd = '';

  // Load initial data
  loadData();

  // Add expense
  expenseForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    formError.style.display = 'none';

    const date = document.getElementById('date').value;
    const description = document.getElementById('description').value;
    const category = document.getElementById('category').value;
    const amount = parseFloat(document.getElementById('amount').value);

    try {
      const res = await fetch(`${API_BASE}/expenses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, description, category, amount })
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to add expense');
      }

      expenseForm.reset();
      document.getElementById('date').valueAsDate = new Date();
      loadData();
    } catch (err) {
      formError.textContent = err.message;
      formError.style.display = 'block';
    }
  });

  // Apply filter
  applyFilterBtn.addEventListener('click', () => {
    currentStart = filterStart.value;
    currentEnd = filterEnd.value;
    loadData();
  });

  // Clear filter
  clearFilterBtn.addEventListener('click', () => {
    filterStart.value = '';
    filterEnd.value = '';
    currentStart = '';
    currentEnd = '';
    loadData();
  });

  // Load expenses and reports
  async function loadData() {
    let query = '';
    if (currentStart || currentEnd) {
      const params = new URLSearchParams();
      if (currentStart) params.append('start', currentStart);
      if (currentEnd) params.append('end', currentEnd);
      query = `?${params.toString()}`;
    }

    try {
      // Fetch expenses
      const expRes = await fetch(`${API_BASE}/expenses${query}`);
      const expenses = await expRes.json();

      expenseTableBody.innerHTML = '';
      if (expenses.length === 0) {
        expenseTableBody.innerHTML = `<tr><td colspan="5" style="text-align: center; color: #8b949e;">No expenses found.</td></tr>`;
      } else {
        expenses.forEach(exp => {
          const tr = document.createElement('tr');
          tr.innerHTML = `
            <td>${exp.date}</td>
            <td>${escapeHTML(exp.description)}</td>
            <td>${escapeHTML(exp.category)}</td>
            <td>₱${Number(exp.amount).toFixed(2)}</td>
            <td><button class="btn-danger" onclick="deleteExpense(${exp.id})">Delete</button></td>
          `;
          expenseTableBody.appendChild(tr);
        });
      }

      // Fetch reports
      const repRes = await fetch(`${API_BASE}/reports${query}`);
      const reports = await repRes.json();

      // Grand total
      grandTotalEl.textContent = `₱${Number(reports.grandTotal || 0).toFixed(2)}`;

      // Category report
      categoryReportBody.innerHTML = '';
      (reports.category || []).forEach(r => {
        categoryReportBody.innerHTML += `<tr><td>${escapeHTML(r.label)}</td><td>₱${Number(r.total).toFixed(2)}</td></tr>`;
      });

      // Daily report
      dailyReportBody.innerHTML = '';
      (reports.daily || []).forEach(r => {
        dailyReportBody.innerHTML += `<tr><td>${r.label}</td><td>₱${Number(r.total).toFixed(2)}</td></tr>`;
      });

      // Monthly report
      monthlyReportBody.innerHTML = '';
      (reports.monthly || []).forEach(r => {
        monthlyReportBody.innerHTML += `<tr><td>${r.label}</td><td>₱${Number(r.total).toFixed(2)}</td></tr>`;
      });

      // Fetch categories for datalist
      const catRes = await fetch(`${API_BASE}/categories`);
      const cats = await catRes.json();
      categoryList.innerHTML = '';
      cats.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c;
        categoryList.appendChild(opt);
      });

    } catch (err) {
      console.error('Failed to load data:', err);
    }
  }

  // Delete expense global handler
  window.deleteExpense = async function(id) {
    if (!confirm('Are you sure you want to delete this expense?')) return;
    try {
      await fetch(`${API_BASE}/expenses/${id}`, { method: 'DELETE' });
      loadData();
    } catch (err) {
      alert('Failed to delete expense');
    }
  };

  // Default date to today
  document.getElementById('date').valueAsDate = new Date();

  function escapeHTML(str) {
    return String(str).replace(/[&<>'"]/g,
      tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
    );
  }
});
