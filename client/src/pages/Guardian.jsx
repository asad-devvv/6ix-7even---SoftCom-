import { useEffect, useRef, useState } from 'react';
import { Siren, MapPin, BellRing } from 'lucide-react';
import { api, Card, Err, LABEL } from '../shared.jsx';
import { useT, useLang } from '../i18n.jsx';

const ENDED = ['completed', 'cancelled'];
const maps = (p) => `https://www.google.com/maps?q=${p.lat},${p.lng}`;
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

// SOS alerts for every relative this guardian looks after: live while active, then the result for 6 hours
function SosAlerts({ list }) {
  const t = useT();
  const [perm, setPerm] = useState(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);
  const seen = useRef(new Set());
  const shown = list.filter((e) => !ENDED.includes(e.status) || Date.now() - e.createdAt < 6 * 3600e3);

  // a phone/browser alert for each new SOS; older cases loaded on sign-in are not announced again
  useEffect(() => {
    list.forEach((e) => {
      if (seen.current.has(e.id)) return;
      seen.current.add(e.id);
      if (ENDED.includes(e.status) || Date.now() - e.createdAt > 60e3) return;
      navigator.vibrate?.([400, 200, 400]);
      if (perm === 'granted') new Notification(t('SOS from {name}', { name: e.patientName }),
        { body: t('{type}. Nearby hospitals have been alerted.', { type: t(e.incidentType) }), requireInteraction: true });
    });
  }, [list, perm]);

  return (<>
    {perm === 'default' && (
      <button onClick={() => Notification.requestPermission().then(setPerm)}
        className="flex w-full items-center justify-center gap-2 rounded-lg border-2 border-red-600 bg-white py-2.5 font-semibold text-red-700">
        <BellRing size={18} />{t('Turn on alerts so you know the moment they press SOS')}</button>
    )}
    {shown.map((e) => {
      const live = !ENDED.includes(e.status);
      return (
        <Card key={e.id} className={live ? 'border-2 border-red-600 bg-red-50' : 'border border-slate-200'}>
          <p role={live ? 'alert' : undefined} className={`flex items-center gap-2 text-lg font-bold ${live ? 'text-red-800' : 'text-slate-700'}`}>
            <Siren size={22} />{t(live ? '{name} pressed SOS' : e.status === 'completed' ? '{name} reached the hospital' : '{name} cancelled their SOS', { name: e.patientName })}
          </p>
          <p className="text-sm text-slate-600">{clock(e.createdAt)} · {t(e.incidentType)}{e.notes && ` · "${e.notes}"`}</p>
          {live && <p className="mt-2 text-xl font-bold">{t(e.status === 'incoming' ? 'Nearby hospitals are reviewing the SOS' : LABEL[e.status])}{e.unit && e.etaMinutes > 0 && ` · ${t('ETA {n} min', { n: e.etaMinutes })}`}</p>}
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-slate-500">{t('Hospital')}</dt><dd>{e.status === 'incoming' ? t('Sent to {n} nearby hospitals', { n: e.offeredTo })
              : t('{h} ({d} km away)', { h: e.hospitalName, d: e.distanceKm })}</dd>
            {e.unit && (<><dt className="text-slate-500">{t('Ambulance')}</dt><dd>{t('Unit {u}', { u: e.unit })}</dd></>)}
            {e.doctorName && (<><dt className="text-slate-500">{t('Doctor')}</dt><dd>{t('{doc}, bed {bed}', { doc: e.doctorName, bed: e.bed })}</dd></>)}
            {e.vitals && (<><dt className="text-slate-500">{t('Condition')}</dt><dd>{t(e.vitals.consciousness)}{e.vitals.heartRate && t(', heart rate {n}', { n: e.vitals.heartRate })}</dd></>)}
          </dl>
          {live && (
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm font-semibold">
              <a href={maps(e.location)} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1 rounded-lg bg-red-600 py-2 text-white"><MapPin size={16} />{t('Where they are')}</a>
              <a href={maps(e.hospitalLocation)} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1 rounded-lg border-2 border-slate-900 py-2">{t('Go to hospital')}</a>
            </div>
          )}
        </Card>
      );
    })}
  </>);
}

