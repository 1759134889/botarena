// arena-app.js — five screens driven by the real duel engine: arena, replay, leaderboard, compare, developer.
'use strict';
(() => {
  const $ = (id) => document.getElementById(id);
  const botsById = { ...ReferenceBots.byId };
  let arenaLog = null, arenaStep = 0, playTimer = null;
  let replayLog = null, replayStep = 17;

  function fillBotSelect(select, includeVersions) {
    select.innerHTML = '';
    const list = includeVersions ? [...ReferenceBots.all, ReferenceBots.taktikV1] : ReferenceBots.all;
    for (const bot of list) {
      const opt = document.createElement('option');
      opt.value = bot.id; opt.textContent = bot.name;
      select.appendChild(opt);
    }
    if (botsById.custom && !list.some((b) => b.id === 'custom')) {
      const opt = document.createElement('option');
      opt.value = 'custom'; opt.textContent = 'Custom';
      select.appendChild(opt);
    }
  }
  function refreshSelects() {
    const keep = {};
    for (const id of ['arena-a', 'arena-b', 'replay-a', 'replay-b', 'compare-x', 'compare-y']) keep[id] = $(id).value;
    fillBotSelect($('arena-a')); fillBotSelect($('arena-b'));
    fillBotSelect($('replay-a')); fillBotSelect($('replay-b'));
    fillBotSelect($('compare-x'), true); fillBotSelect($('compare-y'), true);
    for (const id of Object.keys(keep)) if (keep[id]) $(id).value = keep[id];
  }
  function showScreen(name) {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.screen === name));
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-' + name));
    if (name === 'leaderboard') renderLeaderboard();
    if (name === 'compare') renderCompare();
  }
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showScreen(t.dataset.screen)));

  function entryAt(log, step) {
    const leg = step < 30 ? 0 : 1;
    return { leg, entry: log.legs[leg].entries[step % 30] };
  }
  function runningTotals(log, step) {
    // Totals for bot A / bot B (as drawn) after `step` orders have been revealed.
    let a = 0, b = 0;
    for (let i = 0; i < step; i++) {
      const { leg, entry } = entryAt(log, i);
      if (entry.winnerSeat === null) continue;
      const winnerIsA = (leg === 0 && entry.winnerSeat === 0) || (leg === 1 && entry.winnerSeat === 1);
      if (winnerIsA) a += entry.profit; else b += entry.profit;
    }
    return [a, b];
  }
  function stageHtml(log, step) {
    const { leg, entry } = entryAt(log, Math.min(step, 59));
    const seatBots = leg === 0 ? [botsById[log.bots[0].id], botsById[log.bots[1].id]]
                               : [botsById[log.bots[1].id], botsById[log.bots[0].id]];
    const totals = runningTotals(log, Math.min(step + 1, 60));
    const seatTotals = leg === 0 ? totals : [totals[1], totals[0]];
    const crates = '■'.repeat(entry.size) + '□'.repeat(5 - entry.size);
    const card = (seat) => {
      const bot = seatBots[seat] || { name: log.bots[seat].name, blurb: '' };
      const bid = entry.bids[seat];
      const bidHtml = bid === null
        ? '<span class="bid-num">PASS</span>'
        : '<span class="bid-num">' + bid + '</span> <span class="' + (entry.valid[seat] ? 'valid' : 'invalid') + '">' +
          (entry.valid[seat] ? 'valid · profit +' + (bid - entry.cost) + ' if it wins' : 'invalid: ' + entry.reasons[seat]) + '</span>';
      return '<div class="bot-card seat' + seat + (entry.winnerSeat === seat ? ' winner' : '') + '">' +
        '<div class="seat-tag">SEAT ' + seat + (seat === DuelEngine.TIE_BREAK_SEAT ? ' · HOLDS TIE PRIORITY' : '') + '</div>' +
        '<h2>' + bot.name + '</h2><p class="blurb">' + (bot.blurb || '') + '</p>' +
        '<div class="big-score">' + seatTotals[seat] + ' <small>running score</small></div>' +
        '<div class="bid-line">Sealed bid: ' + bidHtml + '</div>' +
        '<div class="capbar"><div style="width:' + (entry.capacityAfter[seat] / 24 * 100) + '%"></div></div>' +
        '<div class="cap-label"><span>Capacity left</span><span>' + entry.capacityAfter[seat] + ' / 24</span></div></div>';
    };
    const verdict = entry.winnerSeat === null
      ? 'No valid bid — order unclaimed'
      : seatBots[entry.winnerSeat].name + ' wins +' + entry.profit + ' pts';
    return '<div class="stage">' + card(0) +
      '<div class="order-card"><div class="leg">LEG ' + (leg + 1) + ' OF 2' + (leg === 1 ? ' · SEATS SWAPPED' : '') + '</div>' +
      '<div class="order-no">Order #' + (entry.index + 1) + ' / 30</div><div class="crates">' + crates + '</div>' +
      '<div class="order-facts"><div><b>' + entry.size + '</b><span>SIZE (UNITS)</span></div>' +
      '<div><b>' + entry.ceiling + '</b><span>CEILING</span></div><div><b>' + entry.cost + '</b><span>COST 3×SIZE</span></div></div>' +
      '<div class="verdict">' + verdict + '</div></div>' + card(1) + '</div>';
  }
  function finalLine(log) {
    if (log.winner === null) return 'Duel drawn ' + log.totals[0] + '–' + log.totals[1] + ' after both seat-swapped legs.';
    const name = log.bots.find((b) => b.id === log.winner).name;
    return name + ' wins the duel ' + Math.max(...log.totals) + '–' + Math.min(...log.totals) + ' over both seat-swapped legs.';
  }
  function setBanner(log) {
    $('banner-seed').textContent = log.seed;
    $('banner-hash').textContent = log.hash;
  }

  // ---- Arena ----
  function newArenaDuel() {
    stopPlay();
    arenaLog = DuelEngine.runDuel(botsById[$('arena-a').value], botsById[$('arena-b').value], $('arena-seed').value.trim() || '42');
    arenaStep = 0;
    setBanner(arenaLog);
    renderArena();
  }
  function renderArena() {
    const step = Math.min(arenaStep, 59);
    $('arena-stage').innerHTML = stageHtml(arenaLog, step);
    const { entry } = entryAt(arenaLog, step);
    $('arena-why').innerHTML = '<b>Why:</b> ' + entry.why +
      (arenaStep >= 59 ? '<br><b>Final:</b> ' + finalLine(arenaLog) : '');
    let strip = '';
    for (let i = 0; i < 60; i++) {
      const e = entryAt(arenaLog, i);
      let cls = '';
      if (i <= arenaStep) {
        if (e.entry.winnerSeat === null) cls = 'done-none';
        else cls = ((e.leg === 0) === (e.entry.winnerSeat === 0)) ? 'done-a' : 'done-b';
      }
      strip += '<button data-step="' + i + '" class="' + cls + (i === arenaStep ? ' current' : '') +
        '" title="Leg ' + (e.leg + 1) + ' order ' + (e.entry.index + 1) + '">' + (e.entry.index + 1) + '</button>';
    }
    $('arena-strip').innerHTML = strip;
    $('arena-strip').querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', () => { arenaStep = Number(b.dataset.step); renderArena(); }));
  }
  function stopPlay() { if (playTimer) { clearInterval(playTimer); playTimer = null; $('arena-play').textContent = '▶ Play'; } }
  $('arena-play').addEventListener('click', () => {
    if (playTimer) { stopPlay(); return; }
    if (arenaStep >= 59) arenaStep = 0;
    $('arena-play').textContent = '❚❚ Pause';
    playTimer = setInterval(() => {
      arenaStep++;
      renderArena();
      if (arenaStep >= 59) stopPlay();
    }, Number($('arena-speed').value));
  });
  $('arena-step').addEventListener('click', () => { stopPlay(); arenaStep = Math.min(59, arenaStep + 1); renderArena(); });
  $('arena-back').addEventListener('click', () => { stopPlay(); arenaStep = Math.max(0, arenaStep - 1); renderArena(); });
  $('arena-new').addEventListener('click', newArenaDuel);
  $('arena-random-seed').addEventListener('click', () => {
    $('arena-seed').value = String(Math.floor(Math.random() * 100000));
    newArenaDuel();
  });

  // ---- Replay ----
  function loadReplay(log) {
    replayLog = log || DuelEngine.runDuel(botsById[$('replay-a').value], botsById[$('replay-b').value], $('replay-seed').value.trim() || '42');
    setBanner(replayLog);
    renderReplay();
  }
  function renderReplay() {
    $('replay-slider').value = replayStep;
    $('replay-position').textContent = 'Leg ' + (replayStep < 30 ? 1 : 2) + ' · order ' + (replayStep % 30 + 1) + ' / 30';
    $('replay-stage').innerHTML = stageHtml(replayLog, replayStep);
    const { entry } = entryAt(replayLog, replayStep);
    $('replay-why').innerHTML = '<b>Why this order was won or lost:</b> ' + entry.why +
      '<br><b>Replay proof:</b> seed <b>' + replayLog.seed + '</b> · log hash <b>' + replayLog.hash + '</b> · ' + finalLine(replayLog);
    let rows = '<table><tr><th>Leg</th><th>#</th><th>Size</th><th>Ceiling</th><th>Cost</th><th>' +
      replayLog.bots[0].name + ' bid*</th><th>' + replayLog.bots[1].name + ' bid*</th><th>Winner</th><th>Profit</th><th>Score after</th></tr>';
    for (let i = 0; i < 60; i++) {
      const { leg, entry: e } = entryAt(replayLog, i);
      const bidA = leg === 0 ? e.bids[0] : e.bids[1];
      const bidB = leg === 0 ? e.bids[1] : e.bids[0];
      const winnerName = e.winnerSeat === null ? '— nobody —'
        : replayLog.bots[(leg === 0) === (e.winnerSeat === 0) ? 0 : 1].name;
      rows += '<tr class="clickable' + (i === replayStep ? ' current-row' : '') + '" data-step="' + i + '"><td>' + (leg + 1) +
        '</td><td>' + (e.index + 1) + '</td><td>' + e.size + '</td><td>' + e.ceiling + '</td><td>' + e.cost +
        '</td><td>' + (bidA === null ? 'pass' : bidA) + '</td><td>' + (bidB === null ? 'pass' : bidB) +
        '</td><td>' + winnerName + '</td><td>' + (e.winnerSeat === null ? '—' : '+' + e.profit) +
        '</td><td>' + e.scoreAfter[0] + '–' + e.scoreAfter[1] + ' (leg)</td></tr>';
    }
    $('replay-table').innerHTML = rows + '</table><p class="muted">* Bids shown per bot; seats swap in leg 2, seat 0 keeps tie priority.</p>';
    $('replay-table').querySelectorAll('tr.clickable').forEach((r) =>
      r.addEventListener('click', () => { replayStep = Number(r.dataset.step); renderReplay(); }));
  }
  $('replay-load').addEventListener('click', () => loadReplay());
  $('replay-slider').addEventListener('input', (ev) => { replayStep = Number(ev.target.value); renderReplay(); });
  $('replay-step').addEventListener('click', () => { replayStep = Math.min(59, replayStep + 1); renderReplay(); });
  $('replay-back').addEventListener('click', () => { replayStep = Math.max(0, replayStep - 1); renderReplay(); });

  // ---- Leaderboard ----
  function renderLeaderboard() {
    const league = LeaderboardRoundRobin.runRoundRobin(ReferenceBots.all, LeaderboardRoundRobin.LEAGUE_SEEDS);
    $('league-note').textContent = ReferenceBots.all.length + ' built-in bots · every pair meets on seeds ' +
      league.seeds.join(', ') + ' · each duel plays 30 orders twice with seats swapped (both seat orders) · league points 3 per win, 1 per draw.';
    let html = '<table><tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th><th>For–Against</th><th>Orders won</th></tr>';
    league.rows.forEach((r, i) => {
      html += '<tr class="' + (i === 0 ? 'rank-1' : '') + '"><td>' + (i + 1) + '</td><td>' + r.name + '</td><td>' + r.played +
        '</td><td>' + r.wins + '</td><td>' + r.draws + '</td><td>' + r.losses + '</td><td><b>' + r.leaguePoints +
        '</b></td><td>' + r.averageScore.toFixed(1) + '</td><td>' + r.scoreFor + '–' + r.scoreAgainst +
        ' (' + (r.difference >= 0 ? '+' : '') + r.difference + ')</td><td>' + r.ordersWon + '</td></tr>';
    });
    $('league-table').innerHTML = html + '</table>';
    let m = '<table><tr><th>Meeting</th><th>Seed</th><th>Score</th><th>Winner</th><th>Log hash</th></tr>';
    for (const meet of league.meetings) {
      m += '<tr><td>' + meet.a + ' vs ' + meet.b + '</td><td>' + meet.seed + '</td><td>' + meet.totals[0] + '–' + meet.totals[1] +
        '</td><td>' + (meet.winner === null ? 'draw' : (meet.winner === meet.a.toLowerCase() ? meet.a : meet.b)) +
        '</td><td><code>' + meet.hash + '</code></td></tr>';
    }
    $('league-meetings').innerHTML = m + '</table>';
  }

  // ---- Version comparison ----
  function renderCompare() {
    const botX = botsById[$('compare-x').value], botY = botsById[$('compare-y').value];
    const opponents = [ReferenceBots.sprint, ReferenceBots.marge, ReferenceBots.zufallFix];
    const result = VersionComparison.compareVersions(botX, botY, opponents, VersionComparison.COMPARE_SEEDS);
    let html = '<div class="card"><h2>' + result.botX + ' → ' + result.botY + ': ' +
      '<span class="' + (result.delta >= 0 ? 'delta-pos' : 'delta-neg') + '">' + (result.delta >= 0 ? '+' : '') + result.delta +
      ' points</span> on identical tasks</h2>' +
      '<p class="muted">Same three opponents, same seeds (' + result.seeds.join(', ') + '), every duel seat-swapped. ' +
      result.botX + ': ' + result.totalX + ' pts, ' + result.winsX + ' duel wins, ' + result.drawsX + ' draws · ' +
      result.botY + ': ' + result.totalY + ' pts, ' + result.winsY + ' duel wins, ' + result.drawsY + ' draws.</p>' +
      '<table><tr><th>Opponent</th><th>' + result.botX + ' score</th><th>' + result.botY + ' score</th><th>Difference (Y−X)</th><th>Conceded X → Y</th></tr>';
    for (const r of result.rows) {
      html += '<tr><td>' + r.opponent + '</td><td>' + r.scoreX + '</td><td>' + r.scoreY +
        '</td><td class="' + (r.delta >= 0 ? 'delta-pos' : 'delta-neg') + '">' + (r.delta >= 0 ? '+' : '') + r.delta +
        '</td><td>' + r.againstX + ' → ' + r.againstY + '</td></tr>';
    }
    html += '</table></div><div class="card table-wrap"><h2>Orders where the result changed (' + result.changed.length + ')</h2>' +
      '<table><tr><th>Opponent</th><th>Seed</th><th>Leg</th><th>Order</th><th>Size/Ceiling</th><th>Bid X → Y</th><th>Result X → Y</th><th>Δ profit</th></tr>';
    for (const c of result.changed.slice(0, 40)) {
      html += '<tr><td>' + c.opponent + '</td><td>' + c.seed + '</td><td>' + c.leg + '</td><td>#' + c.order +
        '</td><td>' + c.size + ' / ' + c.ceiling + '</td><td>' + (c.bidX === null ? 'pass' : c.bidX) + ' → ' + (c.bidY === null ? 'pass' : c.bidY) +
        '</td><td>' + c.resultX + ' → ' + c.resultY + '</td><td class="' + (c.delta >= 0 ? 'delta-pos' : 'delta-neg') + '">' +
        (c.delta >= 0 ? '+' : '') + c.delta + '</td></tr>';
    }
    $('compare-result').innerHTML = html + '</table></div>';
  }
  $('compare-run').addEventListener('click', renderCompare);

  // ---- Developer: custom bot + log export/import ----
  function syncCustomLabels() {
    $('custom-margin-val').textContent = $('custom-margin').value + '%';
    $('custom-min-val').textContent = $('custom-min').value;
    $('custom-late-val').textContent = $('custom-late').value + '%';
  }
  ['custom-margin', 'custom-min', 'custom-late'].forEach((id) => $(id).addEventListener('input', syncCustomLabels));
  $('custom-add').addEventListener('click', () => {
    const margin = Number($('custom-margin').value) / 100;
    const minHeadroom = Number($('custom-min').value);
    const late = Number($('custom-late').value) / 100;
    botsById.custom = BotInterface.defineBot('custom', 'Custom',
      'Your slider bot: ' + Math.round(margin * 100) + '% margin, passes under ' + minHeadroom + ' headroom.',
      (s) => {
        if (s.ceiling - s.cost < minHeadroom && s.ordersLeft > 4) return null;
        const m = s.ordersLeft <= 8 ? Math.max(0.05, margin - late) : margin;
        return BotInterface.bidAtMargin(s, m);
      });
    refreshSelects();
    $('arena-b').value = 'custom';
    $('custom-note').textContent = 'Custom added and seated as Bot B in the Arena. Pick a seed and play.';
    newArenaDuel();
  });
  $('log-export').addEventListener('click', () => DuelLogExportImport.downloadDuelLog(arenaLog));
  $('log-copy').addEventListener('click', () => { $('log-box').value = DuelLogExportImport.exportDuelLogJson(arenaLog); });
  function doImport(text) {
    try {
      const { log, hashOk, rerunMatches } = DuelLogExportImport.importDuelLogJson(text, botsById);
      $('log-status').textContent = 'Imported seed ' + log.seed + ' · hash ' + log.hash + ' · hash check ' +
        (hashOk ? 'OK' : 'MISMATCH') + (rerunMatches === null ? ' · bots not built in, cannot re-run'
          : ' · re-run from seed ' + (rerunMatches ? 'reproduces the log exactly ✓' : 'DIFFERS ✗')) +
        ' · ' + finalLine(log) + ' — opened in Replay.';
      if (botsById[log.bots[0].id]) $('replay-a').value = log.bots[0].id;
      if (botsById[log.bots[1].id]) $('replay-b').value = log.bots[1].id;
      $('replay-seed').value = log.seed;
      replayStep = 17;
      loadReplay(log);
      showScreen('replay');
    } catch (err) {
      $('log-status').textContent = 'Import failed: ' + err.message;
    }
  }
  $('log-import').addEventListener('click', () => doImport($('log-box').value));
  $('log-file').addEventListener('change', (ev) => {
    const file = ev.target.files[0];
    if (file) file.text().then(doImport);
  });

  // ---- Boot (+ screenshot states: ?shot=arena|replay|leaderboard|compare) ----
  refreshSelects();
  $('arena-a').value = 'taktik-v2'; $('arena-b').value = 'sprint';
  $('replay-a').value = 'taktik-v2'; $('replay-b').value = 'sprint';
  $('compare-x').value = 'taktik-v1'; $('compare-y').value = 'taktik-v2';
  syncCustomLabels();
  newArenaDuel();
  loadReplay();
  const shot = new URLSearchParams(location.search).get('shot');
  if (shot === 'arena') { arenaStep = 12; renderArena(); showScreen('arena'); }
  else if (shot === 'replay') { replayStep = 41; renderReplay(); showScreen('replay'); }
  else if (shot === 'leaderboard') showScreen('leaderboard');
  else if (shot === 'compare') showScreen('compare');
  else if (shot === 'developer') showScreen('developer');
})();
