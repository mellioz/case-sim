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
    const pBal = document.getElementById('cb-p-bal');
    if (pBal) pBal.textContent = getBal().toFixed(2) + ' ₽';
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

  function renderProfileApp() {
    const app = document.getElementById('profile-app');
    if (!app) return;

    const st = JSON.parse(localStorage.getItem('cb_sim_stats') || '{"cases":0,"upgrades":0,"contracts":0,"withdrawn":0,"items":0,"best":null}');
    const inv = JSON.parse(localStorage.getItem('cb_sim_inv') || '[]');
    const sum = inv.reduce((s, i) => s + (i.price || 0), 0);

    app.innerHTML = `
      <style>
        .cb-p-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:14px; margin:20px 0 28px; }
        @media(max-width:900px){ .cb-p-grid{grid-template-columns:1fr;} }
        .cb-p-col { display:flex; flex-direction:column; gap:14px; }
        .cb-p-card { background:#1a1e28; border:1px solid #262c3a; border-radius:6px; padding:16px; color:#e2e8f0; }
        .cb-p-h { font-size:13px; font-weight:700; text-transform:uppercase; margin-bottom:10px; }
        .cb-p-muted { font-size:12px; color:#64748b; }
        .cb-p-row { display:flex; gap:8px; margin-top:10px; }
        .cb-p-row input { flex:1; background:#12151c; border:1px solid #262c3a; color:#cbd5e1; padding:8px 10px; border-radius:4px; font-size:12px; }
        .cb-p-btn { background:transparent; border:1px solid #f97316; color:#fff; padding:8px 14px; border-radius:4px; font-size:11px; font-weight:700; text-transform:uppercase; cursor:pointer; }
        .cb-p-btn:hover { background:#f97316; }
        .cb-p-items { display:grid; grid-template-columns:repeat(auto-fill,minmax(185px,1fr)); gap:12px; margin-top:14px; }
        .cb-p-item { background:#1a1e28; border:1px solid #262c3a; border-bottom:3px solid #3b82f6; border-radius:6px; padding:12px; }
        .cb-p-acts { display:grid; grid-template-columns:repeat(3,1fr); gap:4px; margin-top:8px; }
        .cb-p-act { background:#12151c; border:1px solid #262c3a; color:#cbd5e1; padding:6px 2px; border-radius:4px; font-size:10px; cursor:pointer; text-align:center; }
        .cb-p-act:hover { border-color:#f97316; color:#fff; }
      </style>
      <div class="cb-p-grid">
        <div class="cb-p-col">
          <div class="cb-p-card">
            <div class="cb-p-h">TRADE URL</div>
            <div class="cb-p-muted">Трейд-ссылка сохранена</div>
            <div class="cb-p-row">
              <input value="https://steamcommunity.com/tradeoffer/new/" readonly />
              <button class="cb-p-btn" onclick="alert('Обновлено')">ОБНОВИТЬ</button>
            </div>
          </div>
          <div class="cb-p-card">
            <div class="cb-p-h">СТАТИСТИКА <span class="cb-p-muted" style="text-transform:none;">Аккаунта</span></div>
            <div style="display:flex;gap:18px;font-size:20px;font-weight:700;margin:10px 0;">
              <span>📦 ${st.cases}</span><span>⏫ ${st.upgrades}</span><span>📜 ${st.contracts}</span>
            </div>
            <div class="cb-p-muted">ВЫВЕДЕНО В STEAM</div>
            <div style="font-size:18px;font-weight:700;margin-top:4px;"><span style="color:#f97316;">${st.withdrawn} ₽</span> <span class="cb-p-muted">${st.items} предметов</span></div>
          </div>
        </div>
        <div class="cb-p-col">
          <div class="cb-p-card" style="text-align:center;">
            <div style="display:flex;justify-content:space-between;font-size:12px;color:#94a3b8;"><span>minet4ik</span><span>НАСТРОЙКИ ⚙️</span></div>
            <img src="../_external/cdn6.gamecontent.io/images/avatars/thumb-6b146e71acf72.jpg" style="width:76px;height:76px;border-radius:50%;border:2px solid #f97316;margin:10px auto;" />
            <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid #262c3a;padding-top:10px;margin-top:8px;">
              <b id="cb-p-bal" style="font-size:18px;">${getBal().toFixed(2)} ₽</b>
              <button class="cb-p-btn" onclick="CBSim.setBal(CBSim.getBal()+1000)">+ ПОПОЛНИТЬ</button>
            </div>
          </div>
          <div class="cb-p-card">
            <div class="cb-p-h" style="text-align:center;">ЛУЧШИЙ ДРОП</div>
            ${st.best ? `<div style="display:flex;justify-content:space-between;align-items:center;"><div><div style="font-size:13px;font-weight:600;">${st.best.name}</div><div style="color:#f97316;font-weight:700;">${st.best.price} ₽</div></div><img src="${st.best.img}" style="width:64px;height:48px;object-fit:contain;" /></div>` : '<div class="cb-p-muted" style="text-align:center;">Пока нет дропа</div>'}
          </div>
        </div>
        <div class="cb-p-col">
          <div class="cb-p-card">
            <div class="cb-p-h">Персональный купон</div>
            <div class="cb-p-row">
              <input id="cb-promo" placeholder="Введите код купона" />
              <button class="cb-p-btn" onclick="var v=document.getElementById('cb-promo').value.trim();if(v){CBSim.setBal(CBSim.getBal()+500);document.getElementById('cb-promo').value='';alert('+500 ₽');}">ПРИМЕНИТЬ</button>
            </div>
          </div>
          <div class="cb-p-card">
            <div class="cb-p-h">Добавьте E-mail</div>
            <div class="cb-p-muted">и получайте купоны</div>
            <div class="cb-p-row">
              <input placeholder="Введите свой email" />
              <button class="cb-p-btn" onclick="alert('E-mail сохранён')">ОБНОВИТЬ</button>
            </div>
          </div>
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <div style="font-size:14px;font-weight:700;">ВАШИ ПРЕДМЕТЫ (${inv.length})</div>
        <button class="cb-p-btn" id="cb-sell-all">${inv.length ? `ПРОДАТЬ ВСЕ СКИНЫ (${sum.toFixed(0)} ₽)` : 'НЕТ ПРЕДМЕТОВ ДЛЯ ПРОДАЖИ'}</button>
      </div>
      <div class="cb-p-items" id="cb-p-items"></div>
    `;

    const grid = document.getElementById('cb-p-items');
    if (!inv.length) {
      grid.innerHTML = '<div class="cb-p-muted">Пока нет предметов — открой кейс!</div>';
    } else {
      inv.forEach((it, idx) => {
        const d = document.createElement('div');
        d.className = 'cb-p-item';
        d.innerHTML = `
          <div style="color:#f97316;font-weight:700;font-size:13px;">${it.price} ₽</div>
          <div style="text-align:center;margin:10px 0;"><img src="${it.img || ''}" style="width:110px;height:80px;object-fit:contain;" /></div>
          <div style="font-size:12px;font-weight:600;">${it.name}</div>
          <div class="cb-p-acts">
            <button class="cb-p-act" data-sell="${idx}">Продать</button>
            <button class="cb-p-act" onclick="location.href='../upgrade.html'">Апгрейд</button>
            <button class="cb-p-act" onclick="location.href='../contract.html'">Контракт</button>
          </div>`;
        grid.appendChild(d);
      });
      grid.querySelectorAll('[data-sell]').forEach((b) => {
        b.onclick = () => {
          const idx = Number(b.getAttribute('data-sell'));
          const arr = JSON.parse(localStorage.getItem('cb_sim_inv') || '[]');
          const item = arr.splice(idx, 1)[0];
          localStorage.setItem('cb_sim_inv', JSON.stringify(arr));
          if (item) setBal(getBal() + (item.price || 0));
          renderProfileApp();
        };
      });
    }

    document.getElementById('cb-sell-all').onclick = () => {
      if (!inv.length) return;
      localStorage.setItem('cb_sim_inv', '[]');
      setBal(getBal() + sum);
      renderProfileApp();
    };
  }

  window.CBSim = { getBal, setBal };
  window.addEventListener('DOMContentLoaded', () => {
    renderBal();
    hookWallet();
    renderProfileApp();
  });
})();
