// Arena-Rang (v6.19.0, Nutzeridee "wie TFT"): eigener Rang nur fuer Arena,
// berechnet aus den Platzierungen. 6 Teams; je hoeher der Rang, desto besser
// muss die Platzierung fuer Plus-LP sein (Bronze: Platz 5 gibt noch etwas,
// Gold: ab Platz 3 Plus / ab 4 Minus wie TFT, Diamant: nur Top 2 bringt Plus).
//
// - Zaehlt erst ab dem ersten Lauf dieser Version (since) - keine Altdaten
//   aus der Match-Historie (gleiche Linie wie die anderen Arena-Widgets).
// - Start fuer alle bei Iron IV 0 LP (Nutzer v6.19.0: keine Platzierungs-
//   spiele - der Climb soll von ganz unten kommen).
// - 100 LP pro Division (IV -> I), Iron bis Diamond; danach Master mit
//   offenen LP, Grandmaster ab 200 LP, Challenger ab 500 LP.
// - Abstiegsschutz wie TFT: ein Minus kann LP hoechstens auf 0 druecken;
//   erst ein Minus bei genau 0 LP stuft eine Division herunter.
// - Remakes zaehlen nicht. Je Summoner eine Datei (wie alle Profil-Stats).
const fs = require('fs');
const path = require('path');
const { dataSubdir } = require('./dataPaths');

const TIERS = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND'];
const APEX_START = TIERS.length * 400; // Wert von Master 0 LP
const GM_LP = 200;
const CHALLENGER_LP = 500;
const DIVS = ['', 'I', 'II', 'III', 'IV'];

// LP fuer Platz 1..6 je Tier. Erwartungswert bei zufaelliger Platzierung
// (Schnitt 3,5): Iron +15, Bronze +13, Silver +6, Gold 0, Platinum -4,
// Emerald -8, Diamond -12, Master -16 ... Simuliert (300 Spiele): zufaellig
// -> Gold, Schnitt ~2,9 -> Emerald/Diamond, Schnitt ~2,2 -> GM/Challenger,
// schwach -> Silver/Bronze. Ab Emerald bringt nur noch Top 2 Plus.
const LP_TABLE = {
  IRON:        [40, 30, 20, 10, 3, -12],
  BRONZE:      [38, 28, 18, 8, 2, -18],
  SILVER:      [36, 25, 12, 2, -14, -28],
  GOLD:        [34, 22, 8, -10, -22, -34],
  PLATINUM:    [32, 20, 4, -14, -26, -38],
  EMERALD:     [30, 16, -4, -18, -30, -42],
  DIAMOND:     [28, 12, -10, -22, -34, -46],
  MASTER:      [26, 8, -14, -26, -38, -50],
  GRANDMASTER: [24, 4, -18, -30, -42, -54],
  CHALLENGER:  [22, 0, -20, -32, -44, -56]
};

const START_RANK = { tier: 'IRON', div: 4, lp: 0 };

// v6.31.0 (Nutzerwunsch: Climb zu zaeh, viel RNG): zwei Boni, gelten nur fuer
// neue Spiele - bereits gewertete Spiele werden nie neu berechnet.
// - Serien-Bonus: Spiele mit Plus-LP in Folge -> ab dem 2. in Serie +4, +8,
//   danach +12 extra (nur auf Plus-LP).
// - Form-Bonus: Schnitt der letzten 15 Platzierungen (inkl. diesem Spiel,
//   ab 8 Spielen) besser als der Neutralpunkt des Tiers -> Gewinne bis +50 %,
//   Verluste bis -30 %. Schlechte Form bestraft nicht zusaetzlich.
const STREAK_STEP = 4;
const STREAK_MAX = 12;
const FORM_WINDOW = 15;
const FORM_MIN = 8;
// Platzierungsschnitt, bei dem die Tabelle des Tiers im Mittel 0 LP ergibt
const FORM_NEUTRAL = {
  IRON: 4.6, BRONZE: 4.3, SILVER: 3.8, GOLD: 3.5, PLATINUM: 3.3, EMERALD: 3.1,
  DIAMOND: 2.9, MASTER: 2.7, GRANDMASTER: 2.5, CHALLENGER: 2.3
};

