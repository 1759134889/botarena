// reference-bots.js — six deterministic built-in bots: Sprint, Marge, Taktik, Zufall-fix, Sparfuchs, Endspurt.
'use strict';
const ReferenceBots = (() => {
  const { defineBot, bidForProfit, bidAtMargin } = BotInterface;

  const sprint = defineBot('sprint', 'Sprint', 'Bids low to win volume, skipping bulky low-headroom orders.', (s) => {
    if (s.capacityLeft < s.orderSize) return null;
    const headroom = s.ceiling - s.cost;
    if (headroom < 2) return null;
    if (s.orderSize >= 4 && headroom < 7 && s.ordersLeft > 10) return null; // don't clog the truck
    if (s.ordersLeft <= 6 && s.capacityLeft > 8) return bidForProfit(s, 2);
    return bidForProfit(s, headroom >= 8 ? 3 : headroom >= 5 ? 2 : 1);
  });

  // When the opponent cannot carry an order, the only valid bid wins it — so bid the ceiling
  // and keep the whole headroom as profit. Seasoned bots know this; Sprint and Zufall-fix don't.
  const unopposed = (s) => (s.opponentCapacityLeft < s.orderSize && s.ceiling > s.cost ? s.ceiling : undefined);

  const marge = defineBot('marge', 'Marge', 'Bids for margin: takes ~72% of the headroom or lets the order go.', (s) => {
    if (s.ceiling - s.cost < 3) return null;
    return unopposed(s) ?? bidAtMargin(s, 0.72);
  });

  // Taktik v1: fixed margin bands by orders left. Kept as version X for the comparison screen.
  const taktikV1 = defineBot('taktik-v1', 'Taktik v1', 'Version X: fixed margin bands, blind to capacity pressure.', (s) => {
    const margin = s.ordersLeft > 18 ? 0.62 : s.ordersLeft > 8 ? 0.5 : 0.34;
    if (s.orderSize >= 4 && s.ordersLeft > 15 && s.ceiling - s.cost < 6) return null;
    return bidAtMargin(s, margin);
  });

  // Taktik v2: prices capacity scarcity, guards bulky loads, and — new in v2 — bids the
  // ceiling when the opponent is spent, instead of leaving headroom on the table like v1.
  const taktikV2 = defineBot('taktik-v2', 'Taktik v2', 'Version Y: adapts margin to capacity pressure and spots a spent opponent.', (s) => {
    if (s.capacityLeft < s.orderSize) return null;
    const free = unopposed(s);
    if (free !== undefined) return free;
    const pressure = s.capacityLeft / Math.max(1, s.ordersLeft); // capacity per remaining order
    let margin = 0.58 + (pressure < 0.6 ? 0.15 : pressure > 1.3 ? -0.25 : 0);
    if (s.orderSize >= 4 && (s.ceiling - s.cost) / s.orderSize < 1.8 && s.ordersLeft > 8) return null;
    if (s.ordersLeft <= 3) margin = Math.min(margin, 0.25); // endgame: spend capacity before it expires
    return bidAtMargin(s, Math.max(0.1, Math.min(0.95, margin)));
  });

  const zufallFix = defineBot('zufall-fix', 'Zufall-fix', 'Seeded pseudo-random margin — same seed, same bids, every replay.', (s) => {
    if (s.random < 0.12) return null;
    return bidAtMargin(s, 0.15 + s.random * 0.65);
  });

  const sparfuchs = defineBot('sparfuchs', 'Sparfuchs', 'Only buys profit per capacity unit above a strict threshold.', (s) => {
    const headroomPerUnit = (s.ceiling - s.cost) / s.orderSize;
    if (headroomPerUnit < 1.6 && s.ordersLeft > 5) return null;
    return unopposed(s) ?? bidAtMargin(s, headroomPerUnit > 3 ? 0.55 : 0.38);
  });

  const endspurt = defineBot('endspurt', 'Endspurt', 'Hoards capacity early, then sprints through the last ten orders.', (s) => {
    const free = unopposed(s);
    if (free !== undefined) return free;
    if (s.ordersLeft > 20) return bidAtMargin(s, 0.8);
    if (s.ordersLeft > 10) return bidAtMargin(s, 0.52);
    return bidForProfit(s, s.capacityLeft > 10 ? 1 : 2);
  });

  const all = [sprint, marge, taktikV2, zufallFix, sparfuchs, endspurt];
  const byId = {};
  for (const bot of [...all, taktikV1]) byId[bot.id] = bot;
  return { all, byId, sprint, marge, taktikV1, taktikV2, zufallFix, sparfuchs, endspurt };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = ReferenceBots;
