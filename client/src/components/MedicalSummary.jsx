import { useT } from '../i18n.jsx';

export default function MedicalSummary({ medical }) {
  const t = useT();
  if (!medical) return null;
  const { profile: p, reports } = medical;
  if (!p.bloodGroup && !p.allergies && !p.conditions && reports.length === 0)
    return <p className="text-sm text-slate-500">{t('No medical information on file.')}</p>;
  return (
    <div className="text-sm">
      <p><b>{t('Blood group')}:</b> {p.bloodGroup || t('not set')} · <b>{t('Allergies')}:</b> {p.allergies || t('none listed')}</p>
      <p><b>{t('Conditions')}:</b> {p.conditions || t('none listed')}</p>
      {reports.length > 0 && (
        <details className="mt-1">
          <summary className="cursor-pointer font-medium">{t('Past reports ({n})', { n: reports.length })}</summary>
          <ul className="mt-1 space-y-1">
            {reports.map((r) => <li key={r.id}><b>{r.title}</b> <span className="text-slate-500">({r.date})</span><br />{r.summary}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}