// ----- Splits (v6.32.0, Nutzerwunsch "wie in League") -----
// Drei Splits pro Jahr nach Berliner Kalender: Jan-Apr, Mai-Aug, Sep-Dez.
// Neuer Split -> alle wieder Iron IV 0 LP. Split-Boost: anfangs +100 % auf
// LP-Gewinne, der linear abnimmt, bis man wieder das TIER (nicht die
// Division) erreicht, in dem man den letzten Split beendet hat; ab da normal.
const berlinYM = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Berlin', year: 'numeric', month: 'numeric' });
function splitOf(t) {
  const p = {};
  berlinYM.formatToParts(new Date(t)).forEach(x => { if (x.type !== 'literal') p[x.type] = Number(x.value); });
  return { year: p.year, n: Math.floor((p.month - 1) / 4) + 1 };
}
const splitKey = sp => `${sp.year}-${sp.n}`;
const splitIdAt = t => splitKey(splitOf(t));
// Erster Moment des naechsten Splits (Berliner Mitternacht)
function splitEnd(t) {
  const sp = splitOf(t);
  const y = sp.n === 3 ? sp.year + 1 : sp.year;
  const m = sp.n === 3 ? 1 : sp.n * 4 + 1;
  const utc = Date.UTC(y, m - 1, 1);
  const p = {};
  new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Berlin', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
    .formatToParts(new Date(utc - 12 * 3600000)).forEach(x => { if (x.type !== 'literal') p[x.type] = Number(x.value); });
  const off = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - (utc - 12 * 3600000);
  return utc - off;
}
const SPLIT_BOOST = 1.0;
// Boost-Faktor 0..1: Ziel = Wert am Anfang des Tiers aus dem Vor-Split
function splitBoost(rank, target) {
  if (!target || target <= 0) return 0;
  const v = value(rank);
  return v >= target ? 0 : SPLIT_BOOST * (1 - v / target);
}
const tierStartValue = r => (isApex(r) ? APEX_START : TIERS.indexOf(r.tier) * 400);

// Laufende Serie (Spiele mit Plus-LP am Stueck) aus der Historie
// AFK-Schutz (Nutzer 2026-12-16): Verlust-Spiel mit von Riot erkanntem AFK im eigenen Team
const isShielded = h => !!(h && h.afk && (h.base != null ? h.base : h.delta) <= 0);
function currentStreak(history) {
  let n = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    const h = history[i];
    if (isShielded(h)) continue;            // unterbricht die Serie nicht
    if ((h.base != null ? h.base : h.delta) > 0) n++; else break;
  }
  return n;
}
// Form-Faktor 0..0.5 aus den letzten Platzierungen (6er-Skala)
function formFactor(tier, placements) {
  const last = placements.slice(-FORM_WINDOW);
  if (last.length < FORM_MIN) return 0;
  const avg = last.reduce((a, x) => a + x, 0) / last.length;
  const edge = FORM_NEUTRAL[tier] - avg;
  return edge > 0 ? Math.min(0.5, edge * 0.6) : 0;
}
// LP inkl. Boni. history = bisherige Spiele (vor diesem)
function bonusDelta(rank, placement, teams, history, boostTarget, afk) {
  const base = lpFor(rank, placement, teams);
  // AFK-Verlust: 0 LP, zaehlt weder fuer Serie noch Form
  if (afk && base <= 0) return { base, delta: 0, form: 0, streak: currentStreak(history), streakBonus: 0, boost: 0, shielded: true };
  const slots = history.filter(h => !isShielded(h)).map(h => slotFor(h.placement, h.teams) + 1).concat(slotFor(placement, teams) + 1);
  const f = formFactor(rank.tier, slots);
  const formed = base > 0 ? Math.round(base * (1 + f)) : base < 0 ? Math.round(base * (1 - f * 0.6)) : 0;
  const streak = base > 0 ? currentStreak(history) + 1 : 0;
  const streakBonus = streak >= 2 ? Math.min(STREAK_MAX, STREAK_STEP * (streak - 1)) : 0;
  // Split-Boost nur auf Gewinne, auf die Platz-LP (nicht auf Form/Serie)
  const boost = base > 0 ? Math.round(base * splitBoost(rank, boostTarget)) : 0;
  return { base, delta: formed + streakBonus + boost, form: formed - base, streak, streakBonus, boost };
}

