// All textures are drawn in code on small canvases (no image files).
import * as THREE from 'three';

function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function speckle(g, w, h, n, alpha) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
}

// One stud seen from above, tinted by the mesh colour. One texture tile = one stud.
export const studs = () => canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#d2d2d2'; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h);
  g.fillStyle = 'rgba(0,0,0,0.20)';
  g.beginPath(); g.arc(w / 2 + 4, h / 2 + 5, 19, 0, Math.PI * 2); g.fill();
  const grd = g.createRadialGradient(w / 2 - 7, h / 2 - 7, 2, w / 2, h / 2, 19);
  grd.addColorStop(0, '#ffffff'); grd.addColorStop(1, '#cdcdcd');
  g.fillStyle = grd; g.beginPath(); g.arc(w / 2, h / 2, 18, 0, Math.PI * 2); g.fill();
});

// One floor of one window bay (3 units wide, 3.5 tall).
export const windows = () => canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#f0f0f0'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#d8d8d8'; g.fillRect(0, h - 6, w, 6);
  g.fillStyle = '#4d5d72'; g.fillRect(18, 22, w - 36, h - 50);
  g.fillStyle = 'rgba(255,255,255,0.22)';
  g.beginPath(); g.moveTo(18, 60); g.lineTo(60, 22); g.lineTo(80, 22); g.lineTo(18, 80); g.fill();
  g.fillStyle = '#c4c4c4'; g.fillRect(w / 2 - 2, 22, 4, h - 50);
});

// Plain wall with brick seams (one tile = 4 x 2 units).
export const plain = () => canvasTex(128, 64, (g, w, h) => {
  g.fillStyle = '#efefef'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#d9d9d9';
  g.fillRect(0, 0, w, 2); g.fillRect(0, h / 2, w, 2);
  g.fillRect(0, 0, 2, h / 2); g.fillRect(w / 2, 0, 2, h / 2);
  g.fillRect(w / 4, h / 2, 2, h / 2); g.fillRect(3 * w / 4, h / 2, 2, h / 2);
});

// Road: x (u) runs along the road, one tile = 8 units; y (v) = full 12-unit width.
export const road = () => canvasTex(128, 192, (g, w, h) => {
  g.fillStyle = '#3c3e44'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 500, 0.05);
  g.fillStyle = '#eeeeee'; g.fillRect(0, 8, w, 4); g.fillRect(0, h - 12, w, 4);
  g.fillStyle = '#f2c230'; g.fillRect(0, h / 2 - 3, w / 2, 6);
});

export const runway = () => canvasTex(128, 192, (g, w, h) => {
  g.fillStyle = '#44464b'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 500, 0.05);
  g.fillStyle = '#f4f4f4'; g.fillRect(0, 6, w, 5); g.fillRect(0, h - 11, w, 5);
  g.fillRect(0, h / 2 - 4, w * 0.6, 8);
});

export const asphalt = () => canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#3c3e44'; g.fillRect(0, 0, w, h);
  speckle(g, w, h, 150, 0.05);
});

// Square paving tiles (one tile = 3 units).
export const tiles = () => canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#cfcfcf'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h);
});

// A shop sign. Returns {texture, aspect}.
export function sign(text, bg, fg, border = '#ffffff') {
  const font = 'bold 72px "Arial Black", Arial, sans-serif';
  const m = document.createElement('canvas').getContext('2d');
  m.font = font;
  const tw = Math.ceil(m.measureText(text).width);
  const w = tw + 80, h = 120;
  const t = canvasTex(w, h, (g) => {
    g.fillStyle = border; g.fillRect(0, 0, w, h);
    g.fillStyle = bg; g.fillRect(8, 8, w - 16, h - 16);
    g.font = font; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4);
  }, false);
  return { texture: t, aspect: w / h };
}
