// Standings during play (real app): leaderboard, bets, skins, then purse; no Live box (kept for the test copy); alerts beside Back to scoring; a missing-score warning; no who-pays-who.
// When the round is over: Live card gone, no who pays who; the math is behind the See all the math button.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); page.setDefaultTimeout(6000);
  page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; }); page.on('dialog', d => d.accept());
  await page.route('**/*', r => { const u = r.request().url();
    if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
    if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
    return r.abort(); });
  await page.addInitScript(() => { window.__docsInit = {}; });
  await page.goto('http://app.test/'); await page.waitForTimeout(400);
  await page.evaluate(() => { showScreen('step-1'); document.getElementById('group-count').value = 2; document.getElementById('players-per-group').value = 2;
    document.getElementById('fmt-1').checked = true; document.getElementById('fmt-2').checked = true; document.getElementById('fmt-3').checked = false;
    let e = document.getElementById('om-enabled'); e.checked = true; toggleOurMatchOptions(); });
  await page.click('#step-1 .bar-primary[onclick="goToStep2()"]');
  for (const [id, n] of [['g1-p1','John Bischof'],['g1-p2','Brent Copeland'],['g2-p1','Jordia Smith'],['g2-p2','Mike Jones']]) await page.fill(`#${id}-name`, n);
  await page.evaluate(() => saveRosterCache());
  await page.click('#btn-step2-next'); await page.waitForTimeout(400);
  // Team 1 through 7; Team 2 through 5 (Mike missing 6). John birdies 2 and 4, Jordia bogeys 3.
  await page.evaluate(() => {
    let pars = roundData.course.pars, set = (g, p, h, v) => { scoresDb[g][p] = scoresDb[g][p] || {}; scoresDb[g][p][h] = v; };
    for (let h = 1; h <= 7; h++) { set(1, 1, h, pars[h - 1] - ([2, 4].includes(h) ? 1 : 0)); set(1, 2, h, pars[h - 1]); }
    for (let h = 1; h <= 6; h++) set(2, 1, h, pars[h - 1] + (h === 3 ? 1 : 0));
    for (let h = 1; h <= 5; h++) set(2, 2, h, pars[h - 1]);
    liveRoundInCloud = true; viewDashboard();
  });
  await page.waitForTimeout(200);
  const live = await page.evaluate(() => { let q = s => document.querySelector(s), top = s => q(s)?.getBoundingClientRect().top ?? 1e9;
    return { box: !!q('#step-dashboard .live-progress'), warn: q('#dashboard-cart-progress')?.innerText || '', purse: top('#step-dashboard .purse'), board: top('#step-dashboard .board-table'),
      alertsInTop: !!q('#step-dashboard .top-row .alerts-banner'), purseRow: q('#step-dashboard .purse .payout-row')?.getBoundingClientRect().height || 0, line: getComputedStyle(q('#step-dashboard .purse .payout-row')).borderBottomWidth }; });
  console.log(JSON.stringify(live));
  const widths = await page.evaluate(() => [...document.querySelectorAll('#step-dashboard .board-table td:not(.name-col)')].map(td => Math.round(td.getBoundingClientRect().width)));
  ok(widths.length > 0 && Math.max(...widths) - Math.min(...widths) <= 1, 'leaderboard: every score box the same width (John, Jan 2027): ' + [...new Set(widths)].join(','));
  ok(!live.box, 'during play: no Live box in the real app (John, Jan 2027; the leaderboard has thru)');
  ok(live.board < live.purse, 'leaderboard first, the purse after the bets and skins (John\'s pick B)');
  ok(live.alertsInTop && live.purseRow < 40 && live.line === '2px', `alerts button beside Back to scoring, tighter purse rows (${live.purseRow}px), firmer lines (${live.line})`);
  ok(/Missing scores/i.test(live.warn) && /Hole 6 \(Mike\)/.test(live.warn) && !/Thru/.test(live.warn), 'a missing score still shows as a warning, no cart list: ' + live.warn.replace(/\s+/g, ' '));
  ok(!(await page.$('#step-dashboard .all-games')), 'during play: no who-pays-who box at the top');
  ok(await page.evaluate(() => !!document.getElementById('live-tabs-math') && !document.querySelector('details[data-fold="live-math"]')), 'during play: the math is behind the See all the math button');
  await page.evaluate(() => { document.querySelector('.back-to-scoring').style.visibility = 'hidden'; window.scrollTo(0, 0); });
  await page.screenshot({ path: __dirname + '/shots/live-card.png' });
  // finish the round
  await page.evaluate(() => { let pars = roundData.course.pars; for (let h = 1; h <= 18; h++) roundData.groups.forEach(g => g.players.forEach(p => { if (!scoresDb[g.id][p.id][h]) scoresDb[g.id][p.id][h] = pars[h - 1] + (h % 5 === 0 ? 1 : 0); })); viewDashboard(); });
  await page.waitForTimeout(200);
  ok(!(await page.$('#step-dashboard .live-progress')), 'round over: still no Live card');
  ok(!(await page.$('#step-dashboard .all-games')) && !/\bpays\b/.test(await page.innerText('#step-dashboard')), 'round over: no who pays who');
  await page.click('#live-tabs-math');
  ok(/Each team bet/i.test(await page.innerText('.view-pane[data-tab="math"]')) && !(await page.$('.view-pane .settle-row')), 'round over: See all the math shows the bets, no payments');
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
