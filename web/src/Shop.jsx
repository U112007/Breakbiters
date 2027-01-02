import {useEffect, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {api} from './api';
import {Glass, Hold, Pills, Sheet, Toggle} from './ui';

export default function Shop({me, reload, toast}) {
  const [menu, setMenu] = useState([]), [likes, setLikes] = useState({counts: {}, mine: []});
  const [order, setOrder] = useState(undefined), [skew, setSkew] = useState(0), [tick, setTick] = useState(0);
  const [cart, setCart] = useState({}), [picked, setPicked] = useState({}), [open, setOpen] = useState(null);
  const [search, setSearch] = useState(''), [searching, setSearching] = useState(false);
  const [mins, setMins] = useState(10), [pay, setPay] = useState('counter'), [ref, setRef] = useState(''), [free, setFree] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = () => api('orders').then(r => { setOrder(r.orders[0] ?? null); setSkew(r.now - Date.now() / 1000); }).catch(() => {});
  useEffect(() => {
    api('menu').then(setMenu).catch(e => toast(e.message));
    api('likes').then(setLikes).catch(() => {});
    load();
    const a = setInterval(load, 4000), b = setInterval(() => setTick(t => t + 1), 1000);
    return () => { clearInterval(a); clearInterval(b); };
  }, []);
  useEffect(() => { if (order === null) reload(); }, [order === null]);

  const extrasOf = m => m.extras.filter(x => picked[m.id]?.includes(x.id));
  const unit = m => m.price + extrasOf(m).reduce((s, x) => s + x.price, 0);
  const chosen = menu.filter(m => cart[m.id]);
  const total = chosen.reduce((s, m) => s + unit(m) * cart[m.id], 0);
  const due = free && chosen.length ? total - Math.min(...chosen.map(m => m.price)) : total;
  const step = (id, d) => setCart(c => ({...c, [id]: Math.max(0, Math.min(8, (c[id] || 0) + d))}));
  const like = m => {
    const on = !likes.mine.includes(m.id);
    const flip = v => setLikes(l => ({mine: v ? [...l.mine, m.id] : l.mine.filter(i => i !== m.id), counts: {...l.counts, [m.id]: (l.counts[m.id] || 0) + (v ? 1 : -1)}}));
    flip(on);
    api('likes', {item: m.id, on}).catch(e => { flip(!on); toast(e.message); });
  };
  const place = async () => {
    setBusy(true);
    try {
      await api('orders', {cart: Object.fromEntries(chosen.map(m => [m.id, cart[m.id]])), extras: picked, mins, pay, ref, free: free && me.tokens >= 5});
      setCart({}); setPicked({}); setRef(''); setFree(false); await load(); reload(); scrollTo(0, 0);
    } catch (e) { toast(e.message); }
    setBusy(false);
  };

  // island morph: the order lives in a pill that grows into a card
  const island = order && (() => {
    const now = Date.now() / 1000 + skew;
    const pct = order.status === 'Ready' ? 100 : Math.min(99, Math.max(0, Math.round((now - order.created) / (order.eta - order.created) * 100)));
    const big = open === 'order';
    return (
      <motion.div layout className={`island glass ${big ? 'big' : ''}`} key="island" data-tick={tick}>
        <motion.button layout="position" type="button" className="plain row" aria-expanded={big} onClick={() => setOpen(big ? null : 'order')}>
          <b>Order #{order.id}</b><span>{order.status} · {pct}%</span>
        </motion.button>
        <div className="bar"><i style={{width: pct + '%'}} /></div>
        {big && <motion.div initial={{opacity: 0}} animate={{opacity: 1}}>
          {order.items.map((i, n) => <p key={n}>{i.qty} × {i.name}</p>)}
          <p>₹{order.total} ({order.pay}) · {order.status === 'Ready' ? 'Collect it now' : `about ${Math.max(0, Math.ceil((order.eta - now) / 60))} min left`}</p>
          {['Waiting', 'Payment check'].includes(order.status) &&
            <button type="button" onClick={() => api('orders/' + order.id, {status: 'Cancelled'}).then(load, e => toast(e.message))}>Cancel order</button>}
        </motion.div>}
      </motion.div>
    );
  })();

  const shown = [...menu].filter(m => m.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (likes.counts[b.id] || 0) - (likes.counts[a.id] || 0));
  const item = menu.find(m => m.id === open);

  return (
    <>
      {island}
      <motion.div layout className="search">
        {searching
          ? <motion.input initial={{width: 48}} animate={{width: '100%'}} autoFocus placeholder="Search the menu" aria-label="Search the menu"
              value={search} onChange={e => setSearch(e.target.value)} onBlur={() => !search && setSearching(false)} />
          : <button type="button" className="ghost" onClick={() => setSearching(true)}>⌕ Search</button>}
      </motion.div>
      <div className="grid">
        <AnimatePresence>
          {shown.map(m => (
            <motion.div layout key={m.id} initial={{opacity: 0, y: 30}} animate={{opacity: 1, y: 0}} exit={{opacity: 0, scale: .9}}>
              <Glass className="food">
                <img src={m.img} alt="" />
                <div className="row"><h3>{m.name}</h3><b>₹{unit(m)}</b></div>
                <p className="mute">{extrasOf(m).map(x => x.name).join(', ') || `${m.prep} min`}</p>
                <div className="row">
                  <button type="button" className="ghost" aria-pressed={likes.mine.includes(m.id)} aria-label={`Like ${m.name}`} onClick={() => like(m)}>
                    {likes.mine.includes(m.id) ? '♥' : '♡'} {likes.counts[m.id] || 0}</button>
                  {m.extras.length > 0 && <button type="button" className="ghost" onClick={() => setOpen(m.id)}>Extras</button>}
                  <span className="qty">
                    <button type="button" aria-label={`Remove one ${m.name}`} onClick={() => step(m.id, -1)}>−</button>
                    <b>{cart[m.id] || 0}</b>
                    <button type="button" aria-label={`Add one ${m.name}`} onClick={() => step(m.id, 1)}>+</button>
                  </span>
                </div>
              </Glass>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <Glass className="checkout">
        <h2>Checkout</h2>
        <p>I will reach in (minutes)</p>
        <Pills label="I will reach in" choices={[2, 5, 10, 15, 20, 30, 45, 60].map(v => [v, v])} value={mins} onChange={setMins} />
        <p>Payment</p>
        <Pills label="Payment" choices={[['counter', 'At the counter'], ...(me.upi ? [['upi', 'UPI']] : [])]} value={pay} onChange={setPay} />
        {pay === 'upi' && <>
          <a href={`upi://pay?pa=${me.upi}&pn=BreakBiters&am=${due}&cu=INR`}>Pay ₹{due} to {me.upi}</a>
          <input inputMode="numeric" maxLength={12} placeholder="12-digit UPI reference" aria-label="UPI reference" value={ref} onChange={e => setRef(e.target.value)} />
        </>}
        <p className="mute">Tokens: {me.tokens} of 5</p>
        {me.tokens >= 5 && <Toggle on={free} onChange={setFree}>Use 5 tokens: cheapest item free</Toggle>}
        <h2>To pay: ₹{due}</h2>
        <Hold disabled={busy || !chosen.length || !!order} onDone={place}>{order ? 'You have an active order' : 'Hold to order'}</Hold>
      </Glass>
      <Sheet open={!!item} onClose={() => setOpen(null)} label="Extras and sauces">
        {item && <>
          <div className="row"><h2>{item.name}</h2><h3>₹{unit(item)}</h3></div>
          {item.extras.map(x => (
            <Toggle key={x.id} on={!!picked[item.id]?.includes(x.id)}
              onChange={on => setPicked(p => ({...p, [item.id]: on ? [...(p[item.id] || []), x.id] : p[item.id].filter(i => i !== x.id)}))}>
              {x.name}{x.price ? ` +₹${x.price}` : ' free'}
            </Toggle>
          ))}
        </>}
      </Sheet>
    </>
  );
}
