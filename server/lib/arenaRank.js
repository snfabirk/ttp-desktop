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
function apply(rank, placement, teams) {
  const delta = lpFor(rank, placement, teams);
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
  return { since: null, processed: [], rank: null, peak: null, history: [], games: 0 };
}
function read(puuid) {
  try { return { ...empty(), ...JSON.parse(fs.readFileSync(fileFor(puuid), 'utf-8')) }; } catch (e) { return empty(); }
}
function write(puuid, s) {
  try { fs.writeFileSync(fileFor(puuid), JSON.stringify(s)); } catch (e) {}
}

// Erster Kontakt: Zaehlstart setzen (keine Altdaten). Liefert den Stand.
function ensureStarted(puuid, now = Date.now()) {
  const s = read(puuid);
  if (!s.since) { s.since = now; s.rank = { ...START_RANK }; write(puuid, s); }
  return s;
}

// Ein gewertetes Spiel auf den Stand anwenden (veraendert s)
function addGame(s, { matchId, at, placement, teams }) {
  s.games += 1;
  if (!s.rank) s.rank = { ...START_RANK };
  const res = apply(s.rank, placement, teams);
  s.rank = res.rank;
  s.history.push({ matchId, at, placement, teams, delta: res.delta, change: res.change, after: { ...s.rank } });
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

function label(r) {
  if (!r) return 'Unranked';
  const name = r.tier.charAt(0) + r.tier.slice(1).toLowerCase();
  return isApex(r) ? name : `${name} ${DIVS[r.div]}`;
}

function view(puuid) {
  const s = puuid ? read(puuid) : empty();
  const r = s.rank || START_RANK;
  return {
    since: s.since,
    games: s.games,
    rank: { ...r, label: label(r), apex: isApex(r) },
    peak: s.peak ? { ...s.peak, label: label(s.peak) } : null,
    table: LP_TABLE[r.tier], // LP-Tabelle des aktuellen Tiers (fuer den "?"-Hinweis)
    // LP je Spiel fuer die Liste "Recent Arena Games" (v6.19.1)
    deltas: Object.fromEntries(s.history.map(h => [h.matchId, h.delta])),
    recent: s.history.slice(-10).reverse().map(h => ({ at: h.at, placement: h.placement, delta: h.delta, change: h.change || null, after: h.after || null }))
  };
}

module.exports = { LP_TABLE, START_RANK, apply, slotFor, value, label, ensureStarted, processGames, addGame, view, read };
