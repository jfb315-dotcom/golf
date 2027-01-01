// The purse's entry per player always shows team bets + skins, even before the first skin is won
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const pars = [5,4,4,4,4,3,5,4,3,5,4,4,3,5,4,4,3,4];
const upTo = n => { let s = {}; for (let h = 1; h <= n; h++) s[h] = pars[h - 1]; return s; };
const doc = n => ({ isArchived: false, clipboards: {}, scoresDb: { 1: { 1: upTo(n), 2: upTo(n) }, 2: { 1: upTo(n), 2: upTo(n) } },
  roundData: { course: { name: 'Test Links', pars }, playMode: '18', startType: 'front', startHole: 1, endHole: 18, nineHoleType: 'nassau', roundId: 4242, date: '2026-12-30',
    formats: [2], birdieRules: {}, betAmount: 20, skinsAmount: 10, isScrambled: false, currentHoles: { admin: 5 }, currentHole: 5,
    groups: [1, 2].map(g => ({ id: g, captain: 'Al Test' + g, players: [{ id: 1, name: 'Al Test' + g, strokeHoles: [] }, { id: 2, name: 'Bo Test' + g, strokeHoles: [] }] })),
    carts: [1, 2].map(g => ({ id: g, time: '08:00', players: [{ g, p: 1 }, { g, p: 2 }] })) } });
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  for (const [n, label] of [[4, 'mid-round'], [18, 'all scores in']]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; });
    await page.route('**/*', r => { const u = r.request().url();
      if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
      if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
      return r.abort(); });
    await page.addInitScript(d => { window.__docsInit = { active_round: JSON.parse(d) }; }, JSON.stringify(doc(n)));
    await page.goto('http://app.test/'); await page.waitForTimeout(500);
    await page.evaluate(() => viewDashboard()); await page.waitForTimeout(300);
    const t = (await page.innerText('#step-dashboard')).replace(/\s+/g, ' ');
    ok(/Entry per player team bets \$60 \+ skins \$10 \$70/.test(t), `${label}: entry shows $60 + $10 = $70 with no skins won`);
    ok(t.includes('Total purse 4 players $280.00'), `${label}: total purse is 4 × $70`);
    ok(n < 18 ? t.includes('none won yet') && !t.includes('refunded') : t.includes('none won, refunded'), `${label}: skins line says ${n < 18 ? '"none won yet"' : 'refunded'}`);
    await page.close();
  }
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
