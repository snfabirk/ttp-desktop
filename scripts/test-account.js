#!/usr/bin/env node
// Test account tool (dev only, NOT packaged - electron-builder only packs public/ + server/).
//
// Permanent test account "ttp_chattest" (user 2026-12-11: "der acc bleibt ... mach den
// test acc so dass er uns in jeglicher hinsicht helfen koennte"). One isolated test
// instance with its own userData, logged in as the test account, and a progression state
// that can be set freely: unlock everything, lock everything, set level/pass/coins,
// individual sets, snapshots for repeatable scenarios.
//
// Safety:
//  - The instance always runs with TTP_TEST_NO_PUSH=1 (nothing goes to the cloud, and
//    even then it would only be the test account's own row, never the developer's).
//  - Own userData under %LOCALAPPDATA%\TTP-TestAccount - the real app data is only ever
//    READ (riot-api-key.txt is copied once).
//  - Credentials: %USERPROFILE%\Documents\TTP-Backups\test-account-ttp_chattest.txt
//    ("ttp_chattest / <password>"), never printed.
//
// Usage: node scripts/test-account.js <command> [args]
//   start [--set2] [--teaser <set>] [--release <set>] [--port 3892] [--debug 9342]
//                         start the instance (if needed), sign in, open the Overview
//   stop                  stop the instance
//   reload [page]         reload the window (e.g. "reload shop.html")
//   info                  short summary of the current state
//   preset all|none|mid   all = everything unlocked (default for tests),
//                         none = brand-new account, mid = half-way account
//   coins <n>  |  level <n>  |  vouchers <n> [special]
//   pass <tier> [claimed] current month's pass at <tier> (rewards waiting, or already claimed)
//   boosters <set|all> <n>
//   stickers <set|all> all|none|half|dupes
//   fullarts <set|all> all|none
//   cosmetics all|none|add <id..>|remove <id..>
//   promos all|none|packs  (owned / none / all as unopened packs)
//   theme <themeKey|classic>   set + equip the theme in the open window
//   snapshot save|load|list [name]
//   offline on|off             simulate an internet drop in the open instance (checks every 15 s)
//   arena demo|clear           demo Arena rank for the test summoner 'ttp-demo-arena' (no Riot calls):
//                              current split + 2 past splits (one chest open, one claimed) + split intro
// Sets: base, neon, lockin, worlds, ranked (unreleased sets are visible with "start --set2").
// After a change the open window is reloaded automatically.

const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const REPO = path.join(__dirname, '..');
const HOME = path.join(process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE, 'AppData', 'Local'), 'TTP-TestAccount');
const UD = path.join(HOME, 'userdata');
const SNAP = path.join(HOME, 'snapshots');
const CFG_FILE = path.join(HOME, 'config.json');
const CREDS = path.join(process.env.USERPROFILE, 'Documents', 'TTP-Backups', 'test-account-ttp_chattest.txt');
const REAL_UD = path.join(process.env.APPDATA, 'three-trick-pony-desktop');
const SETS_ALL = ['base', 'neon', 'lockin', 'worlds', 'ranked'];

fs.mkdirSync(SNAP, { recursive: true });
const cfg = (() => { try { return JSON.parse(fs.readFileSync(CFG_FILE, 'utf-8')); } catch (e) { return {}; } })();
const saveCfg = () => fs.writeFileSync(CFG_FILE, JSON.stringify(cfg, null, 2));
const PORT = () => cfg.port || 3892;
const DEBUG = () => cfg.debug || 9342;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const die = msg => { console.error(msg); process.exit(1); };