const input = 'mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm';
const BLOOD = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const today = () => new Date().toISOString().slice(0, 10);
const blank = { name: '', email: '', password: '', bloodGroup: '', allergies: '', conditions: '' };

function ProfileFields({ v, set }) {
  const t = useT();
  return (<>
    <label className="mt-2 block text-sm font-medium">{t('Blood group')}
      <select className={input} value={v.bloodGroup} onChange={set('bloodGroup')}>{BLOOD.map((b) => <option key={b} value={b}>{b || t('Not known')}</option>)}</select></label>
    <label className="mt-2 block text-sm font-medium">{t('Allergies')}<input className={input} value={v.allergies} onChange={set('allergies')} placeholder={t('For example: penicillin')} /></label>
    <label className="mt-2 block text-sm font-medium">{t('Medical conditions')}<input className={input} value={v.conditions} onChange={set('conditions')} placeholder={t('For example: diabetes, high blood pressure')} /></label>
  </>);
}

export default function Guardian({ list }) {
  const t = useT();
  const lang = useLang();
  const [patients, setPatients] = useState([]);
  const [selId, setSelId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [nf, setNf] = useState(blank);
  const [pf, setPf] = useState(null);
  const [rf, setRf] = useState({ title: '', date: today(), summary: '' });
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState('');
  const sel = patients.find((p) => p.id === selId);
  const active = sel && list.find((e) => e.citizenId === sel.id && !ENDED.includes(e.status));
  const fail = (e) => setErr(e.message);
  const replace = (c) => { setPatients((ps) => (ps.some((x) => x.id === c.id) ? ps.map((x) => (x.id === c.id ? c : x)) : [...ps, c])); setErr(''); };
  const setN = (k) => (e) => setNf({ ...nf, [k]: e.target.value });
  const setP = (k) => (e) => { setPf({ ...pf, [k]: e.target.value }); setSaved(''); };

  useEffect(() => {
    api('/guardian/patients').then((ps) => { setPatients(ps); if (ps[0]) setSelId(ps[0].id); else setAdding(true); }).catch(fail);
  }, []);
  useEffect(() => { if (sel) setPf(sel.profile); }, [selId]);

  const create = (e) => {
    e.preventDefault();
    api('/guardian/patients', 'POST', { lang, ...nf }).then((c) => { replace(c); setSelId(c.id); setAdding(false); setNf(blank); }).catch(fail);
  };

  return (
    <div className="space-y-4">
      <SosAlerts list={list} />
      <Card>
        <div className="flex flex-wrap items-center gap-2">
          {patients.map((p) => (
            <button key={p.id} onClick={() => { setSelId(p.id); setAdding(false); }} aria-pressed={!adding && selId === p.id}
              className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${!adding && selId === p.id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300'}`}>{p.name}</button>
          ))}
          <button onClick={() => setAdding(true)} className="rounded-lg border border-dashed border-slate-400 px-3 py-1.5 text-sm font-medium">{t('+ Add a person')}</button>
        </div>
        <Err msg={err} />
      </Card>

      {adding && (
        <Card>
          <h2 className="font-bold">{t('Set up an account for a family member')}</h2>
          <p className="text-sm text-slate-600">{t('They sign in with this email and password and get the one-tap SOS screen.')}</p>
          <form onSubmit={create}>
            <label className="mt-2 block text-sm font-medium">{t('Their full name')}<input className={input} value={nf.name} onChange={setN('name')} /></label>
            <label className="mt-2 block text-sm font-medium">{t('Their email')}<input className={input} type="email" dir="ltr" value={nf.email} onChange={setN('email')} /></label>
            <label className="mt-2 block text-sm font-medium">{t('Password for them (8 characters or more)')}<input className={input} type="password" dir="ltr" value={nf.password} onChange={setN('password')} autoComplete="new-password" /></label>
            <label className="mt-2 block text-sm font-medium">{t('Their app language')}
              <select className={input} value={nf.lang || lang} onChange={setN('lang')}><option value="ur">اردو</option><option value="en">English</option></select></label>
            <ProfileFields v={nf} set={setN} />
            <button className="mt-4 w-full rounded-lg bg-slate-900 py-2.5 font-semibold text-white">{t('Create account')}</button>
          </form>
        </Card>
      )}

      {!adding && sel && (<>
        <Card>
          <h2 className="text-lg font-bold">{sel.name}</h2>
          <p className="text-sm text-slate-600" dir="ltr">{sel.email}</p>
          {active
            ? <p className="mt-2 rounded-lg bg-red-50 p-2 text-sm font-medium text-red-800">{t('Emergency in progress: {s}', { s: t(LABEL[active.status]) })}{active.unit && ` · ${t('Unit {u}', { u: active.unit })} · ${t('ETA {n} min', { n: active.etaMinutes })}`}</p>
            : <p className="mt-2 text-sm text-slate-500">{t('No active emergency.')}</p>}
        </Card>
        <Card>
          <h3 className="font-semibold">{t('Medical information')}</h3>
          {pf && <ProfileFields v={pf} set={setP} />}
          <button onClick={() => api(`/patients/${sel.id}/profile`, 'PUT', pf).then((c) => { replace(c); setSaved('Saved'); }).catch(fail)}
            className="mt-3 w-full rounded-lg border-2 border-slate-900 py-2 font-semibold">{t('Save medical information')}</button>
          {saved && <p role="status" className="mt-1 text-sm text-teal-800">{t(saved)}</p>}
        </Card>
        <Card>
          <h3 className="font-semibold">{t('Past medical reports ({n})', { n: sel.reports.length })}</h3>
          {sel.reports.length === 0 && <p className="text-sm text-slate-500">{t('No reports yet. Add one below, or add sample reports to try the app.')}</p>}
          <ul className="mt-2 space-y-2">
            {sel.reports.map((r) => (
              <li key={r.id} className="rounded-lg border border-slate-200 p-2 text-sm">
                <div className="flex items-start justify-between gap-2"><b>{r.title}</b>
                  <button onClick={() => api(`/patients/${sel.id}/reports/${r.id}`, 'DELETE').then(replace).catch(fail)} className="text-xs text-red-700 underline">{t('Delete')}</button></div>
                <span className="text-slate-500">{r.date}</span><p>{r.summary}</p>
              </li>
            ))}
          </ul>
          <form className="mt-3 border-t border-slate-100 pt-3" onSubmit={(e) => {
            e.preventDefault();
            api(`/patients/${sel.id}/reports`, 'POST', rf).then((c) => { replace(c); setRf({ title: '', date: today(), summary: '' }); }).catch(fail);
          }}>
            <label className="block text-sm font-medium">{t('Report title')}<input className={input} value={rf.title} onChange={(e) => setRf({ ...rf, title: e.target.value })} placeholder={t('For example: ECG, blood test')} /></label>
            <label className="mt-2 block text-sm font-medium">{t('Report date')}<input className={input} type="date" value={rf.date} onChange={(e) => setRf({ ...rf, date: e.target.value })} /></label>
            <label className="mt-2 block text-sm font-medium">{t('What it says')}<textarea className={input} rows={2} value={rf.summary} onChange={(e) => setRf({ ...rf, summary: e.target.value })} /></label>
            <button className="mt-3 w-full rounded-lg bg-slate-900 py-2.5 font-semibold text-white">{t('Add report')}</button>
          </form>
          <button onClick={() => api(`/patients/${sel.id}/reports/sample`, 'POST').then(replace).catch(fail)}
            className="mt-2 w-full rounded-lg border-2 border-slate-300 py-2 text-sm font-semibold">{t('Add 3 sample reports')}</button>
        </Card>
      </>)}
    </div>
  );
}
