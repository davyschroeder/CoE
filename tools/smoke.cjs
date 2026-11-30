/**
 * Browser smoke test: plays the built game in Chromium and checks the things that broke in earlier updates.
 * Run after `npm run build`:  node tools/smoke.cjs   (needs the `playwright` package and its Chromium)
 * GitHub Actions runs it on every push (.github/workflows/ci.yml); screenshots go to smoke-shots/.
 */
const { chromium, devices } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const PORT = 4179;
const BASE = `http://127.0.0.1:${PORT}/`;
const SHOTS = path.join(__dirname, '..', 'smoke-shots');
fs.mkdirSync(SHOTS, { recursive: true });

const failures = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };

function startServer() {
  const vite = path.join(__dirname, '..', 'node_modules', 'vite', 'bin', 'vite.js');
  const srv = spawn(process.execPath, [vite, 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore' });
  return srv;
}
async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(BASE); if (r.ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('preview server did not start');
}

function watch(page, label) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(`${label}: page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${label}: console error: ${m.text()}`); });
  page.on('requestfailed', (r) => errors.push(`${label}: request failed: ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${label}: HTTP ${r.status()}: ${r.url()}`); });
  return errors;
}

/** True when the element is fully inside the viewport (the Next button once fell off-screen). */
const inView = (page, sel) => page.$eval(sel, (el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && r.width > 0; }).catch(() => false);

async function createCharacter(page, label, tap = false) {
  const click = (sel) => (tap ? page.tap(sel) : page.click(sel));
  await click('text=New Game');
  await page.fill('input.text', 'Smoke');
  let nextOk = true;
  for (let i = 0; i < 5; i++) { nextOk = nextOk && await inView(page, '#cr-next'); await click('#cr-next'); }
  for (let i = 0; i < 2; i++) { const g = await page.$$('.creation-body .pick-grid.small'); const cs = await g[0].$$('.pick-card'); await cs[i].click(); }
  nextOk = nextOk && await inView(page, '#cr-next'); await click('#cr-next');
  nextOk = nextOk && await inView(page, '#cr-next'); await click('#cr-next');
  for (const n of ['Brakka Stonevein', 'Ilyra Voss', 'Vaelis Thorne']) await page.click(`.pick-card:has-text("${n}")`);
  for (let i = 0; i < 3; i++) { nextOk = nextOk && await inView(page, '#cr-next'); await click('#cr-next'); }
  check(nextOk, `${label}: character creation — Next is on screen at every step`);
}

