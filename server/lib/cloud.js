// Online-Accounts (v5.33.0, Supabase): Profil-Account mit eigenem
// Benutzernamen + Passwort, Fortschritts-Sync und verknuepfte Riot-Accounts.
//
// - Login nur mit Benutzername: Supabase braucht intern eine E-Mail. Ohne
//   echte Adresse wird eine unsichtbare Platzhalter-Adresse benutzt; wer
//   optional eine echte angibt, kann damit sein Passwort zuruecksetzen. Die
//   DB-Funktion login_email gibt die Adresse nur bei richtigem Passwort raus
//   (supabase/schema.sql).
// - Fortschritt (progression.js) liegt lokal pro Profil und wird nach jeder
//   Aenderung hochgeladen; offline geaenderte Staende gehen beim naechsten
//   Kontakt hoch ("dirty"-Merker).
// - Riot-Accounts: Besitz-Nachweis ueber ein vorgegebenes Profil-Icon, das
//   sich vom aktuellen unterscheidet (kein Riot-Login noetig).
// Nicht manipulationssicher - fuer privaten Gebrauch so gewollt.
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { DATA_DIR } = require('./dataPaths');
const progression = require('./progression');
const lcu = require('./lcu');
const challengeRuns = require('./challengeRuns');

const SUPABASE_URL = 'https://qrpfbnnapsvsfxvpwjfu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_ZiAFBoJeTHZZPQRvg_ylBQ_sSb6VO04';
const PLACEHOLDER_DOMAIN = 'users.three-trick-pony.app';
// Nutzerwunsch 2026-11-06: mindestens 8 Zeichen (Name und Passwort)
const USERNAME_RE = /^[A-Za-z0-9_]{8,20}$/;

// ----- Sitzung update-fest im userData-Ordner -----
const AUTH_FILE = path.join(DATA_DIR, 'auth-session.json');
// (v6.29.1, user: "nach einem Update sollte ich mich nicht neu anmelden muessen")
// Written atomically (temp file + rename) and with a backup of the last good state:
// if the app is closed mid-write (update installer, shutdown), the session survives.
const AUTH_BAK = AUTH_FILE + '.bak';
function readAuthFile() {
  for (const f of [AUTH_FILE, AUTH_BAK]) {
    try { return JSON.parse(fs.readFileSync(f, 'utf-8')); } catch (e) { /* next */ }
  }
  return {};
}
function writeAuthFile(all) {
  fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true });
  const tmp = AUTH_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(all));
  try { if (fs.existsSync(AUTH_FILE)) fs.copyFileSync(AUTH_FILE, AUTH_BAK); } catch (e) { /* backup is best-effort */ }
  fs.renameSync(tmp, AUTH_FILE);
}
const fileStorage = {
  getItem: key => { const v = readAuthFile()[key]; return v === undefined ? null : v; },
  setItem: (key, value) => {
    const all = readAuthFile(); all[key] = value;
    writeAuthFile(all);
  },
  removeItem: key => {
    const all = readAuthFile(); delete all[key];
    try { writeAuthFile(all); } catch (e) {}
  }
};

// Test instances only (TTP_TEST_NO_PUSH=1): `node scripts/test-account.js offline on`
// creates this flag file -> calls to the online server and the internet check fail as
// if the connection had dropped. Has to wrap fetch before createClient picks it up.
if (process.env.TTP_TEST_NO_PUSH === '1') {
  const flag = path.join(DATA_DIR, 'simulate-offline');
  const realFetch = globalThis.fetch;
  globalThis.fetch = (u, o) => fs.existsSync(flag) && /supabase\.co|ddragon\.leagueoflegends/.test(String((u && u.url) || u))
    ? Promise.reject(new TypeError('fetch failed (simulated offline)')) : realFetch(u, o);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { storage: fileStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  // Realtime (v6.6.0) fuer Geschenke: Electrons Node 20 hat keinen eingebauten
  // WebSocket - das Paket "ws" springt ein.
  realtime: { transport: require('ws') }
});

// ----- Verbindungsstatus fuer das Banner -----
// ok | offline (kein Internet) | unreachable (Internet da, Server nicht -
// z.B. pausiertes Projekt) | unknown (noch nicht geprueft)
let connection = 'unknown';
let lastCheck = 0;

