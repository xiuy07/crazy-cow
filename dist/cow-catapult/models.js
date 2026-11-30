import * as THREE from '../vendor/three.module.js';

const sphere = new THREE.SphereGeometry(1, 22, 14);
const materials = new Map();
const tubes = new Map();
const patches = new Map();

function piece(parent, geometry, color, roughness = .7) {
  const key = color + roughness;
  if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness }));
  const mesh = new THREE.Mesh(geometry, materials.get(key));
  parent.add(mesh);
  return mesh;
}

function oval(parent, color, x, y, z, w, h = w, d = w, roughness = .7) {
  const mesh = piece(parent, sphere, color, roughness);
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  return mesh;
}

function cord(parent, color, points, radius, taper = 1) {
  const key = JSON.stringify([points, radius, taper]);
  if (!tubes.has(key)) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    const segments = 28, sides = 9;
    const geometry = new THREE.TubeGeometry(curve, segments, radius, sides);
    if (taper !== 1) {
      const positions = geometry.attributes.position;
      const vertex = new THREE.Vector3();
      for (let i = 0; i <= segments; i++) {
        const center = curve.getPointAt(i / segments);
        for (let j = 0; j <= sides; j++) {
          const index = i * (sides + 1) + j;
          vertex.fromBufferAttribute(positions, index).lerp(center, (1 - taper) * i / segments);
          positions.setXYZ(index, vertex.x, vertex.y, vertex.z);
        }
      }
      geometry.computeVertexNormals();
    }
    tubes.set(key, geometry);
  }
  return piece(parent, tubes.get(key), color);
}

