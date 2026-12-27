// duel-engine.js — deterministic sealed-bid delivery duel: 30 orders, 24 capacity, cost 3/unit, two seat-swapped legs.
'use strict';
const DuelEngine = (() => {
  const ORDERS_PER_DUEL = 30;
  const START_CAPACITY = 24;
  const COST_PER_UNIT = 3;
  const TIE_BREAK_SEAT = 0; // fixed seat priority: seat 0 wins equal valid bids, shown in the UI

  function hashSeed(seed) {
    const text = String(seed);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(state) {
    let a = state >>> 0;
    return function nextRandom() {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // The order sequence is a pure function of the seed: same seed, same 30 orders, forever.
  function generateOrders(seed) {
    const rng = mulberry32(hashSeed('botarena-orders:' + seed));
    const orders = [];
    for (let i = 0; i < ORDERS_PER_DUEL; i++) {
      // Size 1..5, weighted small: 24 capacity against 30 orders is already scarce,
      // so a uniform size would leave the last third of every leg unclaimable.
      const size = [1, 1, 2, 2, 2, 3, 3, 3, 4, 5][Math.floor(rng() * 10)];
      // Ceiling 8..28, usually above cost so the order is contestable; ~1 in 8 orders is
      // priced under cost on purpose, so "no valid bid" really happens and must be handled.
      const generous = rng() < 0.12 ? -Math.floor(rng() * 9) : 1 + Math.floor(rng() * 14);
      const ceiling = Math.max(8, Math.min(28, COST_PER_UNIT * size + generous));
      orders.push({ index: i, size, ceiling, cost: COST_PER_UNIT * size });
    }
    return orders;
  }
  // A bid is valid only above cost, at or under the ceiling, with capacity to carry the order.
  function validateBid(bid, order, capacityLeft) {
    if (bid === null || bid === undefined) return { valid: false, reason: 'pass' };
    if (!Number.isInteger(bid)) return { valid: false, reason: 'not an integer bid' };
    if (capacityLeft < order.size) return { valid: false, reason: 'not enough capacity left (' + capacityLeft + ' < ' + order.size + ')' };
    if (bid <= order.cost) return { valid: false, reason: 'bid ' + bid + ' is not above cost ' + order.cost };
    if (bid > order.ceiling) return { valid: false, reason: 'bid ' + bid + ' is above the ceiling ' + order.ceiling };
    return { valid: true, reason: 'valid' };
  }
  function explainOrder(entry, names) {
    const [a, b] = entry.bids;
    const va = entry.valid[0], vb = entry.valid[1];
    if (entry.winnerSeat === null) {
      return 'No valid bid, so the order goes to nobody. ' +
        names[0] + ': ' + (a === null ? 'passed' : 'bid ' + a + ' (' + entry.reasons[0] + ')') + '. ' +
        names[1] + ': ' + (b === null ? 'passed' : 'bid ' + b + ' (' + entry.reasons[1] + ')') + '.';
    }
    const w = entry.winnerSeat, l = 1 - w;
    const head = names[w] + ' wins order #' + (entry.index + 1) + ' with bid ' + entry.bids[w] +
      ', spends ' + entry.size + ' capacity and earns ' + entry.bids[w] + ' − cost ' + entry.cost +
      ' = +' + entry.profit + ' points.';
    if (!entry.valid[l]) return head + ' ' + names[l] + ' had no valid bid (' +
      (entry.bids[l] === null ? 'passed' : 'bid ' + entry.bids[l] + ': ' + entry.reasons[l]) + ').';
    if (entry.bids[0] === entry.bids[1]) return head + ' Equal bids at ' + entry.bids[0] +
      ': fixed seat priority decides, and seat ' + TIE_BREAK_SEAT + ' (' + names[TIE_BREAK_SEAT] + ') holds it.';
    return head + ' Lowest valid bid wins: ' + entry.bids[w] + ' beats ' + names[l] + "'s " + entry.bids[l] + '.';
  }
  // One leg: both bots bid hidden on every order; capacity and score start fresh each leg.
  function runLeg(orders, seatBots, seed, leg) {
    const capacity = [START_CAPACITY, START_CAPACITY];
    const score = [0, 0];
    const won = [0, 0];
    const entries = orders.map((order) => {
      const bids = seatBots.map((bot, seat) => {
        const state = BotInterface.visibleState({
          seed, leg, order, ordersLeft: ORDERS_PER_DUEL - order.index,
          capacityLeft: capacity[seat], opponentCapacityLeft: capacity[1 - seat],
          score: score[seat], opponentScore: score[1 - seat], seat,
          random: mulberry32(hashSeed('botarena-bot:' + seed + ':' + leg + ':' + order.index + ':' + bot.id))(),
        });
        const raw = bot.bid(state);
        return raw === null || raw === undefined ? null : raw;
      });
      const checks = bids.map((bid, seat) => validateBid(bid, order, capacity[seat]));
      const valid = checks.map((c) => c.valid);
      let winnerSeat = null;
      if (valid[0] && valid[1]) winnerSeat = bids[0] === bids[1] ? TIE_BREAK_SEAT : (bids[0] < bids[1] ? 0 : 1);
      else if (valid[0]) winnerSeat = 0;
      else if (valid[1]) winnerSeat = 1;
      let profit = 0;
      if (winnerSeat !== null) {
        profit = bids[winnerSeat] - order.cost;
        capacity[winnerSeat] -= order.size;
        score[winnerSeat] += profit;
        won[winnerSeat] += 1;
      }
      const entry = {
        leg, index: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
        bids, valid, reasons: checks.map((c) => c.reason), winnerSeat, profit,
        capacityAfter: capacity.slice(), scoreAfter: score.slice(),
      };
      entry.why = explainOrder(entry, seatBots.map((b) => b.name));
      return entry;
    });
    return { leg, seats: seatBots.map((b) => b.id), entries, score: score.slice(), won: won.slice(), capacityLeft: capacity.slice() };
  }
  function shortHash(text) {
    let h1 = 2166136261 >>> 0, h2 = 42424242 >>> 0;
    for (let i = 0; i < text.length; i++) {
      h1 = Math.imul(h1 ^ text.charCodeAt(i), 16777619);
      h2 = Math.imul(h2 ^ text.charCodeAt(i), 2246822519) ^ (h2 >>> 13);
    }
    return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')).slice(0, 12);
  }
  // A duel: the same 30 orders played twice with the seats swapped; higher total wins, equal is a draw.
  function runDuel(botA, botB, seed) {
    const orders = generateOrders(seed);
    const legs = [runLeg(orders, [botA, botB], seed, 0), runLeg(orders, [botB, botA], seed, 1)];
    const totalA = legs[0].score[0] + legs[1].score[1];
    const totalB = legs[0].score[1] + legs[1].score[0];
    const log = {
      app: 'BotArena', version: 1, seed: String(seed),
      bots: [{ id: botA.id, name: botA.name }, { id: botB.id, name: botB.name }],
      rules: { orders: ORDERS_PER_DUEL, startCapacity: START_CAPACITY, costPerUnit: COST_PER_UNIT, tieBreakSeat: TIE_BREAK_SEAT },
      orders, legs,
      totals: [totalA, totalB],
      winner: totalA === totalB ? null : (totalA > totalB ? botA.id : botB.id),
    };
    log.hash = shortHash(JSON.stringify({ ...log, hash: undefined }));
    return log;
  }
  return { ORDERS_PER_DUEL, START_CAPACITY, COST_PER_UNIT, TIE_BREAK_SEAT, hashSeed, mulberry32, generateOrders, validateBid, runLeg, runDuel, shortHash, explainOrder };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = DuelEngine;
