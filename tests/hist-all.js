// Players: a player's page shows the 3 newest rounds, then "See all N rounds" opens every one (more than 20 too), and "Show fewer" closes it;
// the index has a one-line explanation. A player with 3 rounds or fewer has no button.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); page.setDefaultTimeout(4000);
  page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; }); page.on('dialog', d => d.accept());
  // 24 rounds for Brent, 2 for Mike
  const rounds = {};
  for (let i = 0; i < 24; i++) {
    let d = new Date(2026, 5, 1 + i * 6), date = d.toISOString().slice(0, 10), gross = 80 + (i % 7);
    rounds['r' + i] = { date, course: 'Cleveland Country Club', courseKey: 'cleveland_cc', holes: 18, at: d.getTime(),
      players: { 'brent copeland': { name: 'Brent Copeland', gross, adjusted: gross, par: 72, tee: 'White', rating: 70.4, slope: 128, diff: Math.round((113 / 128) * (gross - 70.4) * 10) / 10 },
        ...(i < 2 ? { 'mike davis': { name: 'Mike Davis', gross: 90, adjusted: 90, par: 72 } } : {}) } };
  }
  const docs = { saved_players: { players: { 'brent copeland': { name: 'Brent Copeland', first: 'Brent', last: 'Copeland' }, 'mike davis': { name: 'Mike Davis', first: 'Mike', last: 'Davis' } } }, player_history: { rounds } };
  await page.route('**/*', r => { const u = r.request().url();
    if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
    if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
    return r.abort(); });
  await page.addInitScript(d => { window.__docsInit = d; }, docs);
  await page.goto('http://app.test/?beta=0'); await page.waitForTimeout(800);
  await page.evaluate(() => { openPlayersScreen(); openPlayerEditor('brent copeland'); });
  await page.waitForTimeout(200);
  const rows = () => page.$$eval('#pl-stats .hist-row', r => r.filter(x => x.offsetParent).length);
  ok(await rows() === 3, 'Brent: the 3 newest rounds show (' + await rows() + ')');
  ok(await page.isVisible('#hist-more') && (await page.innerText('#hist-more')).includes('See all 24 rounds'), 'See all 24 rounds button: ' + await page.innerText('#hist-more').catch(() => ''));
  ok(/works like a handicap/.test(await page.innerText('#pl-stats .index-note')), 'the index is explained in one line');
  await page.screenshot({ path: __dirname + '/shots/hist-three.png' });
  await page.click('#hist-more'); await page.waitForTimeout(150);
  ok(await rows() === 24 && (await page.innerText('#hist-more')).includes('Show fewer'), 'See all opens every round, more than 20 (' + await rows() + ')');
  const box = await page.evaluate(() => { let l = document.querySelector('#pl-stats .hist-list'); return l.scrollHeight - l.clientHeight; });
  ok(box <= 1, 'no little scrolling box: the whole list shows on the page');
  await page.click('#hist-more'); await page.waitForTimeout(150);
  ok(await rows() === 3, 'Show fewer goes back to 3');
  await page.evaluate(() => openPlayerEditor('mike davis')); await page.waitForTimeout(150);
  ok(await rows() === 2 && !(await page.$('#hist-more')), 'Mike (2 rounds): both show, no button');
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
