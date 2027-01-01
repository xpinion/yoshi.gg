// Block City: the road grid, districts, buildings, the airport, and collision queries.
// Units: 1 unit ~ 1 metre. The city is an N x N grid of lots with roads between them.
// x grows east, z grows south. Lot (li, lj) sits between road lines li..li+1 and lj..lj+1.
import * as THREE from 'three';
import { Builder, color } from './builder.js?v=1798839838';
import * as TX from './textures.js?v=1798839838';
import { plastic, makePlane, treeGeometry } from './models.js?v=1798839838';

export const P = 56, ROAD = 12, HALF = ROAD / 2, N = 8, SIDEWALK = 3;
export const LANE = 2.8, CURB = 5.0;      // distance from road centre to a driving lane / a parked car
export const CITY = N * P;                // 448
export const BOUNDS = { x0: -640, x1: CITY + 140, z0: -140, z1: CITY + 140 };
export const AIRPORT_SPAWN = { x: -88, z: 209, yaw: 0 };
export const RUNWAY_Z = 116;

export const DISTRICTS = {
  airport: { name: 'Block City Airport', color: '#9aa0a8' },
  downtown: { name: 'Downtown', color: '#8fa6c8' },
  park: { name: 'Greenplate Park', color: '#63b862' },
  studport: { name: 'Studport', color: '#b89a6c' },
  mall: { name: 'Mall District', color: '#d690d0' },
  brickwood: { name: 'Brickwood', color: '#e6c479' },
  oldtown: { name: 'Old Town', color: '#dd8a6e' },
  outskirts: { name: 'Outskirts', color: '#5aae4f' },
};

// Which district each lot belongs to. New sections of the city get added here.
export function lotDistrict(li, lj) {
  if (li >= 3 && li <= 5 && lj >= 2 && lj <= 4) return 'downtown';
  if (li >= 6 && lj >= 2 && lj <= 4) return 'park';
  if (li >= 4 && lj <= 1) return 'studport';
  if (li <= 2 && lj >= 3 && lj <= 4) return 'mall';
  if (lj >= 5) return 'brickwood';
  return 'oldtown';
}

export function districtAt(x, z) {
  if (x < -HALF - 2) return DISTRICTS.airport;
  if (x > CITY + HALF || z < -HALF || z > CITY + HALF) return DISTRICTS.outskirts;
  const li = Math.min(N - 1, Math.max(0, Math.floor(x / P)));
  const lj = Math.min(N - 1, Math.max(0, Math.floor(z / P)));
  return DISTRICTS[lotDistrict(li, lj)];
}

function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, a) => a[Math.floor(r() * a.length)];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const TOWER = ['#c9d1da', '#9fb3c8', '#e8e8e8', '#b8c4a8', '#d8cbb0', '#7f93ad', '#f0e6d2', '#a9b8c9'];
const WARM = ['#c4281c', '#e4cd9e', '#da8541', '#a05f35', '#f2cd37', '#f4f4f4', '#d67572', '#8a928d', '#e9a06b'];
const SHOP = ['#f4f4f4', '#5a93db', '#f2cd37', '#d67572', '#7dbb6e', '#e98bc4', '#f29a3a', '#a58bd6'];
const HOUSE = ['#f4f4f4', '#e4cd9e', '#f2cd37', '#5a93db', '#d67572', '#9ac08a', '#c4281c', '#f6d7b3', '#a8c8e8'];
const ROOF = ['#8b2f1f', '#4a4a4a', '#2f5a8a', '#5c3b22', '#3d6b3a'];
const CONTAINER = ['#c4281c', '#1e5aa8', '#f2cd37', '#4b974a', '#da8541', '#8a928d'];

export class City {
  constructor(scene) {
    this.scene = scene;
    this.colliders = []; this.hash = new Map(); this.stamp = 0;
    this.places = [];     // map markers {name, icon, x, z, color}
    this.houses = [];     // front doors in Brickwood (pizza deliveries later)
    this.nodes = [];      // road intersections for traffic {x, z, links}
    this.parking = [];    // kerbside spots {x, z, yaw, kind}
    this.sale = [];       // cars on display at Brick Motors
    this.lots = [];       // sidewalk loops {x0, z0, x1, z1}
    this.treeSpots = [];
    this.mapRects = [];   // footprints for the map {x0, z0, x1, z1, color}
    this.b = {
      win: new Builder(), plain: new Builder(), top: new Builder(), detail: new Builder(),
      road: new Builder(), asphalt: new Builder(), tiles: new Builder(), runway: new Builder(), ground: new Builder(),
    };
    this.build();
  }

