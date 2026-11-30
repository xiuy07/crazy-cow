import * as THREE from '../vendor/three.module.js';
import { ANCHOR, FIELD, trajectory } from './game.js?v=1';

const PALETTES = {
  meadow: ['#a5d9df','#7eb8ad','#83b879','#98bc64','#628b47','#e9d18a'],
  harvest: ['#f2cc9d','#d4a583','#c7a362','#c3ae5d','#9a8950','#f5dc8b'],
  valley: ['#c4c7e8','#a1a6c3','#9596b3','#98a975','#74855c','#e3ca92'],
};
const sphere = new THREE.SphereGeometry(1, 18, 12);
const cube = new THREE.BoxGeometry(1,1,1);
const cylinder = new THREE.CylinderGeometry(1,1,1,12);
const materials = new Map();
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

function makeCow(group) {
  const cream='#fff5dc', ink='#393736', pink='#eb9b97';
  ball(group,cream,-4,-1,0,19,15,14);
  ball(group,ink,-12,3,10,9,9,5);ball(group,ink,5,-6,11,6,6,4);
  for(const x of [-12,6]) for(const z of [-7,7]) {
    ball(group,cream,x,-11,z,4,6,4);ball(group,ink,x+1,-17,z,4,3,4.5);
  }
  ball(group,cream,10,7,9,13,13,12);
  ball(group,pink,17,1,17,12,7,8);
  for(const x of [14,23]) ball(group,'#ad605b',x,2,23,1.6,1.5,1.7);
  for(const [x,z] of [[7,18],[18,17]]) {
    ball(group,'#302921',x,10,z,2.6,3.1,2.4);ball(group,'#ffffff',x-.7,11,z+1.8,1,1,1);
  }
  ball(group,cream,-1,12,12,6,3,4).rotation.z=.45;
  ball(group,pink,-2,12,15,4,1.6,1.6);
  ball(group,'#e9c37d',3,19,10,3.2,5,3);ball(group,'#e9c37d',16,19,6,3,4.5,3);
  bar(group,ink,[-17,0,-2],[-26,8,-1],2.5);
  ball(group,ink,-27,8,-1,3.4);
  return group;
}

function makeSnake(group) {
  const dark='#32684a', green='#5aaa64';
  ball(group,dark,1,-11,1,20,8,10);
  ball(group,green,-3,-7,6,15,7,10);
  ball(group,'#8ec875',5,-3,11,12,6,8);
  ball(group,green,-4,8,11,13,12,10);
  ball(group,'#a5d278',-8,3,17,11,5,7);
  for(const x of [-11,0]) {
    ball(group,'#fff1b4',x,10,19,3.6,4.3,2.7);ball(group,'#232d26',x-1,10,21,1.5,2.6,1.3);
  }
  box(group,'#cf6e65',-12,1,23,8,1.7,2);
  return group;
}

