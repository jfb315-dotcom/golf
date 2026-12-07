// Players list: most rounds played first, with A–Z / Index / Recent (remembered); each row shows the rounds played.
// Our Match roster: one tee time (both teams go off together); a tournament still has one per team.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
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
  // Al: 1 round (Jan, index-less); Bo: 5 rounds (good scores); Cy: 3 rounds, most recent; Di: none
  const rounds = {}; let n = 0;
  const add = (key, name, date, gross) => { let id = 'r' + (n++); rounds[id] = { date, course: 'Cleveland Country Club', courseKey: 'cleveland_cc', holes: 18, at: Date.parse(date),
    players: { [key]: { name, gross, adjusted: gross, par: 72, tee: 'White', rating: 70.4, slope: 128, diff: Math.round((113 / 128) * (gross - 70.4) * 10) / 10 } } }; };
  add('al adams', 'Al Adams', '2026-01-05', 90);
  for (let i = 0; i < 5; i++) add('bo brown', 'Bo Brown', `2026-0${i + 2}-10`, 78 + i);
  for (let i = 0; i < 3; i++) add('cy cole', 'Cy Cole', `2026-1${i}-20`, 86 + i);
  const docs = { saved_players: { players: { 'al adams': { name: 'Al Adams', first: 'Al', last: 'Adams' }, 'bo brown': { name: 'Bo Brown', first: 'Bo', last: 'Brown' },
    'cy cole': { name: 'Cy Cole', first: 'Cy', last: 'Cole' }, 'di dunn': { name: 'Di Dunn', first: 'Di', last: 'Dunn' } } }, player_history: { rounds } };
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); page.setDefaultTimeout(4000);
  page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; }); page.on('dialog', d => d.accept());
  await route(page); await page.addInitScript(d => { window.__docsInit = d; }, docs);
  await page.goto('http://app.test/?beta=0'); await page.waitForTimeout(800);
  await page.evaluate(() => openPlayersScreen()); await page.waitForTimeout(200);
  const order = () => page.$$eval('#players-list .player-row b', b => b.filter(x => !x.classList.contains('idx-chip')).map(x => x.textContent.split(' ')[0]).join(','));
  ok(await order() === 'Bo,Cy,Al,Di', 'starts with most played first: ' + await order());
  ok(/5 rds/.test(await page.innerText('#players-list .player-row')), 'each row shows the rounds played');
  await page.screenshot({ path: __dirname + '/shots/players-sort.png' });
  await page.click('#players-sort [data-sort="name"]'); ok(await order() === 'Al,Bo,Cy,Di', 'A–Z: ' + await order());
  await page.click('#players-sort [data-sort="index"]'); ok(await order() === 'Bo,Cy,Al,Di', 'Index (best first, no index last): ' + await order());
  await page.click('#players-sort [data-sort="recent"]'); ok(await order() === 'Cy,Bo,Al,Di', 'Recent: ' + await order());
  await page.reload(); await page.waitForTimeout(800); await page.evaluate(() => openPlayersScreen()); await page.waitForTimeout(200);
  ok(await order() === 'Cy,Bo,Al,Di' && await page.getAttribute('#players-sort [data-sort="recent"]', 'aria-pressed') === 'true', 'the pick is remembered');
  // the same order in + Add from saved players, and its buttons change it everywhere
  await page.evaluate(() => { showScreen('step-home'); startNewRound('tournament'); document.getElementById('group-count').value = 2; document.getElementById('players-per-group').value = 2; });
  await page.click('#step-1 .bar-primary[onclick="goToStep2()"]'); await page.waitForTimeout(150);
  await page.click('.roster-add-saved'); await page.waitForTimeout(150);
  const pick = () => page.$$eval('#rp-list .rp-name', b => b.map(x => x.textContent.split(' ')[0]).join(','));
  ok(await pick() === 'Cy,Bo,Al,Di', 'Add from saved players uses the same order (Recent, picked on Players): ' + await pick());
  await page.click('#roster-picker [data-sort="played"]'); ok(await pick() === 'Bo,Cy,Al,Di', 'its Played button: ' + await pick());
  await page.screenshot({ path: __dirname + '/shots/picker-sort.png' });
  await page.evaluate(() => { closeRosterPicker(); openPlayersScreen(); }); await page.waitForTimeout(150);
  ok(await order() === 'Bo,Cy,Al,Di', 'and the Players list follows it: ' + await order());
  await page.evaluate(() => { showScreen('step-whos'); renderWhosPlaying(); }); await page.waitForTimeout(150);
  const whos = await page.$$eval('#whos-list .rp-name', b => b.map(x => x.textContent.split(' ')[0]).join(','));
  ok(whos === 'Bo,Cy,Al,Di', "Who's playing uses it too: " + whos);
  // Our Match: one tee time; tournament: one per team
  await page.evaluate(() => { showScreen('step-home'); startNewRound('om'); });
  await page.click('#step-1 .bar-primary[onclick="goToStep2()"]'); await page.waitForTimeout(150);
  const omTimes = await page.$$eval('#step-2 input[type="time"]', x => x.filter(e => e.offsetParent).length);
  ok(omTimes === 1, 'Our Match roster: one tee time (' + omTimes + ')');
  for (const [id, nm] of [['g1-p1','Al Adams'],['g1-p2','Bo Brown'],['g2-p1','Cy Cole'],['g2-p2','Di Dunn']]) await page.fill(`#${id}-name`, nm);
  await page.fill('#g1-time', '09:10'); await page.evaluate(() => saveRosterCache());
  await page.click('#btn-step2-next'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => roundData.carts.every(c => c.time === '09:10')), 'both teams go off at that time');
  await page.evaluate(() => { liveRoundInCloud = false; showScreen('step-home'); startNewRound('tournament'); document.getElementById('group-count').value = 2; document.getElementById('players-per-group').value = 2; });
  await page.click('#step-1 .bar-primary[onclick="goToStep2()"]'); await page.waitForTimeout(150);
  ok(await page.$$eval('#step-2 input[type="time"]', x => x.filter(e => e.offsetParent).length) === 2, 'tournament roster: still one tee time per team');
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
