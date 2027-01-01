// Two camera views: "behind" (third person) and "top" (high angled view). C switches.
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class CameraRig {
  constructor(camera, city) {
    this.cam = camera; this.city = city;
    this.mode = 'behind'; this.yaw = 0; this.pitch = 0.28; this.idle = 10;
    this.pos = camera.position.clone();
  }
  toggle() { this.mode = this.mode === 'behind' ? 'top' : 'behind'; }

  update(dt, t, targetYaw, inCar, speed, mouse, snap = false) {
    if (mouse.x || mouse.y) {
      this.yaw -= mouse.x * 0.0028;
      this.pitch = Math.max(-0.05, Math.min(1.2, this.pitch + mouse.y * 0.002));
      this.idle = 0;
    } else this.idle += dt;
    if (inCar && this.idle > 1.2 && speed > 2) this.yaw += wrap(targetYaw - this.yaw) * Math.min(1, 2.5 * dt);

    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const lift = inCar ? 2.2 : 1.6;
    let x, y, z;
    if (this.mode === 'behind') {
      const dist = inCar ? 10 : 6.5;
      let f = 1;
      // pull the camera in so walls don't block the view
      for (let i = 1; i <= 12; i++) {
        const k = i / 12;
        if (this.city.pointBlocked(t.x - fx * dist * Math.cos(this.pitch) * k, t.y + lift + dist * Math.sin(this.pitch) * k, t.z - fz * dist * Math.cos(this.pitch) * k)) { f = Math.max(0.15, (i - 1.5) / 12); break; }
      }
      x = t.x - fx * dist * Math.cos(this.pitch) * f;
      y = Math.max(0.4, t.y + lift + dist * Math.sin(this.pitch) * f);
      z = t.z - fz * dist * Math.cos(this.pitch) * f;
    } else {
      const h = inCar ? 50 : 34;
      x = t.x - fx * h * 0.55; y = t.y + h; z = t.z - fz * h * 0.55;
    }
    const k = snap ? 1 : 1 - Math.exp(-12 * dt);
    this.pos.x += (x - this.pos.x) * k; this.pos.y += (y - this.pos.y) * k; this.pos.z += (z - this.pos.z) * k;
    this.cam.position.copy(this.pos);
    this.cam.lookAt(t.x, t.y + lift, t.z);
  }
}
