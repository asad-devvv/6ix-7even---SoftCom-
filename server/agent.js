import * as db from './db.js';
import { analyze } from './ai.js';
import { pickDoctor, pickBed, roughEta } from './plan.js';

const OSRM = 'https://router.project-osrm.org/route/v1/driving';

async function driveMinutes(from, to) {
  const r = await fetch(`${OSRM}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`, { signal: AbortSignal.timeout(5000) });
  const route = (await r.json()).routes?.[0];
  if (!route) throw new Error('no route');
  return Math.max(1, Math.ceil(route.duration / 60));
}
const stepper = (log) => (tool, result) => log.push({ tool, result, at: Date.now() });

// The dispatch agent. Every SOS is offered to all nearby hospitals, so the agent writes one briefing for the patient,
// then proposes a doctor, a bed and an ETA for each hospital, and stops. It never reserves anything itself:
// a dispatcher accepts the patient with the plan or with their own choice. `only` re-plans for one hospital.
// onUpdate(emergency, hospitalId) sends each hospital its own view.
export async function run(id, onUpdate, only) {
  const e = db.getEmergency(id);
  if (!e) return;
  const hids = only ? [only] : db.offersOf(id).map((o) => o.hospitalId);
  const shared = [], step = stepper(shared);
  const p = e.medical.profile;
  step('Read medical record', `Blood group ${p.bloodGroup || 'unknown'}, allergies: ${p.allergies || 'none listed'}, ${e.medical.reports.length} past report(s)`);
  try {
    const b = await analyze(id);
    step('Write clinical briefing', `${b.ai.summary?.headline || 'Briefing saved'} (source: ${b.ai.source})`);
  } catch (err) {
    console.error('Briefing failed:', err);
    step('Write clinical briefing', 'Failed. Please read the medical record yourself.');
  }
  hids.forEach((hid) => onUpdate(db.getEmergency(id, hid), hid));
  await Promise.all(hids.map((hid) => planFor(id, hid, [...shared], onUpdate)));
}

async function planFor(id, hid, log, onUpdate) {
  const step = stepper(log);
  const save = (status, plan = null) => onUpdate(db.saveAgent(id, hid, { status, plan, log }), hid);
  try {
    const e = db.getEmergency(id, hid);
    step('Find hospital', `${e.hospitalName}, ${e.distanceKm} km from the patient. Offered to ${e.offeredTo} hospital(s); the first to accept takes the patient`);
    const res = db.resources(hid);
    const free = (xs) => xs.filter((x) => x.status === 'free').length;
    step('Check doctors and beds', `${free(res.doctors)} of ${res.doctors.length} doctors free, ${free(res.beds)} of ${res.beds.length} beds free`);
    const d = pickDoctor(e.incidentType, res.doctors);
    step('Choose doctor', d.doctor ? `${d.doctor.name}. ${d.reason}` : d.reason);
    const b = pickBed(e.priority, res.beds);
    step('Choose bed', b.reason);

    let eta, how;
    try { eta = await driveMinutes(e.hospitalLocation, e.location); how = 'road route'; }
    catch { eta = roughEta(e.distanceKm); how = 'rough estimate, the routing service was unreachable'; }
    step('Estimate ambulance ETA', `${eta} min (${how})`);

    if (!d.doctor || !b.bed) {
      step('Hand over to dispatcher', 'Not enough free resources for a full plan. A person must decide.');
      return save('needs_human');
    }
    step('Propose plan', 'Waiting for the dispatcher. Nothing is reserved yet.');
    return save('proposed', {
      doctorId: d.doctor.id, doctorName: d.doctor.name, bedId: b.bed.id, bedLabel: b.bed.label, etaMinutes: eta,
      reasons: [d.reason, b.reason, `ETA from ${how}`],
    });
  } catch (err) {
    console.error('Agent failed:', err);
    step('Stopped', 'Something went wrong. Please choose by hand.');
    return save('needs_human');
  }
}
