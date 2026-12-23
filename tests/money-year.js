// Money opens on this calendar year, starts fresh on Jan 1, keeps last year under its own button, and shares as one picture
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
const logo = fs.readFileSync(__dirname + '/../logo.png');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const names = ['Al Adams', 'Bo Brown', 'Cy Cole', 'Di Dunn', 'Ed Evans', 'Fy Ford', 'Gus Gray', 'Hal Hart', 'Ike Irwin', 'Jay Jones', 'Kip King', 'Lou Lane', 'Mo Moss', 'Ned Nash', 'Oz Orr', 'Pat Penn'];
const round = (date, win) => { let money = {}; names.forEach((n, i) => money[n.toLowerCase()] = { name: n, games: i === win ? 15 * 1000 : -1000, om: 0 }); return { date, at: Date.parse(date + 'T20:00:00'), course: 'Test Links', players: {}, money }; };
const rounds = { r25a: round('2025-06-10', 0), r25b: round('2025-08-02', 0), r26a: round('2026-01-01', 1), r26b: round('2026-05-14', 1), r26c: round('2026-12-18', 2) };
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  for (const [label, now] of [['2026', '2026-12-22T12:00:00'], ['new year', '2027-01-02T09:00:00']]) {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
    page.setDefaultTimeout(5000);
    await page.clock.setFixedTime(new Date(now));
    page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; });
    page.on('dialog', d => d.accept());
    await page.route('**/*', r => { const u = r.request().url();
      if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
      if (u.endsWith('/logo.png')) return r.fulfill({ contentType: 'image/png', body: logo });
      if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
      return r.abort(); });
    await page.addInitScript(r => { window.__docsInit = { player_history: { rounds: r } }; }, rounds);
    await page.goto('http://app.test/'); await page.waitForTimeout(500);
    await page.click('.home-tile[onclick="openMoneyScreen()"]'); await page.waitForTimeout(500);
    const btns = await page.$$eval('#money-range button', b => b.map(x => [x.dataset.range, x.textContent, x.getAttribute('aria-pressed')]));
    console.log(label, JSON.stringify(btns));
    const rows = () => page.$$eval('.money-row .dash-row-line', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
    const sub = () => page.innerText('#money-sub');
    if (label === '2026') {
      ok(btns[0][0] === 'year' && btns[0][1] === '2026' && btns[0][2] === 'true', 'opens on 2026');
      ok(btns.some(b => b[1] === '2025') && btns.some(b => b[0] === 'all') && btns.some(b => b[0] === 'season'), 'has 2025, Since settle-up and All time');
      let r = await rows(); ok(r[0].startsWith('Bo Brown') && r[0].includes('3 rds') && r[0].includes('+$290.00'), '2026 totals count only 2026 rounds (Jan 1 included): ' + r[0]);
      ok((await sub()).startsWith('2026 so far · 3 rounds'), 'sub line: ' + await sub());
      await page.click('#money-range button:text-is("2025")'); await page.waitForTimeout(150);
      r = await rows(); ok(r[0].startsWith('Al Adams') && r[0].includes('2 rds') && r[0].includes('+$300.00'), '2025 button shows 2025 only: ' + r[0]);
      ok((await sub()).startsWith('2025 final'), '2025 says final');
      ok(!(await page.isVisible('#money-settle')), 'no settle-up button on a year');
      await page.click('#money-range button[data-range="all"]'); await page.waitForTimeout(150);
      r = await rows(); ok(r.some(x => x.startsWith('Al Adams') && x.includes('5 rds')), 'All time has all 5 rounds');
      await page.click('#money-range button[data-range="year"]'); await page.waitForTimeout(150);
      const seg = await page.$eval('#money-range', e => ({ sw: e.scrollWidth, cw: e.clientWidth, h: Math.min(...[...e.children].map(b => b.getBoundingClientRect().height)) }));
      ok(seg.sw <= seg.cw + 1 && seg.h >= 44, 'buttons fit and are tall enough: ' + JSON.stringify(seg));
      await page.screenshot({ path: __dirname + '/shots/money-year.png', fullPage: true });
      // share: one picture of the whole list
      ok(await page.isVisible('#money-share'), 'share button shows');
      ok(await page.$eval('#money-share', b => b.getBoundingClientRect().bottom < document.querySelector('.money-row').getBoundingClientRect().top), 'share button is above the list');
      await page.click('#money-share'); await page.waitForTimeout(700);
      ok(await page.isVisible('#card-modal'), 'picture sheet opens');
      const f = await page.evaluate(() => cardFile && { name: cardFile.name, type: cardFile.type, size: cardFile.size });
      ok(f && f.type === 'image/jpeg' && f.name === 'money.jpg' && f.size < 1e6, 'picture is a small JPEG: ' + JSON.stringify(f));
      const dims = await page.evaluate(() => [cardCanvas.width, cardCanvas.height]);
      ok(dims[0] === 1200 && dims[1] > 16 * 80, 'picture holds every player: ' + dims);
      ok((await page.innerText('#card-hint')).includes('Save to Photos') && !(await page.innerText('#card-hint')).includes('sideways'), 'hint fits the money picture');
      const png = await page.evaluate(() => cardCanvas.toDataURL('image/png').split(',')[1]);
      fs.writeFileSync(__dirname + '/shots/money-card.png', Buffer.from(png, 'base64'));
      await page.screenshot({ path: __dirname + '/shots/money-sheet.png' });
    } else {
      ok(btns[0][1] === '2027' && btns[0][2] === 'true' && btns[1][1] === '2026' && !btns.some(b => b[1] === '2025') && btns.length === 4, 'new year: 2027, then 2026; 2025 only in All time');
      ok((await page.innerText('#money-list')).includes('No money rounds yet') && !(await page.isVisible('#money-share')), 'Jan 2: the year starts fresh');
      await page.click('#money-range button:text-is("2026")'); await page.waitForTimeout(150);
      const r = await rows(); ok(r[0] && r[0].startsWith('Bo Brown') && (await sub()).startsWith('2026 final'), 'last year still there: ' + r[0]);
      const seg = await page.$eval('#money-range', e => e.scrollWidth <= e.clientWidth + 1);
      ok(seg, 'four buttons fit on a 375 phone');
      await page.screenshot({ path: __dirname + '/shots/money-newyear.png' });
    }
    await page.close();
  }
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
