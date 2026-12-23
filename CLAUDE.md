# JB Golf — how to work on this project

## What it is
A phone web app John uses to run golf for his group: sign-ups, balanced teams, live scoring from each cart, skins and team bets, "Our Match" (a 2-on-2 money match), side bets, season money, past rounds.
- **No framework, no build.** `index.html` (~7,700 lines) holds all the HTML, CSS and JavaScript. Edit it directly.
- **Hosting:** GitHub Pages at `https://jfb315-dotcom.github.io/golf/`. A push to `main` deploys it (`.github/workflows/pages.yml`). The deploy step retries once after 45 s if GitHub can't find the uploaded files (it used to fail that way now and then). Repo: `jfb315-dotcom/golf`.
- **Data:** Firebase project `golf-327be`, Firestore collection `tournaments/`, one document per thing (Firebase compat SDK 10.8 from gstatic). Organizer signs in with email; cart phones sign in anonymously.
- **Alerts:** web push through a Cloudflare Worker (`ALERTS_URL`). iPhones only get them from a Home Screen icon.
- **Users:** John (the organizer, non-technical) on an iPhone, and his players on iPhones. Everything is judged on a phone screen.

## Home (real app)
- **Every item is a square**, 3 across (`.home-tiles` / `.home-tile`): ＋ New tournament is a wide bar above, then Big Money 2v2 (Our Match), Players, Money, Past rounds, Courses & tees, Alerts, How it works, Change PIN, Color theme. Color theme's real `<select>` sits invisibly over its square, so a tap opens the phone's own list. **Sign out** is a small link under the squares with the signed-in email (`#signout-row`). `tests/home-squares.js`.
- **Who's playing is off Home** (Dec 2026: John doesn't use the sign-up link). It is still reached from New tournament's **✓ Who's playing?** button and the test copy. He may want the square back; it's one line in `#step-home .home-tiles`.

## Scoring screen look (real app)
- Number keys are rounded squares like Home (`--fill-soft`, radius 16); **par stays orange** (`.par-key`), so it is the only orange key. Under Standings, the old line links are a row of 5 squares (`#admin-share-btn-container.score-links`, reusing `.home-tile`): in John's order Home, Edit setup, 📝 Whole card, Share & message (`#share-hub-label`, says **Send the match** in an Our Match round), Finalize round (red). Tests click them by `onclick`. **Undo** is a key next to Clear (`#key-undo`, Clear and Undo one cell each) whenever there's no hole row; cart phones too (Dec 21: John dropped the ‹ Hole / Hole › buttons under the cart keypad; carts move holes with the gold-edged **☰ All holes** button above the names, `#cart-all-holes`, and the pad moves on by itself). The old "↶ Undo John's 4 on hole 1" line under the keypad made the page taller than the screen after the first score, so Our Match scrolled (John's iPhone 11 Pro size). The scoring screen has no extra bottom padding and no bounce (`overscroll-behavior-y: none`). `tests/score-still.js`.

- **Whole card** (`openWholeCard`, `#wholecard-modal`; carts and the organizer's CART tabs: `#cart-whole-card`, a big gold-edged `.wc-open` button (64px, title + "Type in or check every score at once") at the top of `renderCartHoleList`; John wants it only there, not on the hole screen, because John didn't find the old line buried under the 18 holes): every player's card as boxes, Front 9 / Back 9 in play order (`getHoleSequence`, gold "▶ Started on 10" tag), scores already in prefilled for a quick review. Typing a digit jumps to the next box; a 1 waits for a second digit. Changed boxes turn gold with "Changed hole 7: 4 → 3"; an emptied box gets its score back (no deleting here). Save sets `scoresDb` and calls `saveScoresToCloud` once per hole with `wholeCardSaving` on, so no alerts fire. Organizer sees all real players; a cart only its own (`wholeCardPlayers`). No voice entry (John didn't want it). `tests/whole-card.js`.

