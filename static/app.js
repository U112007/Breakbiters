const $ = s => document.querySelector(s), main = $('#main');
let me, menu, cart = {}, extras = {}, timer, lastOrders = '';

// build elements with text only, so user data can never run as HTML
function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.flat().filter(k => k !== null && k !== false && k !== undefined));
  return n;
}
function toast(t) { const n = $('#toast'); n.textContent = t; n.classList.add('show'); clearTimeout(n.t); n.t = setTimeout(() => n.classList.remove('show'), 3000); }

async function api(url, data) {
  const r = await fetch('/api/' + url, data ? {method: 'POST', headers: {'Content-Type': 'application/json', 'X-BB': '1'}, body: JSON.stringify(data)} : {});
  const j = await r.json().catch(() => ({error: 'Server error'}));
  if (!r.ok) throw Object.assign(new Error(j.error), {status: r.status});
  return j;
}
const button = (text, onclick, cls = '') => el('button', {type: 'button', textContent: text, onclick, className: cls});

// optimistic update: change the screen first, undo it if the server says no
async function optimistic(change, undo, request) {
  change();
  try { await request(); } catch (e) { undo(); toast(e.message); }
}

const seen = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('in')));
const reveal = n => { n.classList.add('reveal'); seen.observe(n); return n; };
addEventListener('scroll', () => document.querySelectorAll('[data-speed]').forEach(n =>
  n.style.transform = `translateY(${scrollY * n.dataset.speed}px) rotate(${scrollY / 90}deg)`), {passive: true});

function skeleton() {
  $('#loader').hidden = false;
  main.replaceChildren(el('div', {className: 'grid'}, el('div', {className: 'gap'}), [1, 2, 3].map(() => el('div', {className: 'skel'}))));
}

function authScreen(signup = false) {
  $('.hero').hidden = false;
  const email = el('input', {type: 'email', placeholder: 'you@iiitm.ac.in', required: true, autocomplete: 'email'});
  const pw = el('input', {type: 'password', placeholder: 'Password (8+ characters)', required: true, autocomplete: signup ? 'new-password' : 'current-password'});
  const agree = el('input', {type: 'checkbox', required: true});
  const link = (p, t) => el('a', {href: '/legal/' + p, target: '_blank', textContent: t});
  const form = el('form', {className: 'card form wide'},
    el('h2', {textContent: signup ? 'Create account' : 'Log in'}), field('College email', email), field('Password', pw),
    signup && el('label', {}, agree, ' I agree to the ', link('terms', 'Terms and Conditions'), ', ', link('privacy', 'Privacy Policy'), ' and ', link('refund', 'Refund Policy'), '.'),
    el('div', {}, el('button', {textContent: 'Send code to email'})),
    button(signup ? 'I have an account' : 'Create account', () => authScreen(!signup), 'ghost'));
  form.onsubmit = async e => {
    e.preventDefault();
    try { await api(signup ? 'signup' : 'login', {email: email.value, password: pw.value, agree: agree.checked}); codeScreen(); }
    catch (err) { toast(err.message); }
  };
  main.replaceChildren(form);
}

function codeScreen() {
  const code = el('input', {inputMode: 'numeric', maxLength: 6, required: true, autocomplete: 'one-time-code'});
  const form = el('form', {className: 'card form'}, el('h2', {textContent: 'Check your email'}), field('6-digit code', code),
    el('button', {textContent: 'Verify'}), button('Back', () => authScreen(), 'ghost'));
  form.onsubmit = async e => {
    e.preventDefault();
    try { await api('verify', {code: code.value}); start(); } catch (err) { toast(err.message); }
  };
  main.replaceChildren(form);
  code.focus();
}

// ---------- customer ----------
function celebrate(line) {
  const label = 'Two coffee cups saying cheers on a leafy pond, with a sandwich and Maggi';
  // flat picture is the backup if 3D cannot load
  const art = window.cheers3d ? el('canvas', {ariaLabel: label, role: 'img'}) : el('img', {src: '/static/party.svg', alt: label});
  const box = el('div', {id: 'party', role: 'dialog'}, art, el('h2', {textContent: 'Congratulations! Cheers!'}), el('p', {textContent: line}));
  let stop;
  box.append(button('Track my order', () => { if (stop) stop(); box.remove(); }));
  document.body.append(box);
  if (window.cheers3d) try { stop = window.cheers3d(art); } catch { art.replaceWith(el('img', {src: '/static/party.svg', alt: label})); }
}

