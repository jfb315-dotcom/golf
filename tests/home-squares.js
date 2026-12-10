// Home: every item is a square (3 across), Who's playing is off Home, Color theme square opens the theme list, Sign out is a small link
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  for (const w of [375, 430]) {
    const page = await browser.newPage({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2 });
    page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; });
    await page.route('**/*', r => { const u = r.request().url();
      if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
      if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
      return r.abort(); });
    await page.addInitScript(() => { window.__docsInit = { saved_players: { players: { 'al a': { name: 'Al A' } } } }; });
    const setTheme = k => page.evaluate(k => { const s = document.getElementById('app-theme-selector'); s.value = k; s.dispatchEvent(new Event('change')); }, k);
    await page.goto('http://app.test/'); await page.waitForTimeout(600);
    const tiles = await page.$$eval('#step-home .home-tile', els => els.filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return { t: e.querySelector('b').textContent, w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), right: Math.round(r.right) }; }));
    ok(tiles.length >= 8 && tiles.every(t => Math.abs(t.w - t.h) <= 1), `${w}px: every Home item is a square (${tiles.length})`);
    ok(new Set(tiles.map(t => t.x)).size === 3, `${w}px: three across`);
    ok(tiles.every(t => t.right <= w), `${w}px: nothing runs off the screen`);
    ok(!(await page.$$eval('#step-home button, #step-home label', els => els.some(e => e.offsetParent && /Who's playing/.test(e.textContent)))), `${w}px: Who's playing is not on Home`);
    ok(!(await page.$('#step-home .list-row')), `${w}px: no line links left at the bottom`);
    for (const n of ['Big MoneyMatch', 'Players', 'Money', 'Past rounds', 'Courses & tees', 'How it works', 'Change PIN', 'Color theme']) ok(tiles.some(t => t.t === n), `${w}px: ${n} square`);
    const bm = await page.evaluate(() => { const t = document.querySelector('#step-home .home-om'); return { coin: t.querySelector('.bm-coin')?.textContent, pill: t.querySelector('.bm-pill')?.textContent, bills: t.querySelectorAll('.bm-float em').length, anim: getComputedStyle(t.querySelector('.bm-float em')).animationName, coinAnim: getComputedStyle(t.querySelector('.bm-coin')).animationName, shine: getComputedStyle(t, '::after').animationName, pillColor: getComputedStyle(t.querySelector('.bm-pill')).color, pillBg: getComputedStyle(t.querySelector('.bm-pill')).backgroundColor }; });
    ok(bm.coin === '$' && bm.pill === '2v2' && bm.bills >= 10 && bm.anim === 'bm-fall' && bm.coinAnim === 'bm-flip' && bm.shine === 'bm-shine' && bm.pillColor !== bm.pillBg, `${w}px: Big Money square has the gold $ coin, a 2v2 tag, falling bills, a flipping coin and a gold shine: ` + JSON.stringify(bm));
    ok(!(await page.evaluate(() => document.getElementById('step-home').innerText.includes('Our Match'))), `${w}px: Home no longer says Our Match`);
    // theme square: the select covers it and changing it updates the label
    const cover = await page.evaluate(() => { const l = document.querySelector('.home-theme').getBoundingClientRect(), s = document.getElementById('app-theme-selector').getBoundingClientRect(); return Math.abs(l.width - s.width) <= 3 && Math.abs(l.height - s.height) <= 3; });
    ok(cover, `${w}px: tapping anywhere on Color theme opens the theme list`);
    ok(await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('app-theme-selector')).fontSize)) >= 16, `${w}px: theme list text ≥16px (no zoom)`);
    await setTheme('fairway'); await page.waitForTimeout(150);
    ok((await page.textContent('#tile-theme')) === 'Fairway', `${w}px: theme square shows the new theme`);
    await page.screenshot({ path: __dirname + `/shots/home-squares-fairway-${w}.png`, fullPage: true });
    const light = await page.evaluate(() => [...document.getElementById('app-theme-selector').options].map(o => o.value).find(k => appThemes[k]?.mode === 'light')) || 'augusta';
    await setTheme(light); await page.waitForTimeout(150);
    await page.screenshot({ path: __dirname + `/shots/home-squares-light-${w}.png`, fullPage: true });
    await setTheme('coastal'); await page.waitForTimeout(150);
    // signed in as organizer: Sign out link appears and works as a button
    await page.evaluate(() => { const r = document.getElementById('signout-row'); r.style.display = ''; document.getElementById('signed-in-as').textContent = 'admin@test'; });
    ok(await page.isVisible('#signout-row button[onclick="adminSignOut()"]'), `${w}px: Sign out link under the squares`);
    const h = await page.$eval('#signout-row button', e => e.getBoundingClientRect().height);
    ok(h >= 44, `${w}px: Sign out is easy to tap (${h}px)`);
    await page.screenshot({ path: __dirname + `/shots/home-squares-${w}.png`, fullPage: true });
    // squares still open their screens
    await page.click('#step-home .home-tile.home-om'); ok(await page.isVisible('#step-1'), `${w}px: Big Money opens the match setup`);
    await page.click('#step-1 .back-link-top');
    await page.click('.home-new'); ok(await page.isVisible('#step-1 .whos-btn'), `${w}px: Who's playing still in New tournament`);
    await page.click('#step-1 .back-link-top');
    await page.close();
  }
  await browser.close(); process.exit(fails ? 1 : 0);
})();
