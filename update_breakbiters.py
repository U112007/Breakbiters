# BreakBiters update: new hold-to-order effect and pond cheers scene.
# Run inside your breakbiters-app folder:  python3 update_breakbiters.py
from pathlib import Path

if not Path("app.py").exists():
    raise SystemExit("Run this inside the breakbiters-app folder.")

FILES = {}

# ===== static/party.js =====
FILES['static/party.js'] = r'''// Cheers on a pond. Everything is built from code: no photos, no model files.
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SUN = V(-.45, .7, -.55).normalize();
// waves: direction x, direction z, wavelength, steepness
const WAVES = [[1, .3, 5.5, .10], [.4, 1, 3.1, .09], [-.7, .6, 1.9, .08], [.9, -.5, 1.2, .06]]
  .map(([x, z, L, s]) => { const l = Math.hypot(x, z); return [x / l, z / l, 2 * Math.PI / L, s]; });
// same formula on the CPU, so floating things ride the waves (buoyancy)
function waveHeight(x, z, t) {
  return WAVES.reduce((y, [dx, dz, k, s]) => y + s / k * Math.sin(k * (dx * x + dz * z) - Math.sqrt(9.8 * k) * t * .55), 0);
}
const GERSTNER = `
vec3 gerstner(vec2 x, float t, out vec3 n, out float J) {
  vec3 p = vec3(x.x, 0., x.y), tx = vec3(1,0,0), tz = vec3(0,0,1);
  ${WAVES.map(([dx, dz, k, s]) => `{
    vec2 d = vec2(${dx.toFixed(4)}, ${dz.toFixed(4)}); float k = ${k.toFixed(4)}, s = ${s.toFixed(3)};
    float f = k * dot(d, x) - sqrt(9.8 * k) * t * .55, S = sin(f), C = cos(f);
    p += vec3(d.x * C, S, d.y * C) * s / k;
    tx += vec3(-d.x*d.x*s*S, d.x*s*C, -d.x*d.y*s*S); tz += vec3(-d.x*d.y*s*S, d.y*s*C, -d.y*d.y*s*S);
  }`).join('')}
  n = normalize(cross(tz, tx)); J = tx.x * tz.z - tx.z * tz.x;  // J small = squeezed water = foam
  return p;
}`;

function pond(time) {
  const geo = new THREE.PlaneGeometry(44, 30, 170, 120); geo.rotateX(-Math.PI / 2);
  return new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: {t: time, sun: {value: SUN}},
    vertexShader: `uniform float t; varying vec3 P, N; varying float J; ${GERSTNER}
      void main() { vec3 n; float j; P = gerstner(position.xz, t, n, j); N = n; J = j;
        gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`,
    fragmentShader: `uniform float t; uniform vec3 sun; varying vec3 P, N; varying float J;
      void main() {
        vec2 q = P.xz * 7.;  // fine ripples
        vec3 n = normalize(N + .07 * vec3(sin(q.x + t*1.3) + sin(q.y*1.7 - t), 0., cos(q.y - t*1.1) + sin(q.x*1.4 + q.y)));
        vec3 eye = normalize(cameraPosition - P);
        float nv = max(dot(n, eye), 0.);
        float depth = (.4 + 2.6 * smoothstep(12., 0., length(P.xz))) / max(nv, .3);
        vec3 bed = vec3(.32, .42, .16) + .08 * sin(P.x*2.3 + sin(P.z*1.9)) * sin(P.z*2.7);
        vec3 water = mix(vec3(.005, .10, .085), bed, exp(-vec3(.9, .35, .55) * depth));  // depth absorption
        vec3 r = reflect(-eye, n);
        vec3 sky = mix(vec3(.02, .16, .09), vec3(.55, .82, .62), smoothstep(0., .8, r.y));
        sky += vec3(1., .82, .35) * pow(max(dot(r, sun), 0.), 12.) * .8;
        float fresnel = .03 + .97 * pow(1. - nv, 5.);
        vec3 col = mix(water, sky, fresnel) + vec3(1., .9, .55) * pow(max(dot(r, sun), 0.), 220.) * 2.;
        col = mix(col, vec3(.85, 1., .92), smoothstep(.9, .72, J) * .7);
        col = mix(col, vec3(.09, .25, .17), smoothstep(9., 24., distance(P, cameraPosition)));
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  }));
}

// coffee with its own small Gerstner waves and Jacobian foam (crema)
function coffee(time, stir) {
  return new THREE.Mesh(new THREE.CircleGeometry(.87, 96, 0, Math.PI * 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: {t: time, stir: {value: stir}, sun: {value: SUN}},
    vertexShader: `uniform float t, stir; varying vec3 W; varying vec2 L; varying vec3 N; varying float J; ${GERSTNER}
      void main() { vec3 n; float j; vec3 g = gerstner(position.xz * 4.5, t * 1.7, n, j);
        vec3 p = position; float edge = smoothstep(.87, .55, length(p.xz));
        p.y += g.y * .11 * stir * edge; L = position.xz; J = j; N = normalize(mat3(modelMatrix) * mix(vec3(0,1,0), n, edge * .8));
        W = (modelMatrix * vec4(p, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(W, 1.); }`,
    fragmentShader: `uniform float t; uniform vec3 sun; varying vec3 W, N; varying vec2 L; varying float J;
      void main() {
        vec3 eye = normalize(cameraPosition - W), r = reflect(-eye, normalize(N));
        float a = atan(L.y, L.x), d = length(L);
        float swirl = .5 + .5 * sin(a * 3. + d * 14. - t * 1.2);
        vec3 col = mix(vec3(.09, .03, .008), vec3(.30, .13, .035), swirl * (1. - d));
        float foam = max(smoothstep(.93, .78, J), smoothstep(.62, .84, d + .04 * sin(a * 23.) + .03 * sin(a * 11. - t)));
        float bubbles = step(.35, fract(sin(dot(floor(L * 46.), vec2(12.9, 78.2))) * 43758.5));
        col = mix(col, vec3(.72, .46, .2) * (.85 + .15 * bubbles), foam);
        col += vec3(1., .85, .5) * pow(max(dot(r, sun), 0.), 60.) * (1. - foam * .7);
        gl_FragColor = vec4(col, 1.);
        #include <colorspace_fragment>
      }`,
  }));
}

const china = color => new THREE.MeshPhysicalMaterial({color, roughness: .12, clearcoat: 1, clearcoatRoughness: .08, side: THREE.DoubleSide});
const solid = (color, roughness = .6) => new THREE.MeshStandardMaterial({color, roughness, side: THREE.DoubleSide});
function mesh(parent, geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); parent.add(m); return m;
}
const lathe = points => new THREE.LatheGeometry(points.map(p => new THREE.Vector2(...p)), 72);
function face(parent, y, z, color = 0x2c1a0e) {
  const ink = solid(color, .25);
  for (const x of [-.24, .24]) mesh(parent, new THREE.SphereGeometry(.075, 20, 16), ink, x, y, z);
  mesh(parent, new THREE.TorusGeometry(.22, .038, 12, 32, Math.PI), ink, 0, y - .15, z).rotation.z = Math.PI;
}

function cup(side, time) {
  const g = new THREE.Group(), white = china(0xf4f7f1), gold = new THREE.MeshStandardMaterial({color: 0xe8c56a, metalness: 1, roughness: .22});
  mesh(g, lathe([[0, -1], [.6, -1], [.76, -.92], [.88, -.55], [.96, .9], [.93, .96], [.88, .92], [.82, -.5], [.7, -.78], [0, -.84]]), white);
  mesh(g, new THREE.TorusGeometry(.93, .025, 12, 96), gold, 0, .95, 0).rotation.x = Math.PI / 2;
  mesh(g, new THREE.TorusGeometry(.42, .1, 20, 48), white, side * .98, .05, 0);
  face(g, .12, .945);
  const stir = side < 0 ? 1 : .55, top = coffee(time, stir); top.position.y = .7; g.add(top);
  return g;
}

function sandwich() {
  const g = new THREE.Group();
  const slab = (w, depth, color, z) => {
    const s = new THREE.Shape(); s.moveTo(-w, -.6); s.lineTo(w, -.6); s.lineTo(0, w * 1.35 - .6); s.closePath();
    mesh(g, new THREE.ExtrudeGeometry(s, {depth, bevelSize: .06, bevelThickness: .05, bevelSegments: 4}), solid(color, .85), 0, 0, z);
  };
  slab(.85, .2, 0xd9a35c, -.32); slab(.93, .1, 0x3f8f4f, -.08); slab(.89, .1, 0xc0432f, .06); slab(.85, .2, 0xeac47e, .2);
  face(g, -.05, .48);
  return g;
}

function maggi() {
  const g = new THREE.Group();
  mesh(g, lathe([[0, -.7], [.5, -.68], [.9, -.3], [1.08, .18], [.99, .2], [.78, -.25], [0, -.55]]), china(0xb8382c));
  const yellow = solid(0xf0c94f, .45);
  for (let n = 0; n < 18; n++) {
    const z = -.65 + n * .076;
    const pts = Array.from({length: 9}, (_, i) => {
      const x = -.82 + i * .205;
      return V(x * Math.sqrt(1 - z * z * .7), .14 + Math.sin(i * 2 + n) * .08 + (1 - x * x) * .12, z + Math.sin(i * 1.7 + n) * .08);
    });
    mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, .04, 8), yellow);
  }
  face(g, -.12, 1.06, 0xffffff);
  return g;
}

// one leaf shape, drawn hundreds of times by the graphics card (GPU instancing)
function foliage(scene, time) {
  const geo = new THREE.PlaneGeometry(1, 1, 8, 10); geo.translate(0, .5, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), width = Math.sin(Math.PI * Math.pow(y, .75)) * .58;
    p.setXYZ(i, x * width, y, Math.abs(x) * width * .5 + y * y * .28);  // folded and curled
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({roughness: .42, clearcoat: .5, side: THREE.DoubleSide, emissive: 0x0a2a12});
  mat.onBeforeCompile = s => {
    s.uniforms.t = time;
    s.vertexShader = 'uniform float t;\n' + s.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       float phase = instanceMatrix[3].x * 2.1 + instanceMatrix[3].z;
       transformed.z += sin(t * 1.4 + phase) * .12 * position.y * position.y;`);
  };
  const count = 1000, leaves = new THREE.InstancedMesh(geo, mat, count), o = new THREE.Object3D(), c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const clump = i % 30, cx = (clump % 15 - 7) * 1.55 + (clump > 14 ? .7 : 0), cz = clump > 14 ? -9.5 : -6.5;
    const side = Math.abs(cx) > 6 ? 1.8 : 0;  // taller at the edges, open to the sun in the middle
    o.position.set(cx + (Math.random() - .5) * 2, Math.random() * (1.6 + side) - .4, cz + Math.random() * 2);
    o.rotation.set(Math.random() * 1.2 - .5, (Math.random() - .5) * 2.4, (Math.random() - .5) * 2.2);
    o.scale.setScalar(.7 + Math.random() * 1.3); o.updateMatrix();
    leaves.setMatrixAt(i, o.matrix);
    leaves.setColorAt(i, c.setHSL(.27 + Math.random() * .14, .55 + Math.random() * .3, .13 + Math.random() * .25));
  }
  scene.add(leaves);
}

// soft textures for the blurred aura (shadowBlur also works in Safari)
function soft(draw, blur) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); x.shadowColor = '#fff'; x.shadowBlur = blur; x.shadowOffsetX = 256; x.translate(-256, 0);
  x.fillStyle = '#fff'; draw(x);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
function sprites(scene, texture, count, color, opacity, place, additive) {
  for (let i = 0; i < count; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({map: texture, color, opacity, depthWrite: false,
      rotation: additive ? 0 : Math.random() * 6.28, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending}));
    place(s, i); scene.add(s);
  }
}

// gold motes and clink splash, both moved entirely on the graphics card
function points(count, color, size, move, time, extra = {}) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Array.from({length: count * 3}, Math.random)), 3));
  const m = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: {t: time, color: {value: new THREE.Color(color)}, ...extra},
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float t, age; varying float a;
      void main() { vec3 r = position, p; ${move}
        vec4 mv = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = ${size.toFixed(1)} * (.4 + r.z) * 12. / -mv.z; }`,
    fragmentShader: `uniform vec3 color; varying float a;
      void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(color, max(1. - d, 0.) * a); }`,
  }));
  m.frustumCulled = false;
  return m;
}

window.cheers3d = canvas => {
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 2, .1, 90);
  scene.background = new THREE.Color(0x17402b); scene.fog = new THREE.Fog(0x17402b, 14, 34);
  const studio = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04);
  scene.environment = studio.texture; scene.environmentIntensity = .55;
  const sunlight = new THREE.DirectionalLight(0xffdd8a, 3); sunlight.position.copy(SUN);
  scene.add(sunlight, new THREE.HemisphereLight(0xcfffe4, 0x0b2a1a, 1));

  const time = {value: 0}, age = {value: 9};
  scene.add(pond(time)); foliage(scene, time);

  const glow = soft(x => { x.beginPath(); x.arc(64, 64, 24, 0, 7); x.fill(); }, 48);
  const leaf = soft(x => { x.beginPath(); x.moveTo(64, 22); x.quadraticCurveTo(100, 64, 64, 106); x.quadraticCurveTo(28, 64, 64, 22); x.fill(); }, 14);
  sprites(scene, glow, 1, 0xffd66b, .85, s => { s.position.set(-4.5, 3.2, -4); s.scale.set(11, 7, 1); }, true);
  sprites(scene, glow, 34, 0xe9ff9e, .22, s => {
    s.position.set((Math.random() - .5) * 20, Math.random() * 4.5, -7 + Math.random() * 3); s.scale.setScalar(.3 + Math.random()); }, true);
  // blurred leaves close to the lens, framing the corners
  sprites(scene, leaf, 16, 0x1f6b38, .85, (s, i) => {
    const side = i % 2 ? 1 : -1;
    s.position.set(side * (5.6 + Math.random() * 1.6), 2.6 + Math.random() * 2.2, 3 + Math.random()); s.scale.setScalar(1.5 + Math.random() * 1.6); });

  const motes = points(500, 0xffdf7a, 5, `p = vec3((r.x - .5) * 18. + sin(t * .4 + r.z * 9.) * .5,
    mod(r.y * 5. + t * (.08 + r.z * .2), 5.), (r.z - .5) * 10. - 1.); a = .35 + .35 * sin(t * 2. + r.x * 40.);`, time);
  const splash = points(160, 0xffe0a0, 7, `float g = age; p = vec3((r.x - .5) * 4. * g,
    1.6 + (1. + r.y * 3.5) * g - 4.5 * g * g, (r.z - .5) * 3. * g); a = max(1. - g / .9, 0.);`, time, {age});
  scene.add(motes, splash);

  const small = cup(-1, time), big = cup(1, time), bread = sandwich(), bowl = maggi();
  big.scale.setScalar(1.35); bread.scale.setScalar(.85); bowl.scale.setScalar(.85);
  const pads = [[-3.9, .3, 1.15], [3.95, .5, 1.2], [-.0, 2.6, .5], [-5.6, -2, .9], [5.4, -2.4, .8], [-2.3, -3, .6], [2.6, 2.4, .65]];
  const padMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 48, .25, 5.9).rotateX(-Math.PI / 2), solid(0x1f6b38, .45), pads.length);
  padMesh.frustumCulled = false;
  scene.add(padMesh, small, big, bread, bowl);

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let start = 0, beat = -1, hit = -10; const o = new THREE.Object3D();
  // buoyancy: sit on the wave height and lean with its slope
  const float = (obj, x, z, lift, t) => {
    obj.position.set(x, waveHeight(x, z, t) + lift, z);
    obj.rotation.x = (waveHeight(x, z + .6, t) - waveHeight(x, z - .6, t)) * -.6;
    obj.rotation.z = (waveHeight(x + .6, z, t) - waveHeight(x - .6, z, t)) * .6;
  };
  renderer.setAnimationLoop(ms => {
    start ||= ms;
    const t = still ? 1.6 : (ms - start) / 1000; time.value = t;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false); camera.aspect = w / h;
      const d = Math.max(1, 1.45 / camera.aspect);  // step back on narrow phones
      camera.position.set(1.6 * d, 5.2 * d, 11 * d); camera.lookAt(0, .1, 0); camera.updateProjectionMatrix();
    }
    const near = Math.pow(Math.sin(Math.PI * ((t % 3.2) / 3.2)), 4);
    float(small, -1.75 + near * .5, .2, 1.14, t); float(big, 1.95 - near * .5, -.1, 1.56, t);
    small.rotation.z -= near * .24; big.rotation.z += near * .2;
    const now = Math.floor((t + 1.6) / 3.2);
    if (near > .97 && beat !== now && !still) { beat = now; hit = t; }
    age.value = t - hit;
    float(bread, -3.9, .5, .7, t); float(bowl, 3.95, .7, .65, t);
    pads.forEach(([x, z, s], i) => {
      float(o, x, z, .07, t); o.rotation.y = i * 2.1; o.scale.setScalar(s); o.updateMatrix(); padMesh.setMatrixAt(i, o.matrix);
    });
    padMesh.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
    if (still) renderer.setAnimationLoop(null);  // reduced motion: one still picture
  });
  return () => {
    renderer.setAnimationLoop(null);
    scene.traverse(x => { x.geometry?.dispose(); x.material?.map?.dispose(); x.material?.dispose(); });
    studio.dispose(); renderer.dispose(); renderer.forceContextLoss();
  };
};
'''

