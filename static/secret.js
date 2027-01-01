// Theme button, top right. Tap: light or dark. Hold 5 seconds on any screen: the night scene.
(() => {
  const btn = $('#themebtn');
  const light = v => { document.documentElement.classList.toggle('light', v); btn.setAttribute('aria-pressed', v); };
  try { light(localStorage.bbLight === '1'); } catch { light(false); }
  const toggle = () => {
    const v = btn.getAttribute('aria-pressed') !== 'true';
    light(v);
    try { localStorage.bbLight = v ? '1' : '0'; } catch {}
  };

  let timer, warm, downAt = 0, open = false;
  // judged by position, not target, so it still works under a sheet's backdrop or an overlay
  const over = e => {
    const r = btn.getBoundingClientRect(), other = e.target.closest?.('button,input,a');
    return (!other || other === btn) && e.clientX >= r.left - 6 && e.clientX <= r.right + 6 && e.clientY >= r.top - 6 && e.clientY <= r.bottom + 6;
  };
  const cancel = () => { clearTimeout(timer); clearTimeout(warm); downAt = 0; btn.classList.remove('charging'); };
  const press = () => {
    if (open || downAt) return;
    downAt = performance.now();
    warm = setTimeout(() => { btn.classList.add('charging'); import('/static/galaxy.js').catch(() => {}); }, 700);
    timer = setTimeout(() => { cancel(); navigator.vibrate?.(60); reveal(); }, 5000);
  };
  const release = () => {
    const tap = downAt && performance.now() - downAt < 600;
    cancel();
    if (tap) toggle();
  };

  addEventListener('pointerdown', e => { if (e.isPrimary && e.button === 0 && over(e)) press(); }, true);
  addEventListener('pointerup', e => over(e) ? release() : cancel(), true);
  addEventListener('pointermove', e => { if (downAt && !over(e)) cancel(); }, true);
  addEventListener('pointercancel', cancel, true);
  addEventListener('contextmenu', e => { if (over(e)) e.preventDefault(); }, true);
  btn.onkeydown = e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); press(); } };
  btn.onkeyup = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); release(); } };
  btn.onclick = e => { if (!e.detail) toggle(); };  // screen readers
  btn.onblur = cancel;

  async function reveal() {
    open = true;
    const box = document.createElement('dialog');
    box.id = 'galaxy';
    box.ariaLabel = 'Night sky';
    const close = Object.assign(document.createElement('button'), {type: 'button', className: 'round', textContent: '✕', ariaLabel: 'Back to BreakBiters'});
    let scene, fade;
    // the way out stays hidden until you touch the picture
    const peek = () => { box.classList.add('peek'); clearTimeout(fade); fade = setTimeout(() => box.classList.remove('peek'), 2500); };
    box.onclose = () => { scene?.stop(); box.remove(); open = false; };
    close.onclick = () => box.close();
    box.onpointerdown = peek;
    const hint = Object.assign(document.createElement('p'), {textContent: 'Tap, then turn your phone. Or drag.'});
    box.append(close, hint);
    document.body.append(box);
    box.showModal();
    close.blur();
    try {
      const {openGalaxy} = await import('/static/galaxy.js');
      if (!box.isConnected) return;
      scene = openGalaxy();
      box.prepend(scene.canvas);
      scene.start();
    } catch {
      box.close();
      toast('3D is not available on this device');
    }
  }
})();
