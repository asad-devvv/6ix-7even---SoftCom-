// First hospital to accept takes the patient. Runs against a throwaway in-memory database.
import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.LIFELINE_DB = ':memory:';
const db = await import('./db.js');

const user = (role, hospitalId) => db.createUser({ name: `${role} ${hospitalId || ''}`, email: `${role}${hospitalId || ''}${Math.random()}@t.io`, passwordHash: 'x', role, hospitalId });
const free = (hid) => { const r = db.resources(hid); return [r.doctors.find((d) => d.status === 'free').id, r.beds.find((b) => b.status === 'free').id]; };
const sees = (staff, id) => db.listEmergencies(staff).some((e) => e.id === id);

test('an SOS is offered to every nearby hospital, and only the first to accept gets the patient', () => {
  const patient = user('citizen');
  const { emergency: e, hospitals } = db.createEmergency({ citizenId: patient.id, lat: 33.6844, lng: 73.0479, incidentType: 'Accident' });
  assert.ok(hospitals.length >= 2, 'seed data has several hospitals within 20 km');
  const [a, b] = hospitals.map((h) => user('dispatcher', h.id));

  assert.ok(sees(a, e.id) && sees(b, e.id), 'both hospitals see the open SOS');
  assert.equal(db.getEmergency(e.id, b.hospitalId).hospitalName, hospitals[1].name, 'each hospital sees its own distance and name');

  const won = db.assign(e.id, b.hospitalId, ...free(b.hospitalId)); // the farther hospital accepts first
  assert.equal(won.hospitalId, b.hospitalId);
  assert.equal(won.distanceKm, hospitals[1].distanceKm);
  assert.throws(() => db.assign(e.id, a.hospitalId, ...free(a.hospitalId)), /Another hospital has already accepted/);
  assert.ok(!sees(a, e.id), 'the other hospital no longer sees it');
  assert.ok(sees(b, e.id));
});

test('a hospital that was not offered the SOS cannot accept it', () => {
  const patient = user('citizen');
  const { emergency: e } = db.createEmergency({ citizenId: patient.id, lat: 33.6844, lng: 73.0479, incidentType: 'Other' });
  assert.throws(() => db.assign(e.id, 999, 1, 1), /Case not found/);
});
