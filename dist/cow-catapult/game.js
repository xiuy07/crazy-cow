export const FIELD = { width: 1060, height: 500, ground: 428 };
export const ANCHOR = { x: 171, y: 335 };
export const MAX_PULL = 106;
const COW_RADIUS = 22;
const VELOCITY = .202;
export const STEP = 1000 / 120;
const GRAVITY = .001;
const block = (x, y, w, h, material = 'wood', support = 'loose', angle = 0) => ({ x, y, w, h, material, support, angle });

export const LEVELS = [
  { name: '木箱田', scene: 'meadow', note: '拉开弹弓，让奶牛越过木箱。', shots: 4, par: 2, snakes: [[715,407],[868,407]], blocks: [
    block(636,401,52,54), block(636,350,48,48), block(795,404,48,48),
  ] },
  { name: '干草塔', scene: 'harvest', note: '撞上塔脚，让倒下的干草碰到小蛇。', shots: 5, par: 3, snakes: [[643,407],[758,292],[899,407]], blocks: [
    block(744,383,55,90,'hay'), block(744,315,91,46,'hay'), block(823,400,48,56,'hay'), block(931,402,51,52),
  ] },
  { name: '风车石谷', scene: 'valley', note: '石墙不易倒，试试让奶牛飞得更高。', shots: 6, par: 4, snakes: [[645,407],[793,320],[907,407],[986,407]], blocks: [
    block(579,386,53,84,'stone'), block(726,391,43,74,'stone'), block(860,391,43,74,'stone'),
    block(793,344,178,20), block(943,403,49,50,'hay'),
  ] },
  { name: '跳跳苗圃', scene: 'garden', note: '落在橙色弹板上，借反弹越过矮墙。', shots: 5, par: 3, snakes: [[614,407],[821,299],[961,407]], blocks: [
    block(501,417,148,22,'spring','fixed'), block(716,382,54,92,'stone','fixed'),
    block(818,382,46,92,'wood'), block(818,325,122,22,'wood'), block(913,404,43,48,'hay'),
  ] },
  { name: '冰湖滑道', scene: 'ice', note: '贴着蓝冰落地，奶牛会沿冰面滑得更远。', shots: 5, par: 3, snakes: [[669,378],[853,378],[985,407]], blocks: [
    block(702,413,366,30,'ice','fixed'), block(507,409,76,14,'ice','fixed',-.24),
    block(751,375,43,46,'hay'), block(909,395,41,66,'wood'),
  ] },
  { name: '转转水渠', scene: 'canal', note: '撞木桥的一侧，让另一侧翘起来。', shots: 6, par: 3, snakes: [[626,294],[813,294],[944,407]], blocks: [
    block(721,385,39,86,'stone','fixed'), block(721,327,227,22,'wood','pivot'),
    block(862,402,50,52,'hay'), block(997,400,38,56,'stone'),
  ] },
  { name: '月光双塔', scene: 'night', note: '高低两组目标，先拆掉托住顶层的横梁。', shots: 7, par: 4, snakes: [[686,251],[838,281],[776,407],[974,407]], blocks: [
    block(660,383,46,90,'stone'), block(660,316,43,45,'wood'), block(704,283,134,20,'wood'),
    block(748,369,49,118,'hay'), block(850,385,46,86,'stone'), block(850,320,121,42,'wood'),
    block(933,388,40,80,'stone'), block(933,332,40,32,'hay'),
  ] },
];
export const DIFFICULTIES = {
  easy: { name: '悠闲', extra: 1 },
  normal: { name: '标准', extra: 0 },
  hard: { name: '硬核', extra: -1, shortGuide: true },
};

export function pullVector(x, y) {
  x = Math.min(0, x);
  const scale = Math.min(1, MAX_PULL / (Math.hypot(x, y) || 1));
  return { x: x * scale, y: y * scale };
}

function launchVector(pull) {
  // Keep steep shots inside the fixed full-field view.
  return { x: -pull.x * VELOCITY, y: Math.max(-13.6, -pull.y * VELOCITY) };
}

