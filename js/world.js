import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const BOUND = 28;
const mat = color => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: .9 });
const M = {
  wool: mat(0xfff5e1), dark: mat(0x3b302c), wolf: mat(0x55525c), eye: new THREE.MeshBasicMaterial({ color: 0xff3348 }),
  skin: mat(0xf0bd92), coat: mat(0x2f6f9f), hat: mat(0x8a5a32), dog: mat(0x2b2b30), white: mat(0xffffff),
  grass: mat(0x79b55a), wood: mat(0x9a6a43), leaf: mat(0x3f7d4a), rock: mat(0x8d9299), hay: mat(0xe0b64b),
  lamp: new THREE.MeshBasicMaterial({ color: 0xffd36b })
};
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const ball = (r, x, y, z) => new THREE.IcosahedronGeometry(r, 0).translate(x, y, z);
const cyl = (a, b, h, x, y, z, n = 7) => new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z);
const merge = list => mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g));
function mesh(geo, material, parent) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
const legs = (x, z, h) => merge([[-x, -z], [x, -z], [-x, z], [x, z]].map(([a, b]) => box(.16, h, .16, a, h / 2, b)));
const G = {
  wool: merge([ball(.55, 0, .75, 0), ball(.4, 0, .85, .35), ball(.42, 0, .8, -.38), ball(.35, .28, .7, 0), ball(.35, -.28, .7, 0)]),
  face: merge([box(.36, .38, .4, 0, 0, .15), box(.2, .1, .1, .26, .1, .05), box(.2, .1, .1, -.26, .1, .05)]),
  tuft: ball(.2, 0, .24, .1),
  legs: legs(.25, .3, .4)
};

function makeSheep() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  mesh(G.wool, M.wool, body);
  mesh(G.legs, M.dark, body);
  const head = new THREE.Group();
  head.position.set(0, .95, .65);
  mesh(G.face, M.dark, head);
  mesh(G.tuft, M.wool, head);
  body.add(head);
  g.userData = { body, head, phase: 0 };
  return g;
}
function markWolf(g) {
  const { body, head } = g.userData;
  if (!head) return;
  mesh(cyl(.28, 0, .45, 0, 2.1, 0, 4), M.eye, body);
  mesh(new THREE.TorusGeometry(.25, .045, 5, 12).translate(0, .86, .56), M.eye, body);
  for (const s of [-1, 1]) mesh(ball(.045, s * .1, .07, .36), M.eye, head);
}
function revealWolf(g) {
  const { body, head } = g.userData;
  g.traverse(o => { if (o.material === M.wool || o.material === M.dark) o.material = M.wolf; });
  mesh(merge([ball(.2, 0, .7, -.8), ball(.16, 0, .55, -1.05)]), M.wolf, body);
  for (const s of [-1, 1]) {
    mesh(cyl(0, .13, .4, s * .15, .42, .05, 4), M.wolf, head);
    mesh(ball(.06, s * .1, .07, .37), M.eye, head);
  }
}
function makeShepherd() {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  mesh(legs(.18, 0, .6), M.dark, body);
  mesh(cyl(.3, .55, 1.1, 0, 1.1, 0), M.coat, body);
  mesh(ball(.33, 0, 1.95, 0), M.skin, body);
  mesh(merge([cyl(.62, .62, .08, 0, 2.18, 0, 10), cyl(.24, .34, .35, 0, 2.38, 0)]), M.hat, body);
  mesh(box(.1, .1, .6, .42, 1.35, .25), M.coat, body);
  mesh(box(.26, .32, .26, .45, 1.12, .55), M.lamp, body);

  const lantern = new THREE.Group();
  const light = new THREE.SpotLight(0xffd27a, 90, 20, .5, .5, 1.2);
  light.position.set(.45, 1.7, .55);
  light.target.position.set(.45, 0, 7);
  const length = Math.hypot(1.7, 6.45);
  const coneGeo = new THREE.ConeGeometry(2.4, length, 24, 1, true).translate(0, -length / 2, 0).rotateX(-Math.PI / 2);
  const cone = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({
    color: 0xffd27a, transparent: true, opacity: .12, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
  }));
  cone.position.copy(light.position);
  cone.lookAt(light.target.position);
  const dust = new Float32Array(180);
  for (let i = 0; i < 180; i += 3) {
    const z = Math.random() * length, radius = Math.random() * z / length * 2.2, a = Math.random() * Math.PI * 2;
    dust.set([Math.cos(a) * radius, Math.sin(a) * radius, z], i);
  }
  const motes = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dust, 3));
  cone.add(new THREE.Points(motes, new THREE.PointsMaterial({ color: 0xffe9a8, size: .09, transparent: true, opacity: .8, depthWrite: false })));
  lantern.add(light, light.target, cone);
  g.add(lantern);
  g.userData = { body, lantern, phase: 0 };
  return g;
}
function makeDog() {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  mesh(merge([box(.5, .45, 1.1, 0, .65, 0), box(.42, .42, .45, 0, 1, .65), box(.12, .12, .6, 0, .9, -.75)]), M.dog, body);
  mesh(merge([box(.52, .3, .25, 0, .6, .45), box(.24, .2, .25, 0, .93, .95)]), M.white, body);
  for (const s of [-1, 1]) mesh(cyl(0, .11, .25, s * .14, 1.33, .6, 4), M.dog, body);
  mesh(legs(.18, .38, .45), M.dog, body);
  g.userData = { body, phase: 0 };
  return g;
}
export function walk(obj, x, z, speed, dt) {
  const len = Math.hypot(x, z), u = obj.userData;
  if (len < .15) { u.body.position.y = 0; return; }
  const step = speed * dt / Math.max(len, 1);
  obj.position.x = THREE.MathUtils.clamp(obj.position.x + x * step, -BOUND, BOUND);
  obj.position.z = THREE.MathUtils.clamp(obj.position.z + z * step, -BOUND, BOUND);
  obj.rotation.y = Math.atan2(x, z);
  u.phase += dt * speed * 3;
  u.body.position.y = Math.abs(Math.sin(u.phase)) * .15;
}

