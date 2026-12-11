// Januar-Pass 2027 (Lunar New Year) - Designs aus theme-lab/2027-01-spring.html
// und theme-lab/2027-01-dragon.html (vom Nutzer abgenommen 2026-12-11).
//   Stufe  5 Border "Red Envelope" - roter Lackring, goldene Wolken, Glueckmuenze + Quaste, Glanz
//   Stufe 10 Rahmen "Paper Cut"    - rote Scherenschnitt-Ecken, Fu-Raute oben
//   Stufe 20 Border "Golden Coil"  - vergoldeter Drache windet sich ums Bild, jagt eine Jade-Perle
//   Stufe 25 Rahmen "Dragon Crest" - schwarzer Lack, Gold-Drache auf der Oberkante jagt die Perle
// Die beiden Drachen nutzen dragon-render.js (wird bei Bedarf nachgeladen).
// CSS steht in cosmetics.css ("Januar-Pass 2027").
(function () {
  if (!window.TTPCos || window.TTPCos2701) return;
  window.TTPCos2701 = true;
  let uid = 0;
  const html = document.documentElement;
  const fxOff = () => html.classList.contains('fx-off');
  const fxPaused = () => html.classList.contains('fx-paused');
  const editing = () => document.body.classList.contains('editing');
  const CJK = "'Noto Serif SC', 'Microsoft YaHei', 'SimSun', serif";

  // dragon-render.js einmal nachladen
  function needDragon(cb) {
    if (window.TTPDragon) { cb(); return; }
    let s = document.querySelector('script[data-ttp-dragon]');
    if (!s) { s = document.createElement('script'); s.src = 'dragon-render.js'; s.dataset.ttpDragon = '1'; document.head.appendChild(s); }
    s.addEventListener('load', () => cb());
  }

  // ----- eine gemeinsame Zeichenschleife fuer alle Gold-Drachen -----
  // Steht bei "Animations: Off" (ein Standbild) und pausiert, wenn die App
  // nicht benutzt wird. Kleine oder unsichtbare Exemplare werden nur einmal gezeichnet.
  const live = new Set();
  const tNow = () => window.TTPFxClock ? window.TTPFxClock.now() : performance.now() / 1000;
  let raf = 0, lastT = 0;
  const running = () => !fxOff() && !fxPaused() && !document.hidden;
  function loop(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - lastT) / 1000 || 0.016); lastT = now;
    live.forEach(o => { if (!o.node.isConnected) live.delete(o); });
    if (!live.size || !running()) return;
    // v6.29.0: Zeit/Tempo aus theme-fx.js - laeuft beim Pausieren weich aus
    const clk = window.TTPFxClock;
    live.forEach(o => { if (o.animate()) o.draw(clk ? clk.now() : now / 1000, dt * (clk ? clk.speed : 1)); });
    raf = requestAnimationFrame(loop);
  }
  function wake() { if (!raf && live.size && running()) { lastT = performance.now(); raf = requestAnimationFrame(loop); } }
  // Standbilder (Animations aus / pausiert / klein) neu zeichnen
  const still = () => live.forEach(o => { if (o.node.isConnected) o.draw(tNow(), 0); });
  new MutationObserver(() => { wake(); if (!running()) still(); }).observe(html, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', wake);
  const onScreen = el => { const r = el.getBoundingClientRect(); return r.bottom > -80 && r.top < innerHeight + 80 && r.width > 0; };

  // ----- Stufe 5: Red Envelope -----
  TTPCos.register('border', 'border-2027-01-envelope', el => {
    const n = ++uid;
    let clouds = '';
    for (let i = 0; i < 10; i++) clouds += `<use href="#re-cl${n}" transform="rotate(${-72 + i * 36}) translate(0 -52) rotate(${i % 2 ? 0 : 180}) scale(.95)"/>`;
    el.insertAdjacentHTML('beforeend', `<svg class="cos-deco re-ring" viewBox="-72 -72 144 144" aria-hidden="true">
      <defs>
        <linearGradient id="re-l${n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5a44"/><stop offset=".5" stop-color="#d0241e"/><stop offset="1" stop-color="#7a0a0c"/></linearGradient>
        <linearGradient id="re-g${n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2b8"/><stop offset=".5" stop-color="#e8b64a"/><stop offset="1" stop-color="#9a6a1a"/></linearGradient>
        <linearGradient id="re-s${n}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff6d8" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <path id="re-cl${n}" d="M-6 1.5 C-7.5 -3 -2.5 -5 -.5 -2 C.5 -5.5 6 -4.5 5 -.5 C7.5 -.5 7.5 3 5 3 L-4.5 3 C-6.8 3 -7 1.5 -6 1.5 Z M-2 1 C-2 -1 .5 -1.5 1 .5"/>
        <mask id="re-m${n}"><circle r="56.5" fill="#fff"/><circle r="47.5" fill="#000"/></mask>
      </defs>
      <circle r="52" fill="none" stroke="url(#re-l${n})" stroke-width="9"/>
      <circle r="56.6" fill="none" stroke="url(#re-g${n})" stroke-width="1.6"/>
      <circle r="47.4" fill="none" stroke="url(#re-g${n})" stroke-width="1.6"/>
      <g fill="none" stroke="url(#re-g${n})" stroke-width="1.15" stroke-linejoin="round">${clouds}</g>
      <g mask="url(#re-m${n})"><g class="re-sheen"><rect x="-8" y="-80" width="16" height="80" fill="url(#re-s${n})"/></g></g>
      <g transform="translate(0 56)">
        <g class="re-tassel"><path d="M0 8 V14" stroke="#c81e1a" stroke-width="2"/><rect x="-3" y="13" width="6" height="4" rx="1" fill="url(#re-g${n})"/>
          <path d="M-2.5 17 C-3 24 -4 28 -5 32 M0 17 V34 M2.5 17 C3 24 4 28 5 32" stroke="#d8262a" stroke-width="1.6" stroke-linecap="round" fill="none"/></g>
        <circle r="9.5" fill="url(#re-g${n})" stroke="#6a4410" stroke-width="1.2"/>
        <circle r="7" fill="none" stroke="#8a5a14" stroke-width=".8"/>
        <rect x="-2.8" y="-2.8" width="5.6" height="5.6" fill="#3a0a08"/>
      </g>
    </svg>`);
  });

  // ----- Stufe 20: Golden Coil -----
  TTPCos.register('border', 'border-2027-01-coil', el => {
    const cv = document.createElement('canvas');
    cv.className = 'cos-deco gc-cv';
    cv.setAttribute('aria-hidden', 'true');
    el.appendChild(cv);
    let sz = 0, dpr = 1, hover = 0, rot = -1.2;
    const fit = () => { dpr = Math.min(3, (devicePixelRatio || 1) * 1.5); sz = cv.clientWidth; cv.width = cv.height = Math.max(1, Math.round(sz * dpr)); };
    const o = {
      el, node: cv,
      // kleine Bilder (Listen, Chat) nur als Standbild
      animate: () => el.offsetWidth >= 40 && onScreen(el),
      draw(t, dt) {
        const D = window.TTPDragon; if (!D || !sz) return;
        const c = cv.getContext('2d'), TAU = D.TAU;
        hover += ((el.matches(':hover') ? 1 : 0) - hover) * Math.min(1, dt * 5);
        rot += dt * (0.12 + hover * 0.55);
        c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, sz, sz);
        const cx = sz / 2, cy = sz / 2, Rr = sz * 0.355, k = sz / 141;
        // Lackring mit Goldkanten + Wolkenmuster
        c.lineWidth = 8 * k; c.strokeStyle = '#120a08'; c.beginPath(); c.arc(cx, cy, Rr, 0, TAU); c.stroke();
        c.strokeStyle = '#e8b64a'; c.lineWidth = 1.4 * k; c.beginPath(); c.arc(cx, cy, Rr + 4.3 * k, 0, TAU); c.stroke(); c.beginPath(); c.arc(cx, cy, Rr - 4.3 * k, 0, TAU); c.stroke();
        c.strokeStyle = 'rgba(232,182,74,.45)'; c.lineWidth = 0.9 * k;
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, x = cx + Math.cos(a) * Rr, y = cy + Math.sin(a) * Rr; c.beginPath(); c.arc(x, y, 1.8 * k, a, a + Math.PI * 1.5); c.stroke(); }
        // Drache: Kopf vorne (im Uhrzeigersinn), Koerper ueber ~290 Grad dahinter
        const n = 48, span = 5.0, P = [];
        for (let i = 0; i < n; i++) {
          const u = i / (n - 1), a = rot - u * span, w = Math.sin(u * 10 - t * 3) * (1.2 + hover * 1.3) * k;
          P.push({ x: cx + Math.cos(a) * (Rr + w), y: cy + Math.sin(a) * (Rr + w), r: 6.4 * k * (u < 0.05 ? 0.9 + u * 2 : u > 0.55 ? Math.max(0.3, 1 - (u - 0.55) / 0.45 * 0.7) : 1) });
        }
        // Jade-Perle vor dem Kopf
        const pa = rot + 0.55, px = cx + Math.cos(pa) * (Rr + 3 * k), py = cy + Math.sin(pa) * (Rr + 3 * k), pr = 4.6 * k;
        c.globalCompositeOperation = 'lighter'; const gs = pr * (4 + hover * 3); c.globalAlpha = 0.55 + hover * 0.45; c.drawImage(D.GOLDGLOW, px - gs, py - gs, gs * 2, gs * 2); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
        const pg = c.createRadialGradient(px - pr * 0.35, py - pr * 0.35, 0.5 * k, px, py, pr); pg.addColorStop(0, '#eafff5'); pg.addColorStop(0.45, '#5ed6a4'); pg.addColorStop(1, '#0b5a3c');
        c.fillStyle = pg; c.beginPath(); c.arc(px, py, pr, 0, TAU); c.fill();
        D.drawDragon(c, P, t, { gold: true, S: 0.32 * k, side: 1, jaw: 0.1 + hover * 0.42 + Math.sin(t * 2) * 0.04, legs: true, glow: 0.3 + hover * 0.7 });
        // Glanzlauf
        c.globalCompositeOperation = 'lighter';
        for (let j = 0; j < 2; j++) { const u = (t * 0.4 + j * 0.5) % 1, q = P[Math.min(n - 1, Math.floor(u * n))], g2 = q.r * (1.8 + hover); c.globalAlpha = 0.35 + hover * 0.5; c.drawImage(D.GOLDGLOW, q.x - g2, q.y - g2, g2 * 2, g2 * 2); }
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      }
    };
    const ro = new ResizeObserver(() => { fit(); o.draw(tNow(), 0); });
    ro.observe(cv);
    needDragon(() => { fit(); live.add(o); o.draw(tNow(), 0); wake(); });
  });

  // ----- Stufe 10: Paper Cut -----
  // Scherenschnitt-Ecke: Maske = ausgeschnittene Loecher (Wellenkante, Punktreihe, Pflaumenbluete, Wolken)
  function paperCorner(n) {
    let sc = '', dots = '';
    for (let a = 0; a <= 90; a += 7.5) { const r = a * Math.PI / 180; sc += `<circle cx="${(Math.cos(r) * 88).toFixed(2)}" cy="${(Math.sin(r) * 88).toFixed(2)}" r="6"/>`; }
    for (let a = 9; a <= 81; a += 9) { const r = a * Math.PI / 180; dots += `<circle cx="${(Math.cos(r) * 78).toFixed(2)}" cy="${(Math.sin(r) * 78).toFixed(2)}" r="3"/>`; }
    const swirl = t => `<g transform="${t}"><circle r="7" fill="#000"/><circle r="4" fill="#fff"/><circle r="1.8" fill="#000"/><path d="M6 3 C12 6 16 4 20 0" stroke="#000" stroke-width="2.6" fill="none" stroke-linecap="round"/></g>`;
    return `<defs>
      <linearGradient id="pc-g${n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ee3d33"/><stop offset="1" stop-color="#b3161a"/></linearGradient>
      <mask id="pc-m${n}" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
        <path d="M0 0 H88 A88 88 0 0 1 0 88 Z" fill="#fff"/><g fill="#fff">${sc}</g>
        <path d="M8 68 A68 68 0 0 0 68 8 L62 8 A62 62 0 0 1 8 62 Z" fill="#000"/><g fill="#000">${dots}</g>
        <g transform="translate(30 30)">
          <g fill="#000">${[0, 72, 144, 216, 288].map(a => `<ellipse cx="0" cy="-10" rx="6.2" ry="8" transform="rotate(${a})"/>`).join('')}</g>
          <circle r="5.2" fill="#fff"/><g fill="#000"><circle r="1.2"/><circle cx="0" cy="-3" r=".9"/><circle cx="2.8" cy="-.9" r=".9"/><circle cx="1.7" cy="2.4" r=".9"/><circle cx="-1.7" cy="2.4" r=".9"/><circle cx="-2.8" cy="-.9" r=".9"/></g>
        </g>
        ${swirl('translate(60 17)')}${swirl('translate(17 60) rotate(90) scale(1 -1)')}
        <path d="M48 44 L52 40 L56 44 L52 48 Z M42 52 L46 48 L50 52 L46 56 Z M54 34 L57 31 L60 34 L57 37 Z M34 54 L37 51 L40 54 L37 57 Z" fill="#000"/>
        <path d="M4 4 L14 4 L4 14 Z" fill="#000"/>
      </mask></defs>
      <rect width="100" height="100" fill="url(#pc-g${n})" mask="url(#pc-m${n})"/>`;
  }
  TTPCos.register('frame', 'frame-2027-01-papercut', wrap => {
    const n = ++uid;
    const corner = paperCorner(n);
    const els = ['tl', 'tr', 'bl', 'br'].map(p => {
      const d = document.createElement('div');
      d.className = `pf-deco pc-corner ${p}`;
      d.setAttribute('aria-hidden', 'true');
      // nur die erste Ecke traegt die Definitionen, die anderen nutzen sie mit
      d.innerHTML = p === 'tl' ? `<svg viewBox="0 0 100 100">${corner}</svg>` : `<svg viewBox="0 0 100 100"><rect width="100" height="100" fill="url(#pc-g${n})" mask="url(#pc-m${n})"/></svg>`;
      return d;
    });
    const fu = document.createElement('div');
    fu.className = 'pf-deco pc-fu';
    fu.setAttribute('aria-hidden', 'true');
    fu.innerHTML = `<svg viewBox="-20 -20 40 40"><rect x="-13" y="-13" width="26" height="26" transform="rotate(45)" fill="url(#pc-g${n})"/><rect x="-10" y="-10" width="20" height="20" transform="rotate(45)" fill="none" stroke="#ffd46a" stroke-width="1"/>
      <text x="0" y="7" text-anchor="middle" font-family="${CJK}" font-weight="900" font-size="18" fill="#ffd46a" transform="rotate(180 0 0) translate(0 1)">福</text></svg>`;
    wrap.append(...els, fu);
  });

  // ----- Stufe 25: Dragon Crest -----
  TTPCos.register('frame', 'frame-2027-01-crest', wrap => {
    const cv = document.createElement('canvas');
    cv.className = 'pf-deco dc-cv';
    cv.setAttribute('aria-hidden', 'true');
    wrap.appendChild(cv);
    const PADL = 46, PADT = 70; // Rahmen-Ecke im Canvas (CSS: left -46px, top -70px)
    let cw = 0, ch = 0, dpr = 1, hover = 0;
    const fit = () => { dpr = Math.min(2, devicePixelRatio || 1); cw = cv.clientWidth; ch = cv.clientHeight; cv.width = Math.max(1, Math.round(cw * dpr)); cv.height = Math.max(1, Math.round(ch * dpr)); };
    // Pfad: Oberkante (rechts -> links), Ecke, linke Kante herab
    function pathPts(t, amp, k) {
      const fw = cw - PADL * 2, xL = PADL + 38 * k, rC = 38 * k, down = 96 * k, T = PADT;
      const xH = PADL + Math.min(fw - 96 * k, 820 * k + 38 * k);
      const parts = [Math.max(10, xH - xL), Math.PI / 2 * rC, down], total = parts[0] + parts[1] + parts[2];
      const n = 60, sp = total / (n - 1), out = [];
      for (let i = 0; i < n; i++) {
        let d = i * sp, x, y, nx, ny;
        if (d <= parts[0]) { x = xH - d; y = T + 2; nx = 0; ny = -1; }
        else if ((d -= parts[0]) <= parts[1]) { const a = -Math.PI / 2 - d / rC; x = xL + Math.cos(a) * rC; y = T + rC + Math.sin(a) * rC; nx = Math.cos(a); ny = Math.sin(a); }
        else { d -= parts[1]; x = PADL; y = T + rC + d; nx = -1; ny = 0; }
        const u = i / (n - 1), w = amp * k * Math.sin(u * 12 - t * 2.4) * (0.4 + u * 0.6);
        out.push({ x: x + nx * w, y: y + ny * w, r: 14 * k * (u < 0.1 ? 0.92 + u : u > 0.55 ? Math.max(0.3, 1 - (u - 0.55) / 0.45 * 0.7) : 1) });
      }
      return out;
    }
    const o = {
      el: wrap, node: cv,
      animate: () => onScreen(wrap),
      draw(t, dt) {
        const D = window.TTPDragon; if (!D || !cw) return;
        const c = cv.getContext('2d'), TAU = D.TAU, GG = D.GOLDGLOW;
        const on = (wrap.matches(':hover') || wrap.classList.contains('intro')) && !editing();
        hover += ((on ? 1 : 0) - hover) * Math.min(1, dt * 5);
        const k = Math.max(0.42, Math.min(1, (cw - PADL * 2) / 520));
        c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, cw, ch);
        const P = pathPts(t, 2.5 + hover * 5, k);
        // Jade-Perle vor dem Kopf
        const px = P[0].x + 62 * k + Math.sin(t * 1.3) * 4 * k, py = P[0].y - 22 * k + Math.cos(t * 1.1) * 4 * k, pr = 8 * k;
        c.globalCompositeOperation = 'lighter'; const gs = pr * (4.5 + hover * 3); c.globalAlpha = 0.6 + hover * 0.4; c.drawImage(GG, px - gs, py - gs, gs * 2, gs * 2); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
        const pg = c.createRadialGradient(px - pr * 0.35, py - pr * 0.35, 1, px, py, pr); pg.addColorStop(0, '#eafff5'); pg.addColorStop(0.45, '#5ed6a4'); pg.addColorStop(1, '#0b5a3c');
        c.fillStyle = pg; c.beginPath(); c.arc(px, py, pr, 0, TAU); c.fill();
        c.strokeStyle = 'rgba(255,170,60,.8)'; c.lineWidth = 1.5 * k; for (let j = 0; j < 5; j++) { const a = t * 1.8 + j / 5 * TAU; c.beginPath(); c.arc(px, py, pr * 1.5, a, a + 0.6); c.stroke(); }
        // Goldwolken in den Ecken
        [[PADL + 20 * k, PADT + 60 * k, 1, 0], [cw - PADL + 6 - 46 * k, ch - 40 - 46 * k, 0.9, 1], [cw - PADL + 16 - 46 * k, PADT + 40 * k, 0.7, 2]].forEach(([x, y, s, i]) => {
          c.save(); c.translate(x + Math.sin(t * 0.6 + i) * 3 * k, y); c.scale(s * k, s * k);
          c.strokeStyle = 'rgba(232,182,74,.55)'; c.lineWidth = 2; c.lineJoin = 'round';
          c.beginPath(); c.moveTo(-30, 8); c.bezierCurveTo(-36, -4, -22, -14, -14, -6); c.bezierCurveTo(-14, -20, 4, -22, 6, -10); c.bezierCurveTo(14, -18, 30, -12, 24, 2); c.bezierCurveTo(34, 2, 36, 14, 26, 14); c.lineTo(-24, 14); c.bezierCurveTo(-32, 14, -34, 8, -30, 8); c.stroke();
          c.beginPath(); c.arc(-4, 4, 5, Math.PI, Math.PI * 2.6); c.stroke(); c.restore();
        });
        D.drawDragon(c, P, t, { gold: true, S: 0.7 * k, side: 1, jaw: 0.1 + hover * 0.42 + Math.sin(t * 2) * 0.04, legs: true, glow: 0.3 + hover * 0.7 });
        // Glanzlauf ueber den Koerper (staerker bei Hover)
        c.globalCompositeOperation = 'lighter';
        for (let j = 0; j < 2; j++) {
          const u = ((t * 0.35 + j * 0.5) % 1), q = P[Math.min(P.length - 1, Math.floor(u * P.length))], gs2 = q.r * (1.6 + hover);
          c.globalAlpha = 0.35 + hover * 0.5; c.drawImage(GG, q.x - gs2, q.y - gs2, gs2 * 2, gs2 * 2);
        }
        c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
      }
    };
    const ro = new ResizeObserver(() => { fit(); o.draw(tNow(), 0); });
    ro.observe(cv);
    needDragon(() => { fit(); live.add(o); o.draw(tNow(), 0); wake(); });
    // leichte 3D-Neigung (nicht im Bearbeiten-Modus - dort wird gezogen)
    const move = e => {
      if (editing() || fxOff()) { wrap.style.transform = ''; return; }
      const r = wrap.getBoundingClientRect();
      const dx = (e.clientX - r.left) / r.width - 0.5, dy = (e.clientY - r.top) / r.height - 0.5;
      const kk = r.width > 600 ? 2.5 : 6; // grosse Profilflaeche: schwaecher neigen als im Entwurf
      wrap.style.transform = `perspective(1400px) rotateY(${dx * kk}deg) rotateX(${-dy * kk}deg)`;
    };
    const leave = () => { wrap.style.transform = ''; };
    wrap.addEventListener('mousemove', move);
    wrap.addEventListener('mouseleave', leave);
    return () => {
      ro.disconnect(); live.delete(o);
      wrap.removeEventListener('mousemove', move);
      wrap.removeEventListener('mouseleave', leave);
      wrap.style.transform = '';
    };
  });
})();
