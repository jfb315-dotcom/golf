// Finished Our Match: "Scorecard · view or send" opens a course-style card picture (landscape), with every player's scores,
// the Nassau bets in play order plus Overall, and the final amount; on John's Standings, a player's link (from his pair) and Past rounds.
// Not offered before the match is over. Starting on 1 and on 10.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
const match = fs.readFileSync(__dirname + '/../match.html', 'utf8');
const logo = fs.readFileSync(__dirname + '/../logo.png');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const route = p => p.route('**/*', r => { const u = r.request().url();
    if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
    if (u.endsWith('/logo.png')) return r.fulfill({ contentType: 'image/png', body: logo });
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
    const tag = `[start ${start === 'back' ? 10 : 1}]`;
    const over = [[0,1,1,0],[1,0,0,2],[0,1,-1,1],[1,2,1,0],[0,0,1,1],[1,0,0,1],[0,1,1,2],[-1,1,0,1],[1,0,1,0],[0,1,1,1],[1,0,2,0],[0,-1,1,1],[1,1,0,1],[0,2,1,0],[-1,1,1,1],[1,0,0,2],[0,1,1,1],[1,0,0,1]];
    const play = n => page.evaluate(([over, n]) => { let seq = getHoleSequenceFor(roundData); seq.slice(0, n).forEach((h, i) => { let par = roundData.course.pars[h - 1]; [[1,1],[1,2],[2,1],[2,2]].forEach(([g, p], k) => { scoresDb[g][p][h] = par + over[i][k]; }); saveScoresToCloud([[1,1],[1,2],[2,1],[2,2]], h); }); viewDashboard(); }, [over, n]);
    await play(10); await page.waitForTimeout(200);
    ok(!(await page.$('#om-card-btn')), `${tag} not offered while the match is being played`);
    await page.evaluate(() => { let seq = getHoleSequenceFor(roundData); matchPresses = { overall: { B: seq[10] } }; activeTournamentRef.update({ matchPresses }); });
    await play(18); await page.waitForTimeout(300);
    // a press on the first nine played that came out even: it must still be on the card
    await page.evaluate(() => { let seq = getHoleSequenceFor(roundData), k = seq[0] === 10 ? 'back' : 'front';
      for (let i = 1; i < 9; i++) { let t = { ...matchPresses, [k]: { B: seq[i] } }; let m = calculateOurMatch(roundData, scoresDb, t); if (m.nassau[k].bets.some(b => b.by === 'B' && b.diff === 0)) { matchPresses = t; activeTournamentRef.update({ matchPresses }); break; } }
      viewDashboard(); });
    await page.waitForTimeout(300);
    ok(await page.isVisible('#om-card-btn'), `${tag} finished: Scorecard button on Standings`);
    await page.click('#om-card-btn'); await page.waitForTimeout(800);
    const r = await page.evaluate(() => { let img = document.getElementById('card-img'); let m = calculateOurMatch(roundData, scoresDb, matchPresses); let d = scorecardData(roundData, scoresDb, matchPresses);
      return { open: document.getElementById('card-modal').classList.contains('active'), w: img.naturalWidth, h: img.naturalHeight, total: d.total, mTotal: m.totalMoney,
        labels: d.nassau.map(n => n.label).join('|'), start: d.startHole, balls: d.balls.map(b => `${b.label}:${b.bets}:${b.money}`).join(' / '), ballsOk: d.balls.map(b => b.money).join() === m.nines.map(n => n.ballMoney).join() && d.balls.every((b, i) => b.bets === m.nines[i].bets.map(formatMatchBet).join(' ')), even: d.nassau[0].bets.filter(b => b.name.startsWith('Press') && b.money === 0).length, players: d.players.map(p => p.name.split(' ')[0] + ':' + p.scores.filter(x => x != null).length).join(','), press: d.nassau.find(n => n.label === 'Overall').bets.map(b => b.name).join('|'), src: img.src }; });
    ok(r.open && r.w === 1688 && r.h > 500 && r.h < r.w, `${tag} the card is a landscape picture ${r.w}×${r.h}`);
    ok(r.total === r.mTotal && r.players === 'Jordia:18,John:18,Brent:18,Bart:18', `${tag} all four players with 18 scores, total ${r.total} matches the match (${r.mTotal})`);
    ok(r.labels === (start === 'back' ? 'Back 9|Front 9|Overall' : 'Front 9|Back 9|Overall') && /Press from \d+/.test(r.press), `${tag} bets in play order with the press: ${r.labels} · ${r.press}`);
    ok(r.balls.startsWith(start === 'back' ? 'Back 9:' : 'Front 9:') && r.ballsOk, `${tag} 1st/2nd line for each nine, in play order, bets as they finished: ${r.balls}`);
    ok(r.start === (start === 'back' ? 10 : 1), `${tag} the card knows where the round started (${r.start})`);
    ok(r.even === 1, `${tag} a press that came out even is still listed`);
    // Send: a small JPEG, picture only (a big PNG with a title showed in Messages but failed to send)
    await page.waitForTimeout(300);
    const sh = await page.evaluate(async () => { let got = null; navigator.canShare = () => true; navigator.share = d => { got = d; return Promise.resolve(); };
      sendScorecardImage(); let f = got?.files?.[0]; return { keys: got ? Object.keys(got).join() : 'none', type: f?.type, name: f?.name, size: f?.size || 0, save: !!document.getElementById('card-save') }; });
    ok(sh.keys === 'files' && sh.type === 'image/jpeg' && /\.jpg$/.test(sh.name) && sh.size > 20000 && sh.size < 1000000 && sh.save, `${tag} Send shares only a JPEG under 1 MB (${sh.keys}, ${sh.type}, ${Math.round(sh.size / 1024)} KB), Save to Photos button there`);
    fs.writeFileSync(__dirname + `/shots/om-scorecard-${start === 'back' ? 10 : 1}.png`, Buffer.from(r.src.split(',')[1], 'base64'));
    await page.evaluate(() => document.getElementById('card-modal').classList.remove('active'));
    // a player's link: his pair first
    const docs = await page.evaluate(() => JSON.parse(JSON.stringify(window.__docs)));
    const p2 = await browser.newPage({ viewport: { width: 390, height: 844 } }); p2.setDefaultTimeout(5000);
    p2.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; });
    await route(p2); await p2.addInitScript(d => { window.__docsInit = d; }, docs);
    await p2.goto('http://app.test/match.html?spectator=true&me=brent%20copeland'); await p2.waitForTimeout(1500);
    ok(await p2.isVisible('#om-card-btn'), `${tag} Brent's link: the Scorecard button shows`);
    if (await p2.isVisible('#om-card-btn')) { await p2.click('#om-card-btn'); await p2.waitForTimeout(800);
      const b = await p2.evaluate(() => { let d = scorecardData(omCardSource.rData, omCardSource.sDb, omCardSource.presses); return { first: d.names[0], row1: d.players[0].name, w: document.getElementById('card-img').naturalWidth }; });
      ok(b.first === 'Brent & Bart' && b.row1 === 'Brent Copeland' && b.w === 1688, `${tag} Brent's card is from his pair: ${b.first}, ${b.row1} first`); }
    await p2.close();
    // Past rounds
    await page.evaluate(() => { liveRoundInCloud = true; });
    page.evaluate(() => validateAndFinalize()); await page.waitForTimeout(300);
    for (const d of '1234') await page.click(`.pin-pad button:text-is("${d}")`); await page.waitForTimeout(600);
    await page.evaluate(() => { document.querySelectorAll('.modal-overlay.active').forEach(m => m.classList.remove('active')); let a = JSON.parse(localStorage.getItem('tournamentArchive')).slice(-1)[0]; renderArchivedRound(a); switchScreen('step-8', 'step-9'); });
    await page.waitForTimeout(200);
    ok(await page.isVisible('#step-9 #om-card-btn'), `${tag} Past rounds: the Scorecard button is there too`);
    await page.close();
  }
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