const isApex = r => r.tier === 'MASTER' || r.tier === 'GRANDMASTER' || r.tier === 'CHALLENGER';
function apexTier(lp) {
  return lp >= CHALLENGER_LP ? 'CHALLENGER' : lp >= GM_LP ? 'GRANDMASTER' : 'MASTER';
}
// Fortlaufender Wert (fuer Peak-Vergleich)
function value(r) {
  if (!r) return -1;
  if (isApex(r)) return APEX_START + r.lp;
  return TIERS.indexOf(r.tier) * 400 + (4 - r.div) * 100 + r.lp;
}

// Platz auf die 6er-Tabelle abbilden (falls Riot mal mit 8 Teams spielt)
function slotFor(placement, teams) {
  const n = teams > 1 ? teams : 6;
  const p = Math.min(Math.max(placement, 1), n);
  return Math.min(5, Math.max(0, Math.round(((p - 1) * 5) / (n - 1))));
}

function lpFor(rank, placement, teams) {
  return LP_TABLE[rank.tier][slotFor(placement, teams)];
}

// Rang nach einem Spiel. Liefert { rank, delta, change: 'promoted'|'demoted'|null }
function apply(rank, placement, teams, deltaOverride) {
  const delta = deltaOverride != null ? deltaOverride : lpFor(rank, placement, teams);
  const before = value(rank);
  let r = { ...rank };
  if (isApex(r)) {
    let lp = r.lp + delta;
    if (lp < 0) {
      if (r.lp > 0) lp = 0; // Schutz: erst bei 0 LP faellt man raus
      else r = { tier: 'DIAMOND', div: 1, lp: Math.max(0, 100 + delta) };
    }
    if (isApex(r)) r = { tier: apexTier(lp), div: null, lp };
  } else {
    let lp = r.lp + delta;
    if (lp >= 100) {
      lp -= 100;
      if (r.div > 1) r.div -= 1;
      else {
        const t = TIERS.indexOf(r.tier);
        if (t === TIERS.length - 1) { r = { tier: 'MASTER', div: null, lp }; return finish(rank, r, delta, before); }
        r.tier = TIERS[t + 1]; r.div = 4;
      }
      r.lp = lp;
    } else if (lp < 0) {
      if (r.lp > 0) r.lp = 0; // Abstiegsschutz
      else if (r.tier === TIERS[0] && r.div === 4) r.lp = 0; // ganz unten
      else {
        if (r.div < 4) r.div += 1;
        else { r.tier = TIERS[TIERS.indexOf(r.tier) - 1]; r.div = 1; }
        r.lp = Math.max(0, 100 + delta);
      }
    } else r.lp = lp;
  }
  return finish(rank, r, delta, before);
}
function finish(old, r, delta, before) {
  const after = value(r);
  const tierOrDiv = old.tier !== r.tier || old.div !== r.div;
  return { rank: r, delta, change: tierOrDiv ? (after > before ? 'promoted' : 'demoted') : null };
}

