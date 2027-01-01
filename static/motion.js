// Touch physics and small iPhone-style behaviours.

// the further past the edge you pull, the less it moves
const rubber = (d, size) => (d * size * .55) / (size + .55 * Math.abs(d));
// where a flick would come to rest: velocity in px/ms, same decay as iOS scrolling
const project = (pos, v, decay = .998) => pos + v * decay / (1 - decay);

// bottom sheet: follow the finger, then use where the flick is heading to close or stay
function dragToClose(sheet, handle, close) {
  let start = null, y = 0, last = 0, at = 0, v = 0;
  handle.onpointerdown = e => { start = last = e.clientY; at = e.timeStamp; y = v = 0; handle.setPointerCapture(e.pointerId); sheet.style.transition = 'none'; };
  handle.onpointermove = e => {
    if (start === null) return;
    v = (e.clientY - last) / Math.max(1, e.timeStamp - at); last = e.clientY; at = e.timeStamp;
    y = e.clientY - start;
    sheet.style.translate = `0 ${y > 0 ? y : rubber(y, sheet.offsetHeight / 4)}px`;
  };
  handle.onpointerup = handle.onpointercancel = e => {
    if (start === null) return;
    start = null; sheet.style.transition = '';
    if (e.timeStamp - at > 100) v = 0;  // finger rested before lifting
    if (e.type === 'pointerup' && y > 10 && project(y, v) > sheet.offsetHeight / 2) close();
    else sheet.style.translate = '';
  };
}

// label above the field
const field = (text, input) => Object.assign(document.createElement('label'), {className: 'field', textContent: text}).appendChild(input).parentNode;

// round button that widens into a search field and filters the menu
function searchBox(grid) {
  const input = Object.assign(document.createElement('input'), {type: 'search', placeholder: 'Search the menu', ariaLabel: 'Search the menu', tabIndex: -1});
  const open = Object.assign(document.createElement('button'), {type: 'button', className: 'round', ariaLabel: 'Search'});
  open.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="M15 15l5 5"/></svg>';
  const box = Object.assign(document.createElement('div'), {className: 'search glass'});
  const filter = () => [...grid.children].forEach(c => c.hidden = !c.dataset.name.includes(input.value.trim().toLowerCase()));
  open.onclick = () => {
    const on = box.classList.toggle('open');
    input.tabIndex = on ? 0 : -1;
    on ? (scrollTo(0, 0), input.focus()) : (input.value = '', filter());
  };
  input.oninput = filter;
  box.append(open, input);
  return box;
}

// the light on glass follows your finger or mouse
if (typeof document !== 'undefined') for (const type of ['pointermove', 'pointerdown']) addEventListener(type, e => {
  const g = e.target.closest?.('.glass');
  if (!g) return;
  const r = g.getBoundingClientRect();
  g.style.setProperty('--mx', e.clientX - r.left + 'px');
  g.style.setProperty('--my', e.clientY - r.top + 'px');
}, {passive: true});

if (typeof module !== 'undefined') module.exports = {rubber, project};
