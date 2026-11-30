import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { CatapultGame, FIELD, MAX_PULL } from '../dist/cow-catapult/game.js';

const aim = (angle, power) => {
  const radians=angle*Math.PI/180, distance=power*MAX_PULL/100;
  return {x:-Math.cos(radians)*distance,y:Math.sin(radians)*distance};
};

function fire(game, angle, power) {
  const pull=aim(angle,power);
  assert.ok(game.launch(pull.x,pull.y));
  for(let tick=0;tick<800&&game.state==='flying';tick++)game.step();
  assert.notEqual(game.state,'flying');
}

test('七关在硬核难度均可通过真实发射和碰撞完成',()=>{
  const solutions=[[[4,99]],[[0,89]],[[12,95],[20,85]],[[17,100],[3,76]],[[8,90]],[[17,94]],[[17,96],[-5,62]]];
  for(const [index,shots] of solutions.entries()){
    const game=new CatapultGame(Matter,index,'hard');
    for(const [angle,power] of shots)fire(game,angle,power);
    assert.equal(game.state,'won',game.level.name);
    assert.equal(game.snakesLeft,0);
    assert.equal(game.stars,3);
    assert.equal(game.events.filter(event=>event.type==='snake').length,game.level.snakes.length);
  }
});

test('苗圃弹板受到撞击后会抬升奶牛，冰湖接触使用低摩擦',()=>{
  const garden=new CatapultGame(Matter,3,'normal'), ice=new CatapultGame(Matter,4,'normal');
  const spring=garden.blocks.find(item=>item.material==='spring').body;
  const iceBodies=ice.blocks.filter(item=>item.material==='ice').map(item=>item.body);
  let springHit=false, reflected=false, iceFriction;
  Matter.Events.on(garden.engine,'collisionStart',({pairs})=>{
    springHit ||= pairs.some(pair=>[pair.bodyA,pair.bodyB].includes(spring)&&[pair.bodyA,pair.bodyB].includes(garden.cow));
  });
  Matter.Events.on(ice.engine,'collisionStart',({pairs})=>{
    const slide=pairs.find(pair=>[pair.bodyA,pair.bodyB].includes(ice.cow)&&[pair.bodyA,pair.bodyB].some(body=>iceBodies.includes(body)));
    if(slide)iceFriction=slide.friction;
  });
  const gardenAim=aim(4,90);
  assert.ok(garden.launch(gardenAim.x,gardenAim.y));
  for(let tick=0;tick<800&&garden.state==='flying';tick++){
    garden.step();
    if(springHit&&garden.cow?.velocity.y<-3)reflected=true;
  }
  assert.equal(reflected,true);
  fire(ice,8,90);
  assert.ok(iceFriction>0&&iceFriction<.02);
});

test('水渠木桥碰撞后转动，同时保留在中心支点',()=>{
  const game=new CatapultGame(Matter,5,'normal');
  const bridge=game.blocks.find(item=>item.support==='pivot');
  const pull=aim(17,94);
  assert.ok(game.launch(pull.x,pull.y));
  let maxAngle=0;
  for(let tick=0;tick<800&&game.state==='flying';tick++){
    game.step();
    maxAngle=Math.max(maxAngle,Math.abs(bridge.body.angle));
    assert.ok(Math.hypot(bridge.body.position.x-bridge.x,bridge.body.position.y-bridge.y)<2);
  }
  assert.ok(maxAngle>.16);
});

test('陡角发射的预测延伸到首次碰撞，和真实飞行轨迹吻合',()=>{
  const game=new CatapultGame(Matter,0,'normal'),pull=aim(70,100);
  const {points,hit}=game.aimGuide(pull);
  assert.ok(points[0].y<=FIELD.ground-22);
  assert.ok(Math.min(...points.map(point=>point.y))>50);
  assert.equal(hit.target,'block');
  assert.ok(hit.tick>110);
  fire(game,70,100);
  const actual=game.shotTrail.at(-1);
  assert.ok(Math.hypot(actual.x-hit.x,actual.y-hit.y)<.01);
});

test('碰撞预判使用障碍现在的位置，也能标记地面首碰',()=>{
  const game=new CatapultGame(Matter,0,'normal');
  const pull=aim(12,85);
  assert.equal(game.aimGuide(pull).hit.target,'block');
  for(const {body} of game.blocks)Matter.Body.translate(body,{x:0,y:-220});
  const open=game.aimGuide(pull).hit;
  assert.equal(open.target,'snake');
  assert.ok(open.x>650);
  assert.equal(game.aimGuide(aim(-5,20)).hit.target,'ground');
});

test('硬核的瞄准线更短，但实飞轨迹保留到下一次发射',()=>{
  const game=new CatapultGame(Matter,0,'hard'), pull=aim(70,100);
  const hard=game.aimGuide(pull),normal=new CatapultGame(Matter,0,'normal').aimGuide(pull);
  assert.equal(hard.hit,null);
  assert.ok(hard.points.length<normal.points.length);
  fire(game,70,100);
  assert.equal(game.state,'ready');
  assert.ok(game.shotTrail.at(-1).x>hard.points.at(-1).x);
  game.aimGuide(aim(12,85));
  assert.ok(game.shotTrail.length>1);
  assert.ok(game.launch(pull.x,pull.y));
  assert.equal(game.shotTrail.length,1);
});

test('无效拖拽不消耗奶牛，射完仍有小蛇会结束游戏',()=>{
  const game=new CatapultGame(Matter,0,'hard');
  assert.equal(game.launch(4,5),false);
  assert.equal(game.launch(-1,80),false);
  assert.equal(game.remaining,3);
  for(let i=0;i<3;i++)fire(game,-5,20);
  assert.equal(game.state,'lost');
  assert.equal(game.remaining,0);
  assert.equal(game.stars,0);
  assert.equal(game.launch(-60,20),false);
});

test('飞行期间不会重复消耗奶牛，未结束时结算后可再次发射',()=>{
  const game=new CatapultGame(Matter,0,'normal');
  const pull=aim(-5,20);
  assert.ok(game.launch(pull.x,pull.y));
  assert.equal(game.launch(pull.x,pull.y),false);
  assert.equal(game.remaining,3);
  for(let tick=0;tick<800&&game.state==='flying';tick++)game.step();
  assert.equal(game.state,'ready');
  assert.ok(game.launch(pull.x,pull.y));
  assert.equal(game.remaining,2);
});
