// Our Match: entering a score must not make the page taller (Undo sits next to Clear, not on its own line under the keypad), so it fits and can't move
// Heights are the iPhone screen minus the status bar and home bar (about 81pt) in a Home Screen app.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const size = page => page.evaluate(() => ({ doc: document.documentElement.scrollHeight, view: innerHeight }));
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  for (const [w, h, name] of [[375, 731, 'iPhone 11 Pro / 13 mini'], [393, 771, 'iPhone 14/15/16'], [430, 851, 'Pro Max']]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }); page.setDefaultTimeout(6000);
    page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; }); page.on('dialog', d => d.accept());
    await page.route('**/*', r => { const u = r.request().url();
      if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
      if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
      return r.abort(); });
    await page.addInitScript(() => { window.__docsInit = {}; });
    await page.goto('http://app.test/?beta=0'); await page.waitForTimeout(300);
    await page.evaluate(() => { changeTheme('clubhouse'); startNewRound('om'); });
    await page.click('#step-1 .bar-primary[onclick="goToStep2()"]');
    for (const [id, n] of [['g1-p1','John Bischof'],['g1-p2','Brent Copeland'],['g2-p1','Bart Hamilton'],['g2-p2','Jordia Waller']]) await page.fill(`#${id}-name`, n);
    await page.evaluate(() => saveRosterCache());
    await page.click('#btn-step2-next'); await page.waitForTimeout(300);
    const centered = () => page.evaluate(() => { const s = document.getElementById('admin-hole-strip').getBoundingClientRect(), c = document.querySelector('#admin-hole-strip .strip-hole.current').getBoundingClientRect(), first = document.querySelector('#admin-hole-strip .strip-hole').getBoundingClientRect();
      return { off: Math.round((c.left + c.width / 2) - (s.left + s.width / 2)), firstIsCurrent: first.left === c.left }; });
    let cz = await centered(); ok(Math.abs(cz.off) <= 2 && cz.firstIsCurrent, `${name}: hole 1 is dead center with nothing to its left (off by ${cz.off})`);
    for (const hh of [9, 18]) { await page.evaluate(x => goToHole(x), hh); await page.waitForTimeout(200); cz = await centered(); ok(Math.abs(cz.off) <= 2, `${name}: hole ${hh} is dead center (off by ${cz.off})`); }
    await page.evaluate(() => goToHole(1)); await page.waitForTimeout(200);
    ok(await page.evaluate(() => [...document.querySelectorAll('.score-keypad > button')].slice(-2).map(b => b.textContent.trim()).join()) === '↶ Undo,Clear', `${name}: Undo comes before Clear`);
    const before = await size(page);
    ok(before.doc <= before.view, `${name}: hole 1 fits before any score (${before.doc} of ${before.view})`);
    await page.click('.score-keypad > button:nth-child(4)'); await page.waitForTimeout(300); // John makes a 4
    const after = await size(page);
    ok(after.doc <= after.view && after.doc === before.doc, `${name}: after a score the page is no taller and still fits (${after.doc} of ${after.view})`);
    ok(!(await page.isVisible('#undo-score')) && await page.isEnabled('#key-undo'), `${name}: Undo is a key next to Clear, not a line under the keypad`);
    await page.click('#key-undo'); await page.waitForTimeout(300);
    ok(await page.evaluate(() => !scoresDb[1][1][1]), `${name}: the Undo key takes the score back`);
    ok(await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY) === 'none', `${name}: no bounce while scoring`);
    await page.click('.score-keypad > button:nth-child(4)'); await page.waitForTimeout(300);
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: __dirname + `/shots/score-still-${w}.png` });
    await page.close();
  }
  await browser.close(); process.exit(fails ? 1 : 0);
})();
