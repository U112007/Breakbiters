// Secret night scene. Everything is generated here: no photos, no models.
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ImprovedNoise} from 'three/addons/math/ImprovedNoise.js';

const perlin = new ImprovedNoise();
const {smoothstep, lerp} = THREE.MathUtils;
// sharp creases, like eroded rock
function ridged(x, y, z, octaves = 5) {
  let sum = 0, amp = .5, f = 1;
  for (let i = 0; i < octaves; i++, f *= 2.1, amp *= .5) sum += amp * (1 - Math.abs(perlin.noise(x * f, y * f, z * f))) ** 2;
  return sum;
}

const GLSL_NOISE = `
float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*noise(p); p*=2.03; a*=.5; } return s; }`;

function sky(camera) {
  const dir = (x, y) => new THREE.Vector3(x, y, .5).unproject(camera).sub(camera.position).normalize();
  const uniforms = {
    time: {value: 0}, roll: {value: new THREE.Matrix3()},
    band: {value: new THREE.Vector3().crossVectors(dir(-.2, .65), dir(.3, .15)).normalize()},
    core: {value: dir(-.08, .52)}, puff: {value: dir(.82, .2)},
  };
  const material = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: GLSL_NOISE + `
uniform float time; uniform mat3 roll; uniform vec3 band, core, puff; varying vec3 vDir;
float stars(vec3 q, float scale, float rare, float size){
  vec3 p=q*scale, i=floor(p); float h=hash(i); if(h<rare) return 0.;
  vec3 o=.25+.5*vec3(hash(i+1.3),hash(i+2.7),hash(i+4.1));
  float twinkle=.75+.25*sin(time*(1.+4.*hash(i+7.))+h*90.);
  return smoothstep(size,0.,length(fract(p)-o))*(h-rare)/(1.-rare)*twinkle;
}
void main(){
  vec3 d=normalize(vDir), q=roll*d; float y=d.y;
  vec3 c=mix(vec3(1.,.72,.68),vec3(.86,.42,.62),smoothstep(0.,.09,y));
  c=mix(c,vec3(.28,.16,.40),smoothstep(.07,.21,y));
  c=mix(c,vec3(.055,.085,.22),smoothstep(.17,.38,y));
  c=mix(c,vec3(.008,.014,.045),smoothstep(.34,.72,y));

  float high=smoothstep(.1,.34,y);
  float b=dot(q,band)+(fbm(q*3.)-.5)*.16;
  float near=exp(-dot(q-core,q-core)*5.);
  float glow=exp(-b*b/.010), heart=exp(-b*b/.0017);
  float grain=fbm(q*14.), dust=smoothstep(.40,.62,fbm(q*10.+4.))*exp(-pow((b-.012)/.038,2.));
  vec3 milk=vec3(.14,.18,.42)*glow*smoothstep(.2,.8,grain)*1.3+vec3(.82,.8,.95)*heart*smoothstep(.34,.76,grain)*(.25+.95*near)+vec3(.34,.2,.42)*glow*near*grain*.7;
  c=mix(c,c*.45,dust*high*.8); c+=milk*(1.-dust*.92)*high;
  float s=stars(q,190.,.93,.34)*1.5+stars(q,80.,.975,.22)*2.6+stars(q,330.,.9-.25*glow,.4)*(.5+glow)+stars(q,28.,.985,.14)*4.;
  c+=vec3(.85,.9,1.)*s*.9*(1.-dust*.7)*smoothstep(.06,.28,y);

  // long streaks of lit cloud above the horizon
  float n=fbm(vec3(d.x*4.+time*.012,y*24.,d.z*4.));
  float streak=smoothstep(.46,.75,n)*smoothstep(.34,.08,y)*smoothstep(-.02,.04,y);
  c=mix(c,mix(vec3(1.,.66,.62),vec3(.55,.24,.44),smoothstep(.03,.2,y)),streak*.85);

  // the heavy rose cloud on the right
  vec3 r=d-puff; r.y*=2.1;
  float body=fbm(d*13.+vec3(time*.02,0,0));
  float cloud=smoothstep(.0,.2,body-.56+(1.-length(r)/.24)*.44);
  float lit=smoothstep(.35,.75,fbm(d*13.+vec3(time*.02,-.35,0)));
  c=mix(c,mix(vec3(.86,.6,.64),vec3(.17,.05,.12),lit),cloud*smoothstep(.38,.17,length(r)));
  gl_FragColor=vec4(pow(c,vec3(2.2)),1.);
}`,
  });
  return {mesh: new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), material), uniforms};
}

