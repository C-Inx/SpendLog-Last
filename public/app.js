// public/app.js - Frontend JavaScript for SpendLog
// Connects to Render backend API (https://spendlog-last.onrender.com)

document.addEventListener('DOMContentLoaded', () => {
  const api = 'https://spendlog-last.onrender.com/api';
  const apiHealth = 'https://spendlog-last.onrender.com/health';

  // Check backend health
  fetch(apiHealth)
    .then(res => {
      if (!res.ok) throw new Error('Backend not responding');
      return res.json();
    })
    .then(data => {
      console.log('✅ Backend healthy:', data);
      initializeApp();
    })
    .catch(err => {
      console.error('❌ Backend error:', err);
      document.getElementById('status').textContent = '❌ Backend offline';
      document.getElementById('status').style.color = 'red';
    });

  function initializeApp() {
    // DOM elements
    const expenseForm = document.getElementById('expenseForm');
    const expenseList = document.getElementById('expenseList');
    const statusEl = document.getElementById('status');

    // Load expenses on startup
    loadExpenses();

    // Form handler
    expenseForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const date = document.getElementById('date').value;
      const description = document.getElementById('description').value;
      const category = document.getElementById('category').value;
      const amount = document.getElementById('amount').value;

      if (!date || !description || !category || !amount) {
        alert('All fields required!');
        return;
      }

      try {
        const res = await fetch(`${api}/expenses`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ date, description, category, amount })
        });

        if (!res.ok) throw new Error(await res.text());
        const { id } = await res.json();
        loadExpenses();
        expenseForm.reset();
        statusEl.textContent = '✅ Expense added!';
        statusEl.style.color = 'green';
        setTimeout(() => statusEl.textContent = '', 2000);
      } catch (err) {
        console.error('❌ Expense error:', err);
        alert('Failed to add expense');
      }
    });

    // Load and display expenses
    async function loadExpenses() {
      try {
        const res = await fetch(`${api}/expenses`);
        if (!res.ok) throw new Error('Failed to load expenses');
        const expenses = await res.json();

        expenseList.innerHTML = '';
        expenses.forEach(expense => {
          const li = document.createElement('li');
          li.innerHTML = `
            <strong>${expense.date}</strong> - ${expense.description}
            (${expense.category}) - $${(expense.amountCents/100).toFixed(2)}
            <button onclick="deleteExpense(${expense.id})">Delete</button>
          `;
          expenseList.appendChild(li);
        });

        statusEl.textContent = `📊 ${expenses.length} expenses`;
        statusEl.style.color = 'green';
      } catch (err) {
        console.error('❌ Load error:', err);
        statusEl.textContent = '⚠️ Failed to load expenses';
        statusEl.style.color = 'orange';
      }
    }

    // Delete expense
    window.deleteExpense = async (id) => {
      if (!confirm('Delete this expense?')) return;

      try {
        const res = await fetch(`${api}/expenses/${id}`, { method: 'DELETE' });
        if (res.ok) {
          loadExpenses();
          statusEl.textContent = '🗑️ Expense deleted';
          statusEl.style.color = 'green';
          setTimeout(() => statusEl.textContent = '', 2000);
        } else {
          throw new Error('Delete failed');
        }
      } catch (err) {
        console.error('❌ Delete error:', err);
        alert('Failed to delete expense');
      }
    };
  }
}); // <-- This closing brace was missing