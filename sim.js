(function () {
  const KEY = 'cb_sim_balance';
  if (localStorage.getItem(KEY) === null) localStorage.setItem(KEY, '1000');

  if (!localStorage.getItem('cb_sim_seeded')) {
    const POOL = [
      { name: 'AWP | Азимов', price: 3200, img: '../_external/cdn6.gamecontent.io/images/skin/4687/middle-5c7940182054b.png' },
      { name: 'AWP | Красная линия', price: 1450, img: '../_external/cdn6.gamecontent.io/images/skin/247/middle-5c793b20c5bf9.png' },
      { name: 'AWP | Скоростной зверь', price: 2100, img: '../_external/cdn6.gamecontent.io/images/skin/10797/middle-5e8d84fa04203.png' },
      { name: 'AWP | Боец', price: 680, img: '../_external/cdn6.gamecontent.io/images/skin/2157/middle-5c793ddb47c54.png' },
      { name: 'AWP | Элитное снаряжение', price: 420, img: '../_external/cdn6.gamecontent.io/images/skin/4107/middle-5c793fa9908ee.png' },
      { name: 'AWP | Удар молнии', price: 4900, img: '../_external/cdn6.gamecontent.io/images/skin/1196/middle-68dfc8d28e434.png' },
      { name: 'AWP | Мортис', price: 350, img: '../_external/cdn6.gamecontent.io/images/skin/17393/middle-64ba3d5c16387.png' },
      { name: 'AWP | Древесная гадюка', price: 290, img: '../_external/cdn6.gamecontent.io/images/skin/17309/middle-63ef4470408d0.png' },
      { name: 'AWP | Фобос', price: 180, img: '../_external/cdn6.gamecontent.io/images/skin/3684/middle-5c793f5ad7283.png' },
      { name: 'AWP | Нео-Нуар', price: 2750, img: '../_external/cdn6.gamecontent.io/images/skin/9053/middle-67371dfa7df02.png' }
    ];
    const seeded = Array.from({ length: 20 }, () => ({ ...POOL[Math.floor(Math.random() * POOL.length)] }));
    localStorage.setItem('cb_sim_inv', JSON.stringify(seeded));
    localStorage.setItem('cb_sim_seeded', '1');
  }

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

  async function initCasePage() {
    if (!location.pathname.includes('/case/')) return;
    const items = [];
    document.querySelectorAll('img[src*="/images/skin/"]').forEach((img) => {
      const card = img.closest('div, a, li') || img.parentElement;
      const text = (card ? card.innerText : '').replace(/\u00A0/g, ' ').trim();
      const priceM = text.match(/(\d[\d\s]*(?:[.,]\d+)?)/);
      const price = priceM ? parseFloat(priceM[1].replace(/\s+/g, '').replace(',', '.')) : 100;
      const name = (img.alt || '').trim() || text.split('\n').slice(1).join(' ').trim() || 'Скин CS2';
      items.push({ name, price, img: img.getAttribute('src') });
    });
    if (!items.length) return;

    const slug = location.pathname.split('/').pop().replace('.html', '');
    let meta = { img: '', price: 199 };
    try {
      const all = await fetch('../cases-meta.json?v=' + Date.now()).then((r) => r.json());
      if (all[slug]) meta = all[slug];
    } catch {}
    const basePrice = meta.price || 199;
    let openCount = 1;

    const firstImg = document.querySelector('img[src*="/images/skin/"]');
    const contentTitle = Array.from(document.querySelectorAll('h1,h2,h3,div,span')).find((el) => el.textContent.trim() === 'СОДЕРЖИМОЕ КЕЙСА');
    const titleParent = contentTitle ? contentTitle.closest('section, div[class]') : null;
    const anchor = titleParent || (firstImg ? firstImg.parentElement.parentElement.parentElement : null);

    const box = document.createElement('div');
    box.style.cssText = 'grid-column:1 / -1;width:100%;max-width:980px;margin:0 auto 24px;color:#fff;position:relative;z-index:20;text-align:center;box-sizing:border-box;padding:0 12px;';
    box.innerHTML = `
      <div id="cb-case-hero" style="margin:6px auto 16px;">
        ${meta.img ? `<img src="${meta.img}" style="width:230px;height:190px;object-fit:contain;filter:drop-shadow(0 0 28px rgba(249,115,22,0.28));" />` : ''}
      </div>
      <div id="cb-roulette-box" style="display:none;position:relative;overflow:hidden;height:136px;background:#12151c;border:1px solid #262c3a;border-radius:8px;margin-bottom:16px;">
        <div style="position:absolute;top:0;bottom:0;left:50%;width:3px;background:#f97316;z-index:10;transform:translateX(-50%);"></div>
        <div id="cb-track" style="display:flex;align-items:center;height:100%;will-change:transform;"></div>
      </div>
      <div style="display:flex;justify-content:center;align-items:center;gap:6px;margin-bottom:14px;font-size:13px;color:#94a3b8;flex-wrap:wrap;">
        <span>Открыть</span>
        <span id="cb-cnt-btns" style="display:inline-flex;gap:4px;"></span>
        <span>раз</span>
      </div>
      <div style="display:flex;justify-content:center;align-items:center;flex-wrap:wrap;gap:12px;">
        <button id="cb-spin-go" style="background:#1a1e28;color:#fff;border:1px solid #f97316;padding:12px 26px;border-radius:4px;font-weight:700;font-size:13px;letter-spacing:0.5px;cursor:pointer;text-transform:uppercase;">📦 ОТКРЫТЬ ЗА ${basePrice} ₽</button>
        <button id="cb-spin-fast" style="background:#1a1e28;color:#fff;border:1px solid #f97316;padding:12px 26px;border-radius:4px;font-weight:700;font-size:13px;letter-spacing:0.5px;cursor:pointer;text-transform:uppercase;">⚡ БЫСТРО ЗА ${basePrice} ₽</button>
      </div>
      <div id="cb-drop-modal" style="display:none;margin:16px auto 0;max-width:680px;background:#1a1e28;border:1px solid #f97316;border-radius:8px;padding:16px;text-align:center;">
        <div id="cb-drops-grid" style="display:flex;flex-wrap:wrap;justify-content:center;gap:12px;margin-bottom:12px;"></div>
        <button id="cb-d-keep" style="background:#22c55e;color:#052e16;border:none;padding:8px 16px;border-radius:4px;font-weight:700;cursor:pointer;margin-right:8px;">В инвентарь</button>
        <button id="cb-d-sell" style="background:#262c3a;color:#fff;border:none;padding:8px 16px;border-radius:4px;font-weight:700;cursor:pointer;">Продать всё</button>
      </div>
    `;
    if (anchor && anchor.parentElement) anchor.parentElement.insertBefore(box, anchor);
    else document.body.prepend(box);

    const cntWrap = document.getElementById('cb-cnt-btns');
    const btnGo = document.getElementById('cb-spin-go');
    const btnFast = document.getElementById('cb-spin-fast');

    function updatePriceBtns() {
      const total = basePrice * openCount;
      btnGo.textContent = `📦 ОТКРЫТЬ ЗА ${total} ₽`;
      btnFast.textContent = `⚡ БЫСТРО ЗА ${total} ₽`;
      cntWrap.querySelectorAll('button').forEach((b) => {
        const active = Number(b.textContent) === openCount;
        b.style.borderColor = active ? '#f97316' : 'transparent';
        b.style.color = active ? '#fff' : '#94a3b8';
        b.style.background = active ? '#1a1e28' : 'transparent';
      });
    }

    for (let n = 1; n <= 9; n++) {
      const b = document.createElement('button');
      b.textContent = String(n);
      b.style.cssText = 'width:26px;height:26px;border-radius:4px;border:1px solid transparent;background:transparent;color:#94a3b8;font-weight:700;cursor:pointer;font-size:13px;';
      b.onclick = () => { openCount = n; updatePriceBtns(); };
      cntWrap.appendChild(b);
    }
    updatePriceBtns();

    let spinning = false;
    let lastDrops = [];
    const heroBox = document.getElementById('cb-case-hero');
    const rBox = document.getElementById('cb-roulette-box');
    const track = document.getElementById('cb-track');
    const modal = document.getElementById('cb-drop-modal');

    function fillTrack(winIdx) {
      track.innerHTML = '';
      let winItem = null;
      for (let i = 0; i < 46; i++) {
        const it = items[Math.floor(Math.random() * items.length)];
        if (i === winIdx) winItem = it;
        const tile = document.createElement('div');
        tile.style.cssText = 'flex:0 0 130px;height:116px;margin:0 5px;background:#1a1e28;border-radius:6px;border-bottom:3px solid #f97316;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px;text-align:center;';
        tile.innerHTML = `<img src="${it.img}" style="width:84px;height:60px;object-fit:contain;" /><div style="font-size:11px;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:118px;">${it.name}</div><div style="font-size:11px;color:#f97316;font-weight:700;">${it.price} ₽</div>`;
        track.appendChild(tile);
      }
      return winItem;
    }

    function runSpin(fast) {
      if (spinning) return;
      const totalCost = basePrice * openCount;
      if (getBal() < totalCost) return alert('Недостаточно средств! Нажми на кошелёк в шапке.');
      setBal(getBal() - totalCost);
      spinning = true;
      modal.style.display = 'none';
      heroBox.style.display = 'none';
      rBox.style.display = 'block';
      track.style.transition = 'none';
      track.style.transform = 'translateX(0)';

      const winIdx = 36;
      const mainWin = fillTrack(winIdx);
      const drops = [mainWin];
      for (let k = 1; k < openCount; k++) {
        drops.push(items[Math.floor(Math.random() * items.length)]);
      }

      const dur = fast ? 0.6 : 4.4;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const boxW = track.parentElement.clientWidth || 600;
        const winTile = track.children[winIdx];
        const offset = winTile.offsetLeft + (winTile.offsetWidth / 2) - (boxW / 2) + (Math.random() * 40 - 20);
        track.style.transition = `transform ${dur}s cubic-bezier(0.08, 0.85, 0.12, 1)`;
        track.style.transform = `translateX(-${offset}px)`;
      }));

      setTimeout(() => {
        spinning = false;
        lastDrops = drops;
        const st = JSON.parse(localStorage.getItem('cb_sim_stats') || '{"cases":0,"upgrades":0,"contracts":0,"withdrawn":0,"items":0,"best":null}');
        st.cases += openCount;
        drops.forEach((d) => { if (!st.best || d.price > st.best.price) st.best = d; });
        localStorage.setItem('cb_sim_stats', JSON.stringify(st));

        // Save drops immediately so refreshing the page never loses them
        const inv = JSON.parse(localStorage.getItem('cb_sim_inv') || '[]');
        inv.unshift(...drops);
        localStorage.setItem('cb_sim_inv', JSON.stringify(inv));

        const dg = document.getElementById('cb-drops-grid');
        dg.innerHTML = drops.map((d) => `
          <div style="width:120px;background:#12151c;border:1px solid #262c3a;border-radius:6px;padding:8px;">
            <img src="${d.img}" style="width:90px;height:66px;object-fit:contain;" />
            <div style="font-size:11px;font-weight:700;margin-top:4px;">${d.name}</div>
            <div style="color:#f97316;font-weight:700;font-size:12px;">${d.price} ₽</div>
          </div>`).join('');
        const sellSum = drops.reduce((s, d) => s + d.price, 0);
        document.getElementById('cb-d-sell').textContent = `Продать (${sellSum} ₽)`;
        modal.style.display = 'block';
      }, (dur * 1000) + 100);
    }

    btnGo.onclick = () => runSpin(false);
    btnFast.onclick = () => runSpin(true);

    document.getElementById('cb-d-keep').onclick = () => {
      lastDrops = [];
      modal.style.display = 'none';
      rBox.style.display = 'none';
      heroBox.style.display = 'block';
    };

    document.getElementById('cb-d-sell').onclick = () => {
      if (lastDrops.length) {
        const inv = JSON.parse(localStorage.getItem('cb_sim_inv') || '[]');
        inv.splice(0, lastDrops.length);
        localStorage.setItem('cb_sim_inv', JSON.stringify(inv));
        setBal(getBal() + lastDrops.reduce((s, d) => s + d.price, 0));
      }
      lastDrops = [];
      modal.style.display = 'none';
      rBox.style.display = 'none';
      heroBox.style.display = 'block';
    };
  }

  window.CBSim = { getBal, setBal };
  function init() {
    renderBal();
    hookWallet();
    renderProfileApp();
    initCasePage();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
