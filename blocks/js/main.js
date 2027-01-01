// Blocks VS Humans — start-up, screens (title, colour pick, landing scene) and the main loop.
import * as THREE from 'three';
import { City, AIRPORT_SPAWN, RUNWAY_Z } from './city.js?v=1798844975';
import { Player } from './player.js?v=1798844975';
import { Cars } from './cars.js?v=1798844975';
import { People } from './people.js?v=1798844975';
import { CameraRig } from './camera.js?v=1798844975';
import { Hud } from './hud.js?v=1798844975';
import { Input } from './input.js?v=1798844975';
import { makePlane } from './models.js?v=1798844975';
import * as Save from './save.js?v=1798844975';
import { selftest } from './selftest.js?v=1798844975';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

// ---------- renderer & scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, preserveDrawingBuffer: params.has('shot') });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#8fcdf2');
scene.fog = new THREE.Fog('#b4ddf5', 220, 760);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 3000);
scene.add(new THREE.HemisphereLight('#e4f4ff', '#58784a', 1.25));
const sun = new THREE.DirectionalLight('#fff6e8', 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 });
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- the world ----------
const city = new City(scene);
const cars = new Cars(scene, city);
const people = new People(scene, city);
// Enzo's Games account: the save is kept online for whoever is signed in (see js/account.js)
EnzoAccount.init({ game: 'blocks', keys: ['blocks_vs_humans_save_v1'], title: 'Blocks VS Humans', reload: true });
let save = Save.load();
const player = new Player(scene, city, save?.color || '#c4281c');
const rig = new CameraRig(camera, city);
const hud = new Hud(city);

// ---------- screens ----------
const COLORS = [
  ['Red', '#c4281c'], ['Blue', '#1e5aa8'], ['Yellow', '#f2cd37'], ['Green', '#4b974a'], ['White', '#f4f4f4'], ['Black', '#222222'],
  ['Orange', '#da8541'], ['Lime', '#a5ca18'], ['Pink', '#e98bc4'], ['Purple', '#8e44ad'], ['Tan', '#e4cd9e'], ['Sky Blue', '#5be0ff'],
  ['Gray', '#8a928d'], ['Brown', '#6b4226'], ['Dark Red', '#7b1c16'], ['Teal', '#1a8a8a'],
];
let state = 'title', t = 0, plane = null, bigMap = false, saveTimer = 0;