// Hold: the page fades away, only the button stays, then it breaks into pieces.
function holdButton(text, done) {
  let timer, veil, copy, busy = false;
  const b = button(text, null, 'hold');
  const clean = () => { veil?.remove(); copy?.remove(); veil = copy = null; b.style.visibility = ''; };
  const stop = () => { if (busy) return; clearTimeout(timer); timer = null; clean(); };
  const go = () => {
    if (timer || busy) return;
    const r = b.getBoundingClientRect();
    veil = el('div', {id: 'veil'});
    copy = el('div', {className: 'holdcopy'}, el('i'), el('span', {textContent: 'Keep holding'}));
    Object.assign(copy.style, {left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px'});
    document.body.append(veil, copy);
    timer = setTimeout(shatter, 1500);
  };
  const shatter = () => {
    busy = true; timer = null;
    const finish = async () => { await done(); clean(); busy = false; };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return finish();
    navigator.vibrate?.(40);
    const r = copy.getBoundingClientRect(), cols = 12, rows = 4;
    b.style.visibility = 'hidden';
    copy.remove();
    const flights = [];
    for (let x = 0; x < cols; x++) for (let y = 0; y < rows; y++) {
      const bit = el('b', {className: 'shard'});
      Object.assign(bit.style, {left: r.left + x * r.width / cols + 'px', top: r.top + y * r.height / rows + 'px',
        width: r.width / cols + 1 + 'px', height: r.height / rows + 1 + 'px'});
      document.body.append(bit);
      const dx = (x - cols / 2) * 24 + (Math.random() - .5) * 90, dy = (y - rows / 2) * 40 - 60 - Math.random() * 90;
      const fly = bit.animate([{transform: 'none', opacity: 1},
        {transform: `translate(${dx}px,${dy}px) rotate(${dx}deg)`, opacity: 1, offset: .45},
        {transform: `translate(${dx * 1.5}px,${dy + 320}px) rotate(${dx * 3}deg) scale(.3)`, opacity: 0}],
        {duration: 900 + Math.random() * 300, easing: 'cubic-bezier(.2,.6,.5,1)', fill: 'forwards'});
      flights.push(fly.finished.then(() => bit.remove()));
    }
    Promise.all(flights).then(finish);
  };
  b.onpointerdown = e => { b.setPointerCapture?.(e.pointerId); go(); };
  b.onpointerup = b.onpointercancel = b.onblur = stop;
  b.oncontextmenu = e => e.preventDefault();
  b.onkeydown = e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); go(); } };
  b.onkeyup = stop;
  return b;
}

// options with one pill that glides to the tapped choice
function pills(label, choices, value, onchange = () => {}) {
  const pill = el('i', {className: 'pill', ariaHidden: true});
  const box = el('div', {className: 'pills', role: 'group', ariaLabel: label}, pill);
  const buttons = choices.map(([v, text]) => button(text, () => { box.value = v; move(); onchange(); }, 'plain'));
  const move = () => buttons.forEach((b, i) => {
    const on = choices[i][0] === box.value;
    b.setAttribute('aria-pressed', on);
    if (on) Object.assign(pill.style, {width: b.offsetWidth + 'px', height: b.offsetHeight + 'px',
      transform: `translate(${b.offsetLeft}px,${b.offsetTop}px)`});
  });
  box.append(...buttons);
  box.value = value;
  new ResizeObserver(move).observe(box);
  return box;
}

