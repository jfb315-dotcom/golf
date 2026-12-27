// Balance teams · Try another: every tap gives a different, still-fair split (it used to say "only even teams" with 8 players)
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; });
  let alerts = [];
  page.on('dialog', d => { alerts.push(d.message()); d.accept(); });
  await page.route('**/*', r => { const u = r.request().url();
    if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
    if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
    return r.abort(); });
  await page.goto('http://app.test/'); await page.waitForTimeout(500);
  await page.click('.home-new');
  await page.evaluate(() => { document.getElementById('group-count').value = 2; document.getElementById('players-per-group').value = 4; calculateLiveBuyIn(); });
  await page.click('#step-1 .bar-primary[onclick="goToStep2()"]');
  // made-up group, handicaps spread out like a real one
  const ppl = [['Al Adams', 2], ['Bo Brown', 6], ['Cy Cole', 9], ['Di Dunn', 12], ['Ed Evans', 15], ['Fy Ford', 19], ['Gus Gray', 24], ['Hal Hill', 31]];
  await page.evaluate(ppl => ppl.forEach(([n, u]) => { savedPlayers[n.toLowerCase()] = { name: n, usual: u }; }), ppl);
  for (let i = 0; i < 8; i++) await page.fill(`#g${i < 4 ? 1 : 2}-p${i % 4 + 1}-name`, ppl[i][0]);
  await page.evaluate(() => saveRosterCache());
  await page.evaluate(() => balanceTeams()); alerts = [];
  const sig = () => page.evaluate(() => [1, 2].map(g => [1, 2, 3, 4].map(p => tempRosterCache[`g${g}-p${p}-name`]).sort().join('|')).sort().join(' / '));
  const spread = () => page.evaluate(() => { let t = [1, 2].map(g => [1, 2, 3, 4].reduce((a, p) => a + playerStrength(tempRosterCache[`g${g}-p${p}-name`]).v, 0)); return Math.abs(t[0] - t[1]); });
  const seen = [await sig()]; const spreads = [await spread()];
  for (let n = 0; n < 4; n++) { await page.evaluate(() => balanceTeams(true)); seen.push(await sig()); spreads.push(await spread()); }
  console.log(seen, spreads.map(x => x.toFixed(1)), alerts);
  ok(!alerts.length, 'Try another never says these are the only even teams');
  ok(new Set(seen).size === seen.length, 'each tap gives teams not seen yet');
  ok(spreads.every(x => x <= 6), 'every split stays within a few strokes');
  ok(await page.isVisible('#undo-teams'), 'Undo still there');
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
