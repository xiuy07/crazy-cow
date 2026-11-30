import * as THREE from '../vendor/three.module.js';
import { ANCHOR, FIELD, shotOrigin } from './game.js?v=3';
import { makeCow, makeSnake } from './models.js?v=2';

const PALETTES = {
  meadow: ['#96c7ff','#dff6ee','#7ba7d0','#72ad93','#76ab58','#8d6156','#ffe9ac'],
  harvest: ['#f5b894','#ffe6a6','#ce8b83','#d8a659','#c5a45a','#997052','#ffe3a0'],
  valley: ['#afafe9','#eedde3','#9296cb','#afaac2','#a1b477','#766982','#fff0c3'],
  garden: ['#f5a9c8','#ffefcf','#ce92bb','#93af91','#87ad72','#94756a','#fff6c5'],
  ice: ['#91b8f9','#e0efff','#809bce','#b6d3ea','#bde2ea','#688dab','#f5faff'],
  canal: ['#7bc9d5','#e1f0d8','#6aadc6','#83bba5','#79ad90','#5a8a92','#ffe8a9'],
  night: ['#343065','#7768ad','#524281','#7967a7','#8e84b8','#54426d','#fff1b5'],
};
const sphere = new THREE.SphereGeometry(1, 18, 12);
const cube = new THREE.BoxGeometry(1,1,1);
const cylinder = new THREE.CylinderGeometry(1,1,1,12);
const cone = new THREE.ConeGeometry(1,1,9);
const materials = new Map();
const gradients = new Map();
const shade = new THREE.MeshBasicMaterial({ color:'#35263b', transparent:true, opacity:.19, depthWrite:false });
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const forkTip = sign => [ANCHOR.x + 7 + sign * 17, FIELD.height - ANCHOR.y + 14, sign * 12];
function mesh(parent, geometry, color, x, y, z, sx, sy, sz) {
  if (!materials.has(color)) materials.set(color, new THREE.MeshStandardMaterial({color, roughness:.85}));
  const item = new THREE.Mesh(geometry,materials.get(color));
  item.position.set(x,y,z);
  item.scale.set(sx,sy,sz);
  parent.add(item);
  return item;
}
const ball = (parent,color,x,y,z,r,h=r,d=r) => mesh(parent,sphere,color,x,y,z,r,h,d);
const box = (parent,color,x,y,z,w,h,d) => mesh(parent,cube,color,x,y,z,w,h,d);
function bar(parent,color,a,b,width,depth=width) {
  const part = box(parent,color,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,width,1,depth);
  const delta = new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
  part.scale.y = delta.length();
  if (part.scale.y > 0) part.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  return part;
}

function makeBlock(group,{w,h,material}) {
  const depth=38;
  if (material === 'spring') {
    box(group,'#c25c5a',0,0,0,w,h,depth+8);
    box(group,'#ffb25d',0,h/2-2,0,w+3,5,depth+9);
    for (let i=0;i<4;i++) {
      const x=(i-1.5)*w*.21;
      bar(group,'#ffe3a0',[x-7,-4,depth/2+4],[x,4,depth/2+4],3);
      bar(group,'#ffe3a0',[x,4,depth/2+4],[x+7,-4,depth/2+4],3);
    }
  } else if (material === 'ice') {
    box(group,'#70b4df',0,0,0,w,h,depth);
    box(group,'#d0f2ff',0,h/2-2,0,w,4,depth+2);
    for(let i=0;i<Math.floor(w/29);i++) {
      const x=-w/2+16+i*28;
      bar(group,i%2?'#a7daef':'#c1e8f7',[x-6,-h*.3,depth/2+1],[x+4,h*.25,depth/2+1],1.65);
    }
  } else if (material === 'stone') {
    box(group,'#8c86a4',0,0,0,w,h,depth);
    box(group,'#b8b0cc',0,h/2-4,depth/2,w-3,5,3);
    bar(group,'#666180',[-w*.3,h*.12,depth/2+1],[w*.25,h*.15,depth/2+1],2);
    bar(group,'#666180',[w*.12,-h*.38,depth/2+1],[-w*.14,-h*.18,depth/2+1],2);
  } else if (material === 'hay') {
    box(group,'#deb04e',0,0,0,w,h,depth);
    for (let i=1;i<7;i++) box(group,i%2?'#edc866':'#c89442',0,(i/7-.5)*h,depth/2,w-6,1.7,2);
    for (const sign of [-1,1]) box(group,'#956039',w*.29*sign,0,depth/2+1,3,h,3);
  } else {
    box(group,'#a9603d',0,0,0,w,h,depth);
    box(group,'#ce925b',0,0,depth/2,w-8,h-8,3);
    for(const x of [-1,1]) box(group,'#af734a',x*(w/2-4),0,depth/2+2,5,h-2,3);
    bar(group,'#9a5b3b',[-w/2+6,-h/2+6,depth/2+3],[w/2-6,h/2-6,depth/2+3],5,4);
  }
  return group;
}

