// On-screen info: district name, prompts, the minimap (turns with the camera) and the big map (M).
import { N, P, HALF, CITY, BOUNDS, lotDistrict, DISTRICTS, districtAt } from './city.js?v=1798844975';

const MX0 = -720, MZ0 = BOUNDS.z0, MX1 = BOUNDS.x1, MZ1 = BOUNDS.z1; // map covers this world area
const ROADW = 12;
const $ = (id) => document.getElementById(id);

export class Hud {
  constructor(city) {
    this.city = city;
    this.map = this.drawWorldMap();
    this.mini = $('minimap'); this.miniCtx = this.mini.getContext('2d');
    this.big = $('bigmap'); this.bigCtx = this.big.getContext('2d');
    this.district = null; this.toastTimer = 0; this.msgTimer = 0;
  }

  drawWorldMap() {
    const c = document.createElement('canvas');
    c.width = MX1 - MX0; c.height = MZ1 - MZ0;
    const g = c.getContext('2d');
    g.translate(-MX0, -MZ0);
    g.fillStyle = '#5aae4f'; g.fillRect(MX0, MZ0, c.width, c.height);
    for (let li = 0; li < N; li++) for (let lj = 0; lj < N; lj++) {
      g.fillStyle = '#c3c6cc'; g.fillRect(li * P + HALF, lj * P + HALF, P - ROADW, P - ROADW);
      g.fillStyle = DISTRICTS[lotDistrict(li, lj)].color;
      g.globalAlpha = 0.55; g.fillRect(li * P + HALF + 3, lj * P + HALF + 3, P - ROADW - 6, P - ROADW - 6); g.globalAlpha = 1;
    }
    const a = this.city.airportMap;
    g.fillStyle = '#44464b';
    for (const [x0, z0, x1, z1] of a.lots) g.fillRect(x0, z0, x1 - x0, z1 - z0);
    g.fillRect(a.runway[0], a.runway[1], a.runway[2] - a.runway[0], a.runway[3] - a.runway[1]);
    g.fillStyle = '#f4f4f4';
    for (let x = a.runway[0] + 10; x < a.runway[2]; x += 24) g.fillRect(x, (a.runway[1] + a.runway[3]) / 2 - 1, 12, 2);
    g.fillStyle = '#5b5e66';
    for (let i = 0; i <= N; i++) { g.fillRect(i * P - HALF, -HALF, ROADW, CITY + ROADW); g.fillRect(-HALF, i * P - HALF, CITY + ROADW, ROADW); }
    g.fillRect(a.road[0], a.road[1], a.road[2] - a.road[0], a.road[3] - a.road[1]);
    for (const r of this.city.mapRects) {
      g.fillStyle = r.color; g.fillRect(r.x0, r.z0, r.x1 - r.x0, r.z1 - r.z0);
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.strokeRect(r.x0, r.z0, r.x1 - r.x0, r.z1 - r.z0);
    }
    return c;
  }

