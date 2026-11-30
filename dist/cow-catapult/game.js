export const FIELD = { width: 1060, height: 500, ground: 428 };
export const ANCHOR = { x: 171, y: 335 };
export const MAX_PULL = 106;
const VELOCITY = .202;
export const STEP = 1000 / 120;
const GRAVITY = .001;
const block = (x, y, w, h, material = 'wood') => ({ x, y, w, h, material });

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
];
export const DIFFICULTIES = {
  easy: { name: '悠闲', extra: 1, guides: 110 },
  normal: { name: '标准', extra: 0, guides: 88 },
  hard: { name: '硬核', extra: -1, guides: 30 },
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

export function trajectory(pull, limit, receiver = []) {
  const velocity = launchVector(pull);
  receiver.length = 0;
  for (let tick = 4; tick <= limit; tick += 4) {
    const x = ANCHOR.x + pull.x + velocity.x * .5 * tick;
    const y = ANCHOR.y + pull.y + velocity.y * .5 * tick + GRAVITY * STEP ** 2 * tick * (tick + 1) / 2;
    if (x > FIELD.width || y > FIELD.ground - 22) break;
    receiver.push({ x, y });
  }
  return receiver;
}

const materials = {
  wood: { density: .0017, friction: .65 },
  hay: { density: .00074, friction: .84 },
  stone: { density: .006, friction: .75 },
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
    const { Engine, Bodies, Composite, Events } = physics;
    this.engine = Engine.create({ enableSleeping: true, positionIterations: 8, velocityIterations: 8 });
    this.engine.gravity.scale = GRAVITY;
    this.ground = Bodies.rectangle(FIELD.width / 2, FIELD.ground + 90, FIELD.width + 400, 180, { isStatic: true, friction: .9, label: 'ground' });
    this.blocks = this.level.blocks.map((spec) => ({
      ...spec, body: Bodies.rectangle(spec.x, spec.y, spec.w, spec.h, { ...materials[spec.material], label: 'block', restitution: .08 }),
    }));
    this.snakes = this.level.snakes.map(([x,y]) => ({
      body: Bodies.circle(x, y, 20, { label: 'snake', density: .0009, friction: .8, restitution: .1 }), cleared: false,
    }));
    Composite.add(this.engine.world, [this.ground, ...this.blocks.map(item => item.body), ...this.snakes.map(item => item.body)]);
    Events.on(this.engine, 'collisionStart', ({ pairs }) => this.handleCollisions(pairs));
    for (let i = 0; i < 90; i++) Engine.update(this.engine, STEP);
    for (const { body } of [...this.snakes, ...this.blocks]) physics.Sleeping.set(body, true);
  }

  get remaining() { return this.stock - this.shots; }
  get snakesLeft() { return this.snakes.filter(item => !item.cleared).length; }
  get stars() { return this.state === 'won' ? (this.shots <= this.level.par ? 3 : this.remaining ? 2 : 1) : 0; }

  launch(x, y) {
    if (this.state !== 'ready' || this.remaining <= 0 || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    const pull = pullVector(x, y);
    if (pull.x > -12) return false;
    const { Bodies, Body, Composite } = this.physics;
    this.cow = Bodies.circle(ANCHOR.x + pull.x, ANCHOR.y + pull.y, 22, {
      label: 'cow', density: .006, friction: .53, frictionAir: 0, restitution: .29, sleepThreshold: 36,
    });
    Composite.add(this.engine.world, this.cow);
    Body.setVelocity(this.cow, launchVector(pull));
    this.shots++;
    this.elapsed = this.quiet = 0;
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
