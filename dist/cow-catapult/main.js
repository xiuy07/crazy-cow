import { CatapultGame, DIFFICULTIES, LEVELS, MAX_PULL, STEP, pullVector, shotOrigin } from './game.js?v=3';
import { CatapultScene } from './scene.js?v=3';

const $ = id => document.getElementById(id);
const stage = $('stage');
const canvas = $('scene');
const angleInput = $('angle');
const powerInput = $('power');
const storageKey = 'crazy-cow-catapult-v1';
let best = Object.create(null);
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) best = saved;
} catch {}
let difficulty = 'normal', levelIndex = 0;
let pointer = null, dragPull = {x:0,y:0}, preview = false;
let game, view, audio, sound = true, graphicsLost = false;

function play(type) {
  if (!audio || !sound) return;
  const notes = { launch:[344,158], impact:[149], snake:[440,682], won:[392,523,659], lost:[262,196] }[type];
  if (!notes) return;
  notes.forEach((frequency,index)=>{
    const start=audio.currentTime+index*.09, oscillator=audio.createOscillator(), gain=audio.createGain();
    oscillator.frequency.setValueAtTime(frequency,start);
    oscillator.frequency.exponentialRampToValueAtTime(frequency*(type==='impact'?.53:1.06),start+.09);
    gain.gain.setValueAtTime(.024,start);gain.gain.exponentialRampToValueAtTime(.001,start+.14);
    oscillator.connect(gain);gain.connect(audio.destination);
    oscillator.start(start);oscillator.stop(start+.14);
  });
}

function audioOn() {
  if (!sound) return;
  try { audio ||= new (window.AudioContext || window.webkitAudioContext)();audio.resume().catch(()=>{}); } catch {}
}

const bestKey = index => difficulty + '-' + index;
const stageNumber = index => String(index + 1).padStart(2, '0');
function updateLevels() {
  let cleared = 0;
  Array.from($('levels').children).forEach((button,index)=>{
    if (index === levelIndex) button.setAttribute('aria-current','step');
    else button.removeAttribute('aria-current');
    const stars = Number(best[bestKey(index)]);
    const earned = Number.isInteger(stars) && stars >= 1 && stars <= 3;
    button.lastElementChild.textContent = earned ? '★'.repeat(stars) : '';
    button.setAttribute('aria-label', earned ? `${LEVELS[index].name}，${stars} 星` : LEVELS[index].name);
    if (earned) cleared++;
  });
  $('clear-count').textContent = `${cleared} / ${LEVELS.length}`;
  $('clear-count').setAttribute('aria-label', `已通关 ${cleared} / ${LEVELS.length}`);
}

function readAim() {
  const angle = Number(angleInput.value)*Math.PI/180;
  const distance = Number(powerInput.value)*MAX_PULL/100;
  return {x:-Math.cos(angle)*distance,y:Math.sin(angle)*distance};
}

function displayAim() {
  $('angle-value').textContent=angleInput.value+'°';
  $('power-value').textContent=powerInput.value+'%';
}

function resetPointer() {
  const id = pointer?.id;
  pointer=null;
  dragPull={x:0,y:0};
  stage.dataset.dragging='false';
  if (id != null && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
}

function updateStatus() {
  stage.dataset.state=game.state;
  $('stock').textContent=game.remaining;
  $('snakes').textContent=game.snakesLeft;
  const ready=game.state==='ready'&&!graphicsLost;
  for(const control of [angleInput,powerInput,$('launch')]) control.disabled=!ready;
  $('tip').hidden=!ready;
  const ended=game.state==='won'||game.state==='lost';
  $('result').hidden=!ended;
  if (!ended) return;
  const won=game.state==='won', next=won&&levelIndex+1<LEVELS.length;
  $('stars').textContent=won?'★'.repeat(game.stars)+'☆'.repeat(3-game.stars):'';
  $('stars').hidden=!won;
  $('result-title').textContent=won?'这一关拿下了！':'这回小蛇躲过去了';
  $('result-detail').textContent=won?`用了 ${game.shots} 头奶牛，获得 ${game.stars} 星。`:`还剩 ${game.snakesLeft} 条小蛇。试试换个角度。`;
  $('next').hidden=!next;
}

function start(index=levelIndex) {
  resetPointer();
  if (graphicsLost) return;
  levelIndex=index;
  game=new CatapultGame(window.Matter,index,difficulty);
  view.mount(game);
  preview=false;
  angleInput.value='12';powerInput.value='85';
  displayAim();
  updateLevels();
  $('stage-index').textContent = stageNumber(index);
  $('stage-name').textContent = game.level.name;
  $('hint').textContent=game.level.note;
  $('announce').textContent=`${game.level.name}，${DIFFICULTIES[difficulty].name}难度。`;
  updateStatus();
  view.draw(game,{x:0,y:0},false,0);
}

function launch(pull=readAim()) {
  if (!game || graphicsLost) return;
  audioOn();
  if (game.launch(pull.x,pull.y)) {
    preview=false;
    updateStatus();
  }
}

function syncDraggedAim() {
  const angle=Math.atan2(dragPull.y,-dragPull.x)*180/Math.PI;
  angleInput.value=String(Math.round(angle));
  powerInput.value=String(Math.round(Math.hypot(dragPull.x,dragPull.y)/MAX_PULL*100));
  displayAim();
}

for(const event of ['contextmenu','selectstart','dragstart']) {
  document.querySelector('.game').addEventListener(event,e=>e.preventDefault());
}
canvas.addEventListener('pointerdown',event=>{
  if (pointer || game?.state!=='ready' || event.button!==0 || graphicsLost) return;
  const point=view.worldPoint(event.clientX,event.clientY);
  const current=preview?readAim():{x:0,y:0};
  const tolerance=event.pointerType==='touch'?59:44;
  const distance=(pull)=>{
    const start=shotOrigin(pull);
    return Math.hypot(point.x-start.x,point.y-start.y);
  };
  if (Math.min(distance(current),distance({x:0,y:0}))>tolerance) return;
  event.preventDefault();
  const initial=distance(current)<=distance({x:0,y:0})?current:{x:0,y:0};
  pointer={id:event.pointerId,start:point,initial,moved:false};
  dragPull=initial;
  preview=false;
  stage.dataset.dragging='true';
  canvas.setPointerCapture(event.pointerId);
});
function updateDrag(event) {
  const point=view.worldPoint(event.clientX,event.clientY);
  const dx=point.x-pointer.start.x, dy=point.y-pointer.start.y;
  if (Math.hypot(dx,dy)>4) pointer.moved=true;
  dragPull=pullVector(pointer.initial.x+dx,pointer.initial.y+dy);
  if (pointer.moved) syncDraggedAim();
}
canvas.addEventListener('pointermove',event=>{if(pointer?.id===event.pointerId)updateDrag(event);});
canvas.addEventListener('pointerup',event=>{
  if(pointer?.id!==event.pointerId) return;
  updateDrag(event);
  const aim=dragPull, shouldLaunch=pointer.moved;
  resetPointer();
  if(shouldLaunch)launch(aim);
});
for(const name of ['pointercancel','lostpointercapture']) {
  canvas.addEventListener(name,event=>{if(pointer?.id===event.pointerId)resetPointer();});
}
window.addEventListener('blur', resetPointer);
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetPointer();});

