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
    let imageCandidates = 0, ambiguousFrames = 0, paintedDraws = [];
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
          actorKind: actor.char.kind, companionId: actor.char.companionId ?? null,
        };
      }
      return null;
    };
    const beginImage = (meta, tw) => {
      // Reset also clears any path/clip left by the previous candidate at these same feet.
      canvas.width = size;
      copy.setTransform(tileWidth / tw, 0, 0, tileWidth / tw, footX, footY);
      copy.save(); images = 0; activeDepth = depth;
      captureMeta = meta; paintedDraws = [];
    };
    const finishImage = () => {
      copy.restore();
      if (images) {
        imageCandidates++;
        if (imageCandidates === 1) candidate = { meta: captureMeta, pixels: copy.getImageData(0, 0, size, size), painted: paintedDraws };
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
              // Read only the source actually being sent to the on-screen board context. The
              // blend canvas is reused, so snapshot primitives now rather than retaining it.
              // Ordinary directional/rig images have no such metadata and claim no frames.
              const source = args[0], data = source?.dataset;
              if (data?.coaPaintedBody) paintedDraws.push({
                coaPaintedBody: data.coaPaintedBody, coaPaintedLayout: data.coaPaintedLayout ?? '',
                coaPaintedFrames: data.coaPaintedFrames ?? '', coaPaintedAction: data.coaPaintedAction ?? '',
                coaPaintedWeights: data.coaPaintedWeights ?? '', coaPaintedNeutral: data.coaPaintedNeutral ?? '',
                coaPaintedDirection: data.coaPaintedDirection ?? '',
                sourceKind: source.tagName === 'CANVAS' ? 'canvas' : 'image',
                sourceUrl: source.currentSrc || source.src || null,
              });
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
            currentGroup.samples.push({ ...m, time: frameTime, pixels: candidate.pixels, painted: candidate.painted });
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

/** Validate evidence copied from a real board drawImage source, never from a pose-helper call. */
function paintedDraw(draw, kind) {
  const allowed = { walk: [0, 1], attack: [2, 3], cast: [4, 5] }[kind];
  if (!allowed || draw.coaPaintedLayout !== '8x6' || draw.coaPaintedAction !== kind || !draw.coaPaintedBody || !draw.coaPaintedFrames) return null;
  const rows = draw.coaPaintedFrames.split(',').map(Number), weights = draw.coaPaintedWeights.split(',').map(Number);
  const neutral = Number(draw.coaPaintedNeutral), direction = Number(draw.coaPaintedDirection);
  if (rows.length !== weights.length || !rows.length || rows.length > 2 || new Set(rows).size !== rows.length
    || !rows.every(row => Number.isInteger(row) && allowed.includes(row))
    || !weights.every(weight => Number.isFinite(weight) && weight >= 0 && weight <= 1)
    || !Number.isFinite(neutral) || neutral < 0 || neutral > 1
    || Math.abs(weights.reduce((sum, weight) => sum + weight, neutral) - 1) > .00005
    || !Number.isInteger(direction) || direction < 0 || direction > 7
    || !['image', 'canvas'].includes(draw.sourceKind)
    || (draw.sourceKind === 'image' && !draw.sourceUrl?.endsWith(`/art/animation/${draw.coaPaintedBody}.webp`))) return null;
  return { body: draw.coaPaintedBody, rows: rows.filter((row, i) => weights[i] >= .5) };
}

const allPaintedDraws = report => report.groups.flatMap(group => group.samples.flatMap(sample => sample.painted ?? []));

function walkedBothPaintedRows(report) {
  return report.groups.some(group => {
    if (group.kind !== 'walk') return false;
    const bodies = new Map();
    for (const sample of group.samples) for (const raw of sample.painted ?? []) {
      const draw = paintedDraw(raw, 'walk');
      if (!draw) continue;
      if (!bodies.has(draw.body)) bodies.set(draw.body, new Set());
      draw.rows.forEach(row => bodies.get(draw.body).add(row));
    }
    return [...bodies.values()].some(rows => rows.has(0) && rows.has(1));
  });
}

function namedPartyPaintedAction(report) {
  return report.groups.some(group => {
    if (!['attack', 'cast'].includes(group.kind)) return false;
    const first = group.kind === 'attack' ? 2 : 4, second = first + 1;
    let windupAt = null;
    for (const sample of group.samples) {
      if (sample.actorKind !== 'companion' || !['brakka', 'ilyra', 'vaelis'].includes(sample.companionId)) continue;
      for (const raw of sample.painted ?? []) {
        const draw = paintedDraw(raw, group.kind);
        if (!draw || draw.body !== sample.companionId) continue;
        if (windupAt !== null && sample.time > windupAt && draw.rows.includes(second)) return true;
        if (draw.rows.includes(first)) windupAt ??= sample.time;
      }
    }
    return false;
  });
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
  check(reduced ? allPaintedDraws(r).length === 0 : walkedBothPaintedRows(r),
    `${label}: ${reduced ? 'device-reduced walking keeps the connected rig and claims no painted frames' : 'full-motion walking draws both separate painted rows 0 and 1 across real key presses'}`);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
}

/** An extra real walk checks the explicit Subtle setting; existing walk/idle cases stay unchanged. */
async function subtleWalkingSmoke(page, label) {
  const choose = async value => {
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const select = page.getByRole('combobox', { name: 'Character animation', exact: true });
    const previous = await select.inputValue();
    await select.selectOption(value);
    await page.keyboard.press('Escape');
    return previous;
  };
  const previous = await choose('subtle');
  try {
    await page.waitForTimeout(180);
    const before = await page.evaluate(() => ({ ...window.aether.state.location }));
    await installMotionProbe(page, 'walk');
    for (let i = 0; i < 3; i++) { await page.keyboard.press('e'); await page.waitForTimeout(400); }
    await page.waitForTimeout(180);
    const after = await page.evaluate(() => ({ ...window.aether.state.location }));
    const r = await finishMotionProbe(page, `${label}-motion-walk-subtle`);
    check(before.mapId === after.mapId && before.x === after.x && after.y - before.y === -3 && !!r.best,
      `${label}: Subtle walking traverses three tiles through real key presses`);
    check(!!r.best && r.best.changed >= 32 && r.best.ratio >= .01 && r.best.changed < walkedPixels,
      `${label}: Subtle keeps a visible calmer walking step (${r.best?.changed ?? 0} < ${walkedPixels} changed body pixels)`);
    check(allPaintedDraws(r).length === 0, `${label}: Subtle walking claims no separate painted animation frames`);
    // Return by normal input so the existing idle/combat cases start at the same place as before.
    for (let i = 0; i < 3; i++) { await page.keyboard.press('z'); await page.waitForTimeout(400); }
    await page.waitForTimeout(180);
  } finally { await choose(previous); }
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
      if (variant.name === 'subtle' || variant.name === 'device-reduced') {
        check(allPaintedDraws(r).length === 0, `${label}: ${variant.name} idle claims no painted action frames`);
      }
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

/** Inspect the actual dialogue DOM, selected atlas rectangle and locally decoded image. */
async function dialogueScenerySmoke(page, label, mapId) {
  const expected = mapId === 'ashenford'
    ? { name: 'Ashenford', viewBox: [771, 1024 * 2 / 3 + 3, 762, 1024 / 3 - 6] }
    : { name: 'Hollowmere', viewBox: [3, 3, 762, 1024 / 3 - 6] };
  const info = await page.evaluate(async () => {
    const scene = document.querySelector('.dialogue .d-scenery'), panel = document.querySelector('.dialogue');
    const svg = scene?.querySelector('.d-scenery-art'), image = svg?.querySelector('image');
    if (!scene || !panel || !svg || !image) return null;
    const href = image.getAttribute('href'), r = scene.getBoundingClientRect(), p = panel.getBoundingClientRect();
    const css = getComputedStyle(scene), probe = new Image();
    probe.src = new URL(href, location.href).href;
    const decoded = await Promise.race([probe.decode().then(() => true).catch(() => false),
      new Promise(resolve => setTimeout(() => resolve(false), 4000))]);
    return {
      mapId: window.aether.state.location.mapId, sceneMapId: scene.dataset.dialogueScenery,
      name: scene.querySelector('.d-scenery-name')?.textContent,
      href, viewBox: svg.getAttribute('viewBox').split(/\s+/).map(Number), decoded,
      naturalWidth: probe.naturalWidth, naturalHeight: probe.naturalHeight,
      visible: !scene.classList.contains('is-unavailable') && css.visibility !== 'hidden' && css.display !== 'none'
        && Math.min(r.bottom, p.bottom, innerHeight) - Math.max(r.top, p.top, 0) >= Math.min(64, r.height)
        && Math.min(r.right, p.right, innerWidth) - Math.max(r.left, p.left, 0) >= Math.min(200, r.width),
    };
  });
  fs.writeFileSync(path.join(SHOTS, `${label}-dialogue-${mapId}.json`), JSON.stringify(info, null, 2));
  check(!!info && info.visible && info.mapId === mapId && info.sceneMapId === mapId && info.name === expected.name
    && info.href.endsWith('art/dialogue/locations-a.webp') && info.decoded && info.naturalWidth === 1536 && info.naturalHeight === 1024
    && info.viewBox.length === 4 && info.viewBox.every((value, i) => Math.abs(value - expected.viewBox[i]) < .001),
    `${label}: ${expected.name} dialogue shows the correct painted location, atlas cell and loaded local asset`);
  return info;
}

/** Extra phone fixture enters a real authored conversation; production state/data are not changed. */
async function phoneDialogueSmoke(page, label) {
  await page.evaluate(() => {
    const a = window.aether, saved = JSON.parse(JSON.stringify(a.state));
    saved.location = { mapId: 'ashenford', x: 27, y: 4 };
    saved.chapter = 'act1'; saved.flags.prologue_complete = true;
    saved.flags.entered_ashenford = true; saved.flags.a1a_gate_seen = true;
    a.begin(saved, false); a.openDialogue('a1a_gate');
  });
  await page.waitForTimeout(350);
  check(await page.locator('.dialogue .d-scenery-actor').count() === 0,
    `${label}: a narrated location does not borrow a generic NPC body`);
  await page.locator('.d-options > .d-opt').first().tap();
  await page.waitForTimeout(250);
  await dialogueScenerySmoke(page, label, 'ashenford');
  const speaker = await page.evaluate(async () => {
    const scene = document.querySelector('.dialogue .d-scenery');
    const figure = scene?.querySelector('[data-dialogue-speaker-body]'), image = figure?.querySelector('image');
    if (!figure || !image) return null;
    const r = figure.getBoundingClientRect(), p = scene.getBoundingClientRect(), href = image.getAttribute('href');
    const probe = new Image(); probe.src = new URL(href, location.href).href;
    const decoded = await probe.decode().then(() => true).catch(() => false);
    return { speaker: scene.dataset.speaker, body: figure.dataset.dialogueSpeakerBody, href, decoded,
      visible: scene.classList.contains('has-speaker') && r.width > 0 && r.height > 0
        && r.top >= p.top && r.bottom <= p.bottom && r.left >= p.left && r.right <= p.right,
      portraitStillPresent: !!document.querySelector('.dialogue .d-portrait svg image'),
    };
  });
  check(!!speaker && speaker.speaker === 'a1a_cole' && speaker.body === 'npc-cole' && speaker.visible
    && speaker.href.endsWith('art/directional/npcs-a.webp') && speaker.decoded && speaker.portraitStillPresent,
    `${label}: the real Cole dialogue shows her named body as well as the existing portrait`);
  // Finish the typewriter by its ordinary interaction, then scroll the real panel with input.
  await page.locator('.d-text').tap({ position: { x: 12, y: 12 } });
  await page.waitForTimeout(100);
  check(await inView(page, '.dialogue'), `${label}: the illustrated dialogue panel remains entirely inside the phone viewport`);
  await page.screenshot({ path: path.join(SHOTS, `${label}-dialogue-ashenford-top.png`) });
  const before = await page.$eval('.dialogue', panel => ({ scrollTop: panel.scrollTop, clientHeight: panel.clientHeight, scrollHeight: panel.scrollHeight }));
  const last = page.locator('.d-options > .d-opt').last();
  const reachable = () => last.evaluate(button => {
    const r = button.getBoundingClientRect(), p = button.closest('.dialogue').getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2, hit = document.elementFromPoint(x, y);
    return !button.disabled && r.width > 0 && r.top >= Math.max(0, p.top) && r.bottom <= Math.min(innerHeight, p.bottom)
      && r.left >= Math.max(0, p.left) && r.right <= Math.min(innerWidth, p.right) && (hit === button || button.contains(hit));
  });
  const bounds = await page.locator('.dialogue').boundingBox();
  if (bounds) await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  for (let i = 0; i < 5 && !await reachable(); i++) { await page.mouse.wheel(0, 420); await page.waitForTimeout(140); }
  const after = await page.$eval('.dialogue', panel => ({ scrollTop: panel.scrollTop, clientHeight: panel.clientHeight, scrollHeight: panel.scrollHeight }));
  const lastReachable = await reachable();
  check(lastReachable && before.scrollHeight > before.clientHeight && after.scrollTop > before.scrollTop,
    `${label}: the last choice in a long illustrated conversation is reachable through ordinary panel scrolling`);
  fs.writeFileSync(path.join(SHOTS, `${label}-dialogue-scroll.json`), JSON.stringify({ speaker, before, after, lastReachable }, null, 2));
  await page.screenshot({ path: path.join(SHOTS, `${label}-dialogue-ashenford-last-choice.png`) });
}

async function desktop(browser, width, height) {
  const label = `${width}x${height}`;
  const ctx = await browser.newContext({ viewport: { width, height } });
  // Normal CPU speed so walking and combat animations run (where a hang would show).
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('coe.settings')) localStorage.setItem('coe.settings', JSON.stringify({ cpuSpeed: 'normal' })); } catch {} });
  const page = await ctx.newPage();
  const errors = watch(page, label);
  await page.goto(BASE); await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(SHOTS, `${label}-1-menu.png`) });
  await createCharacter(page, label);
  await page.waitForTimeout(1500);
  check(!!(await page.$('.dialogue')), `${label}: the opening dialogue appears`);
  await dialogueScenerySmoke(page, label, 'hollowmere');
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
  if (width === 1600) {
    await walkingSmoke(page, label, false); await walkingSmoke(page, label, true);
    await subtleWalkingSmoke(page, label);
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
  check(namedPartyPaintedAction(motion),
    `${label}: a named companion actually draws painted attack rows 2→3 or cast rows 4→5 in sequence`);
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

async function phone(browser) {
  const label = 'phone';
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await ctx.newPage();
  const errors = watch(page, label);
  await page.goto(BASE); await page.waitForTimeout(800);
  await createCharacter(page, label, true);
  await page.waitForTimeout(1200);
  await dialogueScenerySmoke(page, label, 'hollowmere');
  const opt = await page.$('.d-opt');
  if (opt) { await opt.tap(); await page.waitForTimeout(300); }
  const tip = await page.$eval('#tooltip', (t) => getComputedStyle(t).display !== 'none').catch(() => false);
  check(!tip, `${label}: a tap leaves no tooltip on screen`);
  await page.screenshot({ path: path.join(SHOTS, `${label}-1-dialogue.png`) });
  await phoneDialogueSmoke(page, label);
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