function makeBlock(group,{w,h,material}) {
  const depth=38;
  if (material === 'stone') {
    box(group,'#89929f',0,0,0,w,h,depth);
    box(group,'#b3bac3',0,h/2-4,depth/2,w-3,5,3);
    bar(group,'#667480',[-w*.3,h*.12,depth/2+1],[w*.25,h*.15,depth/2+1],2);
    bar(group,'#667480',[w*.12,-h*.38,depth/2+1],[-w*.14,-h*.18,depth/2+1],2);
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

export class CatapultScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({canvas, antialias:true, alpha:false});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-530,530,250,-250,1,3500);
    this.camera.position.set(530,390,1300);
    this.camera.lookAt(530,250,0);
    this.camera.updateMatrixWorld();
    this.scene.add(new THREE.HemisphereLight('#fff8da','#9faead',2.05));
    const sun = new THREE.DirectionalLight('#fff1c8',2.35);
    sun.position.set(-160,800,450);
    this.scene.add(sun);
    this.ray = new THREE.Raycaster();
    this.aimPlane = new THREE.Plane(new THREE.Vector3(0,0,1),0);
    this.puffs = [];
    this.trail = [];
    this.dots = Array.from({length:27},()=>ball(this.scene,'#fff8dd',0,0,4,3.2));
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
    this.camera.left=-width/2;this.camera.right=width/2;
    this.camera.top=width/aspect/2;this.camera.bottom=-this.camera.top;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(rect.width,rect.height,false);
  }

  worldPoint(clientX,clientY) {
    const { left, top, width, height } = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera({x:(clientX-left)*2/width-1,y:1-(clientY-top)*2/height},this.camera);
    const point=this.ray.ray.intersectPlane(this.aimPlane,new THREE.Vector3());
    return {x:point.x,y:FIELD.height-point.y};
  }

  mount(game) {
    if (this.set) {
      this.scene.remove(this.set);
      this.set.traverse(item=>{ if(item.userData.ownGeometry) item.geometry.dispose(); });
    }
    this.puffs.forEach(({mesh})=>this.scene.remove(mesh));
    this.puffs.length=0;
    this.set=new THREE.Group();this.scene.add(this.set);
    const [sky,far,near,grass,dirt,light] = PALETTES[game.level.scene];
    this.scene.background=new THREE.Color(sky);
    for(let i=0;i<7;i++){
      ball(this.set,far,i*218-93,71+(i%3)*15,-560-i*12,245,97+(i%3)*25,36);
      ball(this.set,near,i*212-31,60+(i%2)*12,-330-i*18,176,65+i%3*13,34);
    }
    for(let i=0;i<5;i++){
      const x=65+i*242,y=280+(i*29)%115;
      for(let j=0;j<4;j++) ball(this.set,'#fbf4df',x+j*24,y+Math.sin(j)*11,-610,31,10+j%2*6,13);
    }
    const ground=FIELD.height-FIELD.ground;
    box(this.set,dirt,530,ground-135,-26,1680,265,490);
    box(this.set,grass,530,ground-5,-26,1300,10,490);
    for(let i=0;i<44;i++){
      const x=(i*139.23)%1120-30,z=-196+(i*19.29)%125;
      ball(this.set,i%4===0?light:dirt,x,ground+.7,z,4+i%4,1.3,1.3+i%2);
    }
    for(let i=0;i<12;i++){
      const x=i*100-15, y=ground+9;
      box(this.set,'#bd9964',x,y,-111,5,21,5);
      if(i)box(this.set,'#d8b27a',x-50,y+3,-112,100,3,3);
    }
    for(const [x,z,size] of [[4,-65,1.1],[390,-139,.7],[508,-103,.72],[1066,-95,1.15]]) {
      mesh(this.set,cylinder,'#936746',x,ground+22*size,z,5*size,44*size,5*size);
      for(let i=0;i<3;i++)ball(this.set,i%2?near:grass,x+(i-1)*13*size,ground+(43+i%2*11)*size,z,18*size,24*size,15*size);
    }
    this.windmill = null;
    if(game.level.scene==='valley'){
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
    bar(this.set,'#8e533a',[ANCHOR.x-4,ground,0],forkBase,13,13);
    for(const sign of [-1,1]){
      const tip=forkTip(sign);
      bar(this.set,'#8e533a',forkBase,tip,10,10);
      ball(this.set,'#b57049',...tip,5.5);
    }
    this.blocks=game.blocks.map(spec=>{const group=makeBlock(new THREE.Group(),spec);this.set.add(group);return group;});
    this.snakes=game.snakes.map(()=>{const group=makeSnake(new THREE.Group());this.set.add(group);return group;});
    this.queued=Array.from({length:game.stock-1},(_,i)=>{
      const group=makeCow(new THREE.Group());group.position.set(29+i*25,ground+14,55);group.scale.setScalar(.47);this.set.add(group);return group;
    });
  }

  poof(x,y) {
    if(reducedMotion)return;
    for(let i=0;i<6;i++) {
      const mesh=ball(this.scene,i%2?'#fff3bb':'#a2cf71',x,FIELD.height-y,22,3+i%3);
      this.puffs.push({mesh,angle:i*Math.PI/3,t:0});
    }
  }

  draw(game,pull,showAim,dt) {
    const sync=(mesh,body)=>{mesh.position.set(body.position.x,FIELD.height-body.position.y,0);mesh.rotation.z=-body.angle;};
    this.blocks.forEach((item,index)=>sync(item,game.blocks[index].body));
    this.snakes.forEach((item,index)=>{item.visible=!game.snakes[index].cleared;sync(item,game.snakes[index].body);});
    this.queued.forEach((item,index)=>{item.visible=index<game.remaining-(game.state==='ready'?1:0);});
    this.cow.visible=game.state==='ready'||Boolean(game.cow);
    if(game.cow)sync(this.cow,game.cow);
    else{this.cow.position.set(ANCHOR.x+pull.x,FIELD.height-ANCHOR.y-pull.y,3);this.cow.rotation.z=0;}
    for(const {sign,mesh} of this.bands){
      const from=new THREE.Vector3(...forkTip(sign));
      const to=game.state==='ready' ? this.cow.position.clone().add(new THREE.Vector3(-8,-3,sign*8)) : new THREE.Vector3(ANCHOR.x-6,FIELD.height-ANCHOR.y-12,0);
      mesh.position.copy(from).lerp(to,.5);
      mesh.scale.y=from.distanceTo(to);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),to.sub(from).normalize());
    }
    this.trail.length=0;
    if(showAim)trajectory(pull,game.rules.guides,this.trail);
    this.dots.forEach((dot,i)=>{
      const point=this.trail[i];dot.visible=Boolean(point);
      if(point)dot.position.set(point.x,FIELD.height-point.y,3);
    });
    this.puffs=this.puffs.filter(puff=>{
      puff.t+=dt;
      if(puff.t>.47){this.scene.remove(puff.mesh);return false;}
      puff.mesh.position.x+=Math.cos(puff.angle)*dt*85;
      puff.mesh.position.y+=Math.sin(puff.angle)*dt*85;
      puff.mesh.scale.multiplyScalar(Math.exp(-dt*3));return true;
    });
    if(this.windmill&&!reducedMotion)this.windmill.rotation.z+=dt*.36;
    this.renderer.render(this.scene,this.camera);
  }
}
