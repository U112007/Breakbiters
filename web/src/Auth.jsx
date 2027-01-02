import {useState} from 'react';
import {motion} from 'motion/react';
import {api, calm} from './api';
import CodePad from './CodePad';
import {Glass, Sheet} from './ui';

const wait = ms => new Promise(r => setTimeout(r, ms));

export default function Auth({setSky, onDone, toast}) {
  const [signup, setSignup] = useState(false), [step, setStep] = useState('form');
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false), [again, setAgain] = useState(''), [newPassword, setNewPassword] = useState('');
  const go = s => { setStep(s); setSky(s === 'travel' ? 'warp' : s === 'code' ? 'deep' : 'nebula'); };

  // travel through light speed while the server sends the code
  const travel = async request => {
    window.DeviceOrientationEvent?.requestPermission?.().catch(() => {});  // iPhone asks for tilt only after a tap
    go('travel');
    const [res] = await Promise.all([
      request().then(() => null, err => err),
      wait(calm() ? 0 : 2200),
    ]);
    if (res) { toast(res.message); go('form'); } else go('code');
  };
  const send = e => { e.preventDefault(); travel(() => api(signup ? 'signup' : 'login', {email, password, agree})); };
  const sendReset = e => { e.preventDefault(); setForgot(false); travel(() => api('forgot', {email})); };
  const savePassword = async e => {
    e.preventDefault();
    if (newPassword !== again) return toast('Passwords do not match.');
    try {
      await api('reset', {password: newPassword});
      setPassword(''); setNewPassword(''); setAgain(''); setSignup(false); go('form');
      toast('Password changed. Log in with the new one.');
    } catch (err) { toast(err.message); }
  };
  const verify = async code => {
    setBusy(true);
    try {
      const r = await api('verify', {code});
      if (r.reset) { setBusy(false); go('newpw'); } else await onDone();
      return true;
    }
    catch (e) { toast(e.message); setBusy(false); return false; }
  };

  if (step === 'travel') return <motion.p className="travel" role="status" initial={{opacity: 0, scale: .6}} animate={{opacity: 1, scale: 1}}>Travelling…</motion.p>;
  if (step === 'code') return (
    <motion.div className="codescreen" initial={{opacity: 0, scale: 1.3}} animate={{opacity: 1, scale: 1}}>
      <h2>Hit your code</h2>
      <p className="mute">Sent to {email}</p>
      <CodePad onCode={verify} busy={busy} />
      <button type="button" className="ghost" onClick={() => go('form')}>Back</button>
    </motion.div>
  );
  if (step === 'newpw') return (
    <Glass className="login">
      <h2>New password</h2>
      <form onSubmit={savePassword}>
        <input type="password" required minLength={8} maxLength={128} placeholder="New password" aria-label="New password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} />
        <input type="password" required minLength={8} maxLength={128} placeholder="Repeat password" aria-label="Repeat password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} />
        <button>Save password</button>
      </form>
    </Glass>
  );
  return (
    <>
    <Glass className="login">
      <h1>BreakBiters</h1><p>Order. Break. Bite.</p>
      <form onSubmit={send}>
        <input type="email" required placeholder="you@iiitm.ac.in" aria-label="College email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
        <input type="password" required minLength={8} maxLength={128} placeholder="Password (8+ characters)" aria-label="Password"
          autoComplete={signup ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} />
        {signup && <label><input type="checkbox" required checked={agree} onChange={e => setAgree(e.target.checked)} />
          <span>I accept the <a href="/legal/terms" target="_blank">Terms</a>, <a href="/legal/privacy" target="_blank">Privacy</a> and <a href="/legal/refund" target="_blank">Refunds</a></span></label>}
        <button>Send code to email</button>
      </form>
      {!signup && <button type="button" className="ghost" onClick={() => setForgot(true)}>Forgot password?</button>}
      <button type="button" className="ghost" onClick={() => setSignup(!signup)}>{signup ? 'I have an account' : 'Create account'}</button>
    </Glass>
    <Sheet open={forgot} onClose={() => setForgot(false)} label="Reset password">
      <h2>Forgot password?</h2>
      <p>We'll email you a 6-digit code.</p>
      <form onSubmit={sendReset} className="checkout">
        <input type="email" required placeholder="you@iiitm.ac.in" aria-label="College email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
        <button>Send reset code</button>
      </form>
    </Sheet>
    </>
  );
}
