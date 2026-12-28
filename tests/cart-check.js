// Last score in: a "check the cart" reminder with 9 picture squares (range finder, speaker, towels...), on a cart phone and the organizer's phone
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const pars = [5,4,4,4,4,3,5,4,3,5,4,4,3,5,4,4,3,4];
const sc = {}; for (let h = 1; h <= 17; h++) sc[h] = 4;
const doc = () => ({ isArchived: false, clipboards: {}, scoresDb: { 1: { 1: { ...sc }, 2: { ...sc } }, 2: { 1: { ...sc, 18: 4 }, 2: { ...sc, 18: 4 } } },
  roundData: { course: { name: 'Cleveland CC', pars }, playMode: '18', startType: 'front', startHole: 1, endHole: 18, nineHoleType: 'nassau', roundId: 4242, date: '2026-10-31',
    formats: [2], birdieRules: { 2: true }, betAmount: 20, skinsAmount: 10, isScrambled: false, currentHoles: { admin: 18, 1: 18, 2: 18 }, currentHole: 18, theme: 'coastal',
    groups: [1, 2].map(g => ({ id: g, captain: 'Al' + g, color: '#fff', players: [{ id: 1, name: 'Al Test' + g, strokeHoles: [] }, { id: 2, name: 'Bo Test' + g, strokeHoles: [] }] })),
    carts: [1, 2].map(g => ({ id: g, time: '08:00', players: [{ g, p: 1 }, { g, p: 2 }] })) } });
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const open = async (url, size, theme, fresh18) => {
    const page = await browser.newPage({ viewport: size, deviceScaleFactor: 2 });
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; });
    page.on('dialog', d => d.accept());
    await page.route('**/*', r => { const u = r.request().url();
      if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
      if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
      return r.abort(); });
    const d = doc(); d.roundData.theme = theme; if (fresh18) [1, 2].forEach(p => delete d.scoresDb[2][p][18]);
    await page.addInitScript(d => { window.__docsInit = { active_round: JSON.parse(d) }; }, JSON.stringify(d));
    await page.goto('http://app.test/' + url); await page.waitForTimeout(500);
    return page;
  };
  // cart phone, smallest iPhone
  let page = await open('?cart=1&r=4242', { width: 375, height: 667 }, 'coastal');
  await page.click('[onclick="openHoleForScoring(18)"]'); await page.waitForTimeout(200);
  ok(!(await page.isVisible('#complete-modal')), 'no reminder before the last score');
  await page.click('.score-keypad button:text-is("4")'); await page.waitForTimeout(150);
  ok(!(await page.isVisible('#complete-modal')), 'no reminder after only one of the two scores');
  await page.click('.score-keypad button:text-is("4")'); await page.waitForTimeout(400);
  ok(await page.isVisible('#complete-modal') && (await page.innerText('#cc-title')) === 'Cart 1 is done!', 'cart: reminder shows after the last score');
  const items = await page.$$eval('#cc-grid .cc-item', e => e.map(x => x.textContent.trim()));
  ok(items.join('|') === 'Range finder|Speaker|Towels|Phone|Keys|Wallet|Sunglasses|Head covers|Drinks & cups' && (await page.$$('#cc-grid .cc-item svg')).length === 9, '9 picture squares: ' + items.join(', '));
  ok(!(await page.$('#cc-grid button, #cc-grid input')), 'squares are pictures only, nothing to check off');
  const box = await page.$eval('#cc-btn', e => e.getBoundingClientRect().bottom);
  ok(box <= 667, 'whole box fits an iPhone SE screen (button bottom ' + Math.round(box) + ')');
  await page.screenshot({ path: __dirname + '/shots/cart-check-cart.png' });
  await page.click('#cc-btn'); await page.waitForTimeout(300);
  ok(!(await page.isVisible('#complete-modal')) && await page.evaluate(() => document.querySelector('.screen.active').id) === 'step-dashboard', 'Got it goes to Standings');
  await page.close();
  // organizer, light theme
  page = await open('', { width: 390, height: 844 }, 'clubhouse', true);
  await page.evaluate(() => { roundData.currentHole = 18; showScreen('step-3'); renderScoreEntry(); }); await page.waitForTimeout(200);
  for (let i = 0; i < 3; i++) { await page.click('.score-keypad button:text-is("4")'); await page.waitForTimeout(150); }
  ok(!(await page.isVisible('#complete-modal')), 'organizer: not yet with one score left');
  await page.click('.score-keypad button:text-is("4")'); await page.waitForTimeout(400);
  ok(await page.isVisible('#complete-modal') && (await page.innerText('#cc-title')) === 'Round complete!' && (await page.innerText('#cc-btn')).includes('final scorecards'), 'organizer: reminder when the last score of the round goes in');
  await page.evaluate(() => changeTheme('clubhouse')); await page.waitForTimeout(150);
  await page.screenshot({ path: __dirname + '/shots/cart-check-admin.png' });
  await page.click('#cc-btn'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.querySelector('.screen.active').id) === 'step-dashboard', 'organizer: Got it opens the final scorecards');
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
