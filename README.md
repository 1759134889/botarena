# botarena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/1759134889/botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/1759134889/botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

**BotArena** — a complete, playable browser app where autonomous bot strategies
duel over sealed-bid delivery orders, with deterministic replays, a round-robin
leaderboard and a version comparison on identical tasks.

## Run it

Open `game/index.html` in desktop Chrome (classic scripts, no build step, no
network requests), or serve it:

```sh
node serve.ts          # http://localhost:8080
```

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**. Each needs **1–5 capacity units**
  and pays at most **8–28 points** (its price ceiling).
- Each bot starts each leg with **24 capacity units**. Cost is **3 points per
  capacity unit**.
- On every order both bots see the size, the ceiling and their own remaining
  capacity, then submit one hidden integer bid, or pass.
- A bid is valid only **above cost**, **at or under the ceiling**, with enough
  capacity left. The **lowest valid bid wins**; equal bids go to the fixed
  **seat-0 priority** (shown in the UI). The winner spends the capacity and
  earns **bid − cost**. No valid bid: the order goes to nobody.
- Every order sequence is played **twice with the seats swapped**. Higher total
  wins the duel; equal totals are a draw.

A subtlety the built-in bots exploit: when the opponent cannot carry an order,
the only valid bid wins it — so seasoned bots bid the **ceiling** and keep the
whole headroom, instead of bidding low out of habit.

## Screens

1. **Arena** — pick bot A, bot B and a seed; play order by order with both
   sealed bids revealed, winner, capacity left and running score; play, pause,
   step forward and back, or click any order in the 60-order strip.
2. **Replay** — open any finished duel from its seed, step through every order
   (slider, buttons, or click a table row) and read why each order was won or
   lost. Seed and short log hash are shown large.
3. **Leaderboard** — round-robin of all six built-in bots (each pair, both
   seat orders, four shared seeds) with wins/draws/losses, league points
   (3 per win, 1 per draw) and average score, plus every meeting.
4. **Version comparison** — Taktik v1 (X) vs Taktik v2 (Y) against the same
   three opponents on the same seeds: score difference per opponent and the
   list of orders where the result changed.
5. **Developer** — the bot interface, a no-code slider bot builder, and JSON
   export/import of a full duel log with hash verification and re-run proof.

## Built-in bots (all deterministic)

| Bot | Strategy |
|---|---|
| Sprint | Bids low to win volume, skips bulky low-headroom orders |
| Marge | Bids for margin (~72% of headroom) or lets the order go |
| Taktik v2 | Adapts margin to remaining capacity vs orders left; spots a spent opponent |
| Zufall-fix | Seeded pseudo-random margin — same seed, same bids |
| Sparfuchs | Only buys profit per capacity unit above a threshold |
| Endspurt | Hoards capacity early, sprints through the last ten orders |

Taktik v1 is kept as version X for the comparison screen.

## Bot interface

A bot is a JavaScript function that receives the visible state and returns an
integer bid, or `null` to pass. It never sees the opponent's hidden bid.

```js
const myBot = BotInterface.defineBot(
  'my-bot', 'MyBot', 'What it does',
  (state) => {
    // state: orderSize 1-5, ceiling 8-28, cost = 3*size, capacityLeft,
    // opponentCapacityLeft, ordersLeft, seat, score, random in [0,1)
    if (state.capacityLeft < state.orderSize) return null;
    return BotInterface.bidAtMargin(state, 0.45);
  });
```

**Add a bot:** define it in `game/src/reference-bots.js`, add it to `all`, and
it joins the arena, leaderboard and comparison automatically.

## Determinism

Orders, bot jitter and the log hash are pure functions of the seed: the same
seed and the same two bots always produce exactly the same duel log. Export a
log as JSON from the Developer screen and import it back — import re-checks
the hash and re-runs the duel from its seed to prove it.

## Layout

- `game/index.html` + `game/style.css` — the app shell and styling
- `game/src/duel-engine.js` — seeded orders, bid validation, seat-swapped legs, log hash
- `game/src/bot-interface.js` — `defineBot`, visible state, margin helpers
- `game/src/reference-bots.js` — the six built-in bots (+ Taktik v1)
- `game/src/leaderboard-round-robin.js` — round-robin table, 3/1/0 league points
- `game/src/version-comparison.js` — X vs Y on identical tasks, changed orders
- `game/src/duel-log-export-import.js` — JSON export/import with hash + re-run verification
- `game/src/arena-app.js` — the five screens, all driven by the real engine
- `tests/engine.test.mjs` — rule audit: `node tests/engine.test.mjs`
- `main.ts` — hand-in program; writes `game/`, `screenshots/` and `dossier.json` to `/output`
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged
- `screenshots/` — real captures (`?shot=arena|replay|leaderboard|compare`)

MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
