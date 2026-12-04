import express from 'express';
import cors from 'cors';
import http from 'http';
import { Server } from 'socket.io';
import * as db from './db.js';
import { run as runAgent } from './agent.js';
import { hash, check, sign, verify } from './auth.js';
import path from 'path';
import { fileURLToPath } from 'url';

const app = express();
app.use(cors());
app.use(express.json());
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const STAFF_CODE = process.env.LIFELINE_STAFF_CODE || 'lifeline-staff'; // required to register as dispatcher or crew
const ROLES = ['citizen', 'dispatcher', 'crew', 'guardian'];
const clean = (v, max = 200) => String(v || '').trim().slice(0, max);

const auth = (...roles) => (req, res, next) => {
  const u = verify((req.headers.authorization || '').replace('Bearer ', ''));
  if (!u) return res.status(401).json({ error: 'Please sign in again' });
  if (roles.length && !roles.includes(u.role)) return res.status(403).json({ error: 'Your role cannot do this' });
  req.user = u;
  next();
};
io.use((socket, next) => {
  const u = verify(socket.handshake.auth?.token);
  if (!u) return next(new Error('unauthorized'));
  socket.join(u.role === 'citizen' ? `user:${u.id}` : u.role === 'guardian' ? `guardian:${u.id}` : `hospital:${u.hospitalId}`);
  next();
});
const strip = (e) => ({ ...e, ai: null, agent: null }); // the AI briefing and agent plan are for hospital staff only
// hospitals: an open SOS goes to every hospital it was offered to, each with its own view; after that, only to the one that accepted
const toHospital = (e, hid) => { if (e && (e.status === 'incoming' || e.hospitalId === hid)) io.to(`hospital:${hid}`).emit('emergency:update', e); };
const pushPeople = (e) => {
  let to = io.to(`user:${e.citizenId}`);
  db.guardiansOf(e.citizenId).forEach((g) => { to = to.to(`guardian:${g}`); });
  to.emit('emergency:update', strip(e));
};
const push = (e) => {
  if (e.status === 'incoming') db.offersOf(e.id).forEach((o) => toHospital(db.getEmergency(e.id, o.hospitalId), o.hospitalId));
  else io.to(`hospital:${e.hospitalId}`).emit('emergency:update', e);
  pushPeople(e);
};
// the other hospitals drop the request: someone else accepted it, or the patient cancelled (takenBy is then null)
const retract = (e, keep) => db.offersOf(e.id).forEach((o) => o.hospitalId !== keep &&
  io.to(`hospital:${o.hospitalId}`).emit('emergency:gone', { id: e.id, takenBy: e.status === 'cancelled' ? null : e.hospitalName }));
const pushResources = (hid) => io.to(`hospital:${hid}`).emit('resources:update', db.resources(hid));
const session = (user) => ({ token: sign(user), user });

// ---- accounts ----
app.get('/api/hospitals/list', (_req, res) => res.json(db.hospitalList()));