async function internetReachable() {
  try {
    const r = await fetch('https://ddragon.leagueoflegends.com/api/versions.json', { method: 'HEAD', signal: AbortSignal.timeout(5000) });
    return r.ok;
  } catch (e) { return false; }
}
// One request to the online server: null = fine, otherwise the reason it failed
async function probeServer() {
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/username_available`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'healthcheck' }),
      signal: AbortSignal.timeout(8000)
    });
    return r.ok ? null : `HTTP ${r.status}`;
  } catch (e) { return String((e.cause && e.cause.code) || e.name || e.message); }
}
// (v6.34.2) Why a check failed, kept on this PC only (ttp-data/connection.log)
function logConnection(line) {
  try {
    const file = path.join(DATA_DIR, 'connection.log');
    if (fs.existsSync(file) && fs.statSync(file).size > 100 * 1024) fs.renameSync(file, file + '.old');
    fs.appendFileSync(file, `${new Date().toISOString()} ${line}\n`);
  } catch (e) { /* diagnostics only */ }
}
// (v6.34.2) A single lost request is not an outage: while connected, the status only
// changes after three failed checks in a row (a few seconds apart).
const CONFIRM_TRIES = 2, CONFIRM_WAIT_MS = 3000;
let checking = null;
function checkConnection() {
  if (!checking) checking = runConnectionCheck().finally(() => { checking = null; });
  return checking;
}
async function runConnectionCheck() {
  lastCheck = Date.now();
  const before = connection;
  const reasons = [];
  let reason = await probeServer();
  if (reason) reasons.push(reason);
  for (let i = 0; reason && before === 'ok' && i < CONFIRM_TRIES; i++) {
    await new Promise(r => setTimeout(r, CONFIRM_WAIT_MS));
    reason = await probeServer();
    if (reason) reasons.push(reason);
  }
  connection = !reason ? 'ok' : (await internetReachable() ? 'unreachable' : 'offline');
  if (connection !== before ? before !== 'unknown' || reason : reasons.length && before === 'ok') {
    logConnection(`${before} -> ${connection}${reasons.length ? ` (${reasons.join(', ')})` : ''}`);
  }
  if (connection === 'ok') {
    flushPending();
    // (v6.30.0) back online while running on the cached profile -> reconnect the session now
    if (restoreRetry) { clearTimeout(restoreRetry); restoreRetry = null; retryRestore(); }
  }
  scheduleConnectionCheck();
  return connection;
}
// (v6.30.0, user: internet drops / router resets must not sign you out; retry until the
// server is back) - while offline/unreachable the status is checked every 15 s, otherwise every 5 min.
let connTimer = null;
function scheduleConnectionCheck() {
  clearTimeout(connTimer);
  connTimer = setTimeout(checkConnection, connection === 'ok' ? 5 * 60 * 1000 : 15 * 1000);
  connTimer.unref();
}
// Actions that need the online server or would let the offline state be abused
// (shop rotation follows the local clock): refused while offline, everything else works.
function isOnline() { return connection === 'ok' || connection === 'unknown'; }
function offlineError() {
  const err = new Error(connection === 'unreachable'
    ? "The online server can't be reached right now - this works again as soon as it's back."
    : "You're offline - this works again as soon as you're back online.");
  err.status = 503; err.offline = true; return err;
}
function noteNetworkError(e) {
  // Netzwerkfehler (kein HTTP-Status) -> Status beim naechsten Mal neu pruefen
  if (e && !e.status && /fetch|network|ENOTFOUND|ECONN|timeout/i.test(String(e.message || e))) checkConnection();
}

// ----- Aktueller Nutzer -----
let current = null; // { id, username, avatar, email }

function isPlaceholderEmail(email) {
  return !email || email.toLowerCase().endsWith(`@${PLACEHOLDER_DOMAIN}`);
}
async function loadProfile(user) {
  const { data, error } = await supabase.from('profiles').select('username, avatar').eq('id', user.id).single();
  if (error) throw error;
  return { id: user.id, username: data.username, avatar: data.avatar, email: isPlaceholderEmail(user.email) ? null : user.email };
}

// ----- Fortschritts-Sync -----
function syncFile(userId) { return path.join(DATA_DIR, 'progression', `${userId}.sync.json`); }
function readSync(userId) { try { return JSON.parse(fs.readFileSync(syncFile(userId), 'utf-8')); } catch (e) { return { dirty: false, at: null }; } }
function writeSync(userId, s) { fs.mkdirSync(path.dirname(syncFile(userId)), { recursive: true }); fs.writeFileSync(syncFile(userId), JSON.stringify(s)); }

let pushTimer = null;
let pushing = false;
// (v6.22.0) Waehrend ein Geschenk/Tausch online geprueft wird, darf der neue Stand
// noch nicht hochgehen - die Datenbank prueft den Besitz am Online-Stand VOR der Aktion.
let pushHold = 0;
async function withPushHold(fn) {
  pushHold++;
  try { return await fn(); } finally {
    pushHold--;
    if (!pushHold && current && readSync(current.id).dirty) { clearTimeout(pushTimer); pushTimer = setTimeout(pushNow, 500); }
  }
}
// Der Plausibilitaets-Waechter (supabase/011) hat den letzten Upload abgelehnt
let rejectedPush = null;
// Isolierte Testinstanz (TTP_TEST_NO_PUSH=1): nichts in die Cloud schreiben
// (v6.10.1) bei jedem Aufruf neu lesen - electron-main setzt es fuer jede Instanz mit eigenem --user-data-dir
const noPush = () => process.env.TTP_TEST_NO_PUSH === '1';
async function pushNow() {
  if (!current || pushing || noPush()) return;
  if (pushHold) { clearTimeout(pushTimer); pushTimer = setTimeout(pushNow, 1000); return; }
  pushing = true;
  const userId = current.id;
  try {
    const data = progression.exportState();
    const { data: row, error } = await supabase.from('progression')
      .upsert({ user_id: userId, data, updated_at: new Date().toISOString() })
      .select('updated_at').single();
    if (error) throw error;
    writeSync(userId, { dirty: false, at: row.updated_at });
    rejectedPush = null;
  } catch (e) {
    if (/TTP_IMPLAUSIBLE/.test(String(e && e.message))) {
      rejectedPush = { at: new Date().toISOString(), reason: String(e.message).replace(/^.*TTP_IMPLAUSIBLE:\s*/, '') };
      console.warn('Progress upload rejected by the server:', e.message);
      logConnection(`upload rejected: ${rejectedPush.reason}`);
    }
    noteNetworkError(e);
  } finally {
    pushing = false;
  }
}
function schedulePush() {
  if (!current) return;
  writeSync(current.id, { ...readSync(current.id), dirty: true });
  clearTimeout(pushTimer);
  pushTimer = setTimeout(pushNow, 2000);
}
function flushPending() {
  if (current && readSync(current.id).dirty) pushNow();
  if (typeof flushPendingRuns === 'function') flushPendingRuns();
}
progression.setOnWrite(schedulePush);

// ----- Challenge-Laeufe pro Summoner (v6.0, challengeRuns.js) -----
// Lokal ist die Quelle; jede Aenderung geht nach challenge_runs. Was offline
// nicht hochging, steht in pendingRuns und wird nachgeholt.
const pendingRuns = new Set();
async function pushRun(puuid) {
  if (noPush()) return;
  if (!current) { pendingRuns.add(puuid); return; }
  const rec = challengeRuns.getRecord(puuid);
  if (!rec) return;
  try {
    const { error } = await supabase.from('challenge_runs')
      .upsert({ puuid, user_id: current.id, data: rec.run, updated_at: rec.updatedAt });
    if (error) throw error;
    pendingRuns.delete(puuid);
  } catch (e) {
    pendingRuns.add(puuid);
    noteNetworkError(e);
  }
}
challengeRuns.setOnChange(puuid => { pushRun(puuid); });
function flushPendingRuns() { [...pendingRuns].forEach(pushRun); }

// Lauf fuer einen Summoner holen: lokal, sonst online (anderer PC).
async function getChallengeRun(puuid) {
  const local = challengeRuns.getRecord(puuid);
  if (local) return local.run;
  if (!current) return null;
  try {
    const { data, error } = await supabase.from('challenge_runs').select('data, updated_at').eq('puuid', puuid).maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return challengeRuns.importRecord(puuid, { run: data.data, updatedAt: data.updated_at }).run;
  } catch (e) { noteNetworkError(e); return null; }
}

// Beim Anmelden: lokale und Online-Laeufe der verknuepften Summoner
// abgleichen - der juengere Stand gewinnt.
async function syncRuns() {
  if (!current) return;
  try {
    const accounts = await listRiotAccounts();
    if (!accounts.length) return;
    // v6.13.0: ein Lauf pro Summoner UND Modus (Schluessel siehe challengeRuns.runKey)
    const keys = accounts.flatMap(a => challengeRuns.MODES.map(m => challengeRuns.runKey(a.puuid, m)));
    const { data, error } = await supabase.from('challenge_runs').select('puuid, data, updated_at').in('puuid', keys);
    if (error) throw error;
    const byPuuid = new Map((data || []).map(r => [r.puuid, r]));
    for (const key of keys) {
      const local = challengeRuns.getRecord(key), remote = byPuuid.get(key);
      if (local && (!remote || new Date(local.updatedAt) > new Date(remote.updated_at))) await pushRun(key);
      else if (remote && (!local || new Date(remote.updated_at) > new Date(local.updatedAt))) challengeRuns.importRecord(key, { run: remote.data, updatedAt: remote.updated_at });
    }
  } catch (e) { noteNetworkError(e); }
}

// Beim Anmelden: Cloud-Stand und lokalen Stand zusammenfuehren.
async function activate(user) {
  const profile = await loadProfile(user);
  progression.setUserScope(user.id);
  current = profile;
  const sync = readSync(user.id);
  const { data: row, error } = await supabase.from('progression').select('data, updated_at').eq('user_id', user.id).maybeSingle();
  if (error) throw error;
  const cloudEmpty = !row || !row.data || !Object.keys(row.data).length;
  if (progression.hasUserFile(user.id)) {
    if (sync.dirty || cloudEmpty) await pushNow();
    else if (!sync.at || new Date(row.updated_at) > new Date(sync.at)) {
      progression.importState(row.data);
      writeSync(user.id, { dirty: false, at: row.updated_at });
    }
  } else if (!cloudEmpty) {
    // Liegt auf diesem PC noch ein unbeanspruchter alter Stand, der NEUER ist
    // als der Online-Stand (z.B. Konto vorher in einer Test-Instanz mit einer
    // aelteren Kopie angelegt), gewinnt der Stand dieses PCs.
    const legacyAt = progression.legacyStateTime();
    if (legacyAt && legacyAt > new Date(row.updated_at).getTime()) {
      progression.claimLegacyState(user.id);
      await pushNow();
    } else {
      progression.importState(row.data);
      writeSync(user.id, { dirty: false, at: row.updated_at });
    }
  } else {
    // Allererste Anmeldung auf diesem PC mit leerem Online-Konto: der alte
    // Fortschritt von vor den Accounts (progression.json) wird uebernommen -
    // genau einmal, danach gehoert er diesem Profil.
    progression.claimLegacyState(user.id);
    await pushNow();
  }
  // (v6.27.1) Profilbild: der ausgeruestete Stand im Fortschritt ist die Quelle
  // (den zeigt auch der Editor). Weicht das Online-Profil ab - z.B. weil eine
  // Testinstanz es ueberschrieben hat -, wird es wieder angeglichen.
  const localAvatar = ((progression.getCosmeticsState() || {}).equipped || {}).avatar || null;
  if (localAvatar !== (current.avatar || null)) await setAvatar(localAvatar);
  syncRuns();
  watchGifts();
  return current;
}

let restored = null;
// (v6.29.1) A short network/server hiccup at startup (e.g. right after the restart
// of an update) must not look like "signed out": supabase keeps the session in that
// case but returns session: null + a retryable error. Then we continue with the
// cached profile (as offline) and try again in the background until it works.
const retryableAuthError = e => !!e && (e.name === 'AuthRetryableFetchError' || e.status === 0 || e.status >= 500 || /fetch failed|network|ECONN|ENOTFOUND|ETIMEDOUT|EAI_AGAIN/i.test(String(e.message)));
let restoreRetry = null;
// supabase blocks another refresh with the same token for 60 s after a failure
// (REFRESH_FAILURE_COOLDOWN_MS) - retrying sooner only returns the cached failure
const RETRY_MS = 65000;
function useCachedProfile() {
  const cached = readAuthFile().ttpProfile;
  if (cached && !current) { progression.setUserScope(cached.id); current = cached; }
  if (!restoreRetry && current) restoreRetry = setTimeout(retryRestore, RETRY_MS);
}
async function retryRestore() {
  restoreRetry = null;
  try {
    const { data, error } = await supabase.auth.getSession();
    if (data.session && data.session.user) { await activate(data.session.user); fileStorage.setItem('ttpProfile', current); return; }
    if (error && retryableAuthError(error)) { restoreRetry = setTimeout(retryRestore, RETRY_MS); return; }
    // session really gone (e.g. signed out elsewhere) -> stay with the local profile, the next start shows the sign-in
  } catch (e) {
    noteNetworkError(e);
    restoreRetry = setTimeout(retryRestore, RETRY_MS);
  }
}
function restoreSession() {
  if (!restored) {
    restored = (async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (data.session && data.session.user) await activate(data.session.user);
        else if (error && retryableAuthError(error)) throw error;
      } catch (e) {
        noteNetworkError(e);
        // Offline / server not reachable: continue with the locally saved profile
        useCachedProfile();
      }
      if (current) fileStorage.setItem('ttpProfile', current);
      await checkConnection();
    })();
  }
  return restored;
}

function validUsername(name) {
  if (!USERNAME_RE.test(name || '')) {
    const err = new Error('Username: 8-20 characters, only letters, numbers and _'); err.status = 400; throw err;
  }
}
async function usernameAvailable(name) {
  if (!USERNAME_RE.test(name || '')) return { valid: false, available: false };
  if (current && current.username.toLowerCase() === String(name).toLowerCase()) return { valid: true, available: true, own: true };
  try {
    const { data, error } = await supabase.rpc('username_available', { name });
    if (error) throw error;
    return { valid: true, available: !!data };
  } catch (e) { throw friendly(e); }
}
function validPassword(pw) {
  if (!pw || pw.length < 8) { const err = new Error('Password: at least 8 characters'); err.status = 400; throw err; }
}
function friendly(e) {
  noteNetworkError(e);
  if (e && e.status === 400 && e.message) return e;
  const msg = String((e && e.message) || e);
  if (/fetch|network|ENOTFOUND|ECONN|timeout/i.test(msg)) {
    const err = new Error(connection === 'offline' ? "You're offline - check your internet connection." : 'The online server is unreachable right now.'); err.status = 503; return err;
  }
  const err = new Error(msg); err.status = e && e.status && e.status < 500 ? e.status : 500; return err;
}

async function signUp({ username, password, email }) {
  try {
    validUsername(username); validPassword(password);
    const { data: free, error: e1 } = await supabase.rpc('username_available', { name: username });
    if (e1) throw e1;
    if (!free) { const err = new Error('This username is already taken.'); err.status = 400; throw err; }
    const realEmail = (email || '').trim();
    if (realEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(realEmail)) { const err = new Error('That e-mail address does not look right.'); err.status = 400; throw err; }
    const { data, error } = await supabase.auth.signUp({
      email: realEmail || `${username.toLowerCase()}@${PLACEHOLDER_DOMAIN}`,
      password,
      options: { data: { username } }
    });
    if (error) throw error;
    if (!data.session) { const err = new Error('Account created, but the server wants an e-mail confirmation - "Confirm email" must be off in Supabase.'); err.status = 500; throw err; }
    await activate(data.user);
    fileStorage.setItem('ttpProfile', current);
    return current;
  } catch (e) { throw friendly(e); }
}

async function signIn({ username, password }) {
  try {
    const { data: email, error: e1 } = await supabase.rpc('login_email', { name: (username || '').trim(), pass: password || '' });
    if (e1) throw e1;
    if (!email) { const err = new Error('Wrong username or password.'); err.status = 400; throw err; }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    await activate(data.user);
    fileStorage.setItem('ttpProfile', current);
    return current;
  } catch (e) { throw friendly(e); }
}

async function signOut() {
  unwatchGifts();
  clearVerifications();
  if (current) { clearTimeout(pushTimer); await pushNow(); }
  try { await supabase.auth.signOut(); } catch (e) {}
  fileStorage.removeItem('ttpProfile');
  try { fs.unlinkSync(AUTH_BAK); } catch (e) { /* none */ }   // no backup of the old session after signing out
  clearTimeout(restoreRetry); restoreRetry = null;
  current = null;
  progression.setUserScope(null);
}

async function requestPasswordReset(email) {
  try {
    const { error } = await supabase.auth.resetPasswordForEmail((email || '').trim());
    if (error) throw error;
  } catch (e) { throw friendly(e); }
}

// Code aus der Reset-Mail (Vorlage "Reset Password" muss {{ .Token }}
// enthalten) + neues Passwort -> angemeldet.
async function completePasswordReset({ email, code, password }) {
  try {
    validPassword(password);
    const { data, error } = await supabase.auth.verifyOtp({ email: (email || '').trim(), token: (code || '').trim(), type: 'recovery' });
    if (error) throw error;
    const { error: e2 } = await supabase.auth.updateUser({ password });
    if (e2) throw e2;
    await activate(data.user);
    fileStorage.setItem('ttpProfile', current);
    return current;
  } catch (e) { throw friendly(e); }
}

async function updateAccount({ username, password, email }) {
  if (!current) { const err = new Error('Not signed in.'); err.status = 401; throw err; }
  try {
    if (username && username !== current.username) {
      validUsername(username);
      const { data: free, error: e1 } = await supabase.rpc('username_available', { name: username });
      if (e1) throw e1;
      if (!free && username.toLowerCase() !== current.username.toLowerCase()) { const err = new Error('This username is already taken.'); err.status = 400; throw err; }
      const { error } = await supabase.from('profiles').update({ username }).eq('id', current.id);
      if (error) throw error;
      current.username = username;
      // Ohne echte E-Mail haengt die versteckte Platzhalter-Adresse am Namen -
      // mitziehen, sonst koennte sich niemand mehr mit dem alten Namen
      // registrieren (Adresse waere noch belegt).
      if (!current.email) {
        const { error: e2 } = await supabase.rpc('set_my_email', { new_email: '' });
        if (e2) noteNetworkError(e2);
      }
    }
    if (password) {
      validPassword(password);
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
    }
    if (email !== undefined) {
      // v6.2.0: ueber die DB-Funktion set_my_email (supabase/006) statt
      // auth.updateUser - das verlangt immer eine Bestaetigungs-Mail.
      const real = (email || '').trim();
      const { data: saved, error } = await supabase.rpc('set_my_email', { new_email: real });
      if (error) { const err = new Error(error.message || 'Could not save the e-mail.'); err.status = 400; throw err; }
      current.email = isPlaceholderEmail(saved) ? null : saved;
    }
    fileStorage.setItem('ttpProfile', current);
    return current;
  } catch (e) { throw friendly(e); }
}

// ----- Riot-Accounts -----
const pendingVerifications = new Map(); // puuid -> { target, gameName, tagLine, expires }
// Nutzerwunsch: hoechstens 5 Summoner pro Profil (zusaetzlich per DB-Trigger)
const MAX_RIOT_ACCOUNTS = 5;

async function listRiotAccounts() {
  if (!current) return [];
  try {
    const { data, error } = await supabase.from('riot_accounts').select('*').eq('user_id', current.id).order('created_at');
    if (error) throw error;
    fileStorage.setItem('ttpRiot', data);
    return data;
  } catch (e) {
    noteNetworkError(e);
    return readAuthFile().ttpRiot || [];
  }
}

function limitError() {
  const err = new Error(`You can link up to ${MAX_RIOT_ACCOUNTS} summoners - unlink one first.`); err.status = 400; return err;
}
// Besitz-Nachweis (v6.22.0): prueft der SERVER (Edge Function riot-link, supabase/
// functions) ueber das Profil-Icon bei Riot - die App selbst darf keine Summoner mehr
// eintragen (supabase/011). Ist der League-Client mit genau diesem Account offen,
// stellt die App das Ziel-Icon selbst ein und danach das alte wieder her.
async function riotLink(body) {
  const { data, error } = await supabase.functions.invoke('riot-link', { body });
  if (error) {
    let msg = null, status = 500;
    try {
      const res = error.context;
      status = res && res.status ? res.status : 500;
      msg = (await res.json()).error;
    } catch (e) {}
    if (status === 404 && !msg) msg = 'Linking summoners is being updated on the server - please try again later.';
    const err = new Error(msg || String(error.message || error));
    err.status = status >= 400 && status < 500 ? 400 : status;
    if (!msg) noteNetworkError(error);
    throw err;
  }
  return data;
}
async function restoreIcon(puuid) {
  const p = pendingVerifications.get(puuid);
  if (!p || !p.auto || p.restored) return;
  p.restored = true;
  const client = await lcu.currentSummoner();
  if (lcu.sameRiotId(client, p.gameName, p.tagLine) && client.profileIconId === p.target) await lcu.setProfileIcon(p.originalIcon);
}

// Hintergrund-Pruefung (v6.24.0, Nutzer: "5 min alle 10 s auf Check now klicken
// ist abturnend"): Riot zeigt ein neues Icon erst nach ca. 3-5 min. Darum prueft
// der App-Prozess selbst - erst alle 10 s, nach 5 min alle 20 s - weiter, auch
// wenn die Account-Seite verlassen wird; Erfolg meldet eine Windows-Nachricht.
const VERIFY_FAST_MS = 10_000, VERIFY_SLOW_MS = 20_000, VERIFY_FAST_PHASE_MS = 5 * 60_000;
const VERIFY_KEEP_DONE_MS = 10 * 60_000;
let riotLinkedListener = null;
function onRiotLinked(fn) { riotLinkedListener = fn; }

function verificationSnapshot(puuid, p) {
  return {
    verified: p.status === 'linked', status: p.status, auto: p.auto, puuid, gameName: p.gameName, tagLine: p.tagLine,
    currentIcon: p.currentIcon, targetIcon: p.target, startedAt: p.startedAt, lastCheck: p.lastCheck,
    error: p.error || null, via: p.auto ? 'client' : 'icon', accounts: p.status === 'linked' ? p.accounts : undefined
  };
}
function scheduleVerifyPoll(puuid) {
  const p = pendingVerifications.get(puuid);
  if (!p || p.status !== 'waiting') return; // fertig: p.timer ist dann der Aufraeum-Timer
  clearTimeout(p.timer);
  if (Date.now() > p.expires) { finishVerification(puuid, 'expired'); restoreIcon(puuid).catch(() => {}); return; }
  const delay = Date.now() - p.startedAt < VERIFY_FAST_PHASE_MS ? VERIFY_FAST_MS : VERIFY_SLOW_MS;
  p.timer = setTimeout(() => { runVerifyCheck(puuid).catch(() => {}); }, delay);
}
function finishVerification(puuid, status) {
  const p = pendingVerifications.get(puuid);
  if (!p) return;
  clearTimeout(p.timer);
  p.status = status;
  // kurz behalten, damit die Account-Seite das Ergebnis noch anzeigen kann
  p.timer = setTimeout(() => { if (pendingVerifications.get(puuid) === p) pendingVerifications.delete(puuid); }, VERIFY_KEEP_DONE_MS);
}
async function runVerifyCheck(puuid) {
  const p = pendingVerifications.get(puuid);
  if (!p || p.status !== 'waiting') return p;
  if (!current || current.id !== p.userId) { pendingVerifications.delete(puuid); clearTimeout(p.timer); return null; }
  if (p.busy) return p.busy;
  p.busy = (async () => {
    try {
      const r = await riotLink({ action: 'check', puuid });
      p.lastCheck = Date.now();
      p.error = null;
      if (!r.verified) { p.currentIcon = r.currentIcon; return; }
      await restoreIcon(puuid);
      p.accounts = await listRiotAccounts();
      finishVerification(puuid, 'linked');
      if (riotLinkedListener) { try { riotLinkedListener(`${p.gameName}#${p.tagLine}`, p.auto); } catch (e) {} }
    } catch (e) {
      p.lastCheck = Date.now();
      p.error = e.message;
      if (/expired/i.test(e.message)) { await restoreIcon(puuid); finishVerification(puuid, 'expired'); }
      // sonst (Riot ausgelastet, Netz weg): einfach weiter warten
    } finally {
      p.busy = null;
      scheduleVerifyPoll(puuid);
    }
  })();
  await p.busy;
  return p;
}

