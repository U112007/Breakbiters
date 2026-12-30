const $ = s => document.querySelector(s), main = $('#main');
let me, menu, cart = {}, timer, lastOrders = '';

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
  const email = el('input', {type: 'email', placeholder: 'you@iiitm.ac.in', required: true, autocomplete: 'email'});
  const pw = el('input', {type: 'password', placeholder: 'Password (8+ characters)', required: true, autocomplete: signup ? 'new-password' : 'current-password'});
  const agree = el('input', {type: 'checkbox', required: true});
  const link = (p, t) => el('a', {href: '/legal/' + p, target: '_blank', textContent: t});
  const form = el('form', {className: 'card form wide'},
    el('h2', {textContent: signup ? 'Create account' : 'Log in'}), email, pw,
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
  const code = el('input', {inputMode: 'numeric', maxLength: 6, required: true, placeholder: '6-digit code', autocomplete: 'one-time-code'});
  const form = el('form', {className: 'card form'}, el('h2', {textContent: 'Check your email'}), code,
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

function menuScreen() {
  const total = () => menu.reduce((s, m) => s + m.price * (cart[m.id] || 0), 0);
  const sum = el('h2');
  const mins = el('select', {}, [2, 5, 10, 15, 20, 30, 45, 60].map(v => el('option', {value: v, textContent: `I will reach in ${v} min`, selected: v === 10})));
  const pay = el('select', {}, el('option', {value: 'counter', textContent: 'Pay at the counter'}),
    me.upi && el('option', {value: 'upi', textContent: 'Pay by UPI'}));
  const ref = el('input', {placeholder: '12-digit UPI reference number', inputMode: 'numeric', maxLength: 12});
  const upi = el('a', {textContent: 'Open UPI app'});
  const upiBox = el('div', {hidden: true}, el('p', {textContent: `Pay to ${me.upi}, then type the reference number.`}), upi, ref);
  const free = el('input', {type: 'checkbox'});
  const due = () => total() - (free.checked && total() ? Math.min(...menu.filter(m => cart[m.id]).map(m => m.price)) : 0);
  const update = () => {
    sum.textContent = `To pay: ₹${due()}`;
    upiBox.hidden = pay.value !== 'upi';
    upi.href = `upi://pay?pa=${me.upi}&pn=BreakBiters&am=${due()}&cu=INR`;
  };
  pay.onchange = free.onchange = update;
  const cards = menu.map(m => {
    const n = el('b', {textContent: cart[m.id] || 0});
    const step = d => { cart[m.id] = Math.max(0, Math.min(8, (cart[m.id] || 0) + d)); n.textContent = cart[m.id]; update(); };
    return reveal(el('article', {className: 'card'}, el('img', {src: m.img, alt: m.name, loading: 'lazy'}),
      el('div', {className: 'row'}, el('h3', {textContent: m.name}), el('h3', {textContent: '₹' + m.price})),
      el('div', {className: 'row'}, el('span', {className: 'mute', textContent: `${m.prep} min`}),
        el('span', {}, button('−', () => step(-1)), n, ' ', button('+', () => step(1))))));
  });
  const order = holdButton('Hold to order', async () => {
    try {
      const r = await api('orders', {cart, mins: +mins.value, pay: pay.value, ref: ref.value, free: free.checked});
      cart = {};
      await start();
      celebrate(r.status === 'Payment check' ? 'Waiting for payment approval.' : 'Your order is placed.');
    }
    catch (e) { toast(e.message); }
  });
  main.replaceChildren(el('div', {className: 'grid menu'}, cards),
    reveal(el('div', {className: 'card form'}, el('h2', {textContent: 'Checkout'}), mins, pay, upiBox,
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
    o = r.orders[0];
  }, 1000);
}

// ---------- admin and modifier ----------
function paymentsWidget(p) {
  const label = on => `Manual approval: ${on ? 'ON' : 'OFF'}`;
  let on = p.approval;
  const toggle = button(label(on), () => {
    const was = on;
    optimistic(() => { on = !was; toggle.textContent = label(on); },
      () => { on = was; toggle.textContent = label(on); },
      () => api('payments', {approval: !was}));
  });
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
    $('#out').hidden = false;
    if (me.role === 'customer') {
      const [m, o] = await Promise.all([menu || api('menu'), api('orders')]);
      menu = m;
      o.orders.length ? trackScreen(o.orders[0], o.now - Date.now() / 1000) : menuScreen();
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

const light = v => document.documentElement.classList.toggle('light', v);
try { light(localStorage.bbLight === '1'); } catch {}
$('#theme').onclick = () => { const v = !document.documentElement.classList.contains('light'); light(v); try { localStorage.bbLight = v ? '1' : '0'; } catch {} };
$('#out').onclick = async () => { await api('logout', {}); me = null; cart = {}; start(); };
start();
