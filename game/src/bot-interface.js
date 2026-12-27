// bot-interface.js — a bot is { id, name, blurb, bid(visibleState) -> integer bid | null to pass }.
'use strict';
const BotInterface = (() => {
  // Everything a bot may see on an order: size, ceiling, cost, its own capacity and score,
  // orders left, its seat, and one seeded random number in [0,1) for deterministic jitter.
  // It never sees the opponent's hidden bid. Return an integer above cost and at or under
  // the ceiling to bid, or null to pass.
  function visibleState(fields) {
    return Object.freeze({
      seed: fields.seed,
      leg: fields.leg,                       // 0 = as drawn, 1 = seats swapped
      orderIndex: fields.order.index,        // 0..29
      orderSize: fields.order.size,          // 1..5 capacity units
      ceiling: fields.order.ceiling,         // 8..28 points
      cost: fields.order.cost,               // 3 * orderSize
      ordersLeft: fields.ordersLeft,         // including this order
      capacityLeft: fields.capacityLeft,     // own remaining capacity (starts at 24)
      opponentCapacityLeft: fields.opponentCapacityLeft,
      score: fields.score,
      opponentScore: fields.opponentScore,
      seat: fields.seat,                     // 0 holds fixed tie priority
      random: fields.random,                 // deterministic per seed+leg+order+bot
    });
  }
  function defineBot(id, name, blurb, bidFunction) {
    if (typeof bidFunction !== 'function') throw new Error('bot ' + id + ' needs a bid(state) function');
    return Object.freeze({ id, name, blurb, bid: bidFunction });
  }
  // Clamp a desired profit into a legal bid, or pass when no legal bid can earn it.
  function bidForProfit(state, wantedProfit) {
    if (state.capacityLeft < state.orderSize) return null;
    const bid = state.cost + Math.max(1, Math.round(wantedProfit));
    return bid <= state.ceiling ? bid : null;
  }
  function bidAtMargin(state, marginFraction) {
    const headroom = state.ceiling - state.cost;
    if (headroom < 1) return null;
    return bidForProfit(state, Math.max(1, Math.round(headroom * marginFraction)));
  }
  return { visibleState, defineBot, bidForProfit, bidAtMargin };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = BotInterface;