// ----- Speicher -----
function fileFor(puuid) {
  return path.join(dataSubdir('arena-rank'), `${String(puuid).replace(/[^\w-]/g, '_')}.json`);
}
function empty() {
  // split: aktueller Split; splits: abgeschlossene Splits (final/peak/games);
  // boostTarget: Wert, bis zu dem der Split-Boost laeuft (0 = keiner)
  return { since: null, processed: [], rank: null, peak: null, history: [], games: 0, split: null, splitGames: 0, splits: [], boostTarget: 0 };
}
// Auf den Split zum Zeitpunkt t vorspulen (veraendert s). Liefert true bei Wechsel.
function rollover(s, t) {
  if (!s.since) return false;
  if (!s.split) s.split = splitIdAt(s.since); // Altstaende: Split ab Rang-Start
  const id = splitIdAt(t);
  if (id <= s.split) return false; // Keys "JJJJ-n" sind lexikografisch sortierbar
  const final = s.rank || { ...START_RANK };
  s.splits.push({ id: s.split, final: { ...final }, peak: s.peak ? { ...s.peak } : null, games: s.splitGames || 0 });
  s.splits = s.splits.slice(-24);
  // Boost nur, wenn im letzten Split tatsaechlich gespielt wurde
  s.boostTarget = (s.splitGames || 0) > 0 ? tierStartValue(final) : 0;
  s.split = id;
  s.splitGames = 0;
  s.rank = { ...START_RANK };
  s.peak = null;
  return true;
}
function read(puuid) {
  try {
    const f = JSON.parse(fs.readFileSync(fileFor(puuid), 'utf-8'));
    // Altstaende (vor v6.32.0): alle bisherigen Spiele gehoeren zum ersten Split
    if (f.splitGames == null) f.splitGames = f.games || 0;
    return { ...empty(), ...f };
  } catch (e) { return empty(); }
}
function write(puuid, s) {
  try { fs.writeFileSync(fileFor(puuid), JSON.stringify(s)); } catch (e) {}
}

// Erster Kontakt: Zaehlstart setzen (keine Altdaten). Liefert den Stand.
function ensureStarted(puuid, now = Date.now()) {
  const s = read(puuid);
  if (!s.since) { s.since = now; s.rank = { ...START_RANK }; s.split = splitIdAt(now); write(puuid, s); }
  return s;
}

// Ein gewertetes Spiel auf den Stand anwenden (veraendert s)
function addGame(s, { matchId, at, placement, teams, afk }) {
  if (!s.split && s.since) s.split = splitIdAt(s.since);
  if (s.split && splitIdAt(at) < s.split) return; // Nachzuegler aus einem alten Split
  rollover(s, at);
  s.games += 1;
  s.splitGames = (s.splitGames || 0) + 1;
  if (!s.rank) s.rank = { ...START_RANK };
  const b = bonusDelta(s.rank, placement, teams, s.history, s.boostTarget, afk);
  const res = apply(s.rank, placement, teams, b.delta);
  s.rank = res.rank;
  s.history.push({ matchId, at, placement, teams, delta: res.delta, base: b.base, form: b.form, streak: b.streak, streakBonus: b.streakBonus, boost: b.boost, ...(afk ? { afk: true } : {}), split: s.split, change: res.change, after: { ...s.rank } });
  if (value(s.rank) > value(s.peak)) s.peak = { ...s.rank, at };
  s.history = s.history.slice(-30);
}

// Neue Arena-Spiele (beliebige Reihenfolge) abarbeiten. games: [{ matchId,
// at (Spielbeginn), placement, teams, remake }]. Liefert true bei Aenderung.
function processGames(puuid, games) {
  const s = read(puuid);
  if (!s.since) return false;
  const done = new Set(s.processed);
  const fresh = games.filter(g => !done.has(g.matchId) && g.at >= s.since).sort((a, b) => a.at - b.at);
  if (!fresh.length) return false;
  for (const g of fresh) {
    s.processed.push(g.matchId);
    if (g.remake || !g.placement) continue;
    addGame(s, g);
  }
  write(puuid, s);
  return true;
}

