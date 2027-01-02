import {useEffect, useState} from 'react';
import {api} from './api';
import {Glass, Toggle} from './ui';

const NEXT = {Waiting: ['Accepted', 'Rejected'], Accepted: ['Ready'], Ready: ['Collected', 'No-show']};
const LABEL = {Accepted: 'Accept', Rejected: 'Reject', Ready: 'Mark ready', Collected: 'Collected', 'No-show': 'No-show'};

export default function Staff({me, toast}) {
  const mod = me.role === 'modifier';
  const [users, setUsers] = useState([]), [events, setEvents] = useState([]), [orders, setOrders] = useState([]);
  const [payments, setPayments] = useState({approval: true, orders: []});
  const load = async () => {
    try {
      const s = await api('staff'); setUsers(s.users); setEvents(s.events);
      if (mod) setPayments(await api('payments')); else setOrders((await api('orders')).orders);
    } catch (e) { toast(e.message); }
  };
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, []);
  const send = (url, data) => api(url, data).catch(e => toast(e.message)).then(load);
  const button = (label, url, data, sure) =>
    <button type="button" onClick={() => (!sure || confirm(sure)) && send(url, data)}>{label}</button>;

  return (
    <>
      {!mod && <Glass className="wide"><h2>Orders</h2>
        {!orders.length && <p>No active orders.</p>}
        {orders.map(o => (
          <div className="row" key={o.id}>
            <span>#{o.id} · {o.items.map(i => `${i.qty} × ${i.name}`).join(', ')}<br /><small>{o.email} · ₹{o.total} · {o.pay} {o.ref} · {o.status}</small></span>
            <span>{(NEXT[o.status] || []).map(s => <span key={s}>{button(LABEL[s], 'orders/' + o.id, {status: s})}</span>)}</span>
          </div>
        ))}
      </Glass>}
      {mod && <>
        <Glass className="wide"><h2>UPI payments</h2>
          <Toggle on={payments.approval} onChange={v => send('payments', {approval: v})}>Check each payment by hand</Toggle>
          {!payments.orders.length && <p>Nothing waiting.</p>}
          {payments.orders.map(o => (
            <div className="row" key={o.id}><span>#{o.id} · {o.email} · ₹{o.total} · ref {o.ref}</span>
              <span>{button('Complete', 'payments', {id: o.id, ok: true})}{button('Reject', 'payments', {id: o.id, ok: false})}</span></div>
          ))}
        </Glass>
        <Glass className="wide"><h2>Alerts ({events.length})</h2>
          {events.map(e => <p key={e.id}><small>{new Date(e.at * 1000).toLocaleString()} · {e.kind} · {e.email || '-'} · {e.ip}</small></p>)}
          {events.length ? button('Mark all read', 'staff', {action: 'seen', id: events[0].id}) : <p>All quiet.</p>}
        </Glass>
      </>}
      <Glass className="wide"><h2>Accounts</h2>
        {users.filter(u => u.email !== me.email && (mod || u.role === 'customer')).map(u => {
          const paused = u.noshows >= 2;
          const act = action => ({action, email: u.email});
          return (
            <div className="row" key={u.email}>
              <span>{u.email} <small>({u.role}){u.blocked ? ' · blocked' : ''}{paused ? ' · paused' : ''}{u.asked ? ' · unblock asked' : ''}</small></span>
              <span>
                {!u.blocked && button('Block', 'staff', act('block'))}
                {mod && (u.blocked || paused) ? button('Unblock', 'staff', act('unblock')) : null}
                {!mod && (u.blocked || paused) && !u.asked ? button('Ask to unblock', 'staff', act('ask')) : null}
                {mod && button('Delete', 'staff', act('delete'), `Delete ${u.email} for ever?`)}
              </span>
            </div>
          );
        })}
      </Glass>
    </>
  );
}
