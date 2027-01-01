// Changing a player's spelling (Daymon → Damon) carries into Money, stats and past rounds' scorecards
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const grp = names => [{ id: 1, players: names.map((n, i) => ({ id: i + 1, name: n })) }];
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; });
  page.on('dialog', d => d.accept());
  await page.route('**/*', r => { const u = r.request().url();
    if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
    if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
    return r.abort(); });
  await page.addInitScript(() => { if (sessionStorage.getItem('s')) return; sessionStorage.setItem('s', 1);
    const m = (n, c) => ({ name: n, games: c, om: 0 });
    window.__docsInit = {
      saved_players: { players: { 'daymon smith': { name: 'Daymon Smith', first: 'Daymon', last: 'Smith', nick: 'Daymon', strokes: {} }, 'al adams': { name: 'Al Adams', first: 'Al', last: 'Adams', strokes: {} } } },
      player_history: { rounds: {
        r1: { date: '2026-05-01', at: 1, course: 'X', holes: 18, players: { 'daymon smith': { name: 'Daymon Smith', gross: 80 }, 'al adams': { name: 'Al Adams', gross: 90 } }, money: { 'daymon smith': m('Daymon Smith', 1000), 'al adams': m('Al Adams', -1000) } },
        r2: { date: '2026-06-01', at: 2, course: 'X', holes: 18, players: { 'daymon': { name: 'Daymon', gross: 82 }, 'al adams': { name: 'Al Adams', gross: 88 } }, money: { 'daymon': m('Daymon', 500), 'al adams': m('Al Adams', -500) } } } },
      archive_index: { rounds: { r1: { date: '2026-05-01', course: 'X', at: 1 }, r2: { date: '2026-06-01', course: 'X', at: 2 } } },
      archive_r1: { id: 'r1', date: '2026-05-01', roundData: { groups: [{ id: 1, players: [{ id: 1, name: 'Daymon Smith', nick: 'Daymon' }, { id: 2, name: 'Al Adams' }], captain: 'Daymon Smith' }] } },
      archive_r2: { id: 'r2', date: '2026-06-01', roundData: { groups: [{ id: 1, players: [{ id: 1, name: 'Daymon' }, { id: 2, name: 'Al Adams' }] }] } } }; });
  await page.goto('http://app.test/'); await page.waitForTimeout(600);
  await page.evaluate(() => { openPlayerEditor('daymon smith'); });
  await page.waitForTimeout(200);
  await page.fill('#pl-first', 'Damon');
  await page.evaluate(() => savePlayerEditor()); await page.waitForTimeout(800);
  const d = await page.evaluate(() => window.__docs);
  const h = d.player_history.rounds;
  ok(!d.saved_players.players['daymon smith'] && d.saved_players.players['damon smith'], 'player saved under the new name');
  ok(h.r1.money['damon smith']?.name === 'Damon Smith' && !h.r1.money['daymon smith'] && h.r1.players['damon smith']?.gross === 80, 'round 1 money and stats moved: ' + JSON.stringify(h.r1.money));
  ok(h.r2.money['damon smith']?.games === 500 && !h.r2.money['daymon'] && h.r2.players['damon smith'], 'first-name-only round moved too');
  ok(h.r1.money['al adams'].name === 'Al Adams', 'other players untouched');
  ok(d.archive_r1.roundData.groups[0].players[0].name === 'Damon Smith' && d.archive_r2.roundData.groups[0].players[0].name === 'Damon Smith' && d.archive_r1.roundData.groups[0].players[1].name === 'Al Adams', 'past rounds scorecards use the new spelling');
  ok(await page.evaluate(() => playerRounds('damon smith').length) === 2, 'stats find both rounds');
  ok(d.archive_r1.roundData.groups[0].players[0].nick === 'Damon' && d.archive_r1.roundData.groups[0].captain === 'Damon Smith', 'old nickname and captain on the scorecard follow: ' + JSON.stringify(d.archive_r1.roundData.groups[0]));
  ok(d.saved_players.players['damon smith'].nick === 'Damon', 'his nickname that was the old spelling follows');
  await page.evaluate(() => { openMoneyScreen(); setMoneyRange('all'); }); await page.waitForTimeout(400); // rounds are from 2026; Money opens on this year
  const money = await page.innerText('#money-list');
  ok(money.includes('Damon Smith') && !money.includes('Daymon'), 'Money shows the new spelling: ' + money.replace(/\s+/g, ' ').slice(0, 80));
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