  // ---------- collision ----------
  addCollider(x0, z0, x1, z1, y0, y1) {
    const c = { x0, z0, x1, z1, y0, y1, s: 0 };
    this.colliders.push(c);
    for (let cx = Math.floor(x0 / 16); cx <= Math.floor(x1 / 16); cx++)
      for (let cz = Math.floor(z0 / 16); cz <= Math.floor(z1 / 16); cz++) {
        const k = (cx + 1000) * 10000 + (cz + 1000);
        if (!this.hash.has(k)) this.hash.set(k, []);
        this.hash.get(k).push(c);
      }
    return c;
  }
  query(x0, z0, x1, z1) {
    const s = ++this.stamp, out = [];
    for (let cx = Math.floor(x0 / 16); cx <= Math.floor(x1 / 16); cx++)
      for (let cz = Math.floor(z0 / 16); cz <= Math.floor(z1 / 16); cz++) {
        const l = this.hash.get((cx + 1000) * 10000 + (cz + 1000));
        if (l) for (const c of l) if (c.s !== s && c.x1 >= x0 && c.x0 <= x1 && c.z1 >= z0 && c.z0 <= z1) { c.s = s; out.push(c); }
      }
    return out;
  }
  // Pushes circle p (x, z) out of anything between heights y+step and y+h. Returns the push normal or null.
  resolveCircle(p, r, y, h, step = 0.45) {
    let nx = 0, nz = 0, hit = false;
    for (const c of this.query(p.x - r, p.z - r, p.x + r, p.z + r)) {
      if (c.y1 <= y + step || c.y0 >= y + h) continue;
      const cx = clamp(p.x, c.x0, c.x1), cz = clamp(p.z, c.z0, c.z1);
      let dx = p.x - cx, dz = p.z - cz;
      const d = Math.hypot(dx, dz);
      if (d >= r) continue;
      hit = true;
      if (d < 1e-6) {
        const m = Math.min(p.x - c.x0, c.x1 - p.x, p.z - c.z0, c.z1 - p.z);
        if (m === p.x - c.x0) { p.x = c.x0 - r; nx -= 1; }
        else if (m === c.x1 - p.x) { p.x = c.x1 + r; nx += 1; }
        else if (m === p.z - c.z0) { p.z = c.z0 - r; nz -= 1; }
        else { p.z = c.z1 + r; nz += 1; }
        continue;
      }
      dx /= d; dz /= d;
      p.x += dx * (r - d); p.z += dz * (r - d);
      nx += dx; nz += dz;
    }
    if (!hit) return null;
    const l = Math.hypot(nx, nz) || 1;
    return { nx: nx / l, nz: nz / l };
  }
  // Highest surface under a circle that is no more than `step` above y.
  groundAt(x, z, r, y, step = 0.45) {
    let g = 0;
    for (const c of this.query(x - r, z - r, x + r, z + r)) {
      if (c.y1 > y + step || c.y1 <= g) continue;
      const dx = x - clamp(x, c.x0, c.x1), dz = z - clamp(z, c.z0, c.z1);
      if (dx * dx + dz * dz < r * r) g = c.y1;
    }
    return g;
  }
  pointBlocked(x, y, z) {
    for (const c of this.query(x, z, x, z)) if (y > c.y0 && y < c.y1) return true;
    return false;
  }

