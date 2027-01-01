// Standings while the round is on: team bets say Won / Leading (thru 2 holes nothing is won yet); once every score is in, "Team bets won" with each player's share
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const pars = [5,4,4,4,4,3,5,4,3,5,4,4,3,5,4,4,3,4];
const upTo = (n, d) => { let s = {}; for (let h = 1; h <= n; h++) s[h] = pars[h - 1] + d; return s; };
const doc = n => ({ isArchived: false, clipboards: {}, scoresDb: { 1: { 1: upTo(n, -1), 2: upTo(n, 0) }, 2: { 1: upTo(n, 0), 2: upTo(n, 1) } },
  roundData: { course: { name: 'Test Links', pars }, playMode: '18', startType: 'front', startHole: 1, endHole: 18, nineHoleType: 'nassau', roundId: 4242, date: '2026-12-30',
    formats: [1, 2], birdieRules: {}, betAmount: 20, skinsAmount: 10, isScrambled: false, currentHoles: { admin: 3 }, currentHole: 3,
    groups: [1, 2].map(g => ({ id: g, captain: 'Al Test' + g, players: [{ id: 1, name: 'Al Test' + g, strokeHoles: [] }, { id: 2, name: 'Bo Test' + g, strokeHoles: [] }] })),
    carts: [1, 2].map(g => ({ id: g, time: '08:00', players: [{ g, p: 1 }, { g, p: 2 }] })) } });
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  for (const [n, live] of [[2, true], [12, true], [18, false]]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; });
    await page.route('**/*', r => { const u = r.request().url();
      if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
      if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
      return r.abort(); });
    await page.addInitScript(d => { window.__docsInit = { active_round: JSON.parse(d) }; }, JSON.stringify(doc(n)));
    await page.goto('http://app.test/'); await page.waitForTimeout(500);
    await page.evaluate(() => viewDashboard()); await page.waitForTimeout(400);
    const t = await page.innerText('#step-dashboard');
    if (n === 2) {
      ok(!/Team bets won/i.test(t) && /T1 · Al T\.[\s\S]*?\$0\.00 so far[\s\S]*?Won 0 · Leading 4 of 6/.test(t), 'thru 2: nothing won yet, T1 leading 4 of 6');
      await page.evaluate(() => document.querySelector('#step-dashboard .team-payout')?.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: __dirname + '/shots/bets-live.png' });
    }
    if (n === 12) ok(/\$160\.00 so far[\s\S]*?Won 2 · Leading 4 of 6/.test(t), 'thru 12: the front nine bets are won, the back and totals leading');
    if (n === 18) ok(/Team bets won/i.test(t) && /Won 6 of 6/.test(t) && !/so far/.test(t), 'all scores in: Team bets won with shares, as before');
    await page.close();
  }
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
