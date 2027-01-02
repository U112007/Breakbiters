// The email code as a game: tap a glass orb to aim, tap it again to hit it. Jolt moves the orbs.
import {useEffect, useRef, useState} from 'react';
import {calm} from './api';

const R = 34, S = 20;  // orb radius in pixels, pixels per physics metre

async function physics(box, orbs, aimed) {
  const {default: initJolt} = await import('jolt-physics');
  const J = await initJolt();
  const filter = new J.ObjectLayerPairFilterTable(1); filter.EnableCollision(0, 0);
  const broad = new J.BroadPhaseLayerInterfaceTable(1, 1); broad.MapObjectToBroadPhaseLayer(0, new J.BroadPhaseLayer(0));
  const settings = new J.JoltSettings();
  settings.mObjectLayerPairFilter = filter;
  settings.mBroadPhaseLayerInterface = broad;
  settings.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(broad, 1, filter, 1);
  const world = new J.JoltInterface(settings); J.destroy(settings);
  const system = world.GetPhysicsSystem(), bodies = system.GetBodyInterface();
  system.SetGravity(new J.Vec3(0, 0, 0));
  const w = box.clientWidth / S, h = box.clientHeight / S, r = R / S;
  const add = (shape, x, y, type) => {
    const s = new J.BodyCreationSettings(shape, new J.RVec3(x, y, 0), new J.Quat(0, 0, 0, 1), type, 0);
    s.mRestitution = 1; s.mFriction = 0; s.mLinearDamping = 0; s.mAllowSleeping = false;
    if (type === J.EMotionType_Dynamic) s.mAllowedDOFs = J.EAllowedDOFs_Plane2D;
    const body = bodies.CreateBody(s); J.destroy(s);
    bodies.AddBody(body.GetID(), J.EActivation_Activate);
    return body;
  };
  for (const [x, y, hw, hh] of [[w / 2, -1, w, 1], [w / 2, h + 1, w, 1], [-1, h / 2, 1, h], [w + 1, h / 2, 1, h]])
    add(new J.BoxShape(new J.Vec3(hw, hh, 2)), x, y, J.EMotionType_Static);
  const cols = Math.max(3, Math.floor(w / (r * 2.3)));
  const balls = orbs.map((_, i) => {
    const b = add(new J.SphereShape(r), (i % cols + .5) * w / cols, (Math.floor(i / cols) + .5) * h / Math.ceil(10 / cols), J.EMotionType_Dynamic);
    const a = Math.random() * 6.283;
    b.SetLinearVelocity(new J.Vec3(Math.cos(a) * 2.2, Math.sin(a) * 2.2, 0));
    return b;
  });
  let frame, last = performance.now();
  const tick = time => {
    const dt = Math.min(.033, (time - last) / 1000); last = time;
    if (dt > 0) world.Step(dt, 1);
    balls.forEach((b, i) => {
      if (aimed.current === i) b.SetLinearVelocity(new J.Vec3(0, 0, 0));  // an aimed orb holds still
      else {
        const v = b.GetLinearVelocity(), s = Math.hypot(v.GetX(), v.GetY());
        const k = s > .05 ? 1 + (2.2 / s - 1) * .02 : 0;  // drift back to a calm speed
        const a = Math.random() * 6.283;
        b.SetLinearVelocity(k ? new J.Vec3(v.GetX() * k, v.GetY() * k, 0) : new J.Vec3(Math.cos(a), Math.sin(a), 0));
      }
      const p = b.GetPosition();
      if (orbs[i]) orbs[i].style.transform = `translate(${p.GetX() * S - R}px, ${p.GetY() * S - R}px)`;
    });
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => { cancelAnimationFrame(frame); J.destroy(world); };
}

export default function CodePad({onCode, busy}) {
  const box = useRef(null), orbs = useRef([]), aimed = useRef(-1), memory = useRef('');
  const [code, setCode] = useState(''), [aim, setAim] = useState(-1), [broken, setBroken] = useState(-1);
  const [moving, setMoving] = useState(false), [typing, setTyping] = useState(false);

  useEffect(() => {
    if (typing || calm()) return;
    let stop, gone = false;
    physics(box.current, orbs.current, aimed).then(s => { if (gone) s(); else { stop = s; setMoving(true); } })
      .catch(e => console.warn('Orbs will stay still:', e));
    return () => { gone = true; stop?.(); setMoving(false); };
  }, [typing]);

  const clear = () => { memory.current = ''; setCode(''); setAim(aimed.current = -1); };
  const put = async digit => {
    if (busy || memory.current.length >= 6) return;
    memory.current += digit; setCode(memory.current);
    if (memory.current.length === 6 && !(await onCode(memory.current))) setTimeout(clear, 500);
  };
  const hit = i => {
    if (busy || broken === i) return;
    if (aimed.current !== i) { setAim(aimed.current = i); return; }
    setAim(aimed.current = -1); setBroken(i); navigator.vibrate?.(30);
    setTimeout(() => setBroken(-1), 500);
    put(String(i));
  };
  const key = e => { if (/^\d$/.test(e.key)) put(e.key); if (e.key === 'Backspace') clear(); };

  return (
    <div className="pad" onKeyDown={key}>
      <div className="slots" aria-live="polite" aria-label={`${code.length} of 6 digits hit`}>
        {Array.from({length: 6}, (_, i) => <b key={i} className={code[i] ? 'full' : ''}>{code[i] || ''}</b>)}
      </div>
      {typing ? (
        <input className="typed" inputMode="numeric" maxLength={6} autoFocus autoComplete="one-time-code" aria-label="Email code"
          placeholder="6-digit code" onKeyDown={e => e.stopPropagation()}
          onChange={e => { const v = e.target.value.replace(/\D/g, ''); memory.current = ''; setCode(''); if (v.length === 6) put(v); }} />
      ) : <>
        <p className="mute">Tap a number to aim. Tap again to hit. {6 - code.length} hits left.</p>
        <div ref={box} className={`arena ${moving ? 'moving' : ''}`}>
          {Array.from({length: 10}, (_, i) => (
            <button key={i} type="button" ref={n => orbs.current[i] = n} onClick={() => hit(i)}
              className={`orb ${aim === i ? 'aim' : ''} ${broken === i ? 'broken' : ''}`} aria-label={`Number ${i}`}>
              <span>{i}</span>
              {broken === i && Array.from({length: 10}, (_, k) => <i key={k} style={{'--a': `${k * 36}deg`}} />)}
            </button>
          ))}
        </div>
      </>}
      <div className="row">
        <button type="button" className="ghost" onClick={clear}>Start over</button>
        <button type="button" className="ghost" onClick={() => { clear(); setTyping(!typing); }}>{typing ? 'Play it' : 'Type it instead'}</button>
      </div>
    </div>
  );
}