// ---- moving between buttons with a controller, the arrow keys or a TV remote ----
let focused = null, stickWas = 0;
function menuNav() {
  if (EnzoAccount.isOpen) return;
  const root = state === 'title' ? $('title') : state === 'color' ? $('colors') : null;
  if (!root) return;
  const items = [...root.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
  if (!items.length) return;
  let dir = null;
  if (Input.hit('ArrowLeft')) dir = [-1, 0]; if (Input.hit('ArrowRight')) dir = [1, 0];
  if (Input.hit('ArrowUp')) dir = [0, -1]; if (Input.hit('ArrowDown')) dir = [0, 1];
  const p = Input.pad, stick = Math.abs(p.lx) > 0.6 || Math.abs(p.ly) > 0.6;
  if (stick && !stickWas) dir = Math.abs(p.lx) > Math.abs(p.ly) ? [Math.sign(p.lx), 0] : [0, Math.sign(p.ly)];
  stickWas = stick;
  if (!items.includes(focused)) { focused = null; if (dir || Input.hit('Space', 'Enter') || Input.pad.connected) { focus(items[0]); return; } }
  if (dir && focused) {
    const r0 = focused.getBoundingClientRect(), c0 = [r0.left + r0.width / 2, r0.top + r0.height / 2];
    let best = null, bd = 1e9;
    for (const b of items) {
      if (b === focused) continue;
      const r = b.getBoundingClientRect(), dx = r.left + r.width / 2 - c0[0], dy = r.top + r.height / 2 - c0[1];
      const along = dx * dir[0] + dy * dir[1], side = Math.abs(dx * dir[1] - dy * dir[0]);
      if (along <= 4) continue;
      const d = along + side * 2.5;
      if (d < bd) { bd = d; best = b; }
    }
    if (best) focus(best);
  }
  if (focused && Input.hit('Space', 'Enter')) focused.click();
}
function focus(b) {
  document.querySelectorAll('.focus').forEach((e) => e.classList.remove('focus'));
  focused = b; if (b) b.classList.add('focus');
}

function show(id, on) { $(id).style.display = on ? '' : 'none'; }
function setState(s) {
  state = s; t = 0;
  show('title', s === 'title'); show('colors', s === 'color'); show('hud', s === 'play'); show('caption', s === 'intro');
  if (s !== 'play' && document.pointerLockElement) document.exitPointerLock();
}

$('btnContinue').style.display = save ? '' : 'none';
$('btnNew').onclick = () => {
  // ask twice instead of a pop-up box (pop-ups can't be answered with a controller)
  if (save && $('btnNew').dataset.sure !== '1') { $('btnNew').dataset.sure = '1'; $('btnNew').textContent = 'Replace my save?'; return; }
  setState('color');
};
$('btnContinue').onclick = () => startPlay(false);
$('btnAccount').onclick = () => EnzoAccount.open();
const accountLabel = () => { const a = EnzoAccount.current, t = a ? '👤 ' + a.name : '👤 Sign in'; if ($('btnAccount').textContent !== t) $('btnAccount').textContent = t; };

const sw = $('swatches');
for (const [name, hex] of COLORS) {
  const b = document.createElement('button');
  b.className = 'swatch'; b.style.background = hex; b.title = name;
  b.onclick = () => {
    player.setColor(hex);
    document.querySelectorAll('.swatch').forEach((e) => e.classList.remove('picked'));
    b.classList.add('picked'); $('colorName').textContent = name;
  };
  if (hex === player.color) { b.classList.add('picked'); $('colorName').textContent = name; }
  sw.appendChild(b);
}
$('btnFly').onclick = () => startIntro();

function startIntro() {
  setState('intro');
  plane = makePlane('#1e5aa8');
  plane.rotation.order = 'YXZ';
  plane.rotation.y = Math.PI / 2;
  scene.add(plane);
  player.model.group.visible = false;
}

function startPlay(fresh) {
  if (plane) { scene.remove(plane); plane = null; }
  if (fresh || !save) {
    player.place(AIRPORT_SPAWN.x, AIRPORT_SPAWN.z, AIRPORT_SPAWN.yaw);
    rig.yaw = AIRPORT_SPAWN.yaw;
    hud.message('Welcome to Block City! Find a ride into town.', 5);
  } else {
    player.place(save.x, save.z, save.yaw);
    rig.yaw = save.yaw;
    hud.message('Welcome back!', 3);
  }
  player.car = null; player.sync();
  rig.pitch = 0.28;
  Input.mouse();
  setState('play');
  rig.update(0, player, player.yaw, false, 0, { x: 0, y: 0 }, true);
  writeSave();
}

function writeSave() {
  save = { color: player.color, x: player.x, z: player.z, yaw: player.yaw };
  Save.store(save);
}
addEventListener('beforeunload', () => { if (state === 'play') writeSave(); });

renderer.domElement.addEventListener('click', () => {
  if (state === 'play' && !document.pointerLockElement) renderer.domElement.requestPointerLock?.();
});

// ---------- per-state updates ----------
function titleCam() {
  const a = t * 0.05;
  camera.position.set(224 + Math.cos(a) * 230, 95, 224 + Math.sin(a) * 230);
  camera.lookAt(224, 15, 224);
}
function colorCam() {
  const S = AIRPORT_SPAWN, a = t * 0.5;
  player.place(S.x, S.z, a * 0.6 + Math.PI);
  player.model.group.visible = true;
  camera.position.set(S.x + Math.sin(0.35) * 5.2, 2.3, S.z + Math.cos(0.35) * 5.2);
  camera.lookAt(S.x, -0.2, S.z);
}

const INTRO = 13;
function intro() {
  if (t > 0.3 && (Input.hit('Space', 'Enter', 'Escape') || clicked)) t = Math.max(t, INTRO - 1);
  let x, y, pitch = 0;
  if (t < 6) {
    const s = t / 6;
    x = -1100 + 480 * s; y = 60 * Math.pow(1 - s, 1.5); pitch = -0.08 * (1 - s) - 0.04;
  } else {
    const s = Math.min(1, (t - 6) / 6);
    x = -620 + 400 * (1 - (1 - s) * (1 - s)); y = 0;
  }
  plane.position.set(x, y, RUNWAY_Z);
  plane.rotation.x = pitch;
  if (t < 6) { camera.position.set(x - 40, y + 9, RUNWAY_Z + 24); camera.lookAt(x + 12, y + 3, RUNWAY_Z); }
  else { camera.position.set(-430, 5, RUNWAY_Z + 42); camera.lookAt(x, 4, RUNWAY_Z); }
  $('captionText').textContent = t < 5.5 ? 'Flying to Block City…' : 'Welcome to Block City! Time to start a new life.';
  $('fade').style.opacity = t > INTRO - 1 ? Math.min(1, t - (INTRO - 1)) : t < 0.6 ? 1 - t / 0.6 : 0;
  if (t >= INTRO) { startPlay(true); $('fade').style.opacity = 0; }
}

const key = (k, padButton) => (Input.pad.connected ? `(${padButton})` : k);

function play(dt) {
  const mouse = Input.mouse();
  if (Input.hit('KeyC')) rig.toggle();
  if (Input.hit('KeyM')) bigMap = !bigMap;
  if (Input.hit('KeyH')) $('help').classList.toggle('hidden');

  let promptText = '';
  if (player.car) {
    if (Input.hit('KeyE') && Math.abs(player.car.speed) < 8) {
      const p = cars.exit(player.car);
      player.car = null;
      player.place(p.x, p.z, player.yaw, p.y);
    }
    promptText = `${key('E', 'Y')} — Get out`;
  } else {
    const c = cars.nearest(player.x, player.z, 1.6);
    if (c) {
      if (c.type === 'sale') {
        promptText = 'For sale at Brick Motors — buying cars comes soon!';
      } else {
        promptText = `${key('E', 'Y')} — ${c.stolen || c.type === 'abandoned' ? 'Get in' : 'Steal this car'}`;
        if (Input.hit('KeyE')) {
          const out = cars.enter(c, player.color);
          if (out) people.wanderer(out.x, out.z, out.hex);
          player.car = c;
          player.sync();
          promptText = '';
        }
      }
    }
  }
  if (!player.car) {
    const obs = cars.obstaclesNear(player.x, player.z, 8).concat(people.circlesNear(player.x, player.z, 4));
    player.update(dt, rig.yaw, obs);
  }
  cars.update(dt, player);
  if (player.car) { player.x = player.car.x; player.z = player.car.z; player.y = 0; player.yaw = player.car.yaw; }
  people.update(dt, cars, player.x, player.z);

  const car = player.car;
  rig.update(dt, player, player.yaw, !!car, car ? car.speed : 0, mouse);
  hud.update(dt, player.x, player.z, player.yaw, rig.yaw, !!car, bigMap);
  hud.prompt(promptText);
  if ((saveTimer += dt) > 5) { saveTimer = 0; writeSave(); }
}

// ---------- main loop ----------
let clicked = false;
addEventListener('mousedown', () => { clicked = true; });
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  t += dt;
  Input.poll();
  menuNav();
  if (state === 'title') accountLabel();
  document.body.classList.toggle('pad', Input.pad.connected);
  if (state === 'title') { titleCam(); cars.update(dt, player); people.update(dt, cars, 224, 224); }
  else if (state === 'color') { colorCam(); people.update(dt, cars, player.x, player.z); cars.update(dt, player); }
  else if (state === 'intro') { intro(); cars.update(dt, player); people.update(dt, cars, camera.position.x, camera.position.z); }
  else play(dt);
  const f = state === 'play' ? player : { x: camera.position.x, y: 0, z: camera.position.z };
  sun.position.set(f.x + 60, 110, f.z + 45);
  sun.target.position.set(f.x, 0, f.z);
  renderer.render(scene, camera);
  Input.endFrame();
  clicked = false;
  requestAnimationFrame(frame);
}

