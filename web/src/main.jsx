import {lazy, Suspense, useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {AnimatePresence, motion} from 'motion/react';
import {api} from './api';
import Cosmos from './Cosmos';
import Auth from './Auth';
import Shop from './Shop';
import Staff from './Staff';
import './style.css';

const Secret = lazy(() => import('./Secret'));

function App() {
  const [me, setMe] = useState(undefined), [sky, setSky] = useState('nebula'), [note, setNote] = useState('');
  const [light, setLight] = useState(() => { try { return localStorage.bbLight === '1'; } catch { return false; } });
  const [menu, setMenu] = useState(false), [secret, setSecret] = useState(false);
  const timer = useRef(0), held = useRef(false), hide = useRef(0);
  const toast = t => { setNote(t); clearTimeout(hide.current); hide.current = setTimeout(() => setNote(''), 3500); };
  const reload = () => api('me').then(u => { setMe(u); setSky('deep'); }, e => { setMe(null); setSky('nebula'); if (e.status !== 401) toast(e.message); });
  useEffect(() => { reload(); }, []);
  useEffect(() => { document.documentElement.classList.toggle('light', light); try { localStorage.bbLight = light ? '1' : '0'; } catch {} }, [light]);

  const press = () => { held.current = false; timer.current = setTimeout(() => { held.current = true; navigator.vibrate?.(60); setSecret(true); }, 5000); };
  const release = () => clearTimeout(timer.current);
  const logout = async () => { setMenu(false); await api('logout', {}).catch(() => {}); reload(); };

  return (
    <>
      <Cosmos mode={sky} />
      <div className="blurtop" aria-hidden="true"><i /><i /><i /></div>
      <header>
        <b>BreakBiters</b>
        <nav>
          <button type="button" className="ghost theme" onPointerDown={press} onPointerUp={release} onPointerLeave={release} onPointerCancel={release}
            onContextMenu={e => e.preventDefault()} onClick={() => { if (!held.current) setLight(l => !l); }}>Theme</button>
          {me && <span className="account">
            <button type="button" className="ghost" aria-expanded={menu} onClick={() => setMenu(!menu)}>Account</button>
            <AnimatePresence>
              {menu && <motion.div className="menu glass" initial={{opacity: 0, scale: .3}} animate={{opacity: 1, scale: 1}} exit={{opacity: 0, scale: .3}}>
                <small>{me.email}</small><button type="button" onClick={logout}>Log out</button>
              </motion.div>}
            </AnimatePresence>
          </span>}
        </nav>
      </header>
      <main className={me ? '' : 'center'}>
        {me === null && <Auth setSky={setSky} onDone={reload} toast={toast} />}
        {me && (me.role === 'customer' ? <Shop me={me} reload={reload} toast={toast} /> : <Staff me={me} toast={toast} />)}
      </main>
      {!me && sky === 'nebula' && <footer><a href="/legal/terms">Terms</a> <a href="/legal/privacy">Privacy</a> <a href="/legal/refund">Refunds</a></footer>}
      {note && <div className="toast" role="alert">{note}</div>}
      {secret && <Suspense fallback={null}><Secret onClose={() => setSecret(false)} /></Suspense>}
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
