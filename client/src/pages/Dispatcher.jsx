import { useEffect, useState } from 'react';
import AiBriefing from '../components/AiBriefing.jsx';
import AgentPanel from '../components/AgentPanel.jsx';
import MedicalSummary from '../components/MedicalSummary.jsx';
import { api, Card, Pill, Err, LABEL } from '../shared.jsx';
import { useT } from '../i18n.jsx';

export default function Dispatcher({ list, res }) {
  const t = useT();
  const [sel, setSel] = useState(null);
  const [doctorId, setDoctorId] = useState('');
  const [bed, setBed] = useState('');
  const [err, setErr] = useState('');
  const cur = list.find((e) => e.id === sel) || list.find((e) => e.status === 'incoming');
  const plan = cur?.status === 'incoming' && cur.agent?.status === 'proposed' ? cur.agent.plan : null;
  const isPlan = plan && doctorId === plan.doctorId && bed === plan.bedId;

  // pre-select the agent's proposal; the dispatcher can still pick something else
  useEffect(() => { setDoctorId(plan ? plan.doctorId : ''); setBed(plan ? plan.bedId : ''); setErr(''); }, [cur?.id, plan?.doctorId, plan?.bedId]);

  const confirm = () => api(`/emergencies/${cur.id}/assign`, 'PATCH', { doctorId, bedId: bed })
    .then(() => { setDoctorId(''); setBed(''); setErr(''); }).catch((e) => setErr(e.message));

  return (
    <div className="grid gap-4 md:grid-cols-[18rem_1fr]">
      <Card>
        <h2 className="mb-2 font-semibold">{t('Emergencies ({n})', { n: list.length })}</h2>
        {list.length === 0 && <p className="text-sm text-slate-600">{t('No alerts yet. New SOS requests appear here.')}</p>}
        {list.map((e) => (
          <button key={e.id} onClick={() => setSel(e.id)}
            className={`mb-2 block w-full rounded-lg border p-3 text-start ${cur?.id === e.id ? 'border-slate-900' : 'border-slate-200'}`}>
            <div className="flex items-center justify-between"><b>#{e.id}</b><Pill p={e.status === 'arrived' ? 'arrived' : e.priority} /></div>
            <div className="text-sm">{t(e.incidentType)}</div>
            <div className="text-xs text-slate-500">{t(LABEL[e.status])}{e.unit && ` · ${e.unit} · ${t('ETA {n} min', { n: e.etaMinutes })}`}</div>
          </button>
        ))}
      </Card>
      {cur?.status === 'taken' ? (
        <Card><p className="font-medium text-slate-700">{t('{h} accepted this patient first.', { h: cur.takenBy })}</p></Card>
      ) : cur ? (
        <Card>
          <h2 className="text-lg font-bold">{t('Case #{id}: {type}', { id: cur.id, type: t(cur.incidentType) })}</h2>
          <p className="text-sm font-medium">{t('Patient: {name}', { name: cur.patientName })}</p>
          {cur.notes && <p className="text-sm text-slate-600">{t('Note: {n}', { n: cur.notes })}</p>}
          <div className="mt-2 rounded-lg bg-slate-50 p-2"><MedicalSummary medical={cur.medical} /></div>
          <AiBriefing ai={cur.ai} />
          <AgentPanel agent={cur.agent} waiting={cur.status === 'incoming'}
            onRerun={() => api(`/emergencies/${cur.id}/agent/run`, 'POST').catch((e) => setErr(e.message))} />
          {cur.vitals && (
            <p dir="ltr" className="mt-2 rounded-lg bg-slate-100 p-2 text-start text-sm">
              HR {cur.vitals.heartRate || '–'} bpm · BP {cur.vitals.bloodPressure || '–'} · SpO₂ {cur.vitals.oxygen || '–'}% · {t(cur.vitals.consciousness)}
            </p>
          )}
          {cur.status === 'incoming' ? (<>
            <p className="mt-4 rounded-lg bg-amber-50 p-2 text-sm font-medium text-amber-900">
              {t('Sent to {n} nearby hospitals. The first to accept takes the patient.', { n: cur.offeredTo })} {t('You are {d} km away.', { d: cur.distanceKm })}</p>
            <h3 className="mt-4 font-semibold">{t('Assign a doctor')}{plan && <span className="font-normal text-slate-500">{t(" (agent's pick is selected)")}</span>}</h3>
            <div className="mt-1 grid gap-2 sm:grid-cols-2">
              {res.doctors.map((d) => (
                <button key={d.id} disabled={d.status !== 'free'} onClick={() => setDoctorId(d.id)} aria-pressed={doctorId === d.id}
                  className={`rounded-lg border p-2 text-start text-sm disabled:opacity-40 ${doctorId === d.id ? 'border-teal-700 bg-teal-50' : 'border-slate-300'}`}>
                  {d.name}<span className="block text-xs text-slate-500">{t(d.specialty)} · {t(d.status === 'free' ? 'Free now' : d.status)}</span>
                </button>
              ))}
            </div>
            <h3 className="mt-4 font-semibold">{t('Reserve a bed')}</h3>
            <div className="mt-1 grid grid-cols-4 gap-2">
              {res.beds.map((b) => (
                <button key={b.id} disabled={b.status !== 'free'} onClick={() => setBed(b.id)} aria-pressed={bed === b.id}
                  className={`rounded-lg border p-2 text-sm disabled:opacity-40 ${bed === b.id ? 'border-teal-700 bg-teal-50' : 'border-slate-300'}`}>
                  {b.label}<span className="block text-xs text-slate-500">{t(b.status === 'free' ? 'Free' : b.status === 'held' ? 'Held' : 'Occupied')}</span>
                </button>
              ))}
            </div>
            <button disabled={!doctorId || !bed} onClick={confirm}
              className="mt-4 w-full rounded-lg bg-slate-900 py-2.5 font-semibold text-white disabled:opacity-40">
              {t(isPlan ? "Accept patient with the agent's plan" : 'Accept patient with my choice')}</button>
            <Err msg={err} />
          </>) : (
            <p className="mt-4 text-sm text-teal-800">{t('{doc} and {bed} reserved. Unit {u} notified.', { doc: cur.doctorName, bed: cur.bed, u: cur.unit })}</p>
          )}
        </Card>
      ) : <Card><p className="text-slate-600">{t('Select an emergency to review it.')}</p></Card>}
    </div>
  );
}