// ---------- progression (the server's own module, pointed at the test userData) ----------
process.env.TTP_USER_DATA_DIR = UD;
const P = () => require(path.join(REPO, 'server/lib/progression.js'));
const STK = () => require(path.join(REPO, 'server/lib/stickers.js'));
const COS = () => require(path.join(REPO, 'server/lib/cosmetics.js'));
function needId() { if (!cfg.userId) die('Test account id unknown yet - run "start" once first.'); return cfg.userId; }
function readState() { const p = P(); p.setUserScope(needId()); return p.exportState(); }
function writeState(st) {
  const p = P(); p.setUserScope(needId());
  st.stickerNumbering = 2;
  p.importState(st);
  // marked as "changed locally" -> on the next start the cloud state does not overwrite it
  const sync = path.join(UD, 'ttp-data', 'progression', `${cfg.userId}.sync.json`);
  fs.writeFileSync(sync, JSON.stringify({ dirty: true, at: new Date().toISOString() }));
}
const setInfo = id => { const S = STK(); return S.getSet(id) || S.upcomingSet(id); };
const setsArg = a => (a === 'all' ? SETS_ALL : [a]).map(id => { const s = setInfo(id); if (!s) die(`Unknown set: ${id}`); return s; });
const monthKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const allCosmetics = () => { const C = COS().COSMETICS; return (Array.isArray(C) ? C : Object.values(C)).map(c => c.id); };
const PROMOS = ['gods-riot', 'gods-elder', 'gods-ultimate', 'gods-all', 'lp-500', 'lp-1000', 'lp-2000', 'lp-5000', 'climb-easy', 'climb-normal', 'climb-hard', 'climb-majestic', 'ladder-gold', 'ladder-platinum', 'ladder-diamond', 'ladder-master'];

// Level n = sum of the XP of all levels before it (curve from progression.js: 2000 + 100/level, max 4000)
const xpForLevel = l => Math.min(4000, 2000 + 100 * (l - 1));
const totalXpFor = n => { let x = 0; for (let l = 1; l < n; l++) x += xpForLevel(l); return x; };

// Pass rewards (same rules as progression.js tierReward/claimPassRewards)
const BOOSTER_TIERS = [3, 7, 12, 16, 19, 23, 27, 29], AVATAR_TIERS = [13, 22];
function setPass(st, tier, claimed) {
  const month = monthKey();
  const pass = { xp: tier * 1200, claimedTier: tier, claimedOverflow: 0, pendingTiers: [], pendingOverflow: 0, pendingOverflowVouchers: 0, ownedTiers: [] };
  for (let t = 1; t <= tier; t++) {
    const cos = (AVATAR_TIERS.includes(t) || (t % 5 === 0 && !BOOSTER_TIERS.includes(t))) ? COS().passCosmetic(month, t) : null;
    if (cos && st.inventory.includes(cos.id)) { pass.ownedTiers.push(t); continue; }
    if (!claimed) { pass.pendingTiers.push(t); continue; }
    if (cos) st.inventory.push(cos.id);
    else if (BOOSTER_TIERS.includes(t)) st.boosterVouchers = (st.boosterVouchers || 0) + 1;
  }
  st.passes = { ...(st.passes || {}), [month]: pass };
}

function stickers(st, set, mode) {
  st.stickers[set.id] = {};
  const n = set.stickers.length;
  for (let i = 1; i <= n; i++) {
    if (mode === 'all') st.stickers[set.id][i] = 1;
    else if (mode === 'dupes') st.stickers[set.id][i] = 1 + (i % 4);
    else if (mode === 'half' && i % 2 === 0) st.stickers[set.id][i] = 1;
  }
  if (mode === 'none') delete st.stickers[set.id];
}
function fullArts(st, set, mode) {
  if (mode === 'none') { delete st.fullArts[set.id]; return; }
  st.fullArts[set.id] = {};
  (set.fullArts || []).forEach(n => { st.fullArts[set.id][n] = 1; });
}

function preset(name) {
  const st = readState();
  const keepLayout = st.profileLayout;
  if (name === 'none') {
    // brand-new account: delete the file -> the server returns its empty default state
    const f = path.join(UD, 'ttp-data', 'progression', `${cfg.userId}.json`);
    try { fs.unlinkSync(f); } catch (e) {}
    const blank = readState();
    writeState(blank);
    return 'none (brand-new account)';
  }
  st.stickers = {}; st.fullArts = {}; st.boosters = {};
  if (name === 'all') {
    st.inventory = allCosmetics();
    SETS_ALL.forEach(id => { const s = setInfo(id); stickers(st, s, 'all'); fullArts(st, s, 'all'); st.boosters[id] = 3; });
    st.promos = { owned: Object.fromEntries(PROMOS.map(p => [p, new Date().toISOString()])), packs: [], lpSince: new Date().toISOString() };
    st.coins = 50000; st.totalXp = totalXpFor(40); st.boosterVouchers = 3; st.specialVouchers = 2;
    setPass(st, 30, true);
  } else if (name === 'mid') {
    const all = allCosmetics();
    st.inventory = all.filter((_, i) => i % 3 === 0);
    ['base', 'neon'].forEach(id => { const s = setInfo(id); stickers(st, s, 'half'); st.boosters[id] = 1; });
    st.fullArts.base = { [setInfo('base').fullArts[0]]: 1 };
    st.promos = { owned: { 'lp-500': new Date().toISOString() }, packs: ['climb-easy'], lpSince: new Date().toISOString() };
    st.coins = 2400; st.totalXp = totalXpFor(12) + 900; st.boosterVouchers = 1; st.specialVouchers = 0;
    setPass(st, 14, false);
  } else die('preset all|none|mid');
  st.profileLayout = keepLayout;
  writeState(st);
  return name;
}

