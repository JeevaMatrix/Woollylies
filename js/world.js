import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const BOUND = 28;
const mat = color => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: .9 });
const M = {
  wool: mat(0xfff5e1), dark: mat(0x3b302c), wolf: mat(0x55525c), eye: new THREE.MeshBasicMaterial({ color: 0xff3348 }),
  skin: mat(0xf0bd92), coat: mat(0x2f6f9f), hat: mat(0x8a5a32), dog: mat(0x2b2b30), white: mat(0xffffff),
  grass: mat(0x79b55a), wood: mat(0x9a6a43), leaf: mat(0x3f7d4a), rock: mat(0x8d9299), hay: mat(0xe0b64b),
  lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc34d).multiplyScalar(4) })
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

const glow = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
const GLINT = glow(0xff1638, 2.2), COLLAR = mat(0x9c2338);
M.panic = new THREE.MeshStandardMaterial({ color: 0xff5a4a, emissive: 0xc0101c, flatShading: true });
M.cloak = mat(0x27405f);
M.cloak.side = THREE.DoubleSide;
for (const k of ['wool', 'dark', 'wolf', 'skin', 'coat', 'hat', 'cloak', 'panic']) M[k].flatShading = false;
const EYE = new THREE.MeshStandardMaterial({ color: 0x08060a, roughness: .08, metalness: .3 });
const BRASS = new THREE.MeshStandardMaterial({ color: 0xc69a45, roughness: .3, metalness: .8 });
const cap = (r, len, x, y, z, rx = 0, rz = 0) => new THREE.CapsuleGeometry(r, len, 8, 20).rotateX(rx).rotateZ(rz).translate(x, y, z);
const orb = (r, x, y, z, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h).translate(x, y, z);
let detail = 'low';
const cache = {};
function parts() {
  if (cache[detail]) return cache[detail];
  const [w, h] = detail === 'high' ? [32, 24] : [16, 12];
  const puffs = [[.34, 0, 1.03, .22], [.36, 0, 1.02, -.2], [.3, .27, .82, .2], [.3, -.27, .82, .2], [.32, .25, .84, -.22], [.32, -.25, .84, -.22], [.3, 0, .82, -.45], [.26, 0, .84, .42], [.17, 0, .95, -.72]];
  return cache[detail] = {
    wool: merge([cap(.38, .46, 0, .78, 0, Math.PI / 2), ...puffs.map(p => orb(...p, w, h))]),
    face: merge([orb(.22, 0, .01, .1), new THREE.CylinderGeometry(.11, .19, .28, 20).rotateX(Math.PI / 2).translate(0, -.04, .31), orb(.11, 0, -.04, .45),
      cap(.07, .2, .3, .05, .05, 0, 1.15), cap(.07, .2, -.3, .05, .05, 0, -1.15)]),
    eyes: merge([orb(.055, .13, 0, 0), orb(.055, -.13, 0, 0)]),
    shine: merge([orb(.017, .145, .02, .048, 8, 6), orb(.017, -.115, .02, .048, 8, 6)]),
    leg: merge([cap(.075, .22, 0, -.15, 0), new THREE.CylinderGeometry(.08, .11, .11, 14).translate(0, -.345, .015)])
  };
}
function makeSheep() {
  const g = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), p = parts();
  g.add(body);
  mesh(p.wool, M.wool, body);
  const legsUp = [[.22, .3], [-.22, .3], [.22, -.28], [-.22, -.28]].map(([x, z]) => { const m = mesh(p.leg, M.dark, g); m.position.set(x, .4, z); return m; });
  head.position.set(0, .95, .68);
  mesh(p.face, M.dark, head);
  mesh(orb(.17, 0, .2, .06), M.wool, head);
  const eyes = new THREE.Group();
  eyes.position.set(0, .07, .29);
  mesh(p.eyes, EYE, eyes);
  eyes.add(new THREE.Mesh(p.shine, M.white));
  head.add(eyes);
  body.add(head);
  g.userData = { body, head, eyes, legsUp, phase: 0, blink: Math.random() * 4, lunge: 0 };
  return g;
}
function markWolf(g) {
  const { body, head } = g.userData;
  if (!head) return;
  mesh(new THREE.TorusGeometry(.23, .035, 8, 24).translate(0, .86, .58), COLLAR, body);
  for (const s of [-1, 1]) mesh(orb(.024, s * .13, .07, .345, 8, 6), GLINT, head);
}
function revealWolf(g) {
  const { body, head } = g.userData;
  g.traverse(o => { if (o.material === M.wool || o.material === M.dark || o.material === M.panic) o.material = M.wolf; });
  mesh(cap(.14, .4, 0, .66, -.92, -.9), M.wolf, body);
  for (const s of [-1, 1]) mesh(new THREE.ConeGeometry(.12, .36, 16).translate(s * .14, .38, .05), M.wolf, head);
}
function flicker(g, red) {
  const from = red ? M.wool : M.panic, to = red ? M.panic : M.wool;
  g.traverse(o => { if (o.material === from) o.material = to; });
}
function pose(g, moving, graze, dt) {
  const u = g.userData, k = 1 - Math.exp(-10 * dt);
  if (moving) u.phase += dt * 12;
  const hop = moving ? Math.abs(Math.sin(u.phase)) : 0;
  u.body.position.y = hop * .16;
  u.body.scale.set(moving ? 1.05 - hop * .08 : 1, moving ? .94 + hop * .12 : 1, 1);
  if (u.swing) u.swing.rotation.z = Math.sin(performance.now() / 330) * (moving ? .28 : .08);
  if (!u.head) return;
  u.lunge = Math.max(0, u.lunge - dt);
  const bite = Math.sin(u.lunge * Math.PI * 2);
  u.body.position.z = bite * .8;
  u.head.position.y += ((graze ? .55 : .95) - u.head.position.y) * k;
  u.head.rotation.x = u.lunge ? -bite * .7 : u.head.rotation.x + ((graze ? .75 : 0) - u.head.rotation.x) * k;
  u.legsUp.forEach((m, i) => m.rotation.x = moving ? Math.sin(u.phase) * (i === 1 || i === 2 ? -.6 : .6) : 0);
  u.eyes.scale.y = (performance.now() / 1000 + u.blink) % 3.6 < .13 ? .12 : 1;
}
function makeShepherd() {
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const lathe = points => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 36);
  mesh(merge([cap(.09, .4, .17, .3, 0), cap(.09, .4, -.17, .3, 0)]), M.dark, body);
  mesh(lathe([[.66, .42], [.56, .6], [.4, .95], [.31, 1.3], [.36, 1.52], [.24, 1.68], [.1, 1.74]]), M.cloak, body);
  mesh(new THREE.TorusGeometry(.23, .09, 12, 28).rotateX(Math.PI / 2).translate(0, 1.67, 0), M.coat, body);
  mesh(orb(.27, 0, 1.93, 0, 32, 24), M.skin, body);
  mesh(merge([orb(.03, .1, 1.95, .26), orb(.03, -.1, 1.95, .26)]), EYE, body);
  mesh(merge([lathe([[0, 2.14], [.5, 2.11], [.74, 2.14], [.72, 2.18], [.3, 2.17]]), new THREE.SphereGeometry(.29, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.25, 1).translate(0, 2.15, 0)]), M.hat, body);
  const curve = new THREE.CatmullRomCurve3([[-.55, .1, .2], [-.55, 1.3, .2], [-.54, 2.15, .2], [-.42, 2.42, .2], [-.24, 2.34, .2], [-.25, 2.16, .2]].map(p => new THREE.Vector3(...p)));
  mesh(new THREE.TubeGeometry(curve, 40, .045, 8), M.wood, body);
  mesh(merge([cap(.09, .42, .38, 1.45, .28, 1.1), cap(.09, .42, -.42, 1.35, .15, 0, -.9)]), M.cloak, body);
  const swing = new THREE.Group();
  swing.position.set(.42, 1.42, .55);
  body.add(swing);
  mesh(merge([new THREE.TorusGeometry(.09, .018, 8, 20).translate(0, -.07, 0), new THREE.ConeGeometry(.18, .12, 20).translate(0, -.2, 0),
    new THREE.CylinderGeometry(.15, .17, .06, 20).translate(0, -.54, 0), ...[0, 1, 2, 3].map(i => new THREE.CylinderGeometry(.012, .012, .3, 6).translate(Math.cos(i * 1.57) * .14, -.39, Math.sin(i * 1.57) * .14))]), BRASS, swing);
  mesh(orb(.11, 0, -.39, 0), M.lamp, swing).castShadow = false;

  const lantern = new THREE.Group();
  const light = new THREE.SpotLight(0xffc766, 140, 20, .5, .6, 1.2);
  light.position.set(.42, 1.6, .7);
  light.target.position.set(.42, 0, 7);
  const length = Math.hypot(1.6, 6.3);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, length, 32, 1, true).translate(0, -length / 2, 0).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffc766, transparent: true, opacity: .08, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  cone.position.copy(light.position);
  cone.lookAt(light.target.position);
  lantern.add(light, light.target, cone);
  g.add(lantern);
  g.userData = { body, lantern, swing, phase: 0 };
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
    leaves.push(cyl(0, 2.3, 2.6, x, 2.4, z), cyl(0, 1.8, 2.5, x, 3.6, z), cyl(0, 1.2, 2.2, x, 4.9, z));
  }
  for (const [x, z] of [[-24, -19], [22, -23], [25, 17], [-20, 24], [30, -5], [-31, 6]]) rocks.push(ball(1.1, x, .4, z), ball(.6, x + 1.2, .25, z + .4));
  for (const [x, z] of [[-25, 12], [-23.5, 13.5], [24, -12], [15, 26]]) hay.push(cyl(.8, .8, 1.5, 0, 0, 0, 10).rotateZ(Math.PI / 2).translate(x, .8, z));
  mesh(merge(trunks), M.wood, scene);
  mesh(merge(leaves), M.leaf, scene);
  mesh(merge(rocks), M.rock, scene);
  mesh(merge(hay), M.hay, scene);
}

