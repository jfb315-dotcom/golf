// Tournament team scorecards (John, Jan 2027): a card per team once the round is done, on Standings and Past rounds; Send shares them all in one go
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const pars = [5,4,4,4,4,3,5,4,3,5,4,4,3,5,4,4,3,4];
const names = [['Al','Bo','Cy','Di'],['Ed','Fy','Gus','Hal'],['Ike','Jo','Kip','Lou']];
let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
const doc = (upTo, start) => { const scores = {}; const seq = start === 10 ? [10,11,12,13,14,15,16,17,18,1,2,3,4,5,6,7,8,9] : [...Array(18).keys()].map(i => i + 1);
  [1,2,3].forEach(g => { scores[g] = {}; [1,2,3,4].forEach(p => { let s = {}; seq.slice(0, upTo).forEach(h => { let r = rnd(); s[h] = pars[h-1] + (r < .12 ? -1 : r < .45 ? 0 : r < .82 ? 1 : 2); }); scores[g][p] = s; }); });
  return { isArchived: false, clipboards: {}, scoresDb: scores, roundData: { course: { name: 'Test Links', pars }, playMode: '18', startType: start === 10 ? 'back' : 'front', startHole: start, endHole: start === 10 ? 9 : 18, nineHoleType: 'nassau', roundId: 4242, date: '2027-01-02',
    formats: [2, 3], birdieRules: {}, betAmount: 20, skinsAmount: 10, isScrambled: false, currentHoles: { admin: 18 }, currentHole: 18,
    groups: [1,2,3].map(g => ({ id: g, captain: names[g-1][0] + ' Test', players: [1,2,3,4].map(p => ({ id: p, name: names[g-1][p-1] + ' Test', strokeHoles: [] })) })),
    carts: [1,2,3].map(g => ({ id: g, time: '08:00', players: [1,2,3,4].map(p => ({ g, p })) })) } }; };
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const open = async (d) => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    page.setDefaultTimeout(5000);
    page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; });
    await page.route('**/*', r => { const u = r.request().url();
      if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
      if (u.endsWith('logo.png')) return r.fulfill({ contentType: 'image/png', body: fs.readFileSync(__dirname + '/../logo.png') });
      if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
      return r.abort(); });
    await page.addInitScript(d => { window.__docsInit = { active_round: JSON.parse(d) }; }, JSON.stringify(d));
    await page.goto('http://app.test/'); await page.waitForTimeout(500);
    await page.evaluate(() => viewDashboard()); await page.waitForTimeout(400);
    return page;
  };
  // mid-round: no cards yet
  let page = await open(doc(12, 1));
  ok(!(await page.$('#live-team-cards')), 'thru 12: no team scorecards button yet');
  await page.close();
  for (const start of [1, 10]) {
    const tag = `start ${start}:`;
    page = await open(doc(18, start));
    ok(await page.isVisible('#live-team-cards'), `${tag} all scores in: Team scorecards button on Standings`);
    await page.evaluate(() => document.getElementById('live-team-cards').scrollIntoView({ block: 'center' }));
    if (start === 1) await page.screenshot({ path: __dirname + '/shots/team-cards-btn.png' });
    await page.click('#live-team-cards'); await page.waitForTimeout(1200);
    const r = await page.evaluate(() => { let imgs = [...document.querySelectorAll('#card-modal .card-sheet img')];
      return { open: document.getElementById('card-modal').classList.contains('active'), n: imgs.length, sizes: imgs.map(i => `${i.naturalWidth}x${i.naturalHeight}`), srcs: imgs.map(i => i.src) }; });
    ok(r.open && r.n === 3 && r.sizes.every(s => /^1688x\d+$/.test(s) && +s.split('x')[1] > 400 && +s.split('x')[1] < 1688), `${tag} three team cards, landscape: ${r.sizes.join(', ')}`);
    r.srcs.forEach((u, i) => fs.writeFileSync(__dirname + `/shots/team-card-${start}-${i + 1}.png`, Buffer.from(u.split(',')[1], 'base64')));
    const sh = await page.evaluate(async () => { let got = null; navigator.canShare = () => true; navigator.share = d => { got = d; return Promise.resolve(); };
      sendScorecardImage(); return { keys: got ? Object.keys(got).join() : 'none', files: (got?.files || []).map(f => `${f.name}:${f.type}:${f.size > 20000 && f.size < 1000000}`) }; });
    ok(sh.keys === 'files' && sh.files.join() === 'team-1.jpg:image/jpeg:true,team-2.jpg:image/jpeg:true,team-3.jpg:image/jpeg:true', `${tag} Send shares all three at once: ${sh.files.join(' ')}`);
    // the Team won line matches the money maths: team bets won + that team's skins
    const money = await page.evaluate(() => { let pay = calculatePayouts(roundData, scoresDb); let sk = skinsByPlayer(pay);
      return roundData.groups.map(g => pay.teamWinCents[g.id] + sk.filter(w => w.key.startsWith(g.id + '-')).reduce((a, w) => a + w.cents, 0)).join()
        + ' = ' + roundData.groups.map(g => pay.players.filter(p => p.gid === g.id).reduce((a, p) => a + p.wonCents, 0)).join(); });
    let [a, b] = money.split(' = '); ok(a.split(',').map(Number).every((v, i) => Math.abs(v - +b.split(',')[i]) <= 2), `${tag} each card's Team won equals what its players won (${money})`);
    await page.evaluate(() => document.getElementById('card-modal').classList.remove('active'));
    if (start === 1) {
      // Past rounds: same button
      await page.evaluate(() => { renderArchivedRound({ roundData: JSON.parse(JSON.stringify(roundData)), scoresDb: JSON.parse(JSON.stringify(scoresDb)) }); switchScreen('step-dashboard', 'step-9'); });
      await page.waitForTimeout(300);
      ok(await page.isVisible('#arc-team-cards'), 'Past rounds: Team scorecards button');
      await page.click('#arc-team-cards'); await page.waitForTimeout(1000);
      ok(await page.evaluate(() => document.querySelectorAll('#card-modal .card-sheet img').length) === 3, 'Past rounds: three cards');
    }
    await page.close();
  }
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
