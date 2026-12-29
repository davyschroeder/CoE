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

/**
 * Observe the real screen's RAF render, without calling animation helpers or advancing its clock.
 * Replay only the chosen actor's image draws onto a transparent canvas with a fixed foot origin.
 * Floor, camera motion, world position, shadows, selection marks and spell lights cannot make this
 * comparison pass. Samples are also grouped by actor and facing, so merely changing view is excluded.
 * This is a smoke-only wrapper; it restores every intercepted method and adds no production hook.
 */
async function installMotionProbe(page, mode) {
  await page.evaluate((mode) => {
    window.__motionProbe?.dispose();
    const screen = window.aether.screen, ctx = screen.ctx, originalDraw = screen.draw;
    const size = 192, footX = 96, footY = 160, tileWidth = 96;
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
    const copy = canvas.getContext('2d', { willReadFrequently: true });
    const originals = new Map(), groups = [], ambiguousSamples = [];
    let depth = 0, activeDepth = -1, images = 0, candidate = null, inFrame = false;
    let frameTime = 0, lastSample = -Infinity, frameCount = 0, activeFrames = 0, movingFrames = 0;
    let currentGroup = null, serial = 0, target = undefined, captureMeta = null;
    let imageCandidates = 0, ambiguousFrames = 0;
    const metadata = () => {
      if (mode === 'walk' || mode === 'idle') {
        const player = window.aether.state.party.find((c) => c.kind === 'player'), id = player?.id;
        const d = screen.actors?.get(id);
        if (mode === 'idle') return d && !d.moving && player.hp > 0 && !screen.path?.length ? {
          id, kind: 'idle', x: d.x, y: d.y, facing: d.facing, idleTime: frameTime,
          mediaReducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
        } : null;
        return d?.moving ? { id, kind: 'walk', x: d.x, y: d.y, facing: d.facing, distance: d.stride,
          mediaReducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches } : null;
      }
      for (const actor of screen.cb?.combatants ?? []) {
        const clip = screen.animations.activeClipFor(actor.id), d = screen.disp.get(actor.id);
        if (d && clip && ['attack', 'cast'].includes(clip.kind)) return {
          id: actor.id, kind: clip.kind, x: d.x, y: d.y, facing: d.facing, progress: clip.progress,
        };
      }
      return null;
    };
    const beginImage = (meta, tw) => {
      // Reset also clears any path/clip left by the previous candidate at these same feet.
      canvas.width = size;
      copy.setTransform(tileWidth / tw, 0, 0, tileWidth / tw, footX, footY);
      copy.save(); images = 0; activeDepth = depth;
      captureMeta = meta;
    };
    const finishImage = () => {
      copy.restore();
      if (images) {
        imageCandidates++;
        if (imageCandidates === 1) candidate = { meta: captureMeta, pixels: copy.getImageData(0, 0, size, size) };
      }
      // A later light/marker without image draws must not erase the chosen body.
      activeDepth = -1;
    };
    const mirror = new Set(['translate', 'rotate', 'scale', 'transform', 'setTransform', 'resetTransform',
      'beginPath', 'closePath', 'moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo', 'arc', 'arcTo', 'ellipse', 'rect', 'roundRect', 'clip']);
    for (const method of ['save', 'restore', 'drawImage', ...mirror]) {
      const original = ctx[method]; if (typeof original !== 'function') continue;
      originals.set(method, original);
      ctx[method] = function (...args) {
        if (inFrame) {
          if (method === 'save') { if (activeDepth >= 0) copy.save(); depth++; }
          else if (method === 'restore') {
            if (activeDepth === depth) finishImage();
            else if (activeDepth >= 0) copy.restore();
            depth--;
          } else if (method === 'translate' && activeDepth < 0) {
            // Read once, after draw() has advanced exploration actors and laid out the camera.
            if (target === undefined) {
              const meta = metadata(), v = typeof screen.view === 'function' ? screen.view() : screen.view;
              target = meta && v ? { meta, tw: v.tileWidth,
                x: v.originX + (meta.x - meta.y) * v.tileWidth / 2,
                y: v.originY + (meta.x + meta.y) * v.tileWidth / 4 } : null;
            }
            const transform = ctx.getTransform();
            if (target && Math.abs(transform.e) < .001 && Math.abs(transform.f) < .001 &&
                Math.abs(transform.b) < .001 && Math.abs(transform.c) < .001) {
              // Elevated tiles shift feet up by .065 tile; the measured foot origin removes that too.
              if (Math.abs(args[0] - target.x) < .01 && Math.abs(args[1] - target.y) < target.tw * .08) beginImage(target.meta, target.tw);
            }
          } else if (activeDepth >= 0) {
            if (method === 'drawImage') {
              copy.globalAlpha = ctx.globalAlpha;
              copy.globalCompositeOperation = ctx.globalCompositeOperation;
              copy.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
              copy.imageSmoothingQuality = ctx.imageSmoothingQuality;
              copy.drawImage(...args); images++;
            } else if (mirror.has(method)) copy[method](...args);
          }
        }
        return original.apply(this, args);
      };
    }
    screen.draw = function (time) {
      frameCount++;
      const actors = screen.cb?.combatants ?? [];
      if (actors.some((c) => screen.animations.activeClipFor(c.id))) activeFrames++;
      if ([...(screen.disp?.values() ?? [])].some((d) => d.moving || d.queue?.length)) movingFrames++;
      frameTime = time; candidate = null; depth = 0; target = undefined; imageCandidates = 0;
      // Idle needs a longer observation window, not a higher sampling rate.
      // Walking/actions retain forty sampled frames/second and twelve sequences.
      inFrame = mode !== 'instant' && time - lastSample >= (mode === 'idle' ? 100 : 25)
        && (mode === 'walk' || mode === 'idle' || groups.length < 12);
      if (inFrame) lastSample = time;
      try { return originalDraw.call(this, time); }
      finally {
        inFrame = false; activeDepth = -1;
        // Followers can briefly share the leader's exact feet after a reversal.
        // Reject ambiguous captures instead of comparing two different painted actors.
        if (imageCandidates > 1) {
          ambiguousFrames++;
          if (ambiguousSamples.length < 8) ambiguousSamples.push({ ...target?.meta, time, imageCandidates });
        }
        if (imageCandidates === 1 && candidate?.pixels) {
          const m = candidate.meta, key = `${m.id}:${m.kind}:${Math.round((m.facing ?? 0) * 1000)}`
            + (m.kind === 'idle' ? `:${m.x.toFixed(3)}:${m.y.toFixed(3)}` : '');
          if (!currentGroup || currentGroup.key !== key ||
              (m.progress != null && m.progress < currentGroup.lastProgress - .01)) {
            currentGroup = { key, sequence: ++serial, kind: m.kind, samples: [], buckets: new Set(), lastProgress: -1 };
            groups.push(currentGroup);
          }
          currentGroup.lastProgress = m.progress ?? -1;
          const bucket = m.kind === 'idle' ? Math.floor(m.idleTime / 250)
            : m.kind === 'walk' ? Math.floor((m.distance % 2) * 8) : Math.floor(m.progress * 8);
          if (!currentGroup.buckets.has(bucket)) {
            currentGroup.buckets.add(bucket);
            currentGroup.samples.push({ ...m, time: frameTime, pixels: candidate.pixels });
          }
        }
      }
    };
    const compare = (a, b) => {
      let changed = 0, opaque = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (Math.max(a[i + 3], b[i + 3]) < 32) continue;
        opaque++;
        // Premultiplied colour avoids counting invisible RGB at an antialiased silhouette edge.
        const aa = a[i + 3] / 255, ba = b[i + 3] / 255;
        if (Math.max(Math.abs(a[i] * aa - b[i] * ba), Math.abs(a[i + 1] * aa - b[i + 1] * ba),
          Math.abs(a[i + 2] * aa - b[i + 2] * ba), Math.abs(a[i + 3] - b[i + 3])) >= 24) changed++;
      }
      return { changed, opaque, ratio: opaque ? changed / opaque : 0 };
    };
    window.__motionProbe = {
      dispose() {
        if (screen.draw !== originalDraw) screen.draw = originalDraw;
        for (const [name, fn] of originals) ctx[name] = fn;
      },
      report() {
        let best = null;
        const measured = groups.map((g) => {
          let delta = { changed: 0, opaque: 0, ratio: 0 };
          let worstPair = null;
          for (let i = 0; i < g.samples.length; i++) for (let j = i + 1; j < g.samples.length; j++) {
            if (g.kind !== 'walk' && g.kind !== 'idle' && !(g.samples[i].progress >= .02 && g.samples[i].progress <= .28 &&
                g.samples[j].progress >= .4 && g.samples[j].progress <= .65)) continue;
            const d = compare(g.samples[i].pixels.data, g.samples[j].pixels.data);
            if (!worstPair || d.changed > delta.changed) { delta = d; worstPair = [i, j]; }
          }
          const phases = g.samples.map((s) => g.kind === 'idle' ? s.idleTime : s.progress ?? s.distance);
          const span = phases.length ? Math.max(...phases) - Math.min(...phases) : 0;
          const windup = g.samples.some((s) => s.progress >= .02 && s.progress <= .28);
          const impact = g.samples.some((s) => s.progress >= .4 && s.progress <= .65);
          const qualified = g.kind === 'idle' ? g.samples.length >= 5 && span >= 1500
            : g.samples.length >= 3 && span >= (g.kind === 'walk' ? .5 : .3) &&
              (g.kind === 'walk' || (windup && impact));
          const row = { kind: g.kind, sequence: g.sequence, qualified, span, windup, impact, ...delta, worstPair,
            samples: g.samples.map(({ pixels, ...s }) => s) };
          if (qualified && (!best || delta.changed > best.row.changed)) best = { row, group: g };
          return row;
        });
        const chosen = best?.group ?? groups[0];
        const frames = chosen?.samples ?? [];
        const compared = best?.row.worstPair ?? [];
        const indices = new Set(compared);
        for (const fraction of [0, 1, .2, .4, .6, .8]) {
          if (indices.size < 6 && frames.length) indices.add(Math.round(fraction * (frames.length - 1)));
        }
        // Always show the worst-difference pair, even when it was one intermediate outlier.
        const picks = [...indices].sort((a, b) => a - b).map((index) => ({ frame: frames[index], compared: compared.includes(index) }));
        let png = null;
        if (picks.length) {
          const strip = document.createElement('canvas'); strip.width = size * picks.length; strip.height = size + 26;
          const sc = strip.getContext('2d'); sc.fillStyle = '#18212c'; sc.fillRect(0, 0, strip.width, strip.height);
          picks.forEach(({ frame: s, compared }, i) => {
            copy.putImageData(s.pixels, 0, 0); sc.drawImage(canvas, i * size, 0);
            sc.fillStyle = '#eeeeee'; sc.font = '12px sans-serif';
            const phase = s.kind === 'idle' ? `${((s.idleTime - frames[0].idleTime) / 1000).toFixed(2)}s`
              : (s.progress ?? s.distance).toFixed(2);
            sc.fillText(`${s.kind} ${phase}${compared ? ' *' : ''}`, i * size + 10, size + 17);
          });
          png = strip.toDataURL('image/png').split(',')[1];
        }
        return { mode, frameCount, activeFrames, movingFrames, ambiguousFrames, ambiguousSamples,
          mediaReducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          queueBusy: !!screen.animations?.busy,
          walkQueuePending: [...(screen.disp?.values() ?? [])].some((d) => d.queue?.length),
          best: best?.row ?? null, groups: measured, png };
      },
    };
  }, mode);
}

