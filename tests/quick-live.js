// Quick live: on a cart's hole in a tournament, a button next to All holes slides the standings in from the right; not on the organizer's all-teams view or in Our Match
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const pars = [5,4,4,4,4,3,5,4,3,5,4,4,3,5,4,4,3,4];
const upTo = (n, bird) => { let s = {}; for (let h = 1; h <= n; h++) s[h] = pars[h - 1] - (h === bird ? 1 : 0); return s; };
const doc = om => ({ isArchived: false, clipboards: {}, scoresDb: { 1: { 1: upTo(5, 2), 2: upTo(5) }, 2: { 1: upTo(4), 2: upTo(4) } },
  roundData: { course: { name: 'Test Links', pars }, playMode: '18', startType: 'front', startHole: 1, endHole: 18, nineHoleType: 'nassau', roundId: 4242, date: '2026-12-30',
    formats: om ? [] : [2], birdieRules: {}, betAmount: om ? 0 : 20, skinsAmount: om ? 0 : 10, ourMatch: om ? { pairs: [[[1, 1], [1, 2]], [[2, 1], [2, 2]]] } : undefined, isScrambled: false, currentHoles: { admin: 6, 1: 6, 2: 5 }, currentHole: 6,
    groups: [1, 2].map(g => ({ id: g, captain: 'Al Test' + g, players: [{ id: 1, name: 'Al Test' + g, strokeHoles: [] }, { id: 2, name: 'Bo Test' + g, strokeHoles: [] }] })),
    carts: [1, 2].map(g => ({ id: g, time: '08:00', players: [{ g, p: 1 }, { g, p: 2 }] })) } });
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const open = async (url, d, size = { width: 390, height: 844 }) => {
    const page = await browser.newPage({ viewport: size, deviceScaleFactor: 2, hasTouch: true });
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; });
    page.on('dialog', x => x.accept());
    await page.route('**/*', r => { const u = r.request().url();
      if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
      if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
      return r.abort(); });
    if (!d.roundData.ourMatch) delete d.roundData.ourMatch;
    await page.addInitScript(d => { window.__docsInit = { active_round: JSON.parse(d) }; }, JSON.stringify(d));
    await page.goto('http://app.test/' + url); await page.waitForTimeout(500);
    return page;
  };
  // cart phone, smallest iPhone
  let page = await open('?cart=2&r=4242', doc(false), { width: 375, height: 667 });
  await page.click('[onclick="openHoleForScoring(5)"]'); await page.waitForTimeout(300);
  ok(await page.isVisible('#quick-live-btn'), 'cart hole: Quick live button shows');
  const row = await page.evaluate(() => { let a = document.getElementById('cart-all-holes').getBoundingClientRect(), q = document.getElementById('quick-live-btn').getBoundingClientRect(); return { same: Math.abs(a.top - q.top) < 4, right: q.right <= innerWidth, h: q.height, gap: q.left - a.right }; });
  ok(row.same && row.right && row.h >= 44 && row.gap > 0, 'same row as All holes, fits, 44px tall: ' + JSON.stringify(row));
  const keyTop = await page.$eval('.score-keypad', e => e.getBoundingClientRect().top);
  await page.click('#quick-live-btn'); await page.waitForTimeout(400);
  const panel = await page.$eval('#ql-panel', e => { let r = e.getBoundingClientRect(); return { left: r.left, right: r.right, text: e.innerText }; });
  ok(panel.right <= 376 && panel.left > 0 && panel.left < 80, 'panel slid in from the right: ' + Math.round(panel.left));
  ok(/thru 5/.test(panel.text) && /thru 4/.test(panel.text) && /Team bets · 3 in all/i.test(panel.text) && /T1 · Al T\.\s*Won 0 · Leading 2/.test(panel.text) && !/if it ended now/i.test(panel.text) && /Skins so far/i.test(panel.text) && /Al T\. · hole 2/.test(panel.text), 'shows leaderboard with thru, team bets and skins');
  await page.screenshot({ path: __dirname + '/shots/quick-live-open.png' });
  // a score from another cart while it's open
  await page.evaluate(() => window.__externalUpdate(['scoresDb', '1', '1', '6'], 2)); await page.waitForTimeout(300);
  const after = await page.innerText('#ql-panel');
  ok(/holes 2, 6/.test(after), 'keeps itself current when new scores come in: ' + (after.match(/Skins so far[\s\S]*?\n(.*)/i) || [])[1]);
  // closing slides out smoothly: part way through it is still on screen, moving right (it used to vanish at once)
  const slide = await page.evaluate(() => new Promise(res => { let p = document.getElementById('ql-panel'), w = document.getElementById('quick-live'), xs = [];
    closeQuickLive(); let t0 = performance.now();
    let tick = () => { xs.push([Math.round(p.getBoundingClientRect().left), getComputedStyle(w).visibility]); if (performance.now() - t0 < 200) requestAnimationFrame(tick); else res(xs); }; requestAnimationFrame(tick); }));
  const mid = slide.filter(([x, v]) => v === 'visible' && x > 50 && x < 370);
  ok(mid.length >= 3 && mid.every((m, i) => !i || m[0] >= mid[i - 1][0]), 'Close slides it out smoothly: ' + slide.slice(0, 8).map(x => x.join(' ')).join(', '));
  await page.click('#quick-live-btn'); await page.waitForTimeout(400);
  await page.click('#ql-close'); await page.waitForTimeout(400);
  ok(!(await page.evaluate(() => document.getElementById('quick-live').classList.contains('open'))), 'Close slides it back');
  ok(await page.$eval('.score-keypad', e => e.getBoundingClientRect().top) === keyTop && await page.evaluate(() => document.querySelector('.screen.active').id) === 'step-3', 'same hole, nothing moved');
  await page.click('#quick-live-btn'); await page.waitForTimeout(350);
  await page.mouse.click(15, 300); await page.waitForTimeout(350);
  ok(!(await page.evaluate(() => document.getElementById('quick-live').classList.contains('open'))), 'tapping the dark part closes it too');
  await page.click('#quick-live-btn'); await page.waitForTimeout(350);
  await page.click('.ql-all'); await page.waitForTimeout(350);
  ok(await page.evaluate(() => document.querySelector('.screen.active').id) === 'step-dashboard' && !(await page.evaluate(() => document.getElementById('quick-live').classList.contains('open'))), 'All standings opens the Standings page');
  await page.close();
  // a big round on the smallest phone: 6 teams of 4, three games, lots of skins; everything still fits, no scrolling, Close is red
  { const d = doc(false); d.roundData.formats = [1, 2, 3];
    d.roundData.groups = [1,2,3,4,5,6].map(g => ({ id: g, captain: 'Cap Test' + g, players: [1,2,3,4].map(p => ({ id: p, name: ['Cap','Dan','Eli','Fox'][p-1] + ' Test' + g, strokeHoles: [] })) }));
    d.roundData.carts = d.roundData.groups.map(g => ({ id: g.id, time: '08:00', players: [1,2,3,4].map(p => ({ g: g.id, p })) }));
    d.scoresDb = {}; d.roundData.groups.forEach(g => { d.scoresDb[g.id] = {}; [1,2,3,4].forEach(p => { d.scoresDb[g.id][p] = upTo(9 + g.id, (g.id * 3 + p) % 14 + 1); }); });
    page = await open('?cart=2&r=4242', d, { width: 375, height: 667 });
    await page.click('[onclick="openHoleForScoring(12)"]').catch(() => page.evaluate(() => openHoleForScoring(12))); await page.waitForTimeout(300);
    await page.click('#quick-live-btn'); await page.waitForTimeout(400);
    const f = await page.evaluate(() => { let p = document.getElementById('ql-panel'), t = p.querySelector('.table-wrapper'), b = p.querySelector('.ql-all').getBoundingClientRect(), r = p.getBoundingClientRect();
      return { fitsDown: p.scrollHeight <= p.clientHeight + 1, fitsAcross: !t || t.scrollWidth <= t.clientWidth + 1, btnIn: b.bottom <= r.bottom + 1, red: getComputedStyle(document.getElementById('ql-close')).backgroundColor, zoom: document.getElementById('ql-fit').style.zoom }; });
    ok(f.fitsDown && f.fitsAcross && f.btnIn, 'big round fits with no scrolling: ' + JSON.stringify(f));
    ok(f.red === 'rgb(198, 40, 40)', 'Close tab is red');
    const bt = await page.innerText('#ql-bets');
    // front 9 is finished for all six teams, so its three bets count as won; back 9 and totals are still leading
    const won = [...bt.matchAll(/Won (\d+) · Leading (\d+)/g)].map(m => [+m[1], +m[2]]);
    ok(/Team bets · 9 in all/i.test(bt) && won.length === 6 && won.reduce((a, x) => a + x[0], 0) >= 3 && won.some(x => x[0] > 0) && won.some(x => x[1] > 0) && won.every((x, i) => !i || won[i-1][0] >= x[0]), 'big round: won counts the finished front nine, most won first: ' + JSON.stringify(won));
    await page.screenshot({ path: __dirname + '/shots/quick-live-big.png' });
    // swipe right to close
    const box = await page.$eval('#ql-panel', e => { let r = e.getBoundingClientRect(); return { x: r.left + 60, y: r.top + 200 }; });
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x, y: box.y }] });
    await touch('touchStart', box.x); for (let i = 1; i <= 6; i++) await touch('touchMove', box.x + i * 30); await touch('touchEnd', box.x + 180); await page.waitForTimeout(400);
    ok(!(await page.evaluate(() => document.getElementById('quick-live').classList.contains('open'))), 'swipe right closes it');
    await page.click('#quick-live-btn'); await page.waitForTimeout(400);
    ok(await page.evaluate(() => document.getElementById('quick-live').classList.contains('open')), 'a small nudge does not close it');
    await page.close(); }
  // light theme look
  page = await open('?cart=2&r=4242', doc(false));
  await page.evaluate(() => changeTheme('clubhouse'));
  await page.click('[onclick="openHoleForScoring(5)"]'); await page.waitForTimeout(300);
  await page.screenshot({ path: __dirname + '/shots/quick-live-button.png' });
  await page.click('#quick-live-btn'); await page.waitForTimeout(400);
  await page.screenshot({ path: __dirname + '/shots/quick-live-light.png' });
  await page.close();
  // organizer: not on the all-teams view, yes on a CART tab
  page = await open('', doc(false));
  ok(!(await page.$('#quick-live-btn')), 'organizer all-teams view: no Quick live');
  await page.evaluate(() => setTeamFilter(1)); await page.waitForTimeout(300);
  await page.evaluate(() => { let b = document.querySelector('[onclick="openHoleForScoring(6)"]'); b && b.click(); }); await page.waitForTimeout(300);
  ok(await page.isVisible('#quick-live-btn'), "organizer's CART tab: Quick live shows");
  await page.close();
  // Our Match only: no Quick live
  page = await open('?cart=2&r=4242', doc(true));
  await page.evaluate(() => { let b = document.querySelector('[onclick="openHoleForScoring(5)"]'); b && b.click(); }); await page.waitForTimeout(300);
  ok(!(await page.$('#quick-live-btn')), 'Our Match round: no Quick live');
  await page.close();
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
