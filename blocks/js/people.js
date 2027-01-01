// The bricks who live in Block City. They stroll around the sidewalks and hop out of
// the way of fast cars. Drivers kicked out of stolen cars wander off and go home.
import { makeBrick, animateBrick } from './models.js?v=1798847507';
import { BRICK_COLORS } from './cars.js?v=1798847507';

const COUNT = 110;
const SHAPES = [[2, 2, 1.15], [1, 1, 1.15], [1, 2, 1.15], [2, 3, 1.15], [2, 4, 1.15], [2, 2, 0.6], [1, 1, 2.0], [2, 2, 2.0]];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function perimeter(l, s) {
  const w = l.x1 - l.x0, h = l.z1 - l.z0, L = 2 * (w + h);
  s = ((s % L) + L) % L;
  if (s < w) return [l.x0 + s, l.z0, 1, 0];
  if (s < w + h) return [l.x1, l.z0 + s - w, 0, 1];
  if (s < 2 * w + h) return [l.x1 - (s - w - h), l.z1, -1, 0];
  return [l.x0, l.z1 - (s - 2 * w - h), 0, -1];
}

export class People {
  constructor(scene, city) {
    this.scene = scene; this.city = city; this.list = [];
    for (let i = 0; i < COUNT; i++) {
      const lot = pick(city.lots);
      this.add({ lot, s: Math.random() * 200, dir: Math.random() < 0.5 ? 1 : -1, speed: 1.3 + Math.random() * 1.2 });
    }
  }

  add(p, hex = pick(BRICK_COLORS)) {
    const [sw, sd, bh] = pick(SHAPES);
    p.model = makeBrick(hex, sw, sd, bh);
    Object.assign(p, { x: 0, z: 0, y: 0, vy: 0, ox: 0, oz: 0, ovx: 0, ovz: 0, yaw: 0, phase: Math.random() * 6, r: p.model.radius });
    this.scene.add(p.model.group);
    this.list.push(p);
    return p;
  }

  // A driver who lost their car: walks away from it, then goes home (disappears).
  wanderer(x, z, hex) {
    const a = Math.random() * Math.PI * 2;
    const p = this.add({ wander: true, life: 9, dx: Math.sin(a), dz: Math.cos(a), speed: 3.5 }, hex);
    p.x = x; p.z = z; p.vy = 6;
    return p;
  }

  circlesNear(x, z, range) {
    const out = [];
    for (const p of this.list) if (Math.abs(p.x - x) < range && Math.abs(p.z - z) < range) out.push({ x: p.x, z: p.z, r: p.r, top: p.model.H });
    return out;
  }

  update(dt, cars, camX, camZ) {
    for (const p of [...this.list]) {
      let bx, bz, moving = true;
      if (p.wander) {
        p.life -= dt;
        p.x += p.dx * p.speed * dt; p.z += p.dz * p.speed * dt;
        p.yaw = Math.atan2(p.dx, p.dz);
        this.city.resolveCircle(p, p.r, 0, 1.5);
        if (p.life < 1) p.model.group.scale.setScalar(Math.max(0.01, p.life));
        if (p.life <= 0) { this.scene.remove(p.model.group); this.list.splice(this.list.indexOf(p), 1); continue; }
        bx = p.x; bz = p.z;
      } else {
        p.s += p.dir * p.speed * dt;
        const [x, z, tx, tz] = perimeter(p.lot, p.s);
        bx = x; bz = z;
        p.yaw = Math.atan2(tx * p.dir, tz * p.dir);
      }
      // hop out of the way of fast cars
      if (p.y === 0) {
        for (const c of cars.list) {
          if (Math.abs(c.speed) < 3 || Math.abs(c.x - p.x) > 6 || Math.abs(c.z - p.z) > 6) continue;
          const fx = Math.sin(c.yaw) * Math.sign(c.speed), fz = Math.cos(c.yaw) * Math.sign(c.speed);
          const rx = p.x - c.x, rz = p.z - c.z, ahead = rx * fx + rz * fz, side = rx * fz - rz * fx;
          if (ahead > -1 && ahead < 5 && Math.abs(side) < 2.6) {
            const s = side >= 0 ? 1 : -1;
            p.vy = 7; p.ovx = fz * s * 7; p.ovz = -fx * s * 7;
            break;
          }
        }
      }
      if (p.vy !== 0 || p.y > 0) {
        p.vy -= 24 * dt; p.y += p.vy * dt;
        if (p.y <= 0) { p.y = 0; p.vy = 0; }
      }
      p.ox += p.ovx * dt; p.oz += p.ovz * dt;
      p.ovx *= Math.exp(-3 * dt); p.ovz *= Math.exp(-3 * dt);
      if (p.y === 0) { p.ox *= Math.exp(-0.8 * dt); p.oz *= Math.exp(-0.8 * dt); }
      if (!p.wander) { p.x = bx + p.ox; p.z = bz + p.oz; }
      const near = Math.abs(p.x - camX) < 160 && Math.abs(p.z - camZ) < 160;
      const g = p.model.group;
      g.visible = near;
      if (near) {
        p.phase += p.speed * dt * 2.2;
        animateBrick(p.model, p.phase, moving, p.y > 0);
        g.position.set(p.x, p.y, p.z);
        g.rotation.y = p.yaw;
      }
    }
  }
}
