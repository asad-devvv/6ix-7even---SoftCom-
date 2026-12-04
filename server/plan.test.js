import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickDoctor, pickBed, roughEta } from './plan.js';

const doctors = [
  { id: 1, specialty: 'Emergency medicine', status: 'free' },
  { id: 2, specialty: 'Cardiology', status: 'free' },
  { id: 3, specialty: 'Trauma surgery', status: 'busy' },
];
const beds = [{ id: 1, label: 'ER-1', status: 'free' }, { id: 2, label: 'ICU-1', status: 'held' }, { id: 3, label: 'Ward B-1', status: 'free' }];

test('matches the specialty to the incident', () => assert.equal(pickDoctor('Heart attack', doctors).doctor.id, 2));
test('falls back to emergency medicine when the specialist is busy', () => assert.equal(pickDoctor('Accident', doctors).doctor.id, 1));
test('no free doctor means no pick', () => assert.equal(pickDoctor('Other', doctors.map((d) => ({ ...d, status: 'busy' }))).doctor, null));
test('critical case skips the held ICU bed and takes ER', () => assert.equal(pickBed('critical', beds).bed.label, 'ER-1'));
test('any free bed when preferred ones are taken', () => assert.equal(pickBed('critical', [beds[2]]).bed.label, 'Ward B-1'));
test('no free bed means no pick', () => assert.equal(pickBed('urgent', []).bed, null));
test('rough ETA is never below 3 minutes', () => { assert.equal(roughEta(0), 3); assert.equal(roughEta(5), 12); });