# ===== static/app.js =====
FILES['static/app.js'] = r'''const $ = s => document.querySelector(s), main = $('#main');
let me, menu, cart = {}, timer, lastOrders = '';

// build elements with text only, so user data can never run as HTML
function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.flat().filter(k => k !== null && k !== false && k !== undefined));
  return n;
}
function toast(t) { const n = $('#toast'); n.textContent = t; n.classList.add('show'); clearTimeout(n.t); n.t = setTimeout(() => n.classList.remove('show'), 3000); }

async function api(url, data) {
  const r = await fetch('/api/' + url, data ? {method: 'POST', headers: {'Content-Type': 'application/json', 'X-BB': '1'}, body: JSON.stringify(data)} : {});
  const j = await r.json().catch(() => ({error: 'Server error'}));
  if (!r.ok) throw Object.assign(new Error(j.error), {status: r.status});
  return j;
}
const button = (text, onclick, cls = '') => el('button', {type: 'button', textContent: text, onclick, className: cls});

// optimistic update: change the screen first, undo it if the server says no
async function optimistic(change, undo, request) {
  change();
  try { await request(); } catch (e) { undo(); toast(e.message); }
}

const seen = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('in')));
const reveal = n => { n.classList.add('reveal'); seen.observe(n); return n; };
addEventListener('scroll', () => document.querySelectorAll('[data-speed]').forEach(n =>
  n.style.transform = `translateY(${scrollY * n.dataset.speed}px) rotate(${scrollY / 90}deg)`), {passive: true});

function skeleton() {
  $('#loader').hidden = false;
  main.replaceChildren(el('div', {className: 'grid'}, el('div', {className: 'gap'}), [1, 2, 3].map(() => el('div', {className: 'skel'}))));
}

function authScreen(signup = false) {
  const email = el('input', {type: 'email', placeholder: 'you@iiitm.ac.in', required: true, autocomplete: 'email'});
  const pw = el('input', {type: 'password', placeholder: 'Password (8+ characters)', required: true, autocomplete: signup ? 'new-password' : 'current-password'});
  const agree = el('input', {type: 'checkbox', required: true});
  const link = (p, t) => el('a', {href: '/legal/' + p, target: '_blank', textContent: t});
  const form = el('form', {className: 'card form wide'},
    el('h2', {textContent: signup ? 'Create account' : 'Log in'}), email, pw,
    signup && el('label', {}, agree, ' I agree to the ', link('terms', 'Terms and Conditions'), ', ', link('privacy', 'Privacy Policy'), ' and ', link('refund', 'Refund Policy'), '.'),
    el('div', {}, el('button', {textContent: 'Send code to email'})),
    button(signup ? 'I have an account' : 'Create account', () => authScreen(!signup), 'ghost'));
  form.onsubmit = async e => {
    e.preventDefault();
    try { await api(signup ? 'signup' : 'login', {email: email.value, password: pw.value, agree: agree.checked}); codeScreen(); }
    catch (err) { toast(err.message); }
  };
  main.replaceChildren(form);
}

function codeScreen() {
  const code = el('input', {inputMode: 'numeric', maxLength: 6, required: true, placeholder: '6-digit code', autocomplete: 'one-time-code'});
  const form = el('form', {className: 'card form'}, el('h2', {textContent: 'Check your email'}), code,
    el('button', {textContent: 'Verify'}), button('Back', () => authScreen(), 'ghost'));
  form.onsubmit = async e => {
    e.preventDefault();
    try { await api('verify', {code: code.value}); start(); } catch (err) { toast(err.message); }
  };
  main.replaceChildren(form);
  code.focus();
}

// ---------- customer ----------
function celebrate(line) {
  const label = 'Two coffee cups saying cheers on a leafy pond, with a sandwich and Maggi';
  // flat picture is the backup if 3D cannot load
  const art = window.cheers3d ? el('canvas', {ariaLabel: label, role: 'img'}) : el('img', {src: '/static/party.svg', alt: label});
  const box = el('div', {id: 'party', role: 'dialog'}, art, el('h2', {textContent: 'Congratulations! Cheers!'}), el('p', {textContent: line}));
  let stop;
  box.append(button('Track my order', () => { if (stop) stop(); box.remove(); }));
  document.body.append(box);
  if (window.cheers3d) try { stop = window.cheers3d(art); } catch { art.replaceWith(el('img', {src: '/static/party.svg', alt: label})); }
}

// Hold: the page fades away, only the button stays, then it breaks into pieces.
function holdButton(text, done) {
  let timer, veil, copy, busy = false;
  const b = button(text, null, 'hold');
  const clean = () => { veil?.remove(); copy?.remove(); veil = copy = null; b.style.visibility = ''; };
  const stop = () => { if (busy) return; clearTimeout(timer); timer = null; clean(); };
  const go = () => {
    if (timer || busy) return;
    const r = b.getBoundingClientRect();
    veil = el('div', {id: 'veil'});
    copy = el('div', {className: 'holdcopy'}, el('i'), el('span', {textContent: 'Keep holding'}));
    Object.assign(copy.style, {left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px'});
    document.body.append(veil, copy);
    timer = setTimeout(shatter, 1500);
  };
  const shatter = () => {
    busy = true; timer = null;
    const finish = async () => { await done(); clean(); busy = false; };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return finish();
    navigator.vibrate?.(40);
    const r = copy.getBoundingClientRect(), cols = 12, rows = 4;
    b.style.visibility = 'hidden';
    copy.remove();
    const flights = [];
    for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) {
      const bit = el('b', {className: 'shard'});
      Object.assign(bit.style, {left: r.left + x * r.width / cols + 'px', top: r.top + y * r.height / rows + 'px',
        width: r.width / cols + 1 + 'px', height: r.height / rows + 1 + 'px'});
      document.body.append(bit);
      const dx = (x - cols / 2) * 24 + (Math.random() - .5) * 90, dy = (y - rows / 2) * 40 - 60 - Math.random() * 90;
      const fly = bit.animate([{transform: 'none', opacity: 1},
        {transform: `translate(${dx}px,${dy}px) rotate(${dx}deg)`, opacity: 1, offset: .45},
        {transform: `translate(${dx * 1.5}px,${dy + 320}px) rotate(${dx * 3}deg) scale(.3)`, opacity: 0}],
        {duration: 900 + Math.random() * 300, easing: 'cubic-bezier(.2,.6,.5,1)', fill: 'forwards'});
      flights.push(fly.finished.then(() => bit.remove()));
    }
    Promise.all(flights).then(finish);
  };
  b.onpointerdown = e => { b.setPointerCapture?.(e.pointerId); go(); };
  b.onpointerup = b.onpointercancel = b.onblur = stop;
  b.oncontextmenu = e => e.preventDefault();
  b.onkeydown = e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); go(); } };
  b.onkeyup = stop;
  return b;
}

function menuScreen() {
  const total = () => menu.reduce((s, m) => s + m.price * (cart[m.id] || 0), 0);
  const sum = el('h2');
  const mins = el('select', {}, [2, 5, 10, 15, 20, 30, 45, 60].map(v => el('option', {value: v, textContent: `I will reach in ${v} min`, selected: v === 10})));
  const pay = el('select', {}, el('option', {value: 'counter', textContent: 'Pay at the counter'}),
    me.upi && el('option', {value: 'upi', textContent: 'Pay by UPI'}));
  const ref = el('input', {placeholder: '12-digit UPI reference number', inputMode: 'numeric', maxLength: 12});
  const upi = el('a', {textContent: 'Open UPI app'});
  const upiBox = el('div', {hidden: true}, el('p', {textContent: `Pay to ${me.upi}, then type the reference number.`}), upi, ref);
  const free = el('input', {type: 'checkbox'});
  const due = () => total() - (free.checked && total() ? Math.min(...menu.filter(m => cart[m.id]).map(m => m.price)) : 0);
  const update = () => {
    sum.textContent = `To pay: ₹${due()}`;
    upiBox.hidden = pay.value !== 'upi';
    upi.href = `upi://pay?pa=${me.upi}&pn=BreakBiters&am=${due()}&cu=INR`;
  };
  pay.onchange = free.onchange = update;
  const cards = menu.map(m => {
    const n = el('b', {textContent: cart[m.id] || 0});
    const step = d => { cart[m.id] = Math.max(0, Math.min(8, (cart[m.id] || 0) + d)); n.textContent = cart[m.id]; update(); };
    return reveal(el('article', {className: 'card'}, el('img', {src: m.img, alt: m.name, loading: 'lazy'}),
      el('div', {className: 'row'}, el('h3', {textContent: m.name}), el('h3', {textContent: '₹' + m.price})),
      el('div', {className: 'row'}, el('span', {className: 'mute', textContent: `${m.prep} min`}),
        el('span', {}, button('−', () => step(-1)), n, ' ', button('+', () => step(1))))));
  });
  const order = holdButton('Hold to order', async () => {
    try {
      const r = await api('orders', {cart, mins: +mins.value, pay: pay.value, ref: ref.value, free: free.checked});
      cart = {};
      await start();
      if (r.status === 'Payment check') toast('Waiting for payment approval');
      else celebrate('Your order is placed.');
    }
    catch (e) { toast(e.message); }
  });
  main.replaceChildren(el('div', {className: 'grid menu'}, cards),
    reveal(el('div', {className: 'card form'}, el('h2', {textContent: 'Checkout'}), mins, pay, upiBox,
      el('p', {className: 'mute', textContent: `Tokens: ${me.tokens} of 5`}),
      me.tokens >= 5 && el('label', {}, free, ' Use 5 tokens: cheapest item free'), sum, order)));
  update();
}

function odometer(box, value) {
  const s = String(value).padStart(3, '0');
  if (!box.children.length) box.append(...[...s].map(() => el('i', {}, [...'0123456789'].map(d => el('b', {textContent: d})))));
  [...box.children].forEach((c, i) => c.style.transform = `translateY(-${s[i]}em)`);
}

async function trackScreen(o, skew) {
  const odo = el('div', {className: 'odo'}), left = el('p'), state = el('h2');
  const cancel = button('Cancel order', () => optimistic(
    () => { state.textContent = 'Cancelled'; cancel.hidden = true; },
    () => { state.textContent = o.status; cancel.hidden = false; },
    async () => { await api('orders/' + o.id, {status: 'Cancelled'}); start(); }));
  main.replaceChildren(el('div', {className: 'card form deal'}, state,
    o.items.map(i => el('p', {textContent: `${i.qty} × ${i.name}`})), el('p', {textContent: `₹${o.total} (${o.pay})`}),
    el('div', {className: 'row'}, odo, el('b', {textContent: '% of wait'})), left, cancel));
  const tick = () => {
    const now = Date.now() / 1000 + skew;
    const pct = o.status === 'Ready' ? 100 : Math.min(99, Math.max(0, Math.round((now - o.created) / (o.eta - o.created) * 100)));
    state.textContent = `Order #${o.id}: ${o.status}`;
    cancel.hidden = !['Waiting', 'Payment check'].includes(o.status);
    left.textContent = o.status === 'Ready' ? 'Ready. Collect it now.' : `About ${Math.max(0, Math.ceil((o.eta - now) / 60))} min left`;
    odometer(odo, pct);
    $('#fill').style.height = pct + 'vh';
  };
  tick();
  let n = 0;
  timer = setInterval(async () => {
    tick();
    if (++n % 4) return;
    const r = await api('orders').catch(() => null);
    if (!r) return;
    if (!r.orders.length) { if (o.status === 'Payment check') toast('Order closed: payment not approved'); return start(); }
    if (o.status === 'Payment check' && r.orders[0].status !== 'Payment check') celebrate('Payment approved. Your order is in.');
    o = r.orders[0];
  }, 1000);
}

// ---------- admin and modifier ----------
function paymentsWidget(p) {
  const label = on => `Manual approval: ${on ? 'ON' : 'OFF'}`;
  let on = p.approval;
  const toggle = button(label(on), () => {
    const was = on;
    optimistic(() => { on = !was; toggle.textContent = label(on); },
      () => { on = was; toggle.textContent = label(on); },
      () => api('payments', {approval: !was}));
  });
  const rows = p.orders.map(o => {
    const row = el('div', {className: 'row'}, el('span', {textContent: `#${o.id} · ${o.email} · ₹${o.total} · ref ${o.ref}`}));
    const decide = ok => optimistic(() => row.hidden = true, () => row.hidden = false, () => api('payments', {id: o.id, ok}));
    row.append(el('span', {}, button('Complete transaction', () => decide(true)), button('Reject', () => decide(false))));
    return row;
  });
  return el('section', {className: 'card wide'}, el('h2', {textContent: 'UPI payments'}), toggle,
    el('p', {className: 'mute', textContent: 'ON: you check the money arrived, then complete. OFF: UPI orders go straight to the kitchen.'}),
    rows.length ? rows : el('p', {textContent: 'Nothing waiting.'}));
}

const NEXT = {Waiting: ['Accepted', 'Rejected'], Accepted: ['Ready'], Ready: ['Collected', 'No-show']};
const LABEL = {Accepted: 'Accept', Rejected: 'Reject', Ready: 'Mark ready', Collected: 'Collected', 'No-show': 'No-show'};

function orderCard(o, i) {
  const state = el('b', {textContent: o.status}), actions = el('div');
  const card = el('article', {className: 'card deal', style: `animation-delay:${i * 80}ms`},
    el('div', {className: 'row'}, el('h3', {textContent: '#' + o.id}), state),
    o.items.map(x => el('p', {textContent: `${x.qty} × ${x.name}`})),
    el('p', {className: 'mute', textContent: `${o.email} · ₹${o.total} · ${o.pay} ${o.ref || ''} · pickup ${new Date(o.eta * 1000).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}`}),
    actions);
  const draw = status => {
    state.textContent = status;
    card.style.opacity = NEXT[status] ? 1 : .4;
    actions.replaceChildren(...(NEXT[status] || []).map(to => button(LABEL[to], () => optimistic(
      () => draw(to), () => draw(status), () => api('orders/' + o.id, {status: to})))));
  };
  draw(o.status);
  return card;
}

function accounts(users) {
  const mod = me.role === 'modifier';
  return users.filter(u => u.email !== me.email && (mod || u.role === 'customer')).map(u => {
    const info = el('span'), actions = el('span');
    const draw = (blocked, asked) => {
      info.textContent = `${u.email} (${u.role})${blocked ? ' · blocked' : ''}${asked ? ' · unblock requested' : ''}`;
      const act = (label, action, after) => button(label, () => optimistic(
        () => draw(...after), () => draw(blocked, asked), () => api('staff', {action, email: u.email})));
      actions.replaceChildren(
        !blocked ? act('Block', 'block', [1, asked]) : mod ? act('Unblock', 'unblock', [0, null]) : asked ? '' : act('Ask Modifier to unblock', 'ask', [1, me.email]),
        mod ? button('Delete', () => confirm(`Delete ${u.email} for ever?`) && optimistic(
          () => row.hidden = true, () => row.hidden = false, () => api('staff', {action: 'delete', email: u.email}))) : '');
    };
    const row = el('div', {className: 'row'}, info, actions);
    draw(u.blocked, u.asked);
    return row;
  });
}

async function staffScreen() {
  const mod = me.role === 'modifier';
  const [s, o, p] = await Promise.all([api('staff'), mod ? {orders: []} : api('orders'), mod ? api('payments') : null]);
  const snapshot = JSON.stringify([s, o.orders, p]);
  if (snapshot === lastOrders) return;  // nothing new, don't reshuffle
  lastOrders = snapshot;
  const widget = (title, ...kids) => el('section', {className: 'card wide'}, el('h2', {textContent: title}), ...kids);
  const count = (label, n) => el('section', {className: 'card'}, el('h1', {textContent: n}), el('span', {textContent: label}));
  const view = mod ? [
    count('New alerts', s.events.length), count('Accounts', s.users.length), count('Blocked', s.users.filter(u => u.blocked).length),
    paymentsWidget(p),
    widget('Alerts', s.events.map(e => el('p', {textContent: `${new Date(e.at * 1000).toLocaleString()} · ${e.kind} · ${e.email || '-'} · ${e.ip}`})),
      s.events.length ? button('Mark all read', async () => { await api('staff', {action: 'seen', id: s.events[0].id}); lastOrders = ''; staffScreen(); }) : el('p', {textContent: 'All quiet.'})),
    widget('Accounts', accounts(s.users)),
  ] : [
    ...(o.orders.length ? o.orders.map(orderCard) : [widget('Orders', el('p', {textContent: 'No active orders.'}))]),
    widget('Accounts', accounts(s.users)),
  ];
  main.replaceChildren(el('div', {className: 'grid'}, view));
}

async function start() {
  clearInterval(timer); lastOrders = ''; $('#fill').style.height = 0;
  skeleton();
  try {
    me = await api('me');
    $('#out').hidden = false;
    if (me.role === 'customer') {
      const [m, o] = await Promise.all([menu || api('menu'), api('orders')]);
      menu = m;
      o.orders.length ? trackScreen(o.orders[0], o.now - Date.now() / 1000) : menuScreen();
    } else {
      await staffScreen();
      let busy = false;
      timer = setInterval(async () => { if (busy) return; busy = true; await staffScreen().catch(e => e.status === 401 && start()); busy = false; }, 5000);
    }
  } catch (e) {
    $('#out').hidden = true;
    authScreen();
    if (e.status !== 401) toast(e.message);
  }
  $('#loader').hidden = true;
}

const light = v => document.documentElement.classList.toggle('light', v);
try { light(localStorage.bbLight === '1'); } catch {}
$('#theme').onclick = () => { const v = !document.documentElement.classList.contains('light'); light(v); try { localStorage.bbLight = v ? '1' : '0'; } catch {} };
$('#out').onclick = async () => { await api('logout', {}); me = null; cart = {}; start(); };
start();
'''