export function shotOrigin(pull) {
  return { x: ANCHOR.x + pull.x, y: Math.min(ANCHOR.y + pull.y, FIELD.ground - COW_RADIUS - .5) };
}

const materials = {
  wood: { density: .0017, friction: .65 },
  hay: { density: .00074, friction: .84 },
  stone: { density: .006, friction: .75 },
  spring: { restitution: .96, friction: .04 },
  ice: { restitution: .05, friction: .008, frictionStatic: .018 },
};

export class CatapultGame {
  constructor(physics, index, difficulty) {
    this.physics = physics;
    this.level = LEVELS[index];
    this.rules = DIFFICULTIES[difficulty];
    this.stock = this.level.shots + this.rules.extra;
    this.shots = 0;
    this.state = 'ready';
    this.events = [];
    this.elapsed = 0;
    this.quiet = 0;
    this.lastImpactSound = -Infinity;
    this.shotTrail = [];
    this.traceOpen = false;
    const { Engine, Bodies, Composite, Constraint, Events } = physics;
    this.engine = Engine.create({ enableSleeping: true, positionIterations: 8, velocityIterations: 8, constraintIterations: 4 });
    this.engine.gravity.scale = GRAVITY;
    this.ground = Bodies.rectangle(FIELD.width / 2, FIELD.ground + 90, FIELD.width + 400, 180, { isStatic: true, friction: .9, label: 'ground' });
    this.blocks = this.level.blocks.map(spec => {
      const { density = .001, ...surface } = materials[spec.material];
      const body = Bodies.rectangle(spec.x, spec.y, spec.w, spec.h, {
        label: 'block', restitution: .08, density, ...surface, angle: spec.angle, isStatic: spec.support === 'fixed',
      });
      // Matter applies its own friction and restitution when making a body static.
      if (body.isStatic) Object.assign(body, surface);
      return { ...spec, body };
    });
    this.snakes = this.level.snakes.map(([x,y]) => ({
      body: Bodies.circle(x, y, 20, { label: 'snake', density: .0009, friction: .8, restitution: .1 }), cleared: false,
    }));
    Composite.add(this.engine.world, [this.ground, ...this.blocks.map(item => item.body), ...this.snakes.map(item => item.body)]);
    for (const { body, support, x, y } of this.blocks) {
      if (support === 'pivot') Composite.add(this.engine.world, Constraint.create({
        pointA: { x, y }, bodyB: body, length: 0, stiffness: 1, damping: .1,
      }));
    }
    Events.on(this.engine, 'collisionStart', ({ pairs }) => this.handleCollisions(pairs));
    for (let i = 0; i < 90; i++) Engine.update(this.engine, STEP);
    for (const { body } of [...this.snakes, ...this.blocks]) if (!body.isStatic) physics.Sleeping.set(body, true);
  }

  get remaining() { return this.stock - this.shots; }
  get snakesLeft() { return this.snakes.filter(item => !item.cleared).length; }
  get stars() { return this.state === 'won' ? (this.shots <= this.level.par ? 3 : this.remaining ? 2 : 1) : 0; }

  aimGuide(pull) {
    const { Bodies, Body, Query } = this.physics;
    // Use the same collider as the cow against the level's current layout.
    this.aimProbe ??= Bodies.circle(0, 0, COW_RADIUS);
    const bodies = [this.ground, ...this.blocks.map(block => block.body),
      ...this.snakes.filter(snake => !snake.cleared).map(snake => snake.body)];
    const start = shotOrigin(pull);
    const velocity = launchVector(pull);
    const points = [start];
    const limit = this.rules.shortGuide ? 58 : 220;
    for (let tick = 1; tick <= limit; tick++) {
      const point = {
        x: start.x + velocity.x * .5 * tick,
        y: start.y + velocity.y * .5 * tick + GRAVITY * STEP ** 2 * tick * (tick + 1) / 2,
      };
      if (point.x > FIELD.width) break;
      Body.setPosition(this.aimProbe, point);
      const [collision] = Query.collides(this.aimProbe, bodies);
      if (collision) {
        const obstacle = collision.bodyA === this.aimProbe ? collision.bodyB : collision.bodyA;
        points.push(point);
        return { points, hit: !this.rules.shortGuide ? { ...point, target: obstacle.label, tick } : null };
      }
      if (tick % 2 === 0) points.push(point);
    }
    return { points, hit: null };
  }

