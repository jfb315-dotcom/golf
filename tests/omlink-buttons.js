// A player's Our Match link (spectator, me=<name>) shows the three buttons under "Tap to see the details",
// and each one opens its view; mid-round, starting on 1 and on 10, from either pair's link.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
const match = fs.readFileSync(__dirname + '/../match.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const route = p => p.route('**/*', r => { const u = r.request().url();
    if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
    if (u.startsWith('http://app.test/match.html')) return r.fulfill({ contentType: 'text/html', body: match });
    if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
    return r.abort(); });
  for (const start of ['front', 'back']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } }); page.setDefaultTimeout(5000);
    page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; }); page.on('dialog', d => d.accept());
    await route(page); await page.addInitScript(() => { window.__docsInit = {}; });
    await page.goto('http://app.test/?beta=0'); await page.waitForTimeout(300);
    await page.evaluate(s => { showScreen('step-1'); document.getElementById('hole-format').value = '18'; document.getElementById('start-type').value = s;
      document.getElementById('hole-format').dispatchEvent(new Event('change')); document.getElementById('start-type').dispatchEvent(new Event('change')); }, start);
    await page.evaluate(() => startNewRound('om'));
    await page.click('#step-1 .bar-primary[onclick="goToStep2()"]');
    for (const [id, n] of [['g1-p1','Jordia Waller'],['g1-p2','John Bischof'],['g2-p1','Brent Copeland'],['g2-p2','Bart Hamilton']]) await page.fill(`#${id}-name`, n);
    await page.evaluate(() => saveRosterCache());
    await page.click('#btn-step2-next'); await page.waitForTimeout(300);
    await page.evaluate(() => { let seq = getHoleSequenceFor(roundData); seq.slice(0, 11).forEach((h, i) => { let par = roundData.course.pars[h - 1]; scoresDb[1][1][h] = par - (i % 4 === 0 ? 1 : 0); scoresDb[1][2][h] = par; scoresDb[2][1][h] = par; scoresDb[2][2][h] = par + 1; saveScoresToCloud([[1,1],[1,2],[2,1],[2,2]], h); }); });
    const docs = await page.evaluate(() => JSON.parse(JSON.stringify(window.__docs)));
    for (const who of ['brent copeland', 'jordia waller']) {
      const p = await browser.newPage({ viewport: { width: 390, height: 844 } }); p.setDefaultTimeout(5000);
      p.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; });
      await route(p); await p.addInitScript(d => { window.__docsInit = d; }, docs);
      await p.goto(`http://app.test/match.html?spectator=true&me=${encodeURIComponent(who)}`); await p.waitForTimeout(1500);
      const tag = `[start ${start === 'back' ? 10 : 1} · ${who}]`;
      const r = await p.evaluate(() => ({ label: !!document.querySelector('#om-tabs .om-tabs-label')?.offsetParent, buttons: [...document.querySelectorAll('#om-tabs .om-tabs button')].filter(b => b.offsetParent && b.getBoundingClientRect().height >= 44).map(b => b.textContent.replace(/[▾▴]/g, '').trim()) }));
      ok(r.label && r.buttons.join('|') === '1st ball → 2nd|Nassau|Scorecards', `${tag} three buttons show under Tap to see the details: ${r.buttons.join(' | ')}`);
      if (r.buttons.length) {
        await p.click('#om-tabs .om-tabs button:nth-child(2)'); await p.waitForTimeout(150);
        ok(await p.evaluate(() => !document.querySelector('.om-tab-pane[data-tab="nassau"]').hidden && !!document.querySelector('.nas-box')?.offsetParent), `${tag} Nassau opens its box`);
      }
      if (start === 'front' && who === 'brent copeland') { await p.evaluate(() => document.getElementById('om-tabs')?.scrollIntoView()); await p.screenshot({ path: __dirname + '/shots/omlink-buttons.png' }); }
      await p.close();
    }
    await page.close();
  }
  // tournament follow-along link (spectator): See all the math / Scorecards / Rules
  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } }); page.setDefaultTimeout(5000);
    page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; }); page.on('dialog', d => d.accept());
    await route(page); await page.addInitScript(() => { window.__docsInit = {}; });
    await page.goto('http://app.test/?beta=0'); await page.waitForTimeout(300);
    await page.evaluate(() => { startNewRound('tournament'); document.getElementById('group-count').value = 2; document.getElementById('players-per-group').value = 2; document.getElementById('bet-amount').value = 10; calculateLiveBuyIn(); });
    await page.click('#step-1 .bar-primary[onclick="goToStep2()"]');
    for (const [id, n] of [['g1-p1','Jordia Waller'],['g1-p2','John Bischof'],['g2-p1','Brent Copeland'],['g2-p2','Bart Hamilton']]) await page.fill(`#${id}-name`, n);
    await page.evaluate(() => saveRosterCache());
    await page.click('#btn-step2-next'); await page.waitForTimeout(300);
    await page.evaluate(() => { let seq = getHoleSequenceFor(roundData); seq.slice(0, 5).forEach(h => { [[1,1],[1,2],[2,1],[2,2]].forEach(([g, q]) => { scoresDb[g][q][h] = roundData.course.pars[h - 1] + (g - 1); }); saveScoresToCloud([[1,1],[1,2],[2,1],[2,2]], h); }); });
    const docs = await page.evaluate(() => JSON.parse(JSON.stringify(window.__docs)));
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } }); p.setDefaultTimeout(5000);
    p.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; });
    await route(p); await p.addInitScript(d => { window.__docsInit = d; }, docs);
    await p.goto('http://app.test/?spectator=true&beta=0'); await p.waitForTimeout(1500);
    const b = await p.evaluate(() => [...document.querySelectorAll('#live-tabs button')].filter(x => x.offsetParent && x.getBoundingClientRect().height >= 44).map(x => x.id));
    ok(b.join() === 'live-tabs-math,live-tabs-cards,live-tabs-rules', '[tournament follow-along] See all the math / Scorecards / Rules show: ' + b.join(', '));
    if (b.length) { await p.click('#live-tabs-cards'); await p.waitForTimeout(150); ok(await p.evaluate(() => !document.querySelector('.view-pane[data-view="live-tabs"][data-tab="cards"]').hidden), '[tournament follow-along] Scorecards opens'); }
    await p.close(); await page.close();
  }
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
