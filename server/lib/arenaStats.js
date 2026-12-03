// Arena-Profil-Widgets (v6.13.0): nur Daten, die WAEHREND Arena-Challenges
// gesammelt wurden (Nutzervorgabe: keine Altdaten aus der Match-Historie).
// Siege/Champions kommen aus dem XP-Ledger (progression.arenaLifetime), hier
// liegen die Titel pro Summoner: Riot God / Elder God / Ultimate God, sobald
// die jeweilige Arena-Challenge geschafft ist (recordTitle aus server.js
// processArena), und seit v6.20.0 alle je geschafften Champions (won), die in
// die naechste Stufe mitgenommen werden.
//
// v6.20.1 (Nutzer): beides liegt jetzt im Fortschritt des Kontos
// (progression.arenaChain) und reist damit in die Cloud - auch nach einem
// Reset und auf einem anderen PC geht nichts verloren. Die alte lokale Datei
// (ttp-data/arena-stats/<puuid>.json) wird beim Lesen einmalig mit eingemischt.
const fs = require('fs');
const path = require('path');
const { dataSubdir } = require('./dataPaths');
const progression = require('./progression');

const TITLE_ORDER = ['riot', 'elder', 'ultimate'];

function fileFor(puuid) {
  return path.join(dataSubdir('arena-stats'), `${String(puuid).replace(/[^\w-]/g, '_')}.json`);
}
function readLocal(puuid) {
  try { return { titles: {}, won: {}, ...JSON.parse(fs.readFileSync(fileFor(puuid), 'utf-8')) }; } catch (e) { return { titles: {}, won: {} }; }
}
// Konto-Stand, alte lokale Datei einmalig uebernommen
function read(puuid) {
  const local = readLocal(puuid);
  if (Object.keys(local.titles).length || Object.keys(local.won).length) {
    progression.mergeArenaChain(puuid, local);
    // uebernommen -> lokale Datei weg, sonst wuerde sie bei jedem Lesen erneut gemischt
    try { fs.rmSync(fileFor(puuid), { force: true }); } catch (e) {}
  }
  return progression.getArenaChain(puuid);
}

function recordTitle(puuid, variant, at = Date.now()) {
  if (!puuid || !TITLE_ORDER.includes(variant)) return false;
  if (read(puuid).titles[variant]) return false;
  return progression.mergeArenaChain(puuid, { titles: { [variant]: at } });
}

// { championKey: { at, matchId } } - nur hinzufuegen
function rememberWon(puuid, won) {
  if (!puuid || !won) return false;
  read(puuid);
  return progression.mergeArenaChain(puuid, { won });
}
function everWon(puuid) {
  return puuid ? read(puuid).won : {};
}

function titles(puuid) {
  const t = puuid ? read(puuid).titles : {};
  return TITLE_ORDER.map(id => ({ id, at: t[id] || null }));
}

module.exports = { recordTitle, titles, rememberWon, everWon };
