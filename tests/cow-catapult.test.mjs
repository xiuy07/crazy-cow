import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { CatapultGame, MAX_PULL, trajectory } from '../dist/cow-catapult/game.js';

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

test('三关在硬核难度均可通过真实发射和碰撞完成',()=>{
  const solutions=[[[4,99]],[[0,89]],[[12,95],[20,85]]];
  for(const [index,shots] of solutions.entries()){
    const game=new CatapultGame(Matter,index,'hard');
    for(const [angle,power] of shots)fire(game,angle,power);
    assert.equal(game.state,'won',game.level.name);
    assert.equal(game.snakesLeft,0);
    assert.equal(game.stars,3);
    assert.equal(game.events.filter(event=>event.type==='snake').length,game.level.snakes.length);
  }
});

test('最陡的发射留在场内，轨迹点和实际飞行吻合',()=>{
  const game=new CatapultGame(Matter,0,'normal'),pull=aim(70,100);
  const preview=trajectory(pull,110);
  assert.ok(game.launch(pull.x,pull.y));
  let highest=Infinity;
  for(let tick=1;tick<=preview.length*4;tick++){
    game.step();
    highest=Math.min(highest,game.cow.position.y);
    if(tick%4===0){
      const point=preview[tick/4-1];
      assert.ok(Math.hypot(point.x-game.cow.position.x,point.y-game.cow.position.y)<.01);
    }
  }
  assert.ok(highest>50);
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