async function finishMotionProbe(page, name) {
  const report = await page.evaluate(() => {
    const probe = window.__motionProbe;
    try { return probe.report(); } finally { probe.dispose(); delete window.__motionProbe; }
  });
  const { png, ...summary } = report;
  if (png) fs.writeFileSync(path.join(SHOTS, `${name}.png`), Buffer.from(png, 'base64'));
  fs.writeFileSync(path.join(SHOTS, `${name}.json`), JSON.stringify(summary, null, 2));
  return summary;
}

let walkedPixels = 0;
async function walkingSmoke(page, label, reduced) {
  await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await installMotionProbe(page, 'walk');
  const before = await page.evaluate(() => ({ ...window.aether.state.location }));
  // Three actual key presses along the clear south road; no test-driven interpolation or fake poses.
  for (let i = 0; i < 3; i++) { await page.keyboard.press(reduced ? 'z' : 'e'); await page.waitForTimeout(400); }
  await page.waitForTimeout(180);
  const after = await page.evaluate(() => ({ ...window.aether.state.location }));
  const r = await finishMotionProbe(page, `${label}-motion-walk-${reduced ? 'reduced' : 'normal'}`);
  const moved = before.mapId === after.mapId && before.x === after.x && after.y - before.y === (reduced ? 3 : -3);
  check(moved && !!r.best, `${label}: ${reduced ? 'reduced-motion' : 'normal'} walking traverses three tiles and samples one fixed-facing gait`);
  // Reduced motion (as many phones request, e.g. in battery saver) keeps a calmer step: never a frozen figure.
  check(!!r.best && (reduced ? r.best.changed >= 32 && r.best.ratio >= .01 : r.best.changed >= 64 && r.best.ratio >= .03),
    `${label}: ${reduced ? 'reduced motion still shows a calm walking step' : 'walking visibly changes the body at a fixed foot origin'} (${r.best?.changed ?? 0} changed pixels)`);
  if (!reduced) walkedPixels = r.best?.changed ?? 0;
  else check(!!r.best && r.best.changed < walkedPixels, `${label}: the reduced-motion step is calmer than the full one (${r.best?.changed ?? 0} < ${walkedPixels})`);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
}

