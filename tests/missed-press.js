// Our Match: "+ Add a missed press" (organizer, live) only lets a press in if that pair could have pressed then
// (behind on a bet in play after the hole before it starts, and no press on that bet yet); otherwise it says why.
// Starting on 1 and on 10; not on a player's link.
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
    // Jordia & Mike win the 2nd hole played (Brent & John 1 down), Brent & John win the 3rd (all square), then halves; 6 holes in
    const lows = [[0,0],[0,-1],[-1,0],[0,0],[0,0],[0,0]];
    const seq = await page.evaluate(lows => {
      let seq = getHoleSequenceFor(roundData);
      lows.forEach(([a, b], i) => { let h = seq[i], par = roundData.course.pars[h - 1];
        scoresDb[1][1][h] = par + a; scoresDb[1][2][h] = par + a + 1; scoresDb[2][1][h] = par + b; scoresDb[2][2][h] = par + b + 1;
        saveScoresToCloud([[1,1],[1,2],[2,1],[2,2]], h); });
      viewDashboard(); return seq;
    }, lows);
    const key = seq[0] === 10 ? 'back' : 'front', label = key === 'back' ? 'Back 9' : 'Front 9', tag = `[start ${seq[0]}]`;
    ok(await page.evaluate(() => { let m = calculateOurMatch(roundData, scoresDb, matchPresses); return !m.nassau.front.canPress.A && !(m.nassau.back?.canPress.A); }), `${tag} all square now: no red PRESS for Brent & John (so the missed one can't go in that way)`);
    await page.evaluate(() => { document.querySelector('details[data-fold="om-presses"]').open = true; });
    ok(await page.isVisible('#om-addpress'), `${tag} with no presses yet, the Presses fold still offers + Add a missed press`);
    const tryPress = async (pair, bet, hole) => {
      await page.click('#om-addpress'); await page.waitForTimeout(100);
      await page.selectOption('#missed-pair', pair); await page.selectOption('#missed-bet', bet); await page.selectOption('#missed-hole', String(hole));
      await page.click('#missed-save'); await page.waitForTimeout(150);
      return page.evaluate(() => ({ open: document.getElementById('missed-modal').classList.contains('active'), msg: document.getElementById('missed-msg').hidden ? '' : document.getElementById('missed-msg').textContent, mp: JSON.parse(JSON.stringify(matchPresses)), cloud: JSON.parse(JSON.stringify(window.__docs.active_round.matchPresses || {})) }));
    };
    // not behind then: refused, with why
    let r = await tryPress('A', key, seq[4]);
    ok(r.open && r.msg === `Brent & John weren't behind on the ${label} after hole ${seq[3]}, so they couldn't press from hole ${seq[4]}.` && !r.mp[key]?.A, `${tag} refused when they weren't behind: "${r.msg}"`);
    if (start === 'front') await (await page.$('#missed-modal .modal-content')).screenshot({ path: __dirname + '/shots/missed-refused.png' });
    await page.evaluate(() => document.getElementById('missed-modal').classList.remove('active'));
    // Jordia & Mike were ahead: refused
    r = await tryPress('B', key, seq[2]);
    ok(r.open && /Jordia & Mike weren't behind/.test(r.msg) && !r.mp[key]?.B, `${tag} refused for the pair that was ahead: "${r.msg}"`);
    await page.evaluate(() => document.getElementById('missed-modal').classList.remove('active'));
    // behind after the 2nd hole played: allowed, from the 3rd
    r = await tryPress('A', key, seq[2]);
    ok(!r.open && r.mp[key]?.A === seq[1] && r.cloud[key]?.A === seq[1], `${tag} allowed: Brent & John were 1 down after hole ${seq[1]}, press from hole ${seq[2]} saved (here and in the cloud)`);
    ok(await page.evaluate(([k, h]) => calculateOurMatch(roundData, scoresDb, matchPresses).nassau[k].bets.some(b => b.by === 'A' && b.label.includes(`starts hole ${h}`)), [key, seq[2]]), `${tag} the press counts in the money from hole ${seq[2]}`);
    // a second one on the same bet: refused
    await page.evaluate(() => { document.querySelector('details[data-fold="om-presses"]').open = true; });
    r = await tryPress('A', key, seq[3]);
    ok(r.open && /already pressed the/.test(r.msg) && r.mp[key]?.A === seq[1], `${tag} one press per pair per bet: "${r.msg}"`);
    await page.evaluate(() => document.getElementById('missed-modal').classList.remove('active'));
    // Overall: same rule (behind after the 2nd hole played)
    r = await tryPress('A', 'overall', seq[2]);
    ok(!r.open && r.mp.overall?.A === seq[1], `${tag} a missed Overall press from hole ${seq[2]} goes in too`);
    // a player's link: no Add button
    ok(await page.evaluate(() => !/om-addpress/.test(generateOurMatchHTML(roundData, scoresDb, matchPresses, false))), `${tag} not offered on a link or a finished round (only live, organizer)`);
    await page.close();
  }
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
