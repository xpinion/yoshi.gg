// Every car in Block City: traffic that drives itself, parked cars, cars for sale,
// and the car the player is driving. Stolen cars disappear a while after you leave them.
import { makeCar, setDriver } from './models.js?v=1798847507';
import { LANE, BOUNDS } from './city.js?v=1798847507';
import { Input } from './input.js?v=1798847507';

export const CAR_COLORS = ['#c4281c', '#1e5aa8', '#f4f4f4', '#222222', '#4b974a', '#f29a3a', '#8a928d', '#5a93db', '#a83d8c', '#e4cd9e', '#2f5a8a', '#6b4226'];
export const BRICK_COLORS = ['#c4281c', '#1e5aa8', '#f2cd37', '#4b974a', '#f4f4f4', '#222222', '#da8541', '#a5ca18', '#e98bc4', '#8e44ad', '#e4cd9e', '#5be0ff', '#6d6e70', '#6b4226'];
const TRAFFIC = 42, CRUISE = 12, RADIUS = 1.2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const rand = Math.random;
const pick = (a) => a[Math.floor(rand() * a.length)];

export class Cars {
  constructor(scene, city) {
    this.scene = scene; this.city = city; this.list = []; this.respawns = []; this.time = 0;
    for (const s of city.parking) this.spawnParked(s);
    for (const s of city.sale) this.add('sale', s.x, s.z, s.yaw, pick(CAR_COLORS), 'car', null).spot = s;
    for (let i = 0; i < TRAFFIC; i++) this.spawnTraffic(1e9, 1e9, 0);
  }

