// Money link (?money=1): players see the Money totals on their own phone, look only, and it updates itself after a round
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const y = new Date().getFullYear();
const m = (n, c) => ({ name: n, games: c, om: 0 });
const sp = (f, l) => ({ name: f + ' ' + l, first: f, last: l, strokes: {} });
const docs = {
  saved_players: { players: { 'al adams': sp('Al', 'Adams'), 'bo brown': sp('Bo', 'Brown'), 'cy cole': sp('Cy', 'Cole'), 'di dunn': sp('Di', 'Dunn') } },
  player_history: { rounds: {
    r1: { date: `${y}-01-01`, at: 1, course: 'Test Links', holes: 18, players: {}, money: { 'al adams': m('Al Adams', 3000), 'bo brown': m('Bo Brown', -1000), 'cy cole': m('Cy Cole', -1000), 'di dunn': m('Di Dunn', -1000) } } } } };
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const open = async (url, size, anon) => {
    const page = await browser.newPage({ viewport: size, deviceScaleFactor: 2 });
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; });
    page.on('dialog', d => d.accept());
    await page.route('**/*', r => { const u = r.request().url();
      if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
      if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
      return r.abort(); });
    await page.addInitScript(([d, anon]) => { window.__docsInit = JSON.parse(d); if (anon) window.__authUser = null; }, [JSON.stringify(docs), anon]);
    await page.goto('http://app.test/' + url); await page.waitForTimeout(700);
    return page;
  };
  // a player's phone, not signed in
  let page = await open('?money=1', { width: 375, height: 667 }, true);
  ok(await page.evaluate(() => document.querySelector('.screen.active')?.id) === 'step-money', 'the link opens straight on Money');
  const rows = () => page.$$eval('.money-row .dash-row-line', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  let r = await rows();
  ok(r.length === 4 && /^Al Adams.*\+\$30\.00/.test(r[0]), 'everyone\'s totals show, best first: ' + r.join(' | '));
  const hidden = await page.evaluate(() => ['#money-settle', '#money-link-btn', '#step-money .back-link-top', '#signin-gate'].map(s => { let e = document.querySelector(s); return !e || !e.offsetParent; }));
  ok(hidden.every(Boolean), 'look only: no Home link, Settle up, Send link or sign-in: ' + hidden);
  ok(await page.isVisible('#money-range button[data-range="all"]'), 'year / all time buttons still there');
  await page.screenshot({ path: __dirname + '/shots/money-link.png' });
  // John finalizes another round: the open page updates itself
  await page.evaluate(y => { window.__docs.player_history.rounds.r2 = { date: `${y}-01-02`, at: 2, course: 'Test Links', holes: 18, players: {}, money: { 'bo brown': { name: 'Bo Brown', games: 5000, om: 0 }, 'al adams': { name: 'Al Adams', games: -5000, om: 0 } } };
    return db.collection('tournaments').doc('player_history').set(window.__docs.player_history); }, y);
  await page.waitForTimeout(300);
  r = await rows();
  ok(/^Bo Brown.*\+\$40\.00/.test(r[0]) && /2 rounds/.test(await page.innerText('#money-sub')), 'a new round shows up by itself: ' + r[0]);
  ok(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'no sideways scroll');
  await page.close();
  // the organizer's Money page has the send button, and it makes a money.html link
  page = await open('', { width: 390, height: 844 });
  await page.click('.home-tile[onclick="openMoneyScreen()"]'); await page.waitForTimeout(300);
  ok(await page.isVisible('#money-link-btn'), "organizer's Money: Send a link button shows");
  const sent = await page.evaluate(() => new Promise(res => { navigator.share = d => { res(d); return Promise.resolve(); }; sendMoneyLink(); }));
  ok(/money\.html\?money=1$/.test(sent.url || '') && /Money standings/.test(sent.title), 'it shares the money.html link: ' + sent.url);
  await page.screenshot({ path: __dirname + '/shots/money-link-admin.png' });
  await page.close();
  // a cart scorer (cart 2) opens the same Money list from Standings, look only, and goes back
  { const pars = Array(18).fill(4);
    docs.active_round = { isArchived: false, clipboards: {}, scoresDb: { 1: { 1: { 1: 4 } }, 2: { 1: { 1: 5 } } }, roundData: { course: { name: 'Test Links', pars }, playMode: '18', startType: 'front', startHole: 1, endHole: 18, nineHoleType: 'nassau', roundId: 4242, date: `${y}-01-03`,
      formats: [1], birdieRules: {}, betAmount: 20, skinsAmount: 10, isScrambled: false, currentHoles: { admin: 2, 1: 2, 2: 2 }, currentHole: 2,
      groups: [1, 2].map(g => ({ id: g, captain: 'Ed Test' + g, players: [{ id: 1, name: 'Ed Test' + g, strokeHoles: [] }] })), carts: [1, 2].map(g => ({ id: g, time: '08:00', players: [{ g, p: 1 }] })) } };
    page = await open('?cart=2&r=4242', { width: 375, height: 667 }, true);
    await page.evaluate(() => viewDashboard()); await page.waitForTimeout(300);
    ok(await page.isVisible('#dash-money-btn'), "cart phone's Standings has the Money standings button");
    await page.evaluate(() => document.getElementById('dash-money-btn').scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: __dirname + '/shots/money-from-standings.png' });
    await page.click('#dash-money-btn'); await page.waitForTimeout(400);
    r = await rows();
    const look = await page.evaluate(() => ['#money-settle', '#money-link-btn', '#step-money .back-link-top'].every(s => { let e = document.querySelector(s); return !e || !e.offsetParent; }));
    ok(await page.evaluate(() => document.querySelector('.screen.active').id) === 'step-money' && r.length === 4 && /^Al Adams/.test(r[0]) && look && await page.isVisible('#money-back'), 'it opens the year-to-date list, look only, with Back to Standings: ' + r.join(' | '));
    await page.screenshot({ path: __dirname + '/shots/money-from-cart.png' });
    await page.click('#money-back'); await page.waitForTimeout(300);
    ok(await page.evaluate(() => document.querySelector('.screen.active').id === 'step-dashboard' && !document.body.classList.contains('money-look')), 'Back to Standings returns');
    await page.close(); delete docs.active_round; }
  ok(/og:image.*card-live\.png/.test(fs.readFileSync(__dirname + '/../money.html', 'utf8')), 'the text preview shows the JB Live picture, matching the icon it saves as');
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
