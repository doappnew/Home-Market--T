import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanAddress, normalizePhone } from '../address.js';
import { BENIN } from '../benin.js';

const ok = { name: 'Awa Koffi', phone: '+229 01 97 00 00 00', departement: 'Littoral', commune: 'Cotonou', quartier: 'Fidjrossè', repere: 'Derrière la pharmacie centrale' };

test('77 communes, 12 départements', () => {
  assert.equal(Object.keys(BENIN).length, 12);
  assert.equal(Object.values(BENIN).flat().length, 77);
});
test('téléphones béninois', () => {
  assert.equal(normalizePhone('97000000'), '+22997000000');
  assert.equal(normalizePhone('0197000000'), '+2290197000000');
  assert.equal(normalizePhone('00229 97 00 00 00'), '+22997000000');
  assert.equal(normalizePhone('12345'), null);
  assert.equal(normalizePhone('abc'), null);
});
test('adresse valide', () => {
  const r = cleanAddress(ok);
  assert.ok(r.address); assert.equal(r.address.commune, 'Cotonou'); assert.equal(r.address.city, 'Cotonou'); assert.equal(r.address.pays, 'Bénin');
});
test('commune hors département refusée', () => {
  assert.equal(cleanAddress({ ...ok, commune: 'Parakou' }).error, 'adresse_commune');
});
test('champs obligatoires', () => {
  assert.equal(cleanAddress({ ...ok, name: '' }).error, 'adresse_nom');
  assert.equal(cleanAddress({ ...ok, phone: '1' }).error, 'adresse_telephone');
  assert.equal(cleanAddress({ ...ok, quartier: '' }).error, 'adresse_quartier');
  assert.equal(cleanAddress({ ...ok, repere: 'a' }).error, 'adresse_repere');
  assert.equal(cleanAddress({ ...ok, departement: 'Paris' }).error, 'adresse_departement');
  assert.equal(cleanAddress(null).error, 'adresse_requise');
});
test('GPS facultatif et nettoyage', () => {
  const r = cleanAddress({ ...ok, lat: 6.3654321, lng: 2.4183456, repere: '<b>Près</b> du marché' });
  assert.equal(r.address.lat, 6.365432); assert.ok(!r.address.repere.includes('<'));
  assert.equal(cleanAddress({ ...ok, lat: 999, lng: 1 }).address.lat, undefined);
});

import { periodKeys, periodOf } from '../periods.js';
test('périodes mensuelles et semestrielles', () => {
  const now = new Date('2026-12-10T10:00:00Z');
  const m = periodKeys('month', now); assert.equal(m.length, 12); assert.equal(m.at(-1), '2026-12'); assert.equal(m[0], '2026-01');
  const s = periodKeys('semester', now); assert.deepEqual(s.slice(-2), ['2026-S1', '2026-S2']); assert.equal(s[0], '2024-S1');
  assert.equal(periodOf('semester', '2026-03-01T00:00:00Z'), '2026-S1');
  assert.equal(periodOf('month', '2026-03-01T00:00:00Z'), '2026-03');
});
