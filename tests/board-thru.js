// Leaderboard: "thru N" under each team while the round is going; gone once every score is in
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const pars = [5,4,4,4,4,3,5,4,3,5,4,4,3,5,4,4,3,4];
const upTo = n => { let s = {}; for (let h = 1; h <= n; h++) s[h] = pars[h - 1]; return s; };
const doc = (a, b, c) => ({ isArchived: false, clipboards: {}, scoresDb: { 1: { 1: upTo(a), 2: upTo(a) }, 2: { 1: upTo(b), 2: upTo(b) }, 3: { 1: upTo(c), 2: upTo(c) } },
  roundData: { course: { name: 'Test Links', pars }, playMode: '18', startType: 'front', startHole: 1, endHole: 18, nineHoleType: 'nassau', roundId: 4242, date: '2026-12-30',
    formats: [2], birdieRules: {}, betAmount: 20, skinsAmount: 10, isScrambled: false, currentHoles: { admin: 5 }, currentHole: 5,
    groups: [1, 2, 3].map(g => ({ id: g, captain: 'Al Test' + g, players: [{ id: 1, name: 'Al Test' + g, strokeHoles: [] }, { id: 2, name: 'Bo Test' + g, strokeHoles: [] }] })),
    carts: [1, 2, 3].map(g => ({ id: g, time: '08:00', players: [{ g, p: 1 }, { g, p: 2 }] })) } });
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  for (const [d, label] of [[doc(12, 18, 0), 'live'], [doc(18, 18, 18), 'all in']]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; });
    await page.route('**/*', r => { const u = r.request().url();
      if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
      if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
      return r.abort(); });
    await page.addInitScript(d => { window.__docsInit = { active_round: JSON.parse(d) }; }, JSON.stringify(d));
    await page.goto('http://app.test/'); await page.waitForTimeout(500);
    await page.evaluate(() => viewDashboard()); await page.waitForTimeout(300);
    const t = await page.$$eval('#step-dashboard .board-table tbody .name-col', e => e.map(x => x.innerText.replace(/\s+/g, ' ')));
    if (label === 'live') {
      ok(t.length === 3 && t[0].includes('thru 12') && t[1].includes('done') && t[2].includes('not started'), 'live: thru 12 / done / not started: ' + t.join(' | '));
      const sz = await page.$eval('.board-thru', e => parseFloat(getComputedStyle(e).fontSize)).catch(() => 0);
      ok(sz >= 12, 'readable size ' + sz);
      await page.$eval('.board-table', e => e.scrollIntoView());
      await page.screenshot({ path: __dirname + '/shots/board-thru.png' });
    } else ok(t.length === 3 && !t.some(x => /thru|done/.test(x)), 'all scores in: no thru lines: ' + t.join(' | '));
    await page.close();
  }
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
