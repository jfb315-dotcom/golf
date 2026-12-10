// Our Match scoring screen: one line says where every Nassau bet still being played stands (+1 / AS for the first pair,
// presses with the hole they started), and the keypad still fits without scrolling on small phones. Starting on 1 and on 10.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  for (const start of ['front', 'back']) {
    for (const vp of [{ width: 375, height: 553 }, { width: 390, height: 664 }, { width: 430, height: 739 }]) {
      const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 2 }); page.setDefaultTimeout(5000);
      page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; }); page.on('dialog', d => d.accept());
      await page.route('**/*', r => { const u = r.request().url();
        if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
        if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
        return r.abort(); });
      await page.addInitScript(() => { window.__docsInit = {}; });
      await page.goto('http://app.test/?beta=0'); await page.waitForTimeout(300);
      await page.evaluate(s => { showScreen('step-1'); document.getElementById('hole-format').value = '18'; document.getElementById('start-type').value = s;
        document.getElementById('hole-format').dispatchEvent(new Event('change')); document.getElementById('start-type').dispatchEvent(new Event('change')); }, start);
      await page.evaluate(() => startNewRound('om'));
      await page.click('#step-1 .bar-primary[onclick="goToStep2()"]');
      for (const [id, n] of [['g1-p1','Jordia Waller'],['g1-p2','John Bischof'],['g2-p1','Brent Copeland'],['g2-p2','Bart Hamilton']]) await page.fill(`#${id}-name`, n);
      await page.evaluate(() => saveRosterCache());
      await page.click('#btn-step2-next'); await page.waitForTimeout(300);
      // 12 holes: Jordia & John win the 2nd and 11th played, Brent & Bart the 4th; Brent & Bart pressed the Overall from the 5th hole played
      const seq = await page.evaluate(() => { let seq = getHoleSequenceFor(roundData);
        seq.slice(0, 12).forEach((h, i) => { let par = roundData.course.pars[h - 1]; let a = i === 1 || i === 10 ? -1 : 0, b = i === 3 ? -1 : 0;
          scoresDb[1][1][h] = par + a; scoresDb[1][2][h] = par + 1; scoresDb[2][1][h] = par + b; scoresDb[2][2][h] = par + 1; saveScoresToCloud([[1,1],[1,2],[2,1],[2,2]], h); });
        matchPresses = { overall: { B: seq[3] } }; activeTournamentRef.update({ matchPresses });
        openHoleForScoring(seq[12]); renderScoreEntry(); updateOurMatchAlert(); return seq; });
      await page.waitForTimeout(300);
      const tag = `[start ${seq[0]} · ${vp.width}x${vp.height}]`;
      const r = await page.evaluate(() => { let l = document.getElementById('om-live-line'), red = document.getElementById('om-press-alert'); let kp = document.querySelector('.score-keypad').getBoundingClientRect();
        return { red: red.offsetParent ? red.textContent : '', redLine: red.textContent.includes('Nassau:'), plain: l && getComputedStyle(l).backgroundColor !== getComputedStyle(red).backgroundColor, line: l?.textContent.replace(/\s+/g, ' ').replace(/ Open ›$/, '').trim(), visible: !!l?.offsetParent, keypadBottom: Math.round(kp.bottom + scrollY), h: innerHeight, scrollH: document.documentElement.scrollHeight }; });
      // second nine: J&J won its 2nd hole (+1); Overall: J&J won 2, B&B won 1 → +1; B&B's press from the 5th played: J&J won 1 since → +1
      const want = `Jordia & John Nassau: ${seq[9] === 1 ? 'Front' : 'Back'} +1 │ Overall +1 · press ${seq[4]} +1`;
      ok(r.visible && r.line === want, `${tag} live line: "${r.line}"`);
      ok(!r.redLine && /press available for Brent & Bart/.test(r.red) && r.plain, `${tag} the red box only says a press is available; the Nassau line is in its own plain box`);
      ok(r.keypadBottom <= r.h, `${tag} keypad still fits: ends at ${r.keypadBottom}px of ${r.h}px`);
      const nav = await page.evaluate(() => ({ arrows: [...document.querySelectorAll('#step-3 .hole-nav-btn')].some(b => b.offsetParent), big: !!document.getElementById('current-hole-display-top').offsetParent, label: document.getElementById('current-par-display-top').textContent, cur: document.querySelector('#admin-hole-strip .strip-hole.current')?.getBoundingClientRect().height }));
      ok(!nav.arrows && !nav.big && nav.label === `Big 💰 Match · Hole ${seq[12]} · Par ${await page.evaluate(h => roundData.course.pars[h - 1], seq[12])}` && nav.cur >= 50, `${tag} no arrows or big number; label "${nav.label}", current hole circle ${nav.cur}px`);
      // Brent & Bart press the back: nothing left to press → no red box, the line stays
      await page.evaluate(k => { matchPresses = { ...matchPresses, [k]: { B: getHoleSequenceFor(roundData)[10] } }; activeTournamentRef.update({ matchPresses }); updateOurMatchAlert(); }, seq[0] === 10 ? 'front' : 'back');
      await page.waitForTimeout(200);
      const q = await page.evaluate(() => ({ red: !!document.getElementById('om-press-alert').offsetParent, line: !!document.getElementById('om-live-line').offsetParent }));
      ok(!q.red && q.line, `${tag} no press available: no red box, the Nassau line stays`);
      if (start === 'front' && vp.height === 664) await page.screenshot({ path: __dirname + '/shots/om-liveline.png' });
      await page.close();
    }
  }
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
