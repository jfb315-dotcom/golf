// Standings during play: purse, leaderboard, bets and skins first, then the Live card (team scores, each player's score and thru) and any missing-score warning; no who-pays-who.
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
  const live = await page.evaluate(() => { let el = document.querySelector('#step-dashboard .live-progress'); return el && { text: el.innerText.replace(/\s+/g, ' '), top: el.getBoundingClientRect().top, cards: document.querySelector('details[data-fold="live-cards"]')?.getBoundingClientRect().top ?? 1e9, purse: document.querySelector('#dashboard-payouts')?.getBoundingClientRect().top ?? 1e9, payBottom: document.querySelector('#dashboard-payouts')?.getBoundingClientRect().bottom ?? 0, warn: document.querySelector('#dashboard-cart-progress')?.innerText || '', warnTop: document.querySelector('#dashboard-cart-progress')?.getBoundingClientRect().top ?? 0 }; });
  console.log(live && live.text);
  ok(live && live.purse < live.top && live.top >= live.payBottom - 1, 'during play: purse, leaderboard, bets and skins first, then the Live card (John, Jan 2027)');
  ok(live && /Missing scores/i.test(live.warn) && /Hole 6 \(Mike\)/.test(live.warn) && !/Thru/.test(live.warn) && live.warnTop > live.top, 'a missing score shows as a warning under the Live card, no cart list: ' + (live && live.warn.replace(/\s+/g, ' ')));
  ok(live && /Team 1 · John thru 7 1-Ball -2 2-Ball -2/.test(live.text), 'team 1 first: 1-Ball −2, 2-Ball −2, thru 7');
  ok(live && /Team 2 · Jordia thru 5/.test(live.text), 'team 2 thru 5 (Mike hasn\'t scored 6)');
  ok(live && /John -2 -2 gross thru 7/.test(live.text) && /Jordia \+1 \+1 gross thru 6/.test(live.text) && /Mike E E gross thru 5/.test(live.text), 'each player: net to par, gross, thru');
  ok(!(await page.$('#step-dashboard .all-games')), 'during play: no who-pays-who box at the top');
  ok(await page.evaluate(() => !!document.getElementById('live-tabs-math') && !document.querySelector('details[data-fold="live-math"]')), 'during play: the math is behind the See all the math button');
  await page.evaluate(() => { document.querySelector('.back-to-scoring').style.visibility = 'hidden'; window.scrollTo(0, 0); });
  await page.screenshot({ path: __dirname + '/shots/live-card.png' });
  await page.evaluate(() => document.querySelector('#step-dashboard .live-progress').scrollIntoView({ block: 'start' }));
  await page.screenshot({ path: __dirname + '/shots/live-card-lower.png' });
  // finish the round
  await page.evaluate(() => { let pars = roundData.course.pars; for (let h = 1; h <= 18; h++) roundData.groups.forEach(g => g.players.forEach(p => { if (!scoresDb[g.id][p.id][h]) scoresDb[g.id][p.id][h] = pars[h - 1] + (h % 5 === 0 ? 1 : 0); })); viewDashboard(); });
  await page.waitForTimeout(200);
  ok(!(await page.$('#step-dashboard .live-progress')), 'round over: Live card gone');
  ok(!(await page.$('#step-dashboard .all-games')) && !/\bpays\b/.test(await page.innerText('#step-dashboard')), 'round over: no who pays who');
  await page.click('#live-tabs-math');
  ok(/Each team bet/i.test(await page.innerText('.view-pane[data-tab="math"]')) && !(await page.$('.view-pane .settle-row')), 'round over: See all the math shows the bets, no payments');
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
