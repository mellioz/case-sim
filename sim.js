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
    const el = document.getElementById('user-balance');
    if (el) el.textContent = getBal().toFixed(2);
  }

  function hookWallet() {
    const wallet = document.querySelector('a[data-hystmodal="#funds-modal"]');
    if (wallet) {
      wallet.title = 'Пополнить виртуальный баланс (+1000 ₽)';
      wallet.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        setBal(getBal() + 1000);
      }, true);
    }
    const auth = document.getElementById('auth-block');
    if (auth) {
      auth.querySelectorAll('a[href*="user/"], a[href*="profile.html"]').forEach((a) => {
        a.href = (location.pathname.includes('/case/') || location.pathname.includes('/user/'))
          ? '../user/76561199688574118.html'
          : './user/76561199688574118.html';
      });
    }
  }

  window.CBSim = { getBal, setBal };
  window.addEventListener('DOMContentLoaded', () => {
    renderBal();
    hookWallet();
  });
})();