function info() {
  const st = readState();
  const lvl = (() => { let l = 1, r = st.totalXp || 0; while (r >= xpForLevel(l)) { r -= xpForLevel(l); l++; } return l; })();
  const pass = (st.passes || {})[monthKey()] || { xp: 0 };
  const stk = Object.entries(st.stickers || {}).map(([k, v]) => `${k} ${Object.keys(v).length}`).join(', ') || '-';
  const fa = Object.entries(st.fullArts || {}).map(([k, v]) => `${k} ${Object.keys(v).length}`).join(', ') || '-';
  const bo = Object.entries(st.boosters || {}).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ') || '-';
  console.log(`Test account ${cfg.username || 'ttp_chattest'} (${cfg.userId})
  Level ${lvl} | Coins ${st.coins} | Pass ${monthKey()}: tier ${Math.min(30, Math.floor(pass.xp / 1200))} (${(pass.pendingTiers || []).length} rewards waiting)
  Cosmetics ${(st.inventory || []).length}/${allCosmetics().length} | Vouchers ${st.boosterVouchers || 0} + ${st.specialVouchers || 0} special
  Stickers: ${stk}
  Full Arts: ${fa}
  Boosters: ${bo}
  Promos: ${Object.keys((st.promos || {}).owned || {}).length} owned, ${((st.promos || {}).packs || []).length} packs
  Instance: ${cfg.pid && alive(cfg.pid) ? `running (pid ${cfg.pid}, http://localhost:${PORT()}, debug ${DEBUG()})` : 'not running'}`);
}

// ---------- instance ----------
function alive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return false; } }
function getJson(url) {
  return new Promise((res, rej) => http.get(url, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { rej(e); } }); }).on('error', rej));
}
function postJson(url, body) {
  return new Promise((res, rej) => {
    const data = JSON.stringify(body);
    const u = new URL(url);
    const req = http.request({ hostname: u.hostname, port: u.port, path: u.pathname, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), Origin: `http://localhost:${u.port}` } }, r => {
      let d = ''; r.on('data', c => d += c); r.on('end', () => { try { res(JSON.parse(d)); } catch (e) { res({ raw: d }); } });
    });
    req.on('error', rej); req.end(data);
  });
}
async function cdp(expr) {
  let pages;
  try { pages = await getJson(`http://localhost:${DEBUG()}/json/list`); } catch (e) { return null; }
  const pg = pages.find(p => p.type === 'page' && p.url.includes(`localhost:${PORT()}`) && !p.url.includes('update-window'));
  if (!pg) return null;
  const WS = require(path.join(REPO, 'node_modules/ws'));
  const ws = new WS(pg.webSocketDebuggerUrl, { perMessageDeflate: false });
  await new Promise((r, j) => { ws.on('open', r); ws.on('error', j); });
  const out = await new Promise(r => {
    ws.on('message', m => { const j = JSON.parse(m); if (j.id === 1) r(j.result && j.result.result ? j.result.result.value : null); });
    ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: `(function(){ ${expr} })()`, returnByValue: true } }));
  });
  ws.close();
  return out;
}
const reload = page => cdp(page ? `location.href = ${JSON.stringify(page)}; return 1;` : 'location.reload(); return 1;');

