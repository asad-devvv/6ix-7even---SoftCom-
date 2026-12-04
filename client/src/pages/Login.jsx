import { useEffect, useState } from 'react';
import { Siren, Stethoscope, Ambulance, Users } from 'lucide-react';
import { api, saveSession, Card, Err } from '../shared.jsx';
import { useT } from '../i18n.jsx';

const ROLES = [
  ['citizen', 'Patient', 'Send an SOS with one tap and track your ambulance', Siren],
  ['guardian', 'Guardian or family member', 'Set up an account and medical records for a relative', Users],
  ['dispatcher', 'Hospital dispatcher', 'Review alerts, assign doctors and beds', Stethoscope],
  ['crew', 'Ambulance crew', 'Get your case, send vitals, update status', Ambulance],
];
const field = 'mt-1 w-full rounded-lg border border-slate-300 p-2';

export default function Login({ onLogin, lang, langSwitch }) {
  const t = useT();
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ role: '', name: '', email: '', password: '', hospitalId: '', staffCode: '' });
  const [hospitals, setHospitals] = useState([]);
  const [err, setErr] = useState('');
  const reg = mode === 'register';
  const staff = reg && (f.role === 'dispatcher' || f.role === 'crew');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => { api('/hospitals/list').then(setHospitals).catch(() => {}); }, []);

  const submit = (e) => {
    e.preventDefault();
    setErr('');
    api(reg ? '/auth/register' : '/auth/login', 'POST', { ...f, lang }) // a new account starts in the language chosen here
      .then((d) => { saveSession(d); onLogin(d); })
      .catch((x) => setErr(x.message));
  };

  return (
    <main className="mx-auto max-w-md p-4 pt-12">
      <div className="flex items-start justify-between gap-2">
        <h1 className="text-3xl font-extrabold tracking-tight">{t('LifeLine')}</h1>
        {langSwitch}
      </div>
      <p className="mb-6 text-slate-600">{t(reg ? 'Create your account.' : 'Sign in to continue.')}</p>
      <Card>
        <form onSubmit={submit}>
          {reg && (
            <fieldset className="mb-4">
              <legend className="mb-2 font-semibold">{t('How will you use LifeLine?')}</legend>
              <div className="space-y-2">
                {ROLES.map(([id, label, desc, Icon]) => (
                  <button type="button" key={id} onClick={() => setF({ ...f, role: id })} aria-pressed={f.role === id}
                    className={`flex w-full items-center gap-3 rounded-lg border p-3 text-start ${f.role === id ? 'border-slate-900 bg-slate-50' : 'border-slate-300'}`}>
                    <Icon size={22} /><span><b className="block">{t(label)}</b><span className="text-sm text-slate-600">{t(desc)}</span></span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {reg && <label className="mb-3 block text-sm font-medium">{t('Full name')}<input className={field} value={f.name} onChange={set('name')} autoComplete="name" /></label>}
          <label className="mb-3 block text-sm font-medium">{t('Email')}<input className={field} type="email" dir="ltr" value={f.email} onChange={set('email')} autoComplete="email" /></label>
          <label className="mb-3 block text-sm font-medium">{t(reg ? 'Password (8 characters or more)' : 'Password')}
            <input className={field} type="password" dir="ltr" value={f.password} onChange={set('password')} autoComplete={reg ? 'new-password' : 'current-password'} /></label>
          {staff && (<>
            <label className="mb-3 block text-sm font-medium">{t('Your hospital')}
              <select className={field} value={f.hospitalId} onChange={set('hospitalId')}>
                <option value="">{t('Choose a hospital')}</option>
                {hospitals.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select></label>
            <label className="mb-3 block text-sm font-medium">{t('Staff code')}
              <input className={field} dir="ltr" value={f.staffCode} onChange={set('staffCode')} /></label>
          </>)}
          <button disabled={reg && !f.role} className="w-full rounded-lg bg-slate-900 py-2.5 font-semibold text-white disabled:opacity-40">
            {t(reg ? 'Create account' : 'Sign in')}</button>
          <Err msg={err} />
        </form>
        <button onClick={() => { setMode(reg ? 'login' : 'register'); setErr(''); }} className="mt-4 w-full text-center text-sm font-medium text-teal-800 underline">
          {t(reg ? 'I already have an account' : 'Create a new account')}</button>
      </Card>
    </main>
  );
}
