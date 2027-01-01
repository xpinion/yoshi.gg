// 3D models built from boxes and cylinders: brick people, cars, the plane, trees.
// Every model faces +z (its "forward").
import * as THREE from 'three';
import { Builder, color } from './builder.js?v=1798839130';

export const PITCH = 0.8; // width of one stud
export const plastic = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0 });
const footMat = new THREE.MeshStandardMaterial({ color: '#2a2a2e', roughness: 0.5 });
const WHITE = color('#ffffff'), BLACK = color('#111111');

const studGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.18, 16);
const discGeo = new THREE.CylinderGeometry(1, 1, 0.04, 20);
const M = () => new THREE.Matrix4();

function stud(b, x, y, z, c) { b.addGeo(studGeo, M().makeTranslation(x, y + 0.09, z), c); }
function studGrid(b, nx, nz, y, c, ox = 0, oz = 0) {
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++)
    stud(b, ox + (i - (nx - 1) / 2) * PITCH, y, oz + (j - (nz - 1) / 2) * PITCH, c);
}
// A round disc on a +z facing surface.
function faceDisc(b, x, y, z, r, c) {
  b.addGeo(discGeo, M().makeTranslation(x, y, z).multiply(M().makeRotationX(Math.PI / 2)).multiply(M().makeScale(r, 1, r)), c);
}
function face(b, w, y, z) {
  const r = Math.min(0.2, w * 0.16);
  for (const s of [-1, 1]) {
    faceDisc(b, s * w * 0.22, y, z + 0.02, r, WHITE);
    faceDisc(b, s * w * 0.22, y - r * 0.15, z + 0.045, r * 0.5, BLACK);
  }
}

// ---- Brick people (the player and everyone in Block City) ----
const FEET = 0.45;
const bodyCache = new Map();
function brickBodyGeo(hex, sw, sd, bh) {
  const key = `${hex}|${sw}|${sd}|${bh}`;
  if (!bodyCache.has(key)) {
    const b = new Builder(), c = color(hex);
    const W = sw * PITCH, D = sd * PITCH;
    b.box(-W / 2, FEET, -D / 2, W / 2, FEET + bh, D / 2, c);
    studGrid(b, sw, sd, FEET + bh, c);
    face(b, W, FEET + bh * 0.62, D / 2);
    b.box(-Math.min(0.2, W * 0.15), FEET + bh * 0.3, D / 2, Math.min(0.2, W * 0.15), FEET + bh * 0.3 + 0.06, D / 2 + 0.03, BLACK);
    bodyCache.set(key, b.geometry());
  }
  return bodyCache.get(key);
}
const footGeo = new THREE.BoxGeometry(0.42, FEET, 0.6).translate(0, -FEET / 2, 0.05);

export function makeBrick(hex, sw = 2, sd = 2, bh = 1.15) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(brickBodyGeo(hex, sw, sd, bh), plastic);
  body.castShadow = true;
  group.add(body);
  const W = sw * PITCH, D = sd * PITCH;
  const feet = [-1, 1].map((s) => {
    const hip = new THREE.Group();
    hip.position.set(s * Math.max(0.2, W * 0.25), FEET, 0);
    const f = new THREE.Mesh(footGeo, footMat);
    f.castShadow = true;
    hip.add(f); group.add(hip);
    return hip;
  });
  return { group, body, feet, W, D, H: FEET + bh + 0.18, radius: Math.max(W, D) * 0.5 + 0.05 };
}

// Walk animation: swing the feet and bob the body. phase grows with distance walked.
export function animateBrick(m, phase, moving, airborne) {
  const swing = airborne ? 0.5 : moving ? Math.sin(phase) * 0.7 : 0;
  m.feet[0].rotation.x = swing;
  m.feet[1].rotation.x = airborne ? -0.5 : -swing;
  m.body.position.y = moving && !airborne ? Math.abs(Math.sin(phase)) * 0.12 : 0;
  m.body.rotation.z = moving && !airborne ? Math.sin(phase) * 0.05 : 0;
}

