// Three skies, all drawn by code: 'nebula' (login), 'warp' (travel), 'deep' (code and shop).
import {useEffect, useRef} from 'react';
import FastNoiseLite from 'fastnoise-lite';
import {calm} from './api';

function noise(seed, frequency, octaves = 5) {
  const n = new FastNoiseLite(seed);
  n.SetNoiseType(FastNoiseLite.NoiseType.OpenSimplex2);
  n.SetFractalType(FastNoiseLite.FractalType.FBm);
  n.SetFractalOctaves(octaves);
  n.SetFrequency(frequency);
  return n;
}

// painted once into a small canvas, then stretched: cheap even on old phones
function paint(deep) {
  const c = document.createElement('canvas');
  const w = c.width = 360, h = c.height = 640;
  const g = c.getContext('2d'), img = g.createImageData(w, h);
  const cloud = noise(7, .0045, 4), warpX = noise(11, .008), warpY = noise(23, .008), dust = noise(41, .01);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x + warpX.GetNoise(x, y) * 50, dy = y + warpY.GetNoise(x, y) * 50;
    const a = Math.max(0, cloud.GetNoise(dx, dy) + .35), d = Math.max(0, dust.GetNoise(dx, dy));
    let r, gr, b;
    if (deep) {  // almost black, with thin teal wisps toward the top right
      const streak = Math.max(0, 1 - Math.abs(dust.GetNoise(dx * 2.6 + dy * 1.4, (dy - dx) * .5)) * 5);
      const fade = Math.max(0, (x / w) * (1 - y / h)) * a;
      r = 1; gr = 3 + streak * fade * 90; b = 6 + streak * fade * 105;
    } else {  // blue to purple to magenta, bright core, dark dust
      const mix = Math.min(1, x / w * .7 + y / h * .4);
      const core = Math.max(0, 1 - Math.hypot(x - w * .68, y - h * .36) / 220) * a;
      const shade = 1 - Math.min(.8, d * d * 2.4);
      r = (8 + a * a * (25 + mix * 120) + core * 150) * shade;
      gr = (6 + a * a * 40 + core * 170) * shade;
      b = (30 + a * a * 140 + core * 160) * shade;
    }
    img.data.set([r, gr, b, 255], (y * w + x) * 4);
  }
  g.putImageData(img, 0, 0);
  return c;
}

export default function Cosmos({mode}) {
  const ref = useRef(null), now = useRef(mode);
  now.current = mode;
  useEffect(() => {
    const c = ref.current, g = c.getContext('2d'), still = calm();
    const skies = {nebula: paint(false), deep: paint(true)};
    let w, h, frame, tx = 0, ty = 0, x = 0, y = 0, power = 0, blend = now.current === 'nebula' ? 0 : 1, t = 0;
    const star = () => ({a: Math.random() * 6.283, d: Math.random(), s: Math.random()});
    const stars = Array.from({length: 420}, star);
    const size = () => {
      const p = Math.min(devicePixelRatio, 2);
      w = innerWidth; h = innerHeight; c.width = w * p; c.height = h * p; g.setTransform(p, 0, 0, p, 0, 0);
      if (still) requestAnimationFrame(draw);
    };
    const pointer = e => { tx = e.clientX / w - .5; ty = e.clientY / h - .5; };
    const tilt = e => { if (e.gamma !== null) { tx = Math.max(-.5, Math.min(.5, e.gamma / 60)); ty = Math.max(-.5, Math.min(.5, (e.beta - 45) / 60)); } };
    const sky = (img, alpha) => {
      g.globalAlpha = alpha;
      const s = Math.max(w / img.width, h / img.height) * (1.16 + Math.sin(t * .0015) * .04);
      g.drawImage(img, (w - img.width * s) / 2 - x * 30, (h - img.height * s) / 2 - y * 30, img.width * s, img.height * s);
      g.globalAlpha = 1;
    };
    const draw = () => {
      t++;
      const warp = now.current === 'warp' && !still;
      power += ((warp ? 1 : 0) - power) * .045;
      blend += ((now.current === 'nebula' ? 0 : 1) - blend) * .04;
      x += (tx - x) * .05; y += (ty - y) * .05;
      sky(skies.nebula, 1); sky(skies.deep, still ? (now.current === 'nebula' ? 0 : 1) : blend);
      const cx = w / 2 - x * 60, cy = h * .46 - y * 60, far = Math.hypot(w, h) * .65;
      if (power > .02) {
        g.fillStyle = `rgba(1,6,16,${power * .75})`; g.fillRect(0, 0, w, h);
        const glow = g.createRadialGradient(cx, cy, 0, cx, cy, far * .6);
        glow.addColorStop(0, `rgba(190,245,255,${power})`); glow.addColorStop(.12, `rgba(60,170,220,${power * .5})`);
        glow.addColorStop(1, 'transparent');
        g.fillStyle = glow; g.fillRect(0, 0, w, h);
      }
      g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      for (const s of stars) {
        if (!still) s.d += (.0004 + power * .022) * (.2 + s.d);
        if (s.d > 1) Object.assign(s, star(), {d: Math.random() * .1});
        const r = s.d * far, len = 1 + power * r * .6, cos = Math.cos(s.a), sin = Math.sin(s.a);
        g.strokeStyle = power > .3 && s.s > .88 ? `rgba(255,190,140,${s.d})` : `rgba(${140 + s.s * 100},${220},255,${.25 + s.d * .7})`;
        g.lineWidth = .5 + s.d * (1.2 + s.s * power * 3);
        g.beginPath(); g.moveTo(cx + cos * r, cy + sin * r); g.lineTo(cx + cos * (r + len), cy + sin * (r + len)); g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
      if (!still) frame = requestAnimationFrame(draw);
    };
    size(); draw();
    addEventListener('resize', size); addEventListener('pointermove', pointer); addEventListener('deviceorientation', tilt);
    return () => { cancelAnimationFrame(frame); removeEventListener('resize', size); removeEventListener('pointermove', pointer); removeEventListener('deviceorientation', tilt); };
  }, []);
  useEffect(() => { if (calm()) dispatchEvent(new Event('resize')); }, [mode]);
  return <canvas ref={ref} className="cosmos" aria-hidden="true" />;
}
