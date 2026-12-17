import * as THREE from 'three';
import { Flock, State } from './flock.js';
import { BOUND } from './world.js';

export const RULES = { round: 180, quota: .5, ammo: 3, biteCd: 6, penalty: 10, whistleCd: 8, barkEvery: 20, barkCd: 15, scatter: 3.5,
  speed: { sheep: 3.2, wolf: 3.8, shepherd: 4.2 } };
const r2 = n => Math.round(n * 100) / 100;
const unit = v => Math.max(-1, Math.min(1, Number(v) || 0));
const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const angle = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const CORNERS = [[23, 23], [23, -23], [-23, -23], [-23, 23]];

/* Authoritative rules. Runs on the host only. */
export class Match {
  constructor(world, settings, roster) {
    this.world = world;
    const order = [...roster].sort(() => Math.random() - .5);
    const wolves = Math.min(settings.wolves, order.length - 1);
    const shepherds = Math.min(settings.shepherds, order.length - wolves);
    this.players = new Map(order.map((p, i) => {
      const role = i < wolves ? 'wolf' : i < wolves + shepherds ? 'shepherd' : 'sheep';
      const a = i / order.length * Math.PI * 2;
      return [p.id, { id: p.id, name: p.name, role, x: Math.sin(a) * 9, z: Math.cos(a) * 9, a, alive: true, graze: false, cw: 0, cb: 0, cs: 0, ammo: RULES.ammo, eaten: 0, shots: 0, hits: 0, oops: 0 }];
    }));
    this.flock = new Flock(new THREE.Group(), world.makeSheep, settings.herd, Math.random() * 1e9 | 0);
    this.quota = Math.ceil(settings.herd * RULES.quota);
    this.dog = settings.dog ? world.makeDog() : null;
    this.dog?.position.set(23, 0, 23);
    this.corner = 1;
    this.bark = RULES.barkEvery;
    this.time = this.eaten = 0;
    this.shots = [];
    this.events = [];
  }
  get list() { return [...this.players.values()]; }
  lit(target) {
    return this.list.some(s => s.role === 'shepherd' && s.alive && gap(s, target) < 8 && Math.abs(turn(s.a, angle(s, target))) < .4);
  }
  woof() {
    if (!this.dog) return;
    this.flock.scatter(RULES.scatter);
    this.events.push(['bark', r2(this.dog.position.x), r2(this.dog.position.z)]);
    this.bark = RULES.barkEvery;
  }
  step(dt, inputs) {
    this.time += dt;
    for (const p of this.players.values()) {
      for (const k of ['cw', 'cb', 'cs']) p[k] = Math.max(0, p[k] - dt);
      const input = inputs.get(p.id);
      if (!p.alive || !input) continue;
      if (p.role === 'shepherd' && Number.isFinite(input.a)) p.a = input.a;
      const x = unit(input.x), z = unit(input.z), len = Math.hypot(x, z);
      if (p.graze || len < .15) continue;
      const step = RULES.speed[p.role] * dt / Math.max(len, 1);
      p.x = Math.max(-BOUND, Math.min(BOUND, p.x + x * step));
      p.z = Math.max(-BOUND, Math.min(BOUND, p.z + z * step));
      if (p.role !== 'shepherd') p.a = Math.atan2(x, z);
    }
    if (this.dog) {
      const [x, z] = CORNERS[this.corner], d = this.dog.position;
      if (Math.hypot(x - d.x, z - d.z) < 1) this.corner = (this.corner + 1) % 4;
      this.world.walk(this.dog, x - d.x, z - d.z, 5, dt);
      if ((this.bark -= dt) <= 0) this.woof();
    }
    this.flock.update(dt);
    const n = Math.ceil(dt * 44);
    for (let i = 0; i < n; i++) this.shots = this.shots.filter(s => this.fly(s, dt / n));
  }
  fly(s, dt) {
    s.x += Math.sin(s.a) * 22 * dt;
    s.z += Math.cos(s.a) * 22 * dt;
    s.left -= 22 * dt;
    const player = this.list.find(p => p.alive && p.role !== 'shepherd' && gap(p, s) < .8);
    const sheep = !player && this.flock.sheep.find(o => o.state !== State.DEAD && gap(o.mesh.position, s) < .8);
    if (!player && !sheep) return s.left > 0;
    if (sheep) this.flock.killNearest(sheep.mesh.position.x, sheep.mesh.position.z, .01);
    else player.alive = false;
    if (player?.role === 'wolf') s.owner.hits++;
    else { s.owner.oops++; s.owner.cb = RULES.penalty; }
    this.events.push(['poof', r2(s.x), r2(s.z)]);
    return false;
  }
  act(id, type, aim) {
    const p = this.players.get(id);
    if (!p?.alive) return;
    const hasAim = Number.isFinite(aim?.x) && Number.isFinite(aim?.z);
    if (p.role !== 'shepherd') {
      if (type === 'special') p.graze = !p.graze;
      if (type === 'attack' && p.role === 'wolf') this.bite(p);
      return;
    }
    if (type === 'special' && this.dog && !p.cs) { this.woof(); p.cs = RULES.barkCd; }
    if (type === 'whistle' && !p.cw) {
      const t = hasAim ? { x: unit(aim.x / BOUND) * BOUND, z: unit(aim.z / BOUND) * BOUND } : p;
      this.flock.whistle(p.x, p.z, 20, t.x, t.z);
      p.cw = RULES.whistleCd;
      this.events.push(['whistle', r2(p.x), r2(p.z)], ['mark', r2(t.x), r2(t.z)]);
    }
    if (type === 'attack' && !p.cb && p.ammo) {
      if (hasAim) p.a = angle(p, aim);
      p.ammo--;
      p.shots++;
      this.events.push(['shot', r2(p.x), r2(p.z)]);
      p.cb = 1;
      this.shots.push({ x: p.x, z: p.z, a: p.a, left: 14, owner: p });
    }
  }
  bite(p) {
    if (p.cb || this.lit(p)) return;
    let best = null, dist = 2.2;
    for (const o of this.players.values()) if (o.alive && o.role !== 'wolf' && gap(o, p) < dist) { best = { player: o, x: o.x, z: o.z }; dist = gap(o, p); }
    for (const s of this.flock.sheep) {
      const q = s.mesh.position;
      if (s.state !== State.DEAD && gap(q, p) < dist) { best = { x: q.x, z: q.z }; dist = gap(q, p); }
    }
    if (!best) return;
    p.cb = RULES.biteCd;
    p.graze = false;
    if (best.player) best.player.alive = false;
    else { this.flock.killNearest(best.x, best.z, .01); this.eaten++; p.eaten++; }
    this.events.push(['chomp', r2(best.x), r2(best.z)]);
  }
  result() {
    const alive = role => this.list.some(p => p.role === role && p.alive);
    if (!alive('wolf')) return { winner: 'Shepherds', why: 'Every wolf is gone.' };
    if (this.eaten >= this.quota) return { winner: 'Wolves', why: 'Half the herd has been eaten.' };
    if (!alive('shepherd')) return { winner: 'Wolves', why: 'No shepherds are left.' };
    if (this.time >= RULES.round) return { winner: 'Shepherds', why: 'The flock survived until time ran out.' };
    return null;
  }
  snapshot() {
    const events = this.events.splice(0);
    return {
      t: 's', left: Math.max(0, Math.ceil(RULES.round - this.time)), eaten: this.eaten, quota: this.quota, e: events,
      n: this.shots.map(s => [r2(s.x), r2(s.z), r2(s.a)]),
      p: this.list.map(p => [p.id, r2(p.x), r2(p.z), r2(p.a), p.alive, !p.alive && p.role === 'wolf', p.graze]),
      s: this.flock.sheep.map(s => [r2(s.mesh.position.x), r2(s.mesh.position.z), r2(s.mesh.rotation.y), s.state]),
      d: this.dog && [r2(this.dog.position.x), r2(this.dog.position.z), r2(this.dog.rotation.y)]
    };
  }
  me(p) {
    return { cw: p.cw, cb: p.cb, cs: p.cs, ammo: p.ammo, alive: p.alive, graze: p.graze, lit: p.role === 'wolf' && this.lit(p),
      near: p.role === 'wolf' ? Math.max(0, ...this.list.filter(o => o.role === 'shepherd' && o.alive).map(o => 1 - gap(o, p) / 12)) : 0 };
  }
  summary() {
    const top = (role, score, show) => {
      const best = this.list.filter(p => p.role === role && score(p) > 0).sort((a, b) => score(b) - score(a))[0];
      return best ? `${best.name}, ${show(best)}` : 'Nobody';
    };
    return {
      wolves: this.list.filter(p => p.role === 'wolf').map(p => p.name),
      awards: [
        ['Most sheep eaten', top('wolf', p => p.eaten, p => p.eaten)],
        ['Sharpest shooter', top('shepherd', p => p.hits + p.hits / p.shots, p => `${p.hits} of ${p.shots} on target`)],
        ['Accidental sheep casualties', top('shepherd', p => p.oops, p => p.oops)]
      ]
    };
  }
  rows() {
    return this.list.map(p => [p.name, p.role === 'wolf' ? `wolf, ${p.eaten} eaten` : p.role, p.alive ? 'Survived' : 'Died']);
  }
}

