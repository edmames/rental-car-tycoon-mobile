import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const runtime = path.join(here, 'runtime');
fs.mkdirSync(runtime, {recursive: true});
process.env.TMPDIR = runtime;
const {chromium} = await import('/tmp/opencode/roda-design-check/node_modules/playwright/index.mjs');
const browser = await chromium.launch({
  executablePath: path.resolve(here, '../.qa/runtime/chromium'),
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'], headless: true
});
try {
  const page = await browser.newPage({viewport: {width: 500, height: 900}});
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto(pathToFileURL(path.join(here, 'art-studio.html')).href);
  await page.waitForFunction(() => Boolean(window.artStudio));
  const out = path.resolve(here, '../v2-art'); fs.mkdirSync(out, {recursive: true});
  const manifest = {};
  const entries = [['world', 'fullscreen']];
  if (!process.argv.includes('--world-only')) {
    const ids = await page.evaluate(() => ({people: artStudio.people, cars: artStudio.cars}));
    if (!process.argv.includes('--cars-only')) entries.push(...ids.people.map(id => ['character', id]));
    entries.push(...ids.cars.map(id => ['car', id]));
  }
  for (const [kind, id] of entries) {
    const {image, anchors, calls} = await page.evaluate(([k, i]) => artStudio.render(k, i), [kind, id]);
    const name = kind === 'world' ? 'scene-fullscreen.png' : `${kind}-${id}.png`;
    fs.writeFileSync(path.join(out, name), Buffer.from(image.split(',')[1], 'base64'));
    manifest[name] = {anchors, calls}; console.log(name, JSON.stringify(anchors));
    fs.writeFileSync(path.join(here, 'art-manifest.json'), JSON.stringify({errors, renders: manifest}, null, 2));
  }
  fs.writeFileSync(path.join(here, 'art-manifest.json'), JSON.stringify({errors, renders: manifest}, null, 2));
  if (errors.length) throw new Error(errors.join('\n'));
} finally {await browser.close();}
