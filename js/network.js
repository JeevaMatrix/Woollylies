import * as THREE from 'three';
import { Peer } from 'peerjs';
import { Flock, State } from './flock.js';
import { Match, Effects } from './gameplay.js';

const PREFIX = 'woollylies-', MAX = 6, TIMEOUT = 8000;
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
export const roomCode = text => String(text).toUpperCase().replace(/^WOOL-/, '').replace(/[^A-Z0-9]/g, '').slice(0, 5);

/* What each player sees: interpolates snapshots every frame. */
export class View {
  constructor(world, start) {
    this.world = world;
    this.you = start.you;
    this.flock = new Flock(world.scene, world.makeSheep, start.settings.herd, 1);
    this.players = new Map(start.ids.map(id => {
      const mesh = start.shepherds.includes(id) ? world.makeShepherd() : world.makeSheep();
      if (start.allies.includes(id)) world.markWolf(mesh);
      world.scene.add(mesh);
      return [id, mesh];
    }));
    this.dog = start.settings.dog ? world.makeDog() : null;
    if (this.dog) world.scene.add(this.dog);
    this.snap = null;
    this.fx = new Effects(world.scene);
    this.first = true;
  }
  move(mesh, x, z, a, k, dt, graze) {
    const dx = x - mesh.position.x, dz = z - mesh.position.z;
    mesh.position.x += dx * k;
    mesh.position.z += dz * k;
    mesh.rotation.y += turn(mesh.rotation.y, a) * k;
    this.world.pose(mesh, Math.hypot(dx, dz) > .08, graze, dt);
  }
  receive(snap) {
    this.snap = snap;
    snap.e.forEach(e => {
      this.fx.add(...e);
      const biter = e[0] === 'chomp' && this.players.get(e[3]);
      if (biter) biter.userData.lunge = .5;
    });
    this.fx.shots(snap.n);
  }
  frame(dt) {
    this.fx.update(dt);
    const s = this.snap;
    if (!s) return;
    const k = this.first ? 1 : 1 - Math.exp(-12 * dt);
    this.first = false;
    s.s.forEach(([x, z, a, state], i) => {
      const sheep = this.flock.sheep[i];
      if (!sheep || sheep.state === State.DEAD) return;
      if (state === State.DEAD) {
        sheep.mesh.position.set(x, 0, z);
        this.flock.killNearest(x, z, .01);
        return;
      }
      this.move(sheep.mesh, x, z, a, k, dt, state === State.IDLE_GRAZE);
    });
    const present = new Set();
    for (const [id, x, z, a, alive, wolfDied, graze, panic] of s.p) {
      const mesh = this.players.get(id);
      if (!mesh) continue;
      present.add(id);
      this.move(mesh, x, z, a, k, dt, graze);
      this.world.flicker(mesh, panic && performance.now() % 300 < 150);
      if (panic && Math.random() < .25) this.fx.add('smoke', mesh.position.x, mesh.position.z);
      if (mesh.userData.lantern) mesh.userData.lantern.visible = alive;
      if (!alive && !mesh.rotation.z) {
        mesh.rotation.z = Math.PI / 2;
        mesh.position.y = .5;
        if (wolfDied) this.world.revealWolf(mesh);
      }
    }
    for (const [id, mesh] of this.players) mesh.visible = present.has(id);
    if (this.dog && s.d) this.move(this.dog, ...s.d, k, dt);
  }
  get self() { return this.players.get(this.you); }
  dispose() {
    this.fx.dispose();
    this.flock.dispose();
    for (const mesh of this.players.values()) this.world.scene.remove(mesh);
    if (this.dog) this.world.scene.remove(this.dog);
  }
}