const HEART = 'M12 21C5 16 2 12.5 2 8.5 2 5.5 4.3 3 7.3 3c2 0 3.7 1.1 4.7 2.8C13 4.100 14.700 3 16.700 3 19.700 3 22 5.500 22 8.500c0 4-3 7.500-10 12.500z';
function heart(m, likes, changed) {
  const b = button('', null, 'plain heart'), n = el('span');
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><clipPath id="h-${m.id}"><path d="${HEART}"/></clipPath>
    <g clip-path="url(#h-${m.id})"><g class="liquid"><path class="wave" d="M-24 4q6-3 12 0t12 0 12 0 12 0V30H-24z"/></g></g><path class="edge" d="${HEART}"/></svg>`;
  b.append(n);
  const set = on => {
    likes.mine = likes.mine.filter(i => i !== m.id).concat(on ? m.id : []);
    b.setAttribute('aria-pressed', on);
    b.ariaLabel = `Like ${m.name}`;
    n.textContent = likes.counts[m.id] || 0;
  };
  const flip = on => { likes.counts[m.id] = (likes.counts[m.id] || 0) + (on ? 1 : -1); set(on); changed(); };
  b.onclick = () => {
    const on = !likes.mine.includes(m.id);
    optimistic(() => flip(on), () => flip(!on), () => api('likes', {item: m.id, on}));
  };
  set(likes.mine.includes(m.id));
  return b;
}

// the food picture flies from the card to the top of the sheet, and back
function move(from, to, change) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return change();
  from.style.viewTransitionName = 'food';
  document.startViewTransition(() => { from.style.viewTransitionName = ''; to.style.viewTransitionName = 'food'; change(); })
    .finished.finally(() => to.style.viewTransitionName = '');
}

function openItem(m, thumb, changed) {
  const picked = extras[m.id] ||= new Set();
  const big = el('img', {src: m.img, alt: m.name}), price = el('h3');
  const draw = () => price.textContent = '₹' + unit(m);
  const chips = m.extras.map(x => {
    const c = button(`${x.name}${x.price ? ' +₹' + x.price : ' free'}`, () => {
      picked.has(x.id) ? picked.delete(x.id) : picked.add(x.id);
      c.setAttribute('aria-pressed', picked.has(x.id)); draw(); changed();
    }, 'plain chip');
    c.setAttribute('aria-pressed', picked.has(x.id));
    return c;
  });
  const sheet = el('dialog', {className: 'sheet', ariaLabel: m.name});
  const close = () => move(big, thumb, () => { sheet.close(); sheet.remove(); });
  const grab = el('div', {className: 'grab'}, el('i'), big);
  big.draggable = false;
  sheet.append(grab, el('div', {className: 'row'}, el('h2', {textContent: m.name}), price),
    chips.length ? el('div', {}, el('p', {textContent: 'Add extras and sauces'}), el('div', {className: 'chips'}, chips))
      : el('p', {className: 'mute', textContent: `Ready in about ${m.prep} min.`}),
    button('Done', close));
  sheet.oncancel = e => { e.preventDefault(); close(); };
  dragToClose(sheet, grab, close);
  draw();
  move(thumb, big, () => { document.body.append(sheet); sheet.showModal(); });
}

const chosen = m => m.extras.filter(x => extras[m.id]?.has(x.id));
const unit = m => m.price + chosen(m).reduce((s, x) => s + x.price, 0);

function menuScreen(likes) {
  const total = () => menu.reduce((s, m) => s + unit(m) * (cart[m.id] || 0), 0);
  const sum = el('h2');
  const mins = pills('I will reach in', [2, 5, 10, 15, 20, 30, 45, 60].map(v => [v, `${v} min`]), 10);
  const pay = pills('Payment', [['counter', 'Pay at the counter'], ...(me.upi ? [['upi', 'Pay by UPI']] : [])], 'counter', () => update());
  const ref = el('input', {placeholder: '12-digit UPI reference number', inputMode: 'numeric', maxLength: 12});
  const upi = el('a', {textContent: 'Open UPI app'});
  const upiBox = el('div', {hidden: true}, el('p', {textContent: `Pay to ${me.upi}, then type the reference number.`}), upi, ref);
  const free = el('input', {type: 'checkbox', className: 'switch', role: 'switch'});
  const due = () => total() - (free.checked && total() ? Math.min(...menu.filter(m => cart[m.id]).map(m => m.price)) : 0);
  const tally = el('b'), bar = el('div', {className: 'cartbar glass', hidden: true}, tally,
    button('Checkout', () => $('#checkout').scrollIntoView({behavior: 'smooth'})));
  const update = () => {
    const items = Object.values(cart).reduce((a, b) => a + b, 0);
    bar.hidden = !items;
    tally.textContent = `${items} item${items === 1 ? '' : 's'} · ₹${due()}`;
    sum.textContent = `To pay: ₹${due()}`;
    upiBox.hidden = pay.value !== 'upi';
    upi.href = `upi://pay?pa=${me.upi}&pn=BreakBiters&am=${due()}&cu=INR`;
  };
  free.onchange = update;
  const grid = el('div', {className: 'grid menu'});
  // most liked first; only reorders when the screen is opened, so cards don't jump under your finger
  const count = m => likes.counts[m.id] || 0;
  const badge = el('span', {className: 'badge', textContent: 'Most recommended'});
  const nodes = {};
  const rank = () => {
    const top = [...menu].sort((a, b) => count(b) - count(a))[0];
    count(top) ? nodes[top.id].prepend(badge) : badge.remove();
  };
  [...menu].sort((a, b) => count(b) - count(a)).forEach(m => {
    const n = el('b', {textContent: cart[m.id] || 0}), price = el('h3'), added = el('p', {className: 'mute'});
    const step = d => { cart[m.id] = Math.max(0, Math.min(8, (cart[m.id] || 0) + d)); n.textContent = cart[m.id]; update(); };
    const changed = () => { price.textContent = '₹' + unit(m); added.textContent = chosen(m).map(x => x.name).join(', '); update(); };
    const img = el('img', {src: m.img, alt: m.name, loading: 'lazy'});
    const open = button('', () => openItem(m, img, changed), 'plain photo');
    open.ariaLabel = `Open ${m.name}`;
    open.append(img);
    price.textContent = '₹' + unit(m);
    added.textContent = chosen(m).map(x => x.name).join(', ');
    nodes[m.id] = reveal(el('article', {className: 'card glass'}, open,
      el('div', {className: 'row'}, el('h3', {textContent: m.name}), price), added,
      el('div', {className: 'row'}, el('span', {className: 'mute', textContent: `${m.prep} min`}), heart(m, likes, rank),
        el('span', {className: 'stepper'}, Object.assign(button('−', () => step(-1), 'round'), {ariaLabel: 'One less ' + m.name}), n,
          Object.assign(button('+', () => step(1), 'round'), {ariaLabel: 'One more ' + m.name})))));
    nodes[m.id].dataset.name = m.name.toLowerCase();
    grid.append(nodes[m.id]);
  });
  rank();
  const order = holdButton('Hold to order', async () => {
    try {
      const r = await api('orders', {cart, extras: Object.fromEntries(Object.entries(extras).map(([k, v]) => [k, [...v]])), mins: mins.value, pay: pay.value, ref: ref.value, free: free.checked});
      cart = {}; extras = {};
      await start();
      celebrate(r.status === 'Payment check' ? 'Waiting for payment approval.' : 'Your order is placed.');
    }
    catch (e) { toast(e.message); }
  });
  main.replaceChildren(searchBox(grid), grid, bar,
    reveal(el('div', {id: 'checkout', className: 'card form'}, el('h2', {textContent: 'Checkout'}), el('p', {textContent: 'I will reach in'}), mins, el('p', {textContent: 'Payment'}), pay, upiBox,
      el('p', {className: 'mute', textContent: `Tokens: ${me.tokens} of 5`}),
      me.tokens >= 5 && el('label', {}, free, ' Use 5 tokens: cheapest item free'), sum, order)));
  update();
}