# ===== static/style.css =====
FILES['static/style.css'] = r''':root{--bg:#0e1411;--card:#17201c;--ink:#e8f3ed;--mute:#8aa096;--line:#2b3a33;--accent:#8fd9b3}
:root.light{--bg:#eff6f2;--card:#fff;--ink:#13201a;--mute:#5a7067;--line:#cddcd4;--accent:#1f7a57}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif;overflow-x:hidden}
a{color:var(--accent)}
header{display:flex;justify-content:space-between;align-items:center;padding:16px 5vw}
.brand{display:flex;gap:8px;align-items:center;font-weight:800;color:var(--ink);text-decoration:none}
.brand img{width:40px;animation:bob 3s ease-in-out infinite}
@keyframes bob{50%{transform:translateY(-5px) rotate(8deg)}}
.hero{display:grid;grid-template-columns:5fr 4fr 2fr;min-height:70vh;align-items:center;padding:0 5vw;position:relative}
h1{font-size:clamp(3rem,11vw,9rem);line-height:.9;letter-spacing:-.05em;margin:0}
#three{width:100%;height:420px}
.plant{width:130%;will-change:transform;pointer-events:none}
main{display:block;padding:8vh 5vw;min-height:60vh}
footer{padding:40px 5vw;display:flex;gap:20px}
.grid{display:grid;grid-template-columns:repeat(12,1fr);gap:20px}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:18px;grid-column:span 4;
  transition:transform .3s,border-color .3s}
.card:hover{transform:translateY(-4px);border-color:var(--accent)}
.menu .card:nth-child(4n+1),.menu .card:nth-child(4n){grid-column:span 7}
.menu .card:nth-child(4n+2),.menu .card:nth-child(4n+3){grid-column:span 5}
.wide{grid-column:1/-1}
.card img{width:100%;height:220px;object-fit:contain;background:#1b2621;border-radius:12px}
.reveal{opacity:0;transform:translateY(50px);transition:opacity .6s,transform .6s}
.reveal.in{opacity:1;transform:none}
.form{max-width:420px;margin:0 auto}
input,select{width:100%;padding:12px;margin:6px 0;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font:inherit}
input[type=checkbox]{width:auto}
button{position:relative;overflow:hidden;isolation:isolate;border:1px solid var(--accent);border-radius:10px;
  padding:10px 18px;background:none;color:var(--ink);font:600 1rem system-ui;cursor:pointer;margin:4px 4px 4px 0}
button::before{content:"";position:absolute;left:-50%;width:200%;height:200%;top:140%;border-radius:42%;
  background:var(--accent);z-index:-1;opacity:0;transition:top .5s,opacity .3s;animation:spin 5s linear infinite}
button:hover::before,button:focus-visible::before,button.holding::before{top:-40%;opacity:1}
button:hover,button:focus-visible,button.holding{color:var(--bg)}
button.holding::before{transition:top 1.2s linear,opacity .1s}
button:active{transform:scale(.96)}
button.ghost{border-color:var(--line)}
@keyframes spin{to{transform:rotate(360deg)}}
.row{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.mute{color:var(--mute)}
.deal{animation:deal .5s cubic-bezier(.2,.9,.3,1.2) both}
@keyframes deal{from{opacity:0;transform:translate(-80px,40px) rotate(-9deg)}}
.odo{display:flex;font:800 4rem/1 ui-monospace,monospace;height:1em;overflow:hidden}
.odo i{display:block;font-style:normal;transition:transform .8s cubic-bezier(.3,1,.4,1)}
.odo b{display:block;height:1em}
#fill{position:fixed;left:0;bottom:0;width:100%;height:0;z-index:-1;background:linear-gradient(#8a5a38,#2b170c);box-shadow:none;
  transition:height 1s linear}
#fill[style*="vh"]:not([style*="height: 0"]){border-top:8px solid #e8c9a0}
#loader{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:9;pointer-events:none}
.ring{width:150px;height:150px;border-radius:50%;
  background:conic-gradient(transparent 30%,#b07a4f 85%,#ffe2bd);animation:spin 1s linear infinite;
  -webkit-mask:radial-gradient(farthest-side,#0000 calc(100% - 12px),#000 calc(100% - 11px));
  mask:radial-gradient(farthest-side,#0000 calc(100% - 12px),#000 calc(100% - 11px))}
#loader span{position:absolute;font-weight:700}
.skel{height:300px;border-radius:18px;grid-column:span 4;
  background:linear-gradient(100deg,var(--card) 40%,var(--line) 50%,var(--card) 60%);background-size:300% 100%;
  animation:shine 1.2s linear infinite}
.gap{height:190px;grid-column:1/-1}
@keyframes shine{from{background-position:100% 0}to{background-position:0 0}}
#toast{position:fixed;bottom:20px;left:50%;transform:translate(-50%,200%);background:var(--ink);color:var(--bg);
  padding:12px 20px;border-radius:10px;transition:transform .35s;visibility:hidden;z-index:10}
#toast.show{transform:translate(-50%,0);visibility:visible}
.legal{max-width:680px;margin:auto}
.legal h1{font-size:2.4rem}
[hidden]{display:none!important}
@media(max-width:800px){.hero{grid-template-columns:1fr}.plant{position:absolute;width:40%;right:0;top:0;opacity:.8}
  #three{height:300px}.card,.menu .card:nth-child(n),.skel{grid-column:1/-1}}
@media(prefers-reduced-motion:reduce){*,*::before{animation:none!important;transition:none!important}}
#party{position:fixed;inset:0;z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;
  text-align:center;padding:20px;background:var(--bg);animation:deal .5s both}
#party img{width:min(660px,100%);animation:bob 3s ease-in-out infinite}
#party h2{font-size:clamp(2rem,8vw,4rem);margin:0}
#party canvas{width:min(900px,100%);height:min(420px,50vh)}

/* hold to order */
button.hold{touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;min-height:52px;min-width:180px}
#veil{position:fixed;inset:0;z-index:15;background:var(--bg);pointer-events:none;animation:appear .45s both}
@keyframes appear{from{opacity:0}}
.holdcopy{position:fixed;z-index:16;pointer-events:none;overflow:hidden;border-radius:10px;border:1px solid var(--accent);
  display:flex;align-items:center;justify-content:center;font-weight:700;animation:swell 1.5s ease-in both}
.holdcopy i{position:absolute;inset:0;background:var(--accent);transform-origin:left;animation:charge 1.5s linear both}
.holdcopy span{position:relative;color:#fff;text-shadow:0 0 4px #000,0 0 8px #000}
@keyframes charge{from{transform:scaleX(0)}}
@keyframes swell{to{transform:scale(1.15)}}
.shard{position:fixed;z-index:16;pointer-events:none;background:var(--accent);border-radius:3px}
/* cheers scene fills the screen, words sit on top */
#party{justify-content:flex-end;padding-bottom:max(28px,env(safe-area-inset-bottom));background:#17402b;color:#f4fff6}
#party canvas{position:absolute;inset:0;width:100%;height:100%}
#party h2,#party p,#party button{position:relative;text-shadow:0 2px 14px #000}
#party h2{font-size:clamp(1.8rem,6vw,3.4rem)}
#party button{background:#0d2a1dcc;color:#f4fff6;border-color:#f2d27a}
'''

for name, text in FILES.items():
    Path(name).write_text(text, encoding="utf-8")
    print("updated", name)
print("Done. Restart the app, then press Cmd+Shift+R in the browser.")