/* Star topology: every client talks only to the host. */
export class Net {
  constructor(world, on) {
    this.world = world;
    this.on = on;
    this.input = { x: 0, z: 0 };
    this.peer = null;
    const url = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)']));
    this.ticker = new Worker(url); // keeps ticking when the tab is in the background
    this.ticker.onmessage = () => this.tick();
    addEventListener('pagehide', () => this.leave());
  }
  reset(isHost, id) {
    this.leave();
    Object.assign(this, { isHost, phase: 'lobby', clients: new Map(), inputs: new Map(), match: null, count: 0, last: performance.now(), seen: 0, conn: null });
    const peer = this.peer = id ? new Peer(id) : new Peer();
    peer.on('error', e => {
      if (peer !== this.peer) return;
      if (e.type === 'network' && peer.open) return; // signalling blip, data channels stay up
      this.fail(e.type === 'peer-unavailable' ? 'No room has that code. Check it and try again.' : `Connection error (${e.type}). Try again.`);
    });
    peer.on('disconnected', () => setTimeout(() => peer === this.peer && !peer.destroyed && peer.disconnected && peer.reconnect(), 1000));
    return peer;
  }
  host(name, settings) {
    const code = Array.from(crypto.getRandomValues(new Uint8Array(5)), n => ABC[n % 32]).join('');
    const peer = this.reset(true, PREFIX + code);
    Object.assign(this, { code, settings, roster: [{ id: 'host', name, ready: true }] });
    peer.on('open', () => this.lobby());
    peer.on('connection', conn => {
      conn.on('data', m => peer === this.peer && this.fromClient(conn, m));
      conn.on('close', () => peer === this.peer && this.drop(conn.peer));
    });
  }
  join(code, name) {
    const peer = this.reset(false);
    this.code = code;
    this.seen = performance.now();
    peer.on('open', () => {
      const conn = this.conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      conn.on('open', () => conn.send({ t: 'hello', name }));
      conn.on('data', m => peer === this.peer && this.fromHost(m));
      conn.on('close', () => peer === this.peer && this.fail('The host left the room.'));
    });
  }
  fromClient(conn, m) {
    const id = conn.peer, client = this.clients.get(id);
    if (m.t === 'hello' && !client) {
      if (this.phase !== 'lobby' || this.roster.length >= MAX) {
        conn.send({ t: 'no', why: this.phase !== 'lobby' ? 'That match has already started.' : 'That room is full.' });
        return setTimeout(() => conn.close(), 500);
      }
      this.clients.set(id, { conn, seen: performance.now() });
      this.roster.push({ id, name: String(m.name).slice(0, 14) || 'Player', ready: false });
      this.note(`${this.roster.at(-1).name} joined the room.`, 'success');
      return this.lobby();
    }
    if (!client) return;
    client.seen = performance.now();
    if (m.t === 'ready') {
      const p = this.roster.find(o => o.id === id);
      if (p) p.ready = !!m.ready;
      this.lobby();
    } else if (m.t === 'input') {
      this.inputs.set(id, { ...m.moveVec, a: m.lookAngle });
      if (m.actionTriggered) this.match?.act(id, m.actionTriggered, m.aim);
    }
  }
  fromHost(m) {
    this.seen = performance.now();
    if (m.t === 'no') return this.fail(m.why);
    this.on[m.t]?.(m);
  }
  send(id, m) {
    if (id === 'host') this.on[m.t]?.(m);
    else {
      const conn = this.clients.get(id)?.conn;
      if (conn?.open) conn.send(m);
    }
  }
  lobby() {
    for (const p of this.roster) this.send(p.id, { t: 'lobby', players: this.roster, settings: this.settings, code: this.code, you: p.id, phase: this.phase });
  }
  note(msg, type = 'info') { if (this.isHost && this.peer) this.roster.forEach(p => this.send(p.id, { t: 'note', msg, type })); }
  drop(id, why = 'left') {
    const client = this.clients.get(id);
    if (!client) return;
    this.clients.delete(id);
    client.conn.close();
    const gone = this.roster.find(p => p.id === id)?.name;
    this.roster = this.roster.filter(p => p.id !== id);
    this.inputs.delete(id);
    this.match?.players.delete(id);
    this.note(`${gone} ${why}.`, 'warning');
    if (this.phase === 'lobby') this.lobby();
  }
  setSettings(s) { if (this.isHost && this.phase === 'lobby') { this.settings = s; this.lobby(); } }
  setReady(ready) { if (this.conn?.open) this.conn.send({ t: 'ready', ready }); }
  get canStart() { return this.isHost && (this.roster.length > 1 || this.settings.bots) && this.roster.every(p => p.ready); }
  start() {
    if (!this.canStart || this.phase !== 'lobby') return;
    this.phase = 'match';
    this.inputs.clear();
    this.match = new Match(this.world, this.settings, this.roster);
    this.last = performance.now();
    const all = [...this.match.players.values()];
    const of = role => all.filter(p => p.role === role).map(p => p.id);
    for (const p of all) this.send(p.id, { t: 'start', you: p.id, role: p.role, settings: this.settings, ids: all.map(o => o.id), shepherds: of('shepherd'), allies: p.role === 'wolf' ? of('wolf') : [] });
  }
  rematch() {
    if (!this.isHost || this.phase !== 'end') return;
    this.phase = 'lobby';
    for (const p of this.roster) p.ready = p.id === 'host';
    this.lobby();
  }
  action(type, aim) {
    if (this.isHost) this.match?.act('host', type, aim);
    else if (this.conn?.open) this.conn.send({ t: 'input', moveVec: this.input, lookAngle: this.input.a, actionTriggered: type, aim });
  }
  tick() {
    if (!this.peer) return;
    const now = performance.now(), dt = Math.min((now - this.last) / 1000, .15);
    this.last = now;
    if (!this.isHost) {
      if (now - this.seen > TIMEOUT + 4000) return this.fail('Lost contact with the host.');
      if (this.conn?.open) this.conn.send({ t: 'input', moveVec: this.input, lookAngle: this.input.a });
      return;
    }
    for (const [id, c] of this.clients) if (now - c.seen > TIMEOUT) this.drop(id, 'disconnected');
    if (this.phase !== 'match') {
      if (++this.count % 20 === 0) this.roster.forEach(p => p.id !== 'host' && this.send(p.id, { t: 'ping' }));
      return;
    }
    const match = this.match;
    this.inputs.set('host', this.input);
    match.step(dt, this.inputs);
    const snap = match.snapshot(), result = match.result();
    for (const p of match.players.values()) this.send(p.id, { ...snap, e: snap.e.filter(e => e[0] !== 'eagle' || p.role === 'wolf' || e[3] === p.id), me: match.me(p) });
    if (!result) return;
    const rows = match.rows();
    for (const p of match.players.values()) this.send(p.id, { t: 'end', ...result, ...match.summary(), rows, won: (p.role === 'wolf') === (result.winner === 'Wolves') });
    this.phase = 'end';
    this.match = null;
  }
  fail(text) { this.leave(); this.on.fail(text); }
  leave() {
    const peer = this.peer;
    this.peer = this.conn = this.match = null;
    peer?.destroy();
  }
}