// test hooks: ?state=play&x=..&z=..&yaw=..&cam=top  (used for screenshots)
if (params.has('state')) {
  const s = params.get('state');
  if (s === 'play') {
    startPlay(true);
    if (params.has('x')) player.place(+params.get('x'), +params.get('z'), +(params.get('yaw') || 0));
    rig.yaw = player.yaw;
    if (params.get('cam') === 'top') rig.mode = 'top';
    if (params.has('drive')) { const c = cars.list.filter((k) => k.type === 'parked').sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))[0]; if (c) { cars.enter(c, player.color); player.car = c; } }
  } else if (s === 'color') setState('color');
  else if (s === 'intro') { startIntro(); t = +(params.get('t') || 0); }
} else setState('title');
if (params.has('map')) bigMap = true;
if (params.has('clean')) document.body.classList.add('clean'); // screenshots without menus
window.__game = { city, cars, people, player, rig, get state() { return state; } };
$('loading').remove();
if (params.has('selftest')) {
  Save.clear();
  let lines;
  try { lines = selftest({ play, player, cars, people, city, startPlay, rig, poll: () => Input.poll(), endFrame: () => Input.endFrame() }); }
  catch (e) { lines = ['FAIL crashed: ' + e.message + ' ' + (e.stack || '').split('\n')[1]]; }
  Save.clear();
  const d = document.createElement('pre');
  d.id = 'selftest';
  d.style.cssText = 'position:fixed;inset:0;margin:0;padding:16px;z-index:99;background:#fff;color:#000;font:15px monospace';
  d.textContent = lines.join('\n') + '\n\n' + (lines.every((l) => l.startsWith('PASS')) ? 'ALL PASSED' : 'SOME FAILED');
  document.body.appendChild(d);
} else if (params.has('shot')) {
  // screenshot mode: run some frames right away, then show the picture as an image
  // (headless browsers don't capture a live WebGL canvas)
  const n = +(params.get('frames') || 40);
  for (let i = 0; i < n; i++) {
    t += 1 / 30;
    if (state === 'play') play(1 / 30); else if (state === 'intro') intro(); else if (state === 'title') titleCam(); else colorCam();
    if (state !== 'play') { cars.update(1 / 30, player); people.update(1 / 30, cars, player.x, player.z); }
    const f = state === 'play' ? player : { x: camera.position.x, y: 0, z: camera.position.z };
    sun.position.set(f.x + 60, 110, f.z + 45); sun.target.position.set(f.x, 0, f.z);
    Input.endFrame();
  }
  renderer.render(scene, camera);
  const img = new Image();
  img.src = renderer.domElement.toDataURL();
  img.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0';
  if (params.has('debug')) {
    const gl = renderer.getContext(), px = new Uint8Array(4);
    gl.readPixels(innerWidth / 2, innerHeight / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;top:100px;left:10px;z-index:99;color:#000;background:#fff;font:16px monospace';
    d.textContent = `calls ${renderer.info.render.calls} tris ${renderer.info.render.triangles} px ${px} cam ${camera.position.toArray().map((v) => v.toFixed(1))} size ${innerWidth}x${innerHeight}`;
    document.body.appendChild(d);
  }
  document.body.prepend(img);
  renderer.domElement.style.display = 'none';
} else frame();