function ambience(scene) {
  const time = { value: 0 }, n = 5000, dummy = new THREE.Object3D();
  const blade = mat(0x5f9462);
  blade.onBeforeCompile = shader => {
    shader.uniforms.uTime = time;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed.x += sin(uTime * 1.8 + instanceMatrix[3][0] * .4 + instanceMatrix[3][2] * .3) * position.y * .35;');
  };
  const grass = new THREE.InstancedMesh(new THREE.ConeGeometry(.07, .45, 3).translate(0, .22, 0), blade, n);
  for (let i = 0; i < n; i++) {
    dummy.position.set(Math.random() * 62 - 31, 0, Math.random() * 62 - 31);
    dummy.rotation.y = Math.random() * 7;
    dummy.scale.setScalar(.6 + Math.random() * .8);
    dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
  }
  grass.receiveShadow = true;
  const stones = [];
  for (let i = -33; i <= 33; i += 1.3) for (const s of [-33, 33]) stones.push(box(1.2, .5 + Math.random() * .5, .8, i, .35, s), box(.8, .5 + Math.random() * .5, 1.2, s, .35, i));
  mesh(merge(stones), M.rock, scene);
  const home = Array.from({ length: 90 }, () => [Math.random() * 56 - 28, .6 + Math.random() * 2.5, Math.random() * 56 - 28, Math.random() * 7]);
  const flyGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(270), 3));
  const flies = new THREE.Points(flyGeo, new THREE.PointsMaterial({ color: new THREE.Color(0xd8ff7a).multiplyScalar(4), size: .13 }));
  flies.frustumCulled = false;
  scene.add(grass, flies);
  return t => {
    time.value = t;
    home.forEach(([x, y, z, p], i) => flyGeo.attributes.position.setXYZ(i, x + Math.sin(t * .5 + p), y + Math.sin(t * 1.3 + p) * .4, z + Math.cos(t * .4 + p)));
    flyGeo.attributes.position.needsUpdate = true;
  };
}

