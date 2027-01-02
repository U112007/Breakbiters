// Small touch effects shared by the screens.
import {useId, useRef, useState} from 'react';
import {AnimatePresence, motion, useDragControls} from 'motion/react';

// specular tracking: a highlight follows the finger across glass
export const shine = e => {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
};
export const Glass = ({className = '', ...p}) => <section className={`glass ${className}`} onPointerMove={shine} {...p} />;

// liquid glass pill
export function Pills({label, choices, value, onChange}) {
  const id = useId();
  return (
    <div className="pills" role="group" aria-label={label}>
      {choices.map(([v, text]) => (
        <button type="button" key={v} className="plain" aria-pressed={v === value} onClick={() => onChange(v)}>
          {v === value && <motion.i layoutId={id} className="pill" transition={{type: 'spring', stiffness: 450, damping: 30}} />}
          <span>{text}</span>
        </button>
      ))}
    </div>
  );
}

// toggle squash
export const Toggle = ({on, onChange, children}) => (
  <button type="button" role="switch" aria-checked={on} className="plain toggle" onClick={() => onChange(!on)}>
    <span className={`track ${on ? 'on' : ''}`}><motion.i layout animate={{scaleX: [1, 1.45, 1]}} key={String(on)} /></span>
    {children}
  </button>
);

// hold to confirm
export function Hold({disabled, onDone, children}) {
  const [on, setOn] = useState(false), timer = useRef(null);
  const start = () => { if (disabled || timer.current) return; setOn(true); timer.current = setTimeout(() => { timer.current = null; setOn(false); navigator.vibrate?.(40); onDone(); }, 1500); };
  const stop = () => { clearTimeout(timer.current); timer.current = null; setOn(false); };
  return (
    <button type="button" className={`hold ${on ? 'on' : ''}`} disabled={disabled}
      onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onBlur={stop}
      onContextMenu={e => e.preventDefault()}
      onKeyDown={e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } }} onKeyUp={stop}>
      <i /><span>{on ? 'Keep holding' : children}</span>
    </button>
  );
}

// bottom sheet: rubber banding when pulled up, momentum projection decides whether a flick closes it
export function Sheet({open, onClose, label, children}) {
  const drag = useDragControls();
  return (
    <AnimatePresence>
      {open && <>
        <motion.div className="veil" initial={{opacity: 0}} animate={{opacity: 1}} exit={{opacity: 0}} onClick={onClose} />
        <motion.div className="sheet glass" role="dialog" aria-modal="true" aria-label={label}
          initial={{y: '100%'}} animate={{y: 0}} exit={{y: '100%'}} transition={{type: 'spring', damping: 30, stiffness: 300}}
          drag="y" dragListener={false} dragControls={drag} dragConstraints={{top: 0, bottom: 0}} dragElastic={{top: .12, bottom: .8}}
          onDragEnd={(_, i) => { if (i.offset.y + i.velocity.y * .25 > 160) onClose(); }}
          onKeyDown={e => e.key === 'Escape' && onClose()}>
          <div className="grab" onPointerDown={e => drag.start(e)} />
          {children}
          <button type="button" autoFocus onClick={onClose}>Done</button>
        </motion.div>
      </>}
    </AnimatePresence>
  );
}