async function startVerification({ gameName, tagLine, riot }) {
  if (!current) { const err = new Error('Not signed in.'); err.status = 401; throw err; }
  const existing = await listRiotAccounts();
  if (existing.length >= MAX_RIOT_ACCOUNTS) throw limitError();
  const r = await riotLink({ action: 'start', gameName, tagLine, platform: riot.platform, region: riot.region });
  const old = pendingVerifications.get(r.puuid);
  if (old) clearTimeout(old.timer);
  const pending = {
    userId: current.id, target: r.targetIcon, gameName: r.gameName, tagLine: r.tagLine, expires: Date.now() + 30 * 60 * 1000,
    auto: false, originalIcon: r.currentIcon, currentIcon: r.currentIcon, startedAt: Date.now(), lastCheck: null, status: 'waiting'
  };
  // League-Client mit diesem Account offen -> Icon automatisch umstellen
  const client = await lcu.currentSummoner();
  if (lcu.sameRiotId(client, r.gameName, r.tagLine)) {
    pending.originalIcon = client.profileIconId;
    pending.auto = await lcu.setProfileIcon(r.targetIcon);
  }
  pendingVerifications.set(r.puuid, pending);
  scheduleVerifyPoll(r.puuid);
  return verificationSnapshot(r.puuid, pending);
}

