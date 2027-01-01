// Money: a name from an old round that isn't a saved player ("Paul" next to Paul Ruis) gets "Who is this?" to move it onto a player
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; });
  let asked = '';
  page.on('dialog', d => { asked = d.message(); d.accept(); });
  await page.route('**/*', r => { const u = r.request().url();
    if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
    if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
    return r.abort(); });
  await page.addInitScript(() => { if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', 1);
    const m = (n, c) => ({ name: n, games: c, om: 0 });
    const sp = (f, l) => ({ name: f + ' ' + l, first: f, last: l, strokes: {} });
    window.__docsInit = {
      // two saved Pauls, so a first-name-only "Paul" can't be matched by itself
      saved_players: { players: { 'paul ruis': sp('Paul', 'Ruis'), 'paul penn': sp('Paul', 'Penn'), 'al adams': sp('Al', 'Adams'), 'bo brown': sp('Bo', 'Brown') } },
      player_history: { rounds: {
        r1: { date: '2026-05-01', at: 1, course: 'Test Links', holes: 18, players: { 'paul ruis': { name: 'Paul Ruis', gross: 80 }, 'al adams': { name: 'Al Adams', gross: 90 } }, money: { 'paul ruis': m('Paul Ruis', 1000), 'al adams': m('Al Adams', -1000) } },
        r2: { date: '2026-06-01', at: 2, course: 'Test Links', holes: 18, players: { 'paul': { name: 'Paul', gross: 82 }, 'al adams': { name: 'Al Adams', gross: 88 } }, money: { 'paul': m('Paul', 6500), 'al adams': m('Al Adams', -6500) } } } },
      archive_index: { rounds: { r2: { date: '2026-06-01', course: 'Test Links', at: 2 } } },
      archive_r2: { id: 'r2', date: '2026-06-01', roundData: { groups: [{ id: 1, players: [{ id: 1, name: 'Paul' }, { id: 2, name: 'Al Adams' }], captain: 'Paul' }] } } }; });
  await page.goto('http://app.test/'); await page.waitForTimeout(600);
  await page.click('.home-tile[onclick="openMoneyScreen()"]'); await page.waitForTimeout(300);
  await page.click('#money-range button[data-range="all"]'); await page.waitForTimeout(200);
  const rows = () => page.$$eval('.money-row .dash-row-line', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  let r = await rows();
  ok(r.some(x => x.startsWith('Paul 1 rd')) && r.some(x => x.startsWith('Paul Ruis 1 rd')), 'before: Paul and Paul Ruis apart: ' + r.join(' | '));
  const who = await page.$$eval('.money-who', b => b.map(x => x.previousElementSibling.textContent.trim().split(/\s+/)[0] + '|' + x.getBoundingClientRect().height));
  ok(who.length === 1 && who[0].startsWith('Paul|') && +who[0].split('|')[1] >= 44, 'only the unknown name gets a Who is this? button: ' + who);
  await page.screenshot({ path: __dirname + '/shots/money-who-list.png' });
  await page.click('.money-who'); await page.waitForTimeout(200);
  ok(await page.isVisible('#who-modal'), 'picker opens');
  const picks = await page.$$eval('#who-list button', b => b.map(x => x.firstChild.textContent));
  ok(picks.slice(0, 2).every(n => n.startsWith('Paul ')) && !picks.includes('Al Adams') && picks.includes('Bo Brown'), 'Pauls first, nobody who played that round: ' + picks.join(', '));
  ok((await page.innerText('#who-title')).includes('Paul'), 'title names him');
  await page.screenshot({ path: __dirname + '/shots/money-who-pick.png' });
  await page.click('#who-list button[data-key="paul%20ruis"]'); await page.waitForTimeout(800);
  ok(asked.includes('Paul Ruis'), 'asks before moving: ' + asked.replace(/\n/g, ' '));
  ok(!(await page.isVisible('#who-modal')), 'picker closes');
  r = await rows();
  ok(!r.some(x => x.startsWith('Paul 1 rd')) && r.some(x => x.startsWith('Paul Ruis 2 rds') && x.includes('+$75.00')), 'after: one row, Paul Ruis 2 rounds +$75: ' + r.join(' | '));
  ok(!(await page.$('.money-who')), 'no more Who is this? buttons');
  const d = await page.evaluate(() => window.__docs);
  const h = d.player_history.rounds.r2;
  ok(h.money['paul ruis']?.games === 6500 && !h.money.paul && h.players['paul ruis']?.gross === 82 && !h.players.paul, 'saved history moved: ' + JSON.stringify(h.money));
  ok(d.archive_r2.roundData.groups[0].players[0].name === 'Paul Ruis' && d.archive_r2.roundData.groups[0].captain === 'Paul Ruis', 'past round scorecard says Paul Ruis');
  ok(await page.evaluate(() => playerRounds('paul ruis').length) === 2, 'his stats find both rounds');
  await page.screenshot({ path: __dirname + '/shots/money-who-after.png' });
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
