import * as THREE from 'three';
import { BOUND } from './world.js';

export const State = Object.freeze({ IDLE_GRAZE: 0, WANDER: 1, WHISTLE_FOLLOW: 2, DOG_SCATTER: 3, DEAD: 4 });
const STEP = 1 / 30, GAP = 1.25;
const remainsMat = new THREE.MeshStandardMaterial({ color: 0xf1e9d8, flatShading: true });
const tuftGeo = new THREE.IcosahedronGeometry(.25, 0);
const boneGeo = new THREE.BoxGeometry(.8, .1, .12);

function seeded(a) {
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export class Flock {
  constructor(scene, makeSheep, count, seed) {
    this.scene = scene;
    this.rand = seeded(seed);
    this.acc = 0;
    this.sheep = [];
    const cols = Math.ceil(Math.sqrt(count));
    for (let i = 0; i < count; i++) {
      const mesh = makeSheep();
      mesh.position.set((i % cols - cols / 2) * 3 + this.rand(), 0, (Math.floor(i / cols) - cols / 2) * 3 + this.rand());
      mesh.rotation.y = this.rand() * Math.PI * 2;
      scene.add(mesh);
      this.sheep.push({ mesh, state: State.IDLE_GRAZE, timer: this.rand() * 4, angle: mesh.rotation.y, goal: null, phase: this.rand() * 6 });
    }
  }
  get alive() { return this.sheep.filter(s => s.state !== State.DEAD).length; }

  scatter(seconds) {
    for (const s of this.sheep) if (s.state !== State.DEAD) Object.assign(s, { state: State.DOG_SCATTER, timer: seconds, angle: this.rand() * Math.PI * 2 });
  }
  startle(x, z) {
    for (const s of this.sheep) {
      const p = s.mesh.position;
      if (s.state !== State.DEAD && Math.hypot(p.x - x, p.z - z) < 8) Object.assign(s, { state: State.DOG_SCATTER, timer: 1.6, angle: Math.atan2(p.x - x, p.z - z) });
    }
  }
  whistle(x, z, radius, tx, tz) {
    for (const s of this.sheep) {
      const p = s.mesh.position;
      if (s.state === State.DEAD || Math.hypot(p.x - x, p.z - z) > radius) continue;
      Object.assign(s, { state: State.WHISTLE_FOLLOW, timer: 4, goal: { x: tx, z: tz } });
    }
  }
  killNearest(x, z, range) {
    let best = null, dist = range;
    for (const s of this.sheep) {
      const d = Math.hypot(s.mesh.position.x - x, s.mesh.position.z - z);
      if (s.state !== State.DEAD && d < dist) { best = s; dist = d; }
    }
    if (!best) return false;
    best.state = State.DEAD;
    best.mesh.clear();
    const add = (geo, px, py, pz, ry = 0) => {
      const m = new THREE.Mesh(geo, remainsMat);
      m.position.set(px, py, pz);
      m.rotation.y = ry;
      best.mesh.add(m);
    };
    for (let i = 0; i < 4; i++) add(tuftGeo, Math.cos(i * 1.7) * .6, .15, Math.sin(i * 1.7) * .6);
    for (let i = 0; i < 3; i++) add(boneGeo, 0, .1, i * .25 - .25);
    add(boneGeo, 0, .14, 0, Math.PI / 2);
    add(tuftGeo, 0, .2, .55);
    return true;
  }
  update(dt, dogPos) {
    this.acc = Math.min(this.acc + dt, STEP * 5);
    for (; this.acc >= STEP; this.acc -= STEP) this.tick(dogPos);
  }
  tick(dog) {
    const live = this.sheep.filter(s => s.state !== State.DEAD), r = this.rand;
    for (const s of live) {
      const p = s.mesh.position;
      s.timer -= STEP;
      if (dog && Math.hypot(p.x - dog.x, p.z - dog.z) < 5) {
        s.state = State.DOG_SCATTER;
        s.timer = 1;
        s.angle = Math.atan2(p.x - dog.x, p.z - dog.z);
      } else if (s.timer <= 0) {
        s.state = s.state === State.IDLE_GRAZE ? State.WANDER : State.IDLE_GRAZE;
        s.timer = 2 + r() * 4;
        s.angle += (r() - .5) * 3;
      }
      let speed = [0, 1.1, 3.6, 5][s.state];
      if (s.state === State.WHISTLE_FOLLOW) {
        const dx = s.goal.x - p.x, dz = s.goal.z - p.z;
        s.angle = Math.atan2(dx, dz);
        if (Math.hypot(dx, dz) < 3) speed = 0;
      }
      const edge = BOUND - 3;
      if (speed && (Math.abs(p.x) > edge || Math.abs(p.z) > edge)) s.angle = Math.atan2(-p.x, -p.z);
      p.x += Math.sin(s.angle) * speed * STEP;
      p.z += Math.cos(s.angle) * speed * STEP;

      const { body, head } = s.mesh.userData;
      const turn = Math.atan2(Math.sin(s.angle - s.mesh.rotation.y), Math.cos(s.angle - s.mesh.rotation.y));
      s.mesh.rotation.y += turn * .2;
      s.phase += speed * STEP * 5;
      body.position.y = speed ? Math.abs(Math.sin(s.phase)) * .22 : 0;
      head.position.y = s.state === State.IDLE_GRAZE ? .55 + Math.sin(s.timer * 6) * .05 : .95;
    }
    // Separation: push overlapping pairs apart, a few passes so crowds settle.
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < live.length; i++) {
        const a = live[i].mesh.position;
        for (let j = i + 1; j < live.length; j++) {
          const b = live[j].mesh.position;
          let dx = b.x - a.x, dz = b.z - a.z;
          const d2 = dx * dx + dz * dz;
          if (d2 >= GAP * GAP) continue;
          const d = Math.sqrt(d2);
          if (d < 1e-4) { dx = 1; dz = 0; }
          const push = (GAP - d) / 2 / (d < 1e-4 ? 1 : d);
          a.x -= dx * push; a.z -= dz * push;
          b.x += dx * push; b.z += dz * push;
        }
        a.x = THREE.MathUtils.clamp(a.x, -BOUND, BOUND);
        a.z = THREE.MathUtils.clamp(a.z, -BOUND, BOUND);
      }
    }
  }
  dispose() {
    for (const s of this.sheep) this.scene.remove(s.mesh);
    this.sheep = [];
  }
}