// Put each spot directly on its curved surface, with a subtly irregular edge.
function spot(parent, color, x, y, w, h, rx, ry, rz) {
  const key = [x,y,w,h,rx,ry,rz].join();
  if (!patches.has(key)) {
    const positions = [], indices = [], rings = 5, sides = 26;
    for (let ring = 0; ring <= rings; ring++) {
      for (let i = 0; i <= sides; i++) {
        const angle = i * Math.PI * 2 / sides;
        const scale = (ring / rings) * (1 + .13 * Math.sin(angle * 3 + .4) + .10 * Math.cos(angle * 5));
        const px = x + w * Math.cos(angle) * scale;
        const py = y + h * Math.sin(angle) * scale;
        const z = rz * Math.sqrt(Math.max(0, 1 - (px/rx)**2 - (py/ry)**2));
        positions.push(px, py, z + .13);
        if (ring && i < sides) {
          const index = ring * (sides + 1) + i, inner = index - sides - 1;
          indices.push(inner, index, index + 1, inner, index + 1, inner + 1);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    patches.set(key, geometry);
  }
  return piece(parent, patches.get(key), color);
}

function brightEye(parent, x, y, z, scale, gaze) {
  oval(parent, '#fffaf2', x, y, z, 4.2*scale, 5.1*scale, 2.9*scale, .46);
  oval(parent, '#553c46', x+gaze, y-.25, z+2.15*scale, 2.6*scale, 3.45*scale, 1.65*scale, .3);
  oval(parent, '#2e2739', x+gaze+.13, y-.25, z+3.35*scale, 1.55*scale, 2.55*scale, .8*scale, .25);
  oval(parent, '#fffdf5', x+gaze-.56*scale, y+1.05*scale, z+4.06*scale, .76*scale, .93*scale, .45*scale, .2);
}

export function makeCow(group, compact = false) {
  const cream='#fff1db', cocoa='#4e393c', pink='#ec8b99';
  const body=new THREE.Group();
  body.position.set(-6,-3,0);
  group.add(body);
  oval(body,cream,0,0,0,20,16.8,15.4);
  spot(body,cocoa,-9,2,6,9,20,16.8,15.4);
  spot(body,cocoa,5,-7,5.5,4.7,20,16.8,15.4);
  const legs = compact ? [[-14,7],[4,8]] : [[-14,-7],[4,-7],[-14,8],[4,8]];
  for (const [x,z] of legs) {
    oval(group,cream,x,-13.5,z,4.4,7.2,4.5);
    oval(group,cocoa,x+.9,-18.4,z+.5,4.8,3.1,4.8);
  }
  cord(group,cocoa,[[-23,-2,-2],[-28,0,-1],[-30,5,0],[-28,8,1]],1.55,.45);
  oval(group,cocoa,-28,8,1,2.9,3.2,2.6);
  const head = new THREE.Group();
  head.position.set(9,4.5,6.3);
  group.add(head);
  group.userData.head=head;
  oval(head,'#508af0',-2,-7,3,13,4.5,11);
  oval(head,'#ffc964',1,-10.5,13.4,3.4,3.8,2.8,.32);
  for(const [x,tilt] of [[-14,.45],[14,-.5]]) {
    oval(head,cocoa,x,6,1.3,7.8,4.7,5).rotation.z=tilt;
    oval(head,'#f7b1b8',x,6,5.7,5,2.6,1.4).rotation.z=tilt;
  }
  for(const x of [-8,7]) {
    cord(head,'#d9ab6d',[[x,10,1],[x*1.13,15.5,1],[x*1.43,17.4,1.5]],3,.12);
  }
  oval(head,cream,0,0,0,15,13.2,13);
  spot(head,cocoa,-7,6,5.4,5,15,13.2,13);
  brightEye(head,-6.5,3.5,12,1, .65);
  brightEye(head,5.9,3.9,12,1.04,.9);
  oval(head,'#f6a7a9',-10,-1.5,11.7,2.8,1.45,1.2);
  oval(head,'#f6a7a9',10.7,-1.3,11,2.65,1.4,1.3);
  oval(head,pink,2,-4.5,13,12.3,7.2,6.8,.56);
  oval(head,'#b45669',-2,-3.7,19.1,1.6,1.05,.75);
  oval(head,'#b45669',7.3,-3.6,19.1,1.6,1.05,.75);
  cord(head,'#b45669',[[1,-7.1,19],[3.1,-8.3,19],[5.3,-7.3,19]],.63);
  head.rotation.y=.24;
  return group;
}

const snakeColors = [
  ['#439c75','#78c98e','#f3da9b','#296c62'],
  ['#557cd3','#82b0f1','#f5d5ac','#354c98'],
  ['#9a6dca','#bc90e3','#ffe0aa','#633f86'],
  ['#c1764f','#e7a16f','#ffe2ac','#8f4e40'],
];

export function makeSnake(group, variant) {
  const [green,mint,belly,dark]=snakeColors[variant%snakeColors.length];
  cord(group,green,[[-4,2,2],[-6,-8,5],[-14,-12,10],[-6,-14,14],[11,-13,11],[16,-10,5],[4,-9,1],[-12,-9,-3],[-20,-6,-1],[-25,1,2]],6.6,.18);
  cord(group,mint,[[-5,-3,7],[-9,-8,10],[-10,-12,15],[0,-14,19],[11,-12,15]],1.8,.55);
  for(const [x,y,z] of [[-6,-12,18],[1,-12,19],[8,-12,17],[14,-10,12]]) oval(group,dark,x,y,z,1.4,1.25,1.4);
  cord(group,green,[[-8,-10,5],[-5,-5,9],[-3,0,10],[-6,8,10]],6.1);
  oval(group,belly,-5,-2,14.4,5.4,8.4,2.5);
  for (const y of [-6,-3,0]) oval(group,'#c4a86d',-4.8,y,16.7,3.5,.47,.5);
  const head=new THREE.Group();
  head.position.set(-5,8,11);
  group.add(head);
  group.userData.head=head;
  oval(head,green,0,0,0,13,10.6,10.4);
  oval(head,mint,-4.5,5,5,6.4,4.2,3.5);
  oval(head,belly,-1,-4.4,6.1,10.5,5.6,6);
  brightEye(head,-6.4,2,9.7,1,-.45);
  brightEye(head,5.3,2.2,9.5,1.02,-.56);
  oval(head,'#edaa9b',-8,-2.8,10.7,2.45,1.28,1.2);
  oval(head,'#edaa9b',7.1,-2.7,10.5,2.35,1.25,1.2);
  cord(head,dark,[[-4.3,-5.4,11.65],[-.8,-7.1,12],[3,-5.4,11.5]],.69);
  oval(head,dark,-2.4,-3.9,12,.59,.55,.4);
  oval(head,dark,.3,-3.9,12,.58,.55,.4);
  head.rotation.y=-.14;
  return group;
}
