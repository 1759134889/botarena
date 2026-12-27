// duel-log-export-import.js — export a full duel log as JSON, import it back and verify its hash.
'use strict';
const DuelLogExportImport = (() => {
  function exportDuelLogJson(log) {
    return JSON.stringify(log, null, 2);
  }
  function downloadDuelLog(log) {
    const blob = new Blob([exportDuelLogJson(log)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'botarena-duel-seed-' + log.seed + '-' + log.hash + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }
  // Import validates the shape, then re-runs the duel from seed + bot ids when both bots are
  // known, so a tampered or stale log is caught by hash instead of trusted blindly.
  function importDuelLogJson(text, botsById) {
    let log;
    try { log = JSON.parse(text); } catch (err) { throw new Error('Not valid JSON: ' + err.message); }
    if (!log || log.app !== 'BotArena' || !Array.isArray(log.legs) || log.legs.length !== 2 ||
        !Array.isArray(log.orders) || log.orders.length !== DuelEngine.ORDERS_PER_DUEL ||
        !Array.isArray(log.bots) || log.bots.length !== 2) {
      throw new Error('Not a BotArena duel log (needs app, seed, 2 bots, 30 orders, 2 legs).');
    }
    const recomputed = DuelEngine.shortHash(JSON.stringify({ ...log, hash: undefined }));
    const hashOk = recomputed === log.hash;
    let rerun = null;
    const botA = botsById[log.bots[0].id], botB = botsById[log.bots[1].id];
    if (botA && botB) rerun = DuelEngine.runDuel(botA, botB, log.seed);
    return { log, hashOk, recomputed, rerun, rerunMatches: rerun ? rerun.hash === log.hash : null };
  }
  return { exportDuelLogJson, downloadDuelLog, importDuelLogJson };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DuelLogExportImport;
