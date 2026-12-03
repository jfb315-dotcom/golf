// Our Match Nassau view: one box with every bet (Front 9, Back 9, Overall), main and presses with who pressed and from which hole,
// +1 / AS from the first pair's side; hole-by-hole cells as "JM 2" with the Overall bets in both nines; the top box and money table
// say "if it ended now" (every bet as it stands) and match the final money once it's over. Starting on 1 and on 10, and from the other pair's link.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  for (const start of ['front', 'back']) {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 }); page.setDefaultTimeout(4000);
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
    for (const [id, n] of [['g1-p1','Brent Copeland'],['g1-p2','John Bischof'],['g2-p1','Jordia Smith'],['g2-p2','Mike Davis']]) await page.fill(`#${id}-name`, n);
    await page.evaluate(() => saveRosterCache());
    await page.click('#btn-step2-next'); await page.waitForTimeout(300);
    // low ball vs par for [Brent & John, Jordia & Mike], in play order, 14 holes; presses in play-order positions
    const lows = [[0,0],[0,-1],[-1,0],[0,-1],[0,-1],[-1,0],[0,0],[0,-1],[1,0], [0,0],[-1,0],[0,0],[0,-1],[-1,0]];
    const seq = await page.evaluate(lows => {
      let seq = getHoleSequenceFor(roundData);
      lows.forEach(([a, b], i) => { let h = seq[i], par = roundData.course.pars[h - 1];
        scoresDb[1][1][h] = par + a; scoresDb[1][2][h] = par + a + 1; scoresDb[2][1][h] = par + b; scoresDb[2][2][h] = par + b + 1;
        saveScoresToCloud([[1,1],[1,2],[2,1],[2,2]], h); });
      let first = seq[0] === 10 ? 'back' : 'front', second = first === 'back' ? 'front' : 'back';
      matchPresses = { [first]: { A: seq[4] }, [second]: { B: seq[11] }, overall: { A: seq[8] } };
      activeTournamentRef.update({ matchPresses });
      viewDashboard(); showOmTab('nassau');
      return seq;
    }, lows);
    await page.waitForTimeout(200);
    const tag = `[start ${seq[0]}]`;
    const box = await page.evaluate(() => ({
      heads: [...document.querySelectorAll('.nas-head span:first-child')].map(e => e.textContent),
      bets: [...document.querySelectorAll('.nas-bet')].map(r => [r.querySelector('small').textContent, r.querySelector('.nas-who').textContent, r.querySelector('.nas-up').textContent]),
      title: document.querySelector('.nas-title')?.textContent, banner: document.querySelector('.om-final-banner')?.innerText.replace(/\s+/g, ' '),
      grid: document.querySelector('#our-match .om-grid-sum')?.innerText.replace(/\s+/g, ' '), head: document.querySelector('#our-match .om-sum-head')?.innerText,
      chart: document.querySelector('.nas-chart')?.innerText || '', charts: document.querySelectorAll('.nas-chart').length }));
    const s1 = seq[0] === 10; // starting on 10: the back nine is the one finished
    ok(box.heads.join('|') === (s1 ? 'Back 9 · holes 10–18|Front 9 · holes 1–9|Overall · all 18' : 'Front 9 · holes 1–9|Back 9 · holes 10–18|Overall · all 18'), `${tag} one box, the nines in the order played, each with its holes, then Overall: ${box.heads.join(' | ')}`);
    // first nine played: main JM 3 up (−3), B&J press from the 6th hole played JM 1 up (−1); second nine: main B&J 1 up (+1), J&M press AS; overall J&M 2 up (−2), B&J press +1
    let firstRows = box.bets.slice(0, 2), secondRows = box.bets.slice(2, 4), ovRows = box.bets.slice(4); // play order
    ok(firstRows[0][2] === '−3' && /Jordia & Mike won, 3 up/.test(firstRows[0][1]) && firstRows[1][2] === '−1' && firstRows[1][0] === `Press · Brent & John pressed, from hole ${seq[5]}`, `${tag} finished nine: main −3 (won), Brent & John's press from hole ${seq[5]} −1: ` + JSON.stringify(firstRows));
    ok(secondRows[0][2] === '+1' && secondRows[0][1] === 'Brent & John 1 up' && secondRows[1][2] === 'AS' && secondRows[1][0] === `Press · Jordia & Mike pressed, from hole ${seq[12]}`, `${tag} nine being played: main +1, Jordia & Mike's press from hole ${seq[12]} all square: ` + JSON.stringify(secondRows));
    ok(ovRows[0][2] === '−2' && ovRows[0][1] === 'Jordia & Mike 2 up' && ovRows[1][2] === '+1' && ovRows[1][0] === `Press · Brent & John pressed, from hole ${seq[9]}`, `${tag} Overall still shows live: main −2, press from hole ${seq[9]} +1 (pressed during the first nine): ` + JSON.stringify(ovRows));
    ok(box.banner.toLowerCase().includes(`if it ended now · thru ${seq[13]}`) && box.banner.includes('Jordia & Mike up $125 per person') && /Total.*−\$125$/.test(box.grid) && /If it ended now/i.test(box.head), `${tag} top box and money table agree: if it ended now, Jordia & Mike up $125`);
    ok(box.charts === 2 && /Ovr/i.test(box.chart) && /JM \d|BJ \d|AS/.test(box.chart) && !/[+−]\d/.test(box.chart), `${tag} hole by hole: two tables with Overall columns, standings as JM 2 / AS, no + or − numbers`);
    const count = await page.evaluate(() => [document.querySelector('.nas-count')?.textContent, document.querySelector('.nas-sum')?.innerText.replace(/\s+/g, ' ')]);
    ok(count[0] === 'Brent & John: ahead on 2 · behind on 3 · all square on 1' && count[1] === 'Down 1 bet right now −$50', `${tag} bottom of the box counts the bets: ` + JSON.stringify(count));
    { await page.setViewportSize({ width: 375, height: 3400 }); await (await page.$('.om-tab-pane[data-tab="nassau"]')).screenshot({ path: __dirname + `/shots/nassau-box${start === 'back' ? '-10' : ''}.png` }); await page.setViewportSize({ width: 375, height: 812 }); }
    // the other pair's view: their pair first, signs turned around
    await page.evaluate(() => { history.replaceState(null, '', location.pathname + '?beta=0&om=2'); viewDashboard(); showOmTab('nassau'); });
    const flip = await page.evaluate(() => ({ title: document.querySelector('.nas-title')?.textContent, ups: [...document.querySelectorAll('.nas-bet .nas-up')].map(e => e.textContent) }));
    ok(/\+ = Jordia & Mike up/.test(flip.title) && flip.ups.join(' ') === '+3 +1 −1 AS +2 −1', `${tag} Jordia & Mike's link: + = Jordia & Mike, signs turned around: ${flip.ups.join(' ')}`);
    // finish the round: the box says final and the money matches the real total
    await page.evaluate(() => { history.replaceState(null, '', location.pathname + '?beta=0'); let seq = getHoleSequenceFor(roundData);
      seq.slice(14).forEach(h => { [[1,1],[1,2],[2,1],[2,2]].forEach(([g, p]) => { scoresDb[g][p][h] = roundData.course.pars[h - 1] + (p - 1); }); saveScoresToCloud([[1,1],[1,2],[2,1],[2,2]], h); }); viewDashboard(); showOmTab('nassau'); });
    const fin = await page.evaluate(() => { let m = calculateOurMatch(roundData, scoresDb, matchPresses); return { now: m.nowMoney, total: m.totalMoney, heads: [...document.querySelectorAll('.nas-head span:last-child')].map(e => e.textContent), sum: document.querySelector('.nas-sum')?.innerText.replace(/\s+/g, ' '), banner: document.querySelector('.om-final-banner')?.innerText }; });
    ok(fin.now === fin.total && fin.heads.every(h => h === 'Final') && /( · final)/.test(fin.sum) && !/if it ended now|already final/i.test(fin.sum) && /Final results/i.test(fin.banner), `${tag} over: every bet Final, Nassau total, top box Final results, if-it-ended-now equals the final money (${fin.total})`);
    await page.close();
  }
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