function odometer(box, value) {
  const s = String(value).padStart(3, '0');
  if (!box.children.length) box.append(...[...s].map(() => el('i', {}, [...'0123456789'].map(d => el('b', {textContent: d})))));
  [...box.children].forEach((c, i) => c.style.transform = `translateY(-${s[i]}em)`);
}

async function trackScreen(o, skew) {
  const odo = el('div', {className: 'odo'}), left = el('p'), state = el('h2');
  const cancel = button('Cancel order', () => optimistic(
    () => { state.textContent = 'Cancelled'; cancel.hidden = true; },
    () => { state.textContent = o.status; cancel.hidden = false; },
    async () => { await api('orders/' + o.id, {status: 'Cancelled'}); start(); }));
  main.replaceChildren(el('div', {className: 'card form deal'}, state,
    o.items.map(i => el('p', {textContent: `${i.qty} × ${i.name}`})), el('p', {textContent: `₹${o.total} (${o.pay})`}),
    el('div', {className: 'row'}, odo, el('b', {textContent: '% of wait'})), left, cancel));
  const tick = () => {
    const now = Date.now() / 1000 + skew;
    const pct = o.status === 'Ready' ? 100 : Math.min(99, Math.max(0, Math.round((now - o.created) / (o.eta - o.created) * 100)));
    state.textContent = `Order #${o.id}: ${o.status}`;
    cancel.hidden = !['Waiting', 'Payment check'].includes(o.status);
    left.textContent = o.status === 'Ready' ? 'Ready. Collect it now.' : `About ${Math.max(0, Math.ceil((o.eta - now) / 60))} min left`;
    odometer(odo, pct);
    $('#fill').style.height = pct + 'vh';
  };
  tick();
  let n = 0;
  timer = setInterval(async () => {
    tick();
    if (++n % 4) return;
    const r = await api('orders').catch(() => null);
    if (!r) return;
    if (!r.orders.length) { if (o.status === 'Payment check') toast('Order closed: payment not approved'); return start(); }
    if (o.status === 'Payment check' && r.orders[0].status !== 'Payment check') celebrate('Payment approved. Your order is in.');
    if (o.status !== r.orders[0].status) toast(`Order #${o.id}: ${r.orders[0].status}`);
    o = r.orders[0];
  }, 1000);
}

