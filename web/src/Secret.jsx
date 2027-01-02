// Hidden night scene: hold the Theme button for 5 seconds. The scene itself is in galaxy.js.
import {useEffect, useRef, useState} from 'react';
import {openGalaxy} from './galaxy';

export default function Secret({onClose}) {
  const ref = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let scene;
    try { scene = openGalaxy(); } catch { setFailed(true); return; }
    ref.current.prepend(scene.canvas);
    scene.start();
    return () => { scene.stop(); scene.canvas.remove(); };
  }, []);
  return (
    <div className="secret" ref={ref} role="dialog" aria-modal="true" aria-label="Night sky" onKeyDown={e => e.key === 'Escape' && onClose()}>
      <p>{failed ? '3D is not available on this device.' : 'Tap, then turn your phone. Or drag.'}</p>
      <button type="button" autoFocus onClick={onClose}>Back to BreakBiters</button>
    </div>
  );
}