  marker(g, x, y, p, scale = 1) {
    g.fillStyle = p.color; g.strokeStyle = '#fff'; g.lineWidth = 2 * scale;
    g.beginPath(); g.arc(x, y, 8 * scale, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.font = `bold ${11 * scale}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(p.icon, x, y + 0.5);
  }
  arrow(g, size) {
    g.fillStyle = '#ffd21f'; g.strokeStyle = '#222'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, size); g.lineTo(size * 0.7, -size * 0.7); g.lineTo(0, -size * 0.3); g.lineTo(-size * 0.7, -size * 0.7); g.closePath();
    g.fill(); g.stroke();
  }

  drawMini(px, pz, pyaw, camYaw, car) {
    const g = this.miniCtx, S = this.mini.width, R = S / 2, zoom = car ? 0.65 : 1.0;
    const th = camYaw + Math.PI, cs = Math.cos(th), sn = Math.sin(th);
    g.save();
    g.clearRect(0, 0, S, S);
    g.beginPath(); g.arc(R, R, R - 2, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#5aae4f'; g.fillRect(0, 0, S, S);
    g.translate(R, R); g.scale(zoom, zoom); g.rotate(th); g.translate(-px, -pz);
    g.drawImage(this.map, MX0, MZ0);
    g.translate(px, pz); g.rotate(-pyaw);
    this.arrow(g, 7 / zoom);
    g.restore();
    for (const p of this.city.places) {
      const dx = p.x - px, dz = p.z - pz;
      const sx = (dx * cs - dz * sn) * zoom, sy = (dx * sn + dz * cs) * zoom;
      if (sx * sx + sy * sy < (R - 10) * (R - 10)) this.marker(g, R + sx, R + sy, p);
    }
    g.strokeStyle = '#ffffff'; g.lineWidth = 3;
    g.beginPath(); g.arc(R, R, R - 2, 0, Math.PI * 2); g.stroke();
    // "N" shows which way north (-z) is
    const nx = sn * (R - 12), ny = -cs * (R - 12);
    g.fillStyle = '#c4281c'; g.font = 'bold 14px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', R + nx, R + ny);
  }

  drawBig(px, pz, pyaw) {
    const c = this.big, g = this.bigCtx;
    c.width = innerWidth; c.height = innerHeight;
    const s = Math.min((c.width - 40) / this.map.width, (c.height - 90) / this.map.height);
    const ox = (c.width - this.map.width * s) / 2, oy = 60;
    g.fillStyle = 'rgba(10,20,40,0.85)'; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(this.map, ox, oy, this.map.width * s, this.map.height * s);
    const W = (x, z) => [ox + (x - MX0) * s, oy + (z - MZ0) * s];
    g.font = 'bold 15px Arial'; g.textAlign = 'center';
    for (const [k, d] of Object.entries(DISTRICTS)) {
      const at = { downtown: [224, 196], park: [392, 196], studport: [336, 56], mall: [84, 224], brickwood: [224, 364], oldtown: [84, 84], airport: [-360, 250] }[k];
      if (!at) continue;
      const [x, y] = W(at[0], at[1]);
      g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillText(d.name.toUpperCase(), x + 1, y + 1);
      g.fillStyle = '#fff'; g.fillText(d.name.toUpperCase(), x, y);
    }
    for (const p of this.city.places) { const [x, y] = W(p.x, p.z); this.marker(g, x, y, p, 1.1); }
    const [x, y] = W(px, pz);
    g.save(); g.translate(x, y); g.rotate(-pyaw); this.arrow(g, 10); g.restore();
    g.fillStyle = '#fff'; g.font = 'bold 26px Arial'; g.fillText('BLOCK CITY', c.width / 2, 38);
    g.font = '14px Arial';
    g.fillText('A Airport   M Main Mall   S Accessory shops   $ Car dealer   J Jobs (coming soon)   T Block Tower   P Park      —  press M to close', c.width / 2, c.height - 14);
  }

  update(dt, px, pz, pyaw, camYaw, car, bigOpen) {
    const d = districtAt(px, pz);
    if (d !== this.district) {
      this.district = d;
      $('district').textContent = d.name;
      $('toast').textContent = d.name; $('toast').classList.add('show'); this.toastTimer = 2.5;
    }
    if (this.toastTimer > 0 && (this.toastTimer -= dt) <= 0) $('toast').classList.remove('show');
    if (this.msgTimer > 0 && (this.msgTimer -= dt) <= 0) $('message').classList.remove('show');
    this.drawMini(px, pz, pyaw, camYaw, car);
    this.big.style.display = bigOpen ? 'block' : 'none';
    if (bigOpen) this.drawBig(px, pz, pyaw);
  }

  prompt(text) {
    const e = $('prompt');
    if (e.textContent !== text) e.textContent = text;
    e.style.display = text ? 'block' : 'none';
  }
  message(text, secs = 3) { $('message').textContent = text; $('message').classList.add('show'); this.msgTimer = secs; }
}
