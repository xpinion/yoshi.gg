// Collects many boxes/shapes into one mesh (one draw call) with per-vertex colours.
import * as THREE from 'three';

const _v = new THREE.Vector3();
const _m3 = new THREE.Matrix3();

export class Builder {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; }

  get empty() { return this.pos.length === 0; }

  // Adds any three.js geometry transformed by matrix, in one colour.
  addGeo(geo, matrix, color) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    _m3.getNormalMatrix(matrix);
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      this.pos.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(n, i).applyMatrix3(_m3).normalize();
      this.nor.push(_v.x, _v.y, _v.z);
      this.uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
      this.col.push(color.r, color.g, color.b);
    }
  }

  // Box from min corner to max corner (no texture coordinates needed).
  box(x0, y0, z0, x1, y1, z1, color) {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    this.addGeo(g, new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), color);
  }

  // Four corners counter-clockwise seen from the front, with their texture coordinates.
  quad(p, uv, color) {
    const a = p[0], b = p[1], c = p[2];
    const nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    const nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const l = Math.hypot(nx, ny, nz) || 1;
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(p[i][0], p[i][1], p[i][2]);
      this.nor.push(nx / l, ny / l, nz / l);
      this.uv.push(uv[i][0], uv[i][1]);
      this.col.push(color.r, color.g, color.b);
    }
  }

  // Flat rectangle at height y facing up, texture in world units (su, sv per tile).
  flat(x0, z0, x1, z1, y, color, su = 1, sv = 1) {
    this.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]],
      [[x0 / su, -z1 / sv], [x1 / su, -z1 / sv], [x1 / su, -z0 / sv], [x0 / su, -z0 / sv]], color);
  }

  // The four walls of a box, texture in world units so windows line up floor by floor.
  walls(x0, y0, z0, x1, y1, z1, color, su, sv) {
    const v0 = y0 / sv, v1 = y1 / sv;
    this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [[x0 / su, v0], [x1 / su, v0], [x1 / su, v1], [x0 / su, v1]], color);
    this.quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [[-x1 / su, v0], [-x0 / su, v0], [-x0 / su, v1], [-x1 / su, v1]], color);
    this.quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [[-z1 / su, v0], [-z0 / su, v0], [-z0 / su, v1], [-z1 / su, v1]], color);
    this.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [[z0 / su, v0], [z1 / su, v0], [z1 / su, v1], [z0 / su, v1]], color);
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }

  mesh(material, shadows = true) {
    const m = new THREE.Mesh(this.geometry(), material);
    m.castShadow = shadows; m.receiveShadow = true;
    return m;
  }
}

export const color = (hex) => new THREE.Color(hex);