// manual = "Check now": sofort fragen (hoechstens alle 5 s), sonst nur den
// Stand der Hintergrund-Pruefung liefern.
async function checkVerification({ puuid, manual }) {
  if (!current) { const err = new Error('Not signed in.'); err.status = 401; throw err; }
  const p = pendingVerifications.get(puuid);
  if (!p || p.userId !== current.id) { const err = new Error('This check expired - please start again.'); err.status = 400; throw err; }
  if (manual && p.status === 'waiting' && (!p.lastCheck || Date.now() - p.lastCheck > 5000)) await runVerifyCheck(puuid);
  return verificationSnapshot(puuid, p);
}

// laufende Pruefungen des angemeldeten Profils (Account-Seite nach Neuladen/Seitenwechsel)
function verificationStatus() {
  if (!current) return { pending: [] };
  return {
    pending: [...pendingVerifications.entries()]
      .filter(([, p]) => p.userId === current.id)
      .map(([puuid, p]) => verificationSnapshot(puuid, p))
  };
}

async function cancelVerification({ puuid }) {
  const id = String(puuid || '');
  const p = pendingVerifications.get(id);
  if (p) clearTimeout(p.timer);
  await restoreIcon(id);
  pendingVerifications.delete(id);
  return { ok: true };
}

function clearVerifications() {
  for (const p of pendingVerifications.values()) clearTimeout(p.timer);
  pendingVerifications.clear();
}

