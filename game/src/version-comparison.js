// version-comparison.js — bot version X vs Y against the same three opponents on the same seeds.
'use strict';
const VersionComparison = (() => {
  const COMPARE_SEEDS = [7, 42, 123, 2026];
  function changedOrders(logX, logY, opponentName) {
    const changed = [];
    for (let leg = 0; leg < 2; leg++) {
      for (let i = 0; i < DuelEngine.ORDERS_PER_DUEL; i++) {
        const ex = logX.legs[leg].entries[i];
        const ey = logY.legs[leg].entries[i];
        // The compared bot sits in seat 0 in leg 0 and seat 1 in leg 1 (seats swapped).
        const seat = leg === 0 ? 0 : 1;
        const xWon = ex.winnerSeat === seat, yWon = ey.winnerSeat === seat;
        const xProfit = xWon ? ex.profit : 0, yProfit = yWon ? ey.profit : 0;
        if (xWon !== yWon || xProfit !== yProfit || ex.bids[seat] !== ey.bids[seat]) {
          changed.push({
            opponent: opponentName, seed: logX.seed, leg: leg + 1, order: i + 1,
            size: ex.size, ceiling: ex.ceiling,
            bidX: ex.bids[seat], bidY: ey.bids[seat],
            resultX: xWon ? 'won +' + xProfit : 'lost/passed',
            resultY: yWon ? 'won +' + yProfit : 'lost/passed',
            delta: yProfit - xProfit,
          });
        }
      }
    }
    return changed;
  }
  function compareVersions(botX, botY, opponents, seeds) {
    const rows = [];
    let changed = [];
    let totalX = 0, totalY = 0, winsX = 0, winsY = 0, drawsX = 0, drawsY = 0;
    for (const opponent of opponents) {
      let scoreX = 0, scoreY = 0, againstX = 0, againstY = 0;
      for (const seed of seeds) {
        const logX = DuelEngine.runDuel(botX, opponent, seed);
        const logY = DuelEngine.runDuel(botY, opponent, seed);
        scoreX += logX.totals[0]; againstX += logX.totals[1];
        scoreY += logY.totals[0]; againstY += logY.totals[1];
        if (logX.winner === botX.id) winsX++; else if (logX.winner === null) drawsX++;
        if (logY.winner === botY.id) winsY++; else if (logY.winner === null) drawsY++;
        changed = changed.concat(changedOrders(logX, logY, opponent.name));
      }
      rows.push({ opponent: opponent.name, scoreX, scoreY, againstX, againstY, delta: scoreY - scoreX });
      totalX += scoreX; totalY += scoreY;
    }
    changed.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
    return { botX: botX.name, botY: botY.name, seeds: seeds.slice(), rows, totalX, totalY, delta: totalY - totalX, winsX, winsY, drawsX, drawsY, changed };
  }
  return { COMPARE_SEEDS, compareVersions, changedOrders };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = VersionComparison;
