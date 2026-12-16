const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const fs = require('fs');
const { CACHE_DIR } = require('./lib/dataPaths');
const express = require('express');
const { getAccountByRiotId, getAccountByPuuid, getAllMatchIds, getMatch, getMatchTimeline, getLeagueEntriesByPuuid, getSummonerByPuuid, getActiveGame, getPlayerChallenges } = require('./lib/riot');
const arena = require('./lib/arena');
const arenaStats = require('./lib/arenaStats');
const arenaRank = require('./lib/arenaRank');
const lcu = require('./lib/lcu');
const { loadPersistedApiKey, savePersistedApiKey } = require('./lib/envStore');
const { createBucket, addMatchToBucket, finalizeBucket, isRemake, computeStreaks } = require('./lib/stats');
const { createJob, updateProgress, completeJob, failJob, getJob } = require('./lib/jobs');
const { recordSnapshot, readHistory, findSnapshotAtOrBefore, toComparableLP, computeMinGoalLP, seedManualSnapshot } = require('./lib/rankHistory');
const {
  RULES_VERSION,
  computeErwarteteSpiele,
  createAchievementAccumulator,
  addMatchToAchievementAccumulator,
  addSoloTowerKillsFromTimeline,
  computeAllTrophyProgress
} = require('./lib/achievements');
const { loadFinalizedState, saveFinalizedState, clearFinalizedState } = require('./lib/achievementState');
const progression = require('./lib/progression');
const cloud = require('./lib/cloud');
const challengeRuns = require('./lib/challengeRuns');
const trophyEvents = require('./lib/trophyEvents');
const { startEntry: startHistoryEntry, updateEntry: updateHistoryEntry, listEntries: listHistoryEntries, deleteEntry: deleteHistoryEntry, entryGoalReached, entryCleared, clearedLevelsAllSummoners } = require('./lib/challengeHistory');

const app = express();
const PORT = process.env.PORT || 3000;
const PLATFORM = process.env.RIOT_PLATFORM || 'euw1';
const REGION = process.env.RIOT_REGION || 'europe';
const RANKED_SOLO_QUEUE_ID = 420;

// Der API Key ist ueber /api/settings/api-key zur Laufzeit aenderbar
// (Riot Personal Keys laufen nach 24h ab), deshalb kein const. Ein zuvor
// im updatefesten userData-Ordner gespeicherter Key hat Vorrang vor
// RIOT_API_KEY aus server/.env (die z.B. bei einem Auto-Update verloren
// geht, der persistierte Key aber nicht).
const config = {
  apiKey: loadPersistedApiKey() || process.env.RIOT_API_KEY || ''
};

const championsPath = path.join(__dirname, '..', 'public', 'data', 'champions.json');
const champions = JSON.parse(fs.readFileSync(championsPath, 'utf-8'));
const championByKey = new Map(champions.map(c => [c.key, c]));

// ----- Sicherheit (v6.21.0) -----
// Der Server ist nur fuer die eigene App auf diesem PC da:
// 1) Host-Pruefung: nur localhost/127.0.0.1 auf unserem Port (blockt DNS-Rebinding,
//    bei dem eine fremde Webseite ihren Namen auf 127.0.0.1 umbiegt)
// 2) /api nur von unseren eigenen Seiten (oder ohne Browser-Herkunft, z.B. electron-main):
//    eine geoeffnete Webseite im Browser kann so keine Aktionen ausloesen (CSRF)
// 3) HTML-Seiten bekommen eine strikte Content-Security-Policy mit Nonce: eingeschleuste
//    Skripte/Event-Handler (z.B. aus Freundes-Daten) werden nie ausgefuehrt
const crypto = require('crypto');
app.disable('x-powered-by');
const ALLOWED_HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`, `[::1]:${PORT}`]);
const ALLOWED_ORIGINS = new Set([...ALLOWED_HOSTS].map(h => `http://${h}`));
app.use((req, res, next) => {
  if (!ALLOWED_HOSTS.has(String(req.headers.host || '').toLowerCase())) return res.status(403).send('Forbidden');
  if (req.path.startsWith('/api')) {
    const origin = req.headers.origin;
    const site = req.headers['sec-fetch-site'];
    if ((origin && !ALLOWED_ORIGINS.has(origin)) || (site && site !== 'same-origin' && site !== 'none')) {
      return res.status(403).json({ error: 'Forbidden' });
    }
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  next();
});
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
function cspHeader(nonce) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://ddragon.leagueoflegends.com https://raw.communitydragon.org",
    "connect-src 'self' https://ddragon.leagueoflegends.com https://raw.communitydragon.org",
    "media-src 'self' data: blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'"
  ].join('; ');
}
app.get(/^\/$|^\/[A-Za-z0-9_-]+\.html$/, (req, res, next) => {
  const file = path.join(PUBLIC_DIR, req.path === '/' ? 'index.html' : req.path.slice(1));
  fs.readFile(file, 'utf-8', (err, html) => {
    if (err) return next();
    const nonce = crypto.randomBytes(16).toString('base64');
    res.setHeader('Content-Security-Policy', cspHeader(nonce));
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(html.replace(/<script(?=[\s>])/gi, `<script nonce="${nonce}"`));
  });
});

app.use(express.static(PUBLIC_DIR));
// Nur fuer statische Assets aus build/ (z.B. das App-Icon), die auch von
// Seiten benoetigt werden, die ueber diesen Server ausgeliefert werden
// (siehe public/update-window.html) - keine Server-Logik, nur Dateien.
app.use('/build', express.static(path.join(__dirname, '..', 'build')));
app.use(express.json());
// (v6.10.0) kommende Sets erscheinen zu festen Terminen, auch waehrend die App laeuft:
// vor jeder API-Anfrage die Set-Liste auffrischen (billig, nur bei Aenderung)
const { refreshSets: refreshStickerSets } = require('./lib/stickers');
const STICKERS = require('./lib/stickers'); // v6.33.0 Split-Truhe: freigegebene Sets
app.use('/api', (req, res, next) => { try { refreshStickerSets(); } catch (e) { /* nie blockieren */ } next(); });

function requireApiKey(req, res, next) {
  if (!config.apiKey) {
    return res.status(500).json({
      error: 'No Riot API key set. Enter one in the "Riot API Key" box.'
    });
  }
  next();
}

app.get('/api/settings', (req, res) => {
  res.json({
    hasApiKey: Boolean(config.apiKey),
    apiKeyPreview: config.apiKey ? `****${config.apiKey.slice(-4)}` : null,
    platform: PLATFORM,
    region: REGION
  });
});

// (v6.30.0) Offline mode: browsing, equipping, opening owned boosters and claiming
// pass rewards keep working on this PC; spending coins, the wheel and everything
// social/account-related waits until the connection is back.
const NEEDS_ONLINE = new Set([
  '/api/shop/buy', '/api/shop/spin', '/api/shop/consumable', '/api/boosters/buy', '/api/stickers/sell-dupes',
  '/api/sets/release/signup', '/api/sets/release/claim',
  '/api/friends/request', '/api/friends/accept', '/api/friends/remove',
  '/api/gifts/send', '/api/gifts/claim', '/api/trades/create', '/api/trades/decide', '/api/chat/send',
  '/api/auth/update', '/api/riot-accounts/verify/start', '/api/riot-accounts/verify/check',
  '/api/riot-accounts/active', '/api/riot-accounts/remove',
  '/api/challenge/start', '/api/challenge/run/set', '/api/challenge/run/import', '/api/arena/start', '/api/arena/reset'
]);
app.use((req, res, next) => {
  if (req.method !== 'POST' || !NEEDS_ONLINE.has(req.path) || cloud.isOnline() || !cloud.getCurrent()) return next();
  const e = cloud.offlineError();
  res.status(e.status).json({ error: e.message, offline: true });
});

app.post('/api/settings/api-key', (req, res) => {
  const { apiKey } = req.body || {};
  if (!apiKey || typeof apiKey !== 'string' || !apiKey.trim()) {
    return res.status(400).json({ error: 'Please provide a valid API key.' });
  }
  config.apiKey = apiKey.trim();
  try {
    savePersistedApiKey(config.apiKey);
  } catch (e) {
    // Key wirkt trotzdem sofort im laufenden Server, auch wenn das
    // Schreiben fehlschlaegt - dann nur nach Neustart/Update wieder weg.
  }
  res.json({ ok: true, apiKeyPreview: `****${config.apiKey.slice(-4)}` });
});