async function idleSmoke(page, label) {
  const choose = async (animation, speed) => {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const character = page.getByRole('combobox', { name: 'Character animation', exact: true });
    const cpu = page.getByRole('combobox', { name: 'CPU turn speed', exact: true });
    await character.selectOption(animation);
    await cpu.selectOption(speed);
    const selected = { animation: await character.inputValue(), cpuSpeed: await cpu.inputValue() };
    await page.keyboard.press('Escape');
    return selected;
  };
  try {
    for (const variant of [
      { name: 'full', animation: 'full', speed: 'normal', reduced: false, wait: 4500 },
      { name: 'subtle', animation: 'subtle', speed: 'normal', reduced: false, wait: 2300 },
      { name: 'device-reduced', animation: 'device', speed: 'normal', reduced: true, wait: 2300 },
      { name: 'instant', animation: 'full', speed: 'instant', reduced: false, wait: 2300 },
    ]) {
      await page.emulateMedia({ reducedMotion: variant.reduced ? 'reduce' : 'no-preference' });
      const selected = await choose(variant.animation, variant.speed);
      await page.waitForTimeout(180);
      // No keys, movement commands, game writes, helper calls or clock changes:
      // capture the standing player's actual RAF image draws over real elapsed time.
      await installMotionProbe(page, 'idle');
      await page.waitForTimeout(variant.wait);
      const name = `${label}-motion-idle-${variant.name}`;
      const r = await finishMotionProbe(page, name);
      fs.writeFileSync(path.join(SHOTS, `${name}.json`), JSON.stringify({ ...r, requested: variant, selected }, null, 2));
      const observed = selected.animation === variant.animation && selected.cpuSpeed === variant.speed
        && r.mediaReducedMotion === variant.reduced && !!r.best
        && r.best.span >= (variant.name === 'full' ? 4000 : 1500);
      check(observed, `${label}: ${variant.name} idle samples one stationary, fixed-facing body over real time (${Math.round(r.best?.span ?? 0)} ms)`);
      check(observed && (variant.name === 'full' ? r.best.changed >= 32 && r.best.ratio >= .01 : r.best.changed === 0),
        `${label}: ${variant.name === 'full' ? 'standing characters visibly breathe' : `${variant.name} suppresses optional idle only`} (${r.best?.changed ?? 0} changed body pixels)`);
    }
  } finally {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await choose('device', 'normal');
  }
}

