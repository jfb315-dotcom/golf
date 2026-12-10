// Scoring screen matches Home: square number keys (par orange) and a row of 4 squares instead of line links
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  for (const [w, theme] of [[375, 'coastal'], [430, 'clubhouse']]) {
    const page = await browser.newPage({ viewport: { width: w, height: 844 }, deviceScaleFactor: 2 }); page.setDefaultTimeout(6000);
    page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; }); page.on('dialog', d => d.accept());
    await page.route('**/*', r => { const u = r.request().url();
      if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
      if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
      return r.abort(); });
    await page.addInitScript(() => { window.__docsInit = {}; });
    await page.goto('http://app.test/'); await page.waitForTimeout(400);
    await page.evaluate(t => { changeTheme(t); showScreen('step-1'); document.getElementById('group-count').value = 2; document.getElementById('players-per-group').value = 2; }, theme);
    await page.click('#step-1 .bar-primary[onclick="goToStep2()"]');
    for (const [id, n] of [['g1-p1','Al Adams'],['g1-p2','Bo Brown'],['g2-p1','Ed Eads'],['g2-p2','Fy Fox']]) await page.fill(`#${id}-name`, n);
    await page.evaluate(() => saveRosterCache());
    await page.click('#btn-step2-next'); await page.waitForTimeout(500);
    const sq = await page.$$eval('#admin-share-btn-container > button', els => els.filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height, y: Math.round(r.y), right: r.right }; }));
    ok(sq.length === 4 && sq.every(s => Math.abs(s.w - s.h) <= 1) && new Set(sq.map(s => s.y)).size === 1 && sq.every(s => s.right <= w), `${w}px: 4 squares in one row under Standings`);
    ok(!(await page.$('#admin-share-btn-container .list-row')), `${w}px: no line links left`);
    for (const fn of ['openShareHub()', 'showHome()', 'editMidRound()', 'validateAndFinalize()']) ok(await page.isVisible(`#admin-share-btn-container [onclick="${fn}"]`), `${w}px: square for ${fn}`);
    const keys = await page.$$eval('.score-keypad > button:not(.key-clear)', els => els.map(e => { const c = getComputedStyle(e); return { r: parseFloat(c.borderTopLeftRadius), bg: c.backgroundColor, par: e.classList.contains('par-key') }; }));
    ok(keys.length === 8 && keys.every(k => k.r === 16), `${w}px: number keys are rounded squares`);
    const gold = await page.evaluate(() => { const d = document.createElement('div'); d.style.background = 'var(--accent-gold)'; document.body.appendChild(d); const c = getComputedStyle(d).backgroundColor; d.remove(); return c; });
    ok(keys.filter(k => k.bg === gold).length === 1 && keys.find(k => k.par)?.bg === gold, `${w}px: only par is orange`);
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(100);
    await page.screenshot({ path: __dirname + `/shots/score-squares-${w}-${theme}.png`, fullPage: true });
    await page.close();
  }
  await browser.close(); process.exit(fails ? 1 : 0);
})();
