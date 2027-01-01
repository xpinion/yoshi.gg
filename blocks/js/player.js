// The player's brick when walking around.
import { makeBrick, animateBrick } from './models.js?v=1798839838';
import { BOUNDS } from './city.js?v=1798839838';
import { Input } from './input.js?v=1798839838';

const WALK = 7, RUN = 12, JUMP = 9.5, GRAVITY = 26;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Player {
  constructor(scene, city, hex) {
    this.scene = scene; this.city = city;
    this.x = 0; this.z = 0; this.y = 0; this.vx = 0; this.vz = 0; this.vy = 0;
    this.yaw = 0; this.phase = 0; this.onGround = true;
    this.car = null;
    this.setColor(hex);
  }

  setColor(hex) {
    if (this.model) this.scene.remove(this.model.group);
    this.color = hex;
    this.model = makeBrick(hex, 2, 2);
    this.r = 0.85;
    this.scene.add(this.model.group);
    this.sync();
  }

  place(x, z, yaw = this.yaw, y = 0) {
    this.x = x; this.z = z; this.y = y; this.yaw = yaw; this.vx = this.vz = this.vy = 0;
    this.sync();
  }

  // obstacles: circles {x, z, r} of cars and people to bump into
  update(dt, camYaw, obstacles) {
    const a = Input.axes();
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    let mx = fx * a.y - fz * a.x, mz = fz * a.y + fx * a.x;
    const ml = Math.hypot(mx, mz);
    let speed = Input.held('ShiftLeft', 'ShiftRight') ? RUN : WALK;
    if (ml > 1) { mx /= ml; mz /= ml; } else speed *= ml; // a controller stick pushed part way walks slower
    if (ml > 0 && ml < 1) { mx /= ml; mz /= ml; }
    const accel = this.onGround ? 14 : 5;
    this.vx += (mx * speed - this.vx) * Math.min(1, accel * dt);
    this.vz += (mz * speed - this.vz) * Math.min(1, accel * dt);
    if (ml > 0) this.yaw += wrap(Math.atan2(mx, mz) - this.yaw) * Math.min(1, 12 * dt);

    if (this.onGround && Input.hit('Space')) { this.vy = JUMP; this.onGround = false; }
    this.vy -= GRAVITY * dt;
    this.y += this.vy * dt;
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    this.city.resolveCircle(this, this.r, this.y, 1.8);
    for (const o of obstacles) {
      if (this.y > (o.top ?? 2)) continue;
      const dx = this.x - o.x, dz = this.z - o.z, d = Math.hypot(dx, dz), min = this.r + o.r;
      if (d < min && d > 1e-4) { this.x += dx / d * (min - d); this.z += dz / d * (min - d); }
    }
    this.x = Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, this.x));
    this.z = Math.max(BOUNDS.z0, Math.min(BOUNDS.z1, this.z));

    const ground = this.city.groundAt(this.x, this.z, this.r * 0.7, this.y);
    if (this.y <= ground) { this.y = ground; this.vy = 0; this.onGround = true; }
    else this.onGround = this.y - ground < 0.02 && this.vy <= 0;

    const hs = Math.hypot(this.vx, this.vz);
    this.phase += hs * dt * 1.7;
    animateBrick(this.model, this.phase, hs > 0.5, !this.onGround);
    this.sync();
  }

  sync() {
    const g = this.model.group;
    g.position.set(this.x, this.y, this.z);
    g.rotation.y = this.yaw;
    g.visible = !this.car;
  }
}