async function desktop(browser, width, height) {
  const label = `${width}x${height}`;
  const ctx = await browser.newContext({ viewport: { width, height } });
  // Normal CPU speed so walking and combat animations run (where a hang would show).
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('coe.settings')) localStorage.setItem('coe.settings', JSON.stringify({ cpuSpeed: 'fast' })); } catch {} });
  const page = await ctx.newPage();
  const errors = watch(page, label);
  await page.goto(BASE); await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(SHOTS, `${label}-1-menu.png`) });
  await createCharacter(page, label);
  await page.waitForTimeout(1500);
  check(!!(await page.$('.dialogue')), `${label}: the opening dialogue appears`);
  await page.screenshot({ path: path.join(SHOTS, `${label}-2-intro.png`) });
  for (let i = 0; i < 3; i++) { const o = await page.$('.d-opt'); if (o) { await o.click(); await page.waitForTimeout(250); } }
  await page.waitForTimeout(500);
  // HUD intact (a theme once collapsed it): action bar on screen, one card per party member.
  check(await inView(page, '.hud-bottom'), `${label}: exploration action bar is on screen`);
  const cards = await page.$$eval('.hud-party .pcard', (els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.bottom <= innerHeight; }).length).catch(() => 0);
  check(cards === 4, `${label}: four party cards are visible (found ${cards})`);
  const rows = await page.$$eval('.hud-bottom button', (bs) => new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))).size).catch(() => 0);
  check(rows === 1, `${label}: action bar fits on one row (rows: ${rows})`);
  const portraits = await page.$$eval('.hud-party .pcard svg image', (els) => els.length).catch(() => 0);
  check(portraits >= 3, `${label}: companions show painted portraits (${portraits})`);
  await page.screenshot({ path: path.join(SHOTS, `${label}-3-explore.png`) });
  // World map opens and closes.
  await page.keyboard.press('m'); await page.waitForTimeout(500);
  check(!!(await page.$('.wmap')), `${label}: world map opens with M`);
  await page.screenshot({ path: path.join(SHOTS, `${label}-4-worldmap.png`) });
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // A whole fight, ending the player's turns so companions and enemies act; it must reach the end.
  const savedAt = () => page.evaluate(() => { try { return JSON.parse(localStorage.getItem('coe.save.auto')).meta.savedAt; } catch { return 0; } });
  const beforeFight = await savedAt();
  await page.waitForTimeout(50);
  await page.evaluate(() => { const a = window.aether; a.state.location = { mapId: 'hollowmere', x: 25, y: 20 }; a.startCombat('enc_well'); });
  const t0 = Date.now(); let ended = null, shot = false;
  while (Date.now() - t0 < 120000) {
    await page.waitForTimeout(250);
    const st = await page.evaluate(() => { const sc = window.aether.screen; return { over: sc?.cb?.over ?? null, modal: !!document.querySelector('#modal-layer .modal'), mine: !!sc?.cb && !sc.cb.over && sc.cb.current().char.kind === 'player' && !sc.running, explore: !!document.querySelector('.hud-bottom') }; });
    if (!shot && Date.now() - t0 > 2500) { await page.screenshot({ path: path.join(SHOTS, `${label}-5-combat.png`) }); shot = true; }
    if (st.over || st.explore) { ended = st.over ?? 'left combat'; break; }
    if (st.mine) await page.keyboard.press('Space');
  }
  check(!!ended, `${label}: a fight runs to its end without hanging (${ended ?? 'timed out after 120 s'}, ${Math.round((Date.now() - t0) / 1000)} s)`);
  await page.waitForTimeout(1500);
  const afterFight = await savedAt();
  check(afterFight > beforeFight, `${label}: the autosave keeps up — renewed after the fight (${beforeFight ? new Date(beforeFight).toISOString().slice(11, 19) : 'none'} → ${afterFight ? new Date(afterFight).toISOString().slice(11, 19) : 'none'})`);
  // Starting a conversation saves first, so closing the app mid-conversation loses little.
  const beforeTalk = await savedAt();
  await page.waitForTimeout(50);
  await page.evaluate(() => { document.querySelectorAll('#modal-layer .modal-head .icon-btn').forEach((b) => b.click()); window.aether.openDialogue('wenna'); });
  await page.waitForTimeout(400);
  const duringTalk = await savedAt();
  check(duringTalk > beforeTalk, `${label}: starting a conversation saves first`);
  // Continue on the main menu after a reload (autosave).
  await page.goto(BASE); await page.waitForTimeout(1000);
  const cont = await page.$eval('.menu-btn:nth-child(2)', (b) => !b.disabled).catch(() => false);
  check(cont, `${label}: Continue is available after a reload`);
  if (cont) { await page.click('.menu-btn:nth-child(2)'); await page.waitForTimeout(800); check(!!(await page.$('.hud-bottom')), `${label}: Continue loads the game`); }
  check(errors.length === 0, `${label}: no errors in the console or network${errors.length ? '\n      ' + errors.slice(0, 8).join('\n      ') : ''}`);
  await ctx.close();
}

async function phone(browser) {
  const label = 'phone';
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const errors = watch(page, label);
  await page.goto(BASE); await page.waitForTimeout(800);
  await createCharacter(page, label, true);
  await page.waitForTimeout(1200);
  const opt = await page.$('.d-opt');
  if (opt) { await opt.tap(); await page.waitForTimeout(300); }
  const tip = await page.$eval('#tooltip', (t) => getComputedStyle(t).display !== 'none').catch(() => false);
  check(!tip, `${label}: a tap leaves no tooltip on screen`);
  await page.screenshot({ path: path.join(SHOTS, `${label}-1-dialogue.png`) });
  check(errors.length === 0, `${label}: no errors in the console or network${errors.length ? '\n      ' + errors.slice(0, 8).join('\n      ') : ''}`);
  await ctx.close();
}

/** When the browser refuses to store saves, the player is told instead of losing progress silently. */
async function blockedStorage(browser) {
  const label = 'storage blocked';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (String(k).startsWith('coe.save.')) throw new DOMException('full', 'QuotaExceededError'); return set.call(this, k, v); };
  });
  const page = await ctx.newPage();
  await page.goto(BASE); await page.waitForTimeout(800);
  await createCharacter(page, label);
  await page.waitForTimeout(800);
  const toastText = await page.$$eval('#toast-layer *', (els) => els.map((e) => e.textContent).join(' ')).catch(() => '');
  check(/could not be saved/i.test(toastText), `${label}: the player is told that saving failed`);
  await page.screenshot({ path: path.join(SHOTS, 'storage-blocked.png') });
  await ctx.close();
}

(async () => {
  const srv = startServer();
  try {
    await waitForServer();
    const browser = await chromium.launch();
    await desktop(browser, 1600, 900);
    await desktop(browser, 1280, 720);
    await phone(browser);
    await blockedStorage(browser);
    await browser.close();
  } catch (e) {
    failures.push(`smoke test crashed: ${e.message}`);
    console.log(`FAIL smoke test crashed: ${e.stack}`);
  } finally {
    srv.kill();
  }
  console.log(failures.length ? `\n${failures.length} check(s) failed` : '\nAll smoke checks passed');
  process.exit(failures.length ? 1 : 0);
})();
