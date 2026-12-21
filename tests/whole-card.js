// Whole card: type in or check a whole paper card at once (play order, scores already in filled in, changes in gold), organizer and cart phone
const { chromium, devices } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const route = p => p.route('**/*', r => { const u = r.request().url();
    if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
    if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
    return r.abort(); });
  const page = await browser.newPage({ viewport: { width: 375, height: 731 }, deviceScaleFactor: 2 }); page.setDefaultTimeout(4000);
  page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; }); page.on('dialog', d => d.accept());
  await route(page); await page.addInitScript(() => { window.__docsInit = {}; });
  await page.goto('http://app.test/?beta=0'); await page.waitForTimeout(400);
  // Big 💰 Match started on 10
  await page.evaluate(() => { startNewRound('om'); let s = document.getElementById('start-type'); s.value = 'back'; s.dispatchEvent(new Event('change')); });
  await page.click('#step-1 .bar-primary[onclick="goToStep2()"]');
  for (const [id, n] of [['g1-p1','Al Adams'],['g1-p2','Bo Brown'],['g2-p1','Cy Cole'],['g2-p2','Di Dunn']]) await page.fill(`#${id}-name`, n);
  await page.evaluate(() => saveRosterCache()); await page.click('#btn-step2-next'); await page.waitForTimeout(400);
  // holes 10 and 11 already scored the normal way
  await page.evaluate(() => { [10, 11].forEach(h => { let pairs = []; roundData.groups.forEach(g => g.players.forEach(p => { scoresDb[g.id][p.id] = scoresDb[g.id][p.id] || {}; scoresDb[g.id][p.id][h] = 5; pairs.push([g.id, p.id]); })); saveScoresToCloud(pairs, h); }); });
  ok(await page.isVisible('#admin-share-btn-container [onclick="openWholeCard()"]'), 'organizer: Whole card square is in the row of squares');
  ok(await page.$$eval('#admin-share-btn-container .home-tile', b => b.filter(x => x.offsetParent).length) === 5, 'the row has 5 squares');
  const rowFits = await page.evaluate(() => { let r = [...document.querySelectorAll('#admin-share-btn-container .home-tile')].map(b => b.getBoundingClientRect()); return r.every(x => Math.abs(x.top - r[0].top) < 1) && r[4].right <= innerWidth; });
  ok(rowFits, 'the 5 squares sit on one line on a small phone');
  await page.click('#admin-share-btn-container [onclick="openWholeCard()"]'); await page.waitForTimeout(200);
  ok(await page.isVisible('#wholecard-modal'), 'Whole card opens');
  ok(await page.$$eval('#wholecard-body .qc-player', x => x.length) === 4, 'organizer sees all 4 players');
  ok((await page.textContent('#wholecard-body')).includes('Started on 10'), 'started on 10 is tagged');
  const order = await page.$$eval('#wholecard-body input.qc-cell[data-wc="0"]', x => x.map(e => +e.dataset.h));
  ok(order.length === 18 && order[0] === 10 && order[9] === 1, `holes in play order, Back 9 first (${order.slice(0, 3)}…${order.slice(9, 12)})`);
  ok(await page.$eval('#wholecard-body input[data-wc="0"][data-h="10"]', e => e.value) === '5', 'scores already in are filled in');
  ok(await page.$eval('#wholecard-body input.qc-cell', e => parseFloat(getComputedStyle(e).fontSize)) >= 16, 'boxes have 16px+ text (no iPhone zoom)');
  ok((await page.textContent('#wc-save')).includes('Looks good'), 'nothing changed: Looks good · Close');
  ok((await page.textContent('#wc-st-0')).includes('2 of 18'), `status counts the holes in (${await page.textContent('#wc-st-0')})`);
  // type Al's 12 and 13: a 4 jumps to the next hole; 1 then 0 makes a 10
  await page.focus('#wholecard-body input[data-wc="0"][data-h="12"]');
  await page.keyboard.type('4');
  ok(await page.evaluate(() => document.activeElement.dataset.h) === '13', 'typing 4 jumps to the next hole');
  await page.keyboard.type('1');
  ok(await page.evaluate(() => document.activeElement.dataset.h) === '13', 'typing 1 waits for a second digit');
  await page.keyboard.type('0');
  ok(await page.$eval('#wholecard-body input[data-wc="0"][data-h="13"]', e => e.value) === '10' && await page.evaluate(() => document.activeElement.dataset.h) === '14', '1 then 0 is a 10, then it moves on');
  // fix Bo's hole 10: 5 → 3
  await page.focus('#wholecard-body input[data-wc="1"][data-h="10"]'); await page.keyboard.type('3');
  ok(await page.$eval('#wholecard-body input[data-wc="1"][data-h="10"]', e => e.classList.contains('changed')), 'a changed box turns gold');
  ok((await page.textContent('#wc-was-1')).includes('Changed hole 10: 5 → 3'), 'the change is spelled out');
  // clearing a box that had a score puts it back
  await page.fill('#wholecard-body input[data-wc="2"][data-h="11"]', ''); await page.focus('#wholecard-body input[data-wc="3"][data-h="15"]');
  ok(await page.$eval('#wholecard-body input[data-wc="2"][data-h="11"]', e => e.value) === '5', 'an emptied box gets its score back');
  ok((await page.textContent('#wc-save')).trim() === 'Save 3 scores', `save button counts (${await page.textContent('#wc-save')})`);
  await page.screenshot({ path: __dirname + '/shots/whole-card-admin.png' });
  await page.click('#wc-save'); await page.waitForTimeout(300);
  ok(!(await page.isVisible('#wholecard-modal')), 'save closes it');
  const saved = await page.evaluate(() => { let d = window.__docs.active_round.scoresDb; return [d[1][1][12], d[1][1][13], d[1][2][10], d[2][1][11]]; });
  ok(saved.join() === '4,10,3,5', `saved to the cloud (${saved})`);
  // reopen: shows the new scores, nothing changed
  await page.click('#admin-share-btn-container [onclick="openWholeCard()"]'); await page.waitForTimeout(200);
  ok(await page.$eval('#wholecard-body input[data-wc="0"][data-h="13"]', e => e.value) === '10' && (await page.textContent('#wc-save')).includes('Looks good'), 'reopened: saved scores show, nothing to save');
  await page.click('#wholecard-body .qc-bar .cancel');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');

  // Tournament cart phone: only its own players
  await page.evaluate(() => { startNewRound('tournament'); let st = document.getElementById('start-type'); st.value = 'front'; st.dispatchEvent(new Event('change')); document.getElementById('group-count').value = 2; document.getElementById('players-per-group').value = 2; });
  await page.click('#step-1 .bar-primary[onclick="goToStep2()"]');
  for (const [id, n] of [['g1-p1','Al Adams'],['g1-p2','Bo Brown'],['g2-p1','Cy Cole'],['g2-p2','Di Dunn']]) await page.fill(`#${id}-name`, n);
  await page.evaluate(() => saveRosterCache()); await page.click('#btn-step2-next'); await page.waitForTimeout(400);
  // the organizer's CART 2 tab: the button is there too, with just that cart
  await page.evaluate(() => { currentTeamFilter = 2; renderScoreEntry(); }); await page.waitForTimeout(200);
  ok(await page.isVisible('#cart-whole-card'), "organizer's CART tab: Whole card button is there");
  await page.click('#cart-whole-card'); await page.waitForTimeout(200);
  const tabNames = await page.$$eval('#wholecard-body .qc-head b', x => x.map(e => e.textContent).join());
  ok(tabNames === 'Cy Cole,Di Dunn', `CART tab shows just that cart (${tabNames})`);
  await page.click('#wholecard-body .qc-bar .cancel');
  await page.evaluate(() => { currentTeamFilter = 'ALL'; renderScoreEntry(); });
  const docs = await page.evaluate(() => JSON.parse(JSON.stringify(window.__docs)));
  const rid = await page.evaluate(() => String(roundData.roundId));
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 }); const cart = await ctx.newPage(); cart.setDefaultTimeout(4000);
  cart.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; }); cart.on('dialog', d => d.accept());
  await route(cart); await cart.addInitScript(d => { window.__docsInit = d; }, docs);
  await cart.goto(`http://app.test/?cart=2&r=${rid}`); await cart.waitForTimeout(900);
  ok(await cart.isVisible('#cart-whole-card') && await cart.evaluate(() => { let r = document.getElementById('cart-whole-card').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.height >= 44; }), 'cart phone: Whole card button is on the first screen, no scrolling');
  await cart.evaluate(() => { if (typeof closeHomeScreenAsk === 'function') closeHomeScreenAsk(); });
  await cart.click('#cart-whole-card'); await cart.waitForTimeout(200);
  const names = await cart.$$eval('#wholecard-body .qc-head b', x => x.map(e => e.textContent));
  ok(names.length > 0 && names.every(n => n !== 'Al Adams' && n !== 'Bo Brown'), `cart sees only its own players (${names})`);
  const first = await cart.$$eval('#wholecard-body input.qc-cell[data-wc="0"]', x => x.map(e => +e.dataset.h));
  ok(first[0] === 1 && first.length === 18 && !(await cart.textContent('#wholecard-body')).includes('Started on 10'), 'started on 1: Front 9 first, no tag');
  await cart.focus('#wholecard-body input[data-wc="0"][data-h="1"]'); await cart.keyboard.type('4');
  await cart.click('#wc-save'); await cart.waitForTimeout(300);
  const cs = await cart.evaluate(() => { let c = roundData.carts.find(c => c.id == 2), x = c.players[0]; return window.__docs.active_round.scoresDb?.[x.g]?.[x.p]?.[1]; });
  ok(cs === 4, `cart's score saved (${cs})`);
  ok(await cart.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'cart: no sideways scroll');
  await cart.click('#cart-whole-card'); await cart.waitForTimeout(200);
  await cart.screenshot({ path: __dirname + '/shots/whole-card-cart.png' });
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
