// Drachen-Renderer (Januar-Pass 2027, Lunar New Year) - gemeinsam fuer das
// Theme "Dragon Parade" (theme-2027-01.js, roter Tanzdrache), den Rahmen
// "Dragon Crest" und den Ring "Golden Coil" (cosmetics-2027-01.js, Gold).
// Entwurf: theme-lab/2027-01-dragon.html (vom Nutzer abgenommen 2026-12-11).
// Der Koerper ist eine Roehre entlang der Punkte P (Kopf -> Schwanz); Schuppen
// + Schattierung kommen aus einer vorgerenderten Kachel (schnell - vorher 7 fps).
(function () {
  if (window.TTPDragon) return;
  const TAU = Math.PI * 2;
  function sprite(r, stops) {
    const c = document.createElement('canvas'); c.width = c.height = r * 2; const x = c.getContext('2d');
    const gr = x.createRadialGradient(r, r, 0, r, r, r); stops.forEach(([o, col]) => gr.addColorStop(o, col)); x.fillStyle = gr; x.fillRect(0, 0, r * 2, r * 2); return c;
  }
  const GOLDGLOW = sprite(128, [[0, 'rgba(255,240,190,.9)'], [0.25, 'rgba(255,200,90,.35)'], [1, 'rgba(255,160,40,0)']]);
  // P: Punkte {x, y, r} vom Kopf (0) zum Schwanz; o: { S, jaw, legs, glow }
  function normals(P, sd = 1) {
    return P.map((p, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      let tx = a.x - b.x, ty = a.y - b.y; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; // t = Richtung Kopf
      return { tx, ty, nx: sd * ty, ny: -sd * tx }; // n = Ruecken (feste Seite)
    });
  }
  // ruft fn(p, m, u) in festen Abstaenden entlang des Koerpers auf
  function arcWalk(P, Nm, step, start, fn, u0 = 0, u1 = 1) {
    const D = [0]; for (let i = 1; i < P.length; i++) D.push(D[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y));
    const tot = D[D.length - 1]; let i = 0;
    for (let s0 = start + u0 * tot; s0 <= u1 * tot; s0 += step) {
      while (i < P.length - 2 && D[i + 1] < s0) i++;
      const k = Math.min(1, (s0 - D[i]) / ((D[i + 1] - D[i]) || 1)), a = P[i], b = P[i + 1];
      fn({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), r: lerp(a.r, b.r, k) }, Nm[i], s0 / tot);
    }
  }
  const lerp = (a, b, k) => a + (b - a) * k;
  function tubePath(c, P, Nm) {
    const n = P.length, top = [], bot = [];
    for (let i = 0; i < n; i++) { const p = P[i], m = Nm[i]; top.push([p.x + m.nx * p.r, p.y + m.ny * p.r]); bot.push([p.x - m.nx * p.r, p.y - m.ny * p.r]); }
    c.beginPath(); c.moveTo(top[n - 1][0], top[n - 1][1]);
    for (let i = n - 2; i >= 0; i--) { const a = top[i + 1], b = top[i]; c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    c.lineTo(top[0][0], top[0][1]); c.lineTo(bot[0][0], bot[0][1]);
    for (let i = 1; i < n; i++) { const a = bot[i - 1], b = bot[i]; c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    c.lineTo(bot[n - 1][0], bot[n - 1][1]); c.closePath();
  }
  function band(c, P, Nm, off, w, col) { // wenige lange Striche statt einem pro Segment (schnell)
    c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
    const n = P.length, step = 6;
    for (let i0 = 0; i0 < n - 1; i0 += step) {
      const i1 = Math.min(n - 1, i0 + step), mid = P[(i0 + i1) >> 1];
      c.lineWidth = Math.max(0.5, mid.r * w); c.beginPath();
      for (let i = i0; i <= i1; i++) { const p = P[i], m = Nm[i], x = p.x + m.nx * p.r * off, y = p.y + m.ny * p.r * off; i === i0 ? c.moveTo(x, y) : c.lineTo(x, y); }
      c.stroke();
    }
  }
  // Material: rot (Parade) oder vergoldetes Schnitzwerk (Rahmen "Dragon Crest")
  const GOLD_PAL = {"#2a0404": "#2a1804", "#ffe08a": "#fff2c0", "#ff9a2a": "#d8a640", "#ffe58a": "#fff4c8", "#4a0e04": "#3a2206", "#d8261c": "#e8b64a", "#7a0a0a": "#6a4410", "#f0c24a": "#5a3a0a", "#e0401a": "#7a4a10", "rgba(120,30,6,.55)": "rgba(80,48,8,.6)", "#8a1010": "#7a5216", "#c8221a": "#d8a640", "#a86a1a": "#8a6018", "rgba(242,207,134,.4)": "rgba(255,244,200,.35)", "rgba(242,207,134,.85)": "rgba(255,244,200,.8)", "#ff7a1a": "#e8b64a", "#d8261a": "#a8741a", "#6e0808": "#4a300a", "#a8141a": "#8a6018", "#cf2420": "#c08a28", "#ff4a32": "#e8b64a", "rgba(255,200,160,.6)": "rgba(255,252,225,.85)", "#e8be72": "#a87a24", "#fff0c4": "#e8c060", "#a8742e": "#5a3a0a", "rgba(140,84,30,.7)": "rgba(60,36,6,.7)", "rgba(255,140,100,.5)": "rgba(255,245,200,.45)", "rgba(255,90,60,.35)": "rgba(255,225,150,.3)", "rgba(90,0,0,.35)": "rgba(60,34,0,.45)", "rgba(255,212,110,.85)": "rgba(70,42,6,.8)", "#9a0e0e": "#6a4a10", "#ff5a1a": "#c8962e", "#ffd25a": "#fff0b0", "rgba(40,0,0,.6)": "rgba(40,24,0,.6)", "#c08a2a": "#1e6a4a", "#f0c860": "#4ec08a", "#fff4c8": "#c8ffe0", "#3a2406": "#0a2a1c", "rgba(90,60,10,.6)": "rgba(10,50,30,.6)", "#f6eee6": "#fff6d0", "#ffe8b0": "#f0d080", "#f2cf86": "#fff0c0", "#ff8a2a": "#c8962e", "#ff6a44": "#fff0b0", "rgba(255,210,170,.6)": "rgba(255,255,235,.85)", "rgba(255,212,110,.8)": "rgba(80,50,8,.8)", "#fff6b0": "#ffd0b0", "#ffc23a": "#ff4a2a", "#c8620a": "#8a0a0a", "#ffb03a": "#d8a640", "#4a1a04": "#3a2206"};
  let PAL = null; const C = k => (PAL && PAL[k]) || k;
  function finPts(p, m, t, i, k = 1) {
    const r = p.r, fl = Math.sin(t * 5 + i * 0.8) * 0.12;
    const at = (up, along) => [p.x + m.nx * r * (0.8 + (up - 0.8) * k) + m.tx * r * along, p.y + m.ny * r * (0.8 + (up - 0.8) * k) + m.ty * r * along];
    return [at(0.8, 0.6), at(1.55 + fl, 0.15), at(1.12, -0.05), at(1.75 + fl, -0.35), at(1.15, -0.5), at(1.45 + fl, -0.85), at(0.8, -0.65)];
  }
  function drawFins(c, list, t, S) {
    const path = k => { c.beginPath(); list.forEach(([p, m, u]) => { const q = finPts(p, m, t, u * 24, k); c.moveTo(...q[0]); for (let j = 1; j < q.length; j++) c.lineTo(...q[j]); c.closePath(); }); };
    c.lineJoin = 'round';
    path(1); c.fillStyle = C('#e0401a'); c.fill(); c.strokeStyle = C('#4a0e04'); c.lineWidth = 1.1 * S; c.stroke();
    path(0.72); c.fillStyle = C('#ff9a2a'); c.fill();
    path(0.42); c.fillStyle = C('#ffe58a'); c.globalAlpha = 0.85; c.fill(); c.globalAlpha = 1;
  }
  function drawLeg(c, p, m, t, side, S, ph) {
    const r = p.r, far = side < 0;
    const hip = [p.x - m.nx * r * 0.35 + m.tx * r * 0.1 * side, p.y - m.ny * r * 0.35 + m.ty * r * 0.1 * side];
    const sw = Math.sin(t * 3.2 + ph + (far ? Math.PI : 0));
    const knee = [hip[0] - m.nx * r * 0.95 - m.tx * r * (0.25 + 0.35 * sw), hip[1] - m.ny * r * 0.95 - m.ty * r * (0.25 + 0.35 * sw)];
    const foot = [knee[0] - m.nx * r * 0.6 + m.tx * r * (0.45 + 0.2 * sw), knee[1] - m.ny * r * 0.6 + m.ty * r * (0.45 + 0.2 * sw)];
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = C('#2a0404'); c.lineWidth = r * 0.5; c.beginPath(); c.moveTo(...hip); c.lineTo(...knee); c.lineTo(...foot); c.stroke();
    c.strokeStyle = far ? C('#8a1010') : C('#c8221a'); c.lineWidth = r * 0.37; c.stroke();
    // Ellbogen-Flamme
    for (let k = 0; k < 3; k++) { const pts = curvePts(knee[0], knee[1], knee[0] + m.tx * r * (0.5 + k * 0.12) + m.nx * r * (0.1 - k * 0.12), knee[1] + m.ty * r * (0.5 + k * 0.12) + m.ny * r * (0.1 - k * 0.12), 0.05 * r, 5); taperShape(c, pts, r * 0.16, 0.5); c.fillStyle = far ? C('#a86a1a') : (k % 2 ? C('#ffe08a') : C('#ff9a2a')); c.fill(); }
    c.strokeStyle = far ? C('rgba(242,207,134,.4)') : C('rgba(242,207,134,.85)'); c.lineWidth = r * 0.16; c.beginPath(); c.moveTo(knee[0] + m.tx * r * 0.08, knee[1] + m.ty * r * 0.08); c.lineTo(foot[0] + m.tx * r * 0.08, foot[1] + m.ty * r * 0.08); c.stroke();
    // Krallen
    c.strokeStyle = far ? '#b08a3a' : '#fff0c0'; c.lineWidth = 2.6 * S;
    for (let k = -1; k <= 1; k++) {
      const a = Math.atan2(-m.ny, -m.nx) + k * 0.5 + 0.4, L = r * 0.55;
      const ex = foot[0] + Math.cos(a) * L, ey = foot[1] + Math.sin(a) * L;
      c.beginPath(); c.moveTo(...foot); c.quadraticCurveTo(foot[0] + Math.cos(a - 0.5) * L * 0.8, foot[1] + Math.sin(a - 0.5) * L * 0.8, ex, ey); c.stroke();
    }
  }
  const TILES = {};
  function bodyTile(gold) { // 1 Einheit = Radius; x = Richtung Schwanz (1 Periode), y = -1 Ruecken .. +1 Bauch
    const key = gold ? 'g' : 'r'; if (TILES[key]) return TILES[key];
    PAL = gold ? GOLD_PAL : null;
    const U = 48, cv2 = document.createElement('canvas'); cv2.width = U; cv2.height = U * 2; const x = cv2.getContext('2d');
    x.setTransform(U, 0, 0, U, 0, U); // y: -1..1
    const bandR = (off, w, col) => { x.fillStyle = col; x.fillRect(0, -off - w / 2, 1, w); };
    bandR(0, 2, C('#6e0808'));
    bandR(0.28, 0.9, C('#a8141a')); bandR(0.48, 0.56, C('#cf2420')); bandR(0.64, 0.3, C('#ff4a32')); bandR(0.72, 0.12, C('rgba(255,200,160,.6)'));
    bandR(-0.58, 0.62, C('#e8be72')); bandR(-0.5, 0.28, C('#fff0c4')); bandR(-0.86, 0.2, C('#a8742e'));
    // weiche Uebergaenge
    const vg = x.createLinearGradient(0, -1, 0, 1); vg.addColorStop(0, 'rgba(0,0,0,.35)'); vg.addColorStop(0.12, 'rgba(0,0,0,0)'); vg.addColorStop(0.88, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.35)');
    x.fillStyle = vg; x.fillRect(0, -1, 1, 2);
    // Bauchplatten
    x.strokeStyle = C('rgba(140,84,30,.7)'); x.lineWidth = 0.05;
    [0.25, 0.75].forEach(px => { x.beginPath(); x.moveTo(px, 0.3); x.quadraticCurveTo(px - 0.12, 0.62, px, 1.0); x.stroke(); });
    // Schuppen (nahtlos: auch um eine Periode verschoben)
    [-0.12, 0.18, 0.46, 0.7].forEach((row, ri) => {
      x.beginPath();
      [0, 0.5].forEach(c0 => [-1, 0, 1].forEach(sh => { const cx = c0 + (ri % 2 ? 0.25 : 0) + sh, cy = -row; x.moveTo(cx, cy - 0.27); x.arc(cx, cy, 0.27, -Math.PI / 2, Math.PI / 2); }));
      x.fillStyle = row > 0.6 ? C('rgba(255,140,100,.5)') : C('rgba(255,90,60,.35)'); x.fill();
      x.strokeStyle = C('rgba(90,0,0,.35)'); x.lineWidth = 0.09; x.stroke();
      x.strokeStyle = C('rgba(255,212,110,.85)'); x.lineWidth = 0.04; x.stroke();
    });
    return (TILES[key] = cv2);
  }
  function drawDragon(c, P, t, o) {
    PAL = o.gold ? GOLD_PAL : null;
    const S = o.S, n = P.length, Nm = normals(P, o.side || 1), r0 = Math.max(...P.map(p => p.r));
    const legIdx = [Math.round(n * 0.2), Math.round(n * 0.58)];
    // ferne Beine (hinter dem Koerper)
    if (o.legs) legIdx.forEach((i, k) => drawLeg(c, P[i], Nm[i], t, -1, S, k * 1.7));
    // Rueckenflossen
    { const fins = []; arcWalk(P, Nm, r0 * 0.8, r0 * 0.6, (p, m, u) => fins.push([p, m, u]), 0, 0.93); drawFins(c, fins, t, S); }
    // Schwanzquaste (Flammen)
    {
      const p = P[n - 1], q = P[n - 4]; let dx = p.x - q.x, dy = p.y - q.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      for (let layer = 0; layer < 2; layer++) for (let k = -3; k <= 3; k++) {
        const a = Math.atan2(dy, dx) + k * 0.24 + Math.sin(t * 5 + k) * 0.12, L = P[0].r * (layer ? 1.6 : 2.4) * (1 - Math.abs(k) * 0.12);
        const ex = p.x + Math.cos(a) * L, ey = p.y + Math.sin(a) * L, w = p.r * (layer ? 0.5 : 0.8);
        c.fillStyle = layer ? C('#ffe08a') : (k % 2 ? C('#ff7a1a') : C('#d8261a'));
        c.beginPath(); c.moveTo(p.x - dy * w, p.y + dx * w); c.quadraticCurveTo(p.x + Math.cos(a) * L * 0.6 - dy * w * 1.4, p.y + Math.sin(a) * L * 0.6 + dx * w * 1.4, ex, ey);
        c.quadraticCurveTo(p.x + Math.cos(a) * L * 0.5, p.y + Math.sin(a) * L * 0.5, p.x + dy * w, p.y - dx * w); c.fill();
      }
    }
    // Koerper: Basis + Schattierung (auf die Roehre geclippt)
    tubePath(c, P, Nm); c.fillStyle = C('#6e0808'); c.fill();
    // Koerper-Kacheln (Schattierung + Bauchplatten + Schuppen, vorgerendert)
    const tile = bodyTile(o.gold), sd = o.side || 1, stp = r0 * 0.9;
    arcWalk(P, Nm, stp, 0, (p, m) => {
      c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(-m.ty, -m.tx)); c.scale(p.r, -sd * p.r);
      const w = stp / p.r * 1.14; c.drawImage(tile, -w / 2, -1, w, 2); c.restore(); // an der Schwanzspitze gestreckt statt Luecken
    });
    // Umriss
    tubePath(c, P, Nm); c.strokeStyle = C('#2a0404'); c.lineWidth = 2 * S; c.stroke();
    // Goldringe an den Stangen-Gelenken
    if (!o.gold) arcWalk(P, Nm, r0 * 2.6, r0 * 1.6, (p, m) => {
      const a = [p.x + m.nx * p.r * 1.02, p.y + m.ny * p.r * 1.02], b = [p.x - m.nx * p.r * 1.02, p.y - m.ny * p.r * 1.02];
      c.lineCap = 'butt'; c.strokeStyle = '#3a1a04'; c.lineWidth = 6 * S; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke();
      const gg = c.createLinearGradient(...a, ...b); gg.addColorStop(0, '#fff2b8'); gg.addColorStop(0.5, '#e8b64a'); gg.addColorStop(1, '#8a5a14');
      c.strokeStyle = gg; c.lineWidth = 3.6 * S; c.stroke();
    }, 0, 0.93);
    // Seidenfransen am Bauch
    c.strokeStyle = 'rgba(255,236,190,.7)'; c.lineWidth = 1.1 * S; c.lineCap = 'round';
    c.beginPath();
    if (!o.gold) arcWalk(P, Nm, r0 * 0.34, 0, (p, m, u) => {
      const r = p.r, bx = p.x - m.nx * r * 0.98, by = p.y - m.ny * r * 0.98, sw = Math.sin(t * 4 + u * 40) * 3 * S;
      c.moveTo(bx, by); c.quadraticCurveTo(bx - m.nx * r * 0.3 + sw, by - m.ny * r * 0.3, bx - m.nx * r * 0.55 + sw * 1.5 + m.tx * r * 0.2, by - m.ny * r * 0.55 + m.ty * r * 0.2);
    }, 0.08, 0.88);
    c.stroke();
    // nahe Beine
    if (o.legs) legIdx.forEach((i, k) => drawLeg(c, P[i], Nm[i], t, 1, S, k * 1.7 + 0.8));
    drawDragonHead(c, P, t, o);
  }
  function taperShape(c, pts, w0, w1) { // gefuellter, spitz zulaufender Strang entlang pts
    const L = [], R = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      const w = lerp(w0, w1, i / (pts.length - 1)) / 2; L.push([pts[i][0] - ty * w, pts[i][1] + tx * w]); R.push([pts[i][0] + ty * w, pts[i][1] - tx * w]);
    }
    c.beginPath(); c.moveTo(...L[0]); L.forEach(q => c.lineTo(...q)); R.reverse().forEach(q => c.lineTo(...q)); c.closePath();
  }
  function curvePts(x0, y0, x1, y1, bend, k = 10, wave = 0, ph = 0) {
    const out = [], dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    for (let i = 0; i <= k; i++) { const u = i / k, b = Math.sin(u * Math.PI) * bend + Math.sin(u * 6 + ph) * wave * u; out.push([x0 + dx * u + nx * b, y0 + dy * u + ny * b]); }
    return out;
  }
  function drawDragonHead(c, P, t, o) {
    const p = P[0], q = P[Math.min(P.length - 1, 4)];
    const ang = Math.atan2(p.y - q.y, p.x - q.x), s = p.r * 2.3, jaw = o.jaw;
    c.save(); c.translate(p.x, p.y); c.rotate(ang); if ((o.side || 1) < 0) c.scale(1, -1); c.scale(s, s);
    c.lineJoin = 'round'; c.lineCap = 'round';
    const lw = 1.7 * o.S / s;
    const lg = (x0, y0, x1, y1, stops) => { const g0 = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([k, col]) => g0.addColorStop(k, col)); return g0; };
    // --- Flammenmaehne (3 Lagen) ---
    [[C('#9a0e0e'), 1.0, 0.2], [C('#ff5a1a'), 0.85, 0.16], [C('#ffd25a'), 0.6, 0.11]].forEach(([col, len, w], L) => {
      for (let k = 0; k < 8; k++) {
        const y0 = -0.78 + k * 0.15, ph = t * 4 + k * 0.9 + L;
        const pts = curvePts(-0.25, y0, -0.25 - (1.15 + (k % 3) * 0.2) * len, y0 + 0.05 + Math.sin(ph) * 0.1, (k % 2 ? 0.12 : -0.1), 8, 0.05, ph);
        taperShape(c, pts, w, 0.005); c.fillStyle = col; c.fill();
        if (L === 0) { c.strokeStyle = C('rgba(40,0,0,.6)'); c.lineWidth = lw * 0.6; c.stroke(); }
      }
    });
    // --- Geweih ---
    const horn = (x0, y0, x1, y1, bend, w) => { const pts = curvePts(x0, y0, x1, y1, bend, 12); taperShape(c, pts, w, 0.02); c.fillStyle = lg(x0, y0, x1, y1, [[0, C('#c08a2a')], [0.5, C('#f0c860')], [1, C('#fff4c8')]]); c.fill(); c.strokeStyle = C('#3a2406'); c.lineWidth = lw * 0.7; c.stroke(); return pts; };
    const h1 = horn(0.02, -0.6, -1.05, -1.32, 0.25, 0.17);
    horn(h1[5][0], h1[5][1], -0.38, -1.62, -0.12, 0.08);
    horn(h1[8][0], h1[8][1], -0.95, -1.62, -0.1, 0.06);
    c.strokeStyle = C('rgba(90,60,10,.6)'); c.lineWidth = lw * 0.6; for (let k = 2; k < 11; k += 2) { const [x, y] = h1[k]; c.beginPath(); c.arc(x, y, 0.05, 0, Math.PI); c.stroke(); }
    // --- Unterkiefer (dreht) ---
    c.save(); c.translate(0.05, 0.05); c.rotate(jaw);
    // Bart unter dem Kiefer
    for (let k = 0; k < 9; k++) {
      const x = 0.05 + k * 0.1, ph = t * 3.4 + k * 0.7;
      const pts = curvePts(x, 0.24, x - 0.35 - k * 0.03 + Math.sin(ph) * 0.06, 0.85 - k * 0.025, 0.08, 8, 0.04, ph);
      taperShape(c, pts, 0.09, 0.01); c.fillStyle = k % 2 ? C('#f6eee6') : C('#ffe8b0'); c.fill();
    }
    c.fillStyle = lg(0, 0, 0, 0.32, [[0, C('#d8261c')], [1, C('#7a0a0a')]]); c.strokeStyle = C('#2a0404'); c.lineWidth = lw;
    c.beginPath(); c.moveTo(-0.1, 0); c.lineTo(1.0, 0.02); c.bezierCurveTo(1.12, 0.06, 1.1, 0.22, 0.95, 0.26); c.bezierCurveTo(0.6, 0.32, 0.2, 0.32, -0.05, 0.26); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = C('#f2cf86'); c.beginPath(); c.moveTo(0.05, 0.2); c.bezierCurveTo(0.4, 0.27, 0.75, 0.26, 0.98, 0.2); c.lineTo(0.95, 0.24); c.bezierCurveTo(0.6, 0.31, 0.2, 0.31, 0.02, 0.25); c.fill();
    c.fillStyle = '#fffaf0'; c.strokeStyle = '#6a4a3a'; c.lineWidth = lw * 0.4;
    for (let k = 0; k < 7; k++) { const x = 0.28 + k * 0.1; c.beginPath(); c.moveTo(x, 0.025); c.lineTo(x + 0.035, -0.07); c.lineTo(x + 0.07, 0.025); c.fill(); }
    c.beginPath(); c.moveTo(0.9, 0.03); c.lineTo(0.95, -0.18); c.lineTo(1.0, 0.03); c.fill(); c.stroke(); // Reisszahn unten
    c.restore();
    // --- Rachen + Zunge ---
    const jx = 0.05 + Math.cos(jaw) * 1.0, jy = 0.05 + Math.sin(jaw) * 1.0;
    c.fillStyle = lg(0, 0, 1, 0, [[0, '#1a0202'], [1, '#5a0a0a']]); c.beginPath(); c.moveTo(0.0, 0.05); c.lineTo(1.12, -0.02); c.lineTo(jx, jy); c.closePath(); c.fill();
    { const tw = Math.sin(t * 7) * 0.04, ex = 0.25 + Math.cos(jaw * 0.6) * 0.95, ey = 0.12 + Math.sin(jaw * 0.6) * 0.95 + tw;
      const pts = curvePts(0.2, 0.1, ex, ey, 0.06, 8); taperShape(c, pts, 0.09, 0.05); c.fillStyle = '#ff5a7a'; c.fill();
      c.strokeStyle = '#ff5a7a'; c.lineWidth = 0.035; c.beginPath(); c.moveTo(ex, ey); c.lineTo(ex + 0.12, ey - 0.05); c.moveTo(ex, ey); c.lineTo(ex + 0.1, ey + 0.07); c.stroke(); }
    // --- Wangenfaecher (hinten) ---
    for (let k = 0; k < 5; k++) {
      const a = Math.PI * (0.78 + k * 0.09) + Math.sin(t * 3 + k) * 0.04, L = 0.55 - Math.abs(k - 2) * 0.06;
      const pts = curvePts(-0.18, -0.05, -0.18 + Math.cos(a) * L, -0.05 + Math.sin(a) * L, 0.06, 6);
      taperShape(c, pts, 0.14, 0.01); c.fillStyle = lg(-0.18, -0.05, -0.18 + Math.cos(a) * L, -0.05 + Math.sin(a) * L, [[0, C('#ff8a2a')], [1, C('#ffe58a')]]); c.fill(); c.strokeStyle = C('#4a0e04'); c.lineWidth = lw * 0.6; c.stroke();
    }
    // --- Oberkopf + Schnauze ---
    c.fillStyle = lg(0, -0.95, 0, 0.1, [[0, C('#ff6a44')], [0.45, C('#d8261c')], [1, C('#7a0a0a')]]); c.strokeStyle = C('#2a0404'); c.lineWidth = lw;
    c.beginPath(); c.moveTo(-0.5, -0.2);
    c.bezierCurveTo(-0.5, -0.78, 0.15, -0.98, 0.52, -0.7);
    c.bezierCurveTo(0.7, -0.56, 0.86, -0.5, 1.08, -0.42);
    c.bezierCurveTo(1.22, -0.5, 1.4, -0.42, 1.38, -0.22);
    c.bezierCurveTo(1.37, -0.06, 1.28, 0.0, 1.14, -0.01);
    c.lineTo(0.1, 0.06); c.bezierCurveTo(-0.25, 0.1, -0.5, 0.05, -0.5, -0.2); c.closePath(); c.fill(); c.stroke();
    // Schnauzen-Grate + Nasenschnoerkel
    c.strokeStyle = C('#f0c24a'); c.lineWidth = 0.035;
    for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(0.68 + k * 0.13, -0.6 + k * 0.03, 0.09, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
    c.lineWidth = 0.04; c.beginPath(); c.arc(1.22, -0.28, 0.08, Math.PI * 0.2, Math.PI * 1.7); c.stroke();
    c.fillStyle = C('#2a0404'); c.beginPath(); c.ellipse(1.28, -0.26, 0.04, 0.025, 0.5, 0, TAU); c.fill();
    c.strokeStyle = C('rgba(255,210,170,.6)'); c.lineWidth = 0.035; c.beginPath(); c.moveTo(0.3, -0.84); c.bezierCurveTo(0.6, -0.78, 0.85, -0.6, 1.2, -0.5); c.stroke();
    // Wangen-Schuppen + Spirale
    c.strokeStyle = C('rgba(255,212,110,.8)'); c.lineWidth = 0.025;
    for (let k = 0; k < 4; k++) for (let j = 0; j < 2; j++) { c.beginPath(); c.arc(-0.32 + k * 0.13 + j * 0.06, -0.22 + j * 0.12, 0.06, Math.PI * 0.5, Math.PI * 1.5); c.stroke(); }
    c.lineWidth = 0.045; c.beginPath(); for (let a = 0; a < 10; a += 0.25) { const r = 0.02 + a * 0.016; c.lineTo(0.12 + Math.cos(a) * r, -0.12 + Math.sin(a) * r); } c.stroke();
    // Oberzaehne + Reisszahn
    c.fillStyle = '#fffaf0'; c.strokeStyle = '#6a4a3a'; c.lineWidth = lw * 0.4;
    for (let k = 0; k < 7; k++) { const x = 0.3 + k * 0.1; c.beginPath(); c.moveTo(x, 0.0); c.lineTo(x + 0.035, 0.09); c.lineTo(x + 0.07, 0.0); c.fill(); }
    c.beginPath(); c.moveTo(1.0, -0.01); c.lineTo(1.05, 0.22); c.lineTo(1.11, -0.01); c.fill(); c.stroke();
    // --- Stirnjuwel ---
    c.fillStyle = C('#f0c24a'); c.beginPath(); c.arc(0.16, -0.72, 0.085, 0, TAU); c.fill();
    c.fillStyle = '#2ad1a0'; c.beginPath(); c.arc(0.16, -0.72, 0.05, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.arc(0.145, -0.735, 0.015, 0, TAU); c.fill();
    // --- Auge ---
    c.fillStyle = 'rgba(40,0,0,.55)'; c.beginPath(); c.ellipse(0.44, -0.47, 0.23, 0.18, -0.15, 0, TAU); c.fill();
    if (o.glow) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = o.glow; c.drawImage(GOLDGLOW, 0.44 - 0.5, -0.47 - 0.5, 1, 1); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
    const eg = c.createRadialGradient(0.47, -0.49, 0.01, 0.44, -0.47, 0.18); eg.addColorStop(0, C('#fff6b0')); eg.addColorStop(0.55, C('#ffc23a')); eg.addColorStop(1, C('#c8620a'));
    c.fillStyle = eg; c.strokeStyle = C('#2a0404'); c.lineWidth = lw; c.beginPath(); c.ellipse(0.44, -0.47, 0.17, 0.13, -0.15, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#120202'; c.beginPath(); c.ellipse(0.47, -0.47, 0.028, 0.105, 0, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(0.51, -0.52, 0.025, 0, TAU); c.fill();
    // Braue: Flammen-Zacken
    for (let k = 0; k < 4; k++) {
      const pts = curvePts(0.62 - k * 0.12, -0.6 - k * 0.02, 0.3 - k * 0.2 + Math.sin(t * 4 + k) * 0.03, -0.86 - k * 0.04, -0.06, 6);
      taperShape(c, pts, 0.09, 0.01); c.fillStyle = k % 2 ? C('#ffe08a') : C('#ffb03a'); c.fill(); c.strokeStyle = C('#4a1a04'); c.lineWidth = lw * 0.5; c.stroke();
    }
    // --- Schnurrhaare (spitz zulaufend, wehend) ---
    for (let k = 0; k < 2; k++) {
      const ph = t * 2.4 + k * 1.3, pts = [];
      for (let i = 0; i <= 16; i++) { const u = i / 16; pts.push([1.2 - u * 2.2 + Math.sin(u * 4 + ph) * 0.06, -0.18 + k * 0.08 + u * (0.55 + k * 0.25) + Math.sin(u * 5 - ph) * 0.18 * u]); }
      taperShape(c, pts, 0.06, 0.005); c.fillStyle = C('#ffe08a'); c.fill();
    }
    c.restore();
  }

  window.TTPDragon = { drawDragon, normals, arcWalk, sprite, GOLDGLOW, TAU };
})();
