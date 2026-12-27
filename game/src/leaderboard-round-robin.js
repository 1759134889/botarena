// leaderboard-round-robin.js — every pair meets on shared seeds, both seat orders, 3/1/0 league points.
'use strict';
const LeaderboardRoundRobin = (() => {
  const LEAGUE_SEEDS = [11, 42, 97, 2026];
  // Each duel already plays its 30 orders twice with seats swapped, so a pair meeting on a
  // seed covers both seat orders; the table aggregates wins, draws, losses and average score.
  function runRoundRobin(bots, seeds) {
    const table = new Map(bots.map((b) => [b.id, {
      id: b.id, name: b.name, played: 0, wins: 0, draws: 0, losses: 0,
      leaguePoints: 0, scoreFor: 0, scoreAgainst: 0, ordersWon: 0,
    }]));
    const meetings = [];
    for (let i = 0; i < bots.length; i++) {
      for (let j = i + 1; j < bots.length; j++) {
        for (const seed of seeds) {
          const log = DuelEngine.runDuel(bots[i], bots[j], seed);
          const a = table.get(bots[i].id), b = table.get(bots[j].id);
          a.played++; b.played++;
          a.scoreFor += log.totals[0]; a.scoreAgainst += log.totals[1];
          b.scoreFor += log.totals[1]; b.scoreAgainst += log.totals[0];
          a.ordersWon += log.legs[0].won[0] + log.legs[1].won[1];
          b.ordersWon += log.legs[0].won[1] + log.legs[1].won[0];
          if (log.winner === null) { a.draws++; b.draws++; a.leaguePoints += 1; b.leaguePoints += 1; }
          else if (log.winner === bots[i].id) { a.wins++; b.losses++; a.leaguePoints += 3; }
          else { b.wins++; a.losses++; b.leaguePoints += 3; }
          meetings.push({ a: bots[i].name, b: bots[j].name, seed, totals: log.totals, winner: log.winner, hash: log.hash });
        }
      }
    }
    const rows = [...table.values()].map((r) => ({
      ...r,
      averageScore: r.played ? r.scoreFor / r.played : 0,
      difference: r.scoreFor - r.scoreAgainst,
    })).sort((x, y) => y.leaguePoints - x.leaguePoints || y.difference - x.difference || y.averageScore - x.averageScore || x.name.localeCompare(y.name));
    return { seeds: seeds.slice(), rows, meetings };
  }
  return { LEAGUE_SEEDS, runRoundRobin };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = LeaderboardRoundRobin;
