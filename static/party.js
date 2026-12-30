// 3D cheers: every shape is built from code (procedural), plus particles and a small water simulation
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

const mat = (color, roughness = .35) => new THREE.MeshStandardMaterial({color, roughness, side: THREE.DoubleSide});
function mesh(parent, geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); parent.add(m); return m;
}
function face(parent, y, z, color = 0x3a1f10) {
  const ink = mat(color);
  for (const x of [-.25, .25]) mesh(parent, new THREE.SphereGeometry(.085, 16, 12), ink, x, y, z);
  mesh(parent, new THREE.TorusGeometry(.24, .045, 8, 24, Math.PI), ink, 0, y - .17, z).rotation.z = Math.PI;
}

// coffee surface: a height field that follows the wave equation
function liquid(parent, radius, y) {
  const geo = new THREE.RingGeometry(.001, radius, 40, 14), pos = geo.attributes.position, cols = 41;
  const h = new Float32Array(pos.count), v = new Float32Array(pos.count);
  geo.rotateX(-Math.PI / 2);
  mesh(parent, geo, mat(0x6b3a1f, .08), 0, y, 0);
  return {
    splash(side) { for (let i = 0; i < pos.count; i++) if (side * pos.getX(i) > radius * .5) v[i] += .045; },
    step() {
      for (let i = 0; i < pos.count; i++) {
        const c = i % cols, r = (i / cols) | 0;
        const around = h[r * cols + (c + 39) % 40] + h[r * cols + (c + 1) % 40] +
          h[Math.max(r - 1, 0) * cols + c] + h[Math.min(r + 1, 14) * cols + c];
        v[i] = (v[i] + (around / 4 - h[i]) * .35) * .97;
      }
      for (let i = 0; i < pos.count; i++) { h[i] = (h[i] + v[i]) * .995; pos.setY(i, h[i]); }
      pos.needsUpdate = true; geo.computeVertexNormals();
    },
  };
}

function cup(side) {
  const g = new THREE.Group(), china = mat(0xeef7f2, .15);
  const shape = [[0, -1], [.62, -1], [.82, -.75], [.95, .9], [.86, .9], [.74, -.7], [0, -.85]].map(p => new THREE.Vector2(...p));
  mesh(g, new THREE.LatheGeometry(shape, 48), china);
  mesh(g, new THREE.TorusGeometry(.42, .11, 12, 32), china, side * .95, 0, 0);
  face(g, .1, .9);
  return {g, coffee: liquid(g, .84, .68)};
}

function sandwich() {
  const g = new THREE.Group();
  const slab = (w, depth, color, z) => {
    const s = new THREE.Shape(); s.moveTo(-w, -.7); s.lineTo(w, -.7); s.lineTo(0, w * 1.45 - .7); s.closePath();
    mesh(g, new THREE.ExtrudeGeometry(s, {depth, bevelSize: .04, bevelThickness: .04}), mat(color, .8), 0, 0, z);
  };
  slab(.95, .22, 0xc98a4b, -.35); slab(1.02, .12, 0x4f9d6e, -.09); slab(.98, .1, 0xc0493b, .07); slab(.95, .22, 0xe8c27a, .21);
  face(g, -.05, .5);
  return g;
}

function maggi() {
  const g = new THREE.Group();
  const shape = [[0, -.75], [.5, -.72], [.9, -.35], [1.1, .15], [1.0, .15], [.8, -.3], [0, -.6]].map(p => new THREE.Vector2(...p));
  mesh(g, new THREE.LatheGeometry(shape, 48), mat(0xc0493b));
  const yellow = mat(0xf2cf57, .5);
  for (let n = 0; n < 16; n++) {
    const pts = Array.from({length: 9}, (_, i) => {
      const x = -.85 + i * .21, z = -.6 + n * .08;
      return new THREE.Vector3(x * Math.sqrt(1 - z * z * .7), .12 + Math.sin(i * 2 + n) * .09 + (1 - x * x) * .12, z + Math.sin(i * 1.7 + n) * .08);
    });
    mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, .045, 6), yellow);
  }
  for (const x of [.5, .75]) mesh(g, new THREE.CylinderGeometry(.04, .04, 1.7, 8), mat(0xeef7f2), x, .7, -.2).rotation.z = -.7;
  face(g, -.15, 1.1, 0xffffff);
  return g;
}

function particles(scene, count, size, color) {
  const pos = new Float32Array(count * 3).fill(99), vel = new Float32Array(count * 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(geo, new THREE.PointsMaterial({color, size})));
  return {
    burst(x, y, speed) {
      for (let i = 0; i < count; i++) {
        pos.set([x, y, 0], i * 3);
        vel.set([(Math.random() - .5) * speed, Math.random() * speed, (Math.random() - .5) * speed], i * 3);
      }
    },
    step(dt) {
      for (let i = 0; i < count; i++) {
        vel[i * 3 + 1] -= 7 * dt;
        for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * dt;
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}

window.cheers3d = canvas => {
  const renderer = new THREE.WebGLRenderer({canvas, alpha: true, antialias: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 2, .1, 80);
  const studio = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04);
  scene.environment = studio.texture; scene.environmentIntensity = .8;
  const left = cup(-1), right = cup(1), bread = sandwich(), bowl = maggi();
  bread.position.x = -3.9; bowl.position.x = 3.9;
  scene.add(left.g, right.g, bread, bowl);
  const drops = particles(scene, 90, .11, 0xa4663a), sparks = particles(scene, 120, .09, 0xffd966);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = 0, start = 0, hit = -1;
  renderer.setAnimationLoop(ms => {
    start ||= ms;
    const t = still ? 1.3 : (ms - start) / 1000, dt = Math.min((ms - last) / 1000 || .016, .033); last = ms;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false); camera.aspect = w / h;
      camera.position.set(0, 2.6, Math.max(10, 19 / camera.aspect)); camera.lookAt(0, .2, 0); camera.updateProjectionMatrix();
    }
    const near = Math.pow(Math.sin(Math.PI * ((t % 2.6) / 2.6)), 4);  // 1 = the cups touch
    for (const [c, s] of [[left, -1], [right, 1]]) {
      c.g.position.set(s * (1.9 - near * .76), near * .35, 0);
      c.g.rotation.z = s * near * .3;
      c.coffee.step();
    }
    const beat = Math.floor((t + 1.3) / 2.6);
    if (near > .98 && hit !== beat && !still) {
      hit = beat; left.coffee.splash(1); right.coffee.splash(-1);
      drops.burst(0, 1.4, 3.5); sparks.burst(0, 1.6, 6);
    }
    drops.step(dt); sparks.step(dt);
    bread.position.y = Math.abs(Math.sin(t * 2.4)) * .3; bowl.position.y = Math.abs(Math.cos(t * 2.4)) * .3;
    renderer.render(scene, camera);
  });
  return () => { renderer.setAnimationLoop(null); renderer.dispose(); renderer.forceContextLoss(); };
};
