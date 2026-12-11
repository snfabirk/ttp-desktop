// Januar-Pass 2027 (Lunar New Year) - Themes, Designs vom Nutzer abgenommen 2026-12-11:
//   courtyard (Stufe 15, Spring Courtyard): stehende SVG-Szene HINTER dem Inhalt -
//             Hof mit Mondtor, Haupthalle mit roter Tuer + Spruchbaendern,
//             Pflaumenbaum, Teetisch, Kumquat; Laternen pendeln, Teedampf,
//             einzelne Bluetenblaetter (theme-lab/2027-01-spring.html).
//             Easter Egg: 5x an die rote Tuer klopfen -> Fluegel gehen auf,
//             warmes Licht faellt in den Hof, Feuerwerk ueber den Daechern.
//   dragon    (Stufe 30, Dragon Parade, animiert): naechtliche Altstadtgasse,
//             Tanzdrache auf Stangen jagt die Perle (folgt der Maus), Laternen-
//             ketten pendeln, Boellerketten zuenden (theme-lab/2027-01-dragon.html).
//             Easter Egg: 5x auf die Trommel unten links -> Drache baeumt sich
//             auf, bruellt, buntes Feuerwerk UEBER der Oberflaeche + Goldregen.
//             Leerlauf (Nutzer 2026-12-11): erst fliegt der Drache aus dem Bild
//             und die Partikel verblassen, dann schlaeft die Szene (holdOpen in
//             theme-fx.js); kommt die Maus zurueck, fliegt er wieder herein.
// Laedt nach theme-fx.js (nav.js); der Drache zeichnet mit dragon-render.js.
(function () {
  if (!window.TTPThemeFx || window.TTPTheme2701) return;
  window.TTPTheme2701 = true;
  const INTERACTIVE = window.TTPThemeFx.INTERACTIVE;
  const html = document.documentElement;
  const fxOff = () => html.classList.contains('fx-off');
  const fxPaused = () => html.classList.contains('fx-paused');
  const mode = () => { try { return localStorage.getItem('ttp_theme_anim') || 'active'; } catch (e) { return 'active'; } };
  function needDragon(cb) {
    if (window.TTPDragon) { cb(); return; }
    let s = document.querySelector('script[data-ttp-dragon]');
    if (!s) { s = document.createElement('script'); s.src = 'dragon-render.js'; s.dataset.ttpDragon = '1'; document.head.appendChild(s); }
    s.addEventListener('load', () => cb());
  }

  // ===================== Spring Courtyard =====================
  const COURT_SVG = `<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice">
<defs>
<radialGradient id="cy-moonG"><stop offset="0" stop-color="#fff2d6" stop-opacity=".85"/><stop offset=".3" stop-color="#ffd9a0" stop-opacity=".25"/><stop offset="1" stop-color="#ffd9a0" stop-opacity="0"/></radialGradient>
<linearGradient id="cy-plaster" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a3442"/><stop offset="1" stop-color="#2a1c28"/></linearGradient>
<linearGradient id="cy-farG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2236"/><stop offset="1" stop-color="#22142a"/></linearGradient>
<linearGradient id="cy-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2a30"/><stop offset="1" stop-color="#140c12"/></linearGradient>
<linearGradient id="cy-roofG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2a3a"/><stop offset="1" stop-color="#12121e"/></linearGradient>
<linearGradient id="cy-pillar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6a0c0c"/><stop offset=".45" stop-color="#b3221c"/><stop offset="1" stop-color="#5a0808"/></linearGradient>
<linearGradient id="cy-doorG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b01e1a"/><stop offset="1" stop-color="#6e0c0c"/></linearGradient>
<linearGradient id="cy-goldG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b5"/><stop offset=".5" stop-color="#e8b64a"/><stop offset="1" stop-color="#93641a"/></linearGradient>
<radialGradient id="cy-lantG" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#ffe6a8"/><stop offset=".45" stop-color="#ff6a3a"/><stop offset="1" stop-color="#a81212"/></radialGradient>
<radialGradient id="cy-lglow"><stop offset="0" stop-color="#ffb060" stop-opacity=".5"/><stop offset="1" stop-color="#ffb060" stop-opacity="0"/></radialGradient>
<radialGradient id="cy-winG"><stop offset="0" stop-color="#ffcf7a" stop-opacity=".9"/><stop offset="1" stop-color="#e88a3a" stop-opacity=".6"/></radialGradient>
<linearGradient id="cy-inside" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd890"/><stop offset="1" stop-color="#ff9a4a"/></linearGradient>
<linearGradient id="cy-spillG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffc070" stop-opacity=".55"/><stop offset="1" stop-color="#ffc070" stop-opacity="0"/></linearGradient>
<pattern id="cy-lattice" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="url(#cy-winG)"/><path d="M0 7 H14 M7 0 V14 M0 0 L14 14" stroke="#3a1206" stroke-width="2"/></pattern>
<g id="cy-lantern"><path d="M0 0 V22" stroke="#2a0a06" stroke-width="2"/>
<circle cx="0" cy="52" r="58" fill="url(#cy-lglow)" class="cy-glow"/>
<rect x="-11" y="20" width="22" height="7" rx="2" fill="url(#cy-goldG)"/>
<ellipse cx="0" cy="52" rx="27" ry="27" fill="url(#cy-lantG)"/>
<path d="M-14 28 C-20 40 -20 64 -14 76 M0 26 V78 M14 28 C20 40 20 64 14 76" fill="none" stroke="#8a1010" stroke-width="1.6" opacity=".7"/>
<rect x="-11" y="76" width="22" height="7" rx="2" fill="url(#cy-goldG)"/>
<path d="M-5 83 V104 M0 83 V108 M5 83 V104" stroke="#f0c24a" stroke-width="2"/></g>
<g id="cy-blossom"><g fill="#ffd6e2"><ellipse cx="0" cy="-5" rx="4" ry="5"/><ellipse cx="0" cy="-5" rx="4" ry="5" transform="rotate(72)"/><ellipse cx="0" cy="-5" rx="4" ry="5" transform="rotate(144)"/><ellipse cx="0" cy="-5" rx="4" ry="5" transform="rotate(216)"/><ellipse cx="0" cy="-5" rx="4" ry="5" transform="rotate(288)"/></g><circle r="2.2" fill="#e8456e"/></g>
</defs>
<g fill="#fff" id="cy-stars"></g>
<circle cx="1440" cy="190" r="170" fill="url(#cy-moonG)"/>
<circle cx="1440" cy="190" r="48" fill="#fff3dc"/>
<g fill="#f0d8b4" opacity=".35"><circle cx="1426" cy="180" r="9"/><circle cx="1454" cy="208" r="6"/><circle cx="1450" cy="172" r="3.5"/></g>
<path d="M0 520 L120 470 L240 500 L380 440 L520 500 L640 460 L780 510 L900 470 L1040 500 L1200 450 L1340 500 L1480 460 L1600 490 L1600 700 L0 700 Z" fill="url(#cy-farG)"/>
<g transform="translate(700 560)" fill="#1a0e1e">
<rect x="-20" y="-40" width="40" height="40"/><path d="M-56 -36 Q-30 -46 0 -48 Q30 -46 56 -36 L46 -44 Q20 -52 0 -54 Q-20 -52 -46 -44 Z"/>
<rect x="-16" y="-86" width="32" height="40"/><path d="M-46 -82 Q-24 -92 0 -94 Q24 -92 46 -82 L38 -90 Q18 -98 0 -100 Q-18 -98 -38 -90 Z"/>
<rect x="-12" y="-128" width="24" height="36"/><path d="M-36 -124 Q-18 -132 0 -134 Q18 -132 36 -124 L30 -131 Q14 -138 0 -140 Q-14 -138 -30 -131 Z"/>
<path d="M0 -140 V-170" stroke="#1a0e1e" stroke-width="4"/>
<g fill="#ffb060" opacity=".8"><rect x="-5" y="-30" width="10" height="12"/><rect x="-4" y="-76" width="8" height="10"/><rect x="-3" y="-118" width="6" height="9"/></g>
</g>
<g fill="#ffb060" opacity=".6"><circle cx="560" cy="540" r="2.2"/><circle cx="590" cy="548" r="1.6"/><circle cx="820" cy="546" r="2"/><circle cx="860" cy="540" r="1.5"/><circle cx="1080" cy="530" r="2"/><circle cx="160" cy="540" r="1.8"/></g>
<rect x="0" y="640" width="900" height="140" fill="#2e1e28"/>
<ellipse cx="330" cy="760" rx="120" ry="18" fill="#ffb060" opacity=".15"/>
<path fill-rule="evenodd" fill="url(#cy-plaster)" d="M-20 560 H930 V772 H-20 Z M330 668 m-104 0 a104 104 0 1 0 208 0 a104 104 0 1 0 -208 0 Z"/>
<circle cx="330" cy="668" r="104" fill="none" stroke="#6e5a66" stroke-width="10"/>
<circle cx="330" cy="668" r="112" fill="none" stroke="#1e121a" stroke-width="3" opacity=".6"/>
<rect x="-20" y="764" width="250" height="10" fill="#1e121a" opacity=".6"/>
<path d="M-20 548 H940 L930 566 H-20 Z" fill="#1c1c2a"/>
<path d="M-20 548 H940" stroke="#3a3a52" stroke-width="3"/>
<g stroke="#2c2c40" stroke-width="2" id="cy-wallTiles"></g>
<path d="M40 570 Q190 610 330 572 Q470 610 620 574" fill="none" stroke="#2a0a06" stroke-width="2"/>
<g class="cy-lan cy-c" style="transform-origin:120px 590px"><use href="#cy-lantern" transform="translate(120 590) scale(.55)"/></g>
<g class="cy-lan" style="transform-origin:540px 590px"><use href="#cy-lantern" transform="translate(540 590) scale(.55)"/></g>
<rect x="950" y="548" width="600" height="222" fill="#2a1418"/>
<rect x="1006" y="610" width="88" height="120" fill="url(#cy-lattice)" opacity=".85"/>
<rect x="1426" y="610" width="88" height="120" fill="url(#cy-lattice)" opacity=".85"/>
<rect x="1006" y="610" width="88" height="120" fill="none" stroke="#4a1a0e" stroke-width="5"/>
<rect x="1426" y="610" width="88" height="120" fill="none" stroke="#4a1a0e" stroke-width="5"/>
<g class="cy-doorlight"><rect x="1140" y="592" width="220" height="172" fill="url(#cy-inside)"/>
<rect x="1222" y="640" width="56" height="80" fill="#c84a1a" opacity=".5"/><circle cx="1250" cy="660" r="22" fill="#fff2c0" opacity=".55"/></g>
<g id="cy-door">
<g class="cy-leaf cy-l">
<rect x="1140" y="592" width="110" height="172" fill="url(#cy-doorG)" stroke="#3a0606" stroke-width="3"/>
<g fill="url(#cy-goldG)" id="cy-studsL"></g>
<g transform="translate(1195 640) rotate(45)"><rect x="-17" y="-17" width="34" height="34" fill="#c81e1a" stroke="url(#cy-goldG)" stroke-width="2.5"/></g>
<text x="1195" y="651" text-anchor="middle" font-family="'Noto Serif SC', 'Microsoft YaHei', 'SimSun', serif" font-weight="900" font-size="26" fill="#ffd46a" transform="rotate(180 1195 641)">福</text>
<g class="cy-knock" id="cy-knockL"><circle cx="1236" cy="690" r="10" fill="none" stroke="url(#cy-goldG)" stroke-width="3.5"/><circle cx="1236" cy="680" r="4" fill="url(#cy-goldG)"/></g>
</g>
<g class="cy-leaf cy-r">
<rect x="1250" y="592" width="110" height="172" fill="url(#cy-doorG)" stroke="#3a0606" stroke-width="3"/>
<g fill="url(#cy-goldG)" id="cy-studsR"></g>
<g transform="translate(1305 640) rotate(45)"><rect x="-17" y="-17" width="34" height="34" fill="#c81e1a" stroke="url(#cy-goldG)" stroke-width="2.5"/></g>
<text x="1305" y="651" text-anchor="middle" font-family="'Noto Serif SC', 'Microsoft YaHei', 'SimSun', serif" font-weight="900" font-size="26" fill="#ffd46a" transform="rotate(180 1305 641)">福</text>
<g class="cy-knock" id="cy-knockR"><circle cx="1264" cy="690" r="10" fill="none" stroke="url(#cy-goldG)" stroke-width="3.5"/><circle cx="1264" cy="680" r="4" fill="url(#cy-goldG)"/></g>
</g>
</g>
<rect class="cy-hit" id="cy-doorHit" x="1140" y="592" width="220" height="172" fill="transparent"/>
<rect x="1132" y="584" width="236" height="10" fill="#4a1a0e"/>
<rect x="1110" y="600" width="24" height="150" fill="#c81e1a" stroke="#7a0c0c" stroke-width="1.5"/>
<rect x="1366" y="600" width="24" height="150" fill="#c81e1a" stroke="#7a0c0c" stroke-width="1.5"/>
<g font-family="'Noto Serif SC', 'Microsoft YaHei', 'SimSun', serif" font-weight="700" font-size="18" fill="#ffd46a" text-anchor="middle">
<text x="1122" y="628">春</text><text x="1122" y="660">回</text><text x="1122" y="692">大</text><text x="1122" y="724">地</text>
<text x="1378" y="628">福</text><text x="1378" y="660">满</text><text x="1378" y="692">人</text><text x="1378" y="724">间</text>
</g>
<rect x="1180" y="558" width="140" height="24" fill="#c81e1a" stroke="#7a0c0c" stroke-width="1.5"/>
<text x="1250" y="577" text-anchor="middle" font-family="'Noto Serif SC', 'Microsoft YaHei', 'SimSun', serif" font-weight="700" font-size="17" fill="#ffd46a" letter-spacing="6">万象更新</text>
<rect x="962" y="552" width="24" height="216" fill="url(#cy-pillar)"/><rect x="1100" y="552" width="10" height="216" fill="url(#cy-pillar)"/>
<rect x="1390" y="552" width="10" height="216" fill="url(#cy-pillar)"/><rect x="1526" y="552" width="24" height="216" fill="url(#cy-pillar)"/>
<path d="M880 500 C924 536 966 548 1016 548 L1484 548 C1534 548 1576 536 1620 500 L1600 500 C1550 470 1510 444 1486 432 L1014 432 C990 444 950 470 900 500 Z" fill="url(#cy-roofG)"/>
<g stroke="#3a3a52" stroke-width="2" opacity=".7" id="cy-roofTiles"></g>
<path d="M880 500 C924 536 966 548 1016 548 L1484 548 C1534 548 1576 536 1620 500" fill="none" stroke="url(#cy-goldG)" stroke-width="3"/>
<rect x="952" y="548" width="596" height="12" fill="#4a1a0e"/>
<g fill="#e8b64a" opacity=".85" id="cy-beam"></g>
<path d="M1006 432 H1494" stroke="#1a1a28" stroke-width="12" stroke-linecap="round"/>
<path d="M1000 432 C990 420 994 408 1006 410 M1500 432 C1510 420 1506 408 1494 410" fill="none" stroke="#1a1a28" stroke-width="9" stroke-linecap="round"/>
<circle cx="1250" cy="424" r="9" fill="url(#cy-goldG)"/>
<rect x="1110" y="768" width="280" height="10" fill="#5a4a52"/><rect x="1096" y="778" width="308" height="10" fill="#4a3a42"/>
<path class="cy-spill" d="M1140 788 L1360 788 L1460 900 L1040 900 Z" fill="url(#cy-spillG)"/>
<g class="cy-lan cy-b" style="transform-origin:1040px 560px"><use href="#cy-lantern" transform="translate(1040 560) scale(.78)"/></g>
<g class="cy-lan" style="transform-origin:1180px 560px"><use href="#cy-lantern" transform="translate(1180 560) scale(.62)"/></g>
<g class="cy-lan cy-d" style="transform-origin:1320px 560px"><use href="#cy-lantern" transform="translate(1320 560) scale(.62)"/></g>
<g class="cy-lan cy-c" style="transform-origin:1460px 560px"><use href="#cy-lantern" transform="translate(1460 560) scale(.78)"/></g>
<path d="M-20 772 H1620 V900 H-20 Z" fill="url(#cy-floor)"/>
<g stroke="#4a3840" stroke-width="1.5" opacity=".55" id="cy-floorLines"></g>
<g fill="none" stroke="#1a0c10" stroke-linecap="round">
<path d="M110 910 C120 820 90 760 130 690 C160 640 150 590 190 540" stroke-width="26"/>
<path d="M190 540 C230 480 300 450 360 380 C390 344 430 330 470 316" stroke-width="13"/>
<path d="M170 570 C120 520 80 470 40 440" stroke-width="11"/>
<path d="M300 450 C320 410 300 370 320 330" stroke-width="7"/>
<path d="M140 660 C200 650 240 620 280 600" stroke-width="8"/>
<path d="M60 460 C40 410 54 370 30 330" stroke-width="6"/>
<path d="M400 340 C420 300 410 270 440 240" stroke-width="5"/>
<path d="M250 610 C290 610 320 580 350 570" stroke-width="5"/>
</g>
<g id="cy-blossoms"></g>
<g transform="translate(600 820)">
<ellipse cx="0" cy="40" rx="120" ry="14" fill="#000" opacity=".35"/>
<rect x="-110" y="-6" width="220" height="16" rx="3" fill="#4a1e14"/><rect x="-104" y="10" width="12" height="34" fill="#2e120c"/><rect x="92" y="10" width="12" height="34" fill="#2e120c"/>
<path d="M-26 -6 C-30 -34 30 -34 26 -6 Z" fill="#e8ecef"/><path d="M-26 -6 C-30 -34 30 -34 26 -6" fill="none" stroke="#2a5a9a" stroke-width="2"/>
<path d="M-14 -22 C-4 -16 6 -16 14 -22" stroke="#2a5a9a" stroke-width="2" fill="none"/>
<path d="M24 -14 C40 -18 44 -26 48 -32" stroke="#e8ecef" stroke-width="5" fill="none" stroke-linecap="round"/>
<path d="M-26 -18 C-40 -22 -40 -6 -26 -10" stroke="#e8ecef" stroke-width="4" fill="none"/>
<ellipse cx="0" cy="-30" rx="8" ry="3" fill="#e8ecef"/><circle cx="0" cy="-34" r="3" fill="#2a5a9a"/>
<path d="M-70 -6 L-66 -18 H-50 L-46 -6 Z M52 -6 L56 -18 H72 L76 -6 Z" fill="#e8ecef"/>
<path class="cy-steam" d="M50 -38 C42 -52 58 -60 48 -82" fill="none" stroke="#f2e6dc" stroke-width="6" stroke-linecap="round"/>
<path class="cy-steam cy-b" d="M-58 -24 C-66 -38 -50 -46 -58 -64" fill="none" stroke="#f2e6dc" stroke-width="5" stroke-linecap="round"/>
<g transform="translate(-74 -18)"><rect x="-6" y="-4" width="12" height="4" fill="#c81e1a"/><g fill="#e8a030"><circle cx="-3" cy="-7" r="4"/><circle cx="4" cy="-8" r="4"/><circle cx="0" cy="-13" r="4"/></g></g>
</g>
<g transform="translate(860 812)">
<ellipse cx="0" cy="52" rx="60" ry="10" fill="#000" opacity=".35"/>
<path d="M-40 10 L-32 50 H32 L40 10 Z" fill="#2a4a8a"/><path d="M-42 6 H42 V14 H-42 Z" fill="#1e3a6e"/>
<path d="M-20 30 C-10 22 10 22 20 30" stroke="#e8ecef" stroke-width="2" fill="none" opacity=".7"/>
<path d="M0 8 V-40" stroke="#3a2412" stroke-width="5"/>
<g fill="#1e4a24"><ellipse cx="0" cy="-60" rx="56" ry="38"/><ellipse cx="-30" cy="-40" rx="30" ry="22"/><ellipse cx="32" cy="-42" rx="30" ry="22"/></g>
<g fill="#2e6a32" opacity=".7"><ellipse cx="-10" cy="-74" rx="34" ry="18"/><ellipse cx="24" cy="-58" rx="20" ry="12"/></g>
<g fill="#f29a2a" id="cy-kumquats"></g>
<rect x="-4" y="-14" width="8" height="26" fill="#c81e1a"/><rect x="-6" y="-16" width="12" height="4" fill="url(#cy-goldG)"/>
</g>
</svg>`;
  // wiederholte Teile (Sterne, Ziegel, Blueten ...) - fest geseedet wie im Entwurf
  function fillCourtyard(root) {
    const NS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.appendChild(e); return e; };
    const q = id => root.querySelector(`#cy-${id}`);
    let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 70; i++) el('circle', { cx: (rnd() * 1600).toFixed(0), cy: (rnd() * 430).toFixed(0), r: (0.6 + rnd() * 1.2).toFixed(1), opacity: (0.3 + rnd() * 0.6).toFixed(2) }, q('stars'));
    for (let x = -10; x < 940; x += 14) el('path', { d: `M${x} 550 V564` }, q('wallTiles'));
    for (let x = 1020; x <= 1480; x += 16) el('path', { d: `M${x} 436 C${x + (x - 1250) * 0.04} 480 ${x + (x - 1250) * 0.1} 520 ${x + (x - 1250) * 0.12} 546`, fill: 'none' }, q('roofTiles'));
    for (let x = 960; x < 1540; x += 30) el('rect', { x, y: 551, width: 16, height: 5, rx: 1 }, q('beam'));
    ['studsL', 'studsR'].forEach((id, k) => {
      const g = q(id), x0 = k ? 1266 : 1156;
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (!(r === 1 && (c === 1 || c === 2)) && !(r === 0 && (c === 1 || c === 2)))
        el('circle', { cx: x0 + c * 26, cy: 680 + r * 22 - (r < 2 ? 70 : 0), r: 3.4 }, g);
    });
    const fl = q('floorLines');
    for (let i = -12; i <= 12; i++) el('path', { d: `M${800 + i * 70} 772 L${800 + i * 150} 900` }, fl);
    [800, 830, 866].forEach(y => el('path', { d: `M-20 ${y} H1620` }, fl));
    [[470, 316], [440, 240], [420, 290], [380, 352], [360, 380], [320, 330], [310, 360], [300, 450], [260, 470], [230, 490], [40, 440], [30, 330], [54, 380], [80, 470], [110, 500],
     [280, 600], [240, 620], [350, 570], [320, 580], [200, 650], [410, 330], [455, 275], [345, 395], [60, 410], [140, 530]].forEach(([x, y]) => {
      const s = 0.7 + rnd() * 0.7;
      el('use', { href: '#cy-blossom', transform: `translate(${x + (rnd() - 0.5) * 16} ${y + (rnd() - 0.5) * 16}) scale(${s.toFixed(2)}) rotate(${(rnd() * 70).toFixed(0)})` }, q('blossoms'));
    });
    for (let i = 0; i < 16; i++) el('circle', { cx: (-46 + rnd() * 92).toFixed(0), cy: (-92 + rnd() * 66).toFixed(0), r: (4 + rnd() * 2).toFixed(1) }, q('kumquats'));
  }

  function courtyardScene() {
    let root = null, svg = null, cv = null, cx = null, knocks = 0, resetT = null, busy = false, petalT = null, raf = 0, dead = false;
    const timers = [];
    const later = (fn, ms) => timers.push(setTimeout(() => { if (!dead) fn(); }, ms));
    // ---- Feuerwerk (Canvas hinter der Szene: steigt ueber den Daechern auf) ----
    let W = 0, H = 0, DPR = 1;
    const shells = [], sparks = [];
    const PAL = [['#ffd46a', '#fff2c0'], ['#ff4a3a', '#ffb08a'], ['#ff7ab0', '#ffe0ec'], ['#ffb347', '#fff0d0'], ['#e8b64a', '#ffffff']];
    const size = () => { if (!cv) return; DPR = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; cx.setTransform(DPR, 0, 0, DPR, 0, 0); };
    function launch() {
      const tx = W * (0.15 + Math.random() * 0.7), ty = H * (0.1 + Math.random() * 0.22);
      shells.push({ x: tx + (Math.random() - 0.5) * 60, y: H * 0.72, tx, ty, vy: -(Math.sqrt(2 * 0.12 * (H * 0.72 - ty))), col: PAL[Math.floor(Math.random() * PAL.length)], kind: Math.random() < 0.3 ? 'willow' : Math.random() < 0.5 ? 'peony' : 'ring', trail: [] });
    }
    function burst(s) {
      const n = s.kind === 'willow' ? 110 : 90;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.05;
        const sp = s.kind === 'ring' ? 3.4 + Math.random() * 0.2 : (s.kind === 'willow' ? 2.2 : 1.2) + Math.random() * 2.6;
        sparks.push({ x: s.x, y: s.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * (s.kind === 'ring' ? 0.55 : 1), life: 1, decay: s.kind === 'willow' ? 0.006 + Math.random() * 0.004 : 0.012 + Math.random() * 0.01,
          col: Math.random() < 0.8 ? s.col[0] : s.col[1], drag: s.kind === 'willow' ? 0.975 : 0.965, g: s.kind === 'willow' ? 0.035 : 0.05, glitter: Math.random() < 0.25, px: s.x, py: s.y });
      }
    }
    function tick() {
      raf = 0; if (!cx) return;
      cx.globalCompositeOperation = 'source-over'; cx.clearRect(0, 0, W, H); cx.globalCompositeOperation = 'lighter';
      for (let i = shells.length - 1; i >= 0; i--) {
        const s = shells[i]; s.trail.push([s.x, s.y]); if (s.trail.length > 12) s.trail.shift();
        s.y += s.vy; s.vy += 0.12; s.x += (s.tx - s.x) * 0.02;
        cx.strokeStyle = 'rgba(255,200,140,.5)'; cx.lineWidth = 2; cx.beginPath(); s.trail.forEach(([x, y], k) => (k ? cx.lineTo(x, y) : cx.moveTo(x, y))); cx.stroke();
        if (s.vy >= -0.4) { burst(s); shells.splice(i, 1); }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i]; p.px = p.x; p.py = p.y;
        p.vx *= p.drag; p.vy = p.vy * p.drag + p.g; p.x += p.vx; p.y += p.vy; p.life -= p.decay;
        if (p.life <= 0) { sparks.splice(i, 1); continue; }
        cx.globalAlpha = Math.max(0, p.glitter ? (Math.random() < 0.5 ? p.life : 0.1) : p.life); cx.strokeStyle = p.col; cx.lineWidth = 2;
        cx.beginPath(); cx.moveTo(p.px, p.py); cx.lineTo(p.x, p.y); cx.stroke();
      }
      cx.globalAlpha = 1;
      if (shells.length || sparks.length) raf = requestAnimationFrame(tick); else cx.clearRect(0, 0, W, H);
    }
    const show = (n, spread = 380) => { for (let i = 0; i < n; i++) later(() => { launch(); if (!raf) raf = requestAnimationFrame(tick); }, i * spread + Math.random() * 120); };
    // ---- Bluetenblaetter (wenige, langsam; nur wenn Animationen laufen) ----
    function petal() {
      if (!root || fxOff() || fxPaused() || document.hidden || root.querySelectorAll('.cy-petal').length >= 14) return;
      const p = document.createElement('div'); p.className = 'cy-petal';
      const x0 = Math.random() * innerWidth * 0.45, dur = 9000 + Math.random() * 7000, drift = 120 + Math.random() * 260, rot = Math.random() * 720;
      p.style.left = `${x0}px`; root.appendChild(p);
      p.animate([{ transform: 'translate(0,0) rotate(0deg)' }, { transform: `translate(${drift * 0.5}px, ${innerHeight * 0.5}px) rotate(${rot / 2}deg)`, offset: 0.5 },
        { transform: `translate(${drift}px, ${innerHeight + 40}px) rotate(${rot}deg)` }], { duration: dur, easing: 'linear' }).onfinish = () => p.remove();
    }
    // ---- Easter Egg: 5x klopfen ----
    function onClick(ev) {
      if (!root || ev.button !== 0) return;
      if (ev.target.closest && ev.target.closest(INTERACTIVE)) return;
      const r = root.querySelector('#cy-doorHit').getBoundingClientRect();
      if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) return;
      if (!fxOff()) root.querySelectorAll('.cy-knock').forEach(k => { k.classList.remove('cy-hit-a'); void k.getBBox(); k.classList.add('cy-hit-a'); });
      if (busy) return;
      clearTimeout(resetT); resetT = setTimeout(() => { knocks = 0; }, 8000);
      if (++knocks < 5) return;
      knocks = 0; busy = true;
      svg.classList.add('cy-open');
      later(() => show(9), 900);
      later(() => show(5, 160), 4600);
      later(() => svg.classList.remove('cy-open'), 8200);
      later(() => { busy = false; }, 9900);
    }
    const onHover = ev => {
      if (!root) return;
      const r = root.querySelector('#cy-doorHit').getBoundingClientRect();
      const on = ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom && !(ev.target.closest && ev.target.closest(INTERACTIVE));
      html.classList.toggle('fx-egg-hover', on);
    };
    return {
      animated: false,
      mount() {
        root = document.createElement('div');
        root.className = 'court-fx';
        root.setAttribute('aria-hidden', 'true');
        root.innerHTML = `<canvas class="cy-fw"></canvas>${COURT_SVG}`;
        document.body.appendChild(root);
        svg = root.querySelector('svg'); cv = root.querySelector('canvas'); cx = cv.getContext('2d');
        fillCourtyard(root);
        size(); addEventListener('resize', size);
        petalT = setInterval(petal, 1100);
        document.addEventListener('click', onClick, true);
        document.addEventListener('mousemove', onHover, { passive: true });
      },
      unmount() {
        dead = true;
        timers.forEach(clearTimeout); clearTimeout(resetT); clearInterval(petalT); cancelAnimationFrame(raf);
        removeEventListener('resize', size);
        document.removeEventListener('click', onClick, true);
        document.removeEventListener('mousemove', onHover);
        html.classList.remove('fx-egg-hover');
        if (root) root.remove();
        root = svg = cv = cx = null;
      }
    };
  }

  // ===================== Dragon Parade =====================
  // makeParade(host, { mini }) - die ganze Szene in einem Host-Element; die App
  // nutzt sie vollflaechig, die Pass-Vorschau klein (ohne Feuerwerk/Trommel-Klicks).
  function makeParade(host, opts = {}) {
    const D = window.TTPDragon, TAU = D.TAU, GOLDGLOW = D.GOLDGLOW, normals = D.normals, arcWalk = D.arcWalk;
    const mk = cls => { const c = document.createElement('canvas'); c.className = cls; return c; };
    // Ebenen: Gasse | Szene | Menge hinten | Trommel | Menge vorne | (UI) | Feuerwerk
    const bg = mk('dp-layer'), cv = mk('dp-layer'), fg = mk('dp-layer'), drc = mk('dp-layer'), fgF = mk('dp-layer');
    const bgc = bg.getContext('2d'), g = cv.getContext('2d'), fgc = fg.getContext('2d'), drx = drc.getContext('2d'), fgFc = fgF.getContext('2d');
    host.append(bg, cv, fg, drc, fgF);
    const flashEl = opts.mini ? null : Object.assign(document.createElement('div'), { className: 'dp-flash' });
    if (flashEl) host.appendChild(flashEl);
    // Feuerwerk liegt UEBER der Oberflaeche (nicht klickbar), nur in der App
    const ov = mk('dp-ov'), og = ov.getContext('2d');
    if (!opts.mini) document.body.appendChild(ov);
    let W = 0, H = 0, DPR = 1, S = 1, groundY = 0;
    let seed = 11; const srnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    const rand = (a, b) => a + Math.random() * (b - a);
    const lerp = (a, b, k) => a + (b - a) * k;
    const GLOW = D.sprite(128, [[0, 'rgba(255,190,110,.55)'], [0.35, 'rgba(255,120,60,.18)'], [1, 'rgba(255,90,40,0)']]);
    const SMOKE = D.sprite(64, [[0, 'rgba(190,160,170,.35)'], [0.6, 'rgba(150,120,140,.12)'], [1, 'rgba(120,100,120,0)']]);
    let dead = false;
    const timers = [];
    const later = (fn, ms) => timers.push(setTimeout(() => { if (!dead) fn(); }, ms));

    // ---------- Hintergrund (Gasse) ----------
    function roofPath(c, x0, x1, y, h) {
      const w = x1 - x0;
      c.beginPath();
      c.moveTo(x0 - w * 0.08, y - h * 0.15);
      c.quadraticCurveTo(x0 + w * 0.05, y + h * 0.1, x0 + w * 0.12, y + h * 0.1);
      c.lineTo(x1 - w * 0.12, y + h * 0.1);
      c.quadraticCurveTo(x1 - w * 0.05, y + h * 0.1, x1 + w * 0.08, y - h * 0.15);
      c.lineTo(x1 - w * 0.06, y - h * 0.05);
      c.lineTo(x1 - w * 0.16, y - h);
      c.lineTo(x0 + w * 0.16, y - h);
      c.lineTo(x0 + w * 0.06, y - h * 0.05);
      c.closePath();
    }
    function buildBG() {
      bg.width = W * DPR; bg.height = H * DPR; bgc.setTransform(DPR, 0, 0, DPR, 0, 0);
      const c = bgc;
      // Himmel
      const sky = c.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#05040f'); sky.addColorStop(0.35, '#140a24'); sky.addColorStop(0.62, '#3a1024'); sky.addColorStop(0.8, '#2a0c14'); sky.addColorStop(1, '#12060a');
      c.fillStyle = sky; c.fillRect(0, 0, W, H);
      seed = 11;
      c.fillStyle = '#fff';
      for (let i = 0; i < 90; i++) { c.globalAlpha = 0.2 + srnd() * 0.6; c.beginPath(); c.arc(srnd() * W, srnd() * H * 0.4, 0.5 + srnd() * 1.1, 0, TAU); c.fill(); }
      c.globalAlpha = 1;
      // Stadt-Glow am Horizont
      const hz = c.createRadialGradient(W * 0.5, H * 0.62, 0, W * 0.5, H * 0.62, W * 0.7);
      hz.addColorStop(0, 'rgba(255,110,60,.28)'); hz.addColorStop(1, 'rgba(255,110,60,0)');
      c.fillStyle = hz; c.fillRect(0, 0, W, H);
      // ferne Silhouette (Daecher, Pagode)
      c.fillStyle = '#1c0c1e';
      seed = 3;
      for (let x = -40 * S; x < W + 60 * S;) {
        const w = (70 + srnd() * 90) * S, y = H * (0.5 + srnd() * 0.06), h = (16 + srnd() * 10) * S;
        roofPath(c, x, x + w, y, h); c.fill(); c.fillRect(x + w * 0.1, y, w * 0.8, H * 0.4);
        x += w * 0.92;
      }
      const px = W * 0.66, py = H * 0.5;
      for (let k = 0; k < 5; k++) { const w = (90 - k * 14) * S, y = py - k * 34 * S; roofPath(c, px - w / 2, px + w / 2, y, 14 * S); c.fill(); c.fillRect(px - w * 0.32, y, w * 0.64, 34 * S); }
      c.fillRect(px - 2 * S, py - 5 * 34 * S - 26 * S, 4 * S, 30 * S);
      c.fillStyle = 'rgba(255,170,90,.55)';
      for (let k = 0; k < 5; k++) c.fillRect(px - 4 * S, py - k * 34 * S + 12 * S, 8 * S, 10 * S);
      // Ladenhaeuser (vordere Reihe)
      groundY = H * 0.8;
      seed = 21;
      for (let x = -30 * S; x < W + 40 * S;) {
        const w = (190 + srnd() * 110) * S, h = H * (0.24 + srnd() * 0.12), top = groundY - h;
        const wall = c.createLinearGradient(0, top, 0, groundY);
        wall.addColorStop(0, '#2a141c'); wall.addColorStop(1, '#170a10');
        c.fillStyle = wall; c.fillRect(x, top, w, h);
        // Obergeschoss: Fenster mit Gitter
        const nwin = Math.max(2, Math.round(w / (70 * S)));
        for (let k = 0; k < nwin; k++) {
          const ww = w / nwin * 0.56, wx = x + (k + 0.22) * w / nwin, wy = top + h * 0.14, wh = h * 0.24;
          const lit = srnd() < 0.8;
          c.fillStyle = lit ? (srnd() < 0.5 ? '#ffb45a' : '#ff8a44') : '#2a1a20';
          c.globalAlpha = lit ? 0.8 : 1; c.fillRect(wx, wy, ww, wh); c.globalAlpha = 1;
          c.strokeStyle = '#3a1408'; c.lineWidth = 2 * S;
          c.beginPath(); for (let j = 1; j < 3; j++) { c.moveTo(wx + ww * j / 3, wy); c.lineTo(wx + ww * j / 3, wy + wh); } c.moveTo(wx, wy + wh / 2); c.lineTo(wx + ww, wy + wh / 2); c.stroke();
          c.strokeRect(wx, wy, ww, wh);
          if (lit) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.35; c.drawImage(GLOW, wx + ww / 2 - ww, wy + wh / 2 - ww, ww * 2, ww * 2); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
        }
        // Balkon-Brett + kleines Vordach
        c.fillStyle = '#120608'; c.fillRect(x, top + h * 0.44, w, 5 * S);
        c.fillStyle = '#1a1a28'; roofPath(c, x + 4 * S, x + w - 4 * S, top + h * 0.56, 12 * S); c.fill();
        // Laden unten: warmes Licht
        const shop = c.createLinearGradient(0, top + h * 0.6, 0, groundY);
        shop.addColorStop(0, 'rgba(255,150,70,.32)'); shop.addColorStop(1, 'rgba(255,110,50,.1)');
        c.fillStyle = shop; c.fillRect(x + w * 0.12, top + h * 0.62, w * 0.76, groundY - top - h * 0.62);
        c.fillStyle = 'rgba(30,10,12,.65)';
        for (let k = 0; k < 4; k++) c.fillRect(x + w * (0.12 + k * 0.19), top + h * 0.62, 3 * S, groundY - top - h * 0.62);
        // senkrechtes Schild
        if (srnd() < 0.75) {
          const sx = x + w * (0.06 + srnd() * 0.04), sy = top + h * 0.05, sh = h * 0.42, sw = 22 * S;
          c.fillStyle = srnd() < 0.6 ? '#9a1414' : '#1a2a4a'; c.fillRect(sx, sy, sw, sh);
          c.strokeStyle = '#e8b64a'; c.lineWidth = 1.6 * S; c.strokeRect(sx + 2 * S, sy + 2 * S, sw - 4 * S, sh - 4 * S);
          c.fillStyle = '#e8b64a'; for (let k = 0; k < 3; k++) { const yy = sy + sh * (0.2 + k * 0.28); c.fillRect(sx + sw * 0.3, yy, sw * 0.4, 2 * S); c.fillRect(sx + sw * 0.48, yy - 6 * S, 2 * S, 12 * S); }
        }
        // Dach
        c.fillStyle = '#16141f'; roofPath(c, x, x + w, top, 30 * S); c.fill();
        c.strokeStyle = 'rgba(232,182,74,.55)'; c.lineWidth = 2 * S; c.beginPath(); c.moveTo(x - w * 0.08, top - 30 * S * 0.15); c.quadraticCurveTo(x + w * 0.05, top + 3 * S, x + w * 0.12, top + 3 * S); c.lineTo(x + w * 0.88, top + 3 * S); c.quadraticCurveTo(x + w * 0.95, top + 3 * S, x + w * 1.08, top - 30 * S * 0.15); c.stroke();
        x += w + (6 + srnd() * 10) * S;
      }
      // Strasse
      const st = c.createLinearGradient(0, groundY, 0, H);
      st.addColorStop(0, '#3a1a1a'); st.addColorStop(1, '#0e0608');
      c.fillStyle = st; c.fillRect(0, groundY, W, H - groundY);
      c.strokeStyle = 'rgba(90,50,50,.45)'; c.lineWidth = 1;
      for (let i = 0; i < 7; i++) { const y = groundY + (H - groundY) * (i / 7) ** 1.4; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      // nasse Spiegelungen
      c.globalCompositeOperation = 'lighter';
      seed = 5;
      for (let i = 0; i < 26; i++) { const x = srnd() * W, w = (6 + srnd() * 18) * S; const gr = c.createLinearGradient(0, groundY, 0, H); gr.addColorStop(0, 'rgba(255,140,70,.22)'); gr.addColorStop(1, 'rgba(255,140,70,0)'); c.fillStyle = gr; c.fillRect(x, groundY, w, (H - groundY) * (0.4 + srnd() * 0.5)); }
      c.globalCompositeOperation = 'source-over';
      buildFG();
    }
    // Zuschauer-Silhouetten (vorne, verdecken die Stangen-Enden)
    function buildFG() {
      fg.width = fgF.width = W * DPR; fg.height = fgF.height = H * DPR; fgc.setTransform(DPR, 0, 0, DPR, 0, 0); fgFc.setTransform(DPR, 0, 0, DPR, 0, 0);
      seed = 41;
      const base = H * 0.965;
      for (let pass = 0; pass < 2; pass++) {
        for (let x = -20 * S; x < W + 20 * S; x += (22 + srnd() * 26) * S) {
          const s = (pass ? 1.15 : 0.9) * (0.85 + srnd() * 0.35) * S, hy = base - (pass ? 54 : 70) * s - srnd() * 10 * S;
          const c = pass ? fgFc : fgc; // vordere Reihe liegt vor der Trommel
          c.fillStyle = pass ? '#07030a' : '#12080e';
          c.beginPath(); c.ellipse(x, hy, 11 * s, 13 * s, 0, 0, TAU); c.fill();
          c.beginPath(); c.moveTo(x - 30 * s, H); c.quadraticCurveTo(x - 28 * s, hy + 18 * s, x, hy + 14 * s); c.quadraticCurveTo(x + 28 * s, hy + 18 * s, x + 30 * s, H); c.fill();
          if (srnd() < 0.12) { c.beginPath(); c.ellipse(x + 4 * s, hy - 26 * s, 8 * s, 9 * s, 0, 0, TAU); c.fill(); }
          c.strokeStyle = pass ? 'rgba(255,140,70,.22)' : 'rgba(255,140,70,.14)'; c.lineWidth = 1.4 * S;
          c.beginPath(); c.ellipse(x, hy, 11 * s, 13 * s, 0, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
        }
      }
    }

    // ---------- Laternenketten (Pendel) ----------
    let strings = [];
    function buildStrings() {
      strings = [
        { y: H * 0.08, sag: H * 0.07, n: 9, s: 0.75 },
        { y: H * 0.2, sag: H * 0.06, n: 7, s: 1 },
        { y: H * 0.03, sag: H * 0.05, n: 12, s: 0.55 }
      ].map(o => ({ ...o, lan: [...Array(o.n)].map((_, i) => ({ u: (i + 0.5) / o.n, a: rand(-0.05, 0.05), v: 0 })) }));
    }
    const strY = (st, u) => st.y + st.sag * 4 * u * (1 - u);
    function drawLantern(x, y, s, a, t) {
      g.save(); g.translate(x, y); g.rotate(a);
      const L = 22 * s * S, r = 17 * s * S;
      g.strokeStyle = '#2a0a06'; g.lineWidth = 1.5 * S; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, L - r); g.stroke();
      const cy = L;
      g.fillStyle = '#e8b64a'; g.fillRect(-r * 0.45, cy - r * 1.08, r * 0.9, r * 0.22); g.fillRect(-r * 0.45, cy + r * 0.88, r * 0.9, r * 0.22);
      const gr = g.createRadialGradient(-r * 0.2, cy - r * 0.2, r * 0.1, 0, cy, r * 1.1);
      gr.addColorStop(0, '#ffe2a0'); gr.addColorStop(0.45, '#ff5a30'); gr.addColorStop(1, '#9a0e0e');
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, cy, r * 1.05, r * 0.95, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(120,10,10,.6)'; g.lineWidth = 1.2 * S;
      g.beginPath(); g.ellipse(0, cy, r * 0.5, r * 0.93, 0, 0, TAU); g.moveTo(0, cy - r * 0.95); g.lineTo(0, cy + r * 0.95); g.stroke();
      g.strokeStyle = '#f0c24a'; g.lineWidth = 1.4 * S; g.beginPath();
      for (let k = -1; k <= 1; k++) { g.moveTo(k * r * 0.2, cy + r * 1.1); g.lineTo(k * r * 0.25 + Math.sin(t * 2 + k) * r * 0.08, cy + r * 1.9); }
      g.stroke();
      g.restore();
      g.globalCompositeOperation = 'lighter';
      const gx = x + Math.sin(a) * -22 * s * S * -1, gy = y + Math.cos(a) * 22 * s * S, gs = 64 * s * S * (0.95 + 0.05 * Math.sin(t * 3 + x));
      g.globalAlpha = 0.8; g.drawImage(GLOW, gx - gs, gy - gs, gs * 2, gs * 2); g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }

    // ---------- Drache ----------
    // Bewegung (Nutzer 2026-12-11): keine Loopings - der Kopf hat einen festen
    // Wenderadius und kreist nie um die Perle (liegt sie zu nah hinter ihm, fliegt
    // er erst weiter und wendet dann im weiten Bogen). Der Koerper folgt exakt der
    // Kopfbahn (64 feine Stuetzpunkte, wie die Taenzer, die dem Vordermann folgen).
    const N = 64;
    let segs = [], head = null, pearl = null, trail = [], side = 1;
    const mouse = { x: 0, y: 0, active: false, last: 0 };
    const R = () => 20 * S; // 20 % duenner (Nutzer 2026-12-11)
    const BODY = () => 640 * S;
    const taper = u => (u < 0.05 ? 0.9 + u * 2 : u > 0.6 ? Math.max(0.3, 1 - (u - 0.6) / 0.4 * 0.7) : 1);
    const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
    function initDragon() {
      head = { x: W * 0.55, y: H * 0.66, ang: 0 };
      trail = []; for (let d = 0; d <= BODY() + 40 * S; d += 4 * S) trail.push({ x: head.x - d, y: head.y });
      segs = [...Array(N)].map(() => ({ x: head.x, y: head.y, px: head.x, py: head.y, vx: 0, vy: 0 }));
      pearl = { x: W * 0.7, y: H * 0.62 };
      sampleBody();
    }
    function sampleBody() {
      const sp = BODY() / (N - 1); let j = 0, acc = 0;
      for (let i = 0; i < N; i++) {
        const want = i * sp;
        while (j < trail.length - 2) { const l = Math.hypot(trail[j + 1].x - trail[j].x, trail[j + 1].y - trail[j].y); if (acc + l >= want) break; acc += l; j++; }
        const a = trail[j], b = trail[j + 1] || a, l = Math.hypot(b.x - a.x, b.y - a.y) || 1, k = Math.min(1, Math.max(0, (want - acc) / l));
        const sg = segs[i]; sg.px = sg.x; sg.py = sg.y; sg.x = lerp(a.x, b.x, k); sg.y = lerp(a.y, b.y, k); sg.vx = sg.x - sg.px; sg.vy = sg.y - sg.py;
      }
    }

    let egg = null; // { t0 } waehrend des Easter Eggs
    // Aus dem Bild: kurze Pause, bevor er wieder hereinkommt (Nutzer 2026-12-11)
    let away = null; // { at, fromRight }
    // Leerlauf wie in der App (Animationen "nur bei Benutzung", 5 s ohne Maus):
    // erst fliegt der Drache aus dem Bild, dann haelt alles an; Maus zurueck -> er kommt wieder.
    let fxMode = 'live'; // live | leaving | asleep
    let waveBoost = 0, jaw = 0.2;
    // Flugbereich (Nutzer 2026-12-11): nie hoeher als die Fassaden, nie unten aus
    // dem Bild; Neigung hoechstens ~25 Grad, Wenden nur ausserhalb links/rechts.
    const yTop = () => H * 0.585, yBot = () => H * 0.8;
    function respawn(fromRight) {
      const y = Math.min(yBot() - 20 * S, Math.max(yTop() + 20 * S, pearl.y));
      head.x = fromRight ? W + 40 * S : -40 * S; head.y = y; head.ang = fromRight ? Math.PI : 0;
      trail = []; for (let d = 0; d <= BODY() + 40 * S; d += 4 * S) trail.push({ x: head.x + (fromRight ? d : -d), y });
      segs.forEach(sg => { sg.x = sg.px = head.x; sg.y = sg.py = y; });
      sampleBody(); sampleBody();
    }
    function updateDragon(dt, t) {
      const rear = egg && egg.phase === 'rear';
      const band = { x0: W * 0.08, x1: W * 0.92, y0: yTop() + 25 * S, y1: yBot() - 25 * S };
      let tx, ty;
      if (rear) { tx = egg.rx; ty = yTop(); }
      else if (fxMode === 'leaving') { tx = Math.cos(head.ang) >= 0 ? W + 900 * S : -900 * S; ty = (band.y0 + band.y1) / 2; }
      else if (mouse.active && performance.now() - mouse.last < 6000) { tx = Math.min(band.x1, Math.max(band.x0, mouse.x)); ty = Math.min(band.y1, Math.max(band.y0, mouse.y)); }
      else { tx = W * (0.5 + 0.36 * Math.sin(t * 0.13)); ty = (band.y0 + band.y1) / 2 + (band.y1 - band.y0) * 0.45 * Math.sin(t * 0.31 + 1); }
      const pk = rear ? 0.06 : 0.035;
      pearl.x += (tx - pearl.x) * pk * dt; pearl.y += (ty - pearl.y) * pk * dt;
      if (away) { // draussen warten
        if (fxMode === 'leaving') { away.at = Infinity; return; }
        if (t >= away.at && fxMode === 'live') { respawn(away.fromRight); away = null; } else return;
      }
      const speed = (rear ? 6 : fxMode === 'leaving' ? 5.5 : 4) * S, turn = rear ? 0.04 : 0.02, TILT = rear ? 0.7 : 0.42;
      const dirR = Math.cos(head.ang) >= 0; // fliegt nach rechts?
      const base = dirR ? 0 : Math.PI;
      // gewuenschte Neigung zur Perle (Perle hinter ihm: nur Hoehe angleichen, weiterfliegen)
      const dx = pearl.x - head.x, dy = pearl.y - head.y, ahead = dirR ? dx > 0 : dx < 0;
      let tilt = Math.atan2(dy, Math.max(Math.abs(dx), 160 * S)) * (ahead ? 1 : 0.6);
      tilt = Math.max(-TILT, Math.min(TILT, tilt));
      // Rand des Bandes: Neigung Richtung Mitte erzwingen
      if (!rear) { if (head.y < yTop() + 30 * S) tilt = Math.max(tilt, 0.15); if (head.y > yBot() - 30 * S) tilt = Math.min(tilt, -0.15); }
      const want = dirR ? tilt : Math.PI - tilt;
      head.ang += Math.max(-turn, Math.min(turn, wrapA(want - head.ang))) * dt;
      head.x += Math.cos(head.ang) * speed * dt; head.y += Math.sin(head.ang) * speed * dt;
      head.y = Math.min(yBot() - 21 * S, Math.max(yTop() + 21 * S, head.y)); // Platz fuer das Wippen
      trail.unshift({ x: head.x, y: head.y });
      let acc = 0; for (let i = 1; i < trail.length; i++) { acc += Math.hypot(trail[i].x - trail[i - 1].x, trail[i].y - trail[i - 1].y); if (acc > BODY() + 60 * S) { trail.length = i + 1; break; } }
      sampleBody();
      // ganz draussen (Kopf bis Schwanz) und die Perle liegt hinter ihm -> kommt umgedreht zurueck
      const tail = segs[N - 1];
      const outR = dirR && tail.x > W + 30 * S, outL = !dirR && tail.x < -30 * S;
      if (!rear && fxMode === 'leaving' && (outR || outL)) { away = { at: Infinity, fromRight: outR }; return; }
      if (!rear && outR && pearl.x < head.x) away = { at: t + 1.2 + Math.random() * 1.6, fromRight: true };
      if (!rear && outL && pearl.x > head.x) away = { at: t + 1.2 + Math.random() * 1.6, fromRight: false };
      side = dirR ? 1 : -1;
      waveBoost *= Math.pow(0.97, dt);
      jaw += ((egg && egg.phase === 'roar' ? 0.75 : 0.16 + 0.1 * Math.sin(t * 2.2)) - jaw) * 0.12 * dt;
    }
    function renderPts(t) {
      const A = (21 + waveBoost * 9) * S;
      return segs.map((s, i) => { const u = i / (N - 1); return { x: s.x, y: s.y + A * Math.sin(t * 2.2 - u * 7.5) * (u < 0.04 ? 0.75 : 1), r: R() * taper(u) }; });
    }
    function drawPoles(P) {
      g.lineCap = 'round';
      const Nm = normals(P, side), r0 = R(); let k = 0;
      arcWalk(P, Nm, r0 * 2.6, r0 * 1.6, p => {
        const gr = g.createLinearGradient(p.x - 3 * S, 0, p.x + 3 * S, 0); gr.addColorStop(0, '#3a2410'); gr.addColorStop(0.5, '#8a6034'); gr.addColorStop(1, '#2a1a0c');
        g.strokeStyle = gr; g.lineWidth = 5 * S; g.beginPath(); g.moveTo(p.x, p.y + p.r * 0.4); g.lineTo(p.x + (k++ % 2 ? 6 : -6) * S, H); g.stroke();
      }, 0, 0.93);
      g.strokeStyle = '#6a4a24'; g.lineWidth = 4 * S; g.beginPath(); g.moveTo(pearl.x, pearl.y + 14 * S); g.lineTo(pearl.x - 10 * S, H); g.stroke();
    }
    function drawPearl(t) {
      const r = 13 * S;
      g.globalCompositeOperation = 'lighter';
      const gs = r * (6 + Math.sin(t * 3) * 0.6);
      g.drawImage(GOLDGLOW, pearl.x - gs, pearl.y - gs, gs * 2, gs * 2);
      g.globalCompositeOperation = 'source-over';
      const gr = g.createRadialGradient(pearl.x - r * 0.35, pearl.y - r * 0.35, r * 0.1, pearl.x, pearl.y, r);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, '#ffe7a0'); gr.addColorStop(1, '#e0901a');
      g.fillStyle = gr; g.beginPath(); g.arc(pearl.x, pearl.y, r, 0, TAU); g.fill();
      // Flammenkranz
      g.strokeStyle = 'rgba(255,170,60,.85)'; g.lineWidth = 2.2 * S; g.lineCap = 'round';
      for (let k = 0; k < 6; k++) {
        const a = t * 1.6 + k / 6 * TAU;
        g.beginPath(); g.arc(pearl.x, pearl.y, r * 1.45, a, a + 0.6); g.stroke();
      }
    }

    // ---------- Partikel: Funken, Rauch, Papierfetzen, Feuerwerk ----------
    const blooms = [];
    const sparks = [], smokes = [], papers = [], shells = [], rings = [];
    function puff(x, y, n = 1, big = 1) { for (let i = 0; i < n; i++) smokes.push({ x: x + rand(-8, 8) * S, y: y + rand(-6, 6) * S, r: rand(14, 26) * S * big, vr: rand(0.25, 0.5) * S, vx: rand(0.1, 0.5) * S, vy: rand(-0.5, -0.15) * S, a: 0.9 }); }
    function spray(x, y, n, col, sp = 3, g0 = 0.06, life = 0.03) {
      for (let i = 0; i < n; i++) { const a = rand(0, TAU), v = rand(0.4, 1) * sp * S; sparks.push({ x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, decay: rand(0.6, 1.4) * life, col: col || (Math.random() < 0.6 ? '#ffd46a' : '#fff2c0'), g: g0 * S, drag: 0.96, glit: Math.random() < 0.3 }); }
    }
    function paper(x, y, n) { for (let i = 0; i < n; i++) papers.push({ x, y, vx: rand(-1.6, 1.6) * S, vy: rand(-3, -0.5) * S, rot: rand(0, TAU), vr: rand(-0.2, 0.2), w: rand(4, 8) * S, h: rand(3, 5) * S, life: 1 }); }
    // Feuerwerk: bunte Palette, mehrere Effekt-Arten, Farbwechsel im Verglimmen
    const FWC = ['#ff3a3a', '#ffd46a', '#5affa0', '#4ab4ff', '#c07aff', '#ff6ad0', '#5affff', '#ff9a2a', '#ffffff', '#b4ff4a'];
    const pickC = () => FWC[Math.floor(Math.random() * FWC.length)];
    const KINDS = ['peony', 'peony', 'chrys', 'ring', 'double', 'willow', 'crackle', 'palm'];
    function launch(x, kind) {
      const tx = x ?? rand(0.1, 0.9) * W, ty = rand(0.06, 0.32) * H, y0 = H * 0.8;
      let c1 = pickC(), c2 = pickC(); while (c2 === c1) c2 = pickC();
      shells.push({ x: tx + rand(-40, 40) * S, y: y0, tx, vy: -Math.sqrt(2 * 0.13 * S * (y0 - ty)), c1, c2, kind: kind || KINDS[Math.floor(Math.random() * KINDS.length)], trail: [] });
    }
    function spark(s, a, v, o) {
      sparks.push(Object.assign({ fw: true, x: s.x, y: s.y, px: s.x, py: s.y, vx: Math.cos(a) * v * 1.35, vy: Math.sin(a) * v * 1.35, life: 1, decay: rand(0.011, 0.018), col: s.c1, g: 0.05 * S, drag: 0.965, glit: false }, o));
    }
    function burst(s) {
      const k = s.kind;
      if (k === 'ring' || k === 'double') {
        const tilt = rand(0.35, 0.75);
        for (let i = 0; i < 70; i++) spark(s, i / 70 * TAU, 3.5 * S, { vyMul: tilt, col: s.c1, col2: s.c2 });
        if (k === 'double') for (let i = 0; i < 50; i++) spark(s, i / 50 * TAU, 2.1 * S, { vyMul: tilt, col: s.c2 });
      } else if (k === 'willow') {
        for (let i = 0; i < 110; i++) spark(s, rand(0, TAU), rand(1.6, 4) * S, { col: Math.random() < 0.85 ? '#ffd46a' : '#fff4c8', decay: rand(0.005, 0.008), g: 0.035 * S, drag: 0.975, glit: true });
      } else if (k === 'palm') {
        for (let j = 0; j < 7; j++) { const a = -Math.PI / 2 + (j - 3) * 0.45; for (let i = 0; i < 14; i++) spark(s, a + rand(-0.06, 0.06), (1.5 + i * 0.22) * S, { col: s.c1, col2: '#ffd46a', decay: rand(0.008, 0.012), g: 0.045 * S }); }
      } else if (k === 'crackle') {
        for (let i = 0; i < 90; i++) spark(s, rand(0, TAU), rand(1, 3.6) * S, { col: '#fff4c8', col2: s.c1, glit: true, decay: rand(0.012, 0.02) });
      } else if (k === 'chrys') {
        for (let i = 0; i < 90; i++) spark(s, i / 90 * TAU + rand(0, 0.05), rand(2.6, 4) * S, { col: s.c1, col2: s.c2 });
        for (let i = 0; i < 30; i++) spark(s, rand(0, TAU), rand(0.5, 1.4) * S, { col: '#ffffff', decay: rand(0.02, 0.03) });
      } else {
        for (let i = 0; i < 90; i++) spark(s, i / 90 * TAU + rand(0, 0.05), rand(1, 4) * S, { col: Math.random() < 0.8 ? s.c1 : s.c2 });
      }
      sparks.forEach(p => { if (p.vyMul) { p.vy *= p.vyMul; p.vyMul = 0; } });
      blooms.push({ x: s.x, y: s.y, r: 50 * S, a: 1 });
      flash(0.5);
    }
    function flash(o) { if (!flashEl) return; flashEl.style.opacity = o; clearTimeout(flash.t); flash.t = setTimeout(() => { flashEl.style.opacity = 0; }, 140); }

    // Boellerketten an den Fassaden
    let crackers = [];
    function buildCrackers() {
      crackers = [0.03, 0.97].map(fx => ({ x: W * fx, y0: H * 0.3, n: 18, popped: 0, active: false, next: 0, fade: 1 }));
      crackers[0].next = performance.now() + 4000; crackers[1].next = performance.now() + 11000;
    }
    function drawCrackers(now, dt) {
      crackers.forEach(c => {
        if (fxMode !== 'live' && c.active) { c.active = false; c.fade = 0; c.next = now + rand(2000, 5000); }
        if (!c.active && now > c.next && c.fade >= 1 && fxMode === 'live') { c.active = true; c.popped = 0; c.acc = 0; }
        if (c.active) {
          c.acc += dt * 0.32;
          while (c.acc >= 1 && c.popped < c.n) {
            c.acc -= 1; const i = c.n - 1 - c.popped, y = c.y0 + i * 9.5 * S + 18 * S, x = c.x + (i % 2 ? 5 : -5) * S;
            spray(x, y, 9, null, 3.2, 0.08, 0.05); puff(x, y, 1, 0.8); paper(x, y, 2); c.popped++;
            if (Math.random() < 0.5) flash(0.18);
          }
          if (c.popped >= c.n) { c.active = false; c.fade = 0; c.next = now + rand(9000, 15000); }
        }
        if (c.fade < 1) { c.fade = Math.min(1, c.fade + 0.004 * dt); if (c.fade >= 1) c.popped = 0; }
        // Schnur + Knoten oben
        g.strokeStyle = '#3a1a06'; g.lineWidth = 2 * S; g.beginPath(); g.moveTo(c.x, c.y0 - 20 * S); g.lineTo(c.x, c.y0 + (c.n * 9.5 + 18) * S); g.stroke();
        g.fillStyle = '#d8262a'; g.save(); g.translate(c.x, c.y0 - 10 * S); g.rotate(Math.PI / 4); g.fillRect(-8 * S, -8 * S, 16 * S, 16 * S); g.strokeStyle = '#e8b64a'; g.lineWidth = 1.5 * S; g.strokeRect(-6 * S, -6 * S, 12 * S, 12 * S); g.restore();
        const shown = c.active ? c.n - c.popped : (c.fade < 1 ? c.n : c.n);
        g.globalAlpha = c.fade < 1 ? c.fade : 1;
        for (let i = 0; i < shown; i++) {
          const y = c.y0 + i * 9.5 * S + 18 * S, x = c.x + (i % 2 ? 5 : -5) * S;
          g.save(); g.translate(x, y); g.rotate(i % 2 ? -0.5 : 0.5);
          g.fillStyle = '#a8120e'; g.fillRect(-3 * S, -8 * S, 6 * S, 16 * S); g.fillStyle = '#ff4a36'; g.fillRect(-1.6 * S, -8 * S, 2.2 * S, 16 * S); g.fillStyle = '#e8b64a'; g.fillRect(-3 * S, -8 * S, 6 * S, 2 * S); g.fillRect(-3 * S, 6 * S, 6 * S, 2 * S);
          g.restore();
        }
        g.globalAlpha = 1;
        if (c.active && c.popped < c.n) { // Funke an der Lunte
          const i = c.n - 1 - c.popped, y = c.y0 + i * 9.5 * S + 26 * S;
          g.globalCompositeOperation = 'lighter'; const gs = 26 * S; g.drawImage(GOLDGLOW, c.x - gs, y - gs, gs * 2, gs * 2); g.globalCompositeOperation = 'source-over';
        }
      });
    }

    // Trommel (Easter Egg)
    const drum = { hits: 0, last: 0, pulse: 0 };
    const drumPos = () => ({ x: W * 0.07, y: H * 0.875, r: 44 * S });
    function drawDrum(t, c) {
      const d = drumPos(), r = d.r * (1 + drum.pulse * 0.06);
      c.save(); c.translate(d.x, d.y);
      // Staender
      c.strokeStyle = '#2a1208'; c.lineWidth = 5 * S; c.beginPath(); c.moveTo(-r * 0.8, r * 1.3); c.lineTo(-r * 0.5, 0); c.moveTo(r * 0.8, r * 1.3); c.lineTo(r * 0.5, 0); c.stroke();
      // Korpus
      const gr = c.createLinearGradient(-r, 0, r, 0); gr.addColorStop(0, '#6a0a0a'); gr.addColorStop(0.45, '#d0261e'); gr.addColorStop(1, '#5a0808');
      c.fillStyle = gr; c.beginPath(); c.moveTo(-r, -r * 0.2); c.bezierCurveTo(-r * 1.12, r * 0.2, -r * 1.12, r * 0.6, -r, r * 0.9); c.lineTo(r, r * 0.9); c.bezierCurveTo(r * 1.12, r * 0.6, r * 1.12, r * 0.2, r, -r * 0.2); c.closePath(); c.fill();
      c.fillStyle = '#f0c24a'; for (let k = 0; k < 9; k++) { const x = -r * 0.9 + k * r * 0.225; c.beginPath(); c.arc(x, -r * 0.08, 2.2 * S, 0, TAU); c.arc(x, r * 0.8, 2.2 * S, 0, TAU); c.fill(); }
      // Fell
      c.fillStyle = '#efe0c4'; c.strokeStyle = '#3a1a06'; c.lineWidth = 2 * S; c.beginPath(); c.ellipse(0, -r * 0.2, r, r * 0.32, 0, 0, TAU); c.fill(); c.stroke();
      c.strokeStyle = 'rgba(200,40,30,.6)'; c.lineWidth = 2 * S; c.beginPath(); c.ellipse(0, -r * 0.2, r * 0.5, r * 0.16, 0, 0, TAU); c.stroke();
      if (drum.pulse > 0.02) { c.strokeStyle = `rgba(255,230,170,${drum.pulse})`; c.lineWidth = 2.5 * S; c.beginPath(); c.ellipse(0, -r * 0.2, r * (1.1 + (1 - drum.pulse) * 0.8), r * 0.32 * (1.1 + (1 - drum.pulse) * 0.8), 0, 0, TAU); c.stroke(); }
      // Schlegel
      const k = drum.pulse * 0.5;
      c.strokeStyle = '#8a5a2a'; c.lineWidth = 4 * S; c.lineCap = 'round';
      c.beginPath(); c.moveTo(r * 0.9, -r * 1.2 + k * r); c.lineTo(r * 0.25, -r * 0.35); c.stroke();
      c.fillStyle = '#d8262a'; c.beginPath(); c.arc(r * 0.25, -r * 0.35, 5 * S, 0, TAU); c.fill();
      c.restore();
    }

    // ---------- Easter Egg ----------
    function startEgg(now) {
      egg = { t0: now, phase: 'rear', rx: Math.min(W * 0.85, Math.max(W * 0.15, head.x)) };
      waveBoost = 1.2;
    }
    function updateEgg(now) {
      if (!egg) return;
      const e = now - egg.t0;
      if (egg.phase === 'rear' && (e > 1600 || head.y <= yTop() + 4 * S)) {
        egg.phase = 'roar'; egg.t1 = now;
        rings.push({ x: head.x, y: head.y, r: 10 * S, a: 1 }); rings.push({ x: head.x, y: head.y, r: 0, a: 0.7, slow: true });
        flash(0.9);
        strings.forEach(st => st.lan.forEach(l => { l.v += rand(-0.08, 0.08); }));
        // 3 Wellen: Faecher, Doppelschuesse, Finale
        for (let i = 0; i < 12; i++) later(() => launch(W * (0.08 + i / 11 * 0.84)), i * 140 + rand(0, 60));
        for (let i = 0; i < 6; i++) later(() => { launch(W * rand(0.1, 0.45)); launch(W * rand(0.55, 0.9)); }, 2000 + i * 300);
        for (let i = 0; i < 22; i++) later(() => launch(W * rand(0.06, 0.94), i > 16 ? 'willow' : null), 4200 + i * 75);
        crackers.forEach(c => { if (!c.active) { c.fade = 1; c.next = 0; } });
      }
      if (egg.phase === 'roar' && now - egg.t1 > 1300) { egg.phase = 'rain'; egg.t2 = now; }
      if (egg.phase === 'rain') {
        if (now - egg.t2 < 5200) for (let i = 0; i < 4; i++) sparks.push({ x: rand(0, W), y: rand(-20, H * 0.25), px: 0, py: 0, vx: rand(-0.3, 0.3) * S, vy: rand(0.5, 1.4) * S, life: 1, decay: rand(0.004, 0.008), col: Math.random() < 0.5 ? '#ffd46a' : pickC(), g: 0.006 * S, drag: 0.995, glit: true, rain: true });
        if (now - egg.t2 > 6500) egg = null;
      }
    }

    function drawString(st, P, dt, t) {
      g.strokeStyle = 'rgba(40,10,6,.9)'; g.lineWidth = 1.6 * S; g.beginPath();
      for (let u = 0; u <= 1.001; u += 0.05) { const x = -40 * S + u * (W + 80 * S), y = strY(st, u); u ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      st.lan.forEach(l => {
        const x = -40 * S + l.u * (W + 80 * S), y = strY(st, l.u);
        // Pendel + Anstoss durch den Drachen
        let push = 0;
        for (let i = 0; i < N; i += 6) { const s = segs[i], d = Math.hypot(s.x - x, P[i].y - (y + 30 * S)); if (d < 110 * S) push += s.vx * (1 - d / (110 * S)) * 0.0025 / S; }
        // v6.29.0: beim Einschlafen (ws -> 0) staerker gedaempft - die Laternen kommen haengend zur Ruhe
        l.v += (-0.0035 * l.a + push * st.s) * dt + Math.sin(t * 0.7 + l.u * 9) * 0.00005 * ws; l.v *= Math.pow(0.985 - 0.06 * (1 - ws), dt); l.a += l.v * dt;
        l.a = Math.max(-0.9, Math.min(0.9, l.a));
        drawLantern(x, y, st.s, l.a, t);
      });
    }
    function drawSmoke(dt) {
      for (let i = smokes.length - 1; i >= 0; i--) {
        const s = smokes[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.r += s.vr * dt; s.a -= 0.0035 * dt;
        if (fxMode !== 'live') s.a -= 0.02 * dt;
        if (s.a <= 0) { smokes.splice(i, 1); continue; }
        g.globalAlpha = s.a; g.drawImage(SMOKE, s.x - s.r, s.y - s.r, s.r * 2, s.r * 2);
      }
      g.globalAlpha = 1;
    }
    function drawParticles(dt) {
      const ovOn = shells.length || blooms.length || sparks.some(p => p.fw || p.rain);
      if (ovOn || ov.dataset.dirty) { og.setTransform(DPR, 0, 0, DPR, 0, 0); og.clearRect(0, 0, W, H); ov.dataset.dirty = ovOn ? '1' : ''; }
      ov.style.display = ovOn ? '' : 'none';
      og.globalCompositeOperation = 'lighter'; og.lineCap = 'round';
      // Raketen (Overlay)
      g.globalCompositeOperation = 'lighter';
      for (let i = shells.length - 1; i >= 0; i--) {
        const s = shells[i]; s.trail.push([s.x, s.y]); if (s.trail.length > 12) s.trail.shift();
        s.y += s.vy * dt; s.vy += 0.13 * S * dt; s.x += (s.tx - s.x) * 0.02 * dt;
        og.strokeStyle = 'rgba(255,200,140,.55)'; og.lineWidth = 2 * S; og.beginPath(); s.trail.forEach(([x, y], k) => (k ? og.lineTo(x, y) : og.moveTo(x, y))); og.stroke();
        if (s.vy >= -0.4 * S) { burst(s); shells.splice(i, 1); }
      }
      g.lineCap = 'round';
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i]; p.px = p.x; p.py = p.y;
        p.vx *= Math.pow(p.drag, dt); p.vy = p.vy * Math.pow(p.drag, dt) + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= (p.decay + (fxMode !== 'live' ? 0.03 : 0)) * dt;
        if (p.life <= 0 || p.y > H + 20) { sparks.splice(i, 1); continue; }
        const a = p.glit ? (Math.random() < 0.55 ? p.life : 0.15) : p.life;
        const X = p.fw || p.rain ? og : g, col = p.col2 && p.life < 0.5 ? p.col2 : p.col;
        X.globalAlpha = Math.max(0, a); X.strokeStyle = col;
        if (p.fw) {
          (p.tr = p.tr || []).push([p.x, p.y]); if (p.tr.length > 7) p.tr.shift();
          X.lineWidth = 2.6 * S; X.beginPath(); p.tr.forEach(([x, y], k) => (k ? X.lineTo(x, y) : X.moveTo(x, y))); X.stroke();
          X.fillStyle = col; X.beginPath(); X.arc(p.x, p.y, 2.2 * S, 0, TAU); X.fill();
          X.globalAlpha = Math.max(0, a) * 0.25; X.beginPath(); X.arc(p.x, p.y, 6 * S, 0, TAU); X.fill();
        } else {
          X.lineWidth = (p.rain ? 1.6 : 2.2) * S; X.beginPath(); X.moveTo(p.px, p.py - (p.rain ? 4 * S : 0)); X.lineTo(p.x, p.y); X.stroke();
        }
      }
      g.globalAlpha = 1; og.globalAlpha = 1;
      // Lichtblitz jeder Explosion
      for (let i = blooms.length - 1; i >= 0; i--) {
        const b = blooms[i]; b.r += 9 * S * dt; b.a -= 0.05 * dt;
        if (b.a <= 0) { blooms.splice(i, 1); continue; }
        og.globalAlpha = b.a; og.drawImage(GOLDGLOW, b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      }
      og.globalAlpha = 1;
      // Bruell-Ringe
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i]; r.r += (r.slow ? 6 : 14) * S * dt; r.a -= (r.slow ? 0.012 : 0.025) * dt;
        if (r.a <= 0) { rings.splice(i, 1); continue; }
        g.strokeStyle = `rgba(255,214,120,${r.a})`; g.lineWidth = (r.slow ? 10 : 4) * S; g.beginPath(); g.arc(r.x, r.y, r.r, 0, TAU); g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
      // rote Papierfetzen
      for (let i = papers.length - 1; i >= 0; i--) {
        const p = papers[i]; p.vy += 0.05 * S * dt; p.vy = Math.min(p.vy, 1.2 * S); p.vx *= Math.pow(0.98, dt); p.x += (p.vx + Math.sin(p.rot * 2) * 0.4 * S) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        if (p.y > H * 0.95) p.life -= 0.02 * dt;
        if (fxMode !== 'live') p.life -= 0.025 * dt;
        if (p.life <= 0) { papers.splice(i, 1); continue; }
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.abs(Math.cos(p.rot * 1.7)) + 0.15); g.globalAlpha = p.life; g.fillStyle = '#d8262a'; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore();
      }
      g.globalAlpha = 1;
    }

    // ---------- Schleife ----------
    let lastT = 0;
    // v6.29.0: ist der Drache draussen, schwingen die Laternen weich aus und die
    // Umgebung (Perle, Trommel, Wind) wird langsamer, bevor die Szene schlaeft -
    // nichts bleibt mitten in der Bewegung stehen. tv = Szenenzeit, ws = Tempo.
    let wind = 1, tv = 0, ws = 1;
    function draw(dt, t, now) {
      g.setTransform(DPR, 0, 0, DPR, 0, 0);
      g.clearRect(0, 0, W, H);
      const P = renderPts(t);
      [2, 0].forEach(k => drawString(strings[k], P, dt, t));   // ferne Laternen hinter dem Drachen
      drawSmoke(dt);
      drawPoles(P);
      drawPearl(t);
      D.drawDragon(g, P, t, { S, jaw, side, legs: true, glow: 0.55 + (egg && egg.phase === 'roar' ? 0.45 : 0) });
      drawCrackers(now, dt);
      drawString(strings[1], P, dt, t);
      drawParticles(dt);
      drum.pulse *= Math.pow(0.9, dt);
      { const d = drumPos(); drx.setTransform(DPR, 0, 0, DPR, 0, 0); drx.clearRect(d.x - d.r * 2, d.y - d.r * 2.2, d.r * 4, d.r * 4.4); drawDrum(t, drx); }
    }
    // awake: App wird benutzt. Rueckgabe: false = Szene schlaeft (nichts mehr zu tun)
    function frame(dtSec, now, awake) {
      const t = now / 1000, dt = Math.min(3, dtSec * 60);
      if (!awake && fxMode === 'live' && !egg) fxMode = 'leaving';
      if (awake && fxMode === 'leaving' && !(away && away.at === Infinity)) fxMode = 'live'; // dreht wieder um
      // schlafen erst, wenn der Drache draussen ist UND Papierfetzen/Funken/Rauch verblasst sind
      const out = fxMode === 'leaving' && away && away.at === Infinity;
      wind = out ? Math.max(0, wind - dtSec / 1.8) : Math.min(1, wind + dtSec / 0.8);
      ws = wind * wind * (3 - 2 * wind);
      if (!tv) tv = t;
      tv += dtSec * ws;
      if (out && wind === 0 && !papers.length && !smokes.length && !sparks.length && !shells.length) fxMode = 'asleep';
      if (awake && (fxMode === 'asleep' || (fxMode === 'leaving' && away && away.at === Infinity))) {
        fxMode = 'live';
        // kommt von der Seite, die weiter vom Mauszeiger weg ist -> fliegt einem entgegen
        away = { at: t + 0.3, fromRight: mouse.x < W / 2 };
        pearl.x = away.fromRight ? W * 0.75 : W * 0.25; pearl.y = (yTop() + yBot()) / 2;
      }
      if (fxMode === 'asleep') return false;
      updateDragon(dt, t); updateEgg(now);
      draw(dt, tv, now);
      return true;
    }
    function still() { if (W) draw(0, tv || performance.now() / 1000, performance.now()); }
    function resize(w, h) {
      DPR = Math.min(opts.mini ? 2 : 1.5, devicePixelRatio || 1); W = w; H = h;
      S = opts.mini ? Math.min(W / 1600, H / 900) * 1.25 : Math.max(0.6, Math.min(1.4, Math.min(W / 1600, H / 900)));
      cv.width = ov.width = drc.width = W * DPR; cv.height = ov.height = drc.height = H * DPR;
      buildBG(); buildStrings(); buildCrackers();
      if (!segs.length) initDragon();
    }
    const overDrum = (x, y) => { const d = drumPos(); return Math.hypot(x - d.x, y - d.y + d.r * 0.2) < d.r * 1.1; };
    function hitDrum() {
      const now = performance.now();
      drum.pulse = 1; waveBoost = Math.min(1.2, waveBoost + 0.35);
      strings.forEach(st => st.lan.forEach(l => { l.v += rand(-0.01, 0.01); }));
      if (egg) return;
      if (now - drum.last > 2500) drum.hits = 0;
      drum.last = now;
      if (++drum.hits >= 5) { drum.hits = 0; startEgg(now); }
    }
    return {
      resize, frame, still, overDrum, hitDrum,
      pointer(x, y, on) { mouse.x = x; mouse.y = y; mouse.active = on; if (on) mouse.last = performance.now(); },
      holdOpen: () => fxMode !== 'asleep',
      egg: () => startEgg(performance.now()),
      dispose() { dead = true; timers.forEach(clearTimeout); clearTimeout(flash.t); ov.remove(); host.innerHTML = ''; }
    };
  }

  function dragonScene(ctx) {
    let root = null, P = null, dead = false;
    const size = () => { if (P) { P.resize(innerWidth, innerHeight); P.still(); } };
    const insideTarget = ev => ev.target.closest && ev.target.closest(INTERACTIVE);
    function onMove(ev) {
      if (!P) return;
      P.pointer(ev.clientX, ev.clientY, true);
      html.classList.toggle('fx-egg-hover', P.overDrum(ev.clientX, ev.clientY) && !insideTarget(ev));
    }
    function onDown(ev) {
      if (!P || ev.button !== 0 || insideTarget(ev) || !P.overDrum(ev.clientX, ev.clientY)) return;
      P.hitDrum();
      if (mode() === 'off' || fxPaused()) P.still();
    }
    const onLeave = () => { if (P) P.pointer(ctx.pointer.x, ctx.pointer.y, false); };
    return {
      animated: true,
      mount() {
        root = document.createElement('div');
        root.className = 'dragon-fx';
        root.setAttribute('aria-hidden', 'true');
        document.body.appendChild(root);
        needDragon(() => {
          if (dead) return;
          P = makeParade(root);
          size();
          root.classList.add('ready');
          window.ttpDragonEgg = () => P && P.egg(); // fuer Tests
        });
        document.addEventListener('pointermove', onMove, { passive: true });
        document.addEventListener('pointerdown', onDown, true);
        document.documentElement.addEventListener('mouseleave', onLeave);
      },
      unmount() {
        dead = true;
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerdown', onDown, true);
        document.documentElement.removeEventListener('mouseleave', onLeave);
        html.classList.remove('fx-egg-hover');
        if (P) P.dispose();
        if (root) root.remove();
        root = P = null;
      },
      resize() { size(); },
      selfSettle: true,   // v6.29.0: regelt das Auslaufen selbst (theme-fx.js)
      setLevel() { /* die Szene blendet nicht aus - der Drache fliegt raus (holdOpen) */ },
      holdOpen: () => !!P && P.holdOpen(),
      frame(dt, t) { if (P) P.frame(dt, t * 1000, ctx.awake()); }
    };
  }

  // ===================== Mini-Vorschau (Pass-Hover) =====================
  window.TTPThemeLiveExtra = window.TTPThemeLiveExtra || {};
  window.TTPThemeLiveExtra.courtyard = (cv, W, H) => {
    const d = Math.min(2, devicePixelRatio || 1); cv.width = W * d; cv.height = H * d;
    const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0);
    const gr = c.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#07061a'); gr.addColorStop(0.38, '#140b2a'); gr.addColorStop(0.66, '#2e1030'); gr.addColorStop(1, '#5a1c26');
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    const el = document.createElement('div');
    el.className = 'court-fx pv-mini';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = COURT_SVG;
    fillCourtyard(el);
    cv.after(el);
    return () => el.remove();
  };
  window.TTPThemeLiveExtra.dragon = (cv, W, H) => {
    const host = document.createElement('div');
    host.className = 'dragon-fx pv-mini';
    host.setAttribute('aria-hidden', 'true');
    host.style.width = `${W}px`; host.style.height = `${H}px`;
    cv.after(host);
    let raf = 0, stopped = false, P = null, last = 0;
    needDragon(() => {
      if (stopped) return;
      P = makeParade(host, { mini: true });
      P.resize(W, H);
      const step = now => {
        const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60; last = now;
        P.frame(dt, now, true);
        if (mode() !== 'off') raf = requestAnimationFrame(step);
      };
      step(performance.now());
    });
    return () => { stopped = true; cancelAnimationFrame(raf); if (P) P.dispose(); host.remove(); };
  };

  const R = window.TTPThemeFx.register;
  R('courtyard', courtyardScene);
  R('dragon', dragonScene);
})();
