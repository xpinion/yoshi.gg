// The hero, enemies, pickups and particles.
// Every thing stands at (x, y) = the point between its feet; its hit box sits on top of that point.
FC.Entities = (() => {
  const C = FC.CONFIG, T = C.TILE;
  const WALK_SOLID = (ch) => '#*~rmnCOdpxG1234F'.includes(ch);
  const FLY_SOLID = (ch) => '#*dpxG1234F'.includes(ch);
  const box = (e) => ({ x: e.x - e.bw / 2, y: e.y - e.bh, w: e.bw, h: e.bh });
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const hits = (e, world, solid) => { const b = box(e); return world.rectSolid(b.x, b.y, b.w, b.h, solid); };

  // move in small steps, sliding along walls
  function move(e, dx, dy, world, solid) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 3));
    let bx = false, by = false;
    for (let i = 0; i < steps; i++) {
      if (dx && !bx) { e.x += dx / steps; if (hits(e, world, solid)) { e.x -= dx / steps; bx = true; } }
      if (dy && !by) { e.y += dy / steps; if (hits(e, world, solid)) { e.y -= dy / steps; by = true; } }
    }
    return { bx, by };
  }

  // when you bump a corner, slide around it (so you don't get stuck on edges)
  function nudge(e, world, axis, sign, amount) {
    const x0 = e.x, y0 = e.y;
    for (let d = 1; d <= 12; d++) {
      for (const s of [-1, 1]) {
        if (axis === 'x') { e.x = x0 + sign * 2; e.y = y0 + s * d; } else { e.y = y0 + sign * 2; e.x = x0 + s * d; }
        const free = !hits(e, world, WALK_SOLID);
        e.x = x0; e.y = y0;
        if (free) {
          const m = Math.min(d, amount);
          if (axis === 'x') move(e, 0, s * m, world, WALK_SOLID); else move(e, s * m, 0, world, WALK_SOLID);
          return;
        }
      }
    }
  }

  class Player {
    constructor(x, y, who, index = 0) {
      Object.assign(this, { x, y, who, index, down: false, downT: 0, bw: 18, bh: 12, dir: 'down', walk: 0, moving: false,
        atk: 0, atkCd: 0, hp: C.MAX_HP, maxHp: C.MAX_HP, inv: 0, kbx: 0, kby: 0, kbT: 0, hitList: null });
    }
    update(dt, g) {
      const I = FC.Input;
      let ix = 0, iy = 0;
      if (!g.locked) {
        ix = (I.held('right', this.index) ? 1 : 0) - (I.held('left', this.index) ? 1 : 0);
        iy = (I.held('down', this.index) ? 1 : 0) - (I.held('up', this.index) ? 1 : 0);
      }
      this.inv = Math.max(0, this.inv - dt);
      this.atkCd = Math.max(0, this.atkCd - dt);
      if (this.atk > 0) this.atk = Math.max(0, this.atk - dt);
      else if (ix || iy) {
        const dirs = [];
        if (ix) dirs.push(ix > 0 ? 'right' : 'left');
        if (iy) dirs.push(iy > 0 ? 'down' : 'up');
        if (!dirs.includes(this.dir)) this.dir = dirs[0];
      }
      const sp = C.PLAYER_SPEED * (this.atk > 0 ? 0.35 : 1);
      const len = Math.hypot(ix, iy) || 1;
      let dx = ix / len * sp * dt, dy = iy / len * sp * dt;
      if (this.kbT > 0) { this.kbT -= dt; dx = this.kbx * dt; dy = this.kby * dt; }
      const r = move(this, dx, dy, g.world, WALK_SOLID);
      if (this.kbT <= 0) {
        if (r.bx && !iy) nudge(this, g.world, 'x', Math.sign(dx), sp * dt);
        if (r.by && !ix) nudge(this, g.world, 'y', Math.sign(dy), sp * dt);
      }
      this.moving = !!(ix || iy) && this.kbT <= 0;
      if (this.moving) this.walk += dt * 11; else this.walk = 0;

      if (!g.locked && g.save.pick && I.pressed('attack', this.index) && this.atk <= 0 && this.atkCd <= 0) {
        this.atk = C.ATTACK_TIME; this.atkCd = C.ATTACK_TIME + C.ATTACK_COOLDOWN; this.hitList = new Set(); this.mined = false;
        FC.Audio.sfx('swing');
      }
      if (this.atk > 0) g.playerAttack(this.attackBox(), this);
    }
    attackBox() {
      const x = this.x, y = this.y;
      switch (this.dir) {
        case 'down': return { x: x - 22, y: y - 6, w: 44, h: 32 };
        case 'up': return { x: x - 22, y: y - 54, w: 44, h: 32 };
        case 'left': return { x: x - 42, y: y - 34, w: 34, h: 40 };
        default: return { x: x + 8, y: y - 34, w: 34, h: 40 };
      }
    }
    // the bigger box used for getting hit (body, not just feet)
    body() { return { x: this.x - 10, y: this.y - 30, w: 20, h: 30 }; }
    // the tile just in front of you (for reading notes and doors)
    // looks a little way ahead (up to 22 pixels past your feet) and gives the first thing that isn't open floor
    facingTile(world) {
      const edge = { down: [0, 1, 0, 0], up: [0, -1, 0, -this.bh], left: [-1, 0, -this.bw / 2, -6], right: [1, 0, this.bw / 2, -6] }[this.dir];
      let tile = null;
      for (const d of [3, 12, 22]) {
        const tx = Math.floor((this.x + edge[2] + edge[0] * d) / T), ty = Math.floor((this.y + edge[3] + edge[1] * d) / T);
        tile = { tx, ty };
        if (!world || world.get(tx, ty) !== '.') return tile;
      }
      return tile;
    }
    hurt(g, dmg, fx, fy) {
      if (this.inv > 0 || this.hp <= 0) return;
      this.hp = Math.max(0, this.hp - dmg);
      this.inv = C.HURT_INVULN;
      const a = Math.atan2(this.y - fy, this.x - fx);
      this.kbx = Math.cos(a) * 280; this.kby = Math.sin(a) * 280; this.kbT = 0.14;
      FC.Audio.sfx('hurt'); g.shake = 0.25;
    }
    draw(ctx, t) {
      if (this.inv > 0 && Math.floor(this.inv * 15) % 2 === 0) return;
      const swinging = this.atk > 0;
      const p = swinging ? 1 - this.atk / C.ATTACK_TIME : 0;
      const base = { down: Math.PI * 0, up: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 }[this.dir];
      const ang = base + (-1.4 + p * 2.8) * (this.dir === 'left' ? -1 : 1);
      const hand = { down: [6, -16], up: [-6, -22], left: [-6, -18], right: [6, -18] }[this.dir];
      const drawShovel = () => {
        FC.Draw.pickaxe(ctx, this.x + hand[0], this.y + hand[1], ang, 1, this.sharp);
        ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - p)})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(this.x + hand[0], this.y + hand[1], 34, ang + Math.PI / 2 - 1.2 * (this.dir === 'left' ? -1 : 1), ang + Math.PI / 2, this.dir === 'left'); ctx.stroke();
      };
      if (swinging && this.dir === 'up') drawShovel();
      FC.Draw.person(ctx, this.who, this.x, this.y, this.dir, this.walk, this.moving);
      if (swinging && this.dir !== 'up') drawShovel();
    }
  }

  class Enemy {
    constructor(x, y) {
      Object.assign(this, { x, y, homeX: x, homeY: y, vx: 0, vy: 0, kbT: 0, kbx: 0, kby: 0, hurtT: 0, seed: Math.random() * 10, dead: false });
    }
    hurt(g, dmg, fx, fy) {
      this.hp -= dmg; this.hurtT = 0.25;
      const a = Math.atan2(this.y - fy, this.x - fx);
      this.kbx = Math.cos(a) * 300; this.kby = Math.sin(a) * 300; this.kbT = 0.15;
      FC.Audio.sfx('hit');
      if (this.hp <= 0) { this.dead = true; g.enemyDied(this); }
    }
    knock(dt, g, solid) {
      if (this.kbT <= 0) return false;
      this.kbT -= dt; move(this, this.kbx * dt, this.kby * dt, g.world, solid);
      return true;
    }
  }

  class Bat extends Enemy {
    constructor(x, y) { super(x, y); Object.assign(this, { kind: 'bat', bw: 16, bh: 14, hp: C.BAT.hp, state: 'idle', st: 0, damage: C.BAT.damage }); }
    update(dt, g) {
      this.hurtT -= dt; this.st += dt;
      if (this.knock(dt, g, FLY_SOLID)) return;
      const p = g.nearestPlayer(this.x, this.y), t = g.t + this.seed;
      const d = Math.hypot(p.x - this.x, p.y - this.y);
      let tx, ty, sp;
      if (this.state === 'idle') {
        tx = this.homeX + Math.cos(t * 1.3) * 34; ty = this.homeY + Math.sin(t * 2.1) * 22; sp = 70;
        if (d < C.BAT.sight && !g.locked) { this.state = 'swoop'; this.st = 0; }
      } else if (this.state === 'swoop') {
        const a = Math.atan2(p.y - this.y, p.x - this.x) + Math.sin(t * 5) * 0.7;
        tx = this.x + Math.cos(a) * 50; ty = this.y + Math.sin(a) * 50; sp = C.BAT.speed;
        if (this.st > 2.4 || d > C.BAT.sight * 1.8) { this.state = 'rest'; this.st = 0; }
      } else {
        tx = this.homeX; ty = this.homeY; sp = 80;
        if (this.st > 1.4) { this.state = 'idle'; this.st = 0; }
      }
      const a = Math.atan2(ty - this.y, tx - this.x), dist = Math.hypot(tx - this.x, ty - this.y);
      const want = Math.min(sp, dist * 4);
      this.vx += (Math.cos(a) * want - this.vx) * Math.min(1, dt * 6);
      this.vy += (Math.sin(a) * want - this.vy) * Math.min(1, dt * 6);
      move(this, this.vx * dt, this.vy * dt, g.world, FLY_SOLID);
    }
    touched() { this.state = 'rest'; this.st = 0; }
    draw(ctx, t) { FC.Draw.bat(ctx, this, t); }
  }

  class Slime extends Enemy {
    constructor(x, y) {
      super(x, y);
      Object.assign(this, { kind: 'slime', bw: 20, bh: 14, hp: C.SLIME.hp, hopT: Math.random(), hopping: 0, hopLen: 0.38, faceX: 0, damage: C.SLIME.damage });
    }
    update(dt, g) {
      this.hurtT -= dt;
      if (this.knock(dt, g, WALK_SOLID)) return;
      const p = g.nearestPlayer(this.x, this.y);
      if (this.hopping > 0) {
        this.hopping -= dt;
        move(this, this.vx * dt, this.vy * dt, g.world, WALK_SOLID);
        return;
      }
      this.hopT -= dt;
      if (this.hopT <= 0) {
        const d = Math.hypot(p.x - this.x, p.y - this.y);
        let a;
        if (d < C.SLIME.sight && !g.locked) a = Math.atan2(p.y - this.y, p.x - this.x) + (Math.random() - 0.5) * 0.5;
        else if (Math.hypot(this.x - this.homeX, this.y - this.homeY) > 90) a = Math.atan2(this.homeY - this.y, this.homeX - this.x);
        else a = Math.random() * Math.PI * 2;
        this.vx = Math.cos(a) * C.SLIME.hop; this.vy = Math.sin(a) * C.SLIME.hop; this.faceX = this.vx;
        this.hopping = this.hopLen; this.hopT = 0.8 + Math.random() * 0.7;
      }
    }
    touched() {}
    draw(ctx, t) { FC.Draw.slime(ctx, this, t); }
  }

  class Pickup {
    constructor(kind, x, y, id = null, life = Infinity, value = 1) { Object.assign(this, { kind, x, y, id, life, value, t: Math.random() * 5, bw: 18, bh: 18, gone: false }); }
    update(dt) { this.t += dt; this.life -= dt; if (this.life <= 0) this.gone = true; }
    draw(ctx) {
      if (this.life < 3 && Math.floor(this.life * 8) % 2 === 0) return;
      const bob = Math.sin(this.t * 4) * 2, y = this.y - 10 + bob;
      FC.Draw.ellipse(ctx, this.x, this.y - 1, 7, 2.5, 'rgba(0,0,0,0.35)');
      if (this.kind === 'gem') FC.Draw.gem(ctx, this.x, y, 7, 'green', this.t);
      else if (this.kind === 'bluegem') FC.Draw.gem(ctx, this.x, y, 9, 'blue', this.t);
      else if (this.kind === 'heart') FC.Draw.heart(ctx, this.x, y - 8, 16, 2);
    }
  }

  return { Player, Bat, Slime, Pickup, box, overlap, WALK_SOLID };
})();