function scenery(scene) {
  mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), M.grass, scene).castShadow = false;
  const posts = [], rails = [], E = BOUND + 1;
  for (let i = -E; i <= E; i += E / 8) for (const s of [-E, E]) posts.push(box(.35, 1.4, .35, i, .7, s), box(.35, 1.4, .35, s, .7, i));
  for (const y of [.6, 1.1]) for (const s of [-E, E]) rails.push(box(E * 2, .14, .14, 0, y, s), box(.14, .14, E * 2, s, y, 0));
  mesh(merge([...posts, ...rails]), M.wood, scene);
  const trunks = [], leaves = [], rocks = [], hay = [];
  for (let i = 0; i < 44; i++) {
    const side = i % 4, t = (Math.floor(i / 4) - 5) * 6.5, far = E + 3 + (i * 7 % 6);
    const x = side < 2 ? t : side === 2 ? far : -far, z = side > 1 ? t : side ? far : -far;
    trunks.push(cyl(.3, .45, 2, x, 1, z));
    leaves.push(cyl(0, 1.9, 2.8, x, 3, z), cyl(0, 1.4, 2.2, x, 4.4, z));
  }
  for (const [x, z] of [[-24, -19], [22, -23], [25, 17], [-20, 24], [30, -5], [-31, 6]]) rocks.push(ball(1.1, x, .4, z), ball(.6, x + 1.2, .25, z + .4));
  for (const [x, z] of [[-25, 12], [-23.5, 13.5], [24, -12], [15, 26]]) hay.push(cyl(.8, .8, 1.5, 0, 0, 0, 10).rotateZ(Math.PI / 2).translate(x, .8, z));
  mesh(merge(trunks), M.wood, scene);
  mesh(merge(leaves), M.leaf, scene);
  mesh(merge(rocks), M.rock, scene);
  mesh(merge(hay), M.hay, scene);
}

export function createWorld(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  container.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0, 45, 100);
  const camera = new THREE.PerspectiveCamera(45, 1, .1, 200);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x4d6b3a, 1.5);
  const sun = new THREE.DirectionalLight(0xfff0cf, 2);
  sun.position.set(20, 35, 15);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, far: 100 });
  scene.add(hemi, sun);
  scenery(scene);
  let night = false, shake = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const focus = new THREE.Vector3();
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();
  function setNight(on) {
    night = on;
    scene.background = new THREE.Color(on ? 0x101a38 : 0x9fd6ee);
    scene.fog.color.copy(scene.background);
    hemi.intensity = on ? .35 : 1.5;
    sun.intensity = on ? .35 : 2;
    sun.color.set(on ? 0x8fa8ff : 0xfff0cf);
  }
  setNight(false);
  return {
    scene, setNight, walk, makeSheep, markWolf, revealWolf, makeShepherd, makeDog,
    shake(amount) { if (!calm) shake = Math.min(.8, shake + amount); },
    pick(x, y) {
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera);
      return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    },
    follow(target, dt) {
      focus.lerp(new THREE.Vector3(target.x, 0, target.z), 1 - Math.exp(-5 * dt));
      const zoom = camera.aspect < 1 ? 1.4 : 1;
      camera.position.set(focus.x, 20 * zoom, focus.z + 19 * zoom);
      camera.lookAt(focus);
      const t = performance.now() / 1000;
      camera.position.x += Math.sin(t * 47) * shake;
      camera.position.y += Math.cos(t * 39) * shake;
      shake *= Math.exp(-6 * dt);
    },
    render() {
      scene.traverse(o => {
        if (!o.userData.lantern) return;
        const [light, , cone] = o.userData.lantern.children;
        light.intensity = night ? 90 : 0;
        cone.material.opacity = night ? .14 : .08;
        cone.children[0].rotation.z += .004;
        cone.children[0].visible = night;
      });
      renderer.render(scene, camera);
    }
  };
}