async function instantCombatSmoke(page, label, state) {
  // Use the settings UI: changing localStorage alone would leave the running settings cache unchanged.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.locator('.set-row').filter({ hasText: 'CPU turn speed' }).locator('select').selectOption('instant');
  await page.keyboard.press('Escape');
  await page.evaluate((saved) => {
    const a = window.aether; a.begin(saved, false);
    a.state.location = { mapId: 'hollowmere', x: 25, y: 20 }; a.startCombat('enc_well');
  }, state);
  await installMotionProbe(page, 'instant');
  const start = Date.now(); let ended = false;
  while (Date.now() - start < 30000) {
    await page.waitForTimeout(60);
    const s = await page.evaluate(() => {
      const sc = window.aether.screen;
      return { over: !!sc?.cb?.over, mine: !!sc?.cb && !sc.cb.over && sc.cb.current().char.kind === 'player' && !sc.running };
    });
    if (s.over) { ended = true; break; }
    if (s.mine) await page.keyboard.press('Space');
  }
  await page.waitForTimeout(250);
  const r = await finishMotionProbe(page, `${label}-motion-combat-instant`);
  await page.screenshot({ path: path.join(SHOTS, `${label}-motion-combat-instant.png`) });
  check(ended && !r.queueBusy && !r.walkQueuePending, `${label}: Instant combat finishes and leaves no presentation work queued`);
  check(r.frameCount > 1 && r.activeFrames === 0 && r.movingFrames === 0,
    `${label}: Instant renders no in-flight action or walk (${r.frameCount} actual frames)`);
}