## Map
- `index.html` — the app. Order inside: `<style>` → screens (`<div id="step-…" class="screen">`) → modals (`.modal-overlay`) → one big `<script>` → a second `<script>` for the test copy's layouts.
  - Screens: `step-home`, `step-1` (setup), `step-2` (rosters), `step-2-half` (scramble carts), `step-3` (scoring), `step-dashboard` (Standings), `step-7` (cart links), `step-players`, `step-money`, `step-whos`, `step-signup`, `step-alerts`, `step-help` (How it works), `step-8`/`step-9` (Past rounds list / one round), `step-cartpick`, `step-dead-link`.
  - Script sections (search the banner comments): THEMES & POPUPS · FIREBASE & STATE · SETUP & SCRAMBLED PAIRINGS · TEXT SHARE · SCORING ENGINE · SCOREBOARDS & PAYOUTS · CORE SCORING MATH · SHARE & ARCHIVE · PHONE ALERTS.
- `cart.html`, `live.html`, `match.html`, `results.html`, `join.html` — 21-line link pages. Each only carries the picture card Messages shows (`og:image` → `card-*.png`), then redirects to `./` with the same query string.
- `sw.js` — offline cache. Home Screen icons: `logo.png` + `manifest.json` (organizer, plain logo), `logo-score*.png` + `manifest-score.json` (cart links: **JB Golf**, green SCORE band), `logo-live*.png` + `manifest-live.json` (follow-along links: **JB Live**, light with an orange LIVE band). The head script in `index.html` picks one from the link.
- `firebase/firestore.rules` (pasted into the Firebase console by hand; `ORGANIZER_EMAIL` placeholder) and `rules.test.mjs`.
- `cloudflare/alerts-worker.js` — deployed by hand in Cloudflare.
- `tests/` — Playwright tests, `stub.js` (fake Firestore), `run-all.sh`. `tests/shots/` holds screenshots (not committed).

## Commands
- **Build:** none. **Run locally:** `python3 -m http.server 8000` in the repo, open `http://localhost:8000/?beta=0` (talks to the real Firebase; prefer the tests).
- **All tests:** `bash tests/run-all.sh` → prints `FAILS:` followed by failing test names (empty = all pass). ~5 minutes.
- **One test:** `node tests/<name>.js`. Many accept another build to compare: `node tests/<name>.js /path/to/old-index.html`.
- **Compare with what's live:** `git show origin/main:index.html > /tmp/old.html`, then run a test against it to prove the test fails before your change.
- **Fit checks (not in run-all):** `node tests/fit.js`, `fit2.js`, `fit3.js` — the scoring screen must fit iPhone SE / 14 / Pro Max without scrolling. Run after any change to scoring or the keypad.
- **Simulated rounds:** `node tests/sim.js <first> <count>`.
- Tests expect Playwright at `/opt/node22/lib/node_modules/playwright` and Chromium at `/opt/pw-browsers/chromium`.