  launch(x, y) {
    if (this.state !== 'ready' || this.remaining <= 0 || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    const pull = pullVector(x, y);
    if (pull.x > -12) return false;
    const { Bodies, Body, Composite } = this.physics;
    const start = shotOrigin(pull);
    this.cow = Bodies.circle(start.x, start.y, COW_RADIUS, {
      label: 'cow', density: .006, friction: .53, frictionAir: 0, restitution: .29, sleepThreshold: 36,
    });
    Composite.add(this.engine.world, this.cow);
    Body.setVelocity(this.cow, launchVector(pull));
    this.shots++;
    this.elapsed = this.quiet = 0;
    this.shotTrail = [start];
    this.traceOpen = true;
    this.traceTick = 0;
    this.state = 'flying';
    this.events.push({ type: 'launch' });
    return true;
  }

  clearSnake(item) {
    if (item.cleared) return;
    item.cleared = true;
    this.events.push({ type: 'snake', ...item.body.position });
    this.pending.add(item.body);
  }

  handleCollisions(pairs) {
    if (this.state !== 'flying') return;
    for (const { bodyA, bodyB, collision } of pairs) {
      if (this.traceOpen && (bodyA === this.cow || bodyB === this.cow)) {
        this.shotTrail.push({ ...this.cow.position });
        this.traceOpen = false;
      }
      const speed = Math.abs((bodyA.velocity.x-bodyB.velocity.x)*collision.normal.x + (bodyA.velocity.y-bodyB.velocity.y)*collision.normal.y) * 2;
      if (speed < 1.6) continue;
      for (const [body, other] of [[bodyA,bodyB],[bodyB,bodyA]]) {
        if (body.label !== 'snake') continue;
        const threshold = other.label === 'cow' ? 1.6 : other.label === 'ground' ? 6.7 : 2.9;
        if (speed >= threshold) this.clearSnake(this.snakes.find(item => item.body === body));
      }
      if ((bodyA.label === 'cow' || bodyB.label === 'cow') && speed > 4 && this.engine.timing.timestamp - this.lastImpactSound > 100) {
        this.events.push({ type: 'impact' });
        this.lastImpactSound = this.engine.timing.timestamp;
      }
    }
  }

  step() {
    if (this.state !== 'flying') return;
    this.pending = new Set();
    const { Engine, Composite, Body } = this.physics;
    Engine.update(this.engine, STEP);
    if (this.traceOpen) {
      if (this.cow.position.x > FIELD.width) this.traceOpen = false;
      else if (++this.traceTick % 3 === 0) this.shotTrail.push({ ...this.cow.position });
    }
    this.elapsed += STEP;
    for (const item of this.snakes) {
      if (!item.cleared && (item.body.position.x < -25 || item.body.position.x > FIELD.width + 25 || item.body.position.y > FIELD.height + 45)) this.clearSnake(item);
    }
    for (const body of this.pending) Composite.remove(this.engine.world, body);
    const active = [this.cow, ...this.blocks.map(item => item.body), ...this.snakes.filter(item => !item.cleared).map(item => item.body)];
    const outOfBounds = this.cow.position.x > FIELD.width + 60 || this.cow.position.x < -65 || this.cow.position.y > FIELD.height + 55;
    const moving = active.some(body => !body.isSleeping && Body.getSpeed(body) > .55 && (body !== this.cow || !outOfBounds));
    this.quiet = moving ? 0 : this.quiet + STEP;
    if (!this.snakesLeft || this.quiet > 460 || this.elapsed > 6500) {
      Composite.remove(this.engine.world, this.cow);
      this.cow = null;
      this.state = !this.snakesLeft ? 'won' : this.remaining ? 'ready' : 'lost';
      this.events.push({ type: this.state });
    }
  }
}
