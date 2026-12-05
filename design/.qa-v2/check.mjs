import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath, pathToFileURL} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const file = path.resolve(here, '../design-sheet-v2.html');
process.env.TMPDIR = path.join(here, 'runtime');
fs.mkdirSync(process.env.TMPDIR, {recursive: true});
const {chromium} = await import('/tmp/opencode/roda-design-check/node_modules/playwright/index.mjs');
const browser = await chromium.launch({executablePath: path.resolve(here, '../.qa/runtime/chromium'), args: ['--no-sandbox', '--disable-dev-shm-usage', '--allow-file-access-from-files'], headless: true});
const errors = [], network = [], gameImports = [], failedRequests = [];
function watch(page) {
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (/^https?:/.test(request.url())) network.push(request.url());
    if (/\/(app\.js|scene[^/]*\.(?:m?js)|characters-3d\.js|vehicles-3d\.js|three[^/]*\.(?:m?js))(?:\?|$)/.test(request.url())) gameImports.push(request.url());
  });
  page.on('requestfailed', request => failedRequests.push({url: request.url(), failure: request.failure()}));
}
async function loaded(page) {
  await page.evaluate(async () => {
    document.querySelectorAll('img').forEach(img => {img.loading = 'eager';});
    await Promise.all([...document.images].map(img => img.decode()));
    await document.fonts.ready;
  });
}
const results = {status: 'RUNNING', referencePhoto: 'BLOCKED: sandbox permission; not visually verified', widths: [], fullscreen: [], assets: {}, errors, network, gameImports, failedRequests};
function luminance(hex) {
  return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);
}
const pairs = {'sheet ink':['#213e4a','#faf9f3'],'sheet muted':['#526972','#faf9f3'],'editorial accent':['#bf4b26','#faf9f3'],'cash':['#3c4b45','#fff9e5'],'coin':['#755016','#ffcd42'],'key':['#74541d','#ffda65'],'unlock':['#5a5738','#fdf7da'],'bubble':['#5b542c','#fff7d2'],'asset ID':['#49626b','#e4eaea'],'staff caption':['#316452','#faf9f3'],'setting':['#476877','#f9f6e7']};
results.contrast = Object.entries(pairs).map(([name,[fg,bg]])=>{const [a,b]=[luminance(fg),luminance(bg)].sort((x,y)=>x-y);return {name,fg,bg,ratio:+((b+.05)/(a+.05)).toFixed(2)};});
assert(results.contrast.every(pair=>pair.ratio>=4.5),'Text color pairs must meet 4.5:1');
try {
  const page = await browser.newPage({viewport: {width: 1440, height: 1100}, deviceScaleFactor: 1}); watch(page);
  await page.goto(pathToFileURL(file).href); await loaded(page);
  assert.equal(await page.locator('[data-character]').count(), 10);
  assert.equal(await page.locator('[data-car]').count(), 8);
  assert.equal(await page.locator('.world').count(), 1);
  assert.equal(await page.locator('.world nav, .world .panel, .world .hud, .world .booking-card, .world .bottom-sheet, .world .dashboard').count(), 0);
  const images = await page.evaluate(() => [...document.images].map(img => ({path:img.getAttribute('src'), complete:img.complete, width:img.naturalWidth, height:img.naturalHeight})));
  assert.equal(images.length, 19); assert(images.every(img => img.complete && img.width > 0));
  results.assets = {characters: 10, cars: 8, totalImages: images.length, images};
  const refs = await page.evaluate(() => [...document.querySelectorAll('use')].map(use=>use.getAttribute('href')).filter(ref=>ref.startsWith('#') && !document.getElementById(ref.slice(1))));
  assert.deepEqual(refs, []);
  const duplicateIds = await page.evaluate(() => {const ids=[...document.querySelectorAll('[id]')].map(el=>el.id); return ids.filter((id,i)=>ids.indexOf(id)!==i);});
  assert.deepEqual(duplicateIds, []);
  await page.screenshot({path:path.join(here,'desktop.png'),fullPage:true});
  await page.locator('.hero').screenshot({path:path.join(here,'desktop-hero.png')});
  await page.locator('#character-gallery').screenshot({path:path.join(here,'characters.png')});
  await page.locator('#car-gallery').screenshot({path:path.join(here,'cars.png')});
  await page.locator('.layout-grid').screenshot({path:path.join(here,'office-garage.png')});
  await page.locator('.tap-flow').screenshot({path:path.join(here,'tap-flow.png')});
  for (const step of [0,1,2,3,0]) {
    await page.locator(`.step-button[data-step="${step}"]`).click();
    assert.equal(await page.locator('.world').getAttribute('data-step'),String(step));
    assert.equal(await page.locator('.step-button[aria-pressed="true"]').count(),1);
  }
  await page.locator('[data-action="customer"]').click();
  assert.equal(await page.locator('.world').getAttribute('data-step'),'1');
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('.world-bubble')).opacity==='1');
  assert.equal(await page.locator('.world-bubble').evaluate(el=>getComputedStyle(el).opacity),'1');
  await page.locator('[data-action="car"]').click();
  assert.equal(await page.locator('.world').getAttribute('data-step'),'2');
  await page.locator('[data-action="key"]').click();
  assert.equal(await page.locator('.world').getAttribute('data-step'),'3');
  assert(await page.locator('.handover-check').isVisible());
  await page.keyboard.press('Escape'); assert.equal(await page.locator('.world').getAttribute('data-step'),'2');
  await page.locator('[data-action="unlock"]').click(); assert.equal(await page.locator('.world').getAttribute('data-detail'),'unlock');
  await page.locator('[data-action="setting"]').click(); assert((await page.locator('#demo-status').textContent()).includes('tidak dibuat'));
  assert.equal(await page.locator('.cash').textContent(),'+Rp1,25 jt');
  await page.locator('#car-tone-toggle').click(); assert.equal(await page.locator('#car-tone-toggle').getAttribute('aria-pressed'),'true');
  assert(await page.locator('#car-gallery').evaluate(el=>el.classList.contains('monochrome')));
  await page.locator('#car-tone-toggle').click();
  await page.locator('#reset-demo').click();
  for (const width of [1440, 1024, 768, 430, 390, 360, 320]) {
    await page.setViewportSize({width,height:1000});
    const layout = await page.evaluate(() => ({width:innerWidth, scrollWidth:document.documentElement.scrollWidth, world: (() => {const r=document.querySelector('.world').getBoundingClientRect(); return {width:r.width,height:r.height};})(), overflow:[...document.querySelectorAll('main *:not(.library *)')].filter(el=>{if(getComputedStyle(el).position==='absolute' || (el.ownerSVGElement && el.tagName!=='svg')) return false;const r=el.getBoundingClientRect();return r.width>0 && (r.left<-.5 || r.right>innerWidth+.5);}).map(el=>({tag:el.tagName,cls:el.className?.baseVal??el.className}))}));
    results.widths.push(layout);
    assert(layout.scrollWidth<=width, `Horizontal overflow at ${width}: ${JSON.stringify(layout)}`);
    assert.deepEqual(layout.overflow,[],`No clipped non-absolute content at ${width}`);
    if(width===390){await page.locator('#atas').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(here,'mobile.png'),fullPage:true});}
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await page.locator('.customer-ring').evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
  const noJS = await browser.newPage({viewport:{width:390,height:844},javaScriptEnabled:false});watch(noJS);
  await noJS.goto(pathToFileURL(file).href); await loaded(noJS);
  assert.equal(await noJS.locator('[data-character]').count(),10);assert.equal(await noJS.locator('[data-car]').count(),8);
  assert(await noJS.locator('.noscript-note').isVisible());await noJS.close();
  const scene = await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2});watch(scene);
  await scene.goto(pathToFileURL(file).href+'?scene=1');await loaded(scene);
  for(const [width,height] of [[390,844],[360,780],[430,932],[320,690]]) {
    await scene.setViewportSize({width,height});
    const bounds=await scene.evaluate(()=>{
      const r=document.querySelector('.world').getBoundingClientRect();
      const taps=[...document.querySelectorAll('.world button')].map(el=>{const b=el.getBoundingClientRect();return {action:el.dataset.action,x:b.x,y:b.y,width:b.width,height:b.height,centerOnTarget:el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))};});
      const doc=document.documentElement;
      return {width:innerWidth,height:innerHeight,world:{x:r.x,y:r.y,width:r.width,height:r.height},scrollWidth:doc.scrollWidth,scrollHeight:doc.scrollHeight,taps,panels:document.querySelectorAll('.world .hud,.world nav,.world [role="dialog"],.world .panel').length};
    });
    assert.deepEqual(bounds.world,{x:0,y:0,width,height});assert.equal(bounds.scrollWidth,width);assert.equal(bounds.scrollHeight,height);assert.equal(bounds.panels,0);
    for(const tap of bounds.taps){assert(tap.width>=48 && tap.height>=48,`${tap.action} target too small`);assert(tap.x>=0 && tap.y>=0 && tap.x+tap.width<=width && tap.y+tap.height<=height,`${tap.action} outside viewport`);assert(tap.centerOnTarget,`${tap.action} blocked by another element`);}
    results.fullscreen.push(bounds);
    if(width!==320)await scene.screenshot({path:path.join(here,`fullscreen-${width}.png`)});
  }
  await scene.setViewportSize({width:390,height:844});
  await scene.locator('[data-action="customer"]').click();await scene.screenshot({path:path.join(here,'tap-01-family.png'),animations:'disabled'});
  await scene.locator('[data-action="car"]').click();await scene.screenshot({path:path.join(here,'tap-02-avanza.png'),animations:'disabled'});
  await scene.locator('[data-action="key"]').click();await scene.screenshot({path:path.join(here,'tap-03-counter.png'),animations:'disabled'});
  assert.equal(await scene.locator('.world').getAttribute('data-step'),'3');
  const baseline=JSON.parse(fs.readFileSync(path.join(here,'baseline.json'),'utf8'));
  const changed=Object.entries(baseline).filter(([name,hash])=>!fs.existsSync(path.join(root,name))||crypto.createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex')!==hash).map(([name])=>name);
  assert.deepEqual(changed,[],'All pre-existing files, including user engine changes, must remain byte-identical');
  results.scope={existingFilesChecked:Object.keys(baseline).length,changedExistingFiles:changed,engineChanged:false,committed:false,pushed:false};
  const source=fs.readFileSync(file,'utf8');
  assert(!source.includes('\u2014'),'No em dash in new sheet');
  const scripts=await page.locator('script').allTextContents();
  assert(scripts.every(script=>!script.includes('requestAnimationFrame')&&!script.includes('localStorage')),'No simulation or persistence');
  assert(!/<script[^>]+src=/.test(source),'No runtime dependency');
  results.presentation={noRuntimeDependencies:true,noGameLoop:true,noStorage:true,reducedMotion:true,noJavaScriptFallback:true,localSvgReferencesResolve:true};
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);assert.deepEqual(gameImports,[]);assert.deepEqual(failedRequests,[]);
  results.status='PASS';
} catch(error){results.status='FAIL';results.failure=error.stack;throw error;}
finally{fs.writeFileSync(path.join(here,'results.json'),JSON.stringify(results,null,2));await browser.close();console.log(JSON.stringify({status:results.status,referencePhoto:results.referencePhoto,widths:results.widths.map(x=>x.width),fullscreen:results.fullscreen.map(x=>`${x.width}x${x.height}`),scope:results.scope,errors,network,gameImports,failure:results.failure},null,2));}