## Working with John
- He is not a developer. Plain words, no jargon, short answers. Show a screenshot of every visible change (render it in a test, look at it yourself first).
- Flow: change → tests → commit → push to the working branch → open a PR on `jfb315-dotcom/golf` → **stop and wait for him to say "merge"**. Then merge with the PR's head SHA and reset the working branch to `origin/main` (force-push). Never merge on your own. If he says "do X then merge", that is permission for that one PR.
- **Bump the version with every change to the app:** `APP_VERSION` in `index.html` and `version.txt` must match (format `YYYY-MM-DD.N`; `tests/version.js` fails if `index.html` changed and the version didn't). The app fetches `version.txt` when it opens or comes back to the front: on Home it reloads itself, mid-round it shows "🔄 A newer version is ready · Tap to update". The version shows at the bottom of Home.
- After merging, tell him the new version number and that the app updates itself the next time he opens it. If something "still isn't fixed", **ask what version the bottom of Home shows before changing any code**: twice a stale copy on his phone was mistaken for a bug.
- **Always update How it works** (`#step-help`) and this file in the same change when anything changes how the app is used or what something is called.
- When he asks "does it do X?", check the code or run it before answering. He often turns out to be describing a real bug.
- When he asks for a "rendering", build it in the test copy and send screenshots; don't change the real app until he approves.

## Code rules
- One file. No new dependencies, no modules, no build step, no `localStorage` keys without the `jbGolf…`/`jb…` naming.
- State is a few globals: `roundData`, `scoresDb[groupId][playerId][hole]`, `matchPresses`, `savedPlayers`, `roundHistory`, `signup`, `lockedTeamId` (null = organizer, otherwise the cart), `currentTeamFilter`, `liveRoundInCloud`, `showingFinalResults`.
- Screens switch with `showScreen(id)` / `switchScreen(hide, show)`. HTML is built as template strings and set with `innerHTML`; re-render by calling the screen's render function (`renderScoreEntry()`, `viewDashboard()`, `renderArchivedRound()`, `renderHome()`).
- **Firestore:** docs are `tournaments/<name>`; always go through `docName('<name>')` for round-related docs so the test copy stays separate. Change one field with `ref.update(new firebase.firestore.FieldPath('roundData', 'x'), value)` and wrap in `trackCloudWrite(...)`; never rewrite the whole round doc from a cart. Firestore rejects `undefined` and lists inside lists. A cart may only change the keys allowed in `firestore.rules`; a new cart-written field needs a rules change John must paste in.
- Scores are saved with `saveScoresToCloud([[g, p], …], hole)`; it also feeds Undo, alerts and the score-change log.
- **All money maths goes through the existing functions**, which take `(rData, sDb)` so they work for live rounds and Past rounds alike: `calculatePayouts`, `calculateOurMatch`, `calculateSideBet`, `roundSettleUp`, `getPlayerNetScore`, `playableFormats`, `getHoleSequenceFor`. Never recompute money in a render function. Match money is in dollars; `roundHistory` stores cents.
- Round types: `hasTournamentMoney(rd)` (team bets/skins) and `isOurMatchOnly(rd)` (Our Match with no purse). Branch on these, not on player counts.
- Whose view: `ourMatchForViewer(rd, presses)` / `omViewerFlipped(rd)` flip the pairs for a player's link (`me=<name>` or old `om=2`); a button on a flipped page must pass through `realOurMatchSide()`.
- Link parameters: `cart`, `r` (round id), `me` (player's full name, lower case), `spectator=true`, `round` (a finished round), `om`, `signup`, `beta`. Build links with `shareUrl(page, query)`. Open Messages with `openSms(url)`.
- Collapsible sections use `fold(id, title, body, open)`; reuse it rather than writing `<details>` by hand. A row of buttons that each open a view (John prefers these to dropdowns on Standings): `viewTabsHTML(id, [[key, label, body], …])`.
- Comments say *why*, in plain words, one line. Match the surrounding style (long single-line CSS rules, `let`, arrow functions).
- Adding a file the app loads: add it to `APP_FILES` in `sw.js` and bump `CACHE`. Changing a `card-*.png`: add `?v=N` to its `og:image` so Messages refetches it.
- **Money** (`step-money`, `renderMoney`): opens on this calendar year (`moneyRange 'year'`, by `roundYear` from the round's date, so it resets itself on Jan 1); a button for last year if it had rounds (`y2026`; older years are in All time), **Since settle-up** (`ledger.settledAt`, the Settle up button shows only there) and **All time**. **📤 Share these totals · picture** (`#money-share`, `drawMoneyCard`) sits above the list and draws the list shown as one picture in the scorecard sheet (`#card-modal`, same Send / Save to Photos as the scorecard), because the page is too long for one screenshot. `tests/money-year.js`.
- Saved-player lists share one order, `playerOrder()` from `playerSort` (Played = most rounds, default; A–Z; Index, best first; Recent), remembered in `localStorage.jbGolfPlayerSort`: Players, **+ Add from saved players** (the roster picker, which has the same `[data-sortbar]` buttons) and Who's playing (after the ones who said In). Players rows show rounds played. Our Match roster has one tee time (Team 1's); both carts get it.
- **Renaming a player** (`savePlayerEditor` → `renameInPastRounds`) moves his `roundHistory` lines (money, stats; also first-name-only keys that `canonicalKey` matched to him) to the new key with the new name, and rewrites the name in every archived round's `roundData.groups` (this phone's copy and each `archive_<id>` doc), plus `g.captain` and a `nick` that was just the old first name (scorecards show `p.nick` first; Dec 23 John still saw "Daymon"). `tests/rename.js`.
- **Short names** go through `firstName(name, rd)`: first name, plus last initial when another real player in that round has the same first name (`John S.` / `John B.`; finds the round from `activeViewRoundData` then `roundData` when no `rd`; alerts pass `roundData`). The scoring screen's `scoringName` does the same, nickname first. Never `name.split(' ')[0]` for a player in a round. `tests/same-first.js`.
- Past rounds: the list shows the 4 newest rounds (John's pick), then **See all N rounds** (`#past-more`, `pastAll`, reset each time it's opened from Home, kept while looking at a round). It has a sticky `‹ Home` (`#past-home-top`); a round's `‹ Past rounds` is sticky (`#archived-top`) and `backToPastRounds()` restores the list's scroll (`pastListScroll`). Both bars are solid from the very top with 14px above the link, because on an iPhone the top of the screen is a grey status-bar blur and a link stuck at `top: 0` sat under it. The list's box has 22px above it so the logo doesn't sit on its gold edge.
- Courses: built-in cards are `courseDatabase` (pars) and `builtInTees`, checked against the club's printed card. Courses added or changed on the phone are `localStorage.customCourses` (phone only); an entry with a built-in key replaces that card until **↺ Use the original card**. Add / change / delete live in Courses & tees (`startCourseEdit`, `deleteCourse`). Tee changes are shared through `course_tees`.
- Never add `start_url` to a manifest: each Home Screen icon must keep the link it was saved from.

## Design rules
- **Colours come from theme variables only:** `--bg-dark` (page), `--bg-card`, `--text-main`, `--text-muted`, `--accent-gold` (the one accent), `--on-accent` (text on the accent), `--fill-soft` / `--fill` / `--fill-strong` (panels), `--line` (dividers), `--good`, `--bad`, `--border-color`, `--band-*`, `--head-bg`. Seven themes in `appThemes` (five dark, two light); Clubhouse's page is a deeper cream (`#e9e5da`) with near-white squares and firmer lines because John found it "too white, no definition"; a hard-coded colour will break on the light ones. For a tint use `color-mix(in srgb, var(--accent-gold) 16%, transparent)`. Team colours: `teamColor(group)`, never `group.color`.
- **Font:** `'Segoe UI', Tahoma, sans-serif` (system font on iPhone); `ui-monospace` only for bet strings like `+2 +1 E`.
- **Type:** page title `.clean-title` 34px; section labels (`.clean-eyebrow`, `.field-label`, `.dash-section-title`) 13px bold uppercase, letter-spacing .12–.14em, muted; rows 16–17px; notes (`.payout-note`, `.clean-sub`) 13–15px muted. Money: `+$50` / `−$50` via `formatMatchMoney` (real minus sign).
- **Spacing:** page padding 15px; `.screen.clean` max-width 600px (Standings 1000px); new section `margin-top` 24–28px; rows divided by `1px solid var(--line)`; gaps 8/12/14px.
- **Controls:** inputs, steppers, money fields 56px tall, radius 14px, `--fill` background; segmented choices 44px; main action `.bar-primary` 56px pill (radius 28) in a sticky `.bottom-bar`; list rows `.list-row` min 52px; cards/tiles radius 16px, `1px solid var(--line)`; modals `.modal-overlay` + `.modal-content`. Anything tappable ≥ 44px tall and must *look* tappable (outline or fill, an arrow if it opens something).
- **Typing boxes ≥ 16px text**, or iPhones zoom the page and stay zoomed (`zoomscan` test).
- Standings pages: the answer first (who's winning, who won what), details behind buttons. **No "who pays who" anywhere** (John: it assumes nobody paid the entry fee and confuses people); Our Match says which pair won and how much per person (`matchSettleLine`). Tournament Standings and Past rounds: purse → leaderboard → team bets won → skins won → Our Match / side bets → three buttons **See all the math · Scorecards · Rules** (`viewTabsHTML`, one open at a time; no scorecards at the top, no rules dropdown). In Our Match charts there is no colour coding; the winning number is `<b class="om-win">`.
- Reuse before inventing: `.format-row` + `.switch`, `.segmented`, `.stepper`, `.money-field`, `.list-row`, `.payout-row`, `.om-head`, `.match-send-row`, `.om-tabs`, `viewTabsHTML()`, `fold()`.
- The scoring screen must never scroll or shift while scores are entered (no `scrollIntoView`, no smooth scrolling there).

## Words to use (John's vocabulary)
- **Big 💰 Match** is what the app calls Our Match everywhere people see it (Dec 2026, John's pick); the Home square says **Big Money Match** on two lines with a **2v2** tag (Dec 10, John's pick "A"): 10 dollar bills falling, the gold $ coin flipping every 3 s and a gold shine sweeping across every 3.5 s (`.home-om .bm-*`, `bm-fall`/`bm-flip`/`bm-shine`; off with reduced motion). The old slow drift was too subtle to see. Code, ids and comments still say Our Match / `om`. Tests match the wording, so a rename means updating them.
- **Pair**, never "side" (side means front/back nine). **Our Match**, **1st ball goes to 2nd ball**, **Nassau**, **press**, **Standings**, **How it works**, **JB Golf** (scoring icon), **JB Live** (follow-along icon; was "JB Watch"), **test copy**.

## Our Match facts
- Home has **＋ New tournament** (wide bar) and **⛳ Our Match** (`startNewRound('tournament' | 'om')`). Our Match = 2 teams of 2, no purse, no side bets, short setup (`.tourn-only` elements hidden via `#om-only:checked`). A tournament can add it: "Our Match within this tournament?".
- Per person: Nassau front/back/overall (low ball; net only if "strokes count on the Nassau"; one press per pair per bet; PRESS asks which hole it starts on, defaulting to the next hole, so a late press can start earlier; **Presses** fold (organizer, live) has **Change hole**, **Undo** and **＋ Add a missed press** (pair, bet, start hole; `ourMatchPressCheck` allows it only if that pair had no press on that bet and was behind on a bet in play after the hole before, else says why); a press is stored as the last hole *before* it starts), 1st ball goes to 2nd ball (net; a new bet whenever the newest goes 1 down), team birdies (gross; eagle = 2).
- **The second nine *played* is double**, whichever holes those are.
- An Our Match from Home is **always Team 1 vs Team 2**: `renderOurMatchSides()` clears the remembered pair picks (`OM_SEATS` in `tempRosterCache`) when `#om-only` is on, so an earlier tournament's Our Match can't leak in.
- John keeps all four scores. The others get **their own link** (`match.html?spectator=true&me=<name>`), one text each from the scoring screen's **📣 Send the match** square (it opens the list of four players directly; there is no Share & message menu in an Our Match round); it always shows the match from that player's pair. Texts are three lines.
- The hole strip keeps the current hole **dead center** (half a screen of padding at each end, so hole 1 has nothing to its left); Synced sits tight under it; Undo comes before Clear (John's order). `tests/score-still.js`.
- Scoring screen header: with the hole strip (`renderAdminHoleStrip`, Our Match only, plus the test copy) `#step-3.strip-nav` hides the ‹ › arrows and the big hole number; the label reads `Our Match · Hole 13 · Par 3` and the current hole's circle is bigger. Tournament scoring keeps the arrows (no strip there).
- Scoring screen (`updateOurMatchAlert`): the red `#om-press-alert` shows **only** when a press is available (John reads red as "press now"); a separate plain `#om-live-line` box lists every Nassau bet still in play for the first pair (`Back +1 │ Overall −1 · press 5 +1`, each bet group `white-space: nowrap`). `om-liveline` checks both and that the keypad still fits.
- Finished match: **🃏 Scorecard · view or send** (`#om-card-btn`, shown when `m.finished`) opens a course-style card drawn on a canvas (`scorecardData` → `drawScorecard`, 844 px wide ×2): par row, every player with birdie circles / bogey boxes, a 1st/2nd strip (each nine's bets as they finished, `+2 +1 E`, its money and who won), the Nassau bets in play order plus Overall with every press (even ones say Even) and `J&J won` per box, other bets, and the total big at the bottom right. A round started on 10 gets a gold "▶ Started on 10" tag and a gold hole-10 header. **Send** shares it as a JPEG (quality .85, made when the card opens, `makeCardFile` → `cardFile`) with no title or text (`navigator.share({ files })`), else says press and hold: a big PNG made after the tap showed in Messages but failed to send on John's iPhone (Dec 21). **Save to Photos** (`#card-save`) opens the same sheet, where Save Image is; the hint says to send from Photos if a text won't go through. From `omCardSource`, set by `generateOurMatchHTML`, so links get their own pair's view. Kept visible on follow-along pages.
- **No alerts in an Our Match round**, for anyone. Our Match inside a tournament still alerts.
- Standings: **"If it ended now"** box (`m.nowMoney`: every Nassau bet, presses included, paid to whoever is ahead; equals `totalMoney` once finished; alerts, results and season money keep using `totalMoney`) → money table (same counting) → PRESS buttons (if a pair can press) → **1st ball → 2nd / Nassau / Scorecards** buttons (Nassau opens with one box of every bet: the two nines in play order, each headed with its holes (`Back 9 · holes 10–18` first when starting on 10), then Overall; main and each press with who pressed and from which hole, `+1`/`AS` from the first pair's side, then hole-by-hole tables with tags like `JM 2` and the Overall bets in both nines; no + / − numbers in the chart) (one view open at a time; the nine being played first, play order once over; "↑ Pick another view" at the end) → **Presses** fold with Change hole, Undo and Add a missed press (organizer only). The Nassau box ends with a bet count for the first pair (ahead on / behind on / all square on) and "Down 1 bet · −$50"; no "if it ended now / already final" lines there. No rules dropdown.

## Home Screen icons (iPhone)
- A texted link opens in Safari, never in an icon. An icon remembers the link it was saved from.
- Cart links are per person (`cart.html?cart=2&r=<round>&me=<name>`): the saved **JB Golf** icon finds his cart by name every later round, and only asks "Which cart are you in today?" if he isn't in one (or the icon predates names).
- **The picture in a text must match the icon it saves as:** `card-cart.png` shows the SCORE icon, `card-match.png` the LIVE icon. Change one, change the other.
- Spectator, Our Match and results links save as **JB Live** automatically (old "JB Watch" icons keep working). Once saved, opening it shows whatever round is on. Save from a *live* link, not a results link.

## Test copy
`?beta=1` (sticky; `?beta=0` or **Leave** exits). `BETA` prefixes localStorage keys and uses `beta_` Firestore docs, turns alerts off, adds `html.revamp`, and has its own layouts (4-step setup, Standings tabs, Home with a tab bar). John prefers the original look; new ideas go here first, gated by `BETA`, and move to the real app only when he says so.

## Mistakes a weaker model makes here
1. **Merging, or changing the real app, without being asked.** Wait for "merge"; try layout ideas in the test copy.
2. **Answering from memory.** Reproduce it in a test on the live build first; John's "it looks different" has been a real bug nearly every time.
3. **Testing only one view.** The organizer's CART tab, a real cart phone (`?cart=1&r=<id>`), a spectator link and a `me=` link are four different paths. Check the ones your change touches, and Past rounds if it touches Standings.
4. **Trusting Chromium to behave like an iPhone.** It won't zoom on small inputs, keeps no status-bar blur, and resets scroll differently. Assert positions and font sizes in the test instead (`zoomscan`, `noscroll`, `listjump`, `logo`).
5. **Setting scores in a test without saving them.** `scoresDb[..] = x` alone is wiped by the next cloud update; call `saveScoresToCloud`. Same for `matchPresses` (`activeTournamentRef.update`).
6. **Tests that can't fail.** End every test with `process.exit(fails ? 1 : 0)`, select buttons by id/`onclick` rather than wording, and run the new test against `origin/main` to see it fail.
7. **Doubling the back nine by hole number**, or assuming the round starts on 1. Use `getHoleSequenceFor(rd)` and play order.
8. **Showing a player the match from John's pair.** Anything a link shows (top box, table, scorecards order, buttons) must respect `omViewerFlipped`.
9. **Hard-coded colours or `group.color`**, which vanish on the light themes.
10. **Moving the page during scoring**, or adding a row that pushes the keypad off small phones. Run the fit checks.
11. **String edits that silently miss.** `index.html` has trailing spaces and near-duplicate lines; when scripting an edit, assert the target occurs exactly once.
12. **Forgetting the other copies of a feature:** the test copy's second `<script>`, Past rounds (`renderArchivedRound`), shared text (`TEXT SHARE`), How it works, and this file.
13. **Sending alerts where they don't belong** (Our Match, the test copy) or adding a share option that sends one.
14. **Offering 3-Ball to 2-player teams** or other impossible games; use `playableFormats`.
15. **Saying "fixed" when John can't see it.** GitHub Pages lets a phone keep the old page for 10 minutes and the Home Screen app keeps it in memory; check the deploy succeeded and his version number before assuming the code is wrong, and never promise "a minute or two".
16. **Writing "side", "PR", "commit", "cache" to John.** Say pair, update, saved, "close the app and reopen it".

## Before saying a task is done
- [ ] Reproduced the problem (or the "before") on `origin/main`'s build.
- [ ] Added or updated a test in `tests/`, listed it in `run-all.sh`, and it fails on the old build.
- [ ] `bash tests/run-all.sh` prints `FAILS:` with nothing after it; fit checks pass if scoring changed.
- [ ] Looked at the screenshots yourself: phone width 375–430, at least one light theme if colours changed, nothing overlapping or cut off.
- [ ] Checked each affected view: organizer, cart, spectator/`me=` link, Past rounds, test copy.
- [ ] Our Match checked both starting on 1 and on 10 if money or order changed.
- [ ] How it works and this file updated if behaviour or names changed.
- [ ] `APP_VERSION` and `version.txt` bumped together.
- [ ] `sw.js` cache bumped if a file was added; `?v=` bumped if a card picture changed.
- [ ] Committed, pushed, PR opened; John told in plain words what changed, shown a screenshot, and asked to say **merge**.

## Back burner (John's list)
- **Rename to "Press Golf"** (John likes it, not ready yet). Chosen logo: sketch 1, an orange PRESS button on dark green with GOLF under it; banners SCORE (or TOURNAMENT) for the scoring icon and LIVE for the follow-along icon ("Press Live"). Sketches and the scripts that drew them are in `ideas/press-golf/`. Don't rename anything until he says go; the web address would stay the same.
- **Cart codes, like Golf Genius's foursome GGID:** a new 4-digit code per cart each tournament, shown on the cart links screen and in the texts; opening JB Golf without a link asks for it. For new players whose phone isn't in the app. Optional watch-only code.
- Two or more rounds at once / separate groups for other organizers · Venmo / Cash App · Season leaderboard · Turning the test copy's redesign on for everyone