app.get('/api/account', requireApiKey, async (req, res) => {
  const { gameName, tagLine } = req.query;
  if (!gameName || !tagLine) {
    return res.status(400).json({ error: 'gameName and tagLine are required.' });
  }
  try {
    const account = await getAccountByRiotId(gameName, tagLine, config.apiKey, REGION);

    let profileIconId = null;
    try {
      const summoner = await getSummonerByPuuid(account.puuid, config.apiKey, PLATFORM);
      profileIconId = summoner.profileIconId;
    } catch (e) {
      // Icon ist rein kosmetisch - ein Fehler hier soll den Login nicht blockieren.
    }

    res.json({ ...account, profileIconId });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// Aktueller Rang/LP, schreibfrei - fuer die Champion-Auswahl-Seite, die den
// Stand direkt beim Oeffnen anzeigen will, ohne den Challenge-Start-Snapshot
// zu veraendern.
app.get('/api/current-rank', requireApiKey, async (req, res) => {
  const { puuid } = req.query;
  if (!puuid) {
    return res.status(400).json({ error: 'puuid is required.' });
  }
  try {
    const entries = await getLeagueEntriesByPuuid(puuid, config.apiKey, PLATFORM);
    const solo = entries.find(e => e.queueType === 'RANKED_SOLO_5x5');
    if (!solo) {
      return res.json({ current: null, note: 'Unranked or no Solo/Duo entry found.' });
    }
    const current = { tier: solo.tier, rank: solo.rank, leaguePoints: solo.leaguePoints };
    const minGoal = computeMinGoalLP(current.tier, current.rank, current.leaguePoints);
    res.json({ current, minGoal });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// Startet die Challenge: haelt den aktuellen Rang/LP als exakten (auf die
// Sekunde genauen) Startpunkt-Snapshot fest, den buildRankOverview() spaeter
// als Anker fuer die LP-Delta-Berechnung findet.
app.post('/api/challenge/start', requireApiKey, async (req, res) => {
  const { puuid } = req.body || {};
  if (!puuid) {
    return res.status(400).json({ error: 'puuid is required.' });
  }
  try {
    const entries = await getLeagueEntriesByPuuid(puuid, config.apiKey, PLATFORM);
    const solo = entries.find(e => e.queueType === 'RANKED_SOLO_5x5');
    const timestamp = Date.now();
    const current = solo ? { tier: solo.tier, rank: solo.rank, leaguePoints: solo.leaguePoints } : null;
    if (current) {
      seedManualSnapshot(puuid, timestamp, current);
    }
    res.json({ timestamp, current });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// Liefert die selbst gesammelten LP-Snapshots fuer den LP-Graphen. Riot hat
// keine Historie - das ist ausschliesslich das, was wir seit Einfuehrung des
// Trackings selbst aufgezeichnet haben (plus ein evtl. manuell gesetzter
// Startwert). Ein Snapshot kurz vor "since" wird als Anker mit reingenommen,
// damit der Graph nicht erst mitten im Zeitraum beginnt.
app.get('/api/rank-history', (req, res) => {
  const { puuid, since } = req.query;
  if (!puuid) {
    return res.status(400).json({ error: 'puuid is required.' });
  }

  const history = readHistory(puuid);
  const sinceMs = since ? new Date(since).getTime() : NaN;

  let points = history;
  if (!Number.isNaN(sinceMs)) {
    const anchor = findSnapshotAtOrBefore(history, sinceMs);
    points = history.filter(s => s.timestamp >= sinceMs);
    if (anchor && !points.includes(anchor)) {
      points = [anchor, ...points];
    }
  }

  res.json({
    points: points.map(s => ({
      timestamp: s.timestamp,
      comparableLP: toComparableLP(s.tier, s.rank, s.leaguePoints),
      tier: s.tier,
      rank: s.rank,
      leaguePoints: s.leaguePoints,
      manual: Boolean(s.manual)
    }))
  });
});

// Findet den eigenen Teilnehmer und den Lane-Gegner (gleiche teamPosition,
// anderes Team) in einem Match. Wird von den einzelnen und dem Batch-
// Endpoint gleichermassen genutzt.
//
// Matcht primaer ueber puuid, faellt aber auf die Riot ID (gameName+tagLine)
// zurueck, falls das fehlschlaegt - real beobachtet: puuids koennen sich bei
// einem Account aendern (hier: 2026-09-22), aeltere bereits gecachte/ueber
// die eigene Match-Liste gefundene Matches tragen dann noch die ALTE puuid
// in ihren participants[], obwohl der Spieler unveraendert derselbe ist.
// riotId ist optional (nur puuid-Vergleich, wenn nicht mitgegeben) - siehe
// resolveRiotId() weiter unten fuer die Aufloesung.
function findMeAndOpponent(match, puuid, riotId) {
  const participants = match.info.participants;
  const me = participants.find(p =>
    p.puuid === puuid ||
    (riotId && p.riotIdGameName === riotId.gameName && p.riotIdTagline === riotId.tagLine)
  );
  if (!me) return { me: null, opponent: null };

  const opponent = participants.find(
    p => p.puuid !== me.puuid &&
         p.teamId !== me.teamId &&
         p.teamPosition === me.teamPosition &&
         me.teamPosition !== ''
  );

  return { me, opponent };
}

// Loest die aktuelle Riot ID (gameName/tagLine) zu einer puuid auf - fuer den
// Riot-ID-Fallback in findMeAndOpponent() oben. Ein einzelner zusaetzlicher
// Account-V1-Call pro Batch-Job/Request (nicht pro Match), scheitert er (z.B.
// kein API-Key, oder die puuid selbst ist inzwischen ungueltig), wird einfach
// ohne Fallback weitergemacht statt den ganzen Job scheitern zu lassen - der
// reine puuid-Vergleich deckt ja weiterhin den Normalfall ab.
// (v6.11.0) Riot-ID aendert sich so gut wie nie - seit dem Minuten-Takt nur
// noch 1x pro Stunde je puuid nachschlagen statt 3x pro Lauf (Account-V1 ist
// mit 1000/min das engste Limit). Fehler werden nicht gecacht.
const RIOT_ID_TTL_MS = 60 * 60 * 1000;
const riotIdCache = new Map(); // puuid -> { value, at }
async function resolveRiotId(puuid, apiKey) {
  const hit = riotIdCache.get(puuid);
  if (hit && Date.now() - hit.at < RIOT_ID_TTL_MS) return hit.value;
  try {
    const account = await getAccountByPuuid(puuid, apiKey, REGION);
    const value = { gameName: account.gameName, tagLine: account.tagLine };
    riotIdCache.set(puuid, { value, at: Date.now() });
    return value;
  } catch (e) {
    return null;
  }
}

app.get('/api/summary', requireApiKey, async (req, res) => {
  const { puuid, championKey, since, role } = req.query;
  if (!puuid || !championKey) {
    return res.status(400).json({ error: 'puuid and championKey are required.' });
  }
  // "since" ist jetzt Pflicht (nicht mehr optional) - ohne Challenge-Start
  // gibt es keine sinnvolle Untergrenze, und ein ungescopter Scan der
  // kompletten Historie (bis zu ~700 Spiele bei vielspielenden Accounts)
  // lief frueher als synchroner Request im Hintergrund weiter, auch wenn
  // zwischenzeitlich eine neue Challenge gestartet wurde - siehe overview.html.
  if (!since) {
    return res.status(400).json({ error: 'A "since" timestamp is required - start a challenge first.' });
  }
  const startTime = Math.floor(new Date(since).getTime() / 1000);
  if (Number.isNaN(startTime)) {
    return res.status(400).json({ error: 'Invalid date for "since".' });
  }

  try {
    const matchIds = await getAllMatchIds(
      puuid,
      { queueId: RANKED_SOLO_QUEUE_ID, startTime },
      config.apiKey,
      REGION
    );

    const bucket = createBucket();
    const riotId = await resolveRiotId(puuid, config.apiKey);

    for (const matchId of matchIds) {
      const match = await getMatch(matchId, config.apiKey, REGION);
      const { me, opponent } = findMeAndOpponent(match, puuid, riotId);
      if (!me || String(me.championId) !== String(championKey) || isRemake(me)) {
        continue;
      }
      if (role && me.teamPosition !== role) {
        continue; // andere Rolle gespielt - zaehlt nicht fuer diesen Rollen-gefilterten Champion
      }
      addMatchToBucket(bucket, {
        matchId,
        me,
        opponent,
        championByKey,
        gameCreation: match.info.gameCreation,
        gameDuration: match.info.gameDuration
      });
    }

    res.json({ since, queue: RANKED_SOLO_QUEUE_ID, ...finalizeBucket(bucket) });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// Account-weite Uebersicht (alle Champions, nicht nur die 3 getrackten) -
// wichtig weil man auch mal autofillt und dann etwas anderes spielt als
// erwartet. LP-Delta seit "since" ist nur so genau wie unsere eigene
// Snapshot-Historie (Riot liefert keine historischen LP-Werte).
async function buildRankOverview(puuid, sinceMs) {
  try {
    const entries = await getLeagueEntriesByPuuid(puuid, config.apiKey, PLATFORM);
    const solo = entries.find(e => e.queueType === 'RANKED_SOLO_5x5');
    if (!solo) {
      return { current: null, deltaLP: null, note: 'Unranked or no Solo/Duo entry found.' };
    }

    // Der Startpunkt wird bereits beim Klick auf "Start Challenge" exakt
    // (auf die Sekunde) als manueller Snapshot hinterlegt (siehe
    // /api/challenge/start) - hier muss nur noch danach gesucht werden.
    let history = recordSnapshot(puuid, {
      tier: solo.tier,
      rank: solo.rank,
      leaguePoints: solo.leaguePoints,
      wins: solo.wins,
      losses: solo.losses
    });

    const current = { tier: solo.tier, rank: solo.rank, leaguePoints: solo.leaguePoints };

    // Noch keine Challenge gestartet - es gibt keinen Startpunkt, von dem aus
    // ein LP-Delta ueberhaupt Sinn ergeben wuerde. Aktuellen Rang trotzdem
    // zeigen, nur ohne Delta.
    if (!sinceMs) {
      return { current, deltaLP: null, note: 'Start a challenge to track LP change.', noHistoryYet: false };
    }

    const startSnapshot = findSnapshotAtOrBefore(history, sinceMs);
    const currentLP = toComparableLP(solo.tier, solo.rank, solo.leaguePoints);

    let deltaLP = null;
    let note = null;
    let noHistoryYet = false;
    if (startSnapshot) {
      deltaLP = currentLP - toComparableLP(startSnapshot.tier, startSnapshot.rank, startSnapshot.leaguePoints);
    } else if (history.length > 1) {
      const earliest = history[0];
      deltaLP = currentLP - toComparableLP(earliest.tier, earliest.rank, earliest.leaguePoints);
      note = `No LP history before ${new Date(earliest.timestamp).toLocaleDateString('en-GB')} yet - showing change since then instead.`;
    } else {
      noHistoryYet = true;
      note = 'LP tracking just started - check back after your next game.';
    }

    return { current, deltaLP, note, noHistoryYet };
  } catch (e) {
    return { current: null, deltaLP: null, note: `Rank data unavailable: ${e.message}` };
  }
}

// Berechnet die Bilanz + Matchups + KDA/CS + Recent Games fuer mehrere
// Champions in einem einzigen Durchlauf durch die Match-Liste. Laeuft als
// Hintergrund-Job, damit das Frontend per Polling einen echten
// Live-Fortschritt anzeigen kann, statt auf einen einzigen, potenziell
// minutenlangen Request zu warten.
async function runSummaryBatch(jobId, { puuid, champions, since, startTime, mainRole, secondRole }) {
  try {
    const matchIds = await getAllMatchIds(
      puuid,
      { queueId: RANKED_SOLO_QUEUE_ID, startTime },
      config.apiKey,
      REGION
    );
    updateProgress(jobId, 0, matchIds.length);

    const buckets = {};
    const roleByKey = {};
    champions.forEach(c => {
      buckets[c.key] = createBucket();
      roleByKey[c.key] = c.role || '';
    });

    let processed = 0;
    // Ueber ALLE Ranked-Solo-Spiele seit "since" gezaehlt, unabhaengig vom
    // gespielten Champion - ergaenzt die Champion-gefilterten Buckets unten
    // um eine Account-Gesamtbilanz (relevant bei Autofill auf andere Champs).
    let overallWins = 0;
    let overallLosses = 0;
    const overallGames = []; // fuer Win/Loss-Streaks - {win, gameCreation}
    // Main/Second/Fill-Aufschluesselung (explizite Nutzeranfrage, 2026-09-30):
    // wie oft wurde tatsaechlich in der Hauptrolle, der festgelegten
    // Zweitrolle, oder in einer ganz anderen ("Fill") Rolle gespielt - unab-
    // haengig vom Champion. Ein Spieler kann natuerlich trotzdem eine andere
    // Rolle picken als vereinbart - zaehlt dann bewusst als Fill, das ist
    // sein eigenes Problem, wenn er die Challenge nicht ernst nimmt.
    const roleBreakdown = { main: 0, second: 0, fill: 0 };
    // Feinere Aufteilung fuer das Rollen-Balkendiagramm (Overview-Mini-
    // Version + role.html, explizite Nutzeranfrage 2026-09-30): Main Role
    // mit einem der 3 Pool-Champs ("Ponys") vs. Main Role mit anderem Champ,
    // Second Role (jeder Champ - dort ist kein Pool festgelegt) und Off Role.
    // Pro Kategorie Wins/Losses und die gespielten Champs mit eigener Bilanz.
    const poolKeys = new Set(champions.map(c => String(c.key)));
    const roleStats = {
      mainPony: { wins: 0, losses: 0, champs: {} },
      mainOther: { wins: 0, losses: 0, champs: {} },
      second: { wins: 0, losses: 0, champs: {} },
      off: { wins: 0, losses: 0, champs: {} }
    };
    const riotId = await resolveRiotId(puuid, config.apiKey);
    const xpGames = []; // fuer progression.creditMatches() am Ende

    for (const matchId of matchIds) {
      const match = await getMatch(matchId, config.apiKey, REGION);
      processed += 1;
      updateProgress(jobId, processed, matchIds.length);

      const { me, opponent } = findMeAndOpponent(match, puuid, riotId);
      if (!me || isRemake(me)) continue;

      if (me.win) overallWins += 1; else overallLosses += 1;
      overallGames.push({ win: me.win, gameCreation: match.info.gameCreation });

      if (mainRole && me.teamPosition === mainRole) roleBreakdown.main += 1;
      else if (secondRole && me.teamPosition === secondRole) roleBreakdown.second += 1;
      else roleBreakdown.fill += 1;

      const myKey = String(me.championId);

      const category = (mainRole && me.teamPosition === mainRole)
        ? (poolKeys.has(myKey) ? 'mainPony' : 'mainOther')
        : (secondRole && me.teamPosition === secondRole) ? 'second' : 'off';
      const cat = roleStats[category];
      if (me.win) cat.wins += 1; else cat.losses += 1;
      if (!cat.champs[myKey]) {
        const info = championByKey.get(myKey);
        cat.champs[myKey] = { key: myKey, id: info ? info.id : '', name: info ? info.name : (me.championName || myKey), wins: 0, losses: 0 };
      }
      if (me.win) cat.champs[myKey].wins += 1; else cat.champs[myKey].losses += 1;

      xpGames.push({
        matchId,
        puuid,
        gameCreation: match.info.gameCreation,
        category: { mainPony: 'poolChamp', mainOther: 'sameRoleOther', second: 'secondRole', off: 'offRole' }[category],
        win: me.win,
        kills: me.kills,
        deaths: me.deaths,
        assists: me.assists,
        champId: cat.champs[myKey].id,
        champName: cat.champs[myKey].name,
        // fuer die Quests (v5.17.0)
        stats: {
          role: me.teamPosition || '',
          duration: match.info.gameDuration || 0,
          cs: (me.totalMinionsKilled || 0) + (me.neutralMinionsKilled || 0),
          damage: me.totalDamageDealtToChampions || 0,
          dragons: me.dragonKills || 0,
          epic: (me.baronKills || 0) + ((me.challenges && me.challenges.riftHeraldTakedowns) || 0) + ((me.challenges && me.challenges.voidMonsterKill) || 0),
          soloKills: (me.challenges && me.challenges.soloKills) || 0,
          vision: me.visionScore || 0,
          controlWards: me.visionWardsBoughtInGame || 0,
          kp: (me.challenges && me.challenges.killParticipation) || 0
        }
      });

      const bucket = buckets[myKey];
      if (!bucket) continue; // nicht einer der gesuchten Champions

      const role = roleByKey[myKey];
      if (role && me.teamPosition !== role) continue; // andere Rolle gespielt

      addMatchToBucket(bucket, {
        matchId,
        me,
        opponent,
        championByKey,
        gameCreation: match.info.gameCreation,
        gameDuration: match.info.gameDuration
      });
    }

    const byChampion = {};
    champions.forEach(c => {
      byChampion[c.key] = finalizeBucket(buckets[c.key]);
    });

    const rank = await buildRankOverview(puuid, since ? startTime * 1000 : null);

    // Solange wir noch keinen zweiten Snapshot haben, gibt es keinen echten
    // Delta-Wert. Riot liefert pro Match kein LP-Delta (haengt von MMR,
    // Promo, Erstsieg-Bonus, Aegis-Doppel-LP, AFK-Mitigation usw. ab), daher
    // keine Einzelzahl vortaeuschen, sondern eine Spanne aus typischen
    // Bandbreiten (normal ca. 14-26 LP pro Spiel, ohne Sonderfaelle).
    // Sobald ein echter zweiter Snapshot existiert, wird automatisch der
    // echte, exakte Wert genutzt statt dieser Schaetzung.
    if (rank.noHistoryYet) {
      const WIN_LP_LOW = 14;
      const WIN_LP_HIGH = 26;
      const LOSS_LP_LOW = -26; // schlechtester Fall: hoher Verlust pro Loss
      const LOSS_LP_HIGH = -14; // bester Fall: niedriger Verlust pro Loss

      rank.deltaLPRange = {
        min: Math.round(overallWins * WIN_LP_LOW + overallLosses * LOSS_LP_LOW),
        max: Math.round(overallWins * WIN_LP_HIGH + overallLosses * LOSS_LP_HIGH)
      };
      rank.isEstimate = true;
    }

    const streaks = computeStreaks(overallGames);

    // XP erst nach dem vollstaendigen Scan gutschreiben - jedes Spiel nur
    // einmal (Ledger in progression.js), egal wie oft gescannt wird.
    let xpCredited = [];
    try {
      xpCredited = progression.creditMatches(xpGames);
      // Quests (v5.17.0): erledigte Daily/Weekly Quests bringen XP (keine Coins)
      progression.creditQuests({
        challengeActive: true,
        role: mainRole,
        champions: champions.map(c => {
          const info = championByKey.get(String(c.key));
          return { id: info ? info.id : (c.id || ''), name: info ? info.name : (c.name || '') };
        })
      });
      if (rank.current) {
        const startSnapshot = findSnapshotAtOrBefore(readHistory(puuid), startTime * 1000);
        progression.creditLp({
          puuid,
          currentLP: toComparableLP(rank.current.tier, rank.current.rank, rank.current.leaguePoints),
          baselineLP: startSnapshot ? toComparableLP(startSnapshot.tier, startSnapshot.rank, startSnapshot.leaguePoints) : null
        });
      }
    } catch (e) {
      console.error('XP credit failed:', e.message);
    }

    // Champs pro Kategorie als Liste, meistgespielt zuerst (bei Gleichstand
    // mehr Wins zuerst).
    for (const cat of Object.values(roleStats)) {
      cat.champs = Object.values(cat.champs).sort((a, b) =>
        (b.wins + b.losses) - (a.wins + a.losses) || b.wins - a.wins);
    }

    completeJob(jobId, {
      since,
      queue: RANKED_SOLO_QUEUE_ID,
      totalMatchesScanned: matchIds.length,
      byChampion,
      streaks,
      roleBreakdown,
      roleStats,
      xpCredited,
      overall: {
        wins: overallWins,
        losses: overallLosses,
        totalGames: overallWins + overallLosses
      },
      rank
    });
  } catch (e) {
    failJob(jobId, e.message);
  }
}

app.post('/api/summary-batch/start', requireApiKey, (req, res) => {
  const { puuid, champions, since, mainRole, secondRole } = req.body || {};
  if (!puuid || !champions) {
    return res.status(400).json({ error: 'puuid and champions are required.' });
  }

  if (!Array.isArray(champions) || champions.length === 0) {
    return res.status(400).json({ error: 'At least one champion is required.' });
  }

  // Doppelte Keys (gleicher Champion mehrfach ausgewaehlt) zusammenfassen,
  // letzte gesetzte Rolle gewinnt.
  const byKey = new Map();
  champions.forEach(c => {
    if (c && c.key) byKey.set(String(c.key), { key: String(c.key), role: c.role || '' });
  });
  const dedupedChampions = [...byKey.values()];

  // "since" ist Pflicht (siehe /api/summary weiter oben fuer die Begruendung)
  // - ohne Challenge-Start liefe dieser Batch-Job unscoped und potenziell
  // minutenlang im Hintergrund weiter, selbst wenn zwischenzeitlich auf Seite
  // 1 eine neue Challenge gestartet wird.
  if (!since) {
    return res.status(400).json({ error: 'A "since" timestamp is required - start a challenge first.' });
  }
  const startTime = Math.floor(new Date(since).getTime() / 1000);
  if (Number.isNaN(startTime)) {
    return res.status(400).json({ error: 'Invalid date for "since".' });
  }

  const jobId = createJob();
  runSummaryBatch(jobId, {
    puuid,
    champions: dedupedChampions,
    since,
    startTime,
    mainRole: mainRole || '',
    secondRole: secondRole || ''
  });
  res.json({ jobId });
});

app.get('/api/summary-batch/status/:jobId', (req, res) => {
  const job = getJob(req.params.jobId);
  if (!job) {
    return res.status(404).json({ error: 'Job not found (server may have restarted).' });
  }
  res.json({
    status: job.status,
    processed: job.processed,
    total: job.total,
    result: job.status === 'done' ? job.result : undefined,
    error: job.status === 'error' ? job.error : undefined
  });
});

// Wie runSummaryBatch(), aber sammelt statt Matchup-Statistiken die rohen
// Achievement-Kennzahlen (Kills/CS/Gold/Multikills/Vision/... - siehe
// server/lib/achievements.js) ueber ALLE Ranked-Solo-Matches seit "since",
// account-weit (NICHT auf Champion-Pool/Rolle gescopt - explizite
// Nutzeranfrage 2026-09-26: Trophies sollen immer den tatsaechlich besten
// erreichten Stat zeigen, auch aus Autofill-Spielen auf anderen Champions/
// Rollen, statt hinter dem in "overall" auf der Overview-Seite gezeigten
// Account-Wert zurueckzubleiben - z.B. eine 6er Win-Streak zaehlt auch dann,
// wenn 2 der Spiele nicht auf dem OTP-Pool/in der gewaehlten Rolle waren).
// Fuer Top zusaetzlich ein Timeline-API-Call pro Match, um "echt solo"
// zerstoerte Tuerme zu erkennen (siehe [[achievements-trophies-design]]).
// Kern der Trophy-Berechnung, gemeinsam genutzt vom normalen Achievement-Job
// (Trophies-Seite) und vom Abschluss einer Challenge beim Reset (siehe
// /api/challenge-history/close) - letzterer braucht die FRISCHEN Zahlen,
// nicht den zuletzt auf der Trophies-Seite angezeigten Stand.
async function computeAchievementProgress({ puuid, since, startTime, role, challengeLevel, lpGoal }, onProgress = () => {}) {
  const matchIds = await getAllMatchIds(
    puuid,
    { queueId: RANKED_SOLO_QUEUE_ID, startTime },
    config.apiKey,
    REGION
  );
  onProgress(0, matchIds.length);

  const acc = createAchievementAccumulator();
  const riotId = await resolveRiotId(puuid, config.apiKey);

  let processed = 0;
  for (const matchId of matchIds) {
    const match = await getMatch(matchId, config.apiKey, REGION);
    processed += 1;
    onProgress(processed, matchIds.length);

    const { me } = findMeAndOpponent(match, puuid, riotId);
    if (!me || isRemake(me)) continue;

    addMatchToAchievementAccumulator(acc, me, match);

    if (role === 'TOP') {
      try {
        const timeline = await getMatchTimeline(matchId, config.apiKey, REGION);
        addSoloTowerKillsFromTimeline(acc, timeline, me.participantId);
      } catch (e) {
        // Timeline-Fehler sollen den restlichen Achievement-Fortschritt
        // nicht kippen - Solo-Turm-Trophies bleiben fuer dieses Match dann
        // einfach unveraendert statt den ganzen Job scheitern zu lassen.
      }
    }
  }

  let currentRank = null;
  try {
    const entries = await getLeagueEntriesByPuuid(puuid, config.apiKey, PLATFORM);
    const solo = entries.find(e => e.queueType === 'RANKED_SOLO_5x5');
    if (solo) currentRank = { tier: solo.tier, rank: solo.rank, leaguePoints: solo.leaguePoints };
  } catch (e) {
    // Ohne aktuellen Rang faellt computeErwarteteSpiele() auf den 20er-
    // Mindestwert zurueck - kein harter Fehler noetig.
  }

  const erwarteteSpiele = computeErwarteteSpiele(currentRank, lpGoal);
  const tier = (challengeLevel || 'normal').toLowerCase();
  const finalizedState = loadFinalizedState(puuid, since);
  const progress = computeAllTrophyProgress(acc, { tier, erwarteteSpiele, role, currentRank, lpGoal, finalizedState });
  return { acc, erwarteteSpiele, tier, finalizedState, progress };
}

async function runAchievementsBatch(jobId, { puuid, since, startTime, role, challengeLevel, lpGoal }) {
  try {
    const { acc, erwarteteSpiele, tier, finalizedState, progress } = await computeAchievementProgress(
      { puuid, since, startTime, role, challengeLevel, lpGoal },
      (done, total) => updateProgress(jobId, done, total)
    );

    if (progress.newlyFinalizedIds.length > 0) {
      const merged = { ...finalizedState };
      // Neu finalisierte Trophies werden JETZT, unter der aktuell
      // geltenden RULES_VERSION bestaetigt - koennen also per Definition
      // nie "veraltet" sein.
      for (const id of progress.newlyFinalizedIds) merged[id] = RULES_VERSION;
      saveFinalizedState(puuid, since, merged);
    }

    // Bereits frueher finalisierte Trophies (aus finalizedState, VOR diesem
    // Lauf geladen) gelten als veraltet, wenn ihre gespeicherte Version nicht
    // mehr der aktuell im Code hinterlegten RULES_VERSION entspricht - z.B.
    // weil ein spaeteres Update die Zielzahlen/das Roster geaendert hat,
    // waehrend eine Challenge bereits lief. Siehe auch
    // /api/achievements/rules-status fuer den gleichen Check ohne vollen
    // Match-Scan (genutzt beim "Reset Challenge"-Warnhinweis).
    const rulesUpToDate = Object.values(finalizedState).every(v => v === RULES_VERSION);

    // Neu freigeschaltete Trophies als Activity-Ereignis merken (v6.3.0)
    try { trophyEvents.record(puuid, since, progress); } catch (e) {}

    completeJob(jobId, {
      erwarteteSpiele,
      tier,
      totalGamesScanned: acc.totalGames,
      rulesUpToDate,
      ...progress
    });
  } catch (e) {
    failJob(jobId, e.message);
  }
}

// Leichtgewichtiger Check, ob die bereits FINALISIERTEN Ø-Trophies einer
// laufenden Challenge noch zur aktuell geltenden RULES_VERSION passen - nur
// ein lokaler Datei-Read, kein Riot-API-Call/Match-Scan, deshalb ohne
// requireApiKey nutzbar. Wird vom "Reset Challenge"-Button auf Seite 1
// benutzt, um vor dem Reset gezielt zu warnen, wenn sich die Trophy-Regeln
// seit Challenge-Start geaendert haben (siehe [[achievements-trophies-design]]).
app.get('/api/achievements/rules-status', (req, res) => {
  const { puuid, since } = req.query;
  if (!puuid || !since) {
    return res.status(400).json({ error: 'puuid and since are required.' });
  }
  const finalizedState = loadFinalizedState(puuid, since);
  const finalizedIds = Object.keys(finalizedState);
  const rulesUpToDate = finalizedIds.every(id => finalizedState[id] === RULES_VERSION);
  res.json({ rulesUpToDate, hasFinalizedTrophies: finalizedIds.length > 0 });
});

// ----- XP / Level / Quests (v5.0.0, provisorisch - siehe
// server/lib/progression.js). Rein lokal, kein requireApiKey. -----

function progressionContext(src) {
  let champions = [];
  try { champions = JSON.parse(src.champions || '[]'); } catch (e) {}
  return {
    role: src.role || '', challengeLevel: src.challengeLevel || '', champions: Array.isArray(champions) ? champions : [],
    // v6.0: Quests + Pass nur mit laufender Challenge des aktiven Summoners
    challengeActive: !!activeChallenge().run,
    // v6.13.0: Arena-Challenge des aktiven Summoners haelt den Pass ebenfalls aktiv
    arenaActive: (() => { const { acc } = activeChallenge(); return !!(acc && challengeRuns.getRun(challengeRuns.runKey(acc.puuid, 'arena'))); })()
  };
}

app.get('/api/progression', (req, res) => {
  res.json(progression.getOverview(progressionContext(req.query)));
});

app.post('/api/progression/reroll', (req, res) => {
  const result = progression.rerollDaily(progressionContext(req.body || {}));
  res.status(result.ok ? 200 : 400).json(result);
});

// Spielerprofil (profile.html): Lebenszeit-Stats ueber alle Challenges -
// Challenges/Trophies aus der Challenge History, Spiele/XP aus dem
// Progression-Ledger. Rein lokal.
// Alte Spiele ohne Summoner (vor v6.7.0) zuordnen: bei nur einem Account
// alles diesem, sonst ueber die zwischengespeicherten Match-Daten (puuid oder
// Riot-ID, falls sich die puuid geaendert hat). Nicht zuordenbar = 'unknown'.
function backfillSummoners() {
  const accs = cloud.linkedRiotAccounts();
  if (!accs.length) return;
  const byPuuid = new Set(accs.map(a => a.puuid));
  const byName = new Map(accs.map(a => [`${String(a.game_name).toLowerCase()}#${String(a.tag_line).toLowerCase()}`, a.puuid]));
  progression.assignSummoners(e => {
    if (accs.length === 1) return accs[0].puuid;
    if (!e.matchId) return null;
    try {
      const m = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, `${e.matchId}.json`), 'utf-8'));
      for (const p of (m.info && m.info.participants) || []) {
        if (byPuuid.has(p.puuid)) return p.puuid;
        const k = `${String(p.riotIdGameName || '').toLowerCase()}#${String(p.riotIdTagline || '').toLowerCase()}`;
        if (byName.has(k)) return byName.get(k);
      }
    } catch (err) { /* nicht im Cache */ }
    return null;
  });
}
function buildProfileStats(puuid) {
  backfillSummoners();
  const entries = puuid ? listHistoryEntries(puuid) : [];
  const goalReached = e => Array.isArray(e.trophies) && e.trophies.some(t => t.id === 'goal-reached' && t.unlocked);
  const best = entries.reduce((b, e) => (!b || (e.unlockedCount || 0) > (b.unlockedCount || 0) ? e : b), null);
  return {
    ...progression.getLifetimeStats(puuid),
    challenges: {
      started: entries.length,
      finished: entries.filter(e => e.until).length,
      goalsReached: entries.filter(goalReached).length,
      trophies: entries.reduce((n, e) => n + (e.unlockedCount || 0), 0),
      platinum: entries.filter(e => e.platinumUnlocked).length,
      bestTrophies: best ? best.unlockedCount || 0 : 0,
      firstStarted: entries.length ? entries[entries.length - 1].since : null // listEntries: neueste zuerst
    },
    // v6.13.0: Arena-Widgets - nur Spiele aus Arena-Challenges + Titel
    arena: puuid ? { ...progression.arenaLifetime(puuid), titles: arenaStats.titles(puuid), rank: arenaRankView(puuid) } : null
  };
}
// Welcher Summoner die Profil-Stats liefert (v6.7.1, Nutzer): die Wahl im
// Profil-Editor; ohne (gueltige) Wahl der oben aktive. preview = Vorschau im
// Editor vor dem Speichern (muss ein eigener Account sein).
function statsSummoner(preview) {
  const accs = cloud.linkedRiotAccounts();
  const pick = id => accs.find(a => a.puuid === id);
  const acc = pick(preview) || pick(progression.getProfileStatsPuuid()) || cloud.activeRiotAccount() || accs[0] || null;
  return { acc, accounts: accs.map(a => ({ puuid: a.puuid, name: `${a.game_name}#${a.tag_line}` })) };
}
app.get('/api/profile-stats', (req, res) => {
  const { acc, accounts } = statsSummoner(req.query.preview);
  // v6.33.0: Testinstanz ohne verknuepften Summoner -> Demo-Arena-Daten (nur TTP_TEST_NO_PUSH)
  const puuid = acc ? acc.puuid : (process.env.TTP_TEST_NO_PUSH && arenaRank.read(DEMO_ARENA).since ? DEMO_ARENA : '');
  res.json({ ...buildProfileStats(puuid), statsSummoner: acc ? { puuid, name: `${acc.game_name}#${acc.tag_line}` } : null, statsAccounts: accounts });
});
app.post('/api/profile/stats-summoner', (req, res) => {
  const puuid = (req.body || {}).puuid || null;
  if (puuid && !cloud.linkedRiotAccounts().some(a => a.puuid === puuid)) return res.status(400).json({ error: 'That summoner is not linked to your profile.' });
  res.json(progression.setProfileStatsPuuid(puuid));
});

// Eigene Ereignisse: Spiele, LP-Bank, Level-Ups + Trophies der laufenden Challenge
function myActivity(puuid, run) {
  const base = progression.getRecentActivity(12);
  const tr = puuid ? trophyEvents.summary(puuid, run ? run.since : null) : null;
  const trophies = tr ? tr.events.map(e => ({ kind: 'trophy', at: e.at, name: e.name })) : [];
  return [...base, ...trophies].sort((a, b) => b.at - a.at).slice(0, 12);
}
// Laufende Challenge fuers Freundesprofil (v6.3.0)
function challengeSummary(puuid, run) {
  const entry = listHistoryEntries(puuid).find(e => e.since === run.since) || null;
  const tr = trophyEvents.summary(puuid, run.since);
  return {
    since: run.since, level: run.level, mainRole: run.mainRole, secondRole: run.secondRole,
    champions: run.champions.map(c => ({ id: c.id, name: c.name })),
    lpGoal: run.lpGoalTier ? { tier: run.lpGoalTier, division: run.lpGoalDivision, lp: run.lpGoalLp } : null,
    startRank: entry && entry.startRankTier ? { tier: entry.startRankTier, rank: entry.startRankDivision, leaguePoints: entry.startRankLp } : null,
    trophies: tr && tr.unlockedCount !== null ? { unlocked: tr.unlockedCount, total: tr.totalCount } : (entry ? { unlocked: entry.unlockedCount || 0, total: entry.totalCount || 21 } : null)
  };
}
// Laufende Arena-Challenge fuers Freundesprofil (v6.13.0) - ohne Riot-Abruf,
// nur aus dem gespeicherten Lauf. Verdeckte Champions werden nicht verraten.
function arenaSummary(puuid) {
  const run = challengeRuns.getRun(challengeRuns.runKey(puuid, 'arena'));
  if (!run) return null;
  const done = Object.keys(run.won || {});
  const count = run.variant === 'ultimate' ? done.length : done.filter(k => (run.pool || []).includes(k)).length;
  const target = (arena.VARIANTS[run.variant] || {}).target || null; // null = alle (Ultimate)
  return { variant: run.variant, since: run.since, count, target };
}
// Aktiver Summoner + laufende Challenge (v6.3.0) - fuer den Hintergrund-
// Refresh im Hauptprozess, der vorher den localStorage des Fensters las.
app.get('/api/challenge/active', (req, res) => {
  const acc = cloud.activeRiotAccount();
  const run = acc ? challengeRuns.getRun(acc.puuid) : null;
  res.json({ puuid: acc ? acc.puuid : null, run });
});
app.get('/api/activity/mine', (req, res) => {
  const acc = cloud.activeRiotAccount();
  const puuid = acc ? acc.puuid : '';
  res.json({ events: myActivity(puuid, puuid ? challengeRuns.getRun(puuid) : null).filter(e => e.kind === 'levelup' || e.kind === 'trophy') });
});

// ===== Freunde (v6.1.0, lib/cloud.js + supabase/005-friends.sql) =====
// Momentaufnahme fuers Freundesprofil: dieselben Daten wie die eigene
// Profilseite + Theme, Rang (letzter LP-Verlauf-Punkt) und Champion-Pool.
app.post('/api/public-profile/publish', cloudRoute(async req => {
  const acc = cloud.activeRiotAccount();
  const puuid = acc ? acc.puuid : '';
  // Stats + Rang vom im Profil gewaehlten Summoner, Challenge/Pool vom aktiven
  const sAcc = statsSummoner().acc;
  const sPuuid = sAcc ? sAcc.puuid : '';
  const last = sPuuid ? readHistory(sPuuid).slice(-1)[0] : null;
  const run = puuid ? challengeRuns.getRun(puuid) : null;
  const body = req.body || {};
  return cloud.publishProfile({
    stats: buildProfileStats(sPuuid),
    rank: last ? { tier: last.tier, rank: last.rank, leaguePoints: last.leaguePoints } : null,
    pool: run ? { champions: run.champions.map(c => ({ id: c.id, name: c.name })), mainRole: run.mainRole } : null,
    activity: myActivity(puuid, run),
    challenge: run ? challengeSummary(puuid, run) : null,
    // v6.13.0: laufende Arena-Challenge des aktiven Summoners
    arenaChallenge: puuid ? arenaSummary(puuid) : null,
    theme: typeof body.theme === 'string' ? body.theme.slice(0, 40) : 'classic',
    // fuer wen die Spiel-Statistiken gelten (Freunde sehen den gewaehlten Summoner)
    summoner: sAcc ? `${sAcc.game_name}#${sAcc.tag_line}` : null
  });
}));
app.get('/api/friends', cloudRoute(async () => cloud.listFriends()));
app.get('/api/friends/activity', cloudRoute(async () => ({ events: await cloud.friendsActivity() })));
app.get('/api/friends/search', cloudRoute(async req => ({ users: await cloud.searchUsers(req.query.q) })));
app.post('/api/friends/request', cloudRoute(async req => cloud.sendFriendRequest((req.body || {}).userId)));
app.post('/api/friends/accept', cloudRoute(async req => cloud.acceptFriendRequest((req.body || {}).id)));
app.post('/api/friends/remove', cloudRoute(async req => cloud.removeFriendship((req.body || {}).id)));
app.get('/api/friends/profile', cloudRoute(async req => cloud.getFriendProfile(String(req.query.id || ''))));
// Booster verschenken (v6.6.0)
app.post('/api/gifts/send', cloudRoute(async req => cloud.sendBoosterGift(req.body || {})));
app.post('/api/gifts/claim', cloudRoute(async () => cloud.claimBoosterGifts()));
app.get('/api/gifts/pending', cloudRoute(async () => ({ pending: cloud.getPendingGifts() })));
// Sticker tauschen (v6.6.0)
app.get('/api/trades', cloudRoute(async () => cloud.listTrades()));
app.post('/api/trades/create', cloudRoute(async req => cloud.createTrade(req.body || {})));
app.post('/api/trades/decide', cloudRoute(async req => cloud.decideTrade(String((req.body || {}).id || ''), String((req.body || {}).decision || ''))));
app.post('/api/trades/warnings', cloudRoute(async req => ({ warnings: cloud.tradeWarnings((req.body || {}).items) })));
// Chat (v6.23.0): Verlauf mit einer Person (after = nur neuere) und Senden
app.get('/api/chat', cloudRoute(async req => cloud.chatHistory(String(req.query.with || ''), req.query.after)));
app.post('/api/chat/send', cloudRoute(async req => cloud.sendChat({ to: String((req.body || {}).to || ''), body: (req.body || {}).body })));
// Live-Hinweise an die Seiten (Server-Sent Events): zurzeit "gifts" = Anzahl
// offener geschenkter Booster; leuchtet sofort, wenn ein Freund etwas schickt.
app.get('/api/events', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders();
  const send = n => res.write(`data: ${JSON.stringify(n)}\n\n`);
  send(cloud.getNotices());
  const off = cloud.onGiftsChange(send);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { off(); clearInterval(ping); });
});

// Cosmetics ausruesten (nur eigene) - id null = ablegen.
// Shop (v5.13.0, provisorisch): rotierende Angebote + taegliches Gluecksrad
app.get('/api/shop', (req, res) => {
  res.json(progression.getShopState());
});
// Consumables (v5.18.0): Tagesplatz kaufen = sofort einsetzen
app.post('/api/shop/consumable', (req, res) => {
  const { slot, choice } = req.body || {};
  const result = progression.buyConsumable(Number(slot), choice || null, progressionContext(req.body || {}));
  res.status(result.ok ? 200 : 400).json(result);
});
// Booster & Album (v5.29.0)
app.get('/api/album', (req, res) => res.json(progression.getAlbum()));
// Promo-Sticker (v6.18.0): verdiente Promos werden zu Promo-Packs, im Album
// geoeffnet. Arena-Titel aller verknuepften Summoner zaehlen fuers Konto.
// v6.33.0: Demo-Summoner nur in Testinstanzen (TTP_TEST_NO_PUSH) - keine Riot-Abfragen,
// Rang-Daten werden lokal eingespielt (scripts/test-account.js arena ...)
const DEMO_ARENA = 'ttp-demo-arena';
const isDemoArena = puuid => !!process.env.TTP_TEST_NO_PUSH && puuid === DEMO_ARENA;
function arenaPuuids() {
  let list = [];
  try { list = cloud.linkedRiotAccounts().map(a => a.puuid); } catch (e) {}
  if (process.env.TTP_TEST_NO_PUSH) list.push(DEMO_ARENA);
  return list;
}
// Rang-Ansicht + Split-Truhen (einmal je Split und Konto)
function arenaRankView(puuid) {
  const v = arenaRank.view(puuid);
  const claimed = progression.splitRewardsClaimed();
  STICKERS.refreshSets();
  const sets = STICKERS.SETS.filter(st => st.released).map(st => ({ id: st.id, name: st.name }));
  v.rewards = { perRank: progression.SPLIT_BOOSTERS_PER_RANK, sets, claimed: Object.fromEntries(Object.entries(claimed).map(([k, c]) => [k, { at: c.at, total: (c.per || 0) * (c.sets || []).length }])) };
  return v;
}
function promoCtx() {
  const titles = new Set();
  try { cloud.linkedRiotAccounts().forEach(a => arenaStats.titles(a.puuid).forEach(t => { if (t.at) titles.add(t.id); })); } catch (e) {}
  const arenaLadder = arenaPuuids().reduce((m, p) => Math.max(m, arenaRank.bestTier(p)), 0);
  return { arenaTitles: [...titles], arenaLadder };
}
app.get('/api/promos', (req, res) => res.json(progression.getPromos(promoCtx())));
app.post('/api/promos/open', (req, res) => {
  const r = progression.openPromoPack(promoCtx());
  res.status(r.ok ? 200 : 400).json(r);
});
app.post('/api/boosters/buy', (req, res) => {
  const { set, qty } = req.body || {};
  const result = progression.buyBooster(set || 'base', qty);
  res.status(result.ok ? 200 : 400).json(result);
});
// Dupes-Sammlung: Doppelte verkaufen { set, rarity, keep } (v6.6.0)
app.post('/api/stickers/sell-dupes', (req, res) => {
  const result = progression.sellDupes(req.body || {});
  res.status(result.ok ? 200 : 400).json(result);
});
// LP-Bank-Gutschein -> 1 regulaerer Booster (v6.6.0)
app.post('/api/boosters/redeem', (req, res) => {
  const result = progression.redeemBoosterVoucher((req.body || {}).set || 'base');
  res.status(result.ok ? 200 : 400).json(result);
});
// Neues Set: Gratis-Booster zum Release (v6.9.0)
app.get('/api/sets/release', (req, res) => res.json(progression.releaseGiftsPending()));
app.post('/api/sets/release/signup', (req, res) => {
  const result = progression.signUpRelease((req.body || {}).set);
  res.status(result.ok ? 200 : 400).json(result);
});
app.post('/api/sets/release/seen', (req, res) => {
  const result = progression.markReleaseSeen((req.body || {}).set, (req.body || {}).kind);
  res.status(result.ok ? 200 : 400).json(result);
});
app.post('/api/sets/release/claim', (req, res) => {
  const result = progression.claimReleaseGift((req.body || {}).set);
  res.status(result.ok ? 200 : 400).json(result);
});
// Album-Reiter: neu erhaltene Booster seit dem letzten Album-Besuch (v6.6.0)
app.get('/api/boosters/new', (req, res) => res.json({ newBoosters: progression.newBoostersCount() }));
app.post('/api/boosters/seen', (req, res) => res.json(progression.markBoostersSeen()));
app.post('/api/boosters/open', (req, res) => {
  const { set, count } = req.body || {};
  const result = progression.openBoosters(set || 'base', count);
  res.status(result.ok ? 200 : 400).json(result);
});

// Pass-Coins selbst abholen (v5.25.0): { tier } | { overflow: true } | { all: true }
app.post('/api/pass/claim', (req, res) => {
  const result = progression.claimPassCoins(req.body || {});
  res.status(result.ok ? 200 : 400).json(result);
});

app.post('/api/shop/buy', (req, res) => {
  const result = progression.buyShopItem((req.body || {}).id, !!(req.body || {}).voucher);
  res.status(result.ok ? 200 : 400).json(result);
});
app.post('/api/shop/buff/discard', (req, res) => {
  const result = progression.discardBuff((req.body || {}).kind);
  res.status(result.ok ? 200 : 400).json(result);
});
app.get('/api/theme-access', (req, res) => {
  // v6.29.1 (user): without a signed-in account (e.g. the saved session couldn't be
  // restored at startup) progression is the empty local fallback state - answering
  // "no themes" there made every page reset the theme to Classic. 401 = don't check.
  if (!cloud.getCurrent()) return res.status(401).json({ error: 'Not signed in' });
  res.json(progression.themeAccess());
});

app.post('/api/shop/spin', (req, res) => {
  const result = progression.spinWheel();
  res.status(result.ok ? 200 : 400).json(result);
});

app.post('/api/cosmetics/equip', (req, res) => {
  const { type, id } = req.body || {};
  if (!type) return res.status(400).json({ error: 'type is required.' });
  const result = progression.equipCosmetic(type, id || null);
  // Profilbild (v6.1.0) gehoert zum oeffentlichen Profil -> auch online
  if (result.ok && type === 'avatar') cloud.setAvatar(id || null).catch(() => {});
  res.status(result.ok ? 200 : 400).json(result);
});

// Live-Spiel fuer die Overview (v5.7.0). Spectator liefert keine Rollen -
// der gegnerische Jungler ist am Smite (Summoner Spell 11) erkennbar, fuer
// andere Rollen zeigt die Overview einfach alle 5 Gegner.
const SMITE_SPELL_ID = 11;
app.get('/api/live-game', requireApiKey, async (req, res) => {
  const { puuid } = req.query;
  if (!puuid) return res.status(400).json({ error: 'puuid is required.' });
  try {
    const game = await getActiveGame(puuid, config.apiKey, PLATFORM);
    if (!game) return res.json({ inGame: false });
    const champ = p => {
      const info = championByKey.get(String(p.championId));
      return {
        key: String(p.championId),
        id: info ? info.id : '',
        name: info ? info.name : String(p.championId),
        smite: p.spell1Id === SMITE_SPELL_ID || p.spell2Id === SMITE_SPELL_ID,
        riotId: p.riotId || ''
      };
    };
    const me = game.participants.find(p => p.puuid === puuid);
    const myTeam = me ? me.teamId : null;
    res.json({
      inGame: true,
      queueId: game.gameQueueConfigId,
      gameStartTime: game.gameStartTime,
      gameLength: game.gameLength,
      me: me ? champ(me) : null,
      allies: game.participants.filter(p => p.teamId === myTeam && p.puuid !== puuid).map(champ),
      enemies: game.participants.filter(p => p.teamId !== myTeam).map(champ)
    });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// Profil-Layout (Widget-Raster auf profile.html) speichern.
app.post('/api/profile/layout', (req, res) => {
  const result = progression.saveProfileLayout((req.body || {}).layout);
  res.status(result.ok ? 200 : 400).json(result);
});

// "Reset Account Progress" in den Settings - NUR Level/XP/Quests/Pass,
// alles andere (Challenge, Trophies, Verlauf) bleibt.
app.post('/api/progression/reset', (req, res) => {
  progression.resetState();
  res.json({ ok: true });
});

// ----- Challenge History (siehe server/lib/challengeHistory.js fuer die
// vollen Semantik-Kommentare) - reine lokale Datei-Operationen, kein
// requireApiKey noetig fuer keinen dieser vier Endpunkte. -----

app.post('/api/challenge-history/start', (req, res) => {
  const {
    puuid, since, champions, role, challengeLevel, lpGoalTier, lpGoalDivision, lpGoalLp,
    startRankTier, startRankDivision, startRankLp
  } = req.body || {};
  if (!puuid || !since) {
    return res.status(400).json({ error: 'puuid and since are required.' });
  }
  const entry = startHistoryEntry(puuid, {
    since, champions, role, challengeLevel, lpGoalTier, lpGoalDivision, lpGoalLp,
    startRankTier, startRankDivision, startRankLp
  });
  res.json({ entry });
});

app.post('/api/challenge-history/update', (req, res) => {
  const {
    puuid, since, unlockedCount, totalCount, platinumUnlocked, trophies, ended,
    // Optional - nur genutzt, falls hier nachtraeglich ein Eintrag angelegt
    // werden muss (siehe updateEntry() in challengeHistory.js), weil "since"
    // noch keinen offenen Eintrag hat (z.B. eine Challenge, die schon lief,
    // bevor es die History ueberhaupt gab).
    champions, role, challengeLevel, lpGoalTier, lpGoalDivision, lpGoalLp,
    // Fuellt einen fehlenden Startrang nachtraeglich auf (siehe updateEntry()
    // - wird NUR gesetzt, wenn der Eintrag noch keinen hat), fuer Challenges
    // die vor v4.16.0 gestartet wurden.
    startRankTier, startRankDivision, startRankLp
  } = req.body || {};
  if (!puuid || !since) {
    return res.status(400).json({ error: 'puuid and since are required.' });
  }
  const entry = updateHistoryEntry(puuid, since, {
    unlockedCount, totalCount, platinumUnlocked, trophies, ended: Boolean(ended),
    // Unter welcher Trophy-Regelversion dieser Snapshot entstanden ist -
    // die History zeigt alte Challenges auch nach spaeteren Ziel-
    // Anpassungen weiter an, nur als "aeltere Trophy-Liste" markiert.
    rulesVersion: RULES_VERSION,
    champions, role, challengeLevel, lpGoalTier, lpGoalDivision, lpGoalLp,
    startRankTier, startRankDivision, startRankLp
  });
  noteDifficultyClear(entry);
  res.json({ entry });
});

// Schliesst eine Challenge beim "Reset Challenge" final ab. Rechnet die
// Trophies dafuer FRISCH aus den Matches nach (Match-Cache macht das schnell)
// statt den zuletzt auf der Trophies-Seite angezeigten Snapshot zu nehmen -
// der war oft veraltet (z.B. Win Streak 4/3 gespeichert, real 6/3) oder
// fehlte ganz, wenn die Trophies-Seite nie geoeffnet wurde, wodurch die
// Challenge als "0 Trophaeen" sogar komplett verworfen wurde. Nur wenn die
// Neuberechnung scheitert (kein Netz/API-Key), faellt es auf den
// mitgeschickten Snapshot zurueck. Loescht danach den finalisierten
// Ø-Trophy-Zustand - erst NACH der
// Berechnung, die ihn noch braucht.
app.post('/api/challenge-history/close', async (req, res) => {
  const {
    puuid, since, fallback,
    champions, role, challengeLevel, lpGoalTier, lpGoalDivision, lpGoalLp
  } = req.body || {};
  if (!puuid || !since) {
    return res.status(400).json({ error: 'puuid and since are required.' });
  }
  // Challenge ist ab jetzt beendet - sofort, nicht erst nach der Neuberechnung
  const activeRun = challengeRuns.getRun(puuid);
  if (activeRun && activeRun.since === new Date(since).toISOString()) challengeRuns.clearRun(puuid);
  const startTime = Math.floor(new Date(since).getTime() / 1000);
  let snapshot = fallback || null;
  let recomputed = false;
  if (config.apiKey && !Number.isNaN(startTime)) {
    try {
      const lpGoal = { tier: lpGoalTier, division: lpGoalDivision, lp: lpGoalLp };
      const { progress } = await computeAchievementProgress({ puuid, since, startTime, role, challengeLevel, lpGoal });
      snapshot = {
        unlockedCount: progress.unlockedCount,
        totalCount: progress.totalCount,
        platinumUnlocked: progress.platinumUnlocked,
        trophies: progress.trophies.map(({ id, name, current, target, percent, unlocked, locked, lockedFrom, maxDeaths }) => ({ id, name, current, target, percent, unlocked, locked, lockedFrom, maxDeaths }))
      };
      recomputed = true;
    } catch (e) {
      // Faellt auf den mitgeschickten Snapshot zurueck.
    }
  }
  const entry = updateHistoryEntry(puuid, since, {
    unlockedCount: snapshot ? snapshot.unlockedCount : 0,
    totalCount: snapshot ? snapshot.totalCount : 21,
    platinumUnlocked: snapshot ? snapshot.platinumUnlocked : false,
    trophies: snapshot ? snapshot.trophies : undefined,
    rulesVersion: RULES_VERSION,
    ended: true,
    champions, role, challengeLevel, lpGoalTier, lpGoalDivision, lpGoalLp
  });
  noteDifficultyClear(entry);
  clearFinalizedState(puuid);
  res.json({ entry, recomputed });
});

// Majestic-Freischaltung (v6.13.0): sobald eine Challenge geschafft ist
// (v6.17.0: LP-Ziel + alle Trophaeen, siehe entryCleared), zaehlt ihr Level
// als "geschafft" (am Account, siehe progression.recordDifficultyClears).
function noteDifficultyClear(entry) {
  try {
    if (entryCleared(entry) && entry.challengeLevel) progression.recordDifficultyClears('ttp', [entry.challengeLevel]);
  } catch (e) { /* nicht kritisch */ }
}

app.get('/api/challenge/difficulty-unlocks', (req, res) => {
  const mode = String(req.query.mode || 'ttp');
  // Backfill aus der lokalen History (Challenges vor v6.13.0) - schreibt nur bei Aenderung
  const view = mode === 'ttp'
    ? progression.recordDifficultyClears('ttp', clearedLevelsAllSummoners())
    : progression.getDifficultyUnlocks(mode);
  res.json(view);
});

app.get('/api/challenge-history/list', (req, res) => {
  const { puuid } = req.query;
  if (!puuid) {
    return res.status(400).json({ error: 'puuid is required.' });
  }
  res.json({ entries: listHistoryEntries(puuid), currentRulesVersion: RULES_VERSION });
});

app.post('/api/challenge-history/delete', (req, res) => {
  const { puuid, id } = req.body || {};
  if (!puuid || !id) {
    return res.status(400).json({ error: 'puuid and id are required.' });
  }
  const deleted = deleteHistoryEntry(puuid, id);
  res.json({ deleted });
});

app.post('/api/achievements/start', requireApiKey, (req, res) => {
  const { puuid, champions, since, role, challengeLevel, lpGoal } = req.body || {};
  if (!puuid || !champions || !Array.isArray(champions) || champions.length === 0) {
    return res.status(400).json({ error: 'puuid and champions are required.' });
  }

  let startTime = 0;
  if (since) {
    startTime = Math.floor(new Date(since).getTime() / 1000);
    if (Number.isNaN(startTime)) {
      return res.status(400).json({ error: 'Invalid date for "since".' });
    }
  }

  const jobId = createJob();
  runAchievementsBatch(jobId, {
    puuid,
    since,
    startTime,
    role: role || '',
    challengeLevel,
    lpGoal
  });
  res.json({ jobId });
});

app.get('/api/achievements/status/:jobId', (req, res) => {
  const job = getJob(req.params.jobId);
  if (!job) {
    return res.status(404).json({ error: 'Job not found (server may have restarted).' });
  }
  res.json({
    status: job.status,
    processed: job.processed,
    total: job.total,
    result: job.status === 'done' ? job.result : undefined,
    error: job.status === 'error' ? job.error : undefined
  });
});

// Verhindert, dass ein unerwarteter Fehler waehrend eines langen
// Match-Scans den ganzen Server stumm abstuerzen laesst - stattdessen
// wird der Fehler geloggt und der Server laeuft weiter.
// ===== Account-XP ohne Challenge (v6.0, Schritt 4) =====
// Jedes Ranked-Spiel des aktiven Summoners bringt Level-XP (+Coins), auch
// ohne laufende Challenge - aber keinen Pass und keine Quests. Spiele
// waehrend einer Challenge uebernimmt weiterhin der Challenge-Scan
// (summary-batch) mit seinen Kategorien und Pass-XP. Gescannt wird ab der
// Verknuepfung des Summoners, nicht rueckwirkend die ganze Historie.
function activeChallenge() {
  const acc = cloud.activeRiotAccount();
  const run = acc ? challengeRuns.getRun(acc.puuid) : null;
  return { acc, run };
}
let accountScanRunning = null;
async function runAccountScan() {
  const { acc, run } = activeChallenge();
  if (!acc || !config.apiKey) return { credited: 0, skipped: true };
  const startTime = Math.floor(new Date(acc.verified_at || acc.created_at).getTime() / 1000);
  if (Number.isNaN(startTime)) return { credited: 0, skipped: true };
  const matchIds = await getAllMatchIds(acc.puuid, { queueId: RANKED_SOLO_QUEUE_ID, startTime }, config.apiKey, REGION);
  const known = progression.creditedMatchIds();
  const runStart = run ? new Date(run.since).getTime() : null;
  const riotId = await resolveRiotId(acc.puuid, config.apiKey);
  const xpGames = [];
  for (const matchId of matchIds) {
    if (known.has(matchId)) continue;
    const match = await getMatch(matchId, config.apiKey, REGION);
    if (runStart !== null && match.info.gameCreation >= runStart) continue; // gehoert dem Challenge-Scan
    const { me } = findMeAndOpponent(match, acc.puuid, riotId);
    if (!me || isRemake(me)) continue;
    const info = championByKey.get(String(me.championId));
    xpGames.push({
      matchId,
      puuid: acc.puuid,
      gameCreation: match.info.gameCreation,
      category: 'noChallenge',
      pass: false,
      win: me.win,
      kills: me.kills,
      deaths: me.deaths,
      assists: me.assists,
      champId: info ? info.id : '',
      champName: info ? info.name : (me.championName || ''),
      stats: { role: me.teamPosition || '', duration: match.info.gameDuration || 0 }
    });
  }
  const added = xpGames.length ? progression.creditMatches(xpGames) : [];
  // v6.18.0: Promo-Pruefung im selben Takt - setzt den LP-Zaehlstart direkt nach
  // dem Update und legt neu verdiente Promo-Packs an, ohne dass man ins Album muss
  try { progression.getPromos(promoCtx()); } catch (e) { /* naechster Takt */ }
  // v6.19.0: Arena-Rang (auch ohne Arena-Challenge)
  try { await processArenaRank(acc.puuid); } catch (e) { /* naechster Takt */ }
  // v6.13.0: laufende Arena-Challenge im selben Takt mit abarbeiten
  if (challengeRuns.getRun(challengeRuns.runKey(acc.puuid, 'arena'))) {
    try { await processArena(acc.puuid); } catch (e) { /* naechster Takt */ }
  }
  return { credited: added.length };
}
app.post('/api/account-xp/scan', async (req, res) => {
  try {
    if (!accountScanRunning) accountScanRunning = runAccountScan().finally(() => { accountScanRunning = null; });
    res.json(await accountScanRunning);
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message });
  }
});

// ===== Online-Accounts (v5.33.0, server/lib/cloud.js) =====
const riotForCloud = {
  getAccount: (gameName, tagLine) => {
    if (!config.apiKey) { const e = new Error('No Riot API key set - add one in Settings first.'); e.status = 400; throw e; }
    return getAccountByRiotId(gameName, tagLine, config.apiKey, REGION);
  },
  getSummoner: puuid => getSummonerByPuuid(puuid, config.apiKey, PLATFORM),
  // v6.22.0: die Verknuepfung prueft der Server (Edge Function) - er braucht nur die Region
  platform: PLATFORM,
  region: REGION
};
function cloudRoute(fn) {
  return async (req, res) => {
    try { res.json(await fn(req)); } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
  };
}
app.get('/api/auth/me', cloudRoute(async () => {
  await cloud.restoreSession();
  const user = cloud.getCurrent();
  let riotAccounts = user ? await cloud.listRiotAccounts() : [];
  // v6.33.0: Testinstanz ohne Riot-Konto + eingespielte Arena-Demo -> Demo-Summoner
  // (nur lokal, nur TTP_TEST_NO_PUSH; scripts/test-account.js arena demo)
  if (user && !riotAccounts.length && process.env.TTP_TEST_NO_PUSH && arenaRank.read(DEMO_ARENA).since) {
    riotAccounts = [{ puuid: DEMO_ARENA, game_name: 'Arena Demo', tag_line: 'TEST', is_active: true }];
  }
  return { user, riotAccounts, connection: cloud.getConnection() };
}));
app.get('/api/cloud/status', cloudRoute(async () => cloud.getConnection()));
app.post('/api/cloud/recheck', cloudRoute(async () => ({ status: await cloud.checkConnection() })));
app.get('/api/auth/username-available', cloudRoute(async req => cloud.usernameAvailable(String(req.query.name || ''))));
app.post('/api/auth/signup', cloudRoute(async req => ({ user: await cloud.signUp(req.body || {}) })));
app.post('/api/auth/signin', cloudRoute(async req => ({ user: await cloud.signIn(req.body || {}) })));
app.post('/api/auth/signout', cloudRoute(async () => { await cloud.signOut(); return { ok: true }; }));
app.post('/api/auth/reset-password', cloudRoute(async req => { await cloud.requestPasswordReset((req.body || {}).email); return { ok: true }; }));
app.post('/api/auth/reset-password/complete', cloudRoute(async req => ({ user: await cloud.completePasswordReset(req.body || {}) })));
app.post('/api/auth/update', cloudRoute(async req => ({ user: await cloud.updateAccount(req.body || {}) })));
// Laufende Challenge pro Summoner (v6.0, lib/challengeRuns.js)
app.get('/api/challenge/run', cloudRoute(async req => {
  const puuid = String(req.query.puuid || '');
  if (!puuid) { const e = new Error('puuid is required.'); e.status = 400; throw e; }
  return { run: await cloud.getChallengeRun(puuid), known: !!challengeRuns.getRecord(puuid) };
}));
app.post('/api/challenge/run/set', cloudRoute(async req => {
  const { puuid, run } = req.body || {};
  if (!puuid || !run || !run.since) { const e = new Error('puuid and run.since are required.'); e.status = 400; throw e; }
  return { run: challengeRuns.setRun(puuid, run).run };
}));
app.post('/api/challenge/run/clear', cloudRoute(async req => {
  const { puuid } = req.body || {};
  if (!puuid) { const e = new Error('puuid is required.'); e.status = 400; throw e; }
  challengeRuns.clearRun(puuid);
  return { ok: true };
}));
// Einmalige Uebernahme aus dem localStorage (Stand von vor v6.0) - nur, wenn
// fuer den Summoner noch gar nichts bekannt ist.
app.post('/api/challenge/run/import', cloudRoute(async req => {
  const { puuid, run } = req.body || {};
  if (!puuid) { const e = new Error('puuid is required.'); e.status = 400; throw e; }
  const existing = await cloud.getChallengeRun(puuid);
  if (existing || challengeRuns.getRecord(puuid)) return { run: existing, imported: false };
  return { run: challengeRuns.setRun(puuid, run).run, imported: true };
}));
// ----- Arena-Challenges (v6.13.0, lib/arena.js) - eigener Lauf pro Summoner
// neben der Ranked-Challenge (Schluessel "puuid:arena", siehe challengeRuns.runKey)
const arenaKey = puuid => challengeRuns.runKey(puuid, 'arena');
function httpError(status, message) { const e = new Error(message); e.status = status; return e; }

// v6.20.0: Stufen-Kette Riot -> Elder -> Ultimate God. Geschaffte Stufen =
// Titel beim Summoner + die im Lauf mitgereisten (cloud), mitgenommene
// Champions = alle je geschafften + die des aktuellen Laufs.
function arenaCleared(puuid, run) {
  const s = new Set(arenaStats.titles(puuid).filter(t => t.at).map(t => t.id));
  ((run && run.cleared) || []).forEach(v => s.add(v));
  return s;
}
const arenaCarry = (puuid, run) => ({ ...arenaStats.everWon(puuid), ...((run && run.won) || {}) });
// Laeuft noch eine Stufe, die laut Kette gesperrt ist (vor v6.20.0 gestartet),
// wird sie auf Riot God herabgestuft - der Fortschritt wandert mit.
async function loadArenaRun(puuid) {
  const key = arenaKey(puuid);
  const run = await cloud.getChallengeRun(key);
  if (!run) return null;
  arenaStats.rememberWon(puuid, run.won);
  if (!arena.unlockedVariants(arenaCleared(puuid, run)).includes(run.variant)) {
    const champs = await arena.allChampions();
    if (champs.list && champs.list.length >= 100) {
      arena.downgradeRun(run, champs.list, arenaCarry(puuid, run));
      challengeRuns.setRun(key, run);
    }
  }
  return run;
}
function arenaChain(puuid, run) {
  return { unlocked: arena.unlockedVariants(arenaCleared(puuid, run)), carry: Object.keys(arenaCarry(puuid, run)).length };
}

app.get('/api/arena/availability', cloudRoute(async req => arena.availability({ force: req.query.force === '1' })));

app.get('/api/arena/run', cloudRoute(async req => {
  const puuid = String(req.query.puuid || '');
  if (!puuid) throw httpError(400, 'puuid is required.');
  const run = await loadArenaRun(puuid);
  return { run: run ? { variant: run.variant, since: run.since } : null, ...arenaChain(puuid, run) };
}));

app.post('/api/arena/start', cloudRoute(async req => {
  const { puuid, variant } = req.body || {};
  if (!puuid) throw httpError(400, 'puuid is required.');
  if (!arena.VARIANTS[variant]) throw httpError(400, 'Unknown arena challenge.');
  const avail = await arena.availability();
  if (!avail.arena.available) throw httpError(409, 'Arena is currently not in the game.');
  const champs = await arena.allChampions();
  if (!champs.list || champs.list.length < 100) throw httpError(503, 'Champion list not available - try again in a moment.');
  const existing = await loadArenaRun(puuid);
  const cleared = arenaCleared(puuid, existing);
  if (!arena.unlockedVariants(cleared).includes(variant)) {
    const prev = arena.CHAIN[arena.CHAIN.indexOf(variant) - 1];
    throw httpError(409, `Clear ${arena.VARIANTS[prev].name} first.`);
  }
  // v6.20.0: eine geschaffte Stufe darf direkt durch die naechste ersetzt werden
  if (existing) {
    const done = arena.view(existing, champs.list, [], progression.berlinDayKey()).completed;
    if (!done || variant !== arena.nextVariant(existing.variant)) throw httpError(409, 'This summoner already has an Arena challenge running.');
  }
  const run = arena.newRun(variant, champs.list, Date.now(), arenaCarry(puuid, existing));
  run.cleared = [...cleared];
  challengeRuns.setRun(arenaKey(puuid), run);
  return { ok: true };
}));

// Herabstufungs-Hinweis gesehen (v6.20.0)
app.post('/api/arena/downgrade-seen', cloudRoute(async req => {
  const { puuid } = req.body || {};
  if (!puuid) throw httpError(400, 'puuid is required.');
  const run = await loadArenaRun(puuid);
  if (run && run.downgraded) { run.downgraded = null; challengeRuns.setRun(arenaKey(puuid), run); }
  return { ok: true };
}));

app.post('/api/arena/reset', cloudRoute(async req => {
  const { puuid } = req.body || {};
  if (!puuid) throw httpError(400, 'puuid is required.');
  challengeRuns.clearRun(arenaKey(puuid));
  return { ok: true };
}));

// Neue Arena-Spiele abarbeiten (Rollen, Platz 1, XP, Arena-Quests). Ein
// Durchlauf pro Summoner gleichzeitig - aufgerufen von /progress und dem
// Hintergrund-Scan (runAccountScan).
const arenaBusy = new Map();
function processArena(puuid) {
  if (arenaBusy.has(puuid)) return arenaBusy.get(puuid);
  const job = (async () => {
    const key = arenaKey(puuid);
    const run = await loadArenaRun(puuid);
    const champs = await arena.allChampions();
    if (!run) return { run: null, champs, games: [] };
    const startTime = Math.floor(new Date(run.since).getTime() / 1000);
    const ids = new Set();
    for (const queueId of arena.arenaQueues()) {
      (await getAllMatchIds(puuid, { queueId, startTime }, config.apiKey, REGION)).forEach(id => ids.add(id));
    }
    const riotId = await resolveRiotId(puuid, config.apiKey);
    const findMe = m => findMeAndOpponent(m, puuid, riotId).me;
    const matches = [];
    for (const id of ids) {
      try { matches.push(await getMatch(id, config.apiKey, REGION)); } catch (e) { /* naechster Durchlauf */ }
    }
    const before = JSON.stringify(run);
    const fresh = arena.advanceRun(run, matches, findMe, champs.list);
    if (JSON.stringify(run) !== before) challengeRuns.setRun(key, run);
    if (fresh.length) {
      progression.creditMatches(fresh.map(({ match, me, rolled, placement }) => ({
        matchId: match.metadata.matchId, puuid, gameCreation: match.info.gameCreation,
        mode: 'arena', category: rolled ? 'arenaRolled' : 'arenaOther', pass: rolled,
        win: placement > 0 && placement <= 4, kills: me.kills, deaths: me.deaths, assists: me.assists,
        champId: me.championName || '', champName: me.championName || '',
        stats: { placement, duration: match.info.gameDuration || 0 }
      })));
    }
    progression.arenaQuests({ credit: true });
    // Geschafft? -> Titel beim Summoner (Profil-Widget "Arena Titles")
    const doneView = arena.view(run, champs.list, [], progression.berlinDayKey());
    arenaStats.rememberWon(puuid, run.won);
    if (doneView.completed) {
      arenaStats.recordTitle(puuid, run.variant);
      // v6.20.0: im Lauf mitfuehren (reist mit in die Cloud) -> naechste Stufe frei
      if (!(run.cleared || []).includes(run.variant)) { run.cleared = [...(run.cleared || []), run.variant]; challengeRuns.setRun(key, run); }
    }
    return { run, champs, games: arenaGames(matches, findMe) };
  })().finally(() => arenaBusy.delete(puuid));
  arenaBusy.set(puuid, job);
  return job;
}

// Arena-Rang (v6.19.0): alle Arena-Spiele des Summoners seit dem Zaehlstart
// (unabhaengig von der Arena-Challenge), siehe lib/arenaRank.js
const arenaRankBusy = new Map();
function processArenaRank(puuid) {
  if (arenaRankBusy.has(puuid)) return arenaRankBusy.get(puuid);
  const job = (async () => {
    const st = arenaRank.ensureStarted(puuid);
    const startTime = Math.floor(st.since / 1000);
    const done = new Set(st.processed);
    const ids = new Set();
    for (const queueId of arena.arenaQueues()) {
      (await getAllMatchIds(puuid, { queueId, startTime }, config.apiKey, REGION)).forEach(id => { if (!done.has(id)) ids.add(id); });
    }
    if (!ids.size) return false;
    const riotId = await resolveRiotId(puuid, config.apiKey);
    const games = [];
    for (const id of ids) {
      let m;
      try { m = await getMatch(id, config.apiKey, REGION); } catch (e) { continue; } // naechster Durchlauf
      const me = findMeAndOpponent(m, puuid, riotId).me;
      const parts = m.info.participants || [];
      const teams = parts.reduce((n, p) => Math.max(n, p.placement || p.subteamPlacement || 0), 0);
      games.push({
        matchId: id, at: m.info.gameCreation,
        placement: me ? (me.placement || me.subteamPlacement || 0) : 0,
        teams, remake: !me || (m.info.gameDuration || 0) < arena.MIN_GAME_SECONDS,
        // AFK-Schutz: Riot markiert einen AFK im eigenen Team (Duo oder Trio) -
        // nie, wenn man selbst AFK war
        afk: !!(me && !me.wasAfk && ((me.challenges && me.challenges.hadAfkTeammate) || parts.some(p => p !== me && p.playerSubteamId && p.playerSubteamId === me.playerSubteamId && p.wasAfk)))
      });
    }
    return arenaRank.processGames(puuid, games);
  })().finally(() => arenaRankBusy.delete(puuid));
  arenaRankBusy.set(puuid, job);
  return job;
}

// Zeilen fuer "Recent Arena Games" aus Match-V5-Daten
function arenaGames(matches, findMe) {
    const rolledIds = progression.arenaRolledMatchIds();
    return matches.map(m => {
      const me = findMe(m);
      if (!me || (m.info.gameDuration || 0) < arena.MIN_GAME_SECONDS) return null;
      const partner = (m.info.participants || []).find(p => p !== me && p.playerSubteamId && p.playerSubteamId === me.playerSubteamId);
      return {
        matchId: m.metadata.matchId, at: m.info.gameEndTimestamp || m.info.gameCreation,
        champId: me.championName, placement: me.placement || me.subteamPlacement || 0,
        kills: me.kills, deaths: me.deaths, assists: me.assists,
        counted: rolledIds.has(m.metadata.matchId),
        partner: partner ? { champId: partner.championName } : null
      };
    }).filter(Boolean);
}

// Schnell-Ansicht (v6.16.1): Spiele nur aus dem lokalen Match-Cache (schon
// gewertete Spiele), kein Riot-Abruf - sonst fehlten im Hintergrund
// abgeholte Spiele, bis die Seite wieder komplett laedt.
function arenaGamesFromCache(puuid, run) {
  const hit = riotIdCache.get(puuid);
  const findMe = m => findMeAndOpponent(m, puuid, hit ? hit.value : null).me;
  const matches = [];
  for (const id of run.processed || []) {
    try { matches.push(JSON.parse(fs.readFileSync(path.join(CACHE_DIR, `${id}.json`), 'utf-8'))); } catch (e) { /* nicht im Cache */ }
  }
  return arenaGames(matches, findMe);
}

async function arenaPayload(puuid, { process = true } = {}) {
  if (isDemoArena(puuid)) process = false;
  let { run, champs, games } = process ? await processArena(puuid) : { run: await loadArenaRun(puuid), champs: await arena.allChampions(), games: [] };
  if (!process && run) games = arenaGamesFromCache(puuid, run);
  if (process) try { await processArenaRank(puuid); } catch (e) { /* naechster Takt */ }
  const base = { champions: champs.list, ddragonVersion: champs.version, quests: progression.arenaQuests(), rank: arenaRankView(puuid), ...arenaChain(puuid, run) };
  if (!run) return { ...base, run: null };
  let riotGod = null;
  if (process) try {
    const pd = await getPlayerChallenges(puuid, config.apiKey, PLATFORM);
    const c = (pd.challenges || []).find(x => x.challengeId === 602002);
    if (c) riotGod = { value: c.value, level: c.level, target: 60 };
  } catch (e) {}
  return { ...base, run: { variant: run.variant, since: run.since }, progress: arena.view(run, champs.list, games, progression.berlinDayKey()), riotGod };
}

// v6.33.0: Split-Truhe abholen - Stufe kommt aus dem gespeicherten Split-Archiv
app.post('/api/arena/split-reward', (req, res) => {
  const { puuid, split } = req.body || {};
  if (!puuid || !(arenaPuuids().includes(puuid))) return res.status(400).json({ error: 'That summoner is not linked to your profile.' });
  const rw = arenaRank.splitReward(puuid, String(split || ''));
  if (!rw || !rw.ranks) return res.status(400).json({ error: 'No reward for that split.' });
  const r = progression.claimSplitReward(rw.split, rw.ranks);
  res.status(r.ok ? 200 : 400).json(r.ok ? { ...r, ranks: rw.ranks, rank: arenaRankView(puuid) } : r);
});
app.get('/api/arena/progress', requireApiKey, cloudRoute(async req => {
  const puuid = String(req.query.puuid || '');
  if (!puuid) throw httpError(400, 'puuid is required.');
  return arenaPayload(puuid, { process: req.query.quick !== '1' });
}));

// Roll-Knopf: neues Paar, wenn keins aktiv ist (Start / nach einem Spiel mit dem Paar)
app.post('/api/arena/roll', requireApiKey, cloudRoute(async req => {
  const { puuid } = req.body || {};
  if (!puuid) throw httpError(400, 'puuid is required.');
  await processArena(puuid); // erst alle gespielten Spiele werten
  const key = arenaKey(puuid);
  const run = challengeRuns.getRun(key);
  if (!run) throw httpError(404, 'No Arena challenge running.');
  const champs = await arena.allChampions();
  if (!arena.roll(run, champs.list)) throw httpError(409, 'Play one of your rolled champions first.');
  challengeRuns.setRun(key, run);
  return arenaPayload(puuid);
}));

// 1 Reroll pro Tag (Berliner Tageswechsel wie die Quests)
app.post('/api/arena/reroll', requireApiKey, cloudRoute(async req => {
  const { puuid } = req.body || {};
  if (!puuid) throw httpError(400, 'puuid is required.');
  await processArena(puuid); // erst alle gespielten Spiele werten
  const key = arenaKey(puuid);
  const run = challengeRuns.getRun(key);
  if (!run) throw httpError(404, 'No Arena challenge running.');
  const champs = await arena.allChampions();
  if (!arena.reroll(run, champs.list, progression.berlinDayKey())) throw httpError(409, 'Reroll already used today.');
  challengeRuns.setRun(key, run);
  return arenaPayload(puuid);
}));

// ----- Champ-Select-Waechter (v6.14.0, Nutzerwunsch) -----
// Waehrend einer Arena-Challenge liest die App alle 3 s den lokalen League-
// Client: wird ein gerollter Champion gebannt oder von jemand anderem
// gepickt, wird genau dieser gratis ersetzt (kein Tages-Reroll) + Windows-
// Hinweis. Nur fuer den im Client eingeloggten Summoner, nur in Arena-Queues.
// v6.15.0: rollt im Champ Select automatisch, wenn kein spielbares Paar da
// ist, und merkt sich beim Spielstart, ob mit einem Paar-Champion gelockt
// wurde (roll.played) - Riot liefert das Spiel erst Minuten spaeter.
const arenaLive = new Map(); // puuid -> { champSelect }
const arenaLastPick = new Map(); // puuid -> eigener gelockter Champion im laufenden Champ Select
let liveTicking = false;
function notifyDesktop(title, body) {
  try {
    const { Notification } = require('electron');
    if (Notification && Notification.isSupported()) new Notification({ title, body, silent: false }).show();
  } catch (e) { /* kein Electron (npm start) */ }
}
const GAME_PHASES = ['GameStart', 'InProgress', 'Reconnect'];
// Ergebnis-Jagd (v6.19.2, Nutzer: "refreshed nicht mehr nach einer Runde"):
// die Arena-Seite pausiert, solange das Fenster verdeckt ist (im Spiel /
// League-Client davor) - und der Hintergrund-Scan laeuft nur alle 15 min.
// Darum fragt der Server selbst nach: sobald ein Arena-Spiel laut Client
// vorbei ist, alle 60 s bei Riot nach (erster Versuch nach 45 s), bis das
// Spiel da ist (max. 25 min). Wertet Challenge + Arena-Rang.
const arenaResultHunt = new Map(); // puuid -> { inArena, until, next, busy, seen }
const IN_GAME_PHASES = ['GameStart', 'InProgress', 'Reconnect', 'FailedToLaunch'];
function huntArenaResult(puuid, st, isArena) {
  const now = Date.now();
  if (IN_GAME_PHASES.includes(st.phase)) {
    if (isArena) arenaResultHunt.set(puuid, { inArena: true });
    return;
  }
  const h = arenaResultHunt.get(puuid);
  if (!h) return;
  if (!h.until) { h.until = now + 25 * 60 * 1000; h.next = now + 45 * 1000; h.seen = arenaRank.read(puuid).processed.length; }
  if (now > h.until) { arenaResultHunt.delete(puuid); return; }
  if (h.busy || now < h.next || !config.apiKey) return;
  h.busy = true;
  h.next = now + 60 * 1000;
  (async () => {
    try {
      if (challengeRuns.getRun(arenaKey(puuid))) await processArena(puuid);
      await processArenaRank(puuid);
    } catch (e) { /* naechster Versuch */ }
    h.busy = false;
    if (arenaRank.read(puuid).processed.length > h.seen) arenaResultHunt.delete(puuid); // Spiel ist da
  })();
}

async function arenaChampSelectTick() {
  if (liveTicking) return;
  liveTicking = true;
  try {
    // v6.19.2: auch ohne Arena-Challenge (Arena-Rang) - Ergebnis nach dem Spiel holen
    const accounts = cloud.linkedRiotAccounts();
    if (!accounts.length) { arenaLive.clear(); arenaLastPick.clear(); return; }
    const candidates = accounts.filter(a => challengeRuns.getRun(arenaKey(a.puuid)));
    // Queue-Liste aus dem Client frisch halten (intern max. alle 10 min) -
    // Riot vergibt pro Arena-Version neue IDs (1740 -> 1750 am 2026-11-26)
    try { await arena.availability(); } catch (e) {}
    const st = await lcu.clientState();
    const isArena = st && (arena.arenaQueues().includes(st.queueId) || st.gameMode === 'CHERRY');
    const me = st && st.summoner && accounts.find(a => lcu.sameRiotId(st.summoner, a.game_name, a.tag_line));
    if (me) huntArenaResult(me.puuid, st, isArena);
    if (!candidates.length) { arenaLive.clear(); arenaLastPick.clear(); return; }
    const acc = me && candidates.find(a => a.puuid === me.puuid);
    arenaLive.clear();
    if (!acc) { arenaLastPick.clear(); return; }
    const key = arenaKey(acc.puuid);
    const champs = await arena.allChampions();
    // Ab hier kein await mehr bis zum Speichern - sonst koennte processArena
    // dazwischen einen alten Stand lesen und unsere Aenderung ueberschreiben
    if (arenaBusy.has(acc.puuid)) { arenaLive.set(acc.puuid, { champSelect: st.phase === 'ChampSelect' }); return; } // naechster Takt
    const run = challengeRuns.getRun(key);
    if (!run) return;
    const name = k => (champs.list.find(c => c.key === k) || {}).name || k;
    const cs = st.champSelect;

    // Nach dem Spiel wird NICHT sofort neu gerollt (v6.18.4, Nutzerwunsch) -
    // das neue Paar rollt erst im naechsten Arena-Champ-Select (Schritt 1).
    if (!isArena) { if (st.phase !== 'ChampSelect') arenaLastPick.delete(acc.puuid); return; }

    if (st.phase === 'ChampSelect' && cs) {
      arenaLive.set(acc.puuid, { champSelect: true });
      if (cs.myPick) arenaLastPick.set(acc.puuid, cs.myPick);
      const unavailable = {};
      cs.banned.forEach(k => { unavailable[k] = 'banned'; });
      cs.pickedByOthers.forEach(k => { unavailable[k] = 'picked'; });
      // 1) Kein spielbares Paar (Start / letztes Paar gespielt) -> automatisch rollen
      if (arena.needsRoll(run, champs.list)) {
        arena.roll(run, champs.list);
        // gleich gegen schon gebannte/gepickte Champions pruefen
        arena.replaceUnavailable(run, champs.list, unavailable, cs.myPick, cs.hovered, cs.ownBans);
        if (run.roll) run.roll.replaced = [];
        challengeRuns.setRun(key, run);
        if (run.roll) notifyDesktop('Arena challenge - champions rolled', `Your champions: ${run.roll.champs.map(name).join(' & ')}`);
        return;
      }
      // 2) Gebannt / von jemand anderem gepickt -> nur diesen ersetzen.
      // Eigene Bans: kein Ausloeser (sonst Gratis-Reroll), aber nie Ersatz.
      const replaced = arena.replaceUnavailable(run, champs.list, unavailable, cs.myPick, cs.hovered, cs.ownBans);
      if (replaced) {
        challengeRuns.setRun(key, run);
        notifyDesktop('Arena challenge - champion replaced', replaced.map(r =>
          `${name(r.from)} was ${r.reason === 'picked' ? 'picked by someone else' : 'banned'} - your new champion: ${name(r.to)}`).join('\n'));
      }
      return;
    }
    // 3) Champ Select vorbei, Spiel laeuft: mit einem Paar-Champion gelockt?
    // -> Paar gilt als gespielt, beim naechsten Champ Select wird neu gerollt
    // (Ergebnis wertet advanceRun, sobald Riot das Spiel liefert).
    if (GAME_PHASES.includes(st.phase)) {
      const pick = arenaLastPick.get(acc.puuid);
      if (pick && arena.markPlayed(run, pick)) challengeRuns.setRun(key, run);
    }
    arenaLastPick.delete(acc.puuid); // auch nach Dodge (zurueck in Lobby)
  } catch (e) {
    console.error('arena champ select watcher:', e.message);
  } finally {
    liveTicking = false;
  }
}
setInterval(arenaChampSelectTick, 3000);
// Fuer arena.html: laeuft gerade Champ Select + aktuelle Roll-Nummer (billig,
// ohne Riot-Abruf) - die Seite laedt neu, sobald sich seq aendert.
app.get('/api/arena/live', (req, res) => {
  const puuid = String(req.query.puuid || '');
  const run = puuid ? challengeRuns.getRun(arenaKey(puuid)) : null;
  // v6.19.2: Datenstand - aendert sich, sobald ein Spiel ausgewertet wurde
  // (Challenge oder Arena-Rang), damit die Seite von selbst nachlaedt
  const stamp = `${run ? (run.processed || []).length : 0}:${puuid ? arenaRank.read(puuid).processed.length : 0}`;
  res.json({ champSelect: Boolean((arenaLive.get(puuid) || {}).champSelect), seq: run && run.roll ? run.roll.seq : null, played: Boolean(run && run.roll && run.roll.played && !run.roll.spent), stamp });
});

app.get('/api/riot-accounts', cloudRoute(async () => ({ accounts: await cloud.listRiotAccounts() })));
app.post('/api/riot-accounts/verify/start', cloudRoute(async req => cloud.startVerification({ ...(req.body || {}), riot: riotForCloud })));
app.post('/api/riot-accounts/verify/check', cloudRoute(async req => cloud.checkVerification({ ...(req.body || {}), riot: riotForCloud })));
app.post('/api/riot-accounts/verify/cancel', cloudRoute(async req => cloud.cancelVerification(req.body || {})));
app.get('/api/riot-accounts/verify/status', cloudRoute(async () => cloud.verificationStatus()));
// v6.24.0: Verknuepfung wird im Hintergrund fertig -> Windows-Hinweis
cloud.onRiotLinked((name, auto) => notifyDesktop('Summoner linked', auto
  ? `${name} is now linked to your profile - your old icon is back.`
  : `${name} is now linked to your profile. You can change your icon back now.`));
app.post('/api/riot-accounts/active', cloudRoute(async req => ({ accounts: await cloud.setActiveRiotAccount((req.body || {}).id) })));
app.post('/api/riot-accounts/remove', cloudRoute(async req => ({ accounts: await cloud.removeRiotAccount((req.body || {}).id) })));


process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION (server keeps running):', err);
});
process.on('unhandledRejection', (err) => {
  console.error('UNHANDLED REJECTION (server keeps running):', err);
});

let resolveReady;
const ready = new Promise(resolve => { resolveReady = resolve; });

// v6.21.0: nur auf diesem PC erreichbar (vorher alle Netzwerk-Interfaces - jeder im
// selben WLAN haette die API aufrufen koennen). IPv6-Loopback zusaetzlich, weil
// "localhost" je nach System auf ::1 aufloest; fehlt IPv6, wird das ignoriert.
const server6 = require('http').createServer(app);
server6.on('error', () => {});
server6.listen(PORT, '::1');
server6.requestTimeout = 0; server6.headersTimeout = 0; server6.keepAliveTimeout = 0;
const server = app.listen(PORT, '127.0.0.1', () => {
  console.log(`Three-Trick-Pony Server running at http://localhost:${PORT}`);
  if (!config.apiKey) {
    console.warn('WARNING: No RIOT_API_KEY set. Enter one in the "Riot API Key" box.');
  }
  // Gespeicherte Anmeldung wiederherstellen, bevor das Fenster aufgeht
  // (Fortschritt liegt pro Profil, siehe cloud.js).
  cloud.restoreSession().finally(resolveReady);
});

// Keine automatischen Timeouts, damit ein langer Match-Scan (viele Spiele
// seit einem weit zurueckliegenden Datum) nicht mittendrin abgebrochen wird.
server.requestTimeout = 0;
server.headersTimeout = 0;
server.keepAliveTimeout = 0;

// Wird von der Electron-Desktop-App (electron-main.js) genutzt, um das
// Fenster erst zu oeffnen, sobald der Server tatsaechlich Requests annimmt.
module.exports = { ready, PORT };