// ---------- admin and modifier ----------
function paymentsWidget(p) {
  const box = el('input', {type: 'checkbox', className: 'switch', role: 'switch', checked: p.approval});
  box.onchange = () => {
    const on = box.checked;
    optimistic(() => {}, () => box.checked = !on, () => api('payments', {approval: on}));
  };
  const toggle = el('label', {className: 'line'}, 'Manual approval', box);
  const rows = p.orders.map(o => {
    const row = el('div', {className: 'row'}, el('span', {textContent: `#${o.id} · ${o.email} · ₹${o.total} · ref ${o.ref}`}));
    const decide = ok => optimistic(() => row.hidden = true, () => row.hidden = false, () => api('payments', {id: o.id, ok}));
    row.append(el('span', {}, button('Complete transaction', () => decide(true)), button('Reject', () => decide(false))));
    return row;
  });
  return el('section', {className: 'card wide'}, el('h2', {textContent: 'UPI payments'}), toggle,
    el('p', {className: 'mute', textContent: 'ON: you check the money arrived, then complete. OFF: UPI orders go straight to the kitchen.'}),
    rows.length ? rows : el('p', {textContent: 'Nothing waiting.'}));
}

const NEXT = {Waiting: ['Accepted', 'Rejected'], Accepted: ['Ready'], Ready: ['Collected', 'No-show']};
const LABEL = {Accepted: 'Accept', Rejected: 'Reject', Ready: 'Mark ready', Collected: 'Collected', 'No-show': 'No-show'};

function orderCard(o, i) {
  const state = el('b', {textContent: o.status}), actions = el('div');
  const card = el('article', {className: 'card deal', style: `animation-delay:${i * 80}ms`},
    el('div', {className: 'row'}, el('h3', {textContent: '#' + o.id}), state),
    o.items.map(x => el('p', {textContent: `${x.qty} × ${x.name}`})),
    el('p', {className: 'mute', textContent: `${o.email} · ₹${o.total} · ${o.pay} ${o.ref || ''} · pickup ${new Date(o.eta * 1000).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}`}),
    actions);
  const draw = status => {
    state.textContent = status;
    card.style.opacity = NEXT[status] ? 1 : .4;
    actions.replaceChildren(...(NEXT[status] || []).map(to => button(LABEL[to], () => optimistic(
      () => draw(to), () => draw(status), () => api('orders/' + o.id, {status: to})))));
  };
  draw(o.status);
  return card;
}

