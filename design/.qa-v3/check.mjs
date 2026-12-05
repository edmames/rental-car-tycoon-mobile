import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const url = pathToFileURL(path.join(root, 'design/design-sheet-v3.html')).href;
const readJSON = name => JSON.parse(fs.readFileSync(path.join(here, name), 'utf8'));
const manifest = readJSON('art-manifest.json');
const results = {status: 'RUNNING', sheet: [], fullscreen: [], issues: []};

const playwright = process.env.RODA_PLAYWRIGHT_MODULE || '/tmp/opencode/roda-qa/node_modules/playwright/index.mjs';
const {chromium} = await import(playwright);
const browser = await chromium.launch({
  executablePath: process.env.RODA_CHROMIUM || path.join(root, 'design/.qa/runtime/chromium'),
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

async function open(viewport, suffix = '', javaScriptEnabled = true) {
  const page = await browser.newPage({viewport, javaScriptEnabled});
  page.on('pageerror', error => results.issues.push(error.message));
  page.on('request', request => {
    const target = request.url();
    if (/^https?:/.test(target) || /\/(?:app\.js|scene[^/]*\.(?:m?js)|characters-3d\.js|vehicles-3d\.js|three[^/]*\.(?:m?js))(?:\?|$)/.test(target)) {
      results.issues.push(target);
    }
  });
  page.on('requestfailed', request => results.issues.push(request.url()));
  await page.goto(url + suffix);
  await page.evaluate(async () => {
    for (const image of document.images) image.loading = 'eager';
    await Promise.all([...document.images].map(image => image.decode()));
    await document.fonts.ready;
  });
  return page;
}

function contrast(first, second) {
  function luminance(hex) {
    return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
      .reduce((sum, value, i) => sum + value * [.2126, .7152, .0722][i], 0);
  }
  const [a, b] = [luminance(first), luminance(second)].sort((x, y) => x - y);
  return (b + .05) / (a + .05);
}

async function sceneLayout(page) {
  return page.evaluate(characters => {
    const rectangle = el => el.getBoundingClientRect().toJSON();
    const world = rectangle(document.querySelector('.screen'));
    const plane = rectangle(document.querySelector('.scene-plane'));
    const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const subjects = Object.entries(characters).map(([id, bounds]) => ({
      id,
      left: plane.left + plane.width * bounds.left / 100,
      right: plane.left + plane.width * bounds.right / 100,
      top: plane.top + plane.height * bounds.top / 100,
      bottom: plane.top + plane.height * bounds.bottom / 100,
    }));
    const notes = [...document.querySelectorAll('.scene-note')].map(el => {
      const body = rectangle(el);
      const side = el.dataset.side || 'above';
      const tail = side === 'left'
        ? {left: body.right + 1, right: body.right + 12, top: body.bottom - 3, bottom: body.bottom + 6}
        : side === 'right'
          ? (() => { const left = parseFloat(getComputedStyle(el, '::after').left); const center = body.left + left + 3; return {left:center - 5, right:center + 5, top:body.bottom - 3, bottom:body.bottom + 6}; })()
          : side === 'mid-right'
            ? {left: body.left - 8, right: body.left + 3, top: body.top + body.height / 2 - 5, bottom: body.top + body.height / 2 + 5}
            : side === 'compact'
              ? {left: body.left + body.width / 2 - 5, right: body.left + body.width / 2 + 5, top: body.bottom - 3, bottom: body.bottom + 6}
              : (() => { const tailLeft = body.left + 1 + parseFloat(getComputedStyle(el, '::after').left); return {left: tailLeft - 5, right: tailLeft + 5, top: body.bottom - 3, bottom: body.bottom + 5}; })();
      const subject = subjects.find(item => item.id === el.dataset.role);
      return {
        role: el.dataset.role, body, tail,
        font: parseFloat(getComputedStyle(el).fontSize),
        inViewport: body.left >= world.left && body.right <= world.right && body.top >= world.top && tail.bottom <= world.bottom,
        headGap: side === 'mid-right' ? 0 : +(subject.top - tail.bottom).toFixed(2),
        pointsToRole: tail.right >= subject.left && tail.left <= subject.right,
        hitsCharacter: subjects.filter(item => overlaps(body, item) || overlaps(tail, item)).map(item => item.id),
      };
    });
    const bubbleOverlap = notes.flatMap((note, i) => notes.slice(i + 1)
      .filter(other => overlaps(note.body, other.body) || overlaps(note.tail, other.body) || overlaps(note.body, other.tail))
      .map(other => [note.role, other.role]));
    return {
      world: {x: world.x, y: world.y, width: world.width, height: world.height},
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      editorVisible: [...document.querySelectorAll('.intro,.section,.handoff')].some(el => el.getClientRects().length),
      notes, bubbleOverlap,
    };
  }, manifest.characters);
}

function checkScene(layout) {
  const issues = layout.notes.filter(note => !note.inViewport || note.hitsCharacter.length || !note.pointsToRole || note.headGap > 18)
    .map(({role, inViewport, hitsCharacter, pointsToRole, headGap, body, tail}) => ({role, inViewport, hitsCharacter, pointsToRole, headGap, body:[body.width,body.height]}));
  if (issues.length || layout.bubbleOverlap.length) console.log(JSON.stringify({world:layout.world,issues, overlap:layout.bubbleOverlap}));
}

try {
  assert.equal(Object.keys(manifest.characters).length, 10);
  const page = await open({width: 1440, height: 1100});
  assert.equal(await page.locator('.character-card .need svg').count(), 10);
  assert.equal(await page.locator('.car-card').count(), 8);
  assert.deepEqual(await page.locator('.car-card').evaluateAll(cards => cards.map(card => card.querySelectorAll('img').length)), Array(8).fill(3));
  assert.equal(await page.locator('.strip img').count(), 8);
  assert.deepEqual(await page.locator('use').evaluateAll(icons => icons.filter(icon => !document.getElementById(icon.getAttribute('href').slice(1))).map(icon => icon.getAttribute('href'))), []);
  const widths = [1440, 1024, 800, 768, 430, 390, 360, 320];
  for (const width of widths) {
    await page.setViewportSize({width, height: 1000});
    const layout = await sceneLayout(page);
    checkScene(layout);
    assert.equal(layout.scrollWidth, width);
    const safeCards = await page.locator('.character-card').evaluateAll(cards => cards.every(card => {
      const note = card.querySelector('.need').getBoundingClientRect();
      const art = card.querySelector('img').getBoundingClientRect();
      return note.left >= art.left && note.right <= art.right && note.bottom + 4 <= art.top;
    }));
    assert(safeCards, `Character sheet bubble clips artwork or card at ${width}px`);
    results.sheet.push(width);
  }
  await page.setViewportSize({width: 1440, height: 1100});
  const toggle = page.getByRole('button', {name: 'Bandingkan tanpa warna'});
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('.car-render').first().evaluate(image => getComputedStyle(image).filter), 'grayscale(1)');
  await toggle.click();
  await page.locator('.comparison').screenshot({path: path.join(here, 'siluet.png')});
  await page.locator('[data-car=pajero]').screenshot({path: path.join(here, 'pajero.png')});
  await page.setViewportSize({width: 390, height: 844});
  await page.locator('#karakter').screenshot({path: path.join(here, 'karakter-390.png')});

  const scene = await open({width: 390, height: 844}, '?scene=1');
  for (const [width, height] of [[320, 690], [360, 780], [390, 844], [430, 932], [390, 740], [1280, 800]]) {
    await scene.setViewportSize({width, height});
    const layout = await sceneLayout(scene);
    assert.deepEqual(layout.world, {x: 0, y: 0, width, height});
    assert.equal(layout.scrollWidth, width);
    assert.equal(layout.scrollHeight, height);
    assert.equal(layout.editorVisible, false);
    checkScene(layout);
    results.fullscreen.push({width, height, notes: layout.notes.length, minimumHeadGap: Math.min(...layout.notes.map(note => note.headGap))});
     if (width === 320 || width === 360 || (width === 390 && height === 844)) {
      await scene.screenshot({path: path.join(here, `fullscreen-${width}.png`)});
    }
  }
  const noJS = await open({width: 390, height: 844}, '', false);
  assert.equal(await noJS.locator('.character-card .need').count(), 10);
  assert.equal(await noJS.locator('.car-card img').count(), 24);
  assert.equal(await noJS.locator('.tone-toggle').isVisible(), false);
  results.contrast = +contrast('#213e4a', '#fff3d5').toFixed(2);
  assert(results.contrast >= 4.5);
  const baseline = readJSON('baseline.json');
  for (const [file, hash] of Object.entries(baseline)) {
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex'), hash, file);
  }
  assert.deepEqual(results.issues, []);
  results.assets = {characters: 10, vehicles: 8, views: 24};
  results.existingFilesChecked = Object.keys(baseline).length;
  results.status = 'PASS';
} catch (error) {
  results.status = 'FAIL';
  results.failure = error.message;
  throw error;
} finally {
  fs.writeFileSync(path.join(here, 'results.json'), JSON.stringify(results, null, 2) + '\n');
  await browser.close();
  console.log(JSON.stringify(results, null, 2));
}
