(function () {
  const KEY = 'cb_sim_balance';
  if (localStorage.getItem(KEY) === null) localStorage.setItem(KEY, '1000');

  function getBal() {
    return parseFloat(localStorage.getItem(KEY) || '1000');
  }
  function setBal(v) {
    localStorage.setItem(KEY, String(Math.max(0, Math.round(v * 100) / 100)));
    renderBal();
  }

  function renderBal() {
    const val = getBal().toFixed(2) + ' ₽';
    document.querySelectorAll('.balance, .user-balance, [class*="balance"]').forEach((el) => {
      if (el.textContent.includes('₽') || el.textContent.includes('На счете')) {
        el.textContent = val;
      }
    });
  }

  function injectTopUp() {
    if (document.getElementById('cb-sim-topup')) return;
    const btn = document.createElement('button');
    btn.id = 'cb-sim-topup';
    btn.textContent = '+1000 ₽';
    btn.style.cssText = 'position:fixed;top:14px;right:14px;z-index:99999;background:#22c55e;color:#052e16;border:none;padding:8px 14px;border-radius:10px;font-weight:700;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.4);';
    btn.onclick = () => setBal(getBal() + 1000);
    document.body.appendChild(btn);
  }

  window.CBSim = { getBal, setBal };
  window.addEventListener('DOMContentLoaded', () => {
    renderBal();
    injectTopUp();
  });
})();