  // ---------- building helpers ----------
  building(x0, z0, x1, z1, h, hex, kind = 'win', y0 = 0) {
    const c = color(hex);
    if (kind === 'win') this.b.win.walls(x0, y0, z0, x1, y0 + h, z1, c, 3, 3.5);
    else this.b.plain.walls(x0, y0, z0, x1, y0 + h, z1, c, 4, 2);
    this.b.top.flat(x0, z0, x1, z1, y0 + h, c, 1.6, 1.6);
    this.addCollider(x0, z0, x1, z1, y0, y0 + h);
    if (y0 === 0) this.mapRects.push({ x0, z0, x1, z1, color: hex });
  }
  block(x0, y0, z0, x1, y1, z1, hex, collide = true) {
    const c = color(hex);
    this.b.plain.walls(x0, y0, z0, x1, y1, z1, c, 4, 2);
    this.b.top.flat(x0, z0, x1, z1, y1, c, 0.8, 0.8);
    if (collide) this.addCollider(x0, z0, x1, z1, y0, y1);
  }
  detail(x0, y0, z0, x1, y1, z1, hex) { this.b.detail.box(x0, y0, z0, x1, y1, z1, color(hex)); }
  door(x, z, w, facing) { // dark glass door on a building face
    if (facing === 's') this.detail(x - w / 2, 0.1, z, x + w / 2, 3, z + 0.15, '#26303c');
    else this.detail(x - w / 2, 0.1, z - 0.15, x + w / 2, 3, z, '#26303c');
  }
  sign(text, bg, fg, x, y, z, h, rotY = 0, maxW = 1e9) {
    const s = TX.sign(text, bg, fg);
    let w = h * s.aspect;
    if (w > maxW) { h *= maxW / w; w = maxW; }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: s.texture }));
    m.position.set(x, y, z); m.rotation.y = rotY;
    this.scene.add(m);
    return m;
  }
  place(name, icon, x, z, col) { this.places.push({ name, icon, x, z, color: col }); }
  tree(x, z) { this.treeSpots.push([x, z]); this.addCollider(x - 0.4, z - 0.4, x + 0.4, z + 0.4, 0, 2.6); }

  // ---------- the whole city ----------
  build() {
    const B = this.b;
    B.ground.flat(BOUNDS.x0 - 600, BOUNDS.z0 - 600, BOUNDS.x1 + 600, BOUNDS.z1 + 600, 0, color('#5aae4f'), 1.6, 1.6);
    this.buildRoads();
    for (let li = 0; li < N; li++) for (let lj = 0; lj < N; lj++) this.buildLot(li, lj);
    this.buildAirport();
    this.buildOutskirts();
    this.finish();
  }

  buildRoads() {
    const W = color('#ffffff'), y = 0.04;
    const id = (i, j) => j * (N + 1) + i;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      this.nodes.push({ x: i * P, z: j * P, links: [] });
      this.b.asphalt.flat(i * P - HALF, j * P - HALF, i * P + HALF, j * P + HALF, y, W, 8, 8);
    }
    const link = (a, b) => { this.nodes[a].links.push(b); this.nodes[b].links.push(a); };
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      if (i < N) { // east-west segment
        const x0 = i * P + HALF, x1 = (i + 1) * P - HALF, z0 = j * P - HALF, z1 = j * P + HALF;
        this.b.road.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [[x0 / 8, 1], [x1 / 8, 1], [x1 / 8, 0], [x0 / 8, 0]], W);
        link(id(i, j), id(i + 1, j));
        this.kerbParking(x0, x1, j * P, true, i * 31 + j);
      }
      if (j < N) { // north-south segment
        const z0 = j * P + HALF, z1 = (j + 1) * P - HALF, x0 = i * P - HALF, x1 = i * P + HALF;
        this.b.road.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [[z1 / 8, 0], [z1 / 8, 1], [z0 / 8, 1], [z0 / 8, 0]], W);
        link(id(i, j), id(i, j + 1));
        this.kerbParking(z0, z1, i * P, false, i * 17 + j * 5 + 3);
      }
    }
    this.mapRoads = true;
  }

  kerbParking(a0, a1, c, horizontal, seed) {
    const r = rng(seed * 977 + 13);
    if (r() > 0.45) return;
    const n = 1 + Math.floor(r() * 2);
    for (let k = 0; k < n; k++) {
      const t = a0 + 8 + r() * (a1 - a0 - 16), side = r() < 0.5 ? 1 : -1;
      if (horizontal) this.parking.push({ x: t, z: c + side * CURB, yaw: side > 0 ? Math.PI / 2 : -Math.PI / 2, kind: 'car' });
      else this.parking.push({ x: c - side * CURB, z: t, yaw: side > 0 ? 0 : Math.PI, kind: 'car' });
    }
  }

  buildLot(li, lj) {
    const x0 = li * P + HALF, z0 = lj * P + HALF, x1 = (li + 1) * P - HALF, z1 = (lj + 1) * P - HALF;
    const ix0 = x0 + SIDEWALK, iz0 = z0 + SIDEWALK, ix1 = x1 - SIDEWALK, iz1 = z1 - SIDEWALK;
    const d = lotDistrict(li, lj), r = rng(li * 1013 + lj * 7919 + 1);
    this.b.tiles.flat(x0, z0, x1, z1, 0.08, color('#c3c6cc'), 3, 3);
    const grassy = d === 'park' || d === 'brickwood';
    if (grassy) this.b.ground.flat(ix0, iz0, ix1, iz1, 0.12, color('#5fb454'), 1.6, 1.6);
    else this.b.tiles.flat(ix0, iz0, ix1, iz1, 0.12, color('#dedede'), 3, 3);
    this.lots.push({ x0: x0 + 1.5, z0: z0 + 1.5, x1: x1 - 1.5, z1: z1 - 1.5, d });
    const L = { ix0, iz0, ix1, iz1, r, li, lj };
    const special = `${li},${lj}`;
    if (special === '0,3') return this.carDealer(L);
    if (special === '1,3') return this.mainMall(L);
    if (special === '2,3') return this.accessoryShops(L);
    if (special === '1,1') return this.pizzaPlace(L);
    if (special === '2,2') return this.burgerStand(L);
    if (special === '3,1') return this.taxiDepot(L);
    if (special === '5,0') return this.constructionSite(L);
    if (special === '4,3') return this.blockTower(L);
    this[d](L);
  }

  // ---------- districts ----------
  downtown({ ix0, iz0, ix1, iz1, r }) {
    const mx = (ix0 + ix1) / 2, mz = (iz0 + iz1) / 2;
    for (const [a0, a1] of [[ix0, mx - 1], [mx + 1, ix1]]) for (const [b0, b1] of [[iz0, mz - 1], [mz + 1, iz1]]) {
      if (r() < 0.12) { this.tree((a0 + a1) / 2, (b0 + b1) / 2); continue; }
      const h = 22 + r() * 48, c = pick(r, TOWER);
      this.building(a0 + 1, b0 + 1, a1 - 1, b1 - 1, h, c);
      if (r() < 0.6) this.building(a0 + 3, b0 + 3, a1 - 3, b1 - 3, 6 + r() * 16, pick(r, TOWER), 'win', h);
    }
  }
  oldtown({ ix0, iz0, ix1, iz1, r }) {
    for (const [b0, b1] of [[iz0, iz0 + 15], [iz1 - 15, iz1]]) {
      const n = 2 + Math.floor(r() * 2), w = (ix1 - ix0) / n;
      for (let k = 0; k < n; k++) this.building(ix0 + k * w, b0, ix0 + (k + 1) * w - 0.6, b1, 6 + r() * 12, pick(r, WARM));
    }
    this.tree(ix0 + 6, (iz0 + iz1) / 2); this.tree(ix1 - 6, (iz0 + iz1) / 2);
  }
  mall({ ix0, iz0, ix1, iz1, r }) {
    for (const [b0, b1] of [[iz0, iz0 + 13], [iz1 - 13, iz1]]) {
      const w = (ix1 - ix0) / 3;
      for (let k = 0; k < 3; k++) this.building(ix0 + k * w + 0.4, b0, ix0 + (k + 1) * w - 0.4, b1, 6 + r() * 5, pick(r, SHOP));
    }
  }
  brickwood({ ix0, iz0, ix1, iz1, r, li, lj }) {
    const mx = (ix0 + ix1) / 2, mz = (iz0 + iz1) / 2;
    let n = 1;
    for (const [a0, a1] of [[ix0, mx], [mx, ix1]]) for (const [b0, b1, face] of [[iz0, mz, 'n'], [mz, iz1, 's']]) {
      const cx = (a0 + a1) / 2, w = 10, dpt = 8;
      const hz0 = face === 's' ? b1 - 5 - dpt : b0 + 5, hz1 = hz0 + dpt, h = 4.5 + r() * 2;
      this.building(cx - w / 2, hz0, cx + w / 2, hz1, h, pick(r, HOUSE));
      const rc = pick(r, ROOF);
      this.block(cx - w / 2 - 0.6, h, hz0 - 0.6, cx + w / 2 + 0.6, h + 0.8, hz1 + 0.6, rc);
      this.block(cx - w / 2 + 1, h + 0.8, hz0 + 1, cx + w / 2 - 1, h + 1.6, hz1 - 1, rc);
      this.block(cx - w / 2 + 2.6, h + 1.6, hz0 + 2.6, cx + w / 2 - 2.6, h + 2.4, hz1 - 2.6, rc);
      const dz = face === 's' ? hz1 : hz0;
      this.door(cx, dz, 1.6, face);
      this.houses.push({ x: cx, z: face === 's' ? dz + 3 : dz - 3, name: `${li * 100 + lj * 10 + n++} Brickwood Lane` });
      this.tree(cx + (r() < 0.5 ? -8 : 8), (hz0 + hz1) / 2);
    }
  }
  studport({ ix0, iz0, ix1, iz1, r }) {
    this.building(ix0 + 1, iz0 + 1, ix1 - 1, iz0 + 19, 9 + r() * 4, pick(r, ['#8a928d', '#6d8fb3', '#b89a6c', '#a0a5a9']), 'plain');
    for (let x = ix0 + 2; x < ix1 - 6; x += 3.4) {
      if (r() < 0.3) continue;
      const z = iz1 - 14 + (r() < 0.5 ? 0 : 7);
      this.block(x, 0, z, x + 2.6, 2.8, z + 6, pick(r, CONTAINER));
      if (r() < 0.35) this.block(x, 2.8, z, x + 2.6, 5.6, z + 6, pick(r, CONTAINER));
    }
  }
  park({ ix0, iz0, ix1, iz1, r, li, lj }) {
    const mx = (ix0 + ix1) / 2, mz = (iz0 + iz1) / 2;
    this.b.tiles.flat(mx - 2, iz0, mx + 2, iz1, 0.14, color('#e3cf9a'), 3, 3);
    this.b.tiles.flat(ix0, mz - 2, ix1, mz + 2, 0.14, color('#e3cf9a'), 3, 3);
    const pond = li === 6 && lj === 3;
    if (pond) {
      this.b.ground.flat(mx + 4, mz + 4, ix1 - 3, iz1 - 3, 0.16, color('#4fa3e0'), 1.6, 1.6);
      this.block(mx + 3, 0, mz + 3, ix1 - 2, 0.5, mz + 4, '#8a928d', false);
    }
    if (li === 7 && lj === 2) this.place('Greenplate Park', 'P', mx, mz, '#2f8a2f');
    for (let k = 0; k < 14; k++) {
      const x = ix0 + 2 + r() * (ix1 - ix0 - 4), z = iz0 + 2 + r() * (iz1 - iz0 - 4);
      if (Math.abs(x - mx) < 4 || Math.abs(z - mz) < 4) continue;
      if (pond && x > mx + 2 && z > mz + 2) continue;
      this.tree(x, z);
    }
  }

  // ---------- special places ----------
  blockTower({ ix0, iz0, ix1, iz1 }) {
    const mx = (ix0 + ix1) / 2, mz = (iz0 + iz1) / 2;
    this.building(mx - 13, mz - 13, mx + 13, mz + 13, 64, '#dfe6ee');
    this.building(mx - 10, mz - 10, mx + 10, mz + 10, 30, '#9fb3c8', 'win', 64);
    this.building(mx - 6, mz - 6, mx + 6, mz + 6, 18, '#dfe6ee', 'win', 94);
    this.block(mx - 0.5, 112, mz - 0.5, mx + 0.5, 124, mz + 0.5, '#c4281c');
    this.door(mx, mz + 13, 4, 's');
    this.sign('BLOCK TOWER', '#1e5aa8', '#ffffff', mx, 6, mz + 13.06, 2.4);
    this.place('Block Tower', 'T', mx, mz, '#1e5aa8');
  }
  carDealer({ ix0, iz0, ix1, iz1 }) {
    this.building(ix0 + 3, iz0 + 1, ix1 - 3, iz0 + 15, 8, '#a8d0f0');
    this.door((ix0 + ix1) / 2, iz0 + 15, 4, 's');
    this.sign('BRICK MOTORS', '#c4281c', '#ffffff', (ix0 + ix1) / 2, 6, iz0 + 15.06, 2.2);
    for (let row = 0; row < 2; row++) for (let k = 0; k < 4; k++)
      this.sale.push({ x: ix0 + 6 + k * 8.5, z: iz0 + 21 + row * 9, yaw: 0 });
    this.place('Brick Motors (car dealer)', '$', (ix0 + ix1) / 2, (iz0 + iz1) / 2, '#c4281c');
  }
  mainMall({ ix0, iz0, ix1, iz1 }) {
    const mx = (ix0 + ix1) / 2;
    this.building(ix0 + 1, iz0 + 1, ix1 - 1, iz1 - 5, 16, '#f4f4f4');
    this.block(ix0 + 1, 16, iz0 + 1, ix1 - 1, 17.2, iz1 - 5, '#e98bc4');
    this.detail(mx - 7, 5, iz1 - 5, mx + 7, 5.8, iz1 - 1, '#e98bc4');
    for (const s of [-1, 1]) this.block(mx + s * 6.5 - 0.4, 0, iz1 - 1.8, mx + s * 6.5 + 0.4, 5, iz1 - 1, '#f4f4f4');
    this.door(mx, iz1 - 5, 6, 's');
    this.sign('MAIN MALL', '#e0449a', '#ffffff', mx, 11, iz1 - 4.94, 4);
    this.place('Main Mall', 'M', mx, (iz0 + iz1) / 2, '#e0449a');
  }
  accessoryShops({ ix0, iz0, ix1, iz1, r }) {
    const shops = [['HAT SHACK', '#1e5aa8', '#ffd21f', 'Hat Shack'], ['COOL SPECS', '#222222', '#5be0ff', 'Cool Specs'], ['TOY THREADS', '#f29a3a', '#ffffff', 'Toy Threads']];
    const w = (ix1 - ix0) / 3;
    shops.forEach(([t, bg, fg, name], k) => {
      const a0 = ix0 + k * w + 0.4, a1 = ix0 + (k + 1) * w - 0.4;
      this.building(a0, iz1 - 13, a1, iz1, 7, pick(r, SHOP));
      this.door((a0 + a1) / 2, iz1, 2, 's');
      this.sign(t, bg, fg, (a0 + a1) / 2, 5.2, iz1 + 0.06, 1.6, 0, w - 2);
      this.place(name, 'S', (a0 + a1) / 2, iz1 - 6, '#8e44ad');
    });
    this.building(ix0 + 1, iz0, ix1 - 1, iz0 + 14, 10, pick(r, SHOP));
  }
  pizzaPlace(L) {
    const { ix0, iz0, ix1, iz1, r } = L;
    this.building(ix0, iz0, ix1, iz0 + 15, 10 + r() * 6, pick(r, WARM));
    this.building(ix0 + 2, iz1 - 14, ix0 + 20, iz1, 7, '#f4f4f4');
    this.block(ix0 + 2, 7, iz1 - 14, ix0 + 20, 7.8, iz1, '#c4281c');
    this.door(ix0 + 11, iz1, 2.4, 's');
    this.sign('STUD PIZZA', '#c4281c', '#ffffff', ix0 + 11, 5.2, iz1 + 0.06, 1.8);
    this.building(ix0 + 22, iz1 - 14, ix1, iz1, 9, pick(r, WARM));
    this.place('Stud Pizza (job)', 'J', ix0 + 11, iz1 - 7, '#e67e22');
  }
  burgerStand({ ix0, iz0, ix1, iz1, r }) {
    this.building(ix0, iz0, ix1, iz0 + 15, 8 + r() * 8, pick(r, WARM));
    const cx = ix0 + 12;
    this.building(cx - 7, iz1 - 11, cx + 7, iz1 - 3, 5, '#f2cd37');
    this.detail(cx - 7.5, 4, iz1 - 3, cx + 7.5, 4.5, iz1 - 0.5, '#c4281c');
    this.sign('BRICK BURGER', '#c4281c', '#ffd21f', cx, 5.9, iz1 - 2.94, 1.6);
    this.door(cx, iz1 - 3, 2, 's');
    this.place('Brick Burger (job)', 'J', cx, iz1 - 7, '#e67e22');
    this.building(ix1 - 12, iz1 - 14, ix1, iz1, 9, pick(r, WARM));
  }
  taxiDepot({ ix0, iz0, ix1, iz1 }) {
    this.building(ix0 + 1, iz0 + 1, ix1 - 1, iz0 + 16, 7, '#f2cd37', 'plain');
    this.detail(ix0 + 4, 0.1, iz0 + 15.9, ix0 + 14, 5, iz0 + 16.1, '#3a3a3a');
    this.detail(ix1 - 14, 0.1, iz0 + 15.9, ix1 - 4, 5, iz0 + 16.1, '#3a3a3a');
    this.sign('BLOCK CAB CO.', '#222222', '#ffd21f', (ix0 + ix1) / 2, 6, iz0 + 16.06, 1.8, 0, 14);
    for (let k = 0; k < 4; k++) this.parking.push({ x: ix0 + 6 + k * 8.5, z: iz1 - 6, yaw: 0, kind: 'taxi' });
    this.place('Block Cab Co. (job)', 'J', (ix0 + ix1) / 2, (iz0 + iz1) / 2, '#e67e22');
  }
  constructionSite({ ix0, iz0, ix1, iz1, r }) {
    const F = '#f29a3a';
    this.block(ix0, 0, iz0, ix1, 1.4, iz0 + 0.5, F);
    this.block(ix0, 0, iz0, ix0 + 0.5, 1.4, iz1, F);
    this.block(ix1 - 0.5, 0, iz0, ix1, 1.4, iz1, F);
    this.block(ix0, 0, iz1 - 0.5, ix0 + 14, 1.4, iz1, F);
    this.block(ix1 - 14, 0, iz1 - 0.5, ix1, 1.4, iz1, F);
    // half-built frame
    const fx0 = ix0 + 4, fz0 = iz0 + 4;
    for (const x of [fx0, fx0 + 9, fx0 + 18]) for (const z of [fz0, fz0 + 9]) this.block(x, 0, z, x + 1, 10, z + 1, '#a0a5a9');
    this.block(fx0, 5, fz0, fx0 + 19, 5.6, fz0 + 10, '#a0a5a9');
    this.block(fx0, 10, fz0, fx0 + 19, 10.6, fz0 + 10, '#a0a5a9');
    // crane
    const cx = ix1 - 8, cz = iz0 + 8;
    this.block(cx - 1, 0, cz - 1, cx + 1, 30, cz + 1, '#f2cd37');
    this.block(cx - 22, 30, cz - 0.8, cx + 7, 31.4, cz + 0.8, '#f2cd37');
    this.block(cx + 4, 27, cz - 1.5, cx + 7, 30, cz + 1.5, '#6d6e70');
    this.block(cx - 18.2, 18, cz - 0.1, cx - 17.8, 30, cz + 0.1, '#333333', false);
    // brick piles waiting to be stacked
    for (let k = 0; k < 6; k++) {
      const x = ix0 + 4 + k * 3.4, z = iz1 - 8;
      const n = 1 + Math.floor(r() * 3);
      for (let s = 0; s < n; s++) this.block(x, s * 1, z, x + 2.4, s + 1, z + 1.6, pick(r, CONTAINER));
    }
    this.block(ix0 + 17, 0, iz1 - 0.3, ix0 + 17.4, 3.5, iz1, '#6d6e70');
    this.sign('CONSTRUCTION SITE', '#f2cd37', '#222222', (ix0 + ix1) / 2, 3.2, iz1 + 0.06, 1.2);
    this.place('Construction Site (job)', 'J', (ix0 + ix1) / 2, (iz0 + iz1) / 2, '#e67e22');
  }

  // ---------- the airport (west of the city) ----------
  buildAirport() {
    const W = color('#ffffff'), y = 0.04;
    // highway from the airport into the city along z = 4 * P
    const hz = 4 * P, hx0 = -76, hx1 = -HALF;
    this.b.road.quad([[hx0, y, hz + HALF], [hx1, y, hz + HALF], [hx1, y, hz - HALF], [hx0, y, hz - HALF]],
      [[hx0 / 8, 1], [hx1 / 8, 1], [hx1 / 8, 0], [hx0 / 8, 0]], W);
    this.b.asphalt.flat(-100, hz - 12, -76, hz + 12, y, W, 8, 8);
    const air = this.nodes.length;
    this.nodes.push({ x: -88, z: hz, links: [] });
    const gate = 4 * (N + 1) + 0;
    this.nodes[air].links.push(gate); this.nodes[gate].links.push(air);
    // welcome gantry over the highway
    for (const s of [-1, 1]) this.block(-22, 0, hz + s * 8 - 0.6, -20.8, 8.4, hz + s * 8 + 0.6, '#6d6e70');
    this.block(-22, 7.2, hz - 8.6, -20.8, 8.4, hz + 8.6, '#6d6e70');
    this.sign('WELCOME TO BLOCK CITY', '#1e5aa8', '#ffffff', -22.06, 9.6, hz, 2.2, -Math.PI / 2);
    this.sign('AIRPORT', '#1e5aa8', '#ffffff', -20.74, 9.6, hz, 2.2, Math.PI / 2);
    this.block(-22, 8.4, hz - 7, -20.8, 10.8, hz + 7, '#6d6e70', false);
    // terminal
    this.b.tiles.flat(-160, 204, -30, 212, 0.08, color('#c3c6cc'), 3, 3);
    this.building(-160, 172, -30, 204, 12, '#e8eef4');
    this.block(-160, 12, 172, -30, 13, 204, '#1e5aa8');
    this.door(-88, 204, 8, 's');
    this.detail(-100, 5, 204, -76, 5.6, 210, '#1e5aa8');
    for (const x of [-99, -77]) this.block(x - 0.5, 0, 209, x + 0.5, 5, 210, '#f4f4f4');
    this.sign('BLOCK CITY AIRPORT', '#1e5aa8', '#ffffff', -118, 9, 204.06, 3);
    this.sign('ARRIVALS', '#f2cd37', '#222222', -88, 6.8, 210.06, 1.1);
    // control tower
    this.building(-26, 180, -18, 188, 26, '#dadada', 'plain');
    this.building(-29, 177, -15, 191, 5, '#5d7fa3', 'win', 26);
    this.block(-29.5, 31, 176.5, -14.5, 32, 191.5, '#6d6e70');
    // parking lot
    this.b.asphalt.flat(-160, 236, -100, 292, y, W, 8, 8);
    for (let k = 0; k < 9; k++) {
      for (const [z, yaw] of [[246, Math.PI], [282, 0]]) {
        const x = -155 + k * 6.2;
        this.detail(x + 3, 0.05, z - 4, x + 3.2, 0.07, z + 4, '#eeeeee');
        if ((k * 7 + z) % 3 !== 0) this.parking.push({ x, z, yaw, kind: 'car' });
      }
    }
    // apron, runway, a parked plane
    this.b.asphalt.flat(-210, 124, -20, 172, y, W, 8, 8);
    const rz0 = RUNWAY_Z - 12, rz1 = RUNWAY_Z + 12, rx0 = -700, rx1 = -210;
    this.b.runway.quad([[rx0, y, rz1], [rx1, y, rz1], [rx1, y, rz0], [rx0, y, rz0]], [[rx0 / 16, 1], [rx1 / 16, 1], [rx1 / 16, 0], [rx0 / 16, 0]], W);
    const pl = makePlane('#c4281c');
    pl.position.set(-60, 0, 146); pl.rotation.y = Math.PI / 2;
    this.scene.add(pl);
    this.addCollider(-79.5, 144, -41, 148, 0, 6.5);
    this.addCollider(-63, 129, -56, 163, 3, 3.6);
    this.addCollider(-60, 138.9, -55.5, 141.1, 1, 3.2);
    this.addCollider(-60, 150.9, -55.5, 153.1, 1, 3.2);
    this.mapRects.push({ x0: -79, z0: 144, x1: -41, z1: 148, color: '#f4f4f4' }, { x0: -63, z0: 129, x1: -56, z1: 163, color: '#f4f4f4' });
    this.place('Block City Airport', 'A', -95, 188, '#1e5aa8');
    this.airportMap = { road: [hx0, hz - HALF, hx1, hz + HALF], lots: [[-100, hz - 12, -76, hz + 12], [-160, 236, -100, 292], [-210, 124, -20, 172]], runway: [rx0, rz0, rx1, rz1] };
  }

  buildOutskirts() {
    const r = rng(4242);
    let placed = 0;
    while (placed < 220) {
      const x = BOUNDS.x0 + r() * (BOUNDS.x1 - BOUNDS.x0), z = BOUNDS.z0 + r() * (BOUNDS.z1 - BOUNDS.z0);
      const inCity = x > -HALF - 4 && x < CITY + HALF + 4 && z > -HALF - 4 && z < CITY + HALF + 4;
      const inAirport = x < -10 && z > 96 && z < 300 && x > -720;
      if (inCity || inAirport) continue;
      this.tree(x, z); placed++;
    }
  }

  finish() {
    const S = this.scene, B = this.b;
    const mat = (map, extra = {}) => new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.55, ...extra });
    const studs = TX.studs();
    S.add(B.win.mesh(mat(TX.windows(), { roughness: 0.45 })));
    S.add(B.plain.mesh(mat(TX.plain())));
    S.add(B.top.mesh(mat(studs)));
    S.add(B.detail.mesh(plastic));
    for (const [b, tex] of [[B.road, TX.road()], [B.asphalt, TX.asphalt()], [B.tiles, TX.tiles()], [B.runway, TX.runway()], [B.ground, studs]])
      S.add(b.mesh(mat(tex, { roughness: 0.9 }), false));
    const trees = new THREE.InstancedMesh(treeGeometry(), plastic, this.treeSpots.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const r = rng(99);
    this.treeSpots.forEach(([x, z], i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.floor(r() * 4) * Math.PI / 2);
      const k = 0.85 + r() * 0.35; s.set(k, k, k); p.set(x, 0, z);
      trees.setMatrixAt(i, m.compose(p, q, s));
    });
    trees.castShadow = true; trees.receiveShadow = true;
    S.add(trees);
    this.b = null;
  }

  // Random point on a driving lane, at least minDist from (px, pz). Returns {a, b, t} for traffic.
  randomLane(r, px = 1e9, pz = 1e9, minDist = 0) {
    for (let tries = 0; tries < 50; tries++) {
      const a = Math.floor(r() * this.nodes.length);
      const links = this.nodes[a].links;
      const b = links[Math.floor(r() * links.length)];
      const A = this.nodes[a], Bn = this.nodes[b], t = 0.2 + r() * 0.6;
      if (Math.hypot(A.x + (Bn.x - A.x) * t - px, A.z + (Bn.z - A.z) * t - pz) >= minDist) return { a, b, t };
    }
    return { a: 0, b: this.nodes[0].links[0], t: 0.5 };
  }
}
