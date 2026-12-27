// BotArena engine audit — run: node tests/engine.test.mjs
// Re-derives every duel from first principles and checks the brief's rules.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
globalThis.BotInterface = require('../game/src/bot-interface.js');
globalThis.DuelEngine = require('../game/src/duel-engine.js');
globalThis.ReferenceBots = require('../game/src/reference-bots.js');
globalThis.LeaderboardRoundRobin = require('../game/src/leaderboard-round-robin.js');
globalThis.VersionComparison = require('../game/src/version-comparison.js');
globalThis.DuelLogExportImport = require('../game/src/duel-log-export-import.js');

let failures = 0;
const check = (cond, label) => { if (!cond) { failures++; console.error('FAIL', label); } };
const { all, byId, taktikV1, taktikV2, sprint, marge, zufallFix } = ReferenceBots;

check(all.length >= 4, 'at least four reference bots');
for (const a of all) for (const b of all) for (let seed = 0; seed < 30; seed++) {
  const log = DuelEngine.runDuel(a, b, seed);
  check(log.orders.length === 30, 'exactly 30 orders');
  for (const o of log.orders) {
    check(o.size >= 1 && o.size <= 5, 'order size 1-5');
    check(o.ceiling >= 8 && o.ceiling <= 28, 'ceiling 8-28');
    check(o.cost === 3 * o.size, 'cost is 3 per unit');
  }
  check(log.legs.length === 2, 'two seat-swapped legs');
  check(log.legs[0].seats[0] === a.id && log.legs[1].seats[0] === b.id, 'seats swapped in leg 2');
  for (const leg of log.legs) {
    let capacity = [24, 24], score = [0, 0];
    for (const e of leg.entries) {
      e.bids.forEach((bid, seat) => {
        const v = DuelEngine.validateBid(bid, e, capacity[seat]);
        check(v.valid === e.valid[seat], 'bid validity matches rules');
      });
      if (e.valid[0] && e.valid[1] && e.bids[0] === e.bids[1]) {
        check(e.winnerSeat === DuelEngine.TIE_BREAK_SEAT, 'equal bids go to fixed seat priority');
      }
      if (e.winnerSeat !== null) {
        check(e.profit === e.bids[e.winnerSeat] - e.cost, 'winner earns bid minus cost');
        capacity[e.winnerSeat] -= e.size;
        score[e.winnerSeat] += e.profit;
        check(capacity[e.winnerSeat] >= 0, 'capacity never negative');
      }
      check(JSON.stringify(capacity) === JSON.stringify(e.capacityAfter), 'capacity trail');
      check(JSON.stringify(score) === JSON.stringify(e.scoreAfter), 'score trail');
      check(typeof e.why === 'string' && e.why.length > 20, 'every order explains why');
    }
  }
  check(log.totals[0] === log.legs[0].score[0] + log.legs[1].score[1], 'total A across legs');
  check(log.totals[1] === log.legs[0].score[1] + log.legs[1].score[0], 'total B across legs');
  const again = DuelEngine.runDuel(a, b, seed);
  check(JSON.stringify(log) === JSON.stringify(again), 'same seed + bots = same log (deterministic)');
}
const league = LeaderboardRoundRobin.runRoundRobin(all, LeaderboardRoundRobin.LEAGUE_SEEDS);
for (const row of league.rows) {
  check(row.wins + row.draws + row.losses === row.played, 'league W/D/L adds up');
  check(row.leaguePoints === row.wins * 3 + row.draws, 'league points 3/1/0');
}
const cmp = VersionComparison.compareVersions(taktikV1, taktikV2, [sprint, marge, zufallFix], VersionComparison.COMPARE_SEEDS);
check(cmp.delta > 0, 'Taktik v2 beats v1 on identical tasks, delta=' + cmp.delta);
check(cmp.changed.length > 0, 'version comparison lists changed orders');
const log = DuelEngine.runDuel(taktikV2, sprint, 42);
const imported = DuelLogExportImport.importDuelLogJson(DuelLogExportImport.exportDuelLogJson(log), byId);
check(imported.hashOk && imported.rerunMatches, 'exported log imports and re-runs to the same hash');
console.log(failures === 0 ? 'All BotArena engine checks passed.' : failures + ' checks FAILED');
process.exit(failures === 0 ? 0 : 1);