// bumpy normal map and uneven roughness for the rock's PBR material
function rockMaps() {
  const size = 256, normal = new Uint8Array(size * size * 4), rough = new Uint8Array(size * size * 4);
  const h = (x, y) => ridged(x / 24, y / 24, .5, 4);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    const n = new THREE.Vector3((h(x - 1, y) - h(x + 1, y)) * 6, (h(x, y - 1) - h(x, y + 1)) * 6, 1).normalize();
    normal.set([(n.x + 1) * 127.5, (n.y + 1) * 127.5, (n.z + 1) * 127.5, 255], i);
    const r = 150 + 100 * h(x + 90, y + 40);
    rough.set([r, r, r, 255], i);
  }
  return [normal, rough].map(data => {
    const t = new THREE.DataTexture(data, size, size);
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
    t.repeat.set(5, 4);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  });
}

// colour by slope: pale frost where the surface faces up, dark stone where it is steep
function paint(geometry, dark, light, from, to) {
  const n = geometry.attributes.normal, p = geometry.attributes.position, colours = [], c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const t = smoothstep(n.getY(i) + perlin.noise(p.getX(i) * 2.3, p.getY(i) * 2.3, p.getZ(i) * 2.3) * .6, from, to);
    c.set(dark).lerp(new THREE.Color(light), t);
    colours.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
}

const SUMMIT = 3.35;
function peak(material) {
  // height, radius
  const profile = [[SUMMIT, .02], [3.24, .6], [2.75, .7], [2.15, 1.35], [1.2, 1.45], [.2, 2.25], [-1.2, 2.45], [-2.6, 3.6], [-6, 5.5]];
  const geometry = new THREE.CylinderGeometry(1, 1, 1, 190, 200, true);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = (.5 - p.getY(i)) * (profile.length - 1), k = Math.min(profile.length - 2, Math.floor(t));
    let y = lerp(profile[k][0], profile[k + 1][0], t - k), r = lerp(profile[k][1], profile[k + 1][1], t - k);
    const a = Math.atan2(p.getZ(i), p.getX(i)), x = Math.cos(a), z = Math.sin(a);
    const calm = smoothstep(SUMMIT - y, 0, .7);
    r *= 1 + calm * ((ridged(x * 1.5, y * .65, z * 1.5) - .55) * 1.25 + perlin.noise(x * 7, y * 3.5, z * 7) * .09);
    y += calm * (ridged(x * 2.6 + 9, y * 1.7, z * 2.6, 4) - .55) * .55;
    // a second, lower crag on the right shoulder
    r *= 1 + Math.max(0, x) ** 4 * Math.exp(-((y - 2.5) ** 2) * 3) * .75;
    p.setXYZ(i, x * r + (SUMMIT - y) * .05, y + Math.max(0, x) * calm * .25, z * r * .8);
  }
  geometry.computeVertexNormals();
  paint(geometry, 0x10121c, 0x59607f, .2, .85);
  return new THREE.Mesh(geometry, material);
}

function boulders(material) {
  const group = new THREE.Group();
  for (const [x, y, z, s] of [[-3.4, -3.6, 2.2, 1.7], [3.3, -3.3, 1.4, 1.9], [-.8, -4.4, 4, 1.8], [1.9, -4.2, 3.4, 1.3], [-2.2, -2.3, .4, 1], [2.3, -1.9, .2, .9]]) {
    const geometry = new THREE.IcosahedronGeometry(s, 24), p = geometry.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      v.multiplyScalar(.6 + ridged(v.x * 1.1 + x, v.y * 1.1, v.z * 1.1 + z, 4) * .8);
      p.setXYZ(i, v.x, v.y * .75, v.z);
    }
    geometry.computeVertexNormals();
    paint(geometry, 0x08080f, 0x24263c, .3, .95);
    const rock = new THREE.Mesh(geometry, material);
    rock.position.set(x, y, z);
    group.add(rock);
  }
  return group;
}

// snow ranges: low valley in the middle, higher walls at both sides
function ranges() {
  const geometry = new THREE.PlaneGeometry(150, 75, 300, 150).rotateX(-Math.PI / 2).translate(0, 0, -52);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const wall = .34 + .66 * smoothstep(Math.abs(x), 3, 17);
    p.setY(i, -9 + Math.max(0, ridged(x * .075, z * .075, 3.1, 6) - .28) * 27 * wall * (x > 0 ? 1.12 : .96) * smoothstep(-z, 14, 30));
  }
  geometry.computeVertexNormals();
  paint(geometry, 0x17152c, 0xd5c4ee, .35, .9);
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({vertexColors: true, roughness: .9, flatShading: true}));
}

function mist(time, x, y, z, w, h, colour, opacity, seed) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {time, colour: {value: new THREE.Color(colour)}, opacity: {value: opacity}, seed: {value: seed}},
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: GLSL_NOISE + `
uniform float time, opacity, seed; uniform vec3 colour; varying vec2 vUv;
void main(){
  float n=fbm(vec3(vUv.x*5.+time*.06+seed, vUv.y*3., time*.03));
  vec2 e=(vUv-.5)*2.;
  float a=smoothstep(.28,.72,n)*smoothstep(1.,.2,abs(e.y))*smoothstep(1.,.55,abs(e.x));
  gl_FragColor=vec4(colour,a*opacity);
  #include <colorspace_fragment>
}`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  m.position.set(x, y, z);
  return m;
}