function accounts(users) {
  const mod = me.role === 'modifier';
  return users.filter(u => u.email !== me.email && (mod || u.role === 'customer')).map(u => {
    const info = el('span'), actions = el('span');
    const draw = (blocked, asked) => {
      info.textContent = `${u.email} (${u.role})${blocked ? ' · blocked' : ''}${asked ? ' · unblock requested' : ''}`;
      const act = (label, action, after) => button(label, () => optimistic(
        () => draw(...after), () => draw(blocked, asked), () => api('staff', {action, email: u.email})));
      actions.replaceChildren(
        !blocked ? act('Block', 'block', [1, asked]) : mod ? act('Unblock', 'unblock', [0, null]) : asked ? '' : act('Ask Modifier to unblock', 'ask', [1, me.email]),
        mod ? button('Delete', () => confirm(`Delete ${u.email} for ever?`) && optimistic(
          () => row.hidden = true, () => row.hidden = false, () => api('staff', {action: 'delete', email: u.email}))) : '');
    };
    const row = el('div', {className: 'row'}, info, actions);
    draw(u.blocked, u.asked);
    return row;
  });
}

async function staffScreen() {
  const mod = me.role === 'modifier';
  const [s, o, p] = await Promise.all([api('staff'), mod ? {orders: []} : api('orders'), mod ? api('payments') : null]);
  const snapshot = JSON.stringify([s, o.orders, p]);
  if (snapshot === lastOrders) return;  // nothing new, don't reshuffle
  lastOrders = snapshot;
  const widget = (title, ...kids) => el('section', {className: 'card wide'}, el('h2', {textContent: title}), ...kids);
  const count = (label, n) => el('section', {className: 'card'}, el('h1', {textContent: n}), el('span', {textContent: label}));
  const view = mod ? [
    count('New alerts', s.events.length), count('Accounts', s.users.length), count('Blocked', s.users.filter(u => u.blocked).length),
    paymentsWidget(p),
    widget('Alerts', s.events.map(e => el('p', {textContent: `${new Date(e.at * 1000).toLocaleString()} · ${e.kind} · ${e.email || '-'} · ${e.ip}`})),
      s.events.length ? button('Mark all read', async () => { await api('staff', {action: 'seen', id: s.events[0].id}); lastOrders = ''; staffScreen(); }) : el('p', {textContent: 'All quiet.'})),
    widget('Accounts', accounts(s.users)),
  ] : [
    ...(o.orders.length ? o.orders.map(orderCard) : [widget('Orders', el('p', {textContent: 'No active orders.'}))]),
    widget('Accounts', accounts(s.users)),
  ];
  main.replaceChildren(el('div', {className: 'grid'}, view));
}

async function start() {
  clearInterval(timer); lastOrders = ''; $('#fill').style.height = 0;
  skeleton();
  try {
    me = await api('me');
    $('.hero').hidden = true;
    $('#out').hidden = false;
    if (me.role === 'customer') {
      const [m, o] = await Promise.all([menu || api('menu'), api('orders')]);
      menu = m;
      o.orders.length ? trackScreen(o.orders[0], o.now - Date.now() / 1000) : menuScreen(await api('likes'));
    } else {
      await staffScreen();
      let busy = false;
      timer = setInterval(async () => { if (busy) return; busy = true; await staffScreen().catch(e => e.status === 401 && start()); busy = false; }, 5000);
    }
  } catch (e) {
    $('#out').hidden = true;
    authScreen();
    if (e.status !== 401) toast(e.message);
  }
  $('#loader').hidden = true;
}

const light = v => { document.documentElement.classList.toggle('light', v); $('#theme').checked = v; };
try { light(localStorage.bbLight === '1'); } catch {}
$('#theme').onchange = () => { const v = $('#theme').checked; light(v); try { localStorage.bbLight = v ? '1' : '0'; } catch {} };
$('#out').onclick = async () => { $('#more').hidePopover(); await api('logout', {}); me = null; cart = {}; extras = {}; start(); };
start();