/* Client-side visuals: wool bursts, sound rings and thrown nets. */
const tuft = new THREE.IcosahedronGeometry(.22, 0);
const ring = new THREE.TorusGeometry(1, .06, 4, 48).rotateX(Math.PI / 2);
const netGeo = new THREE.IcosahedronGeometry(.6, 1);
const netMat = new THREE.MeshBasicMaterial({ color: 0xffe14a, wireframe: true });
export class Effects {
  constructor(scene) { this.scene = scene; this.items = []; this.nets = []; }
  add(kind, x, z) {
    const burst = ['poof', 'chomp', 'shot'].includes(kind);
    const color = { poof: 0xffffff, chomp: 0xffffff, shot: 0xffd34a, whistle: 0x49d6ff, mark: 0x49d6ff, bark: 0xff9d2e }[kind];
    for (let i = 0; i < (burst ? (kind === 'shot' ? 7 : 18) : kind === 'bark' ? 2 : 1); i++) {
      const m = new THREE.Mesh(burst ? tuft : ring, new THREE.MeshBasicMaterial({ color, transparent: true }));
      m.position.set(x, burst ? .8 : .2, z);
      const v = new THREE.Vector3(Math.random() - .5, Math.random(), Math.random() - .5).multiplyScalar(6);
      this.scene.add(m);
      this.items.push({ m, v: burst ? v : null, age: 0, size: ({ whistle: 20, mark: 3, bark: 30 }[kind] || 0) / (i + 1) });
    }
  }
  shots(list) {
    this.nets.forEach(n => this.scene.remove(n.m));
    this.nets = list.map(([x, z, a]) => {
      const m = new THREE.Mesh(netGeo, netMat);
      m.position.set(x, 1, z);
      this.scene.add(m);
      return { m, a };
    });
  }
  update(dt) {
    for (const n of this.nets) { n.m.position.x += Math.sin(n.a) * 22 * dt; n.m.position.z += Math.cos(n.a) * 22 * dt; n.m.rotation.y += dt * 12; }
    this.items = this.items.filter(it => {
      it.age += dt;
      if (it.v) { it.v.y -= 12 * dt; it.m.position.addScaledVector(it.v, dt); }
      else it.m.scale.setScalar(1 + it.size * it.age);
      it.m.material.opacity = Math.max(0, 1 - it.age);
      if (it.age < 1) return true;
      this.scene.remove(it.m);
      it.m.material.dispose();
      return false;
    });
  }
  dispose() { this.update(2); this.shots([]); }
}