export function createWorld(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const ratio = Math.min(devicePixelRatio, 1.5);
  renderer.setPixelRatio(ratio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  container.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x2b2c55, .016);
  const camera = new THREE.PerspectiveCamera(50, 1, .1, 200);
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(ratio);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .6, .5, .85));
  composer.addPass(new OutputPass());
  const hemi = new THREE.HemisphereLight(0x8d9bff, 0x26382c, 1.4);
  const moon = new THREE.DirectionalLight(0x9db0ff, 1.6);
  moon.position.set(18, 30, 12);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, far: 100 });
  scene.add(hemi, moon);
  scenery(scene);
  const animate = ambience(scene);
  let night = false, shake = 0, fogScale = 1;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const focus = new THREE.Vector3(), eye = new THREE.Vector3(0, 20, 20);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();
  function setNight(on) {
    night = on;
    scene.background = new THREE.Color(on ? 0x0d1230 : 0x35376a);
    scene.fog.color.copy(scene.background);
    hemi.intensity = on ? .7 : 1.4;
    moon.intensity = on ? .8 : 1.6;
  }
  setNight(false);
  return {
    scene, setNight, walk, pose, flicker, makeSheep, markWolf, revealWolf, makeShepherd, makeDog,
    setDetail(herd) { detail = herd <= 40 ? 'high' : 'low'; },
    setFog(scale) { fogScale = scale; },
    shake(amount) { if (!calm) shake = Math.min(.8, shake + amount); },
    pick(x, y) {
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), camera);
      return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    },
    follow(target, dt, mode = 'menu', yaw = Math.PI) {
      const zoom = camera.aspect < 1 ? 1.35 : 1;
      const [back, height, ahead, fog] = { shepherd: [6, 4.2, 4, .045], eagle: [17, 30, 3, .01], wolf: [17, 21, 0, .014] }[mode] || [17, 19, 0, .016];
      const behind = mode === 'shepherd' || mode === 'eagle';
      const fx = behind ? Math.sin(yaw) : 0, fz = behind ? Math.cos(yaw) : -1;
      const k = 1 - Math.exp(-5 * dt);
      eye.lerp(new THREE.Vector3(target.x - fx * back * zoom, height * zoom, target.z - fz * back * zoom), k);
      focus.lerp(new THREE.Vector3(target.x + fx * ahead, mode === 'shepherd' ? 1 : 0, target.z + fz * ahead), k);
      scene.fog.density += (fog * fogScale - scene.fog.density) * k;
      const t = performance.now() / 1000;
      camera.position.set(eye.x + Math.sin(t * 47) * shake, eye.y + Math.cos(t * 39) * shake, eye.z);
      camera.lookAt(focus);
      shake *= Math.exp(-6 * dt);
    },
    render() {
      animate(performance.now() / 1000);
      composer.render();
    }
  };
}