// ----- Split-Belohnungen + Ladder-Promos (v6.33.0) -----
// Rang-Stufe 1..10 (Iron = 1 ... Challenger = 10) eines Rangs
const ALL_TIERS = [...TIERS, 'MASTER', 'GRANDMASTER', 'CHALLENGER'];
const tierRank = r => (r && r.tier ? ALL_TIERS.indexOf(r.tier) + 1 : 0);
// Bester je erreichter Rang (alle Splits, aktueller Rang + Peak) als Stufe 1..10
function bestTier(puuid) {
  const s = read(puuid);
  if (!s.since) return 0;
  const all = [s.rank, s.peak, ...s.splits.flatMap(x => [x.peak, x.final])];
  return all.reduce((m, r) => Math.max(m, tierRank(r)), 0);
}
// Truhe eines abgeschlossenen Splits: Stufe des Peaks (Iron zaehlt mit),
// nur wenn in dem Split gespielt wurde. Liefert { split, ranks } oder null.
function splitReward(puuid, splitId, now = Date.now()) {
  const s = read(puuid);
  rollover(s, now);
  const x = s.splits.find(sp => sp.id === splitId);
  if (!x || !x.games) return null;
  return { split: x.id, ranks: Math.max(tierRank(x.peak), tierRank(x.final)), peak: x.peak || x.final };
}

function label(r) {
  if (!r) return 'Unranked';
  const name = r.tier.charAt(0) + r.tier.slice(1).toLowerCase();
  return isApex(r) ? name : `${name} ${DIVS[r.div]}`;
}

function view(puuid, now = Date.now()) {
  const s = puuid ? read(puuid) : empty();
  rollover(s, now); // nur fuer die Anzeige - gespeichert wird beim naechsten Spiel
  const r = s.rank || START_RANK;
  const sp = splitOf(now);
  return {
    since: s.since,
    games: s.games,
    rank: { ...r, label: label(r), apex: isApex(r) },
    peak: s.peak ? { ...s.peak, label: label(s.peak) } : null,
    table: LP_TABLE[r.tier], // LP-Tabelle des aktuellen Tiers (fuer den "?"-Hinweis)
    // LP je Spiel fuer die Liste "Recent Arena Games" (v6.19.1)
    deltas: Object.fromEntries(s.history.map(h => [h.matchId, h.delta])),
    // v6.31.0: Aufschluesselung der Boni je Spiel + aktueller Stand
    bonuses: Object.fromEntries(s.history.filter(h => h.base != null && (h.form || h.streakBonus || h.boost || h.afk)).map(h => [h.matchId, { base: h.base, form: h.form, streak: h.streak, streakBonus: h.streakBonus, boost: h.boost || 0, afk: !!h.afk, shielded: isShielded(h) }])),
    // v6.32.0: Split-Infos
    split: { year: sp.year, n: sp.n, endsAt: splitEnd(now), games: s.splitGames || 0 },
    boost: Math.round(splitBoost(r, s.boostTarget) * 100),
    boostUntil: s.boostTarget && splitBoost(r, s.boostTarget) > 0 ? label(s.boostTarget >= APEX_START ? { tier: 'MASTER' } : { tier: TIERS[Math.floor(s.boostTarget / 400)], div: 4 }).split(' ')[0] : null,
    pastSplits: s.splits.slice().reverse().map(x => ({ id: x.id, final: { ...x.final, label: label(x.final) }, peak: x.peak ? { ...x.peak, label: label(x.peak) } : null, games: x.games })),
    streak: currentStreak(s.history),
    form: Math.round(formFactor(r.tier, s.history.map(h => slotFor(h.placement, h.teams) + 1)) * 100),
    recent: s.history.slice(-10).reverse().map(h => ({ at: h.at, placement: h.placement, delta: h.delta, change: h.change || null, after: h.after || null, split: h.split || splitIdAt(h.at) }))
  };
}

module.exports = { bestTier, splitReward, tierRank, LP_TABLE, START_RANK, apply, bonusDelta, splitIdAt, splitEnd, splitBoost, rollover, formFactor, currentStreak, slotFor, value, label, ensureStarted, processGames, addGame, view, read };