async function setActiveRiotAccount(id) {
  if (!current) { const err = new Error('Not signed in.'); err.status = 401; throw err; }
  needId(id);
  try {
    const { error: e1 } = await supabase.from('riot_accounts').update({ is_active: false }).eq('user_id', current.id).eq('is_active', true);
    if (e1) throw e1;
    const { error } = await supabase.from('riot_accounts').update({ is_active: true }).eq('id', id).eq('user_id', current.id);
    if (error) throw error;
    return listRiotAccounts();
  } catch (e) { throw friendly(e); }
}

async function removeRiotAccount(id) {
  if (!current) { const err = new Error('Not signed in.'); err.status = 401; throw err; }
  needId(id);
  try {
    const before = await listRiotAccounts();
    const removed = before.find(a => a.id === id);
    const { error } = await supabase.from('riot_accounts').delete().eq('id', id).eq('user_id', current.id);
    if (error) throw error;
    let after = await listRiotAccounts();
    if (removed && removed.is_active && after.length) after = await setActiveRiotAccount(after[0].id);
    return after;
  } catch (e) { throw friendly(e); }
}

function getCurrent() { return current; }
async function setAvatar(id) {
  // Testinstanz: echtes Profilbild nicht ueberschreiben (v6.27.1 - fehlte, die
  // Januar-Pass-Vorschau hat so das Bild im echten Online-Profil gesetzt)
  if (!current || noPush()) return;
  try {
    const { error } = await supabase.from('profiles').update({ avatar: id }).eq('id', current.id);
    if (error) throw error;
    current.avatar = id;
    fileStorage.setItem('ttpProfile', current);
  } catch (e) { noteNetworkError(e); }
}
// Aktiver Riot-Account aus der zuletzt geladenen Liste (auch offline)
function activeRiotAccount() {
  if (!current) return null;
  return (readAuthFile().ttpRiot || []).find(a => a.is_active && a.user_id === current.id) || null;
}
// Alle verknuepften Riot-Accounts des angemeldeten Profils (lokal gespeichert)
function linkedRiotAccounts() {
  if (!current) return [];
  return (readAuthFile().ttpRiot || []).filter(a => a.user_id === current.id);
}
function getConnection() { return { status: connection, checkedAt: lastCheck, rejectedPush }; }

// ----- Freunde (v6.1.0, supabase/005-friends.sql) -----
// Gefunden wird nur ueber den TTP-Benutzernamen (Riot-Namen lassen sich
// aendern). Eine Freundschaft: requester -> addressee, pending/accepted.
function needUser() {
  if (!current) { const err = new Error('Not signed in.'); err.status = 401; throw err; }
}