/* WASD/arrows move, mouse aims. Touch drags to move. */
export function createControls(canvas, world, { act, active }) {
  const keys = new Set();
  let mouse = null, drag = null, facing = 0, self = null;
  const aim = () => mouse ? world.pick(mouse.x, mouse.y) : self && { x: self.x + Math.sin(facing) * 7, z: self.z + Math.cos(facing) * 7 };
  const fire = type => active() && act(type, aim());
  addEventListener('keydown', e => {
    if (!active()) return;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    const type = { Space: 'attack', KeyQ: 'whistle', KeyE: 'special' }[e.code];
    if (!type) keys.add(e.code);
    else if (!e.repeat) fire(type);
  });
  addEventListener('keyup', e => keys.delete(e.code));
  const reset = () => { keys.clear(); drag = null; };
  addEventListener('blur', reset);
  canvas.oncontextmenu = e => e.preventDefault();
  canvas.onpointerdown = e => {
    if (e.pointerType === 'mouse') {
      mouse = { x: e.clientX, y: e.clientY };
      if (e.button === 0) fire('attack');
      if (e.button === 2) fire('whistle');
    } else {
      mouse = null;
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, dx: 0, dz: 0 };
    }
  };
  canvas.onpointermove = e => {
    if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY };
    else if (drag) { drag.dx = (e.clientX - drag.x) / 50; drag.dz = (e.clientY - drag.y) / 50; }
  };
  canvas.onpointerup = canvas.onpointercancel = () => drag = null;
  return {
    reset, fire,
    read(position) {
      self = position;
      const down = (a, b) => keys.has(a) || keys.has(b) ? 1 : 0;
      const x = unit(down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + (drag?.dx || 0));
      const z = unit(down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp') + (drag?.dz || 0));
      const target = mouse && self && aim();
      if (target) facing = angle(self, target);
      else if (Math.hypot(x, z) > .15) facing = Math.atan2(x, z);
      return { x, z, a: facing };
    }
  };
}
