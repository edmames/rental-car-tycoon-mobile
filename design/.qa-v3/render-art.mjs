/* Offline PNG generation. Not a game engine, and not a runtime dependency. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));
const root=path.resolve(here,'../..');
process.env.TMPDIR=path.join(here,'runtime');fs.mkdirSync(process.env.TMPDIR,{recursive:true});
const {chromium}=await import('/tmp/opencode/roda-qa/node_modules/playwright/index.mjs');
const browser=await chromium.launch({executablePath:path.join(root,'design/.qa/runtime/chromium'),headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--allow-file-access-from-files']});
const out=path.join(root,'design/v3-art');fs.mkdirSync(out,{recursive:true});
const original=fs.readFileSync(path.join(root,'design/.qa-v2/art-studio.js'),'utf8');
const vehicles=fs.readFileSync(path.join(here,'vehicle-art.js'),'utf8');
let source=original.slice(0,original.indexOf('  const cars ='))+vehicles+'\n'+original.slice(original.indexOf('  function lighting('));
// Reuse the approved V2 room and characters. Give heads breathing room for labels.
source=source.replace("business.position.set(-.5, .04, -5.8)","business.position.set(-.5, .04, -5.1)")
  .replace("tourist.position.set(-.6, .04, -3.5)","tourist.position.set(-.6, .04, -1.7)")
  .replace("family.position.set(-1.2, .04, -.6)","family.position.set(-1.2, .04, 1.5)")
  .replace("mother.position.set(-5.4, .04, -4.5)","mother.position.set(-5.4, .04, -3.3)")
  .replace("wedding.position.set(-5.1, .04, -9.6)","wedding.position.set(-5.1, .04, -10.0)")
  .replace("vip.position.set(-.3, .04, -12.2)","vip.position.set(-.3, .04, -13.1)")
  .replace("// Right-hand wash and workshop are readable open cutaways.","const documentCustomer=characterStudy('scammer'); documentCustomer.position.set(-5.0,.04,-6.6); documentCustomer.rotation.y=.2; room.add(documentCustomer);\n    // Right-hand wash and workshop are readable open cutaways.");
// Export screen-space geometry for honest, repeatable label-occlusion QA.
source=source.replace('return {scene, camera, anchors: {family:',`scene.updateMatrixWorld(true);
    const characterBounds={};
    for(const [id,obj] of Object.entries({family,mother,business,tourist,wedding,vip,scammer:documentCustomer,admin,cleaner,mechanic})){
      const bounds=new T.Box3().setFromObject(obj);const projected=[];
      for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
        const v=new T.Vector3(x,y,z).project(camera);projected.push({x:50+v.x*50,y:50-v.y*50});
      }
      characterBounds[id]={left:Math.min(...projected.map(v=>v.x)),right:Math.max(...projected.map(v=>v.x)),top:Math.min(...projected.map(v=>v.y)),bottom:Math.max(...projected.map(v=>v.y))};
    }
    window.characterBounds=characterBounds;
    return {scene, camera, anchors: {family:`);
const start=source.indexOf('  function studio(kind, id)');
const end=source.indexOf('  let previous;',start);
source=source.slice(0,start)+`  function studio(kind,id){
    const scene=new T.Scene(); scene.background=new T.Color('#e5f2f3'); lighting(scene,8);
    const silhouette=kind.includes('silhouette');
    if(!silhouette)box(scene,0,-.13,0,200,.24,200,'#e5f2f3',.02);
    const object=car(id);scene.add(object);
    const isTop=kind.includes('top'),isSide=kind.includes('side');
    const aspect=isTop?.625:isSide?2.48:1.4,h=isTop?5.7:isSide?2.5:4.6;
    const camera=new T.OrthographicCamera(-h*aspect/2,h*aspect/2,h/2,-h/2,.1,100);
    if(isTop){camera.position.set(0,14,.001);camera.up.set(0,0,1);camera.lookAt(0,0,0);}
    else if(isSide){camera.position.set(12,.92,0);camera.lookAt(0,.92,0);}
    else{camera.position.set(6,4.0,8);camera.lookAt(0,.70,0);}
    if(silhouette){
      scene.overrideMaterial=new T.MeshBasicMaterial({color:'#213e4a',side:T.DoubleSide});
      object.children.filter(o=>o.material?.transparent).forEach(o=>object.remove(o));
    }
    camera.updateMatrixWorld();return{scene,camera};
  }
`+source.slice(end);
source=source.replace("renderer.setSize(kind === 'world' ? 390 : 420, kind === 'world' ? 844 : 300);","renderer.setSize(kind==='world'?390:kind.includes('top')?250:kind.includes('side')?620:420,kind==='world'?844:kind.includes('top')?400:kind.includes('side')?250:300);");
source=source.replace("ctx.fillText(text, 512, 98);","ctx.fillText(text, 512, 98);")
  .replace("bg, size = 64)","bg, size = 114)")
  .replace("sun.shadow.radius = 3","sun.shadow.radius = 4");
const manifestPath=path.join(here,'art-manifest.json');
const manifest=fs.existsSync(manifestPath)?JSON.parse(fs.readFileSync(manifestPath,'utf8')):{renders:{}};
manifest.source='V2 room and characters with V3 vehicle artwork';
manifest.errors=[];
delete manifest.dimensions;
try{
  const page=await browser.newPage({viewport:{width:800,height:1000}});
  page.on('pageerror',e=>manifest.errors.push(e.message));
  await page.goto(pathToFileURL(path.join(root,'design/.qa-v2/art-studio.html')).href);
  await page.waitForFunction(()=>Boolean(window.THREE));
  await page.evaluate(()=>{document.querySelectorAll('canvas').forEach(el=>el.remove());});
  await page.addScriptTag({content:source});
  const ids=await page.evaluate(()=>artStudio.cars);
  const kinds = process.argv.includes('--three-quarter-only') ? ['car']
    : process.argv.includes('--top-only') ? ['car-top']
    : process.argv.includes('--side-only') ? ['car-side-silhouette']
    : process.argv.includes('--top-silhouette-only') ? ['car-top-silhouette']
    : ['car','car-top','car-side-silhouette','car-top-silhouette'];
  const entries=process.argv.includes('--preview')?[['car','brio'],['car','fortuner'],['car','bmw'],['world','fullscreen']]:[['world','fullscreen'],...ids.flatMap(id=>kinds.map(kind=>[kind,id]))];
  if(process.argv.includes('--world-only'))entries.splice(1);
  const selectedIds=process.argv.find(arg=>arg.startsWith('--models='))?.split('=')[1].split(',');
  if(selectedIds)entries.splice(0,entries.length,...entries.filter(([kind,id])=>kind!=='world'&&selectedIds.includes(id)));
  for(const [kind,id]of entries){
    const result=await page.evaluate(([k,i])=>artStudio.render(k,i),[kind,id]);
    const name=kind==='world'?'scene-fullscreen.png':kind==='car'?`car-${id}-three-quarter.png`:`${kind}-${id}.png`;
    fs.writeFileSync(path.join(out,name),Buffer.from(result.image.split(',')[1],'base64'));
    manifest.renders[name]={anchors:result.anchors};
    if(kind==='world')manifest.characters=await page.evaluate(()=>window.characterBounds);
    console.log(name);
  }
  fs.writeFileSync(manifestPath,JSON.stringify(manifest,null,2));
  if(manifest.errors.length)throw Error(manifest.errors.join('\n'));
}finally{await browser.close();}