// ---- Cars ----
const carCache = new Map();
const driverCache = new Map();
function carGeo(hex, kind) {
  const key = hex + kind;
  if (carCache.has(key)) return carCache.get(key);
  const b = new Builder(), c = color(hex);
  const glass = color('#26303c'), dark = color('#3a3a3a'), tyre = color('#1b1b1b'), hub = color('#b8b8b8');
  b.box(-1.1, 0.35, -2.2, 1.1, 1.15, 2.2, c);
  b.box(-1.12, 0.35, 2.05, 1.12, 0.62, 2.3, dark);
  b.box(-1.12, 0.35, -2.3, 1.12, 0.62, -2.05, dark);
  b.box(-0.96, 1.15, -1.35, 0.96, 1.86, 0.55, glass);
  b.box(-0.99, 1.86, -1.45, 0.99, 2.0, 0.65, c);
  studGrid(b, 2, 2, 1.15, c, 0, 1.45);
  studGrid(b, 2, 2, 2.0, c, 0, -0.4);
  for (const s of [-1, 1]) {
    b.box(s * 0.55, 0.75, 2.2, s * 0.95, 0.97, 2.26, color('#fff4b8'));
    b.box(s * 0.55, 0.75, -2.26, s * 0.95, 0.97, -2.2, color('#e02020'));
    for (const z of [-1.45, 1.45]) {
      b.addGeo(new THREE.CylinderGeometry(0.42, 0.42, 0.36, 16), M().makeTranslation(s * 1.02, 0.42, z).multiply(M().makeRotationZ(Math.PI / 2)), tyre);
      b.addGeo(new THREE.CylinderGeometry(0.2, 0.2, 0.38, 12), M().makeTranslation(s * 1.02, 0.42, z).multiply(M().makeRotationZ(Math.PI / 2)), hub);
    }
  }
  if (kind === 'taxi') {
    b.box(-0.45, 2.0, -0.75, 0.45, 2.35, -0.25, color('#222222'));
    b.box(-0.46, 2.1, -0.76, 0.46, 2.25, -0.24, color('#ffd21f'));
  }
  const g = b.geometry();
  carCache.set(key, g);
  return g;
}
function driverGeo(hex) {
  if (!driverCache.has(hex)) {
    const b = new Builder(), c = color(hex);
    b.box(-0.32, 0, -0.32, 0.32, 0.55, 0.32, c);
    studGrid(b, 1, 1, 0.55, c);
    face(b, 0.64, 0.34, 0.32);
    driverCache.set(hex, b.geometry());
  }
  return driverCache.get(hex);
}

export function makeCar(hex, kind = 'car', driverHex = null) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(carGeo(hex, kind), plastic);
  body.castShadow = true;
  group.add(body);
  const driver = new THREE.Mesh(driverGeo(driverHex || '#f2cd37'), plastic);
  driver.position.set(0.45, 1.2, -0.35);
  driver.visible = !!driverHex;
  group.add(driver);
  return { group, driver };
}
// Changes the brick shown in the driver's seat (null = empty seat).
export function setDriver(car, hex) {
  if (hex) car.driver.geometry = driverGeo(hex);
  car.driver.visible = !!hex;
}

// ---- The airliner used in the landing scene and parked at the gate ----
export function makePlane(stripe = '#1e5aa8') {
  const b = new Builder();
  const W = color('#f4f4f4'), S = color(stripe), G = color('#8c8c8c'), D = color('#26303c'), K = color('#1b1b1b');
  b.box(-2, 2.5, -15, 2, 6.5, 15, W);
  b.box(-1.6, 3, 15, 1.6, 6, 18.5, W);
  b.box(-1.2, 4.9, 17.4, 1.2, 5.8, 18.55, D);
  b.box(-1.5, 4, -19.5, 1.5, 6.5, -15, W);
  b.box(-0.3, 6.5, -19.5, 0.3, 12.5, -14.5, S);
  b.box(-6.5, 5.6, -19.5, 6.5, 6.1, -16.5, W);
  b.box(-17, 3, -3, 17, 3.6, 4, W);
  b.box(-2.03, 4.3, -15, 2.03, 4.7, 18.6, S);
  for (let z = -13; z <= 14; z += 1.6) b.box(-2.04, 5.1, z, 2.04, 5.7, z + 0.7, D);
  for (let z = -14; z <= 14; z += PITCH * 2) { stud(b, -1.2, 6.5, z, W); stud(b, 1.2, 6.5, z, W); }
  for (const s of [-1, 1]) {
    b.addGeo(new THREE.CylinderGeometry(1.1, 1.1, 4.5, 16), M().makeTranslation(s * 7, 2.1, 2.5).multiply(M().makeRotationX(Math.PI / 2)), G);
    b.box(s * 3 - 0.3, 0.9, -2.5, s * 3 + 0.3, 2.6, -1.9, G);
    b.box(s * 3 - 0.5, 0, -2.9, s * 3 + 0.5, 1, -1.5, K);
  }
  b.box(-0.3, 0.9, 11.7, 0.3, 2.6, 12.3, G);
  b.box(-0.5, 0, 11.3, 0.5, 1, 12.7, K);
  const m = b.mesh(plastic);
  const g = new THREE.Group();
  g.add(m);
  return g;
}

// ---- Tree (used with an InstancedMesh) ----
export function treeGeometry() {
  const b = new Builder(), L = color('#4b9f4a'), L2 = color('#3f8a3e'), T = color('#6b4226');
  b.box(-0.4, 0, -0.4, 0.4, 2.6, 0.4, T);
  b.box(-1.8, 2.4, -1.8, 1.8, 3.6, 1.8, L2);
  b.box(-1.4, 3.6, -1.4, 1.4, 4.8, 1.4, L);
  b.box(-0.8, 4.8, -0.8, 0.8, 5.8, 0.8, L2);
  studGrid(b, 2, 2, 5.8, L2);
  return b.geometry();
}
