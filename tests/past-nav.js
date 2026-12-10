// Past rounds with a long list: "‹ Home" stays at the top of the screen while scrolling, a round's "‹ Past rounds" stays too,
// and going back from a round returns to the same spot in the list.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); page.setDefaultTimeout(5000);
  page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; }); page.on('dialog', d => d.accept());
  await page.route('**/*', r => { const u = r.request().url();
    if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
    if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
    return r.abort(); });
  await page.addInitScript(() => { window.__docsInit = {};
    if (!localStorage.getItem('tournamentArchive')) {
      let pars = [4,5,3,5,4,4,3,4,4,4,5,3,4,5,4,4,3,4], arcs = [];
      for (let i = 0; i < 30; i++) { let d = new Date(2026, 5, 1 + i * 5).toISOString().slice(0, 10), id = 'r' + (1000 + i);
        let groups = [1, 2].map(g => ({ id: g, captain: 'P' + g, color: '#fff', players: [1, 2].map(p => ({ id: p, name: `Player ${g}${p} X` })) }));
        let sDb = { 1: { 1: {}, 2: {} }, 2: { 1: {}, 2: {} } }; for (let h = 1; h <= 18; h++) [[1,1],[1,2],[2,1],[2,2]].forEach(([g, p]) => sDb[g][p][h] = pars[h - 1] + ((g + p + h + i) % 3));
        arcs.push({ id, date: d, course: { name: 'Cleveland Country Club', pars }, roundData: { roundId: id, date: d, course: { name: 'Cleveland Country Club', pars }, groups, carts: [], formats: [2], birdieRules: {}, betAmount: 10, skinsAmount: 0, playMode: '18', startType: 'front', startHole: 1, endHole: 18 }, scoresDb: sDb }); }
      localStorage.setItem('tournamentArchive', JSON.stringify(arcs)); } });
  await page.goto('http://app.test/?beta=0'); await page.waitForTimeout(600);
  await page.evaluate(() => viewArchiveList()); await page.waitForTimeout(400);
  const rows = await page.$$eval('#archive-list-container .archive-checkbox', x => x.length);
  const first = await page.$eval('#archive-list-container .archive-info', x => x.innerText);
  ok(rows === 4 && first.includes('2026-10-24'), `only the 4 newest rounds show, newest first (${rows}; ${first.split('\n')[1]})`);
  ok(/See all 30 rounds/.test(await page.innerText('#past-more')), 'a "See all 30 rounds" button under them');
  await page.click('#past-more'); await page.waitForTimeout(150);
  const all = await page.$$eval('#archive-list-container .archive-checkbox', x => x.length);
  ok(all === 30, `See all opens the whole list (${all})`);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(200);
  const home = await page.evaluate(() => { let b = document.getElementById('past-home-top'); if (!b) return null; let r = b.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), y: Math.round(scrollY) }; });
  ok(home && home.y > 1000 && home.top >= 14 && home.bottom <= 90, `scrolled to the bottom (${home && home.y}px), "‹ Home" is still at the top of the screen: ` + JSON.stringify(home));
  await page.screenshot({ path: __dirname + '/shots/past-nav.png' });
  // open a round far down the list
  await page.evaluate(() => window.scrollTo(0, 1800)); await page.waitForTimeout(150);
  const before = await page.evaluate(() => Math.round(scrollY));
  await page.evaluate(() => { let btns = [...document.querySelectorAll('#archive-list-container button')].filter(b => /view/i.test(b.textContent)); let b = btns.find(x => x.getBoundingClientRect().top > 100); b.click(); });
  await page.waitForTimeout(500);
  ok(await page.evaluate(() => document.getElementById('step-9').classList.contains('active')), 'a round opens');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(200);
  const back = await page.evaluate(() => { let b = document.querySelector('#archived-top button'); let r = b.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), y: Math.round(scrollY) }; });
  ok(back.y > 300 && back.top >= 14 && back.bottom <= 90, `scrolled down the round (${back.y}px), "‹ Past rounds" is still at the top: ` + JSON.stringify(back));
  await page.click('#archived-top button'); await page.waitForTimeout(300);
  const after = await page.evaluate(() => Math.round(scrollY));
  ok(await page.evaluate(() => document.getElementById('step-8').classList.contains('active')) && Math.abs(after - before) < 5, `back to the list at the same spot (${before}px → ${after}px)`);
  ok(await page.$$eval('#archive-list-container .archive-checkbox', x => x.length) === 30, 'the whole list is still open after looking at a round');
  // the bar is solid all the way up, so "‹ Home" sits below the iPhone's status-bar blur instead of under it
  const bar = await page.evaluate(() => { window.scrollTo(0, 900); let b = document.querySelector('#step-8 .past-top').getBoundingClientRect(), h = document.getElementById('past-home-top').getBoundingClientRect(); return { bar: Math.round(b.top), home: Math.round(h.top) }; });
  ok(bar.bar === 0 && bar.home >= 14, 'scrolled: the solid bar starts at the very top and "‹ Home" sits below the status-bar blur: ' + JSON.stringify(bar));
  await page.click('#past-home-top'); await page.waitForTimeout(200);
  await page.evaluate(() => viewArchiveList()); await page.waitForTimeout(200);
  ok(await page.$$eval('#archive-list-container .archive-checkbox', x => x.length) === 4, 'opening Past rounds again from Home starts with the 4 newest');
  await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: __dirname + '/shots/past-five.png' });
  await page.click('#past-home-top'); await page.waitForTimeout(200);
  ok(await page.evaluate(() => document.getElementById('step-home').classList.contains('active')), '"‹ Home" goes Home');
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
