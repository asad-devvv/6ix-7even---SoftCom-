import { Bot } from 'lucide-react';
import { useT } from '../i18n.jsx';

const time = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

// labels are translated; the plan reasons and log lines come from the server in English
export default function AgentPanel({ agent, waiting, onRerun }) {
  const t = useT();
  if (!agent || agent.status === 'none') return null;
  const { status, plan, log } = agent;
  return (
    <div className="mt-3 rounded-lg border border-indigo-300 bg-indigo-50 p-3 text-sm">
      <p className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-indigo-900">
        <Bot size={16} />{t('Dispatch agent · proposes, you decide')}
      </p>
      {waiting && status === 'running' && <p className="mt-1" role="status">{t('Working on a plan…')}</p>}
      {waiting && status === 'needs_human' && (
        <p className="mt-1 rounded bg-amber-100 p-2 font-medium text-amber-900" role="alert">{t('The agent could not build a full plan. Please choose a doctor and bed yourself.')}</p>
      )}
      {waiting && status === 'proposed' && plan && (<>
        <p className="mt-1 text-base font-semibold">{plan.doctorName} · {plan.bedLabel} · {t('ETA {n} min', { n: plan.etaMinutes })}</p>
        <ul dir="ltr" className="mt-1 list-disc pl-5 text-left text-slate-700">{plan.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
        <p className="mt-1 text-xs text-slate-600">{t('Nothing is reserved until you approve below.')}</p>
      </>)}
      {log.length > 0 && (
        <details className="mt-2" open={!waiting}>
          <summary className="cursor-pointer font-medium">{t('Agent log ({n} steps)', { n: log.length })}</summary>
          <ol dir="ltr" className="mt-1 space-y-0.5 text-left">
            {log.map((s, i) => <li key={i}><span className="text-slate-500">{time(s.at)}</span> <b>{s.tool}:</b> {s.result}</li>)}
          </ol>
        </details>
      )}
      {waiting && status !== 'running' && onRerun && <button onClick={onRerun} className="mt-2 text-xs font-medium underline">{t('Re-run agent with current beds and doctors')}</button>}
    </div>
  );
}
