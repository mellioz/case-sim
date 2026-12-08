(function () {
  const SB_URL = 'https://sdmyopbmqkxvwvebkrrk.supabase.co/rest/v1/players';
  const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNkbXlvcGJtcWt4dnd2ZWJrcnJrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY2NjMzODksImV4cCI6MjExMjIzOTM4OX0.sytKCkP5worUnNnseloTjv5MdiJWkgk9YJTdtstxU7o';
  const SB_HDR = { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' };

  async function sbGetPlayer(u) {
    const r = await fetch(`${SB_URL}?username=eq.${encodeURIComponent(u)}&select=*`, { headers: SB_HDR });
    const arr = await r.json();
    return Array.isArray(arr) && arr[0] ? arr[0] : null;
  }
  async function sbPatchPlayer(u, data) {
    return fetch(`${SB_URL}?username=eq.${encodeURIComponent(u)}`, {
      method: 'PATCH', headers: SB_HDR, body: JSON.stringify(data)
    }).catch(() => {});
  }
  async function sbCreatePlayer(u, p) {
    return fetch(SB_URL, {
      method: 'POST', headers: { ...SB_HDR, Prefer: 'return=representation' },
      body: JSON.stringify({ username: u, password: p, balance: 1000, inv: [], stats: { cases: 0, upgrades: 0, contracts: 0, withdrawn: 0, items: 0, best: null } })
    }).then((r) => r.json());
  }
  function syncCloud() {
    const u = localStorage.getItem('cb_user');
    if (!u) return;
    sbPatchPlayer(u, {
      balance: getBal(),
      inv: JSON.parse(localStorage.getItem('cb_sim_inv') || '[]'),
      stats: JSON.parse(localStorage.getItem('cb_sim_stats') || '{"cases":0,"upgrades":0,"contracts":0,"withdrawn":0,"items":0,"best":null}')
    });
  }

  let soundOn = localStorage.getItem('cb_sound') !== '0';
  let sfxCtx = null;
  const sfxCache = {};
  function getSfxPrefix() {
    return (location.pathname.includes('/case/') || location.pathname.includes('/user/')) ? '../sounds/' : './sounds/';
  }
  function loadSfx(file) {
    if (sfxCache[file]) return Promise.resolve(sfxCache[file]);
    try {
      if (!sfxCtx) sfxCtx = new (window.AudioContext || window.webkitAudioContext)();
      sfxCache[file] = fetch(getSfxPrefix() + file)
        .then((r) => r.arrayBuffer())
        .then((ab) => sfxCtx.decodeAudioData(ab))
        .catch(() => null);
      return sfxCache[file];
    } catch { return Promise.resolve(null); }
  }
  function playSfx(file, vol = 0.25) {
    if (!soundOn) return;
    try {
      if (!sfxCtx) sfxCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (sfxCtx.state === 'suspended') sfxCtx.resume();
      loadSfx(file).then((buf) => {
        if (buf) {
          const src = sfxCtx.createBufferSource();
          const g = sfxCtx.createGain();
          g.gain.value = vol;
          src.buffer = buf;
          src.connect(g);
          g.connect(sfxCtx.destination);
          src.start(0);
        } else {
          const a = new Audio(getSfxPrefix() + file);
          a.volume = vol;
          a.play().catch(() => {});
        }
      });
    } catch {}
  }
  function playTick() { playSfx('step.mp3', 0.25); }
  function playStart() { playSfx('start.mp3', 0.18); }
  function playWin() { playSfx('finish.mp3', 0.28); playSfx('applause.mp3', 0.22); }
  function playLose() { playSfx('explosion.mp3', 0.5); }
  function playCoins() { playSfx('coins.mp3', 0.3); }
  function playChoose() { playSfx('choose.mp3', 0.3); }
  function playFireworks() { playSfx('fireworks-start.mp3', 0.15); }

  function syncTickTrack(el, stepPx, durSec) {
    if (!soundOn) return;
    const endAt = performance.now() + durSec * 1000;
    let lastIdx = -1;
    function step(now) {
      try {
        const m = new DOMMatrix(getComputedStyle(el).transform);
        const idx = Math.floor(Math.abs(m.m41) / stepPx);
        if (idx > lastIdx) {
          lastIdx = idx;
          playTick();
        }
      } catch {}
      if (now < endAt) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function syncTickWheel(el, degStep, durSec) {
    if (!soundOn) return;
    const endAt = performance.now() + durSec * 1000;
    let prevAng = 0;
    let totalAng = 0;
    let lastStep = 0;
    function step(now) {
      try {
        const m = new DOMMatrix(getComputedStyle(el).transform);
        let ang = Math.atan2(m.b, m.a) * (180 / Math.PI);
        if (ang < 0) ang += 360;
        let diff = ang - prevAng;
        if (diff < -180) diff += 360;
        if (diff > 0) totalAng += diff;
        prevAng = ang;
        const cur = Math.floor(totalAng / degStep);
        if (cur > lastStep) {
          lastStep = cur;
          playTick();
        }
      } catch {}
      if (now < endAt) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function pickWeighted(arr, basePrice) {
    const boost = parseFloat(localStorage.getItem('cb_admin_case_boost') || '1');
    const prices = arr.map((it) => Math.max(it.price || 50, 1));
    if (boost >= 100) {
      let maxIdx = 0;
      for (let i = 1; i < prices.length; i++) if (prices[i] > prices[maxIdx]) maxIdx = i;
      return arr[maxIdx];
    }
    let exp = 1.25;
    if (basePrice && prices.length > 1) {
      const minP = Math.min(...prices), maxP = Math.max(...prices);
      const targetRtp = Math.min(maxP * 0.95, Math.max(minP * 1.05, basePrice * 0.80));
      if (targetRtp > minP && targetRtp < maxP) {
        let lo = 0.35, hi = 2.8;
        for (let step = 0; step < 16; step++) {
          const mid = (lo + hi) / 2;
          let ws = 0, ev = 0;
          for (let i = 0; i < prices.length; i++) {
            const w = 1 / Math.pow(prices[i], mid);
            ws += w; ev += w * prices[i];
          }
          if ((ev / ws) > targetRtp) lo = mid; else hi = mid;
        }
        exp = (lo + hi) / 2;
      }
    }
    const thresh = basePrice || 500;
    const weights = prices.map((p) => (1 / Math.pow(p, exp)) * (p >= thresh ? boost : 1));
    const sum = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * sum;
    for (let i = 0; i < arr.length; i++) {
      r -= weights[i];
      if (r <= 0) return arr[i];
    }
    return arr[0];
  }

  function spawnConfetti(host) {
    if (!host) return;
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const c = document.createElement('canvas');
    c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:50;';
    c.width = host.clientWidth || 400;
    c.height = host.clientHeight || 260;
    host.appendChild(c);
    const ctx = c.getContext('2d');
    const cols = ['#f97316', '#fbbf24', '#22c55e', '#38bdf8', '#a855f7', '#ef4444'];
    const parts = Array.from({ length: 48 }, () => ({
      x: c.width / 2 + (Math.random() * 80 - 40),
      y: c.height / 2,
      vx: Math.random() * 10 - 5,
      vy: -(Math.random() * 8 + 3),
      s: Math.random() * 6 + 4,
      col: cols[Math.floor(Math.random() * cols.length)],
      a: 1
    }));
    function tick() {
      ctx.clearRect(0, 0, c.width, c.height);
      let alive = false;
      for (const p of parts) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.25;
        p.a -= 0.015;
        if (p.a > 0) {
          alive = true;
          ctx.globalAlpha = Math.max(0, p.a);
          ctx.fillStyle = p.col;
          ctx.fillRect(p.x, p.y, p.s, p.s * 0.6);
        }
      }
      if (alive) requestAnimationFrame(tick);
      else c.remove();
    }
    requestAnimationFrame(tick);
  }

  function showToast(msg, type = 'ok') {
    let box = document.getElementById('cb-toast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'cb-toast';
      box.style.cssText = 'position:fixed;bottom:62px;right:16px;z-index:999999;padding:12px 20px;border-radius:12px;font-weight:800;font-size:13px;color:#fff;background:linear-gradient(160deg,rgba(30,36,52,0.96),rgba(15,19,28,0.98));box-shadow:inset 0 1px 0 rgba(255,255,255,0.16), 0 14px 32px rgba(0,0,0,0.65);backdrop-filter:blur(12px);transition:opacity 0.3s;pointer-events:none;max-width:340px;';
      document.body.appendChild(box);
    }
    box.style.border = `1px solid ${type === 'err' ? '#ef4444' : '#22c55e'}`;
    box.textContent = msg;
    box.style.opacity = '1';
    clearTimeout(box._t);
    box._t = setTimeout(() => { box.style.opacity = '0'; }, 3200);
  }

  function fixImg(src) {
    if (!src) return '';
    const sub = location.pathname.includes('/case/') || location.pathname.includes('/user/');
    return src.replace(/^(?:\.\.\/|\.\/)+_external\//, (sub ? '../' : './') + '_external/');
  }
  const KEY = 'cb_sim_balance';
  if (localStorage.getItem(KEY) === null) localStorage.setItem(KEY, '1000');

  if (!localStorage.getItem('cb_sim_seeded')) {
    const POOL = [
      { name: 'AWP | Фобос', price: 145, img: '../_external/cdn6.gamecontent.io/images/skin/2157/middle-5c793ddb47c54.png' },
      { name: 'AWP | Мортис', price: 240, img: '../_external/cdn6.gamecontent.io/images/skin/3684/middle-5c793f5ad7283.png' },
      { name: 'AWP | Древесная гадюка', price: 259, img: '../_external/cdn6.gamecontent.io/images/skin/9053/middle-67371dfa7df02.png' },
      { name: 'AWP | Элитное снаряжение', price: 680, img: '../_external/cdn6.gamecontent.io/images/skin/1872/middle-5c793d9da2639.png' },
      { name: 'AK-47 | Снежный вихрь', price: 1105, img: '../_external/cdn6.gamecontent.io/images/skin/1552/middle-5c793d5037144.png' },
      { name: 'AWP | Скоростной зверь', price: 2328, img: '../_external/cdn6.gamecontent.io/images/skin/1307/middle-5c793d24e8b5e.png' },
      { name: 'Desert Eagle | Поток информации', price: 2480, img: '../_external/cdn6.gamecontent.io/images/skin/14386/middle-5f387ac223a8d.png' },
      { name: 'AWP | Красная линия', price: 2895, img: '../_external/cdn6.gamecontent.io/images/skin/139/middle-5c793abc3f25a.png' },
      { name: 'AWP | Поток информации', price: 3002, img: '../_external/cdn6.gamecontent.io/images/skin/19693/middle-67f7e6545f7c5.png' },
      { name: 'AWP | Азимов', price: 5300, img: '../_external/cdn6.gamecontent.io/images/skin/496/middle-674877620a8d7.png' }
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
    syncCloud();
  }

  function fmtNum(v, dec) {
    const n = Number(v || 0);
    const s = dec !== undefined ? n.toFixed(dec) : String(Math.round(n * 100) / 100);
    const parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return parts.join('.');
  }
  function renderBal() {
    const el = document.getElementById('user-balance');
    if (el) el.textContent = fmtNum(getBal(), 2);
    const pBal = document.getElementById('cb-p-bal');
    if (pBal) pBal.textContent = fmtNum(getBal(), 2) + ' ₽';
  }

  function hookWallet() {
    const sub = location.pathname.includes('/case/') || location.pathname.includes('/user/');
    const pfx = sub ? '../' : './';
    document.querySelectorAll('nav#w0 a, #mobile-menu a').forEach((a) => {
      const t = (a.textContent || '').trim();
      if (t.includes('Апгрейд')) a.href = pfx + 'upgrade.html';
      else if (t.includes('Контракты')) a.href = pfx + 'contract.html';
    });
    const wallet = document.querySelector('a[data-hystmodal="#funds-modal"]');
    if (wallet) {
      wallet.title = 'Пополнить виртуальный баланс (+1000 ₽)';
      wallet.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f97316" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;"><rect x="2" y="6" width="20" height="14" rx="3"/><path d="M16 13h4"/><path d="M2 10h20"/></svg>';
      wallet.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        setBal(getBal() + 1000);
      }, true);
    }
    document.querySelectorAll('.steamLogout').forEach((el) => {
      el.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>';
    });
    const auth = document.getElementById('auth-block');
    if (auth) {
      auth.style.maxWidth = '100%';
      auth.querySelectorAll('a[href*="user/"], a[href*="profile.html"]').forEach((a) => {
        a.href = pfx + 'user/76561199688574118.html';
      });
    }
  }

  function getAvatar(name) {
    const cur = localStorage.getItem('cb_user');
    if (cur && name === cur) {
      try {
        const st = JSON.parse(localStorage.getItem('cb_sim_stats') || '{}');
        if (st.avatar) return st.avatar;
      } catch {}
    }
    const u = String(name || 'G');
    const cols = ['#f97316', '#3b82f6', '#8b5cf6', '#10b981', '#ec4899', '#eab308', '#06b6d4'];
    let h = 0;
    for (let i = 0; i < u.length; i++) h = (h * 31 + u.charCodeAt(i)) >>> 0;
    const bg = cols[h % cols.length];
    const ch = (u.slice(0, 2) || 'G').toUpperCase().replace(/[<>&"']/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"><rect width="80" height="80" rx="40" fill="${bg}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#fff" font-family="Arial,sans-serif" font-size="30" font-weight="700">${ch}</text></svg>`;
    return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
  }

  function renderProfileApp() {
    const app = document.getElementById('profile-app');
    if (!app) return;

    const uName = localStorage.getItem('cb_user') || 'Гость';
    document.title = 'Мой профиль - ' + uName;
    const st = JSON.parse(localStorage.getItem('cb_sim_stats') || '{"cases":0,"upgrades":0,"contracts":0,"withdrawn":0,"items":0,"best":null}');
    const inv = JSON.parse(localStorage.getItem('cb_sim_inv') || '[]');
    const sum = Math.round(inv.reduce((s, i) => s + (i.price || 0), 0) * 100) / 100;

    app.innerHTML = `
      <style>
        .cb-p-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:14px; margin:20px 0 28px; }
        @media(max-width:960px){ .cb-p-grid{grid-template-columns:1fr;} }
        .cb-p-col { display:flex; flex-direction:column; gap:14px; min-width:0; }
        .cb-p-card { background:#1a1e28; border:1px solid #262c3a; border-radius:6px; padding:16px; color:#e2e8f0; min-width:0; box-sizing:border-box; }
        .cb-p-h { font-size:13px; font-weight:700; text-transform:uppercase; margin-bottom:10px; }
        .cb-p-muted { font-size:12px; color:#64748b; }
        .cb-p-row { display:flex; gap:8px; margin-top:10px; }
        .cb-p-row input { flex:1; min-width:0; background:#12151c; border:1px solid #262c3a; color:#cbd5e1; padding:8px 10px; border-radius:4px; font-size:12px; }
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
            <div style="font-size:18px;font-weight:700;margin-top:4px;"><span style="color:#f97316;">${fmtNum(st.withdrawn)} ₽</span> <span class="cb-p-muted">${st.items} предметов</span></div>
          </div>
        </div>
        <div class="cb-p-col">
          <div class="cb-p-card" style="text-align:center;">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#94a3b8;"><span>${localStorage.getItem('cb_user') || 'Гость'}</span><button id="cb-prof-settings" class="cb-3d cb-3d-dark" style="padding:5px 10px;font-size:11px;">НАСТРОЙКИ ⚙️</button></div>
            <img src="${getAvatar(localStorage.getItem('cb_user') || 'Гость')}" style="width:76px;height:76px;border-radius:50%;border:2px solid #f97316;margin:10px auto;" />
            <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid #262c3a;padding-top:10px;margin-top:8px;">
              <b id="cb-p-bal" style="font-size:16px;white-space:nowrap;">${fmtNum(getBal(), 2)} ₽</b>
              <button class="cb-p-btn" onclick="CBSim.setBal(CBSim.getBal()+1000)">+ ПОПОЛНИТЬ</button>
            </div>
            <div style="display:flex;gap:8px;margin-top:10px;">
              ${localStorage.getItem('cb_user') === 'KioMell' ? '<button id="cb-prof-adm" class="cb-3d cb-3d-orange" style="flex:1;padding:8px;font-size:11px;">👑 АДМИН</button>' : ''}
              <button id="cb-prof-logout" class="cb-3d cb-3d-dark" style="flex:1;padding:8px;font-size:11px;">🚪 ВЫЙТИ</button>
            </div>
          </div>
          <div class="cb-p-card">
            <div class="cb-p-h" style="text-align:center;">ЛУЧШИЙ ДРОП</div>
            ${st.best ? `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;"><div style="min-width:0;"><div style="font-size:13px;font-weight:600;word-break:break-word;">${st.best.name}</div><div style="color:#f97316;font-weight:700;">${fmtNum(st.best.price)} ₽</div></div><img src="${fixImg(st.best.img)}" style="width:64px;height:48px;object-fit:contain;flex-shrink:0;" /></div>` : '<div class="cb-p-muted" style="text-align:center;">Пока нет дропа</div>'}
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
        <button class="cb-p-btn" id="cb-sell-all">${inv.length ? `ПРОДАТЬ ВСЕ СКИНЫ (${fmtNum(sum, 0)} ₽)` : 'НЕТ ПРЕДМЕТОВ ДЛЯ ПРОДАЖИ'}</button>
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
          <div style="color:#f97316;font-weight:700;font-size:13px;">${fmtNum(it.price)} ₽</div>
          <div style="text-align:center;margin:10px 0;"><img src="${fixImg(it.img)}" style="width:175px;height:120px;object-fit:contain;" /></div>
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
          syncCloud();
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
    const pSet = document.getElementById('cb-prof-settings');
    if (pSet) pSet.onclick = () => {
      const u = localStorage.getItem('cb_user') || '';
      const m = document.createElement('div');
      m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.75);backdrop-filter:blur(6px);z-index:99999;display:grid;place-items:center;';
      m.innerHTML = `
        <div class="cb-glass" style="padding:22px;width:340px;color:#fff;border-color:rgba(249,115,22,0.55);">
          <h3 style="margin:0 0 12px;font-size:18px;">⚙️ Настройки профиля</h3>
          <div style="font-size:12px;color:#94a3b8;margin-bottom:14px;">Аккаунт: <b style="color:#fff;">${u || 'Гость'}</b></div>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <input id="set-ava-in" type="file" accept="image/*" style="display:none;" />
            <div style="display:flex;gap:8px;">
              <button id="set-ava-btn" class="cb-3d cb-3d-orange" style="flex:1;padding:10px;font-size:12px;">🖼️ Своя аватарка</button>
              <button id="set-ava-rst" class="cb-3d cb-3d-dark" title="Сбросить аватарку" style="padding:10px 12px;font-size:12px;">↺</button>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <input id="set-pass-in" type="password" class="cb-in" placeholder="Новый пароль" style="flex:1;padding:9px;font-size:12px;" />
              <button id="set-pass-btn" class="cb-3d cb-3d-green" style="padding:9px 12px;font-size:12px;white-space:nowrap;">🔑 Сменить</button>
            </div>
            <button id="set-snd" class="cb-3d cb-3d-dark" style="padding:10px;font-size:13px;">${soundOn ? '🔊 Звук: ВКЛ' : '🔇 Звук: ВЫКЛ'}</button>
            ${u === 'KioMell' ? '<button id="set-adm" class="cb-3d cb-3d-orange" style="padding:10px;font-size:13px;">👑 Админ-панель (БД)</button>' : ''}
            <button id="set-out" class="cb-3d cb-3d-dark" style="padding:10px;font-size:13px;border-color:rgba(239,68,68,0.45);color:#fca5a5;">🚪 Выйти из аккаунта</button>
            <button id="set-cl" class="cb-3d cb-3d-dark" style="padding:9px;font-size:12px;">Закрыть</button>
          </div>
        </div>`;
      document.body.appendChild(m);
      document.getElementById('set-cl').onclick = () => m.remove();
      const applyAva = (url) => {
        const curSt = JSON.parse(localStorage.getItem('cb_sim_stats') || '{"cases":0,"upgrades":0,"contracts":0,"withdrawn":0,"items":0,"best":null}');
        if (url) curSt.avatar = url; else delete curSt.avatar;
        localStorage.setItem('cb_sim_stats', JSON.stringify(curSt));
        syncCloud();
        const finalAva = getAvatar(u);
        document.querySelectorAll('#auth-block img, #mobile-menu .auth-info img').forEach((im) => { im.src = finalAva; });
        renderProfileApp();
      };
      document.getElementById('set-ava-btn').onclick = () => document.getElementById('set-ava-in').click();
      document.getElementById('set-ava-rst').onclick = () => { applyAva(null); showToast('Аватарка сброшена'); };
      document.getElementById('set-ava-in').onchange = (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const fr = new FileReader();
        fr.onload = () => {
          const img = new Image();
          img.onload = () => {
            const c = document.createElement('canvas');
            c.width = 128; c.height = 128;
            const ctx = c.getContext('2d');
            const minS = Math.min(img.width, img.height);
            ctx.drawImage(img, (img.width - minS) / 2, (img.height - minS) / 2, minS, minS, 0, 0, 128, 128);
            applyAva(c.toDataURL('image/jpeg', 0.82));
            showToast('Аватарка обновлена!');
          };
          img.src = fr.result;
        };
        fr.readAsDataURL(file);
      };
      document.getElementById('set-pass-btn').onclick = async () => {
        const np = document.getElementById('set-pass-in').value;
        if (!np || np.length < 3) return showToast('Пароль минимум 3 символа', 'err');
        if (!u) return showToast('Сначала войди в аккаунт', 'err');
        await sbPatchPlayer(u, { password: np });
        document.getElementById('set-pass-in').value = '';
        showToast('🔑 Пароль обновлён в БД!');
      };
      document.getElementById('set-snd').onclick = (e) => {
        soundOn = !soundOn;
        localStorage.setItem('cb_sound', soundOn ? '1' : '0');
        e.target.textContent = soundOn ? '🔊 Звук: ВКЛ' : '🔇 Звук: ВЫКЛ';
        const sb = document.getElementById('cb-sound-btn');
        if (sb) sb.textContent = soundOn ? '🔊 Звук' : '🔇 Звук';
      };
      const sa = document.getElementById('set-adm');
      if (sa) sa.onclick = () => { m.remove(); if (window.CBSimOpenAdmin) window.CBSimOpenAdmin(); };
      document.getElementById('set-out').onclick = () => { if (window.CBSimLogout) window.CBSimLogout(); };
    };
    const pAdm = document.getElementById('cb-prof-adm');
    if (pAdm) pAdm.onclick = () => { if (window.CBSimOpenAdmin) window.CBSimOpenAdmin(); };
    const pOut = document.getElementById('cb-prof-logout');
    if (pOut) pOut.onclick = () => { if (window.CBSimLogout) window.CBSimLogout(); };
  }

  async function initCasePage() {
    if (!location.pathname.includes('/case/')) return;
    const items = [];
    document.querySelectorAll('.unit').forEach((card) => {
      if (card.closest('#live-drops')) return;
      const img = card.querySelector('img[src*="/images/skin/"]');
      if (!img) return;
      const dp = parseFloat(card.getAttribute('data-price') || '');
      const priceEl = card.querySelector('.price');
      const priceText = (priceEl ? priceEl.innerText : card.innerText || '').replace(/\u00A0/g, ' ').trim();
      const priceM = priceText.match(/(\d[\d\s]*(?:[.,]\d+)?)/);
      const price = (!isNaN(dp) && dp > 0) ? dp : (priceM ? parseFloat(priceM[1].replace(/\s+/g, '').replace(',', '.')) : 100);
      const titleEl = card.querySelector('.unit-title');
      const name = (img.alt || '').trim() || (titleEl ? titleEl.innerText.replace(/\s+/g, ' ').trim() : '') || 'Скин CS2';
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

    const firstUnit = document.querySelector('.unit');
    const contentTitle = Array.from(document.querySelectorAll('h1,h2,h3,div,span')).find((el) => el.textContent.trim() === 'СОДЕРЖИМОЕ КЕЙСА');
    const titleParent = contentTitle ? contentTitle.closest('section, div[class]') : null;
    const anchor = titleParent || (firstUnit ? firstUnit.parentElement.parentElement : null);

    const box = document.createElement('div');
    box.style.cssText = 'grid-column:1 / -1;width:100%;max-width:980px;margin:0 auto 24px;color:#fff;position:relative;z-index:20;text-align:center;box-sizing:border-box;padding:0 12px;';
    box.innerHTML = `
      <div id="cb-case-hero" style="margin:6px auto 16px;position:relative;display:inline-flex;align-items:center;justify-content:center;padding:20px;border-radius:50%;border:2px dashed rgba(249,115,22,0.38);box-shadow:0 0 42px rgba(249,115,22,0.14);">
        ${meta.img ? `<img src="${meta.img}" style="width:220px;height:180px;object-fit:contain;filter:drop-shadow(0 0 28px rgba(249,115,22,0.28));" />` : ''}
        <button id="cb-case-fav" type="button" title="В избранное" class="cb-3d cb-3d-dark" style="position:absolute;top:6px;right:6px;width:34px;height:34px;padding:0;border-radius:50%;font-size:16px;display:grid;place-items:center;">♡</button>
      </div>
      <div id="cb-roulettes-wrap" style="display:none;flex-direction:column;gap:12px;margin-bottom:16px;"></div>
      <div style="display:flex;justify-content:center;align-items:center;gap:6px;margin-bottom:14px;font-size:13px;color:#94a3b8;flex-wrap:wrap;">
        <span>Открыть</span>
        <span id="cb-cnt-btns" style="display:inline-flex;gap:4px;"></span>
        <span>раз</span>
      </div>
      <div style="display:flex;justify-content:center;align-items:center;flex-wrap:wrap;gap:12px;">
        <button id="cb-spin-go" class="cb-3d cb-3d-orange" style="padding:13px 28px;font-size:13px;text-transform:uppercase;">ОТКРЫТЬ ЗА ${fmtNum(basePrice)} ₽</button>
        <button id="cb-spin-fast" class="cb-3d cb-3d-dark" style="padding:13px 28px;font-size:13px;text-transform:uppercase;border:1px solid rgba(249,115,22,0.5);">⚡ БЫСТРО ЗА ${fmtNum(basePrice)} ₽</button>
      </div>
      <div id="cb-drop-modal" class="cb-glass" style="display:none;margin:18px auto 0;max-width:720px;padding:20px;text-align:center;">
        <div id="cb-drops-grid" style="display:flex;flex-wrap:wrap;justify-content:center;gap:12px;margin-bottom:16px;"></div>
        <button id="cb-d-keep" class="cb-3d cb-3d-green" style="padding:10px 20px;margin-right:10px;font-size:13px;">В инвентарь</button>
        <button id="cb-d-sell" class="cb-3d cb-3d-dark" style="padding:10px 20px;font-size:13px;">Продать всё</button>
      </div>
    `;
    if (anchor && anchor.parentElement) anchor.parentElement.insertBefore(box, anchor);
    else document.body.prepend(box);

    const cntWrap = document.getElementById('cb-cnt-btns');
    const btnGo = document.getElementById('cb-spin-go');
    const btnFast = document.getElementById('cb-spin-fast');

    function updatePriceBtns() {
      const total = basePrice * openCount;
      btnGo.textContent = `ОТКРЫТЬ ЗА ${fmtNum(total)} ₽`;
      btnFast.textContent = `⚡ БЫСТРО ЗА ${fmtNum(total)} ₽`;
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
    const caseFavBtn = document.getElementById('cb-case-fav');
    if (caseFavBtn) {
      const favKey = 'case/' + slug + '.html';
      const paintFav = () => {
        let favs = [];
        try { favs = JSON.parse(localStorage.getItem('cb_fav_cases') || '[]'); } catch {}
        const on = Array.isArray(favs) && favs.includes(favKey);
        caseFavBtn.textContent = on ? '♥' : '♡';
        caseFavBtn.style.color = on ? '#ef4444' : '#cbd5e1';
      };
      paintFav();
      caseFavBtn.onclick = () => {
        let favs = [];
        try { favs = JSON.parse(localStorage.getItem('cb_fav_cases') || '[]'); } catch {}
        if (!Array.isArray(favs)) favs = [];
        if (favs.includes(favKey)) favs = favs.filter((x) => x !== favKey);
        else favs.push(favKey);
        localStorage.setItem('cb_fav_cases', JSON.stringify(favs));
        paintFav();
      };
    }
    const rWrap = document.getElementById('cb-roulettes-wrap');
    const modal = document.getElementById('cb-drop-modal');

    const topItems = [...items].sort((a, b) => b.price - a.price).slice(0, Math.max(3, Math.ceil(items.length * 0.2)));

    function fillTrackEl(trackEl, winIdx, forcedWin) {
      trackEl.innerHTML = '';
      let winItem = null;
      const baitSide = Math.random() < 0.5 ? winIdx - 1 : winIdx + 1;
      for (let i = 0; i < 62; i++) {
        let it;
        if (i === winIdx && forcedWin) it = forcedWin;
        else if (i === baitSide && Math.random() < 0.75) it = topItems[Math.floor(Math.random() * topItems.length)];
        else it = items[Math.floor(Math.random() * items.length)];
        if (i === winIdx) winItem = it;
        const rarCol = it.price >= basePrice * 3 ? '#ef4444' : (it.price >= basePrice ? '#a855f7' : '#3b82f6');
        const tile = document.createElement('div');
        tile.style.cssText = `flex:0 0 142px;height:132px;margin:0 6px;background:linear-gradient(170deg,#232938,#131722);border-radius:10px;border:1px solid rgba(255,255,255,0.08);border-bottom:3px solid ${rarCol};box-shadow:inset 0 1px 0 rgba(255,255,255,0.12), 0 6px 14px rgba(0,0,0,0.45);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px;text-align:center;transition:transform 0.28s, box-shadow 0.28s, border-color 0.28s;`;
        tile.innerHTML = `<img src="${it.img}" style="width:112px;height:82px;object-fit:contain;" /><div style="font-size:11px;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:128px;">${it.name}</div><div style="font-size:11px;color:#fb923c;font-weight:700;">${fmtNum(it.price)} ₽</div>`;
        trackEl.appendChild(tile);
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

      function finishSpin(drops) {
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
        syncCloud();

        const dg = document.getElementById('cb-drops-grid');
        dg.innerHTML = drops.map((d) => `
          <div class="cb-drop-card" style="width:154px;padding:10px;">
            <img src="${d.img}" style="width:124px;height:90px;object-fit:contain;filter:drop-shadow(0 6px 10px rgba(0,0,0,0.5));" />
            <div style="font-size:11px;font-weight:700;margin-top:6px;">${d.name}</div>
            <div style="color:#fb923c;font-weight:800;font-size:12px;margin-top:2px;">${fmtNum(d.price)} ₽</div>
          </div>`).join('');
        const sellSum = Math.round(drops.reduce((s, d) => s + d.price, 0) * 100) / 100;
        document.getElementById('cb-d-sell').textContent = `Продать (${fmtNum(sellSum, 2)} ₽)`;
        modal.style.display = 'block';
        if (fast) spawnConfetti(modal);
      }

      const drops = [];
      for (let k = 0; k < openCount; k++) drops.push(pickWeighted(items, basePrice));

      if (fast) {
        rWrap.style.display = 'none';
        playWin();
        finishSpin(drops);
        return;
      }

      rWrap.style.display = openCount > 1 ? 'grid' : 'flex';
      if (openCount > 1) {
        const cols = openCount === 2 ? 2 : 3;
        rWrap.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
        rWrap.style.gap = '12px';
      } else {
        rWrap.style.flexDirection = 'column';
      }
      rWrap.innerHTML = '';

      const winIdx = 50;
      const tracks = [];
      for (let k = 0; k < openCount; k++) {
        const w = drops[k];
        const row = document.createElement('div');
        row.className = 'cb-roulette-box';
        row.style.cssText = 'position:relative;overflow:hidden;height:156px;border-radius:14px;min-width:0;';
        row.innerHTML = `<div class="cb-ptr" style="position:absolute;top:0;bottom:0;left:50%;width:3px;background:linear-gradient(180deg,#fbbf24,#f97316,#fbbf24);box-shadow:0 0 14px #f97316;z-index:10;transform:translateX(-50%);transition:opacity 0.3s;"><div style="position:absolute;top:0;left:50%;transform:translateX(-50%);width:0;height:0;border-left:8px solid transparent;border-right:8px solid transparent;border-top:10px solid #fbbf24;"></div><div style="position:absolute;bottom:0;left:50%;transform:translateX(-50%);width:0;height:0;border-left:8px solid transparent;border-right:8px solid transparent;border-bottom:10px solid #fbbf24;"></div></div><div class="cb-track" style="display:flex;align-items:center;height:100%;will-change:transform;"></div>`;
        rWrap.appendChild(row);
        const tr = row.querySelector('.cb-track');
        fillTrackEl(tr, winIdx, w);
        tracks.push(tr);
      }

      const dur = 5.0;
      const curve = 'cubic-bezier(0.39, 0.575, 0.565, 1)';
      playStart();
      loadSfx('step.mp3');
      if (tracks[0]) syncTickTrack(tracks[0], 154, dur);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        tracks.forEach((tr) => {
          const boxW = tr.parentElement.clientWidth || 600;
          const winTile = tr.children[winIdx];
          const jitter = Math.random() * 88 - 44;
          const offset = winTile.offsetLeft + (winTile.offsetWidth / 2) - (boxW / 2) + jitter;
          tr.style.transition = `transform ${dur}s ${curve}`;
          tr.style.transform = `translateX(-${offset}px)`;
        });
      }));

      setTimeout(() => {
        rWrap.querySelectorAll('.cb-ptr').forEach((p) => { p.style.opacity = '0'; });
        tracks.forEach((tr) => {
          Array.from(tr.children).forEach((tile, idx) => {
            if (idx === winIdx) {
              tile.style.transform = 'scale(1.08)';
              tile.style.borderColor = '#fbbf24';
              tile.style.boxShadow = '0 0 28px rgba(249,115,22,0.85), inset 0 1px 0 rgba(255,255,255,0.3)';
            } else {
              tile.style.filter = 'grayscale(1)';
              tile.style.opacity = '0.32';
            }
          });
        });
        spawnConfetti(rWrap);
        playWin();
      }, dur * 1000);

      setTimeout(() => finishSpin(drops), (dur * 1000) + 450);
    }

    btnGo.onclick = () => runSpin(false);
    btnFast.onclick = () => runSpin(true);

    document.getElementById('cb-d-keep').onclick = () => {
      lastDrops = [];
      modal.style.display = 'none';
      rWrap.style.display = 'none';
      heroBox.style.display = 'block';
    };

    document.getElementById('cb-d-sell').onclick = () => {
      if (lastDrops.length) {
        const inv = JSON.parse(localStorage.getItem('cb_sim_inv') || '[]');
        inv.splice(0, lastDrops.length);
        localStorage.setItem('cb_sim_inv', JSON.stringify(inv));
        syncCloud();
        setBal(getBal() + lastDrops.reduce((s, d) => s + d.price, 0));
        playCoins();
      }
      lastDrops = [];
      modal.style.display = 'none';
      rWrap.style.display = 'none';
      heroBox.style.display = 'block';
    };

    const sortBox = document.querySelector('.case-assets .sort');
    const sortWrapper = document.querySelector('.case-assets .wrapper');
    if (sortBox && sortWrapper) {
      const curBtn = sortBox.querySelector('button.current');
      const opts = sortBox.querySelector('ul.options');
      const curSpan = curBtn ? curBtn.querySelector('span') : null;
      const setOpen = (open) => {
        sortBox.classList.toggle('open', open);
        if (curBtn) curBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (opts) opts.style.display = open ? 'block' : '';
      };
      if (curBtn && opts) {
        curBtn.style.position = 'relative';
        curBtn.style.zIndex = '30';
        curBtn.style.pointerEvents = 'auto';
        if (curSpan) curSpan.style.pointerEvents = 'none';
        curBtn.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(!sortBox.classList.contains('open'));
        };
        document.addEventListener('click', (e) => {
          if (!sortBox.contains(e.target)) setOpen(false);
        });
        opts.querySelectorAll('li[data-sort]').forEach((li) => {
          li.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            const mode = li.getAttribute('data-sort');
            opts.querySelectorAll('li').forEach((x) => x.classList.remove('active'));
            li.classList.add('active');
            if (curSpan) curSpan.textContent = li.textContent.trim();
            const units = Array.from(sortWrapper.querySelectorAll(':scope > .unit'));
            units.sort((a, b) => {
              if (mode === '1') return parseFloat(a.getAttribute('data-price') || 0) - parseFloat(b.getAttribute('data-price') || 0);
              if (mode === '2') return parseFloat(b.getAttribute('data-price') || 0) - parseFloat(a.getAttribute('data-price') || 0);
              return Number(a.getAttribute('data-order') || 0) - Number(b.getAttribute('data-order') || 0);
            });
            units.forEach((u) => sortWrapper.appendChild(u));
            setOpen(false);
          };
        });
      }
    }
  }

  function initUpgradeApp() {
    const app = document.getElementById('upgrade-app');
    if (!app) return;

    const TARGETS = [
      { name: 'AWP | Фобос', price: 145, img: './_external/cdn6.gamecontent.io/images/skin/2157/middle-5c793ddb47c54.png' },
      { name: 'AWP | Мортис', price: 240, img: './_external/cdn6.gamecontent.io/images/skin/3684/middle-5c793f5ad7283.png' },
      { name: 'AWP | Древесная гадюка', price: 259, img: './_external/cdn6.gamecontent.io/images/skin/9053/middle-67371dfa7df02.png' },
      { name: 'AWP | Элитное снаряжение', price: 680, img: './_external/cdn6.gamecontent.io/images/skin/1872/middle-5c793d9da2639.png' },
      { name: 'AK-47 | Снежный вихрь', price: 1105, img: './_external/cdn6.gamecontent.io/images/skin/1552/middle-5c793d5037144.png' },
      { name: 'AWP | Скоростной зверь', price: 2328, img: './_external/cdn6.gamecontent.io/images/skin/1307/middle-5c793d24e8b5e.png' },
      { name: 'Desert Eagle | Поток информации', price: 2480, img: './_external/cdn6.gamecontent.io/images/skin/14386/middle-5f387ac223a8d.png' },
      { name: 'AWP | Красная линия', price: 2895, img: './_external/cdn6.gamecontent.io/images/skin/139/middle-5c793abc3f25a.png' },
      { name: 'AWP | Поток информации', price: 3002, img: './_external/cdn6.gamecontent.io/images/skin/19693/middle-67f7e6545f7c5.png' },
      { name: '★ StatTrak™ Фальшион | Африканская сетка', price: 5010, img: './_external/cdn6.gamecontent.io/images/skin/1342/middle-5c793d3718a31.png' },
      { name: 'AWP | Азимов', price: 5300, img: './_external/cdn6.gamecontent.io/images/skin/496/middle-674877620a8d7.png' },
      { name: '★ Нож «Бродяга» | Северный лес', price: 5749, img: './_external/cdn6.gamecontent.io/images/skin/10120/middle-5de0f671dacc3.png' },
      { name: '★ Наваха | Убийство', price: 5988, img: './_external/cdn6.gamecontent.io/images/skin/4296/middle-5c793fe964ce2.png' },
      { name: 'M4A1-S | Огонь Чантико', price: 7460, img: './_external/cdn6.gamecontent.io/images/skin/2133/middle-5c793dcad6460.png' },
      { name: 'AWP | Боец', price: 7537, img: './_external/cdn6.gamecontent.io/images/skin/977/middle-5c793c9fe753e.png' },
      { name: '★ Перчатки спецназа | Градиент', price: 8307, img: './_external/cdn6.gamecontent.io/images/skin/3713/middle-5c793f6f85484.png' },
      { name: '★ Штык-нож | Ультрафиолет', price: 10124, img: './_external/cdn6.gamecontent.io/images/skin/1005/middle-5c793cb2a26b3.png' },
      { name: '★ Нож с лезвием-крюком | Гамма-волны', price: 10789, img: './_external/cdn6.gamecontent.io/images/skin/2190/middle-5c793df1dc0e7.png' },
      { name: 'Наклейка | Titan (голографическая) | Кёльн 2014', price: 13999, img: './_external/cdn6.gamecontent.io/images/skin/5159/middle-5c794094e76ba.png' },
      { name: 'StatTrak™ AK-47 | Топливный инжектор', price: 14849, img: './_external/cdn6.gamecontent.io/images/skin/1913/middle-5c793db3b2970.png' },
      { name: '★ Штык-нож | Зуб тигра', price: 17800, img: './_external/cdn6.gamecontent.io/images/skin/1016/middle-5c793cba5b98c.png' },
      { name: '★ Штык-нож M9 | Сажа', price: 20154, img: './_external/cdn6.gamecontent.io/images/skin/279/middle-5c793b35b8987.png' },
      { name: '★ StatTrak™ Нож «Бродяга» | Градиент', price: 22523, img: './_external/cdn6.gamecontent.io/images/skin/10695/middle-5e1b5c4a2fc79.png' },
      { name: '★ StatTrak™ Складной нож | Градиент', price: 24561, img: './_external/cdn6.gamecontent.io/images/skin/391/middle-5c793b7981ed4.png' },
      { name: 'AWP | Удар молнии', price: 29500, img: './_external/cdn6.gamecontent.io/images/skin/197/middle-5c793af560a85.png' },
      { name: '★ Нож-бабочка | Городская маскировка', price: 30780, img: './_external/cdn6.gamecontent.io/images/skin/783/middle-5c793c4c869c2.png' },
      { name: '★ Нож-бабочка | Ночь', price: 35555, img: './_external/cdn6.gamecontent.io/images/skin/780/middle-5c793c4ab88ad.png' },
      { name: 'Desert Eagle | Буря на закате 壱', price: 40478, img: './_external/cdn6.gamecontent.io/images/skin/1288/middle-5c793d1781a98.png' },
      { name: '★ Керамбит | Поверхностная закалка', price: 50000, img: './_external/cdn6.gamecontent.io/images/skin/318/middle-5c793b4bbe0e7.png' },
      { name: '★ Нож-бабочка | Зуб тигра', price: 72900, img: './_external/cdn6.gamecontent.io/images/skin/2855/middle-69cf91f9c0335.png' },
      { name: '★ Нож-бабочка | Волны', price: 148800, img: './_external/cdn6.gamecontent.io/images/skin/2862/middle-5c793edd9cc99.png' },
      { name: 'StatTrak™ M4A4 | Вой', price: 680000, img: './_external/cdn6.gamecontent.io/images/skin/1855/middle-5c793d91afa1f.png' }
    ];

    window.CBSimTargets = TARGETS;
    let selMyIdxs = new Set();
    let selTarget = null;
    let addBal = 0;
    let spinning = false;
    let fastMode = localStorage.getItem('cb_up_fast') === '1';
    let tgSearch = '';
    let tgSortAsc = true;

    function getInv() { return JSON.parse(localStorage.getItem('cb_sim_inv') || '[]'); }

    let prevHalf = 0;

    function updateWheelAnim(newHalf) {
      const w = app.querySelector('.up-wheel');
      if (!w) return;
      w.style.transition = 'none';
      w.style.setProperty('--half', prevHalf + 'deg');
      requestAnimationFrame(() => requestAnimationFrame(() => {
        w.style.transition = '--half 0.45s cubic-bezier(0.22,1,0.36,1)';
        w.style.setProperty('--half', newHalf + 'deg');
        prevHalf = newHalf;
      }));
    }

    function render() {
      const inv = getInv();
      const myItems = [...selMyIdxs].filter((i) => inv[i]).map((i) => inv[i]);
      const myItemsSum = Math.round(myItems.reduce((s, it) => s + it.price, 0) * 100) / 100;
      const needFor75 = selTarget ? Math.max(0, Math.ceil((selTarget.price * 75) / 90 - myItemsSum)) : Math.floor(getBal());
      const maxAdd = Math.min(Math.floor(getBal()), needFor75);
      if (addBal > maxAdd) addBal = maxAdd;
      const myTotal = myItemsSum + addBal;
      const chance = myTotal > 0 && selTarget ? Math.min(75, Math.max(1, (myTotal / selTarget.price) * 90)) : 0;
      const halfDeg = chance * 1.8;
      const wheelBg = `conic-gradient(from 180deg, #ef4444 0deg, #f97316 ${Math.min(halfDeg, 55)}deg, #eab308 ${Math.min(halfDeg, 100)}deg, #22c55e ${halfDeg}deg, #1e2330 ${halfDeg}deg ${360 - halfDeg}deg, #22c55e ${360 - halfDeg}deg, #eab308 ${Math.max(360 - halfDeg, 260)}deg, #f97316 ${Math.max(360 - halfDeg, 305)}deg, #ef4444 360deg)`;
      const chanceLabel = chance >= 70 ? 'очень высокий шанс' : (chance >= 45 ? 'высокий шанс' : (chance >= 20 ? 'неплохой шанс' : (chance > 0 ? 'низкий шанс' : 'выбери скин')));
      const chanceColor = chance >= 45 ? '#84cc16' : (chance >= 20 ? '#eab308' : '#ef4444');

      app.innerHTML = `
        <style>
          @property --half { syntax: '<angle>'; initial-value: 0deg; inherits: false; }
          .up-top { display:grid; grid-template-columns:minmax(0,1fr) 260px minmax(0,1fr); gap:16px; align-items:center; margin:16px 0; }
          @media(max-width:960px){ .up-top{grid-template-columns:1fr;} }
          .up-slot { background:#1a1e28; border:1px solid #262c3a; border-radius:8px; padding:16px; min-height:220px; display:flex; flex-direction:column; justify-content:space-between; min-width:0; overflow:hidden; box-sizing:border-box; }
          .up-wheel-wrap { display:flex; flex-direction:column; align-items:center; gap:12px; }
          .up-wheel { --half:${halfDeg}deg; width:220px; height:220px; border-radius:50%; position:relative; display:grid; place-items:center; background:conic-gradient(from 180deg, #ef4444 0deg, #f97316 calc(var(--half) * 0.4), #eab308 calc(var(--half) * 0.75), #22c55e var(--half), #1e2330 var(--half) calc(360deg - var(--half)), #22c55e calc(360deg - var(--half)), #eab308 calc(360deg - var(--half) * 0.75), #f97316 calc(360deg - var(--half) * 0.4), #ef4444 360deg); transition:--half 0.45s cubic-bezier(0.22,1,0.36,1); box-shadow:0 0 30px rgba(0,0,0,0.6); padding:16px; border:none; }
          .up-wheel::after { content:''; position:absolute; inset:-8px; border-radius:50%; background:repeating-conic-gradient(rgba(255,255,255,0.22) 0deg 1deg, transparent 1deg 6deg); -webkit-mask:radial-gradient(farthest-side, transparent calc(100% - 6px), #000 calc(100% - 5px)); pointer-events:none; }
          .up-wheel-in { width:168px; height:168px; border-radius:50%; background:radial-gradient(circle, #1e2433 0%, #12151c 100%); display:flex; flex-direction:column; align-items:center; justify-content:center; z-index:2; border:2px dashed rgba(255,255,255,0.18); position:relative; overflow:hidden; }
          .up-wheel-in::before { content:''; position:absolute; inset:26px; opacity:0.08; pointer-events:none; background:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64' fill='%2394a3b8'><path d='M36 10h-8l-2 6h12l-2-6zm4 8H24c-6 4-10 12-10 22 0 11 8 18 18 18s18-7 18-18c0-10-4-18-10-22z'/></svg>") center/contain no-repeat; }
          .up-lbl { position:absolute; font-size:11px; font-weight:700; color:#94a3b8; z-index:3; }
          .up-lbl.t { top:6px; left:50%; transform:translateX(-50%); }
          .up-lbl.b { bottom:6px; left:50%; transform:translateX(-50%); color:#fff; }
          .up-lbl.l { left:6px; top:50%; transform:translateY(-50%); }
          .up-lbl.r { right:6px; top:50%; transform:translateY(-50%); }
          .up-needle { position:absolute; inset:-10px; pointer-events:none; z-index:5; transition:transform 6.8s cubic-bezier(0.42,0.02,0.08,1); }
          .up-needle::before { content:''; position:absolute; bottom:-6px; left:50%; transform:translateX(-50%); width:0; height:0; border-left:12px solid transparent; border-right:12px solid transparent; border-bottom:24px solid #ffffff; filter:drop-shadow(0 0 6px #f97316) drop-shadow(0 0 12px #22c55e); }
          .up-go { width:100%; background:linear-gradient(90deg,#f97316,#fb923c); color:#fff; border:none; padding:12px; border-radius:6px; font-weight:800; font-size:14px; cursor:pointer; text-transform:uppercase; }
          .up-go:disabled { opacity:0.5; cursor:not-allowed; }
          .up-bar { display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:14px; }
          .up-mults { display:flex; gap:6px; flex-wrap:wrap; }
          .up-mbtn { background:#1a1e28; border:1px solid #262c3a; color:#cbd5e1; padding:7px 12px; border-radius:6px; font-size:12px; font-weight:700; cursor:pointer; }
          .up-mbtn:hover { border-color:#f97316; color:#fff; }
          .up-cols { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:16px; }
          @media(max-width:960px){ .up-cols{grid-template-columns:1fr;} }
          .up-box { background:#1a1e28; border:1px solid #262c3a; border-radius:8px; padding:14px; min-width:0; overflow:hidden; box-sizing:border-box; }
          .up-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(125px,1fr)); gap:8px; max-height:360px; overflow-y:auto; margin-top:10px; }
          .up-card { background:#12151c; border:1px solid #262c3a; border-radius:6px; padding:8px; cursor:pointer; text-align:center; }
          .up-card.sel { border-color:#f97316; box-shadow:0 0 0 1px #f97316; }
        </style>
        <div style="display:flex;justify-content:flex-start;margin-bottom:6px;">
          <button id="up-fast-tgl" style="background:${fastMode ? '#f97316' : '#1a1e28'};color:${fastMode ? '#fff' : '#94a3b8'};border:1px solid ${fastMode ? '#f97316' : '#262c3a'};padding:6px 12px;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;">⚡ Быстрая прокрутка: ${fastMode ? 'ВКЛ' : 'ВЫКЛ'}</button>
        </div>
        <div class="up-top">
          <div class="up-slot">
            <div style="font-size:12px;color:#cbd5e1;text-align:center;">${myItems.length ? (myItems.length < 6 ? `Можно добавить еще ${6 - myItems.length} предметов` : 'Максимум 6 предметов') : 'Выберите до 6 предметов на апгрейд'}</div>
            <div style="text-align:center;margin:10px 0;display:flex;flex-wrap:wrap;justify-content:center;gap:6px;">
              ${myItems.length === 0 ? `<svg width="140" height="80" viewBox="0 0 140 60" style="opacity:0.18;filter:drop-shadow(0 2px 6px #000);"><path fill="#94a3b8" d="M10 38 C35 38 65 32 90 22 L128 16 L124 26 L92 36 L86 44 L76 42 L68 48 L52 46 L20 44 Z"/></svg>` : (myItems.length === 1 ? `<img src="${fixImg(myItems[0].img)}" style="width:260px;height:175px;object-fit:contain;" />` : myItems.map((it) => `<img src="${fixImg(it.img)}" style="width:92px;height:66px;object-fit:contain;" />`).join(''))}
            </div>
            <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #a855f7;padding-bottom:8px;">
              <div>
                <div style="font-size:12px;color:#94a3b8;">${myItems.length === 1 ? myItems[0].name.split('|')[0].trim() : (myItems.length > 1 ? `Выбрано: ${myItems.length} шт.` : '—')}</div>
                <div style="font-size:14px;font-weight:700;color:#fff;">${myItems.length === 1 ? (myItems[0].name.split('|')[1] || '').trim() : ''}</div>
              </div>
              <b id="up-my-total" style="color:#f97316;font-size:16px;white-space:nowrap;flex-shrink:0;">${fmtNum(myTotal, 2)} ₽</b>
            </div>
          </div>
          <div class="up-wheel-wrap" style="padding:18px 28px;">
            <div class="up-wheel">
              <span class="up-lbl t">100%</span>
              <span class="up-lbl b">0%</span>
              <span class="up-lbl l">50%</span>
              <span class="up-lbl r">50%</span>
              <div id="up-needle" class="up-needle"></div>
              <div class="up-wheel-in">
                <div id="up-ch-num" style="font-size:30px;font-weight:800;color:${chanceColor};">${chance.toFixed(2)}%</div>
                <div style="font-size:11px;color:#cbd5e1;" id="up-msg">${chanceLabel}</div>
              </div>
            </div>
          </div>
          <div class="up-slot">
            <div style="font-size:12px;color:#cbd5e1;text-align:center;">Оружие, которое хотите получить</div>
            <div style="text-align:center;margin:10px 0;">${selTarget ? `<img src="${fixImg(selTarget.img)}" style="width:260px;height:175px;object-fit:contain;" />` : `<svg width="140" height="80" viewBox="0 0 140 60" style="opacity:0.18;transform:scaleX(-1);"><path fill="#94a3b8" d="M10 38 C35 38 65 32 90 22 L128 16 L124 26 L92 36 L86 44 L76 42 L68 48 L52 46 L20 44 Z"/></svg>`}</div>
            <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #3b82f6;padding-bottom:8px;">
              <div>
                <div style="font-size:12px;color:#94a3b8;">${selTarget ? selTarget.name.split('|')[0].trim() : '—'}</div>
                <div style="font-size:14px;font-weight:700;color:#fff;">${selTarget ? (selTarget.name.split('|')[1] || '').trim() : ''}</div>
              </div>
              <b style="color:#f97316;font-size:16px;white-space:nowrap;flex-shrink:0;">${selTarget ? fmtNum(selTarget.price, 2) : '0.00'} ₽</b>
            </div>
          </div>
        </div>
        <div class="up-bar">
          <div style="display:flex;align-items:center;gap:10px;background:#1a1e28;border:1px solid #262c3a;padding:8px 14px;border-radius:6px;">
            <span style="font-size:12px;color:#94a3b8;">Добавить баланс:</span>
            <input id="up-bal-sl" type="range" min="0" max="${maxAdd}" value="${addBal}" style="accent-color:#f97316;" />
            <b id="up-bal-val" style="color:#f97316;font-size:13px;">${fmtNum(addBal)} ₽</b>
            <span style="font-size:11px;color:#64748b;">(макс. ${fmtNum(maxAdd)} ₽)</span>
          </div>
          <button id="up-go" class="up-go" style="width:auto;min-width:190px;padding:12px 26px;" ${chance <= 0 ? 'disabled' : ''}>ПРОКАЧАТЬ</button>
          <div class="up-mults">
            <button class="up-mbtn" data-mult="2">x2</button>
            <button class="up-mbtn" data-mult="5">x5</button>
            <button class="up-mbtn" data-mult="10">x10</button>
            <button class="up-mbtn" data-ch="30">30%</button>
            <button class="up-mbtn" data-ch="50">50%</button>
            <button class="up-mbtn" data-ch="75">75%</button>
            <button id="up-shuffle" class="up-mbtn" title="Случайная цель">🔀</button>
            <input id="up-cust-x" type="number" step="0.5" min="1.2" placeholder="x?" style="width:52px;background:#12151c;border:1px solid #262c3a;color:#fff;border-radius:6px;padding:6px;font-size:12px;" />
            <input id="up-cust-ch" type="number" min="1" max="75" placeholder="%?" style="width:52px;background:#12151c;border:1px solid #262c3a;color:#fff;border-radius:6px;padding:6px;font-size:12px;" />
          </div>
        </div>
        <div class="up-cols">
          <div class="up-box">
            <div style="font-size:13px;font-weight:700;">Мои предметы (${inv.length})</div>
            <div class="up-grid" id="up-my-grid"></div>
          </div>
          <div class="up-box">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">
              <span style="font-size:13px;font-weight:700;">Выберите предмет</span>
              <div style="display:flex;gap:6px;">
                <button id="up-sort-btn" class="up-mbtn" style="padding:4px 8px;">Цена ${tgSortAsc ? '↑' : '↓'}</button>
                <input id="up-tg-search" value="${tgSearch}" placeholder="Поиск..." style="width:110px;background:#12151c;border:1px solid #262c3a;color:#fff;border-radius:6px;padding:4px 8px;font-size:12px;" />
              </div>
            </div>
            <div class="up-grid" id="up-tg-grid"></div>
          </div>
        </div>
      `;

      const fastBtn = document.getElementById('up-fast-tgl');
      if (fastBtn) fastBtn.onclick = () => {
        if (spinning) return;
        fastMode = !fastMode;
        localStorage.setItem('cb_up_fast', fastMode ? '1' : '0');
        render();
      };

      const sl = document.getElementById('up-bal-sl');
      if (sl) {
        sl.oninput = (e) => {
          addBal = Number(e.target.value);
          const tot = myItemsSum + addBal;
          const ch = tot > 0 && selTarget ? Math.min(75, Math.max(1, (tot / selTarget.price) * 90)) : 0;
          document.getElementById('up-bal-val').textContent = fmtNum(addBal) + ' ₽';
          document.getElementById('up-my-total').textContent = fmtNum(tot, 2) + ' ₽';
          document.getElementById('up-ch-num').textContent = ch.toFixed(2) + '%';
          document.getElementById('up-go').disabled = ch <= 0;
          updateWheelAnim(ch * 1.8);
        };
        sl.onchange = () => render();
      }

      const shuf = document.getElementById('up-shuffle');
      if (shuf) shuf.onclick = () => {
        const pool = TARGETS.filter((t) => t.price > myTotal);
        const list = pool.length ? pool : TARGETS;
        selTarget = list[Math.floor(Math.random() * list.length)];
        render();
      };
      app.querySelectorAll('[data-mult]').forEach((b) => {
        b.onclick = () => {
          const want = Math.max(100, myTotal * Number(b.getAttribute('data-mult')));
          selTarget = TARGETS.reduce((a, c) => Math.abs(c.price - want) < Math.abs(a.price - want) ? c : a);
          render();
        };
      });
      app.querySelectorAll('[data-ch]').forEach((b) => {
        b.onclick = () => {
          const ch = Number(b.getAttribute('data-ch'));
          const want = myTotal > 0 ? (myTotal * 90) / ch : 500;
          selTarget = TARGETS.reduce((a, c) => Math.abs(c.price - want) < Math.abs(a.price - want) ? c : a);
          render();
        };
      });
      const custX = document.getElementById('up-cust-x');
      if (custX) custX.onchange = () => {
        const m = parseFloat(custX.value);
        if (m >= 1.1) {
          const want = Math.max(100, myTotal * m);
          selTarget = TARGETS.reduce((a, c) => Math.abs(c.price - want) < Math.abs(a.price - want) ? c : a);
          render();
        }
      };
      const custCh = document.getElementById('up-cust-ch');
      if (custCh) custCh.onchange = () => {
        const ch = Math.min(85, Math.max(1, parseFloat(custCh.value) || 0));
        if (ch > 0) {
          const want = myTotal > 0 ? (myTotal * 90) / ch : 500;
          selTarget = TARGETS.reduce((a, c) => Math.abs(c.price - want) < Math.abs(a.price - want) ? c : a);
          render();
        }
      };

      const myGrid = document.getElementById('up-my-grid');
      if (!inv.length) myGrid.innerHTML = '<div style="color:#64748b;font-size:12px;">Нет предметов</div>';
      inv.forEach((it, idx) => {
        const d = document.createElement('div');
        d.className = 'up-card' + (selMyIdxs.has(idx) ? ' sel' : '');
        d.innerHTML = `<div style="color:#f97316;font-size:11px;font-weight:700;">${fmtNum(it.price)} ₽</div><img src="${fixImg(it.img)}" style="width:130px;height:90px;object-fit:contain;" /><div style="font-size:10px;">${it.name}</div>`;
        d.onclick = () => {
          if (spinning) return;
          if (selMyIdxs.has(idx)) selMyIdxs.delete(idx);
          else if (selMyIdxs.size < 6) selMyIdxs.add(idx);
          const newSum = [...selMyIdxs].reduce((s, i) => s + (inv[i] ? inv[i].price : 0), 0) + addBal;
          if (selMyIdxs.size > 0) {
            const better = TARGETS.filter((t) => t.price > newSum * 1.15);
            if (better.length && (!selTarget || selTarget.price <= newSum)) selTarget = better[0];
          }
          render();
        };
        myGrid.appendChild(d);
      });

      const tgGrid = document.getElementById('up-tg-grid');
      let availTargets = myTotal > 0 ? TARGETS.filter((t) => t.price > myTotal) : [...TARGETS];
      if (myTotal > 0 && selTarget && selTarget.price <= myTotal && availTargets.length) {
        selTarget = availTargets[0];
      }
      if (tgSearch.trim()) {
        const q = tgSearch.trim().toLowerCase();
        availTargets = availTargets.filter((t) => t.name.toLowerCase().includes(q));
      }
      availTargets.sort((a, b) => tgSortAsc ? a.price - b.price : b.price - a.price);

      const sortBtn = document.getElementById('up-sort-btn');
      if (sortBtn) sortBtn.onclick = () => { tgSortAsc = !tgSortAsc; render(); };
      const searchIn = document.getElementById('up-tg-search');
      if (searchIn) searchIn.oninput = (e) => { tgSearch = e.target.value; render(); };

      availTargets.forEach((it) => {
        const d = document.createElement('div');
        d.className = 'up-card' + (selTarget && selTarget.name === it.name ? ' sel' : '');
        d.innerHTML = `<div style="color:#f97316;font-size:11px;font-weight:700;">${fmtNum(it.price)} ₽</div><img src="${fixImg(it.img)}" style="width:130px;height:90px;object-fit:contain;" /><div style="font-size:10px;">${it.name}</div>`;
        d.onclick = () => { if (!spinning) { selTarget = it; render(); } };
        tgGrid.appendChild(d);
      });

      document.getElementById('up-go').onclick = () => {
        if (spinning || chance <= 0) return;
        spinning = true;
        document.getElementById('up-go').disabled = true;
        if (addBal > 0) setBal(getBal() - addBal);

        const upBoost = parseFloat(localStorage.getItem('cb_admin_up_boost') || '0');
        const roll = Math.random() * 100;
        const win = upBoost >= 100 ? true : (roll <= Math.min(100, chance + upBoost));
        const targetDeg = win
          ? (Math.random() < 0.5 ? Math.random() * halfDeg : 360 - Math.random() * halfDeg)
          : (halfDeg + Math.random() * (360 - 2 * halfDeg));
        const anim = fastMode
          ? { dur: 1.0, rot: 360, curve: 'cubic-bezier(0.41, 0, 0, 1)' }
          : { dur: 8.0, rot: 1800, curve: 'cubic-bezier(0.18, 0.1, 0.11, 1)' };
        const totalRot = anim.rot + targetDeg;
        const needle = document.getElementById('up-needle');
        needle.style.transition = `transform ${anim.dur}s ${anim.curve}`;
        playStart();
        loadSfx('step.mp3');
        syncTickWheel(needle, 60, anim.dur);
        requestAnimationFrame(() => { needle.style.transform = `rotate(${totalRot}deg)`; });

        setTimeout(() => {
          spinning = false;
          const targetItem = selTarget ? { ...selTarget } : null;
          const arr = getInv().filter((_, idx) => !selMyIdxs.has(idx));
          if (win && targetItem) arr.unshift(targetItem);
          localStorage.setItem('cb_sim_inv', JSON.stringify(arr));

          const st = JSON.parse(localStorage.getItem('cb_sim_stats') || '{"cases":0,"upgrades":0,"contracts":0,"withdrawn":0,"items":0,"best":null}');
          st.upgrades += 1;
          if (win && targetItem && (!st.best || targetItem.price > st.best.price)) st.best = targetItem;
          localStorage.setItem('cb_sim_stats', JSON.stringify(st));
          syncCloud();

          const chNum = document.getElementById('up-ch-num');
          const chMsg = document.getElementById('up-msg');
          const slots = app.querySelectorAll('.up-slot');
          const tgSlot = slots[1];
          if (win && targetItem) {
            if (chNum) { chNum.textContent = 'Успешно!'; chNum.style.color = '#4ade80'; chNum.style.fontSize = '22px'; }
            if (chMsg) chMsg.textContent = 'вы это сделали';
            if (tgSlot) spawnConfetti(tgSlot);
            playWin();
            playFireworks();
            if (window.pushLiveDrop) window.pushLiveDrop(targetItem);
          } else {
            const near = Math.abs(targetDeg - halfDeg) < 18 || Math.abs((360 - targetDeg) - halfDeg) < 18;
            if (chNum) { chNum.textContent = near ? 'Почти' : 'Увы'; chNum.style.color = '#f87171'; chNum.style.fontSize = '24px'; }
            if (chMsg) chMsg.textContent = near ? 'попробуем еще' : 'еще раз';
            if (tgSlot) { const im = tgSlot.querySelector('img'); if (im) im.style.filter = 'grayscale(1)'; }
            playLose();
          }
          showToast(win && targetItem ? `Успешно! Выпал ${targetItem.name} (${fmtNum(targetItem.price)} ₽)` : 'Увы! Предмет сгорел.', win ? 'ok' : 'err');
          setTimeout(() => {
            selMyIdxs.clear();
            selTarget = null;
            addBal = 0;
            render();
          }, 1600);
        }, (anim.dur * 1000) + 120);
      };
      updateWheelAnim(halfDeg);
    }

    render();
  }

  function initLiveDrops() {
    const box = document.getElementById('live-drops');
    if (!box) return;
    const pool = [
      { name: 'AWP | Азимов', price: 5300, img: './_external/cdn6.gamecontent.io/images/skin/496/middle-674877620a8d7.png', bg: 'linear-gradient(135deg,#4c1d95,#1e1b4b)' },
      { name: 'AWP | Удар молнии', price: 29500, img: './_external/cdn6.gamecontent.io/images/skin/197/middle-5c793af560a85.png', bg: 'linear-gradient(135deg,#7f1d1d,#2a1015)' },
      { name: '★ Наваха | Убийство', price: 5988, img: './_external/cdn6.gamecontent.io/images/skin/4296/middle-5c793fe964ce2.png', bg: 'linear-gradient(135deg,#713f12,#271808)' },
      { name: '★ Нож-бабочка | Зуб тигра', price: 72900, img: './_external/cdn6.gamecontent.io/images/skin/2855/middle-69cf91f9c0335.png', bg: 'linear-gradient(135deg,#713f12,#271808)' },
      { name: 'AWP | Красная линия', price: 2895, img: './_external/cdn6.gamecontent.io/images/skin/139/middle-5c793abc3f25a.png', bg: 'linear-gradient(135deg,#831843,#2d0c1c)' },
      { name: 'AWP | Поток информации', price: 3002, img: './_external/cdn6.gamecontent.io/images/skin/19693/middle-67f7e6545f7c5.png', bg: 'linear-gradient(135deg,#581c87,#1e1033)' },
      { name: 'AWP | Фобос', price: 145, img: './_external/cdn6.gamecontent.io/images/skin/2157/middle-5c793ddb47c54.png', bg: 'linear-gradient(135deg,#1e3a8a,#0f172a)' }
    ];
    box.innerHTML = `<style>@keyframes cbPushIn{from{max-height:0;opacity:0;padding-top:0;padding-bottom:0;transform:translateY(-20px);}to{max-height:140px;opacity:1;padding-top:10px;padding-bottom:10px;transform:translateY(0);}}.cb-ld-card{position:relative;padding:10px 8px;border-bottom:1px solid #0d0f14;text-align:center;cursor:pointer;overflow:hidden;animation:cbPushIn 0.5s cubic-bezier(0.22,1,0.36,1);}.cb-ld-ov{position:absolute;inset:0;background:rgba(126,34,206,0.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px;opacity:0;transition:opacity 0.18s;}.cb-ld-card:hover .cb-ld-ov{opacity:1;}</style>`;
    function pushDrop(it) {
      const parts = (it.name || 'Скин').split('|');
      const w = parts[0].trim();
      const s = (parts[1] || '').trim();
      const bg = it.bg || (it.price >= 5000 ? 'linear-gradient(135deg,#713f12,#271808)' : (it.price >= 1500 ? 'linear-gradient(135deg,#7f1d1d,#2a1015)' : (it.price >= 500 ? 'linear-gradient(135deg,#581c87,#1e1033)' : 'linear-gradient(135deg,#1e3a8a,#0f172a)')));
      const el = document.createElement('div');
      el.className = 'cb-ld-card';
      el.style.background = bg;
      el.innerHTML = `<img src="${fixImg(it.img)}" style="width:122px;height:84px;object-fit:contain;margin:0 auto 4px;display:block;" /><div style="font-size:11px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${w}</div><div style="font-size:11px;color:#cbd5e1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${s || (fmtNum(it.price) + ' ₽')}</div><div class="cb-ld-ov"><div style="font-size:12px;font-weight:700;color:#fff;">${w}</div><div style="font-size:11px;color:#e9d5ff;margin-bottom:4px;">${s}</div><div style="font-size:12px;font-weight:800;color:#fde047;margin-bottom:4px;">${fmtNum(it.price)} ₽</div><img src="${fixImg(it.img)}" style="width:96px;height:66px;object-fit:contain;" /></div>`;
      box.insertBefore(el, box.children[1] || null);
      while (box.children.length > 17) box.lastElementChild.remove();
    }
    window.pushLiveDrop = pushDrop;
    for (let i = 0; i < 14; i++) pushDrop(pool[Math.floor(Math.random() * pool.length)]);
    setInterval(() => pushDrop(pool[Math.floor(Math.random() * pool.length)]), 4500);
  }

  function initContractApp() {
    const col = document.getElementById('contract-collection');
    if (!col) return;
    const host = col.parentElement || document.body;
    const pool = window.CBSimTargets || [
      { name: 'AWP | Фобос', price: 145, img: './_external/cdn6.gamecontent.io/images/skin/2157/middle-5c793ddb47c54.png' },
      { name: 'AWP | Мортис', price: 240, img: './_external/cdn6.gamecontent.io/images/skin/3684/middle-5c793f5ad7283.png' },
      { name: 'AWP | Древесная гадюка', price: 259, img: './_external/cdn6.gamecontent.io/images/skin/9053/middle-67371dfa7df02.png' },
      { name: 'AWP | Элитное снаряжение', price: 680, img: './_external/cdn6.gamecontent.io/images/skin/1872/middle-5c793d9da2639.png' },
      { name: 'AK-47 | Снежный вихрь', price: 1105, img: './_external/cdn6.gamecontent.io/images/skin/1552/middle-5c793d5037144.png' },
      { name: 'AWP | Скоростной зверь', price: 2328, img: './_external/cdn6.gamecontent.io/images/skin/1307/middle-5c793d24e8b5e.png' },
      { name: 'Desert Eagle | Поток информации', price: 2480, img: './_external/cdn6.gamecontent.io/images/skin/14386/middle-5f387ac223a8d.png' },
      { name: 'AWP | Красная линия', price: 2895, img: './_external/cdn6.gamecontent.io/images/skin/139/middle-5c793abc3f25a.png' },
      { name: 'AWP | Поток информации', price: 3002, img: './_external/cdn6.gamecontent.io/images/skin/19693/middle-67f7e6545f7c5.png' },
      { name: 'AWP | Азимов', price: 5300, img: './_external/cdn6.gamecontent.io/images/skin/496/middle-674877620a8d7.png' },
      { name: '★ Наваха | Убийство', price: 5988, img: './_external/cdn6.gamecontent.io/images/skin/4296/middle-5c793fe964ce2.png' },
      { name: 'AWP | Боец', price: 7537, img: './_external/cdn6.gamecontent.io/images/skin/977/middle-5c793c9fe753e.png' },
      { name: '★ Штык-нож | Ультрафиолет', price: 10124, img: './_external/cdn6.gamecontent.io/images/skin/1005/middle-5c793cb2a26b3.png' },
      { name: 'AWP | Удар молнии', price: 29500, img: './_external/cdn6.gamecontent.io/images/skin/197/middle-5c793af560a85.png' },
      { name: '★ Нож-бабочка | Городская маскировка', price: 30780, img: './_external/cdn6.gamecontent.io/images/skin/783/middle-5c793c4c869c2.png' },
      { name: '★ Нож-бабочка | Зуб тигра', price: 72900, img: './_external/cdn6.gamecontent.io/images/skin/2855/middle-69cf91f9c0335.png' },
      { name: '★ Нож-бабочка | Волны', price: 148800, img: './_external/cdn6.gamecontent.io/images/skin/2862/middle-5c793edd9cc99.png' }
    ];
    let selected = new Set();
    let addBal = 0;
    let targetName = '';
    let hasSigned = false;
    let penColor = '#ffffff';
    let eraser = false;

    const wrap = document.createElement('div');
    wrap.style.cssText = 'max-width:1160px;width:100%;box-sizing:border-box;margin:16px auto;padding:12px;color:#fff;overflow-x:hidden;';
    host.innerHTML = '';
    host.appendChild(wrap);

    function updateSignBtn(selCount) {
      const btn = document.getElementById('ct-sign');
      const hint = document.getElementById('ct-status-mid');
      const ok = selCount >= 3 && hasSigned;
      if (btn) {
        btn.disabled = !ok;
        btn.style.opacity = ok ? '1' : '0.45';
      }
      if (hint) {
        if (selCount < 3) {
          hint.style.color = '#f97316';
          hint.textContent = `ПОЛОЖИТЕ ЕЩЁ МИНИМУМ ${3 - selCount} ПРЕДМЕТА`;
        } else if (!hasSigned) {
          hint.style.color = '#fbbf24';
          hint.textContent = 'ПОДПИШИТЕ КОНТРАКТ В ПОЛЕ СПРАВА';
        } else {
          hint.style.color = '#4ade80';
          hint.textContent = `ГОТОВО К ПОДПИСАНИЮ (${selCount} / 10)`;
        }
      }
    }

    function render() {
      const inv = JSON.parse(localStorage.getItem('cb_sim_inv') || '[]');
      const invTotal = Math.round(inv.reduce((s, it) => s + (it.price || 0), 0) * 100) / 100;
      const selEntries = [...selected].filter((i) => inv[i]).map((i) => ({ idx: i, item: inv[i] }));
      const selArr = selEntries.map((e) => e.item);
      const maxBal = Math.floor(getBal());
      if (addBal > maxBal) addBal = maxBal;
      const sum = Math.round((selArr.reduce((s, it) => s + it.price, 0) + addBal) * 100) / 100;
      const minOut = Math.round(sum * 0.5);
      const maxOut = Math.round(sum * 3.0);

      const slotsHtml = Array.from({ length: 10 }, (_, i) => {
        const entry = selEntries[i];
        if (entry) {
          return `<div class="ct-slot filled" data-rm="${entry.idx}" title="Убрать" style="background:linear-gradient(170deg,#212738,#121621);border:1px solid rgba(249,115,22,0.55);border-radius:8px;height:86px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:4px;cursor:pointer;position:relative;">
            <img src="${fixImg(entry.item.img)}" style="width:64px;height:46px;object-fit:contain;" />
            <div style="font-size:10px;color:#fb923c;font-weight:700;white-space:nowrap;">${fmtNum(entry.item.price)} ₽</div>
          </div>`;
        }
        return `<div class="ct-slot" style="background:rgba(15,19,28,0.85);border:1px solid #222838;border-radius:8px;height:86px;box-sizing:border-box;display:grid;place-items:center;">
          <svg width="64" height="28" viewBox="0 0 140 60" style="opacity:0.12;"><path fill="#94a3b8" d="M10 38 C35 38 65 32 90 22 L128 16 L124 26 L92 36 L86 44 L76 42 L68 48 L52 46 L20 44 Z"/></svg>
        </div>`;
      }).join('');

      const targetOpts = `<option value="">🔀 СЛУЧАЙНАЯ</option>` + pool.map((p) => `<option value="${p.name}" ${targetName === p.name ? 'selected' : ''}>${p.name} (${fmtNum(p.price)} ₽)</option>`).join('');

      wrap.innerHTML = `
        <style>
          .ct-slots { display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); gap:8px; margin-bottom:12px; }
          @media(max-width:960px){ .ct-slots{grid-template-columns:repeat(5,minmax(0,1fr));} }
          @media(max-width:560px){ .ct-slots{grid-template-columns:repeat(2,minmax(0,1fr));} }
          .ct-bar { background:linear-gradient(165deg,rgba(26,31,45,0.95),rgba(15,19,28,0.98)); border:1px solid rgba(255,255,255,0.08); border-radius:10px; padding:12px 16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px; font-size:13px; font-weight:700; box-sizing:border-box; }
          .ct-cols { display:grid; grid-template-columns:minmax(0,1.25fr) minmax(0,1fr); gap:16px; }
          @media(max-width:960px){ .ct-cols{grid-template-columns:1fr;} }
          .ct-cols > .cb-glass { min-width:0; box-sizing:border-box; overflow:hidden; }
          .ct-inv-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(102px,1fr)); gap:8px; max-height:400px; overflow-y:auto; margin-top:12px; }
          .ct-sign-row { display:flex; align-items:center; justify-content:center; gap:8px; margin:14px 0; max-width:100%; }
          .ct-hue { width:14px; flex-shrink:0; height:145px; border-radius:7px; background:linear-gradient(180deg,#ef4444,#eab308,#22c55e,#06b6d4,#3b82f6,#d946ef,#ef4444); cursor:pointer; border:1px solid rgba(255,255,255,0.2); position:relative; }
        </style>
        <div class="ct-slots">${slotsHtml}</div>
        <div class="ct-bar">
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="color:#94a3b8;">💼 Ваш баланс:</span>
            <b style="color:#fff;">${fmtNum(getBal(), 2)} ₽</b>
            <button id="ct-add-bal-btn" class="cb-3d cb-3d-orange" style="width:22px;height:22px;border-radius:50%;padding:0;font-size:14px;line-height:1;">+</button>
          </div>
          <div id="ct-status-mid" style="font-size:12px;letter-spacing:0.4px;"></div>
          <div><span style="color:#94a3b8;">СУММА КОНТРАКТА:</span> <b style="color:#fff;">${fmtNum(sum, 2)} ₽</b></div>
        </div>
        <div class="ct-cols">
          <div class="cb-glass" style="padding:16px;">
            <div style="font-size:13px;font-weight:800;">МОИ ПРЕДМЕТЫ <span style="color:#94a3b8;font-weight:600;">(${inv.length} шт на ${fmtNum(invTotal, 2)} ₽)</span></div>
            <div id="ct-grid" class="ct-inv-grid"></div>
          </div>
          <div class="cb-glass" style="padding:18px;text-align:center;">
            <div style="display:flex;align-items:center;gap:10px;justify-content:space-between;margin-bottom:14px;font-size:12px;color:#94a3b8;">
              <span>Использовать баланс:</span>
              <input id="ct-bal-sl" type="range" min="0" max="${maxBal}" value="${addBal}" style="flex:1;accent-color:#f97316;cursor:pointer;" />
              <b id="ct-bal-val" style="color:#fff;min-width:64px;text-align:right;">${fmtNum(addBal, 2)} ₽</b>
            </div>
            <div style="font-size:13px;font-weight:700;color:#cbd5e1;margin-bottom:4px;">ВЫ ПОЛУЧИТЕ ПРЕДМЕТ</div>
            <div style="font-size:14px;font-weight:800;margin-bottom:12px;">ОТ <span style="color:#fb923c;">${fmtNum(minOut)} ₽</span> ДО <span style="color:#fb923c;">${fmtNum(maxOut)} ₽</span></div>
            <div style="display:flex;align-items:center;justify-content:center;gap:8px;margin-bottom:6px;">
              <span style="font-size:12px;color:#94a3b8;">Цель:</span>
              <select id="ct-target" class="cb-in" style="width:210px;padding:7px 10px;font-size:12px;">${targetOpts}</select>
            </div>
            <div class="ct-sign-row">
              <div id="ct-hue" class="ct-hue" title="Цвет подписи"></div>
              <canvas id="ct-pad" width="220" height="145" style="flex:1;min-width:0;max-width:220px;background:#1c2233;border:1px solid #2e374d;border-radius:8px;cursor:crosshair;touch-action:none;box-shadow:inset 0 2px 10px rgba(0,0,0,0.45);"></canvas>
              <div style="display:flex;flex-direction:column;gap:8px;">
                <button id="ct-pen" class="cb-3d cb-3d-dark" title="Карандаш" style="width:32px;height:32px;padding:0;font-size:14px;border-color:${!eraser ? '#f97316' : 'rgba(255,255,255,0.1)'};">✏️</button>
                <button id="ct-ers" class="cb-3d cb-3d-dark" title="Ластик" style="width:32px;height:32px;padding:0;font-size:14px;border-color:${eraser ? '#f97316' : 'rgba(255,255,255,0.1)'};">🧽</button>
                <button id="ct-clr" class="cb-3d cb-3d-dark" title="Очистить" style="width:32px;height:32px;padding:0;font-size:14px;">🗑️</button>
              </div>
            </div>
            <button id="ct-sign" class="cb-3d cb-3d-orange" style="padding:12px 34px;font-size:13px;">🤝 ПОДПИСАТЬ!</button>
          </div>
        </div>
      `;

      wrap.querySelectorAll('.ct-slot.filled').forEach((el) => {
        el.onclick = () => {
          selected.delete(Number(el.getAttribute('data-rm')));
          render();
        };
      });

      document.getElementById('ct-add-bal-btn').onclick = () => { CBSim.setBal(CBSim.getBal() + 1000); render(); };
      document.getElementById('ct-bal-sl').oninput = (e) => {
        addBal = Number(e.target.value);
        render();
      };
      document.getElementById('ct-target').onchange = (e) => { targetName = e.target.value; };

      const grid = document.getElementById('ct-grid');
      if (!inv.length) grid.innerHTML = '<div style="grid-column:1/-1;color:#64748b;font-size:12px;padding:20px;text-align:center;">Инвентарь пуст</div>';
      inv.forEach((it, idx) => {
        const active = selected.has(idx);
        const d = document.createElement('div');
        d.className = 'up-card' + (active ? ' sel' : '');
        d.style.cssText = 'padding:8px;text-align:center;cursor:pointer;';
        d.innerHTML = `<div style="color:#fb923c;font-size:11px;font-weight:700;">${fmtNum(it.price)} ₽</div><img src="${fixImg(it.img)}" style="width:88px;height:62px;object-fit:contain;" /><div style="font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${it.name}</div>`;
        d.onclick = () => {
          if (selected.has(idx)) selected.delete(idx);
          else if (selected.size < 10) selected.add(idx);
          render();
        };
        grid.appendChild(d);
      });

      const pad = document.getElementById('ct-pad');
      const ctx = pad.getContext('2d');
      let drawing = false;
      const getPos = (ev) => {
        const r = pad.getBoundingClientRect();
        const t = ev.touches ? ev.touches[0] : ev;
        return { x: (t.clientX - r.left) * (pad.width / r.width), y: (t.clientY - r.top) * (pad.height / r.height) };
      };
      const startDraw = (ev) => {
        drawing = true;
        const p = getPos(ev);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
      };
      const moveDraw = (ev) => {
        if (!drawing) return;
        ev.preventDefault();
        const p = getPos(ev);
        ctx.lineWidth = eraser ? 14 : 3;
        ctx.lineCap = 'round';
        ctx.strokeStyle = eraser ? '#1c2233' : penColor;
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        if (!eraser && !hasSigned) {
          hasSigned = true;
          updateSignBtn(selArr.length);
        }
      };
      const endDraw = () => { drawing = false; };
      pad.onmousedown = startDraw;
      pad.onmousemove = moveDraw;
      window.addEventListener('mouseup', endDraw);
      pad.ontouchstart = startDraw;
      pad.ontouchmove = moveDraw;
      pad.ontouchend = endDraw;

      document.getElementById('ct-hue').onclick = (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
        penColor = `hsl(${Math.round(ratio * 360)}, 90%, 60%)`;
        eraser = false;
        showToast('Цвет подписи изменён');
      };
      document.getElementById('ct-pen').onclick = () => { eraser = false; render(); };
      document.getElementById('ct-ers').onclick = () => { eraser = true; render(); };
      document.getElementById('ct-clr').onclick = () => {
        ctx.clearRect(0, 0, pad.width, pad.height);
        hasSigned = false;
        updateSignBtn(selArr.length);
      };

      updateSignBtn(selArr.length);

      document.getElementById('ct-sign').onclick = () => {
        if (selArr.length < 3 || !hasSigned) return;
        if (addBal > 0) setBal(getBal() - addBal);
        const remain = inv.filter((_, idx) => !selected.has(idx));
        const tg = targetName ? pool.find((p) => p.name === targetName) : null;
        let drop;
        if (tg && Math.random() * 100 <= Math.min(75, (sum / tg.price) * 85)) {
          drop = { ...tg };
        } else {
          const cand = pool.filter((p) => p.price >= minOut && p.price <= maxOut);
          const pickFrom = cand.length ? cand : pool;
          drop = { ...pickFrom[Math.floor(Math.random() * pickFrom.length)] };
        }
        remain.unshift(drop);
        localStorage.setItem('cb_sim_inv', JSON.stringify(remain));
        syncCloud();

        const st = JSON.parse(localStorage.getItem('cb_sim_stats') || '{"cases":0,"upgrades":0,"contracts":0,"withdrawn":0,"items":0,"best":null}');
        st.contracts += 1;
        if (!st.best || drop.price > st.best.price) st.best = drop;
        localStorage.setItem('cb_sim_stats', JSON.stringify(st));

        selected.clear();
        addBal = 0;
        hasSigned = false;
        playWin();
        if (window.pushLiveDrop) window.pushLiveDrop(drop);

        // Clear top 10 slots immediately & run 2000ms blur-reveal inside right panel
        wrap.querySelectorAll('.ct-slot').forEach((sl) => {
          sl.classList.remove('filled');
          sl.style.borderColor = '#222838';
          sl.innerHTML = `<svg width="64" height="28" viewBox="0 0 140 60" style="opacity:0.12;"><path fill="#94a3b8" d="M10 38 C35 38 65 32 90 22 L128 16 L124 26 L92 36 L86 44 L76 42 L68 48 L52 46 L20 44 Z"/></svg>`;
        });
        const rightCard = document.getElementById('ct-sign').closest('.cb-glass');
        if (rightCard) {
          rightCard.innerHTML = `
            <div class="ct-result" style="position:relative;padding:24px 12px;text-align:center;overflow:hidden;">
              <div style="position:absolute;inset:-40px;background:radial-gradient(circle,rgba(249,115,22,0.28) 0%,transparent 65%);pointer-events:none;"></div>
              <div id="ct-rev-box" style="position:relative;z-index:2;filter:blur(18px);transform:scale(0.86);transition:filter 2000ms ease-out, transform 2000ms ease-out;">
                <img src="${fixImg(drop.img)}" style="width:180px;height:130px;object-fit:contain;filter:drop-shadow(0 12px 24px rgba(0,0,0,0.6));margin:0 auto 10px;display:block;" />
                <div style="font-size:16px;font-weight:800;color:#fff;">${drop.name}</div>
                <div style="font-size:15px;font-weight:800;color:#fb923c;margin-top:4px;">${fmtNum(drop.price)} ₽</div>
              </div>
              <button id="ct-new-btn" class="cb-3d cb-3d-orange" style="position:relative;z-index:2;margin-top:18px;padding:11px 26px;font-size:13px;opacity:0;transition:opacity 0.4s;">НОВЫЙ КОНТРАКТ</button>
            </div>
          `;
          requestAnimationFrame(() => requestAnimationFrame(() => {
            const rb = document.getElementById('ct-rev-box');
            if (rb) { rb.style.filter = 'blur(0px)'; rb.style.transform = 'scale(1)'; }
          }));
          setTimeout(() => {
            spawnConfetti(rightCard);
            const nb = document.getElementById('ct-new-btn');
            if (nb) { nb.style.opacity = '1'; nb.onclick = () => render(); }
          }, 2000);
        } else {
          render();
        }
        showToast(`Контракт выполнен! Получен ${drop.name} (${fmtNum(drop.price)} ₽)`);
      };
    }

    render();
  }

  function injectSoundBtn() {
    if (document.getElementById('cb-sound-btn')) return;
    const b = document.createElement('button');
    b.id = 'cb-sound-btn';
    b.className = 'cb-3d cb-3d-dark';
    b.textContent = soundOn ? '🔊 Звук' : '🔇 Звук';
    b.style.cssText = 'position:fixed;bottom:14px;right:14px;z-index:9999;padding:8px 14px;font-size:12px;';
    b.onclick = () => {
      soundOn = !soundOn;
      localStorage.setItem('cb_sound', soundOn ? '1' : '0');
      b.textContent = soundOn ? '🔊 Звук' : '🔇 Звук';
    };
    document.body.appendChild(b);
  }

  function initAuthAndAdmin() {
    if (document.getElementById('cb-auth-btn')) return;
    const curUser = localStorage.getItem('cb_user') || '';
    const isAdmin = curUser === 'KioMell';

    if (!document.getElementById('cb-hide-support')) {
      const st = document.createElement('style');
      st.id = 'cb-hide-support';
      st.textContent = '[id*="verbox"],[class*="verbox"],[id^="vb-"],[class^="vb-"],#supportTrigger,.support-trigger,iframe[src*="verbox"],iframe[src*="site-chat"],#supportScript,a[href*="giveaway"],a[href*="tournament"],#promocode-holder,.promo-wrapper,.visitors-online,.visitors-online-holder{display:none!important;visibility:hidden!important;pointer-events:none!important;}';
      document.head.appendChild(st);
    }
    document.querySelectorAll('a[href*="giveaway"],a[href*="tournament"],.visitors-online').forEach((a) => {
      const li = a.closest('li');
      if (li) li.remove(); else a.remove();
    });
    document.querySelectorAll('#promocode-holder,.promo-wrapper,.visitors-online-holder').forEach((el) => el.remove());
    window.Verbox = function () {};

    const authBlock = document.getElementById('auth-block');
    const mobAuth = document.querySelector('#mobile-menu .auth-info');
    if (!curUser) {
      if (authBlock) authBlock.style.display = 'none';
      if (mobAuth) mobAuth.style.display = 'none';
    } else {
      [authBlock, mobAuth].forEach((el) => {
        if (!el) return;
        el.style.opacity = '1';
        el.querySelectorAll('img').forEach((img) => {
          img.src = getAvatar(curUser);
          img.alt = curUser;
          img.title = curUser;
        });
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = w.nextNode())) {
          if (n.nodeValue && (n.nodeValue.includes('minet4ik') || n.nodeValue.includes('Гость'))) {
            n.nodeValue = n.nodeValue.replace(/minet4ik|Гость/g, curUser);
          }
        }
      });
    }

    function openAuthModal(required) {
      if (document.getElementById('cb-auth-modal')) return;
      const m = document.createElement('div');
      m.id = 'cb-auth-modal';
      m.style.cssText = 'position:fixed;inset:0;background:rgba(10,12,18,0.92);backdrop-filter:blur(6px);z-index:999999;display:grid;place-items:center;';
      m.innerHTML = `
        <div class="cb-glass" style="padding:24px;width:320px;color:#fff;border-color:rgba(249,115,22,0.55);">
          <h3 style="margin:0 0 6px;font-size:18px;">🔐 Вход / Регистрация</h3>
          <div style="font-size:12px;color:#94a3b8;margin-bottom:16px;">Введи логин и пароль. Новый логин зарегистрируется автоматически.</div>
          <input id="cb-l-in" class="cb-in" placeholder="Логин" style="margin-bottom:10px;" />
          <input id="cb-p-in" class="cb-in" type="password" placeholder="Пароль" style="margin-bottom:16px;" />
          <div style="display:flex;gap:10px;">
            <button id="cb-l-go" class="cb-3d cb-3d-orange" style="flex:1;padding:11px;font-size:13px;">Войти / Создать</button>
            ${required ? '' : '<button id="cb-l-cl" class="cb-3d cb-3d-dark" style="padding:11px 14px;">✕</button>'}
          </div>
        </div>`;
      document.body.appendChild(m);
      const clBtn = document.getElementById('cb-l-cl');
      if (clBtn) clBtn.onclick = () => m.remove();
      const submit = async () => {
        const l = document.getElementById('cb-l-in').value.trim();
        const p = document.getElementById('cb-p-in').value;
        if (!l || !p) return showToast('Введи логин и пароль', 'err');
        try {
          let row = await sbGetPlayer(l);
          if (row) {
            if (row.password !== p) return showToast('Неверный пароль', 'err');
          } else {
            const created = await sbCreatePlayer(l, p);
            row = Array.isArray(created) ? created[0] : created;
          }
          localStorage.setItem('cb_user', l);
          if (row) {
            localStorage.setItem(KEY, String(row.balance ?? 1000));
            localStorage.setItem('cb_sim_inv', JSON.stringify(row.inv || []));
            localStorage.setItem('cb_sim_stats', JSON.stringify(row.stats || { cases: 0, upgrades: 0, contracts: 0, withdrawn: 0, items: 0, best: null }));
            localStorage.setItem('cb_admin_case_boost', String(row.case_boost ?? 1));
            localStorage.setItem('cb_admin_up_boost', String(row.up_boost ?? 0));
            localStorage.setItem('cb_sim_seeded', '1');
          }
          location.reload();
        } catch {
          showToast('Ошибка подключения к БД', 'err');
        }
      };
      document.getElementById('cb-l-go').onclick = submit;
      document.getElementById('cb-p-in').onkeydown = (e) => { if (e.key === 'Enter') submit(); };
    }

    if (!curUser) openAuthModal(true);

    window.CBSimLogout = () => {
      if (curUser && confirm(`Выйти из аккаунта ${curUser}?`)) {
        localStorage.removeItem('cb_user');
        location.reload();
      } else if (!curUser) {
        openAuthModal(true);
      }
    };
    document.querySelectorAll('.steamLogout').forEach((el) => {
      el.style.cursor = 'pointer';
      el.title = 'Выйти из аккаунта';
      el.onclick = (e) => { e.preventDefault(); window.CBSimLogout(); };
    });

    window.CBSimOpenAdmin = async () => {
      if (!isAdmin) return;
      const m = document.createElement('div');
        m.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.75);z-index:99999;display:grid;place-items:center;';
        let playersList = [];
        try {
          playersList = await fetch(`${SB_URL}?select=username,balance,case_boost,up_boost`, { headers: SB_HDR }).then((r) => r.json());
        } catch {}
        const opts = (Array.isArray(playersList) && playersList.length ? playersList : [{ username: 'KioMell', case_boost: 1, up_boost: 0 }])
          .map((pl) => `<option value="${pl.username}">${pl.username} (${fmtNum(pl.balance ?? 1000)} ₽)</option>`).join('');
        m.innerHTML = `
          <div class="cb-glass" style="padding:22px;width:350px;color:#fff;border-color:rgba(249,115,22,0.55);">
            <h3 style="margin:0 0 14px;font-size:18px;">👑 Админ-панель (БД)</h3>
            <div style="font-size:12px;color:#94a3b8;margin-bottom:4px;">Игрок:</div>
            <select id="adm-user" class="cb-in" style="margin-bottom:10px;">${opts}</select>
            <div style="font-size:12px;color:#94a3b8;margin-bottom:4px;">Подкрутка кейсов:</div>
            <select id="adm-cb" class="cb-in" style="margin-bottom:10px;">
              <option value="1">1x (обычная)</option>
              <option value="5">5x (высокая)</option>
              <option value="25">25x (жирная)</option>
              <option value="100">100x (только топ дроп)</option>
            </select>
            <div style="font-size:12px;color:#94a3b8;margin-bottom:4px;">Подкрутка апгрейда:</div>
            <select id="adm-ub" class="cb-in" style="margin-bottom:16px;">
              <option value="0">+0% (честно)</option>
              <option value="25">+25% к шансу</option>
              <option value="50">+50% к шансу</option>
              <option value="100">100% победа</option>
            </select>
            <div style="display:flex;gap:8px;">
              <button id="adm-bal" class="cb-3d cb-3d-green" style="flex:1;padding:10px;font-size:12px;">+10 000 ₽</button>
              <button id="adm-save" class="cb-3d cb-3d-orange" style="flex:1;padding:10px;font-size:12px;">Сохранить</button>
              <button id="adm-cl" class="cb-3d cb-3d-dark" style="padding:10px 14px;font-size:12px;">✕</button>
            </div>
          </div>`;
        document.body.appendChild(m);
        document.getElementById('adm-cl').onclick = () => m.remove();
        document.getElementById('adm-bal').onclick = async () => {
          const targetU = document.getElementById('adm-user').value;
          const row = await sbGetPlayer(targetU);
          const nb = Number(row ? row.balance : 1000) + 10000;
          await sbPatchPlayer(targetU, { balance: nb });
          if (targetU === curUser) setBal(nb);
          showToast(`+10 000 ₽ выдано ${targetU}`);
        };
        document.getElementById('adm-save').onclick = async () => {
          const targetU = document.getElementById('adm-user').value;
          const cbVal = Number(document.getElementById('adm-cb').value);
          const ubVal = Number(document.getElementById('adm-ub').value);
          await sbPatchPlayer(targetU, { case_boost: cbVal, up_boost: ubVal });
          if (targetU === curUser) {
            localStorage.setItem('cb_admin_case_boost', String(cbVal));
            localStorage.setItem('cb_admin_up_boost', String(ubVal));
          }
          m.remove();
          showToast(`Подкрутка для ${targetU} сохранена в БД`);
        };
    };
  }

  function inject3DTheme() {
    if (document.getElementById('cb-3d-theme')) return;
    const st = document.createElement('style');
    st.id = 'cb-3d-theme';
    st.textContent = `
      @keyframes cbPopIn { from { opacity:0; transform:scale(0.92) translateY(10px); } to { opacity:1; transform:scale(1) translateY(0); } }
      .cb-3d { position:relative; border:none; border-radius:10px; font-weight:800; letter-spacing:0.35px; cursor:pointer; transition:transform 0.14s cubic-bezier(0.22,1,0.36,1), box-shadow 0.14s, filter 0.14s; user-select:none; }
      .cb-3d:disabled { opacity:0.5; cursor:not-allowed; }
      .cb-3d-orange { background:linear-gradient(180deg,#fb923c 0%,#f97316 55%,#ea580c 100%); color:#fff; box-shadow:inset 0 1px 0 rgba(255,255,255,0.38), 0 5px 0 #9a3412, 0 10px 22px rgba(249,115,22,0.38); }
      .cb-3d-orange:hover:not(:disabled) { transform:translateY(-2px); filter:brightness(1.07); box-shadow:inset 0 1px 0 rgba(255,255,255,0.48), 0 7px 0 #9a3412, 0 14px 28px rgba(249,115,22,0.52); }
      .cb-3d-orange:active:not(:disabled) { transform:translateY(3px); box-shadow:inset 0 1px 0 rgba(255,255,255,0.2), 0 2px 0 #9a3412, 0 4px 10px rgba(249,115,22,0.3); }
      .cb-3d-green { background:linear-gradient(180deg,#4ade80 0%,#22c55e 55%,#16a34a 100%); color:#052e16; box-shadow:inset 0 1px 0 rgba(255,255,255,0.45), 0 5px 0 #15803d, 0 10px 22px rgba(34,197,94,0.34); }
      .cb-3d-green:hover:not(:disabled) { transform:translateY(-2px); filter:brightness(1.06); box-shadow:inset 0 1px 0 rgba(255,255,255,0.55), 0 7px 0 #15803d, 0 14px 26px rgba(34,197,94,0.45); }
      .cb-3d-green:active:not(:disabled) { transform:translateY(3px); box-shadow:inset 0 1px 0 rgba(255,255,255,0.2), 0 2px 0 #15803d; }
      .cb-3d-dark { background:linear-gradient(180deg,#283042 0%,#181d29 100%); color:#e2e8f0; border:1px solid rgba(255,255,255,0.12); box-shadow:inset 0 1px 0 rgba(255,255,255,0.14), 0 4px 0 #0c0f16, 0 8px 18px rgba(0,0,0,0.48); }
      .cb-3d-dark:hover:not(:disabled) { transform:translateY(-2px); border-color:rgba(249,115,22,0.6); color:#fff; box-shadow:inset 0 1px 0 rgba(255,255,255,0.2), 0 6px 0 #0c0f16, 0 12px 24px rgba(0,0,0,0.55); }
      .cb-3d-dark:active:not(:disabled) { transform:translateY(2px); box-shadow:inset 0 1px 0 rgba(255,255,255,0.1), 0 2px 0 #0c0f16; }
      .cb-glass { background:linear-gradient(160deg,rgba(30,36,52,0.94),rgba(15,19,28,0.97)); border:1px solid rgba(255,255,255,0.1); border-radius:14px; box-shadow:inset 0 1px 0 rgba(255,255,255,0.14), 0 20px 48px rgba(0,0,0,0.65); backdrop-filter:blur(14px); animation:cbPopIn 0.22s cubic-bezier(0.22,1,0.36,1); }
      .cb-in { width:100%; padding:10px 12px; background:#0f131c; border:1px solid #2a3245; color:#fff; border-radius:8px; box-sizing:border-box; box-shadow:inset 0 2px 6px rgba(0,0,0,0.55); outline:none; transition:border-color 0.15s, box-shadow 0.15s; }
      .cb-in:focus { border-color:#f97316; box-shadow:inset 0 2px 6px rgba(0,0,0,0.55), 0 0 0 3px rgba(249,115,22,0.28); }
      .cb-drop-card { background:linear-gradient(170deg,#212738,#121621); border:1px solid rgba(255,255,255,0.1); border-bottom:3px solid #f97316; border-radius:10px; box-shadow:inset 0 1px 0 rgba(255,255,255,0.12), 0 8px 20px rgba(0,0,0,0.48); transition:transform 0.18s; }
      .cb-drop-card:hover { transform:translateY(-4px) scale(1.03); }
      .cb-roulette-box { background:linear-gradient(180deg,#0c0f17,#141926,#0c0f17)!important; border:1px solid rgba(255,255,255,0.1)!important; border-radius:14px!important; box-shadow:inset 0 10px 28px rgba(0,0,0,0.85), inset 0 -10px 24px rgba(0,0,0,0.75), 0 16px 40px rgba(0,0,0,0.6)!important; }
      .up-slot, .up-box, .cb-p-card { background:linear-gradient(165deg,rgba(30,36,52,0.95),rgba(17,21,31,0.98))!important; border:1px solid rgba(255,255,255,0.09)!important; border-radius:12px!important; box-shadow:inset 0 1px 0 rgba(255,255,255,0.12), 0 12px 28px rgba(0,0,0,0.48)!important; }
      .up-card, .cb-p-item { background:linear-gradient(170deg,#1b202e,#11151e)!important; border:1px solid rgba(255,255,255,0.08)!important; border-radius:10px!important; box-shadow:inset 0 1px 0 rgba(255,255,255,0.1), 0 6px 14px rgba(0,0,0,0.38)!important; transition:transform 0.16s, border-color 0.16s, box-shadow 0.16s!important; }
      .up-card:hover, .cb-p-item:hover { transform:translateY(-3px); border-color:rgba(249,115,22,0.55)!important; }
      .up-card.sel { border-color:#f97316!important; box-shadow:0 0 0 2px rgba(249,115,22,0.55), 0 8px 20px rgba(249,115,22,0.28)!important; }
      .up-go { background:linear-gradient(180deg,#fb923c 0%,#f97316 55%,#ea580c 100%)!important; border-radius:10px!important; box-shadow:inset 0 1px 0 rgba(255,255,255,0.38), 0 5px 0 #9a3412, 0 10px 24px rgba(249,115,22,0.42)!important; transition:transform 0.14s, box-shadow 0.14s!important; }
      .up-go:hover:not(:disabled) { transform:translateY(-2px); box-shadow:inset 0 1px 0 rgba(255,255,255,0.48), 0 7px 0 #9a3412, 0 14px 28px rgba(249,115,22,0.55)!important; }
      .up-go:active:not(:disabled) { transform:translateY(3px); box-shadow:0 2px 0 #9a3412!important; }
      .up-mbtn, .cb-p-btn, .cb-p-act { background:linear-gradient(180deg,#252c3d,#171c27)!important; border:1px solid rgba(255,255,255,0.1)!important; border-radius:8px!important; box-shadow:inset 0 1px 0 rgba(255,255,255,0.12), 0 3px 0 #0c0f16!important; transition:transform 0.12s, border-color 0.12s!important; }
      .up-mbtn:hover, .cb-p-btn:hover, .cb-p-act:hover { transform:translateY(-1px); border-color:#f97316!important; }
      .up-mbtn:active, .cb-p-btn:active, .cb-p-act:active { transform:translateY(2px); box-shadow:0 1px 0 #0c0f16!important; }
      .up-wheel { box-shadow:0 0 36px rgba(0,0,0,0.75), inset 0 4px 12px rgba(255,255,255,0.15)!important; }
      .noty_layout, #noty_layout__topRight, .iziToast-wrapper, .toast-container, #toast-container { display:none!important; }
      #auth-block .user-container { display:flex!important; align-items:center!important; flex-wrap:nowrap!important; gap:8px; max-width:100%; padding-right:8px; box-sizing:border-box; white-space:nowrap; }
      #auth-block .steamLogout { display:inline-flex!important; align-items:center; flex-shrink:0; }
    `;
    document.head.appendChild(st);
  }

  function initHomeFavorites() {
    const list = document.getElementById('caseList');
    if (!list) return;
    const favChk = document.getElementById('filter-fav');
    const searchIn = document.getElementById('filter-input');
    const favCnt = document.getElementById('favorite-count');
    let favs = [];
    try { favs = JSON.parse(localStorage.getItem('cb_fav_cases') || '[]'); } catch {}
    if (!Array.isArray(favs)) favs = [];

    const cards = Array.from(list.querySelectorAll('a[data-title]'));
    const cats = Array.from(list.querySelectorAll('.category-title'));

    function updateFavCount() {
      if (favCnt) {
        favCnt.textContent = String(favs.length);
        favCnt.style.opacity = '1';
      }
    }

    function applyFilter() {
      const onlyFav = favChk ? favChk.checked : false;
      const q = searchIn ? searchIn.value.trim().toLowerCase() : '';
      cards.forEach((a) => {
        const key = a.getAttribute('href') || a.getAttribute('data-title');
        const title = (a.getAttribute('data-title') || '').toLowerCase();
        const show = (!onlyFav || favs.includes(key)) && (!q || title.includes(q));
        a.style.display = show ? '' : 'none';
      });
      cats.forEach((cat) => {
        if (!onlyFav && !q) { cat.style.display = ''; return; }
        let el = cat.nextElementSibling;
        let hasVis = false;
        while (el && !el.classList.contains('category-title')) {
          if (el.matches('a[data-title]') && el.style.display !== 'none') { hasVis = true; break; }
          el = el.nextElementSibling;
        }
        cat.style.display = hasVis ? '' : 'none';
      });
    }

    cards.forEach((a) => {
      const key = a.getAttribute('href') || a.getAttribute('data-title');
      if (getComputedStyle(a).position === 'static') a.style.position = 'relative';
      const star = document.createElement('button');
      star.type = 'button';
      star.title = 'В избранное';
      const paint = () => {
        const on = favs.includes(key);
        star.textContent = on ? '★' : '☆';
        star.style.cssText = `position:absolute;top:10px;right:10px;z-index:25;width:28px;height:28px;border-radius:8px;border:1px solid ${on ? 'rgba(251,191,36,0.75)' : 'rgba(255,255,255,0.16)'};background:${on ? 'rgba(249,115,22,0.28)' : 'rgba(15,19,28,0.78)'};color:${on ? '#fbbf24' : '#94a3b8'};font-size:15px;line-height:1;cursor:pointer;display:grid;place-items:center;backdrop-filter:blur(6px);transition:transform 0.14s;`;
      };
      paint();
      star.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (favs.includes(key)) favs = favs.filter((x) => x !== key);
        else favs.push(key);
        localStorage.setItem('cb_fav_cases', JSON.stringify(favs));
        paint();
        updateFavCount();
        applyFilter();
      };
      a.appendChild(star);
    });

    if (favChk) favChk.onchange = applyFilter;
    if (searchIn) searchIn.oninput = applyFilter;
    updateFavCount();
    applyFilter();
  }

  window.CBSim = { getBal, setBal };
  async function init() {
    inject3DTheme();
    renderBal();
    const curUser = localStorage.getItem('cb_user');
    if (curUser) {
      try {
        const row = await sbGetPlayer(curUser);
        if (row) {
          localStorage.setItem(KEY, String(row.balance ?? 1000));
          localStorage.setItem('cb_sim_inv', JSON.stringify(row.inv || []));
          localStorage.setItem('cb_sim_stats', JSON.stringify(row.stats || { cases: 0, upgrades: 0, contracts: 0, withdrawn: 0, items: 0, best: null }));
          localStorage.setItem('cb_admin_case_boost', String(row.case_boost ?? 1));
          localStorage.setItem('cb_admin_up_boost', String(row.up_boost ?? 0));
          localStorage.setItem('cb_sim_seeded', '1');
        }
      } catch {}
    }
    renderBal();
    hookWallet();
    injectSoundBtn();
    initAuthAndAdmin();
    initHomeFavorites();
    initLiveDrops();
    renderProfileApp();
    initUpgradeApp();
    initContractApp();
    initCasePage();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
