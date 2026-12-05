/* Offline still artwork only. This source is never loaded by the game or sheet.
   Shared sculpting/material helpers come from the V2 art studio, not the engine.
   Dimensions are rounded reference envelopes, not production CAD. Front is +Z. */
const cars = {
  brio: {w:1.68,l:3.80,h:1.485,wb:2.405,r:.285,belt:.86,hood:.87,wf:.90,rf:.34,rr:-1.04,wr:-1.67,paint:'#f3c62f',kind:'hatch',glass:2,plate:'B 1284 RDA',spokes:6},
  calya: {w:1.655,l:4.07,h:1.60,wb:2.525,r:.293,belt:.935,hood:.94,wf:1.06,rf:.53,rr:-1.43,wr:-1.86,paint:'#b8ccd2',kind:'lcgc',glass:3,plate:'B 1642 RDA',spokes:8},
  sigra: {w:1.655,l:4.11,h:1.60,wb:2.525,r:.293,belt:.935,hood:.94,wf:1.06,rf:.53,rr:-1.43,wr:-1.88,paint:'#a3413b',kind:'lcgc',glass:3,plate:'B 1763 RDA',spokes:5},
  avanza: {w:1.73,l:4.395,h:1.70,wb:2.75,r:.315,belt:1.01,hood:1.02,wf:1.15,rf:.62,rr:-1.56,wr:-2.00,paint:'#f1eee3',kind:'mpv',glass:3,plate:'B 2048 RDA',spokes:5},
  innova: {w:1.83,l:4.735,h:1.795,wb:2.75,r:.34,belt:1.08,hood:1.105,wf:1.12,rf:.51,rr:-1.62,wr:-2.13,paint:'#7b9991',kind:'premium',glass:3,plate:'B 2361 RDA',spokes:6},
  fortuner: {w:1.855,l:4.795,h:1.835,wb:2.745,r:.386,belt:1.155,hood:1.24,wf:.99,rf:.42,rr:-1.57,wr:-2.15,paint:'#39494b',kind:'suv',glass:3,plate:'B 2816 RDA',spokes:6},
  pajero: {w:1.815,l:4.825,h:1.835,wb:2.80,r:.386,belt:1.145,hood:1.22,wf:1.03,rf:.40,rr:-1.64,wr:-2.20,paint:'#f4f1e7',kind:'suv',glass:3,plate:'B 2947 RDA',spokes:6},
  bmw: {w:1.827,l:4.709,h:1.442,wb:2.851,r:.332,belt:.865,hood:.895,wf:.72,rf:.12,rr:-.96,wr:-1.57,paint:'#36657f',kind:'sedan',glass:2,plate:'B 3128 RDA',spokes:10}
};
function surface(p, points, color, rough=.23, metal=.16, opacity=1) {
  const contour = points.map(v => new T.Vector2(v[0],v[1]));
  // Polygon helper for arbitrary 3D quads and triangles, with explicit fan topology.
  const indices = points.length === 4 ? [0,1,2,0,2,3] : points.length === 3 ? [0,1,2] : T.ShapeUtils.triangulateShape(contour,[]).flat();
  const geo = new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(indices.flatMap(i=>points[i]),3));
  geo.computeVertexNormals();
  const material = mat(color,rough,metal).clone(); material.side=T.DoubleSide;
  if(opacity<1){material.transparent=true;material.opacity=opacity;material.depthWrite=false;}
  return mesh(p,geo,material);
}
function line3(p, points, color, radius=.009) {
  return mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v))),Math.max(8,points.length*5),radius,6,false),mat(color,.35,.25));
}
function car(id) {
  const s=cars[id],g=new T.Group();
  const suv=s.kind==='suv',sedan=s.kind==='sedan',front=s.l/2,rear=-front;
  const sill=suv?.34:sedan?.21:.235;
  const paint=mat(s.paint,.19,.28),dark='#202d34',chrome='#b9c9cc',glass='#244857';
  const shade=new T.Color(s.paint).multiplyScalar(.68);
  function half(z){
    const t=Math.abs(z)/(s.l/2), nose=z>0;
    return s.w/2*(1-(nose?.15:.10)*Math.pow(t,6)+(suv?.015:0)*Math.exp(-Math.pow((Math.abs(z)-s.wb/2)/.4,2)));
  }
  function deck(z){
    if(z>s.wf) return s.hood-(suv?.045:.062)*Math.pow((z-s.wf)/(front-s.wf),2);
    if(sedan&&z<s.wr)return s.belt-.06*Math.pow((s.wr-z)/(s.wr-rear),2);
    return s.belt+.025;
  }
  contact(g,0,0,s.w*.59,s.l*.49,.14);
  box(g,0,sill+.04,0,s.w*.85,.15,s.l*.91,dark,.08,.68);
  // Sculpted upper body: rounded shoulders, a crowned bonnet and tapered ends.
  const rings=56,cols=10,vertices=[],indices=[];
  const cross=[[-1,-.105],[-.98,-.035],[-.91,.013],[-.76,.04],[-.40,.065],[0,.076],[.40,.065],[.76,.04],[.91,.013],[.98,-.035],[1,-.105]];
  for(let i=0;i<=rings;i++){
    const z=rear+s.l*i/rings, y=deck(z),w=half(z);
    for(const [x,dy] of cross)vertices.push(x*w,y+dy,z);
    if(i<rings)for(let j=0;j<cols;j++){const a=i*(cols+1)+j,b=a+cols+1;indices.push(a,b,a+1,b,b+1,a+1);}
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();
  const top=mesh(g,geo,paint);top.material.side=T.DoubleSide;
  // Lower panels have real open wheel arches, not black circles pasted onto boxes.
  for(const side of [-1,1]){
    const outline=[];
    for(let i=0;i<=40;i++){const z=front-s.l*i/40;outline.push(new T.Vector2(z,deck(z)-.098));}
    outline.push(new T.Vector2(rear,sill));
    const ar=s.r+.042;
    for(const c of [-s.wb/2,s.wb/2]){
      outline.push(new T.Vector2(c-ar,sill));
      for(let j=0;j<=24;j++){const angle=Math.PI-j*Math.PI/24;outline.push(new T.Vector2(c+Math.cos(angle)*ar,s.r+Math.sin(angle)*ar));}
      outline.push(new T.Vector2(c+ar,sill));
    }
    outline.push(new T.Vector2(front,sill));
    const faces=T.ShapeUtils.triangulateShape(outline,[]),coords=faces.flatMap(face=>face.flatMap(i=>[side*half(outline[i].x),outline[i].y,outline[i].x]));
    const panel=new T.BufferGeometry();panel.setAttribute('position',new T.Float32BufferAttribute(coords,3));panel.computeVertexNormals();
    const pm=paint.clone();pm.side=T.DoubleSide;mesh(g,panel,pm);
    for(const zc of [-s.wb/2,s.wb/2]){
      const points=[];
      for(let i=0;i<=30;i++){const a=Math.PI-i*Math.PI/30,z=zc+Math.cos(a)*ar;points.push([side*(half(z)+.008),s.r+Math.sin(a)*ar,z]);}
      line3(g,points,suv?shade:s.paint,suv?.028:.014);
    }
    line3(g,[[side*half(rear+.24),s.belt-.12,rear+.24],[side*(s.w/2+.006),s.belt-.115,-.6],[side*(s.w/2+.006),s.belt-.08,s.wb/2],[side*half(front-.2),s.hood-.11,front-.2]],shade,.008);
    line3(g,[[side*(s.w/2-.015),sill+.03,-s.wb/2+.43],[side*(s.w/2-.015),sill+.03,s.wb/2-.43]],shade,.021);
  }
  // Body ends curve into the bonnet, preserving different bonnet heights.
  for(const end of [-1,1]){
    const z=end*front,ww=half(z),yy=deck(z);
    const roofEdge=cross.map(([x,dy])=>[x*ww,yy+dy,z]).reverse();
    surface(g,[[-ww,sill,z],[ww,sill,z],...roofEdge],s.paint,.19,.28);
  }
  // Glazed cabin with a curved roof crown. Separate A/B/C/D pillars remain paint.
  const roofW=s.w*(sedan?.349:suv?.355:.363),baseW=s.w*.456,baseY=s.belt+.045;
  const cabinRings=[{z:s.wr,y:baseY,w:baseW},{z:s.rr,y:s.h-.055,w:roofW},{z:(s.rr+s.rf)/2,y:s.h,w:roofW*1.013},{z:s.rf,y:s.h-.045,w:roofW},{z:s.wf,y:baseY,w:baseW}];
  const cv=[],ci=[];
  for(let i=0;i<cabinRings.length;i++){
    const {z,y,w}=cabinRings[i];
    for(let k=0;k<9;k++){const a=(k/8-.5)*Math.PI;cv.push(Math.sin(a)*w,y-.06*(1-Math.cos(a)),z);}
    if(i<4)for(let k=0;k<8;k++){const a=i*9+k,b=a+9;ci.push(a,b,a+1,b,b+1,a+1);}
  }
  const cg=new T.BufferGeometry();cg.setAttribute('position',new T.Float32BufferAttribute(cv,3));cg.setIndex(ci);cg.computeVertexNormals();const cm=paint.clone();cm.side=T.DoubleSide;mesh(g,cg,cm);
  for(const side of [-1,1]){
    const points=[[side*baseW,baseY,s.wf],[side*roofW,s.h-.1,s.rf],[side*roofW,s.h-.11,s.rr],[side*baseW,baseY,s.wr]];
    surface(g,points,s.paint,.19,.28);
    const breaks=s.glass===3?[0,.40,.77,1]:[0,.53,1];
    const at=(t,v)=>{
      const topZ=T.MathUtils.lerp(s.rf,s.rr,t),bottomZ=T.MathUtils.lerp(s.wf,s.wr,t);
      return [side*(T.MathUtils.lerp(baseW,roofW,v)+.008),T.MathUtils.lerp(baseY+.045,s.h-.135,v),T.MathUtils.lerp(bottomZ,topZ,v)];
    };
    for(let i=0;i<breaks.length-1;i++){
      const a=breaks[i]+.024,b=breaks[i+1]-.027;
      surface(g,[at(a,.03),at(b,.03),at(b,.98),at(a,.98)],glass,.13,.34);
      if(i===0)surface(g,[at(a+.018,.80),at(b-.01,.80),at(b-.01,.96),at(a+.018,.96)],'#a5c9d1',.14,.2,.3);
    }
    // Doors and handles sit on the side shell, below the window band.
    for(const t of [.43,.79]){
      const z=T.MathUtils.lerp(s.wf,s.wr,t);
      line3(g,[[side*(half(z)+.008),sill+.09,z],[side*(half(z)+.009),baseY-.01,z]],shade,.007);
      box(g,side*(half(z+.11)+.02),s.belt-.14,z+.15,.032,.035,.20,chrome,.012,.22,.75);
    }
    const mirror=box(g,side*(s.w/2+.075),s.belt+.12,s.wf-.17,.25,.125,.23,s.paint,.055,.18,.3);
    box(g,side*(s.w/2+.078),s.belt+.116,s.wf-.29,.17,.074,.014,glass,.018,.12,.3);
    mirror.rotation.y=side*.16;
    if(suv){
      box(g,side*(s.w/2+.045),sill-.01,-.05,.17,.075,s.wb*.8,chrome,.035,.26,.6);
      const railX=side*roofW*.88;
      for(const z of [s.rr+.13,s.rf-.16])box(g,railX,s.h+.008,z,.075,.16,.13,chrome,.025,.26,.6);
      line3(g,[[railX,s.h+.08,s.rr+.05],[railX,s.h+.105,(s.rr+s.rf)/2],[railX,s.h+.08,s.rf-.08]],chrome,.027);
    }
  }
  // Follow the same roof rings so glazing sits just above the painted shell.
  for(const [roof,base] of [[cabinRings[3],cabinRings[4]],[cabinRings[1],cabinRings[0]]]){
    function pane(t){
      const z=T.MathUtils.lerp(roof.z,base.z,t);
      const w=T.MathUtils.lerp(roof.w*.91,base.w*.88,t);
      const y=T.MathUtils.lerp(roof.y,base.y,t)+.013;
      return [[-w,y,z],[w,y,z]];
    }
    const a=pane(.08), b=pane(.94), reflection=pane(.26);
    surface(g,[a[0],a[1],b[1],b[0]],glass,.13,.36);
    surface(g,[a[0],a[1],reflection[1],reflection[0]].map(([x,y,z])=>[x*.98,y+.003,z]),'#abcdd1',.14,.2,.29);
  }
  for(const side of [-1,1]){
    // Bonnet shut lines and two subtle stamped creases.
    line3(g,[[side*s.w*.31,s.hood+.065,s.wf+.06],[side*s.w*.28,s.hood+.04,front-.30],[side*s.w*.21,s.hood-.01,front-.09]],shade,.006);
  }
  if(!sedan)box(g,0,s.h-.04,s.rr-.05,s.w*.70,.06,.20,s.paint,.025,.19,.28);
  else line3(g,[[-s.w*.40,s.belt+.045,s.wr-.03],[0,s.belt+.07,s.wr-.03],[s.w*.4,s.belt+.045,s.wr-.03]],shade,.007);
  // Four tires, recessed barrel, rim lip, unbranded center and model-specific spokes.
  for(const side of [-1,1])for(const z of [-s.wb/2,s.wb/2]){
    const tx=side*(s.w/2-.035),outer=side*(s.w/2+.084);
    cyl(g,tx,s.r,z,s.r,s.r,.23,'#202930',28).rotation.z=Math.PI/2;
    const tireRing=mesh(g,new T.TorusGeometry(s.r*.88,.018,6,36),mat('#354047',.9),outer,s.r,z);tireRing.rotation.y=Math.PI/2;
    cyl(g,outer,s.r,z,s.r*.66,s.r*.66,.02,'#526169',28).rotation.z=Math.PI/2;
    const lip=mesh(g,new T.TorusGeometry(s.r*.64,.017,6,36),mat(chrome,.21,.8),outer+side*.012,s.r,z);lip.rotation.y=Math.PI/2;
    for(let i=0;i<s.spokes;i++){
      const a=i*Math.PI*2/s.spokes;
      bar(g,[outer+side*.02,s.r+Math.cos(a)*.045,z+Math.sin(a)*.045],[outer+side*.022,s.r+Math.cos(a)*s.r*.59,z+Math.sin(a)*s.r*.59],sedan?.012:.018,chrome);
    }
    cyl(g,outer+side*.034,s.r,z,.048,.048,.02,chrome,16).rotation.z=Math.PI/2;
    for(let i=0;i<5;i++){const a=i*Math.PI*2/5;cyl(g,outer+side*.049,s.r+Math.cos(a)*.032,z+Math.sin(a)*.032,.006,.006,.012,dark,6).rotation.z=Math.PI/2;}
  }
  // Unbadged fascia; lamp and grille polygons are individual per family.
  const fz=front+.015,hw=s.w/2;
  function face(poly,color,z=fz,rough=.22,metal=.3){return surface(g,poly.map(([x,y])=>[x,y,z]),color,rough,metal);}
  function grille(poly,bars=3){
    face(poly,chrome);const cx=poly.reduce((n,p)=>n+p[0],0)/poly.length,cy=poly.reduce((n,p)=>n+p[1],0)/poly.length;
    const inner=poly.map(([x,y])=>[cx+(x-cx)*.91,cy+(y-cy)*.85]);face(inner,dark,fz+.007);
    const minY=Math.min(...inner.map(p=>p[1])),maxY=Math.max(...inner.map(p=>p[1])),minX=Math.min(...inner.map(p=>p[0])),maxX=Math.max(...inner.map(p=>p[0]));
    for(let i=1;i<=bars;i++)box(g,0,minY+(maxY-minY)*i/(bars+1),fz+.016,(maxX-minX)*.83,.015,.015,chrome,.004,.23,.7);
  }
  const high=s.hood-.143,low=suv?.45:.31;
  if(id==='brio'){
    grille([[-.48,.71],[.48,.71],[.55,.61],[.43,.34],[-.43,.34],[-.55,.61]],2);
  }else if(id==='calya'){
    grille([[-.50,.81],[.50,.81],[.60,.36],[-.60,.36]],4);
  }else if(id==='sigra'){
    grille([[-.56,.84],[.56,.84],[.45,.65],[-.45,.65]],2);
    face([[-.38,.54],[.38,.54],[.46,.34],[-.46,.34]],dark);
  }else if(id==='avanza'){
    grille([[-.49,.89],[.49,.89],[.60,.48],[-.60,.48]],4);
    face([[-.49,.39],[.49,.39],[.42,.30],[-.42,.30]],dark);
  }else if(id==='innova'){
    grille([[-.43,1.015],[.43,1.015],[.62,.49],[-.62,.49]],4);
  }else if(id==='fortuner'){
    grille([[-.42,1.13],[.42,1.13],[.59,.77],[.45,.54],[-.45,.54],[-.59,.77]],3);
  }else if(id==='pajero'){
    grille([[-.41,1.075],[.41,1.075],[.43,.67],[-.43,.67]],3);
    for(const side of [-1,1]){
      line3(g,[[side*.71,1.10,fz+.025],[side*.51,.85,fz+.025],[side*.64,.46,fz+.025]],chrome,.024);
      face([[side*.64,.91],[side*.76,.91],[side*.76,.60],[side*.64,.60]],glass,fz+.03);
      for(const y of [.68,.82])box(g,side*.70,y,fz+.04,.08,.065,.016,'#e4f0ef',.015,.15,.25);
    }
  }else{
    grille([[-.40,.80],[.40,.80],[.43,.57],[-.43,.57]],1);
    box(g,0,.68,fz+.026,.025,.21,.02,s.paint,.008,.18,.3);
    face([[-.54,.47],[.54,.47],[.60,.29],[-.60,.29]],dark);
  }
  for(const side of [-1,1]){
    const skinny=['fortuner','pajero','avanza'].includes(id), y=high, lh=skinny?.07:id==='brio'?.145:.12;
    const pts=[[side*hw*.48,y],[side*hw*.91,y-.004],[side*hw*.90,y-lh],[side*hw*.53,y-lh*.83]];
    face(pts,'#1d3540',fz+.019);
    face(pts.map(([x,yy])=>[x*.99,yy-.018]),'#d5e7e8',fz+.027,.12,.4);
    for(const k of [.63,.79])box(g,side*hw*k,y-lh*.46,fz+.04,skinny?.14:.067,skinny?.025:.060,.022,'#f1f5e9',.013,.11,.25);
    // Front lamps wrap around the shoulders, so the top view is identifiable too.
    surface(g,[[side*half(front-.05),s.hood-.075,front-.05],[side*half(front-.28),s.hood-.035,front-.28],[side*(half(front-.24)-.10),s.hood+.022,front-.24],[side*(half(front-.05)-.11),s.hood-.010,front-.05]],'#d6e8e8',.15,.35);
    if(id!=='pajero'){
      face([[side*.58,low+.20],[side*.73,low+.23],[side*.72,low+.025],[side*.56,low+.045]],dark,fz+.016);
      box(g,side*.64,low+.11,fz+.028,.08,.045,.02,'#b1c8cc',.017,.17,.4);
    }
    // Rear lights wrap; Pajero's long vertical tail is deliberately different.
    const ry=id==='pajero'?.51:.14,rz=rear-.022;
    box(g,side*s.w*.382,s.belt-(id==='pajero'?.23:.07),rz,.19,ry,.052,'#b63c35',.035,.16,.25);
    surface(g,[[side*half(rear+.04),s.belt+.015,rear+.04],[side*half(rear+.25),s.belt+.015,rear+.25],[side*(half(rear+.25)-.12),s.belt+.05,rear+.25],[side*(half(rear+.04)-.12),s.belt+.05,rear+.04]],'#ba433c',.16,.2);
    if(id==='pajero')box(g,side*s.w*.4,s.belt-.25,rear+.025,.07,.45,.12,'#b63c35',.024,.16,.25);
  }
  box(g,0,sill+.03,fz+.015,s.w*.72,.055,.04,suv?chrome:shade,.02,.28,.5);
  // Example fictional white B plates, no brand labels or emblems anywhere.
  const plateY=suv?.56:sedan?.42:.43;
  const plate=sign(g,s.plate,0,plateY,fz+.067,.44,.103,'#172a32','#f3f4ea');plate.castShadow=false;
  const rearPlate=sign(g,s.plate,0,sill+.20,rear-.056,.44,.103,'#172a32','#f3f4ea');rearPlate.rotation.y=Math.PI;rearPlate.castShadow=false;
  g.userData={id,dimensions:{length:s.l,width:s.w,height:s.h,wheelbase:s.wb},noBadge:true};
  return g;
}