function skyTexture(top, horizon) {
  const key=top+horizon;
  if (!gradients.has(key)) {
    const canvas=document.createElement('canvas');
    canvas.width=4;canvas.height=256;
    const ctx=canvas.getContext('2d');
    const gradient=ctx.createLinearGradient(0,0,0,canvas.height);
    gradient.addColorStop(0,top);gradient.addColorStop(.75,horizon);gradient.addColorStop(1,horizon);
    ctx.fillStyle=gradient;ctx.fillRect(0,0,canvas.width,canvas.height);
    const texture=new THREE.CanvasTexture(canvas);
    texture.colorSpace=THREE.SRGBColorSpace;
    gradients.set(key,texture);
  }
  return gradients.get(key);
}

function shadow(group, x, y, z, radius) {
  const blob=new THREE.Mesh(sphere,shade);
  blob.position.set(x,y,z);blob.scale.set(radius,.35,radius*.66);
  group.add(blob);
  return blob;
}

export class CatapultScene {
  constructor(canvas, flightCanvas, flightKey) {
    this.canvas = canvas;
    this.flightCanvas = flightCanvas;
    this.flightContext = flightCanvas.getContext('2d');
    this.flightKey = flightKey;
    [this.aimKey, this.actualKey] = flightKey.children;
    this.screenVector = new THREE.Vector3();
    this.preview = null;
    this.renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:false});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-530,530,250,-250,1,3500);
    this.camera.position.set(530,390,1300);
    this.camera.lookAt(530,250,0);
    this.camera.updateMatrixWorld();
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.19;
    this.scene.add(new THREE.HemisphereLight('#fff6ed','#a8a3ce',2.15));
    const sun = new THREE.DirectionalLight('#ffebcf',2.5);
    sun.position.set(-220,800,625);
    this.scene.add(sun);
    this.ray = new THREE.Raycaster();
    this.aimPlane = new THREE.Plane(new THREE.Vector3(0,0,1),0);
    this.puffs = [];
    this.cow = makeCow(new THREE.Group());
    this.scene.add(this.cow);
    this.bands = [-1,1].map(sign=>({ sign, mesh:box(this.scene,'#864a38',0,0,0,5,1,5) }));
    this.resize();
    this.observer = new ResizeObserver(()=>this.resize());
    this.observer.observe(canvas);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const aspect = rect.width / rect.height;
    const width = Math.max(1060, 490 * aspect);
    const shift = Math.min(48,Math.max(0,(1.82-aspect)*155));
    this.camera.position.set(530,390+shift,1300);
    this.camera.lookAt(530,250+shift,0);
    this.camera.updateMatrixWorld();
    this.camera.left=-width/2;this.camera.right=width/2;
    this.camera.top=width/aspect/2;this.camera.bottom=-this.camera.top;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(rect.width,rect.height,false);
    const pixelRatio=this.renderer.getPixelRatio();
    this.flightWidth=rect.width;this.flightHeight=rect.height;
    this.flightCanvas.width=Math.round(rect.width*pixelRatio);
    this.flightCanvas.height=Math.round(rect.height*pixelRatio);
    this.flightContext?.setTransform(pixelRatio,0,0,pixelRatio,0,0);
  }

  worldPoint(clientX,clientY) {
    const { left, top, width, height } = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera({x:(clientX-left)*2/width-1,y:1-(clientY-top)*2/height},this.camera);
    const point=this.ray.ray.intersectPlane(this.aimPlane,new THREE.Vector3());
    return {x:point.x,y:FIELD.height-point.y};
  }

  mount(game) {
    this.preview=null;
    if (this.set) {
      this.scene.remove(this.set);
      this.set.traverse(item=>{ if(item.userData.ownGeometry) item.geometry.dispose(); });
    }
    this.puffs.forEach(({mesh})=>this.scene.remove(mesh));
    this.puffs.length=0;
    this.set=new THREE.Group();this.scene.add(this.set);
    const scene=game.level.scene;
    const [sky,horizon,far,near,grass,dirt,light] = PALETTES[scene];
    this.scene.background=skyTexture(sky,horizon);
    ball(this.set,light,839,327,-835,50,50,9);
    for(let i=0;i<7;i++){
      const x=i*218-93;
      if(scene==='ice'||scene==='night'||scene==='valley'){
        mesh(this.set,cone,far,x,80,-540-i*12,158,205+i%3*54,85);
        if(scene==='ice')mesh(this.set,cone,'#e4f0ff',x,154+i%3*22,-534-i*12,47,57+i%3*8,28);
      } else ball(this.set,far,x,46+(i%3)*22,-560-i*12,243,104+(i%3)*23,48);
      ball(this.set,near,i*220-28,45+(i%2)*17,-330-i*18,184,60+i%3*16,45);
    }
    if(scene==='night'){
      for(let i=0;i<34;i++) ball(this.set,'#ffefd2',(i*153.2)%1110,210+(i*38.9)%245,-850,1.5+i%4*.8);
    } else for(let i=0;i<5;i++){
      const x=32+i*235,y=251+(i*47)%130;
      for(let j=0;j<4;j++) ball(this.set,'#fff4e7',x+j*21,y+Math.sin(j)*11,-610,31,9+j%2*8,13);
    }
    const ground=FIELD.height-FIELD.ground;
    box(this.set,dirt,530,ground-135,-26,2200,265,490);
    box(this.set,grass,530,ground-5,-26,2200,10,490);
    box(this.set,near,530,ground-19,213,2200,16,14);
    if(scene==='canal') box(this.set,'#54a9c8',742,ground+.1,-109,359,1.5,138);
    if(scene==='ice') box(this.set,'#a8ddf2',678,ground+.1,-116,595,1.5,145);
    for(let i=0;i<44;i++){
      const x=(i*139.23)%1120-30,z=-196+(i*19.29)%125;
      ball(this.set,i%4===0?light:dirt,x,ground+.7,z,4+i%4,1.3,1.3+i%2);
    }
    for(let i=0;i<12;i++){
      const x=i*100-15, y=ground+9;
      box(this.set,'#bd9964',x,y,-111,5,21,5);
      if(i)box(this.set,'#d8b27a',x-50,y+3,-112,100,3,3);
    }
    for(const [x,z,size] of [[4,-65,1.1],[272,-158,.94],[389,-164,.7],[1066,-95,1.15],[1008,-177,.7]]) {
      mesh(this.set,cylinder,'#936746',x,ground+22*size,z,5*size,44*size,5*size);
      for(let i=0;i<3;i++){
        const tx=x+(i-1)*14*size,ty=ground+(44+i%2*14)*size;
        ball(this.set,i%2?near:grass,tx,ty,z,18*size,27*size,18*size);
        if(scene==='garden'||scene==='harvest') for(let j=0;j<3;j++)ball(this.set,scene==='garden'?'#efabc2':light,tx+(j-1)*9*size,ty+(j%2?6:-4)*size,z+14*size,3.7*size);
      }
    }
    for(let i=0;i<16;i++){
      const x=(i*139.8)%1080,z=73+(i*35.6)%93;
      if(x<195)continue;
      ball(this.set,near,x,ground+1,z,8,2,4).rotation.y=i;
      const color=scene==='ice'?'#eef3ff':i%2?'#f5b0c4':light;
      for(let j=0;j<4;j++)ball(this.set,color,x+Math.cos(j*Math.PI/2)*3.2,ground+2,z+Math.sin(j*Math.PI/2)*3.2,2.6,1.2,2.6);
      ball(this.set,'#f4bd62',x,ground+2.8,z,1.9,1.4,1.9);
    }
    this.windmill = null;
    if(scene==='valley'){
      box(this.set,'#c8aa85',433,ground+47,-149,40,95,36);
      mesh(this.set,new THREE.ConeGeometry(31,37,8),'#866a82',433,ground+110,-149,1,1,1).userData.ownGeometry=true;
      const sails = new THREE.Group();
      sails.position.set(433,ground+66,-128);
      this.set.add(sails);
      for(let i=0;i<4;i++){
        const angle=i*Math.PI/2;
        box(sails,'#ead8af',Math.sin(angle)*33,Math.cos(angle)*33,0,8,53,3).rotation.z=-angle;
      }
      this.windmill=sails;
    }
    const forkBase=[ANCHOR.x+7,FIELD.height-ANCHOR.y-13,0];
    shadow(this.set,ANCHOR.x,ground+.4,0,23);
    bar(this.set,'#905c59',[ANCHOR.x-4,ground,0],forkBase,13,13);
    for(const sign of [-1,1]){
      const tip=forkTip(sign);
      bar(this.set,'#905c59',forkBase,tip,10,10);
      ball(this.set,'#bd8272',...tip,5.5);
    }
    this.blocks=game.blocks.map(spec=>{
      const group=makeBlock(new THREE.Group(),spec);
      if(spec.support==='pivot'){
        ball(group,'#d7956a',0,0,27,8,8,4);
        ball(group,'#fff1c6',0,0,31,4,4,2);
      }
      this.set.add(group);return group;
    });
    const variant=Object.keys(PALETTES).indexOf(scene);
    this.snakes=game.snakes.map((_,i)=>{
      const group=makeSnake(new THREE.Group(),scene==='meadow'?0:variant+i);
      group.scale.setScalar(1.09);this.set.add(group);return group;
    });
    this.snakeShadows=game.snakes.map(()=>shadow(this.set,0,ground+.45,1,20));
    this.cowShadow=shadow(this.set,0,ground+.48,1,24);
    this.queued=Array.from({length:game.stock-1},(_,i)=>{
      const group=makeCow(new THREE.Group(),true);
      group.position.set(23+i*26,ground+11,55);group.scale.setScalar(.45);
      this.set.add(group);return group;
    });
  }

  poof(x,y) {
    if(reducedMotion)return;
    for(let i=0;i<6;i++) {
      const mesh=ball(this.scene,i%2?'#fff3bb':'#a2cf71',x,FIELD.height-y,22,3+i%3);
      this.puffs.push({mesh,angle:i*Math.PI/3,t:0});
    }
  }

  worldToScreen(point) {
    const p=this.screenVector.set(point.x,FIELD.height-point.y,0).project(this.camera);
    return { x:(p.x+1)*this.flightWidth/2, y:(1-p.y)*this.flightHeight/2 };
  }

  drawFlight(game,pull,showAim) {
    const ctx=this.flightContext;
    if(!ctx||!this.flightWidth)return;
    ctx.clearRect(0,0,this.flightWidth,this.flightHeight);
    if(!showAim)this.preview=null;
    else if(!this.preview||this.preview.x!==pull.x||this.preview.y!==pull.y){
      this.preview={x:pull.x,y:pull.y,...game.aimGuide(pull)};
    }
    const aim=this.preview, actual=game.shotTrail.length>1;
    this.aimKey.hidden=!aim;
    this.actualKey.hidden=!actual;
    this.flightKey.hidden=!aim&&!actual;
    const aimText=aim?.hit?'预计轨迹 · 首碰':'预计轨迹';
    if(this.aimKey.lastElementChild.textContent!==aimText)this.aimKey.lastElementChild.textContent=aimText;
    const actualText=game.state==='flying'?'实飞轨迹':'上次实飞';
    if(this.actualKey.lastElementChild.textContent!==actualText)this.actualKey.lastElementChild.textContent=actualText;
    const narrow=this.flightWidth<500;
    ctx.lineCap='round';ctx.lineJoin='round';
    const stroke=(points,dashes,outline,color,width)=>{
      if(points.length<2)return;
      ctx.beginPath();
      for(const [i,point] of points.entries()){
        const {x,y}=this.worldToScreen(point);
        if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
      ctx.setLineDash(dashes);
      ctx.strokeStyle=outline;ctx.lineWidth=width+2;ctx.stroke();
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    };
    if(actual)stroke(game.shotTrail,narrow?[1,6]:[1,8],'#3a4575b0','#cfebffa8',narrow?1.5:2);
    if(aim)stroke(aim.points,narrow?[4,6]:[7,8],'#4d3868','#ffe285',narrow?2:2.8);
    if(aim?.hit){
      const {x,y}=this.worldToScreen(aim.hit);
      ctx.setLineDash([]);
      ctx.beginPath();ctx.arc(x,y,narrow?5:7,0,Math.PI*2);
      ctx.fillStyle='#ffe285';ctx.fill();
      ctx.strokeStyle='#4d3868';ctx.lineWidth=narrow?1.7:2.3;ctx.stroke();
      ctx.beginPath();ctx.arc(x,y,narrow?1.5:2,0,Math.PI*2);
      ctx.fillStyle='#4d3868';ctx.fill();
    }
  }

  draw(game,pull,showAim,dt) {
    const sync=(mesh,body)=>{mesh.position.set(body.position.x,FIELD.height-body.position.y,0);mesh.rotation.z=-body.angle;};
    this.blocks.forEach((item,index)=>sync(item,game.blocks[index].body));
    this.age=(this.age||0)+dt;
    this.snakes.forEach((item,index)=>{
      const { body,cleared }=game.snakes[index];
      item.visible=!cleared;sync(item,body);
      item.userData.head.rotation.z=game.state==='ready'&&!reducedMotion ? Math.sin(this.age*2+index)*.045 : 0;
      const blob=this.snakeShadows[index];
      blob.visible=!cleared&&body.position.y>FIELD.ground-45;
      blob.position.x=body.position.x;
    });
    this.queued.forEach((item,index)=>{item.visible=index<game.remaining-(game.state==='ready'?1:0);});
    this.cow.visible=game.state==='ready'||Boolean(game.cow);
    if(game.cow)sync(this.cow,game.cow);
    else{
      const start=shotOrigin(pull);
      this.cow.position.set(start.x,FIELD.height-start.y,3);this.cow.rotation.z=0;
    }
    this.cowShadow.visible=this.cow.visible;
    this.cowShadow.position.x=this.cow.position.x;
    this.cowShadow.scale.x=Math.max(8,26-(this.cow.position.y-72)*.08);
    this.cow.userData.head.rotation.z=showAim?-.14:0;
    const tension=showAim?Math.min(.15,Math.hypot(pull.x,pull.y)/750):0;
    this.cow.scale.set(1.12+tension,1.12-tension,1.1);
    for(const {sign,mesh} of this.bands){
      const from=new THREE.Vector3(...forkTip(sign));
      const to=game.state==='ready' ? this.cow.position.clone().add(new THREE.Vector3(-8,-3,sign*8)) : new THREE.Vector3(ANCHOR.x-6,FIELD.height-ANCHOR.y-12,0);
      mesh.position.copy(from).lerp(to,.5);
      mesh.scale.y=from.distanceTo(to);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),to.sub(from).normalize());
    }
    this.puffs=this.puffs.filter(puff=>{
      puff.t+=dt;
      if(puff.t>.47){this.scene.remove(puff.mesh);return false;}
      puff.mesh.position.x+=Math.cos(puff.angle)*dt*85;
      puff.mesh.position.y+=Math.sin(puff.angle)*dt*85;
      puff.mesh.scale.multiplyScalar(Math.exp(-dt*3));return true;
    });
    if(this.windmill&&!reducedMotion)this.windmill.rotation.z+=dt*.36;
    this.renderer.render(this.scene,this.camera);
    this.drawFlight(game,pull,showAim);
  }
}
