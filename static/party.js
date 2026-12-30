// Cheers on a pond. Everything is built from code: no photos, no model files.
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