for(const control of [angleInput,powerInput]) control.addEventListener('input',()=>{preview=true;displayAim();});
window.addEventListener('keydown',event=>{
  if(graphicsLost||game?.state!=='ready'||pointer||event.altKey||event.ctrlKey||event.metaKey||event.target.closest?.('button,input,select,a')) return;
  const controls={ArrowUp:[angleInput,2],ArrowDown:[angleInput,-2],ArrowLeft:[powerInput,-3],ArrowRight:[powerInput,3]};
  if(event.code!=='Space'&&!controls[event.code])return;
  event.preventDefault();
  if(event.code==='Space'){if(!event.repeat)launch();return;}
  const [input,increment]=controls[event.code];
  input.value=String(Number(input.value)+increment);preview=true;displayAim();
});

canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault();graphicsLost=true;resetPointer();$('error').hidden=false;updateStatus();
});
canvas.addEventListener('webglcontextrestored',()=>{
  graphicsLost=false;$('error').hidden=true;updateStatus();
});

function consumeEvents() {
  for(const event of game.events.splice(0)) {
    if(event.type==='snake') {
      view.poof(event.x,event.y);
      $('announce').textContent=`击中小蛇，还剩 ${game.snakesLeft} 条。`;
      updateStatus();
    }
    if(event.type==='won') {
      const key=bestKey(levelIndex);
      best[key]=Math.max(game.stars,Number(best[key])||0);
      try{localStorage.setItem(storageKey,JSON.stringify(best));}catch{}
      updateLevels();updateStatus();
      ($('next').hidden?$('again'):$('next')).focus();
      $('announce').textContent=$('result-detail').textContent;
    }
    if(event.type==='ready') updateStatus();
    if(event.type==='lost') {updateStatus();$('again').focus();$('announce').textContent=$('result-detail').textContent;}
    play(event.type);
  }
}

function setupControls() {
  LEVELS.forEach((level,index)=>{
    const button=document.createElement('button');
    const thumbnail=document.createElement('span');
    const label=document.createElement('span');
    const score=document.createElement('span');
    thumbnail.className='level-thumbnail';
    thumbnail.setAttribute('aria-hidden','true');
    thumbnail.textContent=stageNumber(index);
    label.className='level-name';
    label.textContent=level.name;
    score.className='earned';
    score.setAttribute('aria-hidden','true');
    button.type='button';
    button.append(thumbnail,label,score);
    button.addEventListener('click',()=>{
      start(index);
      if (matchMedia('(max-width:650px) and (orientation:portrait)').matches) stage.focus();
    });
    $('levels').append(button);
  });
  $('difficulty').addEventListener('change',event=>{difficulty=event.target.value;start();});
  $('launch').addEventListener('click',()=>launch());
  for(const id of ['again','reset'])$(id).addEventListener('click',()=>{start();if(id==='again')$('launch').focus();});
  $('next').addEventListener('click',()=>{start(levelIndex+1);$('launch').focus();});
  $('sound').addEventListener('click',()=>{
    sound=!sound;
    $('sound').setAttribute('aria-pressed',String(sound));
    $('sound').textContent=sound?'音效开启':'音效关闭';
    if(sound)audioOn();
  });
}

try {
  view=new CatapultScene(canvas,$('flight-overlay'),$('flight-key'));
  setupControls();
  start();
  let previous=performance.now(),carry=0;
  function frame(now) {
    const time=Math.min(48,Math.max(0,now-previous));
    previous=now;
    if(!graphicsLost&&!document.hidden){
      carry+=time;
      while(carry>=STEP){game.step();carry-=STEP;}
      consumeEvents();
      const activeAim=pointer?dragPull:preview?readAim():{x:0,y:0};
      view.draw(game,activeAim,game.state==='ready'&&activeAim.x<=-12,time/1000);
    } else carry=0;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
} catch(error) {
  console.error('Unable to start Cow Catapult',error);
  $('error').hidden=false;
  for(const id of ['angle','power','launch','reset','difficulty'])$(id).disabled=true;
}