async function start(args) {
  const flag = n => args.includes(n);
  const val = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
  if (val('--port')) cfg.port = Number(val('--port'));
  if (val('--debug')) cfg.debug = Number(val('--debug'));
  if (cfg.pid && alive(cfg.pid)) { console.log('Instance is already running.'); }
  else {
    fs.mkdirSync(UD, { recursive: true });
    const key = path.join(UD, 'riot-api-key.txt');
    if (!fs.existsSync(key) && fs.existsSync(path.join(REAL_UD, 'riot-api-key.txt'))) fs.copyFileSync(path.join(REAL_UD, 'riot-api-key.txt'), key);
    const env = { ...process.env, TTP_TEST_NO_PUSH: '1', PORT: String(PORT()) };
    delete env.TTP_USER_DATA_DIR; // electron-main sets it from --user-data-dir
    if (flag('--set2')) env.TTP_TEST_SET2 = '1';
    if (val('--teaser')) env.TTP_TEST_TEASER = val('--teaser');
    if (val('--release')) env.TTP_TEST_RELEASE = val('--release');
    const exe = path.join(REPO, 'node_modules/electron/dist/electron.exe');
    const child = spawn(exe, ['.', `--user-data-dir=${UD}`, `--remote-debugging-port=${DEBUG()}`], { cwd: REPO, env, detached: true, stdio: 'ignore' });
    child.unref();
    cfg.pid = child.pid; saveCfg();
    process.stdout.write('Starting instance');
    for (let i = 0; i < 40; i++) { await sleep(750); process.stdout.write('.'); try { await getJson(`http://localhost:${PORT()}/api/auth/me`); break; } catch (e) {} }
    console.log('');
  }
  // sign in (session stays in the test userData; password only from the file)
  const me = await getJson(`http://localhost:${PORT()}/api/auth/me`).catch(() => ({}));
  if (!me.user) {
    if (!fs.existsSync(CREDS)) die(`Credentials missing: ${CREDS}`);
    const pw = fs.readFileSync(CREDS, 'utf-8').trim().replace(/^ttp_chattest\s*\/\s*/, '');
    const r = await postJson(`http://localhost:${PORT()}/api/auth/signin`, { username: 'ttp_chattest', password: pw });
    if (!r.user) die(`Sign-in failed: ${r.error || JSON.stringify(r).slice(0, 200)}`);
  }
  const me2 = await getJson(`http://localhost:${PORT()}/api/auth/me`);
  cfg.userId = me2.user.id || cfg.userId; cfg.username = me2.user.username; saveCfg();
  if (!cfg.userId) die('Signed in, but no user id in /api/auth/me.');
  // first time: everything unlocked (test-instance rule)
  if (!cfg.seeded) { preset('all'); cfg.seeded = true; saveCfg(); console.log('First start: everything unlocked (preset all).'); }
  for (let i = 0; i < 20; i++) { if (await cdp('return 1;')) break; await sleep(500); }
  await cdp("localStorage.setItem('ttp_signed_in','1'); location.href='overview.html'; return 1;");
  console.log(`Signed in as ${cfg.username}. http://localhost:${PORT()} | debug port ${DEBUG()}`);
}

function stop() {
  if (!cfg.pid || !alive(cfg.pid)) { console.log('Instance is not running.'); return; }
  try { process.kill(cfg.pid); } catch (e) {}
  // Electron child processes (gpu/renderer) end with the main process
  console.log(`Stopped (pid ${cfg.pid}).`);
  cfg.pid = null; saveCfg();
}