async function desktop(browser, width, height) {
  const label = `${width}x${height}`;
  const ctx = await browser.newContext({ viewport: { width, height } });
  // Normal CPU speed so walking and combat animations run (where a hang would show).
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('coe.settings')) localStorage.setItem('coe.settings', JSON.stringify({ cpuSpeed: 'normal' })); } catch {} });
  const page = await ctx.newPage();
  const errors = watch(page, label);
  const voiceDownloads = [];
  page.on('request', (r) => { if (/huggingface\.co|piper_phonemize|ort-wasm/.test(r.url())) voiceDownloads.push(r.url()); });
  await page.goto(BASE); await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(SHOTS, `${label}-1-menu.png`) });
  await createCharacter(page, label);
  await page.waitForTimeout(1500);
  check(!!(await page.$('.dialogue')), `${label}: the opening dialogue appears`);
  check(await page.$eval('.dialogue .voice-bar', (e) => getComputedStyle(e).display !== 'none' && /Voice acting/.test(e.textContent)).catch(() => false), `${label}: the first dialogue offers voice acting`);
  await page.screenshot({ path: path.join(SHOTS, `${label}-2-intro.png`) });
  const noVoices = await page.$('.dialogue .voice-bar button.ghost');
  if (noVoices) { await noVoices.click(); await page.waitForTimeout(200); }
  check(await page.$eval('.dialogue .voice-bar', (e) => getComputedStyle(e).display === 'none').catch(() => true), `${label}: choosing No voices hides the offer`);
  check(voiceDownloads.length === 0, `${label}: nothing is downloaded for the voices until they are chosen${voiceDownloads.length ? ' (' + voiceDownloads[0] + ')' : ''}`);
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
  if (width === 1600) {
    await walkingSmoke(page, label, false); await walkingSmoke(page, label, true);
    await idleSmoke(page, label);
  }
  const beforeFightState = width === 1280 ? await page.evaluate(() => JSON.parse(JSON.stringify(window.aether.state))) : null;
  // A whole fight, ending the player's turns so companions and enemies act; it must reach the end.
  const savedAt = () => page.evaluate(() => { try { return JSON.parse(localStorage.getItem('coe.save.auto')).meta.savedAt; } catch { return 0; } });
  const beforeFight = await savedAt();
  await page.waitForTimeout(50);
  await page.evaluate(() => { const a = window.aether; a.state.location = { mapId: 'hollowmere', x: 25, y: 20 }; a.startCombat('enc_well'); });
  await installMotionProbe(page, 'action');
  const t0 = Date.now(); let ended = null, shot = false;
  while (Date.now() - t0 < 120000) {
    await page.waitForTimeout(250);
    const st = await page.evaluate(() => { const sc = window.aether.screen; return { over: sc?.cb?.over ?? null, modal: !!document.querySelector('#modal-layer .modal'), mine: !!sc?.cb && !sc.cb.over && sc.cb.current().char.kind === 'player' && !sc.running, explore: !!document.querySelector('.hud-bottom') }; });
    if (!shot && Date.now() - t0 > 2500) { await page.screenshot({ path: path.join(SHOTS, `${label}-5-combat.png`) }); shot = true; }
    if (st.over || st.explore) { ended = st.over ?? 'left combat'; break; }
    if (st.mine) await page.keyboard.press('Space');
  }
  check(!!ended, `${label}: a fight runs to its end without hanging (${ended ?? 'timed out after 120 s'}, ${Math.round((Date.now() - t0) / 1000)} s)`);
  // Rules resolve HP/over before their queued movement, attacks and deaths finish.
  // Observe the real result handoff instead of assuming an arbitrary 1.5 seconds is enough.
  const handedOff = !!ended && await page.waitForFunction(() => {
    const sc = window.aether.screen;
    if (!sc?.cb) return true;
    const title = document.querySelector('#modal-layer .modal-head')?.textContent ?? '';
    return !!sc.cb.over && !sc.running && !sc.animations.busy &&
      [...sc.disp.values()].every((d) => !d.queue.length) && /Victory|Beaten/.test(title);
  }, null, { timeout: 15000 }).then(() => true).catch(() => false);
  await page.waitForTimeout(1500);
  const motion = await finishMotionProbe(page, `${label}-motion-combat-normal`);
  check(!!motion.best && motion.best.changed >= 64 && motion.best.ratio >= .03,
    `${label}: an actual attack or cast visibly changes from windup to impact (${motion.best?.changed ?? 0} changed body pixels)`);
  check(handedOff && !motion.queueBusy && !motion.walkQueuePending, `${label}: the final action and fall finish before combat handoff`);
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
  if (cont && beforeFightState) await instantCombatSmoke(page, label, beforeFightState);
  check(errors.length === 0, `${label}: no errors in the console or network${errors.length ? '\n      ' + errors.slice(0, 8).join('\n      ') : ''}`);
  await ctx.close();
}

