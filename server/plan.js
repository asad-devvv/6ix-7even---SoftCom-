// Planning rules for the dispatch agent. No database or network here, so they are easy to test (plan.test.js).
const WANT = { 'Heart attack': 'Cardiology', Accident: 'Trauma surgery', Breathing: 'Emergency medicine', Other: 'Emergency medicine' };
const BED_ORDER = { critical: ['ICU', 'ER'], urgent: ['ER', 'Ward'] };

export function pickDoctor(incidentType, doctors) {
  const free = doctors.filter((d) => d.status === 'free');
  const want = WANT[incidentType] || 'Emergency medicine';
  const match = free.find((d) => d.specialty === want);
  if (match) return { doctor: match, reason: `${match.specialty} fits a "${incidentType}" case` };
  const next = free.find((d) => d.specialty === 'Emergency medicine') || free[0];
  return next
    ? { doctor: next, reason: `No ${want.toLowerCase()} doctor is free, so the next best free doctor (${next.specialty.toLowerCase()})` }
    : { doctor: null, reason: 'No doctor is free at this hospital' };
}

export function pickBed(priority, beds) {
  const free = beds.filter((b) => b.status === 'free');
  for (const p of BED_ORDER[priority] || BED_ORDER.urgent) {
    const bed = free.find((b) => b.label.startsWith(p));
    if (bed) return { bed, reason: `${bed.label}: ${priority} cases go to ${p} first` };
  }
  return free[0] ? { bed: free[0], reason: `${free[0].label}: the preferred beds are taken` } : { bed: null, reason: 'No bed is free at this hospital' };
}

// shortcut: assumes about 30 km/h city driving; used only when the road-routing service is unreachable
export const roughEta = (km) => Math.max(3, Math.ceil(km * 2) + 2);