  add(type, x, z, yaw, hex, kind, driverHex) {
    const m = makeCar(hex, kind, driverHex);
    const c = { ...m, type, x, z, yaw, speed: 0, steer: 0, kind, driverHex, stolen: false, wait: 0, ghost: 0, patience: 2 + rand() * 3 };
    this.scene.add(c.group);
    this.list.push(c);
    this.sync(c);
    return c;
  }
  spawnParked(s) {
    const c = this.add('parked', s.x, s.z, s.yaw, s.kind === 'taxi' ? '#f2cd37' : pick(CAR_COLORS), s.kind, null);
    c.spot = s;
    return c;
  }
  spawnTraffic(px, pz, minDist) {
    const L = this.city.randomLane(rand, px, pz, minDist);
    const taxi = rand() < 0.12;
    const c = this.add('traffic', 0, 0, 0, taxi ? '#f2cd37' : pick(CAR_COLORS), taxi ? 'taxi' : 'car', pick(BRICK_COLORS));
    const A = this.city.nodes[L.a], B = this.city.nodes[L.b];
    const dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz);
    c.x = A.x + dx * L.t - dz / l * LANE; c.z = A.z + dz * L.t + dx / l * LANE;
    c.yaw = Math.atan2(dx, dz); c.speed = CRUISE * 0.5;
    c.a = L.a; c.b = L.b; c.wp = [this.laneEnd(L.a, L.b)];
    this.sync(c);
    return c;
  }
  remove(c) {
    this.scene.remove(c.group);
    this.list.splice(this.list.indexOf(c), 1);
  }

  // Lane points are on the right-hand side of the road, stopping short of the intersection.
  lanePoint(a, b, atEnd) {
    const A = this.city.nodes[a], B = this.city.nodes[b];
    const dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
    const base = atEnd ? { x: B.x - ux * 8, z: B.z - uz * 8 } : { x: A.x + ux * 8, z: A.z + uz * 8 };
    return { x: base.x - uz * LANE, z: base.z + ux * LANE };
  }
  laneEnd(a, b) { return this.lanePoint(a, b, true); }

  circles(c) {
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    return [{ x: c.x + fx * 1.15, z: c.z + fz * 1.15, r: RADIUS, top: 2 }, { x: c.x - fx * 1.15, z: c.z - fz * 1.15, r: RADIUS, top: 2 }];
  }
  obstaclesNear(x, z, range, skip) {
    const out = [];
    for (const c of this.list) if (c !== skip && Math.abs(c.x - x) < range && Math.abs(c.z - z) < range) out.push(...this.circles(c));
    return out;
  }
  nearest(x, z, maxD) {
    let best = null, bd = maxD;
    for (const c of this.list) {
      if (c.type === 'driving') continue;
      // distance to the car's body (a capsule), not its centre
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      const t = Math.max(-1.6, Math.min(1.6, (x - c.x) * fx + (z - c.z) * fz));
      const d = Math.hypot(x - (c.x + fx * t), z - (c.z + fz * t)) - 1.1;
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  // ---- the player's car ----
  enter(c, hex) {
    let ejected = null;
    if (c.type === 'traffic' && c.driver.visible) {
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      ejected = { x: c.x + fz * 2.4, z: c.z - fx * 2.4, hex: c.driverHex };
    }
    if (c.type === 'traffic' || c.type === 'parked') c.stolen = true;
    c.type = 'driving';
    setDriver(c, hex);
    return ejected;
  }
  exit(c) {
    c.type = 'abandoned'; c.leftAt = this.time;
    setDriver(c, null);
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    const sides = [[fz, -fx], [-fz, fx]];
    for (const [lx, lz] of sides) {
      const x = c.x + lx * 2.3, z = c.z + lz * 2.3;
      if (!this.city.pointBlocked(x, 1, z)) return { x, z, y: 0 };
    }
    return { x: c.x, z: c.z, y: 2.2 };
  }

  drive(c, dt) {
    const a = Input.axes();
    const maxSteer = 0.55 / (1 + Math.abs(c.speed) * 0.07);
    c.steer += (-a.x * maxSteer - c.steer) * Math.min(1, 10 * dt);
    const th = Math.max(-1, Math.min(1, a.y + Input.pad.gas - Input.pad.brake)); // keys, stick or triggers
    if (th > 0.05) c.speed += (c.speed < -0.5 ? 30 : 15 * th) * dt;
    else if (th < -0.05) c.speed -= (c.speed > 0.5 ? 30 : 9) * -th * dt;
    else c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), (4 + Math.abs(c.speed) * 0.3) * dt);
    if (Input.held('Space')) c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), 40 * dt);
    c.speed = Math.max(-10, Math.min(32, c.speed));
    c.yaw += c.speed * Math.tan(c.steer) / 2.6 * dt;
    c.x += Math.sin(c.yaw) * c.speed * dt;
    c.z += Math.cos(c.yaw) * c.speed * dt;
    this.collideWorld(c);
    c.x = Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, c.x));
    c.z = Math.max(BOUNDS.z0, Math.min(BOUNDS.z1, c.z));
  }

  collideWorld(c) {
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    for (const s of [1, -1]) {
      const p = { x: c.x + fx * 1.15 * s, z: c.z + fz * 1.15 * s };
      const ox = p.x, oz = p.z;
      const n = this.city.resolveCircle(p, RADIUS, 0, 2, 0.3);
      if (!n) continue;
      c.x += p.x - ox; c.z += p.z - oz;
      const into = (fx * n.nx + fz * n.nz) * Math.sign(c.speed);
      if (into < 0) c.speed *= 1 - 0.9 * Math.min(1, -into + 0.1);
    }
  }

  // Cars pushing each other apart (only matters around the player's car).
  collideCars(me) {
    for (const o of this.list) {
      if (o === me || Math.abs(o.x - me.x) > 6 || Math.abs(o.z - me.z) > 6) continue;
      for (const a of this.circles(me)) for (const b of this.circles(o)) {
        const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz);
        if (d >= RADIUS * 2 || d < 1e-4) continue;
        const push = (RADIUS * 2 - d) / 2, nx = dx / d, nz = dz / d;
        me.x += nx * push; me.z += nz * push;
        if (o.type !== 'sale') { o.x -= nx * push; o.z -= nz * push; }
        else { me.x += nx * push; me.z += nz * push; }
        me.speed *= 0.97;
        if (o.type === 'traffic') o.speed = 0;
      }
      this.sync(o);
    }
  }

  // ---- traffic brain ----
  think(c, dt, player) {
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    const w = c.wp[0];
    const dx = w.x - c.x, dz = w.z - c.z, dist = Math.hypot(dx, dz);
    if (dist < 2.5) {
      c.wp.shift();
      if (!c.wp.length) {
        const links = this.city.nodes[c.b].links;
        const options = links.filter((n) => n !== c.a);
        const next = options.length ? options[Math.floor(rand() * options.length)] : c.a;
        c.a = c.b; c.b = next;
        c.wp = [this.lanePoint(c.a, c.b, false), this.laneEnd(c.a, c.b)];
      }
      return;
    }
    const turn = wrap(Math.atan2(dx, dz) - c.yaw);
    c.yaw += Math.max(-2.2 * dt, Math.min(2.2 * dt, turn));
    let target = Math.abs(turn) > 0.35 ? 5 : CRUISE;
    // brake for anything in front
    const rx = -fz, rz = fx;
    let blocked = false;
    const look = (x, z, lat) => {
      const ox = x - c.x, oz = z - c.z, ahead = ox * fx + oz * fz;
      return ahead > 0 && ahead < 9 && Math.abs(ox * rx + oz * rz) < lat;
    };
    if (!player.car && look(player.x, player.z, 2)) blocked = true;
    if (!blocked && c.ghost <= 0) {
      for (const o of this.list) {
        if (o === c || o.type === 'parked' || Math.abs(o.x - c.x) > 10 || Math.abs(o.z - c.z) > 10) continue;
        if (look(o.x, o.z, 2.2)) { blocked = true; break; }
        // give way to cars crossing right in front (at intersections)
        const ox = o.x - c.x, oz = o.z - c.z, ahead = ox * fx + oz * fz;
        if (ahead > 1 && ahead < 6 && Math.abs(ox * rx + oz * rz) < 4.5 && Math.abs(Math.sin(o.yaw) * fx + Math.cos(o.yaw) * fz) < 0.5 && Math.abs(o.speed) > 1) { blocked = true; break; }
      }
    }
    c.ghost -= dt;
    if (blocked) {
      target = 0; c.wait += dt;
      if (c.wait > c.patience && !(!player.car && look(player.x, player.z, 2))) { c.ghost = 1.5; c.wait = 0; c.patience = 2 + rand() * 3; }
    } else c.wait = 0;
    c.speed += Math.max(-22 * dt, Math.min(8 * dt, target - c.speed));
    c.x += fx * c.speed * dt;
    c.z += fz * c.speed * dt;
  }

  update(dt, player) {
    this.time += dt;
    for (const c of [...this.list]) {
      if (c.type === 'traffic') this.think(c, dt, player);
      else if (c.type === 'driving') { this.drive(c, dt); this.collideCars(c); }
      else if (c.type === 'abandoned' && c.stolen && this.time - c.leftAt > 45 &&
        Math.hypot(c.x - player.x, c.z - player.z) > 40) {
        this.remove(c);
        this.respawns.push(c.spot ? { spot: c.spot } : { traffic: true });
        continue;
      }
      this.sync(c);
    }
    // bring back replacements out of sight
    for (const r of [...this.respawns]) {
      if (r.traffic) { this.spawnTraffic(player.x, player.z, 120); this.respawns.splice(this.respawns.indexOf(r), 1); }
      else if (Math.hypot(r.spot.x - player.x, r.spot.z - player.z) > 120 &&
        !this.list.some((c) => Math.hypot(c.x - r.spot.x, c.z - r.spot.z) < 4)) {
        this.spawnParked(r.spot); this.respawns.splice(this.respawns.indexOf(r), 1);
      }
    }
  }

  sync(c) {
    c.group.position.set(c.x, 0, c.z);
    c.group.rotation.y = c.yaw;
  }
}