// A slow connection: the start screen waits for every painted atlas, so the simple stand-in figures
// and tiles are never drawn (Davy saw them flash before the art arrived).
async function slowArt(browser) {
  const label = 'slow art';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors = watch(page, label);
  const pending = new Set();
  await page.route('**/*.webp', async (route) => { if (!/\/art\//.test(route.request().url())) return route.continue(); pending.add(route.request().url()); await new Promise((r) => setTimeout(r, 1500)); await route.continue(); pending.delete(route.request().url()); });
  // Not waiting for the load event: that waits for the art too.
  await page.goto(BASE, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(300);
  check(await page.$eval('.boot', (e) => getComputedStyle(e).display !== 'none').catch(() => false) && !(await page.$('text=New Game')), `${label}: a loading screen shows until the artwork is in`);
  await page.waitForSelector('text=New Game', { timeout: 30000 });
  const total = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /\/art\//.test(e.name)).length);
  await page.waitForTimeout(100);
  check(pending.size === 0 && total >= 20 && !(await page.$('.boot')), `${label}: the menu opens only once all ${total} art files have arrived`);
  check(errors.length === 0, `${label}: no errors in the console or network${errors.length ? '\n      ' + errors.slice(0, 8).join('\n      ') : ''}`);
  await ctx.close();
}

// Level-ups: companions rise by themselves, the player is asked once back in the world.
async function levelUp(browser) {
  const label = 'level up';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('coe.settings', JSON.stringify({ voices: 'off' })); } catch {} });
  const page = await ctx.newPage();
  const errors = watch(page, label);
  await page.goto(BASE); await page.waitForTimeout(500);
  await createCharacter(page, label);
  await page.waitForTimeout(1200);
  for (let i = 0; i < 4; i++) { const o = await page.$('.d-opt'); if (o) { await o.click(); await page.waitForTimeout(250); } }
  await page.waitForTimeout(500);
  await page.evaluate(() => { for (const c of window.aether.state.party) c.xp = 300; });
  await page.waitForTimeout(1600);
  const levels = await page.evaluate(() => window.aether.state.party.map((c) => [c.kind, c.level]));
  check(levels.filter(([k]) => k !== 'player').every(([, l]) => l === 2) && levels.find(([k]) => k === 'player')[1] === 1, `${label}: companions level up by themselves (${JSON.stringify(levels)})`);
  check(await page.$('.modal-head:has-text("Level up!")') !== null, `${label}: the player is asked to level up`);
  await page.click('text=Level up now'); await page.waitForTimeout(400);
  check(await page.$('.btn.levelup') !== null, `${label}: "Level up now" opens the character sheet at the level-up button`);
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
    await slowArt(browser);
    await levelUp(browser);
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