app.post('/api/auth/register', (req, res) => {
  const { password, role, staffCode } = req.body;
  const name = String(req.body.name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  if (name.length < 2) return res.status(400).json({ error: 'Enter your name (at least 2 characters)' });
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address' });
  if (String(password || '').length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  if (!ROLES.includes(role)) return res.status(400).json({ error: 'Choose how you are using LifeLine' });
  if ((role === 'dispatcher' || role === 'crew') && staffCode !== STAFF_CODE) return res.status(403).json({ error: 'Invalid staff code' });
  const user = db.createUser({ name, email, passwordHash: hash(password), role, hospitalId: Number(req.body.hospitalId), lang: req.body.lang });
  res.status(201).json(session(user));
});

app.post('/api/auth/login', (req, res) => {
  const row = db.userByEmail(String(req.body.email || '').trim().toLowerCase());
  if (!row || !check(String(req.body.password || ''), row.password_hash))
    return res.status(401).json({ error: 'Email or password is incorrect' });
  res.json(session({ id: row.id, name: row.name, role: row.role, hospitalId: row.hospital_id, lang: row.lang }));
});
app.put('/api/me/lang', auth(), (req, res) => {
  if (!db.LANGS.includes(req.body.lang)) return res.status(400).json({ error: 'Unknown language' });
  db.setLang(req.user.id, req.body.lang);
  res.json({ lang: req.body.lang });
});

// ---- emergencies ----
app.get('/api/hospitals/nearby', auth(), (req, res) => {
  const { lat, lng, radius } = req.query;
  if (isNaN(lat) || isNaN(lng)) return res.status(400).json({ error: 'lat and lng are required numbers' });
  res.json(db.nearbyHospitals(+lat, +lng, +radius || 20));
});

app.post('/api/sos/trigger', auth('citizen'), (req, res) => {
  const { emergency, hospitals } = db.createEmergency({ ...req.body, citizenId: req.user.id });
  push(emergency);
  runAgent(emergency.id, toHospital).catch((err) => console.error(err)); // runs in the background, never delays the SOS
  res.status(201).json({ emergency: strip(emergency), hospitals });
});

app.get('/api/emergencies/incoming', auth(), (req, res) => res.json(db.listEmergencies(req.user)));
app.get('/api/resources', auth('dispatcher', 'crew'), (req, res) => res.json(db.resources(req.user.hospitalId)));

app.patch('/api/emergencies/:id/assign', auth('dispatcher'), (req, res) => {
  let e = db.assign(req.params.id, req.user.hospitalId, req.body.doctorId, req.body.bedId);
  const p = e.agent?.plan, who = req.user.name;
  const approved = p && p.doctorId === e.doctorId && p.bedId === Number(req.body.bedId);
  db.addAgentStep(e.id, 'Dispatcher decision', !p ? `${who} accepted the patient with ${e.doctorName} and ${e.bed}, chosen by hand`
    : approved ? `${who} accepted the patient with the agent's plan` : `${who} accepted the patient but changed the plan to ${e.doctorName} and ${e.bed}`);
  e = db.addAgentStep(e.id, 'Notify crew', `Unit ${e.unit} sent, ETA ${e.etaMinutes} min`);
  push(e); retract(e, e.hospitalId); pushResources(e.hospitalId);
  res.json(e);
});
app.patch('/api/emergencies/:id/status', auth('crew'), (req, res) => {
  const e = db.advance(req.params.id, req.user.hospitalId, req.body.status);
  push(e); if (e.status === 'completed') pushResources(e.hospitalId);
  res.json(e);
});
app.post('/api/emergencies/:id/vitals', auth('crew'), (req, res) => {
  const e = db.saveVitals(req.params.id, req.user.hospitalId, req.body);
  push(e);
  res.json(e);
});

// ---- guardians and medical records ----
const profileOf = (b) => ({ bloodGroup: clean(b.bloodGroup, 5), allergies: clean(b.allergies), conditions: clean(b.conditions) });
app.get('/api/guardian/patients', auth('guardian'), (req, res) => res.json(db.patientsOf(req.user.id)));
app.post('/api/guardian/patients', auth('guardian'), (req, res) => {
  const name = clean(req.body.name, 80), email = clean(req.body.email, 120).toLowerCase();
  if (name.length < 2) return res.status(400).json({ error: 'Enter the patient name (at least 2 characters)' });
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address for the patient' });
  if (String(req.body.password || '').length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  res.status(201).json(db.createPatientForGuardian(req.user.id, { name, email, passwordHash: hash(req.body.password), profile: profileOf(req.body), lang: req.body.lang }));
});
app.put('/api/patients/:id/profile', auth('guardian'), (req, res) => res.json(db.updateProfile(req.user.id, req.params.id, profileOf(req.body))));
app.post('/api/patients/:id/reports', auth('guardian'), (req, res) =>
  res.status(201).json(db.addReport(req.user.id, req.params.id, { title: clean(req.body.title, 120), date: clean(req.body.date, 10), summary: clean(req.body.summary, 1000) })));
app.post('/api/patients/:id/reports/sample', auth('guardian'), (req, res) => res.status(201).json(db.addSampleReports(req.user.id, req.params.id)));
app.delete('/api/patients/:id/reports/:rid', auth('guardian'), (req, res) => res.json(db.deleteReport(req.user.id, req.params.id, req.params.rid)));
app.get('/api/me/medical', auth('citizen'), (req, res) => res.json(db.medicalFor(req.user.id)));
app.post('/api/emergencies/:id/cancel', auth('citizen'), (req, res) => {
  const e = db.addAgentStep(db.cancel(req.params.id, req.user.id).id, 'Cancelled', 'The patient cancelled the request');
  if (e.unit) { push(e); pushResources(e.hospitalId); } // a hospital had already accepted: only it needs to know
  else { pushPeople(e); retract(e); }
  res.json(strip(e));
});

app.post('/api/emergencies/:id/agent/run', auth('dispatcher'), (req, res) => {
  const hid = req.user.hospitalId, e = db.getEmergency(req.params.id, hid);
  if (!e || !db.offersOf(e.id).some((o) => o.hospitalId === hid)) return res.status(404).json({ error: 'Case not found' });
  if (e.status !== 'incoming') return res.status(409).json({ error: 'This case already has a crew' });
  db.markAgentRunning(e.id, hid);
  toHospital(db.getEmergency(e.id, hid), hid);
  runAgent(e.id, toHospital, hid).catch((err) => console.error(err));
  res.json({ ok: true });
});

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/dist');
app.use(express.static(dist));
app.use((req, res, next) => (req.method === 'GET' ? res.sendFile(path.join(dist, 'index.html')) : next()));
app.use((err, _req, res, _next) => {
  if (!(err instanceof db.HttpError)) console.error(err);
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Server error' });
});

server.listen(process.env.PORT || 4000, () => console.log('LifeLine API on http://localhost:4000'));
