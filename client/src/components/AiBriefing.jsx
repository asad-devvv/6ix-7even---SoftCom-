import { useT } from '../i18n.jsx';

// labels are translated; the briefing itself is written by the AI (or rules) in English
export default function AiBriefing({ ai, compact }) {
  const t = useT();
  if (!ai) return null;
  if (ai.status === 'pending' || !ai.summary) return <p className="mt-2 text-sm text-slate-500">{t('Preparing AI briefing…')}</p>;
  const s = ai.summary;
  return (
    <div className="mt-2 rounded-lg border border-teal-300 bg-teal-50 p-2 text-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-teal-900">
        {t('AI briefing')} · {{ claude: 'Claude', ollama: t('local AI (Ollama)') }[ai.source] || t('rules-based, no AI set up')} · {t('for clinician review, not a diagnosis')}
      </p>
      <div dir="ltr" className="text-left">
        <p className="mt-1 font-medium">{s.headline}</p>
        {s.alerts.length > 0 && <ul className="mt-1 list-disc pl-5 font-semibold text-red-800">{s.alerts.map((a, i) => <li key={i}>{a}</li>)}</ul>}
      </div>
      {!compact && (<>
        {s.possibleCauses.length > 0 && (<>
          <p className="mt-2 font-semibold">{t('Possible causes')}</p>
          <ul dir="ltr" className="list-disc pl-5 text-left">{s.possibleCauses.map((c, i) => <li key={i}><b>{c.cause}</b>{c.reasoning && `: ${c.reasoning}`}</li>)}</ul>
        </>)}
        {s.history && <p className="mt-2"><b>{t('History')}:</b> <span dir="ltr">{s.history}</span></p>}
        {s.prepare.length > 0 && (<>
          <p className="mt-2 font-semibold">{t('Suggested preparation')}</p>
          <ul dir="ltr" className="list-disc pl-5 text-left">{s.prepare.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </>)}
      </>)}
    </div>
  );
}
