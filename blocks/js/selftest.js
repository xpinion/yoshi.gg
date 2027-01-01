// Automatic play test, run with index.html?shot&selftest (tools/selftest.sh).
// Plays with simulated keys and writes PASS/FAIL lines on the page.
export function selftest(g) {
  const { play, player, cars, people, city, startPlay } = g;
  const out = [];
  const ok = (cond, msg) => out.push((cond ? 'PASS ' : 'FAIL ') + msg);
  const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
  const step = (n = 1) => { for (let i = 0; i < n; i++) { play(1 / 30); g.endFrame(); } };
  const hold = (codes, frames) => { codes.forEach((c) => key(c, 'keydown')); step(frames); codes.forEach((c) => key(c, 'keyup')); };
  const tap = (c) => { key(c, 'keydown'); step(1); key(c, 'keyup'); step(1); };
  const inside = (x, z, y = 0.5) => city.pointBlocked(x, y, z);
  const finite = (...v) => v.every(Number.isFinite);

  startPlay(true);
  const sx = player.x, sz = player.z;
  hold(['KeyW'], 60);
  ok(Math.hypot(player.x - sx, player.z - sz) > 5, `walking moves the brick (${Math.hypot(player.x - sx, player.z - sz).toFixed(1)} units)`);
  // walk into the terminal wall: must not go through
  player.place(-88, 212, Math.PI); g.rig.yaw = Math.PI;
  hold(['KeyW'], 90);
  ok(player.z > 204, `terminal wall stops the brick (z=${player.z.toFixed(2)})`);
  hold(['Space'], 2); step(4);
  ok(player.y > 0.3, 'jumping works');
  step(40);
  ok(player.y < 0.01, 'lands again');

  // steal a parked car at the airport
  const parked = cars.list.find((c) => c.type === 'parked' && c.x < -100);
  player.place(parked.x + Math.cos(parked.yaw) * 2.2, parked.z - Math.sin(parked.yaw) * 2.2);
  step(1);
  tap('KeyE');
  ok(player.car === parked, 'E steals the parked car');
  ok(parked.driver.visible, 'your brick sits in the driver seat');

  // drive around randomly for 90 seconds
  let maxSpeed = 0, bad = 0;
  const dirs = [['KeyW'], ['KeyW', 'KeyA'], ['KeyW', 'KeyD'], ['KeyS'], ['KeyW']];
  for (let k = 0; k < 45; k++) {
    hold(dirs[k % dirs.length], 60);
    maxSpeed = Math.max(maxSpeed, Math.abs(parked.speed));
    const c = player.car;
    if (!finite(c.x, c.z, c.yaw, c.speed) || inside(c.x, c.z, 1)) bad++;
  }
  ok(maxSpeed > 15, `car gets up to speed (${maxSpeed.toFixed(1)})`);
  ok(bad === 0, `car never ends up inside a building or broken (${bad} bad checks)`);

  hold(['Space'], 60);
  tap('KeyE');
  ok(!player.car, 'E gets out of the car');
  ok(!inside(player.x, player.z, 0.5), 'brick is not inside a wall after getting out');
  ok(cars.list.includes(parked) && parked.type === 'abandoned', 'the car stays where you left it');

  // a stolen car disappears a while after you leave it
  player.place(224, 448, 0);
  step(30 * 50);
  ok(!cars.list.includes(parked), 'stolen car despawns after you walk away');

  // steal a traffic car: the driver gets out
  const tr = cars.list.find((c) => c.type === 'traffic');
  const before = people.list.length;
  player.place(tr.x + Math.cos(tr.yaw) * 2.2, tr.z - Math.sin(tr.yaw) * 2.2);
  tap('KeyE');
  ok(player.car === tr && people.list.length === before + 1, 'stealing a traffic car kicks the driver out');
  hold(['Space'], 30); tap('KeyE');
  step(30 * 12);
  ok(people.list.length === before, 'the kicked-out driver walks off and goes home');

  // traffic keeps flowing for 3 minutes
  player.place(-88, 209, 0);
  const trafficBefore = cars.list.filter((c) => c.type === 'traffic').length;
  let moving = 0, samples = 0, broken = 0;
  for (let s = 0; s < 180; s++) {
    step(30);
    for (const c of cars.list) if (c.type === 'traffic') {
      samples++; if (Math.abs(c.speed) > 1) moving++;
      if (!finite(c.x, c.z) || c.x < -200 || c.x > 700 || c.z < -100 || c.z > 600) broken++;
    }
  }
  const trafficAfter = cars.list.filter((c) => c.type === 'traffic').length;
  ok(broken === 0, `traffic stays on the roads (${broken} lost)`);
  ok(moving / samples > 0.55, `traffic keeps moving (${Math.round(moving / samples * 100)}% of the time)`);
  ok(trafficAfter >= trafficBefore, `traffic cars are replaced (${trafficBefore} -> ${trafficAfter})`);
  ok(people.list.every((p) => finite(p.x, p.z)), `all ${people.list.length} people are fine`);
  return out;
}
