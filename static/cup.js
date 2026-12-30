// 3D coffee cup made in code, lit by a studio environment map
import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

const canvas = document.querySelector('#three');
const renderer = new THREE.WebGLRenderer({canvas, alpha: true, antialias: true});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, .1, 50);
camera.position.set(0, 2.3, 6.5); camera.lookAt(0, .2, 0);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;

const cup = new THREE.Group();
const china = new THREE.MeshPhysicalMaterial({color: 0xe8f3ed, roughness: .15, clearcoat: 1, side: THREE.DoubleSide});
const add = (geo, mat, y = 0) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; cup.add(m); return m; };
const profile = [[0, -1], [.75, -1], [.95, -.7], [1.1, .9], [1.0, .9], [.88, -.6], [0, -.8]].map(p => new THREE.Vector2(...p));
add(new THREE.LatheGeometry(profile, 64), china);
add(new THREE.TorusGeometry(.5, .12, 16, 40), china).position.x = 1.15;
add(new THREE.CircleGeometry(.99, 48), new THREE.MeshStandardMaterial({color: 0x4a2a17, roughness: .1}), .68).rotation.x = -Math.PI / 2;
add(new THREE.CylinderGeometry(1.8, 1.6, .15, 64), china, -1.1);
scene.add(cup);

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let visible = true;
new IntersectionObserver(([e]) => visible = e.isIntersecting).observe(canvas);
renderer.setAnimationLoop(t => {
  if (!visible) return;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  cup.rotation.y = (still ? 0 : t / 2500) + scrollY / 250;
  renderer.render(scene, camera);
});