// a hiker seen from behind, looking up
function hiker() {
  const skin = new THREE.MeshStandardMaterial({color: 0x07070d, roughness: .8});
  const group = new THREE.Group();
  const limb = (a, b, r) => {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), d = to.clone().sub(from);
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, d.length(), 4, 12), skin);
    m.position.copy(from).addScaledVector(d, .5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    group.add(m);
  };
  limb([-.17, 0, 0], [-.07, .55, 0], .06);
  limb([.15, 0, 0], [.06, .55, 0], .06);
  limb([0, .6, 0], [0, .93, 0], .13);
  limb([-.15, .93, 0], [-.23, .56, .02], .045);
  limb([.15, .93, 0], [.23, .57, .02], .045);
  limb([0, .7, .12], [0, .9, .12], .09);  // backpack
  const head = new THREE.Mesh(new THREE.SphereGeometry(.11, 24, 16), skin);
  head.position.set(.01, 1.17, -.01);
  group.add(head);
  group.position.set(0, SUMMIT - .02, 0);
  group.scale.setScalar(1.05);
  return group;
}

export function openGalaxy() {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'A hiker on a rock peak under a turning Milky Way');
  // throws when WebGL is missing; the caller shows the message
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'});
  renderer.toneMapping = THREE.NeutralToneMapping;
  const ratio = Math.min(devicePixelRatio, 1.75);
  renderer.setPixelRatio(ratio);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x6d4a7e, .0135);
  const camera = new THREE.PerspectiveCamera(60, .46, .1, 1000);
  const eye = new THREE.Vector3(0, 2, 14), aim = new THREE.Vector3(0, 4.4, 0);
  camera.position.copy(eye);
  camera.lookAt(aim);
  camera.updateMatrixWorld();

  const heavens = sky(camera);
  const [normalMap, roughnessMap] = rockMaps();
  const stone = new THREE.MeshStandardMaterial({vertexColors: true, normalMap, roughnessMap, normalScale: new THREE.Vector2(1.3, 1.3), metalness: .08, flatShading: true});
  const time = heavens.uniforms.time;
  scene.add(heavens.mesh, peak(stone), boulders(stone), ranges(), hiker(),
    mist(time, 0, -2.6, -24, 90, 9, 0xd79ac2, .85, 1),
    mist(time, -9, -1.8, -9, 18, 5.5, 0x9a86b8, .8, 4),
    mist(time, 9, -2.2, -8, 17, 5, 0x6f668f, .75, 7),
    mist(time, -2.6, -2, 2.6, 9, 3.6, 0x4a4c6c, .7, 11),
    mist(time, 1.5, -3.6, 5.5, 14, 5, 0x0c0d17, .97, 15));

  const light = (colour, strength, x, y, z) => {
    const l = new THREE.DirectionalLight(colour, strength);
    l.position.set(x, y, z);
    scene.add(l);
  };
  scene.add(new THREE.HemisphereLight(0x5566a0, 0x1c121f, .6));
  light(0xff9ac0, 2.2, -7, 3, -9);  // pink horizon from behind
  light(0xc77ad8, 1.1, 9, 4, -6);
  light(0x8fa4d8, 1.15, -4, 9, 8);  // starlight

  const meteor = new THREE.Mesh(new THREE.PlaneGeometry(9, .09),
    new THREE.MeshBasicMaterial({color: 0xdfe8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false}));
  meteor.rotation.z = -.5;
  scene.add(meteor);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .55, .5, .72);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const size = () => {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    camera.aspect = w / h;
    // wide screens zoom in so the peak stays large
    camera.fov = w / h > .75 ? 48 : 60;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio);
    composer.setSize(w, h);
  };

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const axis = new THREE.Vector3(0, .55, -.84).normalize(), turn = new THREE.Matrix4();
  const frame = ms => {
    const t = still ? 0 : ms / 1000;
    time.value = t;
    heavens.uniforms.roll.value.setFromMatrix4(turn.makeRotationAxis(axis, t * .016));
    camera.position.set(eye.x + Math.sin(t * .13) * .9, eye.y + Math.sin(t * .21) * .18, eye.z + Math.cos(t * .17) * .5);
    camera.lookAt(aim);
    const m = (t % 7) / 1.1;  // one shooting star every seven seconds
    meteor.visible = !still && m < 1;
    meteor.position.set(-42 + m * 34, 50 - m * 18, -110);
    meteor.material.opacity = Math.sin(Math.PI * Math.min(m, 1));
    composer.render();
  };

  return {
    canvas,
    start() {
      size();
      addEventListener('resize', size);
      renderer.setAnimationLoop(frame);
    },
    stop() {
      removeEventListener('resize', size);
      renderer.setAnimationLoop(null);
      scene.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
      normalMap.dispose();
      roughnessMap.dispose();
      bloom.dispose();
      composer.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