// ---------- commands ----------
(async () => {
  const [cmd, ...a] = process.argv.slice(2);
  const change = async (fn, label) => { const st = readState(); fn(st); writeState(st); console.log(label); if (await reload()) console.log('(window reloaded)'); };
  switch (cmd) {
    case 'start': await start(a); break;
    case 'stop': stop(); break;
    case 'reload': console.log((await reload(a[0])) ? 'reloaded' : 'no open window'); break;
    case 'info': info(); break;
    case 'preset': console.log(`Preset: ${preset(a[0])}`); if (await reload()) console.log('(window reloaded)'); break;
    case 'coins': await change(st => { st.coins = Number(a[0]) || 0; }, `Coins = ${a[0]}`); break;
    case 'level': await change(st => { st.totalXp = totalXpFor(Math.max(1, Number(a[0]) || 1)); }, `Level = ${a[0]}`); break;
    case 'vouchers': await change(st => { st[a[1] === 'special' ? 'specialVouchers' : 'boosterVouchers'] = Number(a[0]) || 0; }, `Vouchers = ${a[0]}${a[1] === 'special' ? ' (special)' : ''}`); break;
    case 'pass': await change(st => setPass(st, Math.max(0, Math.min(30, Number(a[0]) || 0)), a[1] === 'claimed'), `Pass ${monthKey()} = tier ${a[0]}${a[1] === 'claimed' ? ' (claimed)' : ' (rewards waiting)'}`); break;
    case 'boosters': await change(st => setsArg(a[0]).forEach(s => { st.boosters[s.id] = Number(a[1]) || 0; }), `Boosters ${a[0]} = ${a[1]}`); break;
    case 'stickers': await change(st => setsArg(a[0]).forEach(s => stickers(st, s, a[1] || 'all')), `Stickers ${a[0]} = ${a[1]}`); break;
    case 'fullarts': await change(st => setsArg(a[0]).forEach(s => fullArts(st, s, a[1] || 'all')), `Full Arts ${a[0]} = ${a[1]}`); break;
    case 'cosmetics': await change(st => {
      if (a[0] === 'all') st.inventory = allCosmetics();
      else if (a[0] === 'none') { st.inventory = []; st.equipped = { border: null, frame: null, frameBg: true, icon: null, avatar: null }; }
      else if (a[0] === 'add') st.inventory = [...new Set([...st.inventory, ...a.slice(1)])];
      else if (a[0] === 'remove') st.inventory = st.inventory.filter(id => !a.slice(1).includes(id));
      else die('cosmetics all|none|add <id..>|remove <id..>');
    }, `Cosmetics ${a.join(' ')}`); break;
    case 'promos': await change(st => {
      const now = new Date().toISOString();
      st.promos = a[0] === 'all' ? { owned: Object.fromEntries(PROMOS.map(p => [p, now])), packs: [], lpSince: now }
        : a[0] === 'packs' ? { owned: {}, packs: [...PROMOS], lpSince: now } : { owned: {}, packs: [], lpSince: now };
    }, `Promos ${a[0]}`); break;
    case 'theme': {
      const key = a[0] || 'classic';
      const r = await cdp(`localStorage.setItem('ttp_theme', ${JSON.stringify(key)}); location.reload(); return 1;`);
      console.log(r ? `Theme = ${key}` : 'no open window'); break;
    }
    case 'arena': {
      // v6.33.0: Demo-Arena-Rang (Split-Historie, Truhe, Ladder-Promos) ohne Riot-Konto
      const dir = path.join(UD, 'ttp-data', 'arena-rank');
      fs.mkdirSync(dir, { recursive: true });
      const f = path.join(dir, 'ttp-demo-arena.json');
      if (a[0] === 'clear') {
        try { fs.unlinkSync(f); } catch (e) {}
        await change(st => { delete st.arenaSplitRewards; }, 'Arena demo removed');
        break;
      }
      if (a[0] !== 'demo') die('arena demo [run] [many]|clear');
      const withRun = a.includes('run'), many = a.includes('many');
      const AR = require(path.join(REPO, 'server/lib/arenaRank.js'));
      const now = Date.now(), cur = AR.splitIdAt(now);
      const [y, n] = cur.split('-').map(Number);
      const prev = k => { let yy = y, nn = n - k; while (nn < 1) { nn += 3; yy -= 1; } return `${yy}-${nn}`; };
      const st = {
        since: now - 300 * 86400000, processed: [], history: [], games: 162,
        split: cur, splitGames: 25, boostTarget: 1200, // letzter Split endete in Gold -> Boost bis Gold
        rank: { tier: 'BRONZE', div: 2, lp: 64 }, peak: { tier: 'BRONZE', div: 2, lp: 64, at: now - 3600000 },
        splits: [
          ...(many ? Array.from({ length: 9 }, (_, i) => { const T = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'GOLD', 'SILVER', 'DIAMOND'][i]; return { id: prev(11 - i), final: { tier: T, div: 3, lp: 20 }, peak: { tier: T, div: 2, lp: 50 }, games: 20 + i * 7 }; }) : []),
          { id: prev(2), final: { tier: 'SILVER', div: 2, lp: 30 }, peak: { tier: 'SILVER', div: 1, lp: 12 }, games: 41 },
          { id: prev(1), final: { tier: 'GOLD', div: 1, lp: 44 }, peak: { tier: 'PLATINUM', div: 4, lp: 18 }, games: 96 }
        ]
      };
      fs.writeFileSync(f, JSON.stringify(st));
      await change(s2 => { s2.arenaSplitRewards = { [prev(2)]: { at: new Date(now - 100 * 86400000).toISOString(), ranks: 3, per: 9, sets: ['base', 'worlds', 'neon'] } }; s2.promos = { ...(s2.promos || {}), owned: Object.fromEntries(Object.entries((s2.promos || {}).owned || {}).filter(([k]) => !k.startsWith('ladder-'))), packs: ((s2.promos || {}).packs || []).filter(k => !k.startsWith('ladder-')) }; },
        `Arena demo: ${cur} Bronze II (split boost), ${prev(1)} peak Platinum IV (chest open), ${prev(2)} Silver I (claimed)`);
      // laufende Arena-Challenge (Riot God, 1 Champion vor dem Ziel) - nur zur Ansicht
      const runFile = path.join(UD, 'ttp-data', 'challenge-runs', `${require(path.join(REPO, 'server/lib/challengeRuns.js')).runKey('ttp-demo-arena', 'arena').replace(/[^\w-]/g, '_')}.json`);
      try { fs.unlinkSync(runFile); } catch (e) {}
      if (withRun) {
        const r = await postJson(`http://localhost:${PORT()}/api/arena/start`, { puuid: 'ttp-demo-arena', variant: 'riot' });
        if (!r.ok) console.log('Arena run could not start:', r.error || JSON.stringify(r).slice(0, 200));
        else {
          const rec = JSON.parse(fs.readFileSync(runFile, 'utf-8'));
          rec.run.pool.slice(0, rec.run.pool.length - 1).forEach((k, i) => { rec.run.won[k] = { at: now - (i + 1) * 3600000, matchId: `DEMO_${i}` }; });
          fs.writeFileSync(runFile, JSON.stringify(rec));
          console.log('Arena challenge: Riot God, 59 / 60');
        }
      }
      await cdp(`localStorage.setItem('ttp_active_puuid','ttp-demo-arena'); localStorage.setItem('ttp_arena_split_seen_ttp-demo-arena', ${JSON.stringify(prev(1))}); localStorage.removeItem('ttp_arena_rank_seen_ttp-demo-arena'); return 1;`);
      break;
    }
    case 'offline': {
      const flag = path.join(UD, 'ttp-data', 'simulate-offline');
      if (a[0] === 'on') { fs.writeFileSync(flag, '1'); console.log('Offline simulated - the app notices within ~15 s (or on the next server call).'); }
      else if (a[0] === 'off') { try { fs.unlinkSync(flag); } catch (e) {} console.log('Online again - the app reconnects within ~15 s.'); }
      else die('offline on|off');
      break;
    }
    case 'snapshot': {
      const name = (a[1] || '').replace(/[^\w-]/g, '');
      if (a[0] === 'list') { console.log(fs.readdirSync(SNAP).map(f => f.replace(/\.json$/, '')).join('\n') || '(none)'); break; }
      if (!name) die('snapshot save|load <name>');
      const f = path.join(SNAP, `${name}.json`);
      if (a[0] === 'save') { fs.writeFileSync(f, JSON.stringify(readState())); console.log(`Saved: ${name}`); }
      else if (a[0] === 'load') { if (!fs.existsSync(f)) die(`No snapshot "${name}"`); writeState(JSON.parse(fs.readFileSync(f, 'utf-8'))); console.log(`Loaded: ${name}`); if (await reload()) console.log('(window reloaded)'); }
      else die('snapshot save|load|list [name]');
      break;
    }
    default:
      console.log(fs.readFileSync(__filename, 'utf-8').split('\n').filter(l => l.startsWith('//')).slice(0, 36).map(l => l.slice(3)).join('\n'));
  }
})().catch(e => die(e && e.stack || String(e)));