// ----- Daten anderer Nutzer absichern (v6.21.0) -----
// Alles, was von anderen Profilen kommt (Freundesprofil, Activity, Tausch-/Geschenk-
// Nachrichten, Avatar), kann jeder ueber die Datenbank frei befuellen. Die Seiten bauen
// vieles per innerHTML - deshalb hier < > " ` entfernen (kein HTML/Attribut-Ausbruch
// moeglich) und IDs/Avatare streng pruefen. Zusaetzlich blockt die CSP jedes Skript.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function needId(id, msg = 'Unknown entry.') {
  if (typeof id !== 'string' || !UUID_RE.test(id)) { const err = new Error(msg); err.status = 400; throw err; }
  return id;
}
function cleanForeign(v, depth = 0) {
  if (depth > 12) return null;
  if (typeof v === 'string') return v.replace(/[<>"`]/g, '');
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (Array.isArray(v)) return v.slice(0, 5000).map(x => cleanForeign(x, depth + 1));
  if (v && typeof v === 'object') {
    const out = {};
    for (const [k, x] of Object.entries(v)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[cleanForeign(k)] = cleanForeign(x, depth + 1);
    }
    return out;
  }
  return typeof v === 'boolean' || v === null ? v : null;
}
const cleanAvatar = a => (typeof a === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(a) ? a : null);
const cleanName = n => (typeof n === 'string' && /^[A-Za-z0-9_]{1,20}$/.test(n) ? n : '?');
const cleanMsg = m => (typeof m === 'string' ? m.replace(/[<>"`]/g, '').slice(0, 80) : null);

async function searchUsers(q) {
  needUser();
  const term = String(q || '').trim();
  if (term.length < 2 || !/^[A-Za-z0-9_]+$/.test(term)) return [];
  try {
    const { data, error } = await supabase.from('profiles').select('id, username, avatar')
      .ilike('username', `${term.replace(/_/g, '\\_')}%`).neq('id', current.id).order('username').limit(8);
    if (error) throw error;
    return (data || []).map(u => ({ id: u.id, username: cleanName(u.username), avatar: cleanAvatar(u.avatar) }));
  } catch (e) { throw friendly(e); }
}

async function listFriends() {
  needUser();
  try {
    const { data: rows, error } = await supabase.from('friendships').select('*')
      .or(`requester.eq.${current.id},addressee.eq.${current.id}`).order('created_at');
    if (error) throw error;
    // (v6.23.0) der Entwickler ist fester Kontakt aller Spieler (supabase/013) - keine Freundschaft
    const [dev, unread, partners] = await Promise.all([getDevId(), chatUnreadMap(), chatPartnerIds()]);
    const isDev = !!dev && dev === current.id;
    // der Entwickler bleibt als normaler Freund hinzufuegbar (Nutzerwunsch) - dann steht er zusaetzlich unter Friends
    const friendRows = rows || [];
    const friendIds = new Set(friendRows.map(r => (r.requester === current.id ? r.addressee : r.requester)));
    const otherIds = [...new Set([...friendIds, ...(dev && !isDev ? [dev] : [])])];
    let profiles = [], snaps = [];
    if (otherIds.length) {
      const p = await supabase.from('profiles').select('id, username, avatar').in('id', otherIds);
      if (p.error) throw p.error;
      profiles = p.data || [];
      // Level o.ae. nur von Freunden lesbar (RLS) - bei offenen Anfragen leer
      const s = await supabase.from('public_profiles').select('user_id, data, updated_at').in('user_id', otherIds);
      snaps = s.error ? [] : (s.data || []);
    }
    const byId = new Map(profiles.map(p => [p.id, p]));
    const snapBy = new Map(snaps.map(s => [s.user_id, s]));
    const view = r => {
      const otherId = r.userId || (r.requester === current.id ? r.addressee : r.requester);
      const p = byId.get(otherId) || {};
      const snap = snapBy.get(otherId);
      const st = snap && snap.data && snap.data.stats;
      return {
        id: r.id, userId: otherId, username: cleanName(p.username), avatar: cleanAvatar(p.avatar),
        level: st && st.level && Number.isFinite(Number(st.level.level)) ? Math.floor(Number(st.level.level)) : null,
        lastSeen: snap ? snap.updated_at : null,
        unread: unread[otherId] || 0,
        isDev: otherId === dev
      };
    };
    const out = { friends: [], incoming: [], outgoing: [], dev: null, isDev, players: [] };
    if (dev && !isDev) out.dev = view({ id: null, userId: dev });
    // (v6.23.0) nur der Entwickler: ein-/ausklappbare Liste ALLER uebrigen Spieler
    // (Name + Avatar; wer ihm geschrieben hat, steht oben)
    if (isDev) {
      const { data: all, error: e2 } = await supabase.from('profiles').select('id, username, avatar').neq('id', current.id).order('username').limit(1000);
      if (e2) throw e2;
      const rank = new Map(partners.map((id, i) => [id, i]));
      out.players = (all || []).filter(p => !friendIds.has(p.id) && UUID_RE.test(String(p.id)))
        .map(p => ({ id: null, userId: p.id, username: cleanName(p.username), avatar: cleanAvatar(p.avatar), level: null, lastSeen: null, unread: unread[p.id] || 0, chatted: rank.has(p.id) }))
        .sort((a, b) => (b.unread - a.unread) || ((rank.has(a.userId) ? rank.get(a.userId) : 1e9) - (rank.has(b.userId) ? rank.get(b.userId) : 1e9)) || a.username.localeCompare(b.username));
    }
    friendRows.forEach(r => {
      if (r.status === 'accepted') out.friends.push(view(r));
      else if (r.addressee === current.id) out.incoming.push(view(r));
      else out.outgoing.push(view(r));
    });
    out.friends.sort((a, b) => a.username.localeCompare(b.username));
    return out;
  } catch (e) { throw friendly(e); }
}

async function sendFriendRequest(userId) {
  needUser();
  needId(userId, 'Unknown player.');
  if (!userId || userId === current.id) { const err = new Error('You cannot add yourself.'); err.status = 400; throw err; }
  try {
    // Hat der andere schon angefragt? Dann einfach annehmen.
    const { data: existing, error: e1 } = await supabase.from('friendships').select('*')
      .or(`and(requester.eq.${userId},addressee.eq.${current.id}),and(requester.eq.${current.id},addressee.eq.${userId})`);
    if (e1) throw e1;
    const ex = (existing || [])[0];
    if (ex) {
      if (ex.status === 'accepted') { const err = new Error('You are already friends.'); err.status = 400; throw err; }
      if (ex.requester === userId) return acceptFriendRequest(ex.id);
      const err = new Error('Request already sent.'); err.status = 400; throw err;
    }
    const { error } = await supabase.from('friendships').insert({ requester: current.id, addressee: userId });
    if (error) throw error;
    return listFriends();
  } catch (e) { throw friendly(e); }
}

async function acceptFriendRequest(id) {
  needUser();
  needId(id);
  try {
    const { error } = await supabase.from('friendships').update({ status: 'accepted' }).eq('id', id).eq('addressee', current.id);
    if (error) throw error;
    return listFriends();
  } catch (e) { throw friendly(e); }
}

// Ablehnen, zurueckziehen oder Freundschaft beenden
async function removeFriendship(id) {
  needUser();
  needId(id);
  try {
    const { error } = await supabase.from('friendships').delete().eq('id', id);
    if (error) throw error;
    return listFriends();
  } catch (e) { throw friendly(e); }
}

// Momentaufnahme des eigenen Profils, die Freunde sehen (Widgets, Level,
// Cosmetics, Theme, Rang, Pool) - der Server baut sie, cloud.js laedt hoch.
async function publishProfile(snapshot) {
  if (!current || noPush()) return { ok: false }; // Testinstanz: echtes Profil nicht ueberschreiben (v6.19.0)
  try {
    const { error } = await supabase.from('public_profiles')
      .upsert({ user_id: current.id, data: { ...snapshot, username: current.username, avatar: current.avatar || null }, updated_at: new Date().toISOString() });
    if (error) throw error;
    return { ok: true };
  } catch (e) { noteNetworkError(e); return { ok: false }; }
}

// Activity der Freunde (v6.2.0) aus ihren Profil-Momentaufnahmen
async function friendsActivity() {
  needUser();
  try {
    const { friends } = await listFriends();
    if (!friends.length) return [];
    const { data, error } = await supabase.from('public_profiles').select('user_id, data').in('user_id', friends.map(f => f.userId));
    if (error) throw error;
    const byId = new Map(friends.map(f => [f.userId, f]));
    const out = [];
    (data || []).forEach(row => {
      const f = byId.get(row.user_id);
      const acts = row.data && Array.isArray(row.data.activity) ? row.data.activity.slice(0, 100) : [];
      acts.forEach(ev => { if (ev && typeof ev === 'object') out.push({ ...cleanForeign(ev), userId: row.user_id, username: f.username, avatar: f.avatar }); });
    });
    return out.sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0)).slice(0, 30);
  } catch (e) { throw friendly(e); }
}

// ----- Booster verschenken (v6.6.0, supabase/007-booster-gifts.sql) -----
async function sendBoosterGift({ to, set, qty, message }) {
  needUser();
  qty = Math.floor(Number(qty) || 1);
  const msg = String(message || '').replace(/\s+/g, ' ').trim().slice(0, 80) || null;
  if (!to || to === current.id) { const err = new Error('Pick a friend to send it to.'); err.status = 400; throw err; }
  needId(to, 'Pick a friend to send it to.');
  return withPushHold(async () => {
  const taken = progression.takeBoostersForGift(set, qty);
  if (!taken.ok) { const err = new Error(taken.error); err.status = 400; throw err; }
  try {
    const { error } = await supabase.from('booster_gifts').insert({ sender: current.id, recipient: to, set_id: set, qty, message: msg });
    if (error) {
      // RLS lehnt ab = keine Freunde (mehr)
      if (/row-level security/i.test(error.message || '')) { const err = new Error('You can only send gifts to friends.'); err.status = 400; throw err; }
      if (/online inventory|sent a lot/i.test(error.message || '')) { const err = new Error(error.message); err.status = 400; throw err; }
      throw error;
    }
    return { ok: true, owned: taken.owned };
  } catch (e) {
    progression.returnGiftBoosters(set, qty);
    throw friendly(e);
  }
  });
}
// Offene Geschenke beobachten: Supabase Realtime meldet neue Zeilen sofort
// (RLS: nur eigene), dazu alle 60 s ein Abgleich als Rueckfallebene. Die
// Seiten hoeren ueber /api/events (SSE) mit und lassen das Symbol leuchten.
let pendingGifts = 0, pendingTrades = 0, giftChannel = null, giftTimer = null;
const giftListeners = new Set();
function onGiftsChange(fn) { giftListeners.add(fn); return () => giftListeners.delete(fn); }
function getPendingGifts() { return pendingGifts; }
function getNotices() {
  const chats = Object.values(unreadChats).reduce((a, n) => a + n, 0);
  return { gifts: pendingGifts, trades: pendingTrades, chats, chatFrom: unreadChats, chatPing: lastIncomingChat };
}
const emitNotices = () => giftListeners.forEach(fn => { try { fn(getNotices()); } catch (e) {} });
function setPending(n) {
  if (n === pendingGifts) return;
  pendingGifts = n;
  emitNotices();
}
function setPendingTrades(n) {
  if (n === pendingTrades) return;
  pendingTrades = n;
  emitNotices();
}
// Tausch: offene Angebote AN mich + entschiedene eigene, noch nicht abgerechnet
async function refreshPendingTrades() {
  if (!current) { setPendingTrades(0); return 0; }
  try {
    const me = current.id;
    const { data, error } = await supabase.from('sticker_trades').select('id, proposer, partner, status, proposer_settled')
      .or(`and(partner.eq.${me},status.eq.open),and(proposer.eq.${me},proposer_settled.eq.false,status.neq.open)`);
    if (error) throw error;
    setPendingTrades((data || []).length);
  } catch (e) { noteNetworkError(e); }
  return pendingTrades;
}
async function refreshPendingGifts() {
  if (!current) { setPending(0); return 0; }
  try {
    const { data, error } = await supabase.from('booster_gifts').select('qty')
      .eq('recipient', current.id).is('claimed_at', null);
    if (error) throw error;
    setPending((data || []).reduce((a, r) => a + r.qty, 0));
  } catch (e) { noteNetworkError(e); }
  return pendingGifts;
}
async function watchGifts() {
  unwatchGifts();
  if (!current) return;
  const me = current.id;
  refreshPendingGifts(); refreshPendingTrades(); refreshUnreadChats();
  giftTimer = setInterval(() => { refreshPendingGifts(); refreshPendingTrades(); refreshUnreadChats(); }, 60000);
  try {
    try { await supabase.realtime.setAuth(); } catch (e) {}
    giftChannel = supabase.channel(`gifts-${me}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'booster_gifts', filter: `recipient=eq.${me}` }, () => refreshPendingGifts())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sticker_trades', filter: `partner=eq.${me}` }, () => refreshPendingTrades())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sticker_trades', filter: `proposer=eq.${me}` }, () => refreshPendingTrades())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `recipient=eq.${me}` }, () => {
        lastIncomingChat = Date.now(); // offene Chatfenster holen daraufhin nach
        unreadChats = {}; refreshUnreadChats().then(emitNotices);
      })
      .subscribe();
  } catch (e) { /* Realtime nicht verfuegbar - der 60-s-Abgleich reicht */ }
}
function unwatchGifts() {
  clearInterval(giftTimer); giftTimer = null;
  if (giftChannel) { try { supabase.removeChannel(giftChannel); } catch (e) {} giftChannel = null; }
  setPending(0); setPendingTrades(0);
  unreadChats = {}; lastIncomingChat = 0; devId = undefined;
}

// ----- Sticker tauschen (v6.6.0, supabase/009-sticker-trades.sql) -----
const badReq = msg => { const err = new Error(msg); err.status = 400; return err; };
async function createTrade({ to, give, want, message }) {
  needUser();
  const g = progression.normTradeItems(give), w = progression.normTradeItems(want);
  if (!g || !w) throw badReq('Pick 1 to 10 stickers on each side.');
  if (!to || to === current.id) throw badReq('Pick a friend to trade with.');
  needId(to, 'Pick a friend to trade with.');
  const msg = String(message || '').replace(/\s+/g, ' ').trim().slice(0, 80) || null;
  return withPushHold(async () => {
  const res = progression.tradeReserve(g, w);
  if (!res.ok) throw badReq(res.error);
  try {
    const { error } = await supabase.from('sticker_trades').insert({ proposer: current.id, partner: to, give: g, want: w, message: msg });
    if (error) {
      if (/row-level security/i.test(error.message || '')) throw badReq('You can only trade with friends.');
      if (/online collection|too many open|a lot of trade/i.test(error.message || '')) throw badReq(error.message);
      throw error;
    }
    return { ok: true };
  } catch (e) {
    progression.tradeUnreserve(g, w);
    throw e.status === 400 ? e : friendly(e);
  }
  });
}
async function decideTrade(id, decision) {
  needUser();
  if (!['accepted', 'declined', 'cancelled'].includes(decision)) throw badReq('Unknown action.');
  needId(id, 'This offer is no longer open.');
  try {
    const { data: row, error } = await supabase.from('sticker_trades').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    if (!row || row.status !== 'open') throw badReq('This offer is no longer open.');
    const g = progression.normTradeItems(row.give) || [], w = progression.normTradeItems(row.want) || [];
    if (decision === 'accepted') {
      if (row.partner !== current.id) throw badReq('Only the other player can accept this.');
      await withPushHold(async () => {
        const took = progression.tradeAcceptTake(g, w);
        if (!took.ok) throw badReq(took.error);
        let done = null;
        try {
          const r = await supabase.rpc('decide_sticker_trade', { trade_id: id, decision });
          if (r.error) throw (/online collection/i.test(r.error.message || '') ? badReq(r.error.message) : r.error);
          done = (r.data || [])[0];
        } catch (e) { progression.tradeAcceptRollback(g, w); throw e; }
        if (!done) { progression.tradeAcceptRollback(g, w); throw badReq('This offer is no longer open.'); }
        progression.tradeReceive(g);
      });
    } else {
      const r = await supabase.rpc('decide_sticker_trade', { trade_id: id, decision });
      if (r.error) throw r.error;
      if (!(r.data || []).length) throw badReq('This offer is no longer open.');
      if (decision === 'cancelled') await settleTrades();
    }
    refreshPendingTrades();
    return { ok: true };
  } catch (e) { throw e.status === 400 ? e : friendly(e); }
}
// Eigene entschiedene Angebote genau einmal abrechnen
async function settleTrades() {
  if (noPush()) return []; // Testinstanz: echte Tausche nicht hier abrechnen (v6.19.0)
  const { data, error } = await supabase.rpc('settle_sticker_trades');
  if (error) throw error;
  const rows = data || [];
  progression.tradeSettle(rows);
  return rows;
}
async function listTrades() {
  needUser();
  try {
    const settled = await settleTrades();
    const me = current.id;
    const { data, error } = await supabase.from('sticker_trades').select('*')
      .or(`proposer.eq.${me},partner.eq.${me}`).order('created_at', { ascending: false }).limit(40);
    if (error) throw error;
    const rows = data || [];
    const ids = [...new Set(rows.map(r => (r.proposer === me ? r.partner : r.proposer)))];
    let profs = [];
    if (ids.length) { const p = await supabase.from('profiles').select('id, username, avatar').in('id', ids); profs = p.data || []; }
    const by = new Map(profs.map(p => [p.id, p]));
    const newly = new Set(settled.map(r => r.id));
    const view = r => {
      const mine = r.proposer === me, other = by.get(mine ? r.partner : r.proposer) || {};
      const g = progression.normTradeItems(r.give) || [], w = progression.normTradeItems(r.want) || [];
      // aus MEINER Sicht: was ich gebe / bekomme
      const iGive = mine ? g : w, iGet = mine ? w : g;
      const out = { id: r.id, mine, with: { id: mine ? r.partner : r.proposer, username: cleanName(other.username), avatar: cleanAvatar(other.avatar) },
        give: iGive, get: iGet, myFee: progression.tradeFee(g, w), theirFee: progression.tradeFee(g, w),
        message: cleanMsg(r.message), status: r.status, at: r.created_at, decidedAt: r.decided_at, justSettled: newly.has(r.id) };
      if (!mine && r.status === 'open') {
        out.missing = progression.missingStickers(iGive);
        out.warnings = progression.tradeWarnings(iGive);
      }
      return out;
    };
    const all = rows.map(view);
    refreshPendingTrades();
    return {
      incoming: all.filter(t => !t.mine && t.status === 'open'),
      outgoing: all.filter(t => t.mine && t.status === 'open'),
      history: all.filter(t => t.status !== 'open').slice(0, 15),
      coins: progression.tradeInfo().coins
    };
  } catch (e) { throw e.status === 400 ? e : friendly(e); }
}

// Offene Geschenke abholen (atomar in der Datenbank) und lokal gutschreiben
async function claimBoosterGifts() {
  if (!current || noPush()) return { gifts: [] }; // Testinstanz: echte Geschenke nicht abholen (v6.19.0)
  try {
    const { data, error } = await supabase.rpc('claim_booster_gifts');
    if (error) throw error;
    const rows = data || [];
    setPending(0);
    if (!rows.length) return { gifts: [] };
    progression.receiveGiftBoosters(rows);
    const ids = [...new Set(rows.map(r => r.sender))];
    const { data: profs } = await supabase.from('profiles').select('id, username, avatar').in('id', ids);
    const by = new Map((profs || []).map(p => [p.id, p]));
    return { gifts: rows.map(r => ({ id: r.id, from: by.get(r.sender) ? cleanName(by.get(r.sender).username) : 'A friend', avatar: cleanAvatar((by.get(r.sender) || {}).avatar), set: r.set_id, setName: (require('./stickers').getSet(r.set_id) || {}).name || cleanForeign(r.set_id), qty: r.qty, message: cleanMsg(r.message), at: r.created_at })) };
  } catch (e) { noteNetworkError(e); return { gifts: [], error: String(e.message || e) }; }
}

async function getFriendProfile(userId) {
  needUser();
  needId(userId, 'Unknown player.');
  try {
    const { data, error } = await supabase.from('public_profiles').select('data, updated_at').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    if (!data) { const err = new Error("This profile isn't available - you may not be friends (yet), or they haven't opened the app since."); err.status = 404; throw err; }
    const snap = cleanForeign(data.data && typeof data.data === 'object' ? data.data : {});
    snap.username = cleanName(snap.username);
    snap.avatar = cleanAvatar(snap.avatar);
    return { ...snap, updatedAt: data.updated_at };
  } catch (e) { throw e.status === 404 ? e : friendly(e); }
}

// ----- Entwickler-Kontakt + Chat (v6.23.0, supabase/013-dev-and-chat.sql) -----
let devId; // undefined = noch nicht gefragt, '' = (noch) kein 013 auf dem Server
async function getDevId() {
  if (devId) return devId;
  try {
    const { data, error } = await supabase.rpc('ttp_dev_id');
    if (error) throw error;
    devId = UUID_RE.test(String(data)) ? String(data) : '';
  } catch (e) { devId = ''; }
  return devId || null;
}
async function chatUnreadMap() {
  try {
    const { data, error } = await supabase.rpc('chat_unread');
    if (error) throw error;
    const out = {};
    (data || []).forEach(r => { if (UUID_RE.test(String(r.sender))) out[r.sender] = Math.max(0, Math.floor(Number(r.unread) || 0)); });
    return out;
  } catch (e) { return {}; }
}
async function chatPartnerIds() {
  try {
    const { data, error } = await supabase.rpc('chat_partners');
    if (error) throw error;
    return (data || []).map(r => String(r.partner)).filter(id => UUID_RE.test(id));
  } catch (e) { return []; }
}
// fremde Nachrichten: nur Text, ohne Steuerzeichen (die Seite setzt sie per textContent)
const cleanChat = b => (typeof b === 'string' ? b.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').slice(0, 500) : '');
let unreadChats = {}, lastIncomingChat = 0;
async function refreshUnreadChats() {
  if (!current) { unreadChats = {}; return; }
  const next = await chatUnreadMap();
  if (JSON.stringify(next) === JSON.stringify(unreadChats)) return;
  unreadChats = next;
  emitNotices();
}
async function chatHistory(userId, after) {
  needUser();
  needId(userId, 'Unknown player.');
  const me = current.id;
  try {
    let q = supabase.from('chat_messages').select('id, sender, body, created_at, read_at')
      .or(`and(sender.eq.${me},recipient.eq.${userId}),and(sender.eq.${userId},recipient.eq.${me})`)
      .order('id', { ascending: false }).limit(80);
    const afterId = Math.floor(Number(after) || 0);
    if (afterId > 0) q = q.gt('id', afterId);
    const { data, error } = await q;
    if (error) throw error;
    const messages = (data || []).reverse().map(m => ({ id: Number(m.id), mine: m.sender === me, body: cleanChat(m.body), at: m.created_at, read: !!m.read_at }));
    if (messages.some(m => !m.mine && !m.read)) {
      await supabase.rpc('mark_chat_read', { other: userId });
      refreshUnreadChats();
    }
    return { messages };
  } catch (e) { throw friendly(e); }
}
async function sendChat({ to, body }) {
  needUser();
  needId(to, 'Pick someone to write to.');
  if (to === current.id) throw badReq('You cannot write to yourself.');
  const text = String(body || '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
    .replace(/\n{3,}/g, '\n\n').trim();
  if (!text) throw badReq('Write something first.');
  if (text.length > 500) throw badReq('Messages can be at most 500 characters.');
  try {
    const { data, error } = await supabase.from('chat_messages').insert({ sender: current.id, recipient: to, body: text }).select('id, created_at').single();
    if (error) {
      if (/row-level security/i.test(error.message || '')) throw badReq('You can only chat with friends.');
      if (/TTP_CHAT_LIMIT/.test(error.message || '')) throw badReq(String(error.message).replace(/^.*TTP_CHAT_LIMIT:\s*/, ''));
      if (/relation .* does not exist|could not find the table/i.test(error.message || '')) throw badReq('Chat is being set up on the server - please try again later.');
      throw error;
    }
    return { message: { id: Number(data.id), mine: true, body: text, at: data.created_at, read: false } };
  } catch (e) { throw e.status === 400 ? e : friendly(e); }
}

module.exports = {
  restoreSession, signUp, signIn, signOut, requestPasswordReset, completePasswordReset, updateAccount,
  listRiotAccounts, startVerification, checkVerification, cancelVerification, verificationStatus, onRiotLinked, setActiveRiotAccount, removeRiotAccount,
  getCurrent, getConnection, isOnline, offlineError, checkConnection, linkedRiotAccounts, usernameAvailable, MAX_RIOT_ACCOUNTS, getChallengeRun, activeRiotAccount, setAvatar,
  searchUsers, listFriends, sendFriendRequest, acceptFriendRequest, removeFriendship, publishProfile, getFriendProfile, friendsActivity,
  sendBoosterGift, claimBoosterGifts, onGiftsChange, getPendingGifts, refreshPendingGifts, getNotices,
  createTrade, decideTrade, listTrades, chatHistory, sendChat, tradeWarnings: items => progression.tradeWarnings(progression.normTradeItems(items) || [])
};
