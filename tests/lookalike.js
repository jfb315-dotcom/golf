// Look-alike players: a new player who looks like a saved one (same number, near-same name) is asked about, from the editor, a contacts file and the picker
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const fs = require('fs');
const stub = fs.readFileSync(__dirname + '/stub.js', 'utf8');
const html = fs.readFileSync(process.argv[2] || __dirname + '/../index.html', 'utf8');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; });
  let msgs = [], answer = true;
  page.on('dialog', d => { msgs.push(d.message()); d.type() === 'confirm' && !answer ? d.dismiss() : d.accept(); });
  await page.route('**/*', r => { const u = r.request().url();
    if (u.includes('gstatic')) return r.fulfill({ contentType: 'text/javascript', body: u.includes('app-compat') ? stub : '' });
    if (u.startsWith('http://app.test/')) return r.fulfill({ contentType: 'text/html', body: html });
    return r.abort(); });
  await page.addInitScript(() => {
    navigator.contacts = { select: async () => window.__pick || [] };
    window.__docsInit = { saved_players: { players: {
      'damon smith': { name: 'Damon Smith', first: 'Damon', last: 'Smith' }, 'bart hamilton': { name: 'Bart Hamilton', first: 'Bart', last: 'Hamilton' },
      'mike watson': { name: 'Mike Watson', first: 'Mike', last: 'Watson' }, 'joe king': { name: 'Joe King', first: 'Joe', last: 'King' } } },
      admin_private: { phones: { 'damon smith': '(423) 555-0101' } } };
  });
  await page.goto('http://app.test/'); await page.waitForTimeout(500);
  await page.click('.home-tile[onclick="openPlayersScreen()"]'); await page.waitForTimeout(300);
  ok(!(await page.$('#players-dupes .dupes-row')), 'no duplicates flagged to start with');
  const players = () => page.evaluate(() => Object.keys(window.__docs.saved_players.players).sort());
  const addPlayer = async (first, last, phone = '') => { await page.evaluate(() => openPlayerEditor()); await page.fill('#pl-first', first); await page.fill('#pl-last', last); await page.fill('#pl-phone', phone); await page.click('#player-modal .btn-primary'); await page.waitForTimeout(300); };
  // 1. a misspelling, answered "same person": not added, opens the saved one
  msgs = []; answer = true; await addPlayer('Daymon', 'Smith');
  ok(msgs.some(m => m.startsWith('"Daymon Smith" looks like Damon Smith')), 'editor asks about Daymon Smith: ' + msgs.join(' | '));
  ok(!(await players()).includes('daymon smith') && await page.inputValue('#pl-first') === 'Damon', 'not added; Damon Smith opened instead');
  await page.evaluate(() => document.getElementById('player-modal').classList.remove('active'));
  // 2. a different name with the same number
  msgs = []; answer = true; await addPlayer('Dee', 'Jones', '423-555-0101');
  ok(msgs.some(m => m.includes('looks like Damon Smith (same phone number)')), 'same number is caught: ' + msgs.join(' | '));
  await page.evaluate(() => document.getElementById('player-modal').classList.remove('active'));
  // 3. a nickname, answered "add anyway": saved, then flagged in the Same person twice? box, and "Not the same" clears it
  msgs = []; answer = false; await addPlayer('Michael', 'Watson');
  ok(msgs.some(m => m.includes('"Michael Watson" looks like Mike Watson')) && (await players()).includes('michael watson'), 'Michael asked about, then saved when told to');
  await page.evaluate(() => renderPlayersList());
  const box = await page.$$eval('#players-dupes .dupes-row', e => e.map(x => x.textContent));
  ok(box.length === 1 && box[0].includes('Michael Watson') && box[0].includes('Mike Watson'), 'Same person twice? box lists them: ' + box.join(' | '));
  await page.screenshot({ path: __dirname + '/shots/lookalike.png' });
  await page.click('#players-dupes .dupes-no'); await page.waitForTimeout(200);
  ok(!(await page.$('#players-dupes .dupes-row')), '"Not the same" clears it');
  await page.evaluate(() => renderPlayersList());
  ok(!(await page.$('#players-dupes .dupes-row')), 'and it stays cleared');
  // 4. contacts file: "Bart H." is Bart Hamilton (number filled in); a stranger is still a new player
  fs.writeFileSync('/tmp/dupes.vcf', 'BEGIN:VCARD\nVERSION:3.0\nN:H.;Bart;;;\nFN:Bart H.\nTEL;type=CELL:423-555-0199\nEND:VCARD\nBEGIN:VCARD\nVERSION:3.0\nN:Zed;Ann;;;\nFN:Ann Zed\nTEL;type=CELL:423-555-0444\nEND:VCARD\n');
  msgs = []; answer = true;
  await page.setInputFiles('#vcf-file', '/tmp/dupes.vcf'); await page.waitForTimeout(400);
  const ph = await page.evaluate(() => window.__docs.admin_private.phones);
  ok(msgs.some(m => m.startsWith('"Bart H." looks like Bart Hamilton')) && ph['bart hamilton'] === '(423) 555-0199' && !(await players()).includes('bart h.'), 'file: Bart H. asked about, his number goes to Bart Hamilton');
  ok(msgs.some(m => m.startsWith('Add 1 new player?') && m.includes('Ann Zed')) && (await players()).includes('ann zed'), 'file: Ann Zed still added as new');
  // 5. the phone's contact picker: Joey King is Joe King
  msgs = []; answer = true;
  await page.evaluate(() => { window.__pick = [{ name: ['Joey King'], tel: ['4235550155'] }]; return importContacts(); }); await page.waitForTimeout(300);
  ok(msgs.some(m => m.startsWith('"Joey King" looks like Joe King')) && (await page.evaluate(() => window.__docs.admin_private.phones['joe king'])) === '(423) 555-0155' && !(await players()).includes('joey king'), 'picker: Joey King asked about, number goes to Joe King');
  // brothers are left alone
  ok(await page.evaluate(() => !lookAlike({ name: 'Joe King' }, { name: 'Jim King' }) && !lookAlike({ name: 'Joe King' }, { name: 'Joe Kong Smith' })), 'Joe King and Jim King are not flagged');
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
